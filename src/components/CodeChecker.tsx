import {useEffect, useMemo, useState} from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  type CodeCheckResult,
  type CodeGrade,
  type CodeProblem,
  type CodeRating,
  type RiskLevel,
} from '../types/diffguard';
import {formatRelativeTime} from '../utils/diffParser';
import {SEVERITY_META} from './severity';

interface CodeCheckerProps {
  onCopyText: (text: string, label: string) => void;
  onNotify?: (message: string) => void;
}

const LANGUAGES = [
  {id: 'auto', label: 'Auto-detect'},
  {id: 'JavaScript', label: 'JavaScript'},
  {id: 'TypeScript', label: 'TypeScript'},
  {id: 'Python', label: 'Python'},
  {id: 'Java', label: 'Java'},
  {id: 'C', label: 'C'},
  {id: 'C++', label: 'C++'},
  {id: 'C#', label: 'C#'},
  {id: 'Go', label: 'Go'},
  {id: 'Rust', label: 'Rust'},
  {id: 'PHP', label: 'PHP'},
  {id: 'Swift', label: 'Swift'},
  {id: 'Kotlin', label: 'Kotlin'},
  {id: 'Ruby', label: 'Ruby'},
  {id: 'Dart', label: 'Dart'},
  {id: 'SQL', label: 'SQL'},
  {id: 'Bash', label: 'Bash / Shell'},
  {id: 'HTML / CSS', label: 'HTML / CSS'},
  {id: 'JSON', label: 'JSON'},
];

const QUICK_LANGUAGES = [
  {id: 'auto', short: 'Auto'},
  {id: 'JavaScript', short: 'JS'},
  {id: 'TypeScript', short: 'TS'},
  {id: 'Python', short: 'Python'},
  {id: 'Java', short: 'Java'},
  {id: 'C++', short: 'C++'},
  {id: 'Go', short: 'Go'},
  {id: 'PHP', short: 'PHP'},
];

const OUTPUT_LANGUAGES = [
  {id: 'same', label: 'Same as input'},
  ...LANGUAGES.filter((l) => l.id !== 'auto'),
];

const STATUS_STYLE: Record<
  CodeCheckResult['overallStatus'],
  {textClass: string; surfaceClass: string; borderClass: string}
> = {
  'Critical issues': {
    textClass: 'text-[#F87171]',
    surfaceClass: 'bg-[#F87171]/[0.09]',
    borderClass: 'border-[#F87171]/30',
  },
  'Needs fixes': {
    textClass: 'text-[#FB923C]',
    surfaceClass: 'bg-[#FB923C]/[0.09]',
    borderClass: 'border-[#FB923C]/30',
  },
  'Minor improvements': {
    textClass: 'text-[#FBBF24]',
    surfaceClass: 'bg-[#FBBF24]/[0.09]',
    borderClass: 'border-[#FBBF24]/30',
  },
  'Looks solid': {
    textClass: 'text-[#34D399]',
    surfaceClass: 'bg-[#34D399]/[0.09]',
    borderClass: 'border-[#34D399]/30',
  },
};

const CODE_HISTORY_KEY = 'diffguard_code_checks_v1';

function loadHistory(): CodeCheckResult[] {
  try {
    const raw = window.localStorage.getItem(CODE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const GRADE_STYLE: Record<
  CodeGrade,
  {textClass: string; stroke: string; fill: string}
> = {
  'A+': {textClass: 'text-[#34D399]', stroke: '#34D399', fill: '#34D399'},
  A: {textClass: 'text-[#34D399]', stroke: '#34D399', fill: '#34D399'},
  B: {textClass: 'text-[#38BDF8]', stroke: '#38BDF8', fill: '#38BDF8'},
  C: {textClass: 'text-[#FBBF24]', stroke: '#FBBF24', fill: '#FBBF24'},
  D: {textClass: 'text-[#FB923C]', stroke: '#FB923C', fill: '#FB923C'},
  F: {textClass: 'text-[#F87171]', stroke: '#F87171', fill: '#F87171'},
};

function clampScore(value: unknown, min: number, max: number, fallback: number): number {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function gradeFromScore(score: number): CodeGrade {
  if (score >= 95) return 'A+';
  if (score >= 88) return 'A';
  if (score >= 75) return 'B';
  if (score >= 55) return 'C';
  if (score >= 35) return 'D';
  return 'F';
}

function resolveRating(item: Pick<CodeCheckResult, 'rating' | 'overallStatus' | 'problems'>): CodeRating {
  if (item.rating && typeof item.rating.score === 'number') {
    const score = clampScore(item.rating.score, 0, 100, 70);
    const validGrades: CodeGrade[] = ['A+', 'A', 'B', 'C', 'D', 'F'];
    const grade = validGrades.includes(item.rating.grade) ? item.rating.grade : gradeFromScore(score);
    const fallbackTen = Math.max(1, Math.round(score / 10));
    return {
      score,
      grade,
      label: item.rating.label || 'Code rated',
      reason: item.rating.reason || 'Scored on correctness, security, readability, and performance.',
      breakdown: {
        correctness: clampScore(item.rating.breakdown?.correctness, 1, 10, fallbackTen),
        security: clampScore(item.rating.breakdown?.security, 1, 10, fallbackTen),
        readability: clampScore(item.rating.breakdown?.readability, 1, 10, fallbackTen),
        performance: clampScore(item.rating.breakdown?.performance, 1, 10, fallbackTen),
      },
    };
  }

  let penalty = 0;
  let securityPenalty = 0;
  for (const p of item.problems) {
    if (p.severity === 'critical') penalty += 26;
    else if (p.severity === 'high') penalty += 16;
    else if (p.severity === 'moderate') penalty += 9;
    else penalty += 4;
    if (/security/i.test(p.category)) {
      securityPenalty += p.severity === 'critical' ? 4 : p.severity === 'high' ? 3 : 1;
    }
  }
  const base = item.overallStatus === 'Looks solid' ? 95 : 92;
  const score = Math.max(10, Math.min(100, base - penalty));
  const grade = gradeFromScore(score);
  const label =
    score >= 95
      ? 'Clean & ready'
      : score >= 88
        ? 'Great code'
        : score >= 75
          ? 'Solid work'
          : score >= 55
            ? 'Needs polish'
            : score >= 35
              ? 'Needs fixes'
              : 'Risky code';
  const baseTen = Math.max(1, Math.min(10, Math.round(score / 10)));
  return {
    score,
    grade,
    label,
    reason:
      item.problems.length === 0
        ? 'No issues detected — clean, readable, and ready to use.'
        : `Estimated from ${item.problems.length} detected ${item.problems.length === 1 ? 'problem' : 'problems'}.`,
    breakdown: {
      correctness: Math.max(1, Math.min(10, baseTen)),
      security: Math.max(1, Math.min(10, 10 - securityPenalty)),
      readability: Math.max(1, Math.min(10, Math.min(10, baseTen + (score >= 55 ? 1 : 0)))),
      performance: Math.max(1, Math.min(10, baseTen)),
    },
  };
}

function barColor(val: number): string {
  if (val >= 8) return '#34D399';
  if (val >= 6) return '#38BDF8';
  if (val >= 4) return '#FBBF24';
  return '#F87171';
}

function ProblemGlyph({severity}: {severity: RiskLevel}) {
  if (severity === 'critical') return <AlertOctagon className="h-4 w-4 shrink-0" />;
  if (severity === 'high') return <ShieldAlert className="h-4 w-4 shrink-0" />;
  if (severity === 'moderate') return <AlertTriangle className="h-4 w-4 shrink-0" />;
  return <Info className="h-4 w-4 shrink-0" />;
}

function applyProblemFix(
  sourceCode: string,
  problem: CodeProblem,
): {updated: string; applied: boolean} {
  const snippet = problem.fixedSnippet.replace(/\r\n/g, '\n');
  if (!snippet.trim()) {
    return {updated: sourceCode, applied: false};
  }

  const normalizedSource = sourceCode.replace(/\r\n/g, '\n');
  const problemBlock = problem.problemCode.replace(/\r\n/g, '\n');

  // 1. Exact block replacement
  if (problemBlock.trim() && normalizedSource.includes(problemBlock)) {
    return {
      updated: normalizedSource.replace(problemBlock, snippet),
      applied: true,
    };
  }

  // 2. Trimmed multi-line match (preserving indentation)
  const srcLines = normalizedSource.split('\n');
  const targetLines = problemBlock
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const reindent = (text: string, indent: string) => {
    const outLines = text.split('\n');
    const firstNonEmpty = outLines.find((l) => l.trim().length > 0) ?? '';
    const baseIndent = firstNonEmpty.match(/^\s*/)?.[0] ?? '';
    return outLines.map((line) => {
      if (!line.trim()) return '';
      const stripped = line.startsWith(baseIndent) ? line.slice(baseIndent.length) : line.trimStart();
      return `${indent}${stripped}`;
    });
  };

  if (targetLines.length > 0) {
    // Search closest match around problem.line first
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i <= srcLines.length - targetLines.length; i++) {
      let matches = true;
      for (let j = 0; j < targetLines.length; j++) {
        if (srcLines[i + j].trim() !== targetLines[j]) {
          matches = false;
          break;
        }
      }
      if (matches) {
        const dist = Math.abs(i - Math.max(0, problem.line - 1));
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
    }

    if (bestIdx !== -1) {
      const indent = srcLines[bestIdx].match(/^\s*/)?.[0] ?? '';
      const replacement = reindent(snippet, indent);
      srcLines.splice(bestIdx, targetLines.length, ...replacement);
      return {updated: srcLines.join('\n'), applied: true};
    }
  }

  // 3. Fallback: replace the flagged line number directly
  const lineIdx = Math.max(0, problem.line - 1);
  if (lineIdx < srcLines.length) {
    const indent = srcLines[lineIdx].match(/^\s*/)?.[0] ?? '';
    const replacement = reindent(snippet, indent);
    srcLines.splice(lineIdx, 1, ...replacement);
    return {updated: srcLines.join('\n'), applied: true};
  }

  return {updated: sourceCode, applied: false};
}

function CodeRatingCard({rating, cardKey}: {rating: CodeRating; cardKey: string}) {
  const gradeStyle = GRADE_STYLE[rating.grade];
  const offset = 100 - Math.max(0, Math.min(100, rating.score));
  const categories: Array<{label: string; value: number; delayClass: string}> = [
    {label: 'Correctness', value: rating.breakdown.correctness, delayClass: 'animate-stagger-1'},
    {label: 'Security', value: rating.breakdown.security, delayClass: 'animate-stagger-2'},
    {label: 'Readability', value: rating.breakdown.readability, delayClass: 'animate-stagger-3'},
    {label: 'Performance', value: rating.breakdown.performance, delayClass: 'animate-stagger-4'},
  ];

  return (
    <div
      key={cardKey}
      className="rounded-xl border border-white/10 bg-[#0B0F17] p-3.5 sm:p-4 animate-card-reveal"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {/* Circular Score Ring */}
        <div className="flex items-center gap-3.5 shrink-0">
          <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden="true">
              <circle
                cx="40"
                cy="40"
                r="33"
                fill="none"
                stroke="rgba(148,163,184,0.14)"
                strokeWidth="7"
              />
              <circle
                cx="40"
                cy="40"
                r="33"
                fill="none"
                stroke={gradeStyle.stroke}
                strokeWidth="7"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={offset}
                className="animate-rating-ring"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`font-display text-2xl font-bold leading-none ${gradeStyle.textClass}`}>
                {rating.grade}
              </span>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums mt-0.5">
                {rating.score}/100
              </span>
            </div>
          </div>

          <div className="sm:hidden space-y-0.5 min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Code rating
            </div>
            <div className="text-base font-semibold text-white">{rating.label}</div>
            <p className="text-xs text-slate-400 leading-snug">{rating.reason}</p>
          </div>
        </div>

        {/* Summary + Breakdown */}
        <div className="flex-1 min-w-0 space-y-3">
          <div className="hidden sm:block space-y-0.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Code rating
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className={`font-semibold ${gradeStyle.textClass}`}>{rating.label}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{rating.reason}</p>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
            {categories.map((cat) => (
              <div key={cat.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">{cat.label}</span>
                  <span className="font-mono text-slate-200 tabular-nums">{cat.value}/10</span>
                </div>
                <svg
                  viewBox="0 0 100 6"
                  preserveAspectRatio="none"
                  className="w-full h-1.5 rounded-full overflow-hidden block"
                  aria-label={`${cat.label} ${cat.value} out of 10`}
                >
                  <rect width="100" height="6" rx="3" fill="rgba(148,163,184,0.14)" />
                  <rect
                    width={cat.value * 10}
                    height="6"
                    rx="3"
                    fill={barColor(cat.value)}
                    className={`animate-rating-bar ${cat.delayClass}`}
                  />
                </svg>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CodeChecker({onCopyText, onNotify}: CodeCheckerProps) {
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('auto');
  const [targetLanguage, setTargetLanguage] = useState('same');
  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<CodeCheckResult[]>(loadHistory);
  const [result, setResult] = useState<CodeCheckResult | null>(null);
  const [resultTab, setResultTab] = useState<'problems' | 'fixed'>('problems');

  useEffect(() => {
    try {
      window.localStorage.setItem(CODE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore storage errors
    }
  }, [history]);

  const problemLines = useMemo(() => {
    if (!result) return new Set<number>();
    return new Set(result.problems.map((p) => p.line));
  }, [result]);

  const lineCount = useMemo(() => {
    if (!code) return 0;
    return code.split(/\r?\n/).length;
  }, [code]);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Paste your code in the editor first to find problems.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/check-code', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          code: trimmed,
          language,
          targetLanguage,
          goal: goal.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not check your code right now.');
      }

      const problemsRaw = Array.isArray(data.problems) ? data.problems : [];
      const parsedProblems: CodeProblem[] = problemsRaw.map(
        (p: Record<string, unknown>, idx: number) => ({
          id: `cp-${Date.now()}-${idx}`,
          severity: (['critical', 'high', 'moderate', 'low'].includes(String(p.severity))
            ? String(p.severity)
            : 'moderate') as RiskLevel,
          category: String(p.category || 'Bug'),
          line: Number.isFinite(Number(p.line)) ? Number(p.line) : 1,
          title: String(p.title || 'Potential issue found'),
          explanation: String(p.explanation || ''),
          howToFix: String(p.howToFix || ''),
          problemCode: String(p.problemCode || ''),
          fixedSnippet: String(p.fixedSnippet || ''),
        }),
      );

      const nextStatus: CodeCheckResult['overallStatus'] =
        data.overallStatus === 'Critical issues' ||
        data.overallStatus === 'Needs fixes' ||
        data.overallStatus === 'Minor improvements' ||
        data.overallStatus === 'Looks solid'
          ? data.overallStatus
          : parsedProblems.length > 0
            ? 'Needs fixes'
            : 'Looks solid';

      const nextRating = resolveRating({
        rating: data.rating as CodeRating | undefined,
        overallStatus: nextStatus,
        problems: parsedProblems,
      });

      const nextResult: CodeCheckResult = {
        id: `cc-${Date.now()}`,
        language: String(data.detectedLanguage || (language === 'auto' ? 'Code' : language)),
        ...(typeof data.outputLanguage === 'string' && data.outputLanguage.trim()
          ? {outputLanguage: data.outputLanguage.trim()}
          : {}),
        goal: goal.trim(),
        originalCode: trimmed,
        overallStatus: nextStatus,
        summary: String(data.summary || 'Check complete.'),
        rating: nextRating,
        problems: [...parsedProblems].sort(
          (a, b) => SEVERITY_META[a.severity].order - SEVERITY_META[b.severity].order,
        ),
        fixedCode:
          typeof data.fixedCode === 'string' && data.fixedCode.trim()
            ? data.fixedCode
            : trimmed,
        checkedAt: new Date().toISOString(),
      };

      setResult(nextResult);
      setResultTab('problems');
      setHistory((prev) => [nextResult, ...prev].slice(0, 12));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check your code right now.');
    } finally {
      setLoading(false);
    }
  };

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  const handleFixProblem = (problem: CodeProblem) => {
    if (!result || problem.fixed) return;
    const {updated, applied} = applyProblemFix(code, problem);
    if (!applied) {
      notify('Could not match that line automatically. Use Fix all or copy the snippet.');
      return;
    }

    setCode(updated);
    const updatedProblems = result.problems.map((p) =>
      p.id === problem.id ? {...p, fixed: true} : p,
    );
    const updatedResult: CodeCheckResult = {
      ...result,
      problems: updatedProblems,
    };
    setResult(updatedResult);
    setHistory((prev) => prev.map((h) => (h.id === updatedResult.id ? updatedResult : h)));

    const remaining = updatedProblems.filter((p) => !p.fixed).length;
    if (remaining === 0) {
      notify('All problems fixed in your editor');
    } else {
      notify(`Fixed line ${problem.line} (${remaining} left)`);
    }
  };

  const handleFixAll = () => {
    if (!result) return;
    setCode(result.fixedCode);
    if (result.outputLanguage && LANGUAGES.some((l) => l.id === result.outputLanguage)) {
      setLanguage(result.outputLanguage);
      setTargetLanguage('same');
    }
    const updatedResult: CodeCheckResult = {
      ...result,
      problems: result.problems.map((p) => ({...p, fixed: true})),
    };
    setResult(updatedResult);
    setHistory((prev) => prev.map((h) => (h.id === updatedResult.id ? updatedResult : h)));
    notify(
      result.problems.length === 1
        ? 'Fixed 1 problem in your editor'
        : `Fixed all ${result.problems.length} problems in your editor`,
    );
  };

  const handleRevertOriginal = () => {
    if (!result) return;
    setCode(result.originalCode);
    const resetResult: CodeCheckResult = {
      ...result,
      problems: result.problems.map((p) => ({...p, fixed: false})),
    };
    setResult(resetResult);
    setHistory((prev) => prev.map((h) => (h.id === resetResult.id ? resetResult : h)));
    notify('Restored original code');
  };

  const handleUseFixedCode = () => {
    handleFixAll();
  };

  const handleClear = () => {
    setCode('');
    setGoal('');
    setResult(null);
    setError(null);
  };

  const handleLoadHistory = (item: CodeCheckResult) => {
    setCode(item.originalCode);
    setGoal(item.goal);
    if (LANGUAGES.some((l) => l.id === item.language)) {
      setLanguage(item.language);
    }
    setTargetLanguage(
      item.outputLanguage && OUTPUT_LANGUAGES.some((l) => l.id === item.outputLanguage)
        ? item.outputLanguage
        : 'same',
    );
    setResult(item);
    setResultTab('problems');
    setError(null);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (result?.id === id) {
      setResult(null);
    }
  };

  const statusStyle = result ? STATUS_STYLE[result.overallStatus] : null;

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 max-w-3xl">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Check homework, club &amp; project code fast
        </h1>
        <p className="text-sm text-slate-400">
          No git diff or repo setup needed. Paste a function, lab script, or config to get a 0–100
          rating, spot bugs or leaked keys, and apply one-click fixes in any of 18 languages.
        </p>
      </div>

      {/* Main Split Layout: Editor Left, Findings Right on Desktop; Stacked on Phone */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Left: Code Editor Form */}
        <form
          onSubmit={handleCheck}
          className="rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden flex flex-col"
        >
          <div className="px-4 py-3 border-b border-white/10 bg-[#121823] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[#38BDF8] shrink-0" />
              <span className="text-xs font-semibold text-white">Your code</span>
              {lineCount > 0 && (
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  · {lineCount} {lineCount === 1 ? 'line' : 'lines'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {(code || result) && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="p-4 space-y-3.5">
            {/* Prominent Input + Output Language Selectors */}
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0B0F17] p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-400">
                    Your code language
                  </span>
                  <select
                    id="code-lang-select"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#090C12] border border-white/10 text-xs font-medium text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-400">
                    Fixed code language needed
                  </span>
                  <select
                    id="code-target-lang-select"
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#090C12] border border-white/10 text-xs font-medium text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                  >
                    {OUTPUT_LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick language picker">
                {QUICK_LANGUAGES.map((q) => {
                  const active = language === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setLanguage(q.id)}
                      className={`btn-press px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                        active
                          ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#7DD3FC]'
                          : 'bg-[#090C12] border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/20'
                      }`}
                    >
                      {q.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              rows={13}
              spellCheck={false}
              placeholder="Paste your JavaScript, Python, TypeScript, Java, C++, Go, SQL, or any code here..."
              className="w-full p-3.5 rounded-xl bg-[#090C12] border border-white/10 font-mono text-[12.5px] leading-6 text-slate-100 placeholder:text-slate-600 focus:border-[#38BDF8] focus:outline-none resize-y"
            />

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-400">
                What should this code do? (optional)
              </span>
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g. Check grade calculator without division-by-zero crashes"
                className="w-full min-h-[40px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 text-xs sm:text-sm text-white placeholder:text-slate-600 focus:border-[#38BDF8] focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick review goals">
              {[
                'Catch leaked API keys',
                'Fix lab assignment bugs',
                'Check null / edge crashes',
                'Verify clean error handling',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGoal(preset)}
                  className={`btn-press px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    goal === preset
                      ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#7DD3FC]'
                      : 'bg-[#090C12] border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/20'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-[#F87171]/35 bg-[#F87171]/[0.08] px-3.5 py-2.5 text-xs sm:text-sm text-[#FCA5A5]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500 tabular-nums">
                {code.length.toLocaleString()} / 50,000 chars
              </span>
              <button
                type="submit"
                disabled={loading}
                className="btn-press min-h-[44px] inline-flex items-center gap-2 px-5 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] disabled:opacity-60 text-[#090C12] text-sm font-semibold whitespace-nowrap shrink-0"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Finding problems...
                  </>
                ) : (
                  <>
                    Find problems
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Right: Results Panel */}
        <section className="rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden min-h-[340px]">
          {loading ? (
            <div className="p-8 sm:p-10 space-y-5 animate-fade-in">
              <div className="flex items-center justify-center gap-2.5 text-[#38BDF8]">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-sm font-semibold text-white">Fast check & rating in progress...</span>
              </div>
              <div className="relative h-1.5 w-full max-w-xs mx-auto rounded-full bg-white/10 overflow-hidden">
                <div className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent animate-scan-sweep" />
              </div>
              <div className="space-y-2.5 max-w-md mx-auto pt-2" aria-hidden="true">
                <div className="h-3 w-3/4 rounded bg-white/[0.06]" />
                <div className="h-3 w-full rounded bg-white/[0.04]" />
                <div className="h-3 w-5/6 rounded bg-white/[0.06]" />
                <div className="h-16 w-full rounded-xl bg-white/[0.03] border border-white/[0.06] mt-3" />
              </div>
            </div>
          ) : !result ? (
            <div className="p-10 sm:p-12 text-center space-y-3">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400 mx-auto">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-white">Rating and problems appear here</h2>
              <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto leading-relaxed">
                Paste your code on the left and click <span className="text-slate-200 font-medium">Find problems</span> to get a quality rating out of 100, line-by-line explanations, and a ready-to-copy fixed version.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {/* Verdict Summary Header */}
              <div className="p-4 sm:p-5 space-y-3 bg-[#121823]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-md border font-semibold ${statusStyle?.surfaceClass} ${statusStyle?.borderClass} ${statusStyle?.textClass}`}
                    >
                      {result.overallStatus}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-slate-300">
                      {result.outputLanguage
                        ? `${result.language} → ${result.outputLanguage}`
                        : result.language}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {result.problems.length}{' '}
                      {result.problems.length === 1 ? 'problem' : 'problems'}
                    </span>
                  </div>

                  <div className="inline-flex items-center p-0.5 rounded-lg bg-[#090C12] border border-white/10">
                    <button
                      type="button"
                      onClick={() => setResultTab('problems')}
                      className={`min-h-[32px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        resultTab === 'problems'
                          ? 'bg-[#1A2332] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Problems ({result.problems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultTab('fixed')}
                      className={`min-h-[32px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        resultTab === 'fixed'
                          ? 'bg-[#1A2332] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Fixed code{result.outputLanguage ? ` (${result.outputLanguage})` : ''}
                    </button>
                  </div>
                </div>

                <CodeRatingCard rating={resolveRating(result)} cardKey={result.id} />

                <p className="text-sm text-slate-200 leading-relaxed">{result.summary}</p>

                {result.problems.length > 0 && (() => {
                  const unfixedCount = result.problems.filter((p) => !p.fixed).length;
                  const anyFixed = unfixedCount < result.problems.length;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/[0.08]">
                      <span className="text-xs text-slate-300 tabular-nums">
                        {unfixedCount === 0 ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#34D399]">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            All {result.problems.length} {result.problems.length === 1 ? 'problem' : 'problems'} fixed in editor
                          </span>
                        ) : (
                          <>
                            <span className="font-semibold text-white">{unfixedCount}</span>{' '}
                            of {result.problems.length}{' '}
                            {result.problems.length === 1 ? 'problem' : 'problems'} remaining
                          </>
                        )}
                      </span>

                      <div className="flex items-center gap-2">
                        {anyFixed && (
                          <button
                            type="button"
                            onClick={handleRevertOriginal}
                            className="btn-press min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-white/10 bg-[#090C12] hover:bg-white/5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset original
                          </button>
                        )}
                        {unfixedCount > 0 && (
                          <button
                            type="button"
                            onClick={handleFixAll}
                            className="btn-press min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#34D399] hover:bg-[#6EE7B7] text-[#090C12] text-xs font-semibold whitespace-nowrap"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            Fix all ({unfixedCount})
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {resultTab === 'problems' ? (
                <div key="res-problems" className="divide-y divide-white/[0.08] animate-view-enter">
                  {result.problems.length === 0 ? (
                    <div className="p-10 text-center space-y-2 animate-card-reveal">
                      <CheckCircle2 className="h-7 w-7 text-[#34D399] mx-auto" />
                      <h3 className="text-base font-semibold text-white">No problems found</h3>
                      <p className="text-sm text-slate-400">
                        This snippet looks clean with no obvious bugs or risky patterns.
                      </p>
                    </div>
                  ) : (
                    result.problems.map((problem, idx) => {
                      const meta = SEVERITY_META[problem.severity];
                      const beforeLines = problem.problemCode
                        ? problem.problemCode.split('\n')
                        : [];
                      const afterLines = problem.fixedSnippet
                        ? problem.fixedSnippet.split('\n')
                        : [];

                      return (
                        <div
                          key={problem.id}
                          className={`p-4 sm:p-5 space-y-3 animate-card-reveal transition-colors ${
                            problem.fixed ? 'bg-[#34D399]/[0.03]' : ''
                          } ${
                            idx === 0
                              ? 'animate-stagger-1'
                              : idx === 1
                                ? 'animate-stagger-2'
                                : idx === 2
                                  ? 'animate-stagger-3'
                                  : 'animate-stagger-4'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2.5">
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                <span
                                  className={`inline-flex items-center gap-1.5 font-semibold ${
                                    problem.fixed ? 'text-[#34D399]' : meta.textClass
                                  }`}
                                >
                                  {problem.fixed ? (
                                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  ) : (
                                    <ProblemGlyph severity={problem.severity} />
                                  )}
                                  {problem.fixed ? 'Fixed' : meta.label}
                                </span>
                                <span className="text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-300">{problem.category}</span>
                                <span className="text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-mono text-slate-400 tabular-nums">
                                  Line {problem.line}
                                </span>
                              </div>
                              <h3
                                className={`text-[15px] font-semibold leading-snug ${
                                  problem.fixed ? 'text-slate-300 line-through decoration-[#34D399]/50' : 'text-white'
                                }`}
                              >
                                {problem.title}
                              </h3>
                            </div>

                            {problem.fixed ? (
                              <span className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-[#34D399]/10 border border-[#34D399]/30 text-xs font-semibold text-[#34D399] whitespace-nowrap shrink-0">
                                <Check className="h-3.5 w-3.5" />
                                Fixed
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleFixProblem(problem)}
                                disabled={!problem.fixedSnippet.trim()}
                                className="btn-press inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-[#34D399] hover:bg-[#6EE7B7] disabled:opacity-40 text-[#090C12] text-xs font-semibold whitespace-nowrap shrink-0"
                              >
                                <Wrench className="h-3.5 w-3.5" />
                                Fix this
                              </button>
                            )}
                          </div>

                          <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                            {problem.explanation}
                          </p>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            <span className="text-slate-200 font-medium">How to fix: </span>
                            {problem.howToFix}
                          </p>

                          {(beforeLines.length > 0 || afterLines.length > 0) && (
                            <div className="rounded-xl overflow-hidden border border-white/10 bg-[#090C12]">
                              <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 bg-[#121823]">
                                <span className="text-[11px] font-medium text-slate-400">
                                  Before and after
                                </span>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onCopyText(problem.fixedSnippet, 'Fixed snippet copied')
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
                                  >
                                    <Copy className="h-3 w-3" />
                                    Copy fix
                                  </button>
                                </div>
                              </div>
                              <div className="overflow-x-auto py-1 font-mono text-[12px] leading-5">
                                {beforeLines.map((line, i) => (
                                  <div
                                    key={`pb-${i}`}
                                    className="px-3 py-0.5 bg-[#F87171]/[0.11] text-[#FCA5A5] whitespace-pre"
                                  >
                                    <span className="inline-block w-4 select-none text-[#F87171]">
                                      -
                                    </span>
                                    {line}
                                  </div>
                                ))}
                                {afterLines.map((line, i) => (
                                  <div
                                    key={`pa-${i}`}
                                    className="px-3 py-0.5 bg-[#34D399]/[0.11] text-[#A7F3D0] whitespace-pre"
                                  >
                                    <span className="inline-block w-4 select-none text-[#34D399]">
                                      +
                                    </span>
                                    {line}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                /* Fixed Code Full View */
                <div key="res-fixed" className="p-4 sm:p-5 space-y-3 animate-view-enter">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">
                      {result.outputLanguage
                        ? `Corrected code converted to ${result.outputLanguage}, ready to copy.`
                        : 'Complete corrected code ready to paste back into your project.'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleUseFixedCode}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-white/10 bg-[#141B26] hover:bg-[#1A2332] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Replace editor
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyText(result.fixedCode, 'Fixed code copied')}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#34D399] hover:bg-[#6EE7B7] text-[#090C12] text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Copy all
                      </button>
                    </div>
                  </div>
                  <div className="rounded-xl overflow-hidden border border-white/10 bg-[#090C12] overflow-x-auto">
                    <pre className="py-2 font-mono text-[12px] leading-6 text-[#D1FAE5]">
                      {result.fixedCode.split(/\r?\n/).map((line, i) => (
                        <div key={`fc-${i}`} className="flex px-3 hover:bg-white/[0.03]">
                          <span className="w-8 shrink-0 text-right pr-3 text-slate-600 select-none tabular-nums">
                            {i + 1}
                          </span>
                          <span className="whitespace-pre pr-4">{line}</span>
                        </div>
                      ))}
                    </pre>
                  </div>
                </div>
              )}

              {/* Quick Annotated Line Preview */}
              {resultTab === 'problems' && result.problems.length > 0 && (
                <div className="p-4 sm:p-5 space-y-2 bg-[#0B0F17]">
                  <div className="text-xs font-medium text-slate-400">
                    Your submitted lines (flagged lines highlighted)
                  </div>
                  <div className="rounded-xl overflow-hidden border border-white/10 bg-[#090C12] overflow-x-auto max-h-60 overflow-y-auto">
                    <div className="py-1 font-mono text-[11.5px] leading-5">
                      {result.originalCode.split(/\r?\n/).map((line, idx) => {
                        const lineNum = idx + 1;
                        const flagged = problemLines.has(lineNum);
                        return (
                          <div
                            key={`orig-${lineNum}`}
                            className={`flex px-3 ${
                              flagged
                                ? 'bg-[#F87171]/[0.12] text-[#FECACA]'
                                : 'text-slate-400'
                            }`}
                          >
                            <span
                              className={`w-8 shrink-0 text-right pr-3 select-none tabular-nums ${
                                flagged ? 'text-[#F87171] font-semibold' : 'text-slate-600'
                              }`}
                            >
                              {lineNum}
                            </span>
                            <span className="whitespace-pre pr-4">{line}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Recent Code Checks */}
      {history.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-300">Recent code checks</h2>
          <div className="rounded-2xl border border-white/10 bg-[#0F141D] divide-y divide-white/[0.06] overflow-hidden">
            {history.map((item) => {
              const st = STATUS_STYLE[item.overallStatus];
              const itemRating = resolveRating(item);
              const gStyle = GRADE_STYLE[itemRating.grade];
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadHistory(item)}
                    className="flex-1 min-w-0 text-left space-y-0.5"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-mono font-bold tabular-nums ${gStyle.textClass}`}>
                        {itemRating.grade} · {itemRating.score}/100
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className={`font-semibold ${st.textClass}`}>
                        {item.overallStatus}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-300">
                        {item.outputLanguage
                          ? `${item.language} → ${item.outputLanguage}`
                          : item.language}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {item.problems.length} {item.problems.length === 1 ? 'problem' : 'problems'}
                      </span>
                      <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="hidden sm:inline text-slate-500 tabular-nums">
                        {formatRelativeTime(item.checkedAt)}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-slate-400 truncate">
                      {item.goal || item.originalCode.split('\n')[0]}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteHistory(item.id)}
                    aria-label="Delete code check"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#F87171] hover:bg-[#F87171]/10 transition-colors shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
