import {useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {type GitHubChallengeResponse, type VerifiedGitHubRepo} from '../types/diffguard';
import {safeExternalUrl} from '../utils/diffParser';

interface GitHubOwnerVerifierProps {
  repoUrl: string;
  onRepoUrlChange: (url: string) => void;
  verifiedRepo: VerifiedGitHubRepo | null;
  onVerified: (repo: VerifiedGitHubRepo) => void;
  onClearVerification: () => void;
  onPrDiffFetched: (payload: {
    title: string;
    baseBranch: string;
    headBranch: string;
    rawDiff: string;
  }) => void;
  onNotify: (msg: string) => void;
}

export function GitHubOwnerVerifier({
  repoUrl,
  onRepoUrlChange,
  verifiedRepo,
  onVerified,
  onClearVerification,
  onPrDiffFetched,
  onNotify,
}: GitHubOwnerVerifierProps) {
  const [challenge, setChallenge] = useState<GitHubChallengeResponse | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [fetchingPr, setFetchingPr] = useState(false);
  const [prNumber, setPrNumber] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleRequestChallenge = async () => {
    const trimmed = repoUrl.trim();
    if (!trimmed) {
      setError('Enter your GitHub repository URL first.');
      return;
    }

    setLoadingChallenge(true);
    setError(null);
    setChallenge(null);

    try {
      const res = await fetch('/api/github/challenge', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url: trimmed}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not start repository verification.');
      }
      setChallenge(data as GitHubChallengeResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach GitHub right now.');
    } finally {
      setLoadingChallenge(false);
    }
  };

  const handleVerify = async () => {
    if (!challenge) return;
    setVerifying(true);
    setError(null);

    try {
      const res = await fetch('/api/github/verify', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({challengeId: challenge.challengeId}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Ownership proof not found yet.');
      }
      onVerified(data.verified as VerifiedGitHubRepo);
      setChallenge(null);
      onNotify(`Owner verified for ${data.verified.fullName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ownership check failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleFetchPr = async () => {
    if (!verifiedRepo) return;
    const cleaned = prNumber.trim().replace(/^#/, '');
    if (!cleaned || !/^\d+$/.test(cleaned)) {
      setError('Enter a numeric pull request number, such as 14.');
      return;
    }

    setFetchingPr(true);
    setError(null);
    try {
      const res = await fetch('/api/github/fetch-pr', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({verified: verifiedRepo, prNumber: cleaned}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not fetch pull request diff.');
      }
      onPrDiffFetched({
        title: String(data.title || `PR #${cleaned}`),
        baseBranch: String(data.baseBranch || 'main'),
        headBranch: String(data.headBranch || `pr-${cleaned}`),
        rawDiff: String(data.rawDiff || ''),
      });
      onNotify(
        data.truncated
          ? `Loaded PR #${cleaned} diff (truncated to 60k chars)`
          : `Loaded PR #${cleaned} diff from GitHub`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load PR diff.');
    } finally {
      setFetchingPr(false);
    }
  };

  const handleCopyToken = async () => {
    if (!challenge) return;
    try {
      await navigator.clipboard.writeText(challenge.token);
      onNotify('Verification token copied');
    } catch {
      onNotify('Select the token to copy it manually');
    }
  };

  const handleReset = () => {
    setChallenge(null);
    setError(null);
    setPrNumber('');
    onClearVerification();
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-4 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#38BDF8] shrink-0" />
            <span className="text-xs font-semibold text-white">
              GitHub repository URL
            </span>
            <span className="text-[11px] text-slate-500">· Ownership check required</span>
          </div>
          <p className="text-xs text-slate-400">
            Link a GitHub repository you own to attach verified ownership or pull a PR diff directly.
          </p>
        </div>

        {(verifiedRepo || repoUrl.trim()) && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap"
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      {/* Verified state */}
      {verifiedRepo ? (
        <div className="space-y-3 animate-card-reveal">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#34D399]/30 bg-[#34D399]/[0.07] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {safeExternalUrl(verifiedRepo.ownerAvatarUrl, ['avatars.githubusercontent.com']) ? (
                <img
                  src={safeExternalUrl(verifiedRepo.ownerAvatarUrl, ['avatars.githubusercontent.com'])!}
                  alt={verifiedRepo.owner}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full border border-white/10 shrink-0"
                />
              ) : (
                <ShieldCheck className="h-5 w-5 text-[#34D399] shrink-0" />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6EE7B7]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Owner verified · @{verifiedRepo.owner}
                </div>
                {safeExternalUrl(verifiedRepo.url, ['github.com', 'www.github.com']) ? (
                  <a
                    href={safeExternalUrl(verifiedRepo.url, ['github.com', 'www.github.com'])!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-xs text-slate-200 hover:text-white truncate max-w-full"
                  >
                    {verifiedRepo.fullName}
                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                  </a>
                ) : (
                  <span className="font-mono text-xs text-slate-200 truncate max-w-full">
                    {verifiedRepo.fullName}
                  </span>
                )}
              </div>
            </div>
            <span className="text-[11px] text-slate-400 whitespace-nowrap">
              Proof: {verifiedRepo.method === 'file' ? '.diffguard-verify' : verifiedRepo.method === 'readme' ? 'README.md' : 'Repo description'}
            </span>
          </div>

          {/* Optional Fetch PR Diff from Verified Repo */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={prNumber}
              onChange={(e) => setPrNumber(e.target.value)}
              placeholder="Optional: Pull request # (e.g. 12)"
              className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#090C12] border border-white/10 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none"
            />
            <button
              type="button"
              disabled={fetchingPr}
              onClick={handleFetchPr}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 rounded-lg border border-white/15 bg-[#141B26] hover:bg-[#1A2332] disabled:opacity-60 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              {fetchingPr ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading PR...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Load PR diff
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Input + Verification Challenge */
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={repoUrl}
              onChange={(e) => {
                onRepoUrlChange(e.target.value);
                if (challenge) setChallenge(null);
                setError(null);
              }}
              placeholder="https://github.com/owner/repository"
              className="flex-1 min-h-[42px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none"
            />
            <button
              type="button"
              disabled={loadingChallenge || !repoUrl.trim()}
              onClick={handleRequestChallenge}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 rounded-lg bg-[#1A2332] hover:bg-[#243044] disabled:opacity-50 border border-white/10 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              {loadingChallenge ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking repo...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
                  {challenge ? 'New token' : 'Verify owner'}
                </>
              )}
            </button>
          </div>

          {challenge && (
            <div className="animate-card-reveal rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/[0.06] p-3.5 space-y-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-white">
                  Prove you own <span className="font-mono text-[#7DD3FC]">{challenge.fullName}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Add this one-time token to <span className="font-mono text-white">.diffguard-verify</span> or{' '}
                  <span className="font-mono text-white">README.md</span> on the{' '}
                  <span className="font-mono text-white">{challenge.defaultBranch}</span> branch, or paste it into the repository <span className="text-white font-medium">About / Description</span> on GitHub.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-[#090C12] border border-white/10 font-mono text-xs text-[#6EE7B7] break-all select-all">
                  {challenge.token}
                </code>
                <button
                  type="button"
                  onClick={handleCopyToken}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border border-white/15 bg-[#0F141D] hover:bg-[#1A2332] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy token
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {safeExternalUrl(challenge.url, ['github.com', 'www.github.com']) && (
                  <a
                    href={safeExternalUrl(challenge.url, ['github.com', 'www.github.com'])!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#7DD3FC] hover:text-white transition-colors"
                  >
                    Open repository on GitHub
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  disabled={verifying}
                  onClick={handleVerify}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 rounded-lg bg-[#34D399] hover:bg-[#6EE7B7] disabled:opacity-60 text-[#090C12] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Verifying on GitHub...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm ownership
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-[#F87171]/30 bg-[#F87171]/[0.08] px-3 py-2 text-xs text-[#FCA5A5]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
