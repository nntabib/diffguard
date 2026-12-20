import {type ChangeEvent, useRef, useState} from 'react';
import {AlertTriangle, ArrowRight, FileUp, Loader2, ShieldCheck} from 'lucide-react';
import {
  type AnalysisFocus,
  type PullRequestAnalysis,
  type VerifiedGitHubRepo,
} from '../types/diffguard';
import {computeRiskSummary, parseUnifiedDiff} from '../utils/diffParser';
import {BrandMark} from './BrandMark';
import {GitHubOwnerVerifier} from './GitHubOwnerVerifier';

interface AnalyzeFormProps {
  onAnalysisComplete: (analysis: PullRequestAnalysis) => void;
  onNotify: (msg: string) => void;
  onReplayTutorial?: () => void;
}

const PR_WORKFLOW_PRESETS: Array<{
  id: string;
  label: string;
  title: string;
  headBranch: string;
  focus: AnalysisFocus;
}> = [
  {
    id: 'club-web',
    label: 'Club Website PR',
    title: 'Club portal auth & config update',
    headBranch: 'feat/club-portal-update',
    focus: 'security',
  },
  {
    id: 'capstone-api',
    label: 'Capstone API Check',
    title: 'Capstone backend endpoint & validation',
    headBranch: 'feat/api-routes',
    focus: 'balanced',
  },
  {
    id: 'lab-config',
    label: 'Lab Config / CI Check',
    title: 'Campus lab environment & CI config tweak',
    headBranch: 'chore/lab-config',
    focus: 'security',
  },
  {
    id: 'missing-tests',
    label: 'Missing Tests Audit',
    title: 'Open-source helper refactor test audit',
    headBranch: 'refactor/edge-cases',
    focus: 'tests',
  },
];

export function AnalyzeForm({
  onAnalysisComplete,
  onNotify,
  onReplayTutorial,
}: AnalyzeFormProps) {
  const [title, setTitle] = useState('');
  const [baseBranch, setBaseBranch] = useState('main');
  const [headBranch, setHeadBranch] = useState('');
  const [focus, setFocus] = useState<AnalysisFocus>('balanced');
  const [rawDiff, setRawDiff] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [verifiedRepo, setVerifiedRepo] = useState<VerifiedGitHubRepo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      setError('File is too large. Please upload a diff under 200 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setRawDiff(content);
      if (!title.trim()) {
        setTitle(`Review ${file.name.replace(/\.(diff|patch|txt)$/i, '')}`);
      }
      setError(null);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rawDiff.trim();

    if (repoUrl.trim() && !verifiedRepo) {
      setError(
        'Please complete GitHub ownership verification for the repository URL you entered, or clear the URL to run a standalone diff check.',
      );
      return;
    }

    if (!trimmed) {
      setError('Paste a git diff, upload a patch file, or load a PR from a verified GitHub repository.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const prTitle = title.trim() || 'Untitled pull request check';
      const effectiveBase = baseBranch.trim() || 'main';
      const effectiveHead = headBranch.trim() || 'feature/update';
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          title: prTitle,
          baseBranch: effectiveBase,
          headBranch: effectiveHead,
          rawDiff: trimmed,
          focus,
          ...(verifiedRepo ? {github: verifiedRepo} : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Analysis failed. Please try again.');
      }

      const rawFindings = Array.isArray(data.findings) ? data.findings : [];
      const findings = rawFindings.map((f: Record<string, unknown>, idx: number) => ({
        id: `ai-f-${Date.now()}-${idx}`,
        severity: (['critical', 'high', 'moderate', 'low'].includes(String(f.severity))
          ? String(f.severity)
          : 'moderate') as PullRequestAnalysis['findings'][number]['severity'],
        category: (String(f.category) || 'Logic Bug') as PullRequestAnalysis['findings'][number]['category'],
        file: String(f.file || 'src/changes.ts'),
        line: Number.isFinite(Number(f.line)) ? Number(f.line) : 1,
        title: String(f.title || 'Potential risk detected'),
        summary: String(f.summary || ''),
        impact: String(f.impact || 'May introduce unexpected behavior in production.'),
        beforeCode: String(f.beforeCode || ''),
        afterCode: String(f.afterCode || ''),
        resolved: false,
        dismissed: false,
      }));

      const rawTests = Array.isArray(data.missingTests) ? data.missingTests : [];
      const missingTests = rawTests.map((t: Record<string, unknown>, idx: number) => ({
        id: `ai-t-${Date.now()}-${idx}`,
        file: String(t.file || 'src/changes.ts'),
        target: String(t.target || 'changed logic'),
        priority: (['high', 'medium', 'low'].includes(String(t.priority))
          ? String(t.priority)
          : 'medium') as 'high' | 'medium' | 'low',
        scenario: String(t.scenario || ''),
        suggestedTestFile: String(t.suggestedTestFile || 'src/changes.test.ts'),
        starterCode: String(t.starterCode || ''),
      }));

      const summary = computeRiskSummary(findings, missingTests.length);
      const files = parseUnifiedDiff(trimmed);

      const nextAnalysis: PullRequestAnalysis = {
        id: `pr-${Date.now()}`,
        number: `#${Math.floor(1 + (Date.now() % 999))}`,
        title: prTitle,
        author: verifiedRepo ? `@${verifiedRepo.owner}` : 'You',
        repository: verifiedRepo ? verifiedRepo.fullName : 'local/diff-check',
        ...(verifiedRepo ? {github: verifiedRepo} : {}),
        baseBranch: effectiveBase,
        headBranch: effectiveHead,
        analyzedAt: new Date().toISOString(),
        source: 'ai',
        focus,
        executiveSummary: String(
          data.executiveSummary || 'Review complete. Inspect the findings and test gaps below.',
        ),
        files,
        findings,
        missingTests,
        rawDiff: trimmed,
        ...summary,
      };

      onAnalysisComplete(nextAnalysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze diff right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Review club, class &amp; open-source PRs before merge
          </h2>
          <p className="text-sm text-slate-400 max-w-2xl">
            Catch risky changes, broken configs, and leaked secrets in group projects. Paste a{' '}
            <span className="font-mono text-slate-300">git diff</span>, upload a patch, or verify a
            GitHub repository you own.
          </p>
          {onReplayTutorial && (
            <button
              type="button"
              onClick={onReplayTutorial}
              className="text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] transition-colors pt-1"
            >
              Replay interactive tutorial
            </button>
          )}
        </div>
        <div className="hidden md:block shrink-0">
          <BrandMark fullPoster />
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-white/10 bg-[#0F141D] p-5 sm:p-6 space-y-5"
      >
        {/* Student & Community Workflow Presets (metadata only — no sample code) */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-slate-400 block">
            Workflow presets (fills title, branch &amp; focus)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PR_WORKFLOW_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setTitle(preset.title);
                  setHeadBranch(preset.headBranch);
                  setFocus(preset.focus);
                  onNotify(`Preset applied: ${preset.label}`);
                }}
                className="btn-press px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-white/10 bg-[#090C12] text-slate-300 hover:text-white hover:border-[#38BDF8]/50 transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* GitHub URL + Ownership Proof */}
        <GitHubOwnerVerifier
          repoUrl={repoUrl}
          onRepoUrlChange={(url) => {
            setRepoUrl(url);
            if (verifiedRepo && url.trim() !== verifiedRepo.url) {
              setVerifiedRepo(null);
            }
          }}
          verifiedRepo={verifiedRepo}
          onVerified={(repo) => {
            setVerifiedRepo(repo);
            setRepoUrl(repo.url);
            setBaseBranch(repo.defaultBranch);
            setError(null);
          }}
          onClearVerification={() => {
            setVerifiedRepo(null);
            setRepoUrl('');
            setError(null);
          }}
          onPrDiffFetched={({title: prTitle, baseBranch: base, headBranch: head, rawDiff: diff}) => {
            setTitle(prTitle);
            setBaseBranch(base);
            setHeadBranch(head);
            setRawDiff(diff);
            setError(null);
          }}
          onNotify={onNotify}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Pull request title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Harden webhook verification"
              className="w-full min-h-[42px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Base branch</span>
              <input
                type="text"
                value={baseBranch}
                onChange={(e) => setBaseBranch(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#090C12] border border-white/10 font-mono text-xs text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Head branch</span>
              <input
                type="text"
                value={headBranch}
                onChange={(e) => setHeadBranch(e.target.value)}
                placeholder="feature/branch"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#090C12] border border-white/10 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none"
              />
            </label>
          </div>
        </div>

        {/* Focus Segmented Selector */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-300 block">Review focus</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'balanced',
                  label: 'Balanced check',
                  note: 'Bugs, security, and tests',
                },
                {
                  id: 'security',
                  label: 'Security first',
                  note: 'Auth, injection, and leaks',
                },
                {
                  id: 'tests',
                  label: 'Test coverage',
                  note: 'Edge cases and branches',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFocus(opt.id)}
                className={`min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                  focus === opt.id
                    ? 'bg-[#38BDF8]/10 border-[#38BDF8]/50 text-white'
                    : 'bg-[#090C12] border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/20'
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{opt.note}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Diff Textarea (empty by default) */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="diff-input" className="text-xs font-medium text-slate-300">
              Git diff or code snippet
            </label>
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".diff,.patch,.txt,.ts,.tsx,.js,.jsx,.py,.go,.sql"
                className="hidden"
                onChange={handleFileUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
              >
                <FileUp className="h-3.5 w-3.5" />
                Upload file
              </button>
            </div>
          </div>

          <textarea
            id="diff-input"
            value={rawDiff}
            onChange={(e) => setRawDiff(e.target.value)}
            rows={11}
            spellCheck={false}
            placeholder="Paste a unified git diff or code change here..."
            className="w-full p-3.5 rounded-xl bg-[#090C12] border border-white/10 font-mono text-xs leading-5 text-slate-200 placeholder:text-slate-600 focus:border-[#38BDF8] focus:outline-none resize-y"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Supports unified git diffs or plain pasted code</span>
            <span className="tabular-nums">{rawDiff.length.toLocaleString()} / 60,000 chars</span>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#F87171]/35 bg-[#F87171]/[0.08] px-4 py-3 text-sm text-[#FCA5A5]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="inline-flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-[#34D399] shrink-0" />
            GitHub URLs are accepted only after live ownership verification.
          </p>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] disabled:opacity-60 text-[#090C12] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking diff...
              </>
            ) : (
              <>
                Run risk check
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
