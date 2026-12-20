import {useMemo, useState} from 'react';
import {ArrowUpRight, CheckCircle2, History, Plus, Search, Trash2} from 'lucide-react';
import {type PullRequestAnalysis} from '../types/diffguard';
import {formatRelativeTime} from '../utils/diffParser';
import {SEVERITY_META, VERDICT_META} from './severity';

interface HistoryViewProps {
  items: PullRequestAnalysis[];
  activePrId: string | null;
  onSelectPr: (id: string) => void;
  onDeletePr: (id: string) => void;
  onStartNewCheck: () => void;
}

export function HistoryView({
  items,
  activePrId,
  onSelectPr,
  onDeletePr,
  onStartNewCheck,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.number.toLowerCase().includes(q) ||
        p.headBranch.toLowerCase().includes(q) ||
        p.repository.toLowerCase().includes(q),
    );
  }, [items, query]);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0F141D] p-10 sm:p-14 text-center space-y-4">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400 mx-auto">
          <History className="h-6 w-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-lg font-semibold text-white">No saved repo reviews yet</h2>
          <p className="text-sm text-slate-400">
            Completed PR risk checks for your club, class, and open-source repositories appear here
            in local browser storage.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartNewCheck}
          className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#090C12] text-sm font-semibold transition-colors"
        >
          <Plus className="h-4 w-4" />
          Start first PR check
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Checked pull requests</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            {items.length} saved {items.length === 1 ? 'review' : 'reviews'} stored locally in this browser.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title or branch..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#0F141D] border border-white/10 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none"
          />
        </div>
      </div>

      {/* Desktop Data Table */}
      <div className="hidden md:block rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/10 text-xs font-medium text-slate-400 bg-[#121823]">
              <th className="py-3 px-4">Pull request</th>
              <th className="py-3 px-4">Verdict</th>
              <th className="py-3 px-4 text-right">Risk score</th>
              <th className="py-3 px-4 text-right">Open risks</th>
              <th className="py-3 px-4 text-right">Missing tests</th>
              <th className="py-3 px-4 text-right">Checked</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] text-sm">
            {filtered.map((pr) => {
              const openFindings = pr.findings.filter((f) => !f.resolved && !f.dismissed).length;
              const verdict = VERDICT_META[pr.verdict];
              const isActive = pr.id === activePrId;
              return (
                <tr
                  key={pr.id}
                  className={`transition-colors ${
                    isActive ? 'bg-[#38BDF8]/[0.05]' : 'hover:bg-white/[0.025]'
                  }`}
                >
                  <td className="py-3.5 px-4 max-w-sm">
                    <button
                      type="button"
                      onClick={() => onSelectPr(pr.id)}
                      className="text-left group"
                    >
                      <div className="font-medium text-white group-hover:text-[#7DD3FC] transition-colors line-clamp-1">
                        <span className="font-mono text-slate-400 mr-2">{pr.number}</span>
                        {pr.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5 font-mono">
                        <span className="truncate">{pr.repository}</span>
                        {pr.github && (
                          <span className="inline-flex items-center gap-1 text-[#34D399] font-sans">
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            owner verified
                          </span>
                        )}
                      </div>
                    </button>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className={`text-xs font-semibold ${verdict.textClass}`}>
                      {pr.verdict}
                    </span>
                  </td>
                  <td
                    className={`py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums ${
                      SEVERITY_META[pr.overallRisk].textClass
                    }`}
                  >
                    {pr.riskScore}/100
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-200 tabular-nums">
                    {openFindings}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-200 tabular-nums">
                    {pr.missingTests.length}
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs text-slate-400 whitespace-nowrap tabular-nums">
                    {formatRelativeTime(pr.analyzedAt)}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectPr(pr.id)}
                        className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-[#38BDF8] hover:bg-[#38BDF8]/10 transition-colors"
                      >
                        Open
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePr(pr.id)}
                        aria-label={`Delete ${pr.title}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#F87171] hover:bg-[#F87171]/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-10 text-center text-sm text-slate-400">
            No checked pull requests match your search.
          </div>
        )}
      </div>

      {/* Mobile Touch Cards */}
      <div className="md:hidden divide-y divide-white/[0.08] rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden">
        {filtered.map((pr) => {
          const openFindings = pr.findings.filter((f) => !f.resolved && !f.dismissed).length;
          const verdict = VERDICT_META[pr.verdict];
          return (
            <div key={pr.id} className="p-4 flex items-start justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectPr(pr.id)}
                className="flex-1 min-w-0 text-left space-y-1.5"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-slate-400">{pr.number}</span>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className={`font-semibold ${verdict.textClass}`}>{pr.verdict}</span>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-slate-300 tabular-nums">{pr.riskScore}/100</span>
                </div>
                <div className="text-sm font-semibold text-white leading-snug">{pr.title}</div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {pr.github ? `Verified @${pr.github.owner} · ` : ''}
                  {openFindings} open {openFindings === 1 ? 'risk' : 'risks'} · {pr.missingTests.length} missing tests · {formatRelativeTime(pr.analyzedAt)}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onDeletePr(pr.id)}
                aria-label={`Delete ${pr.title}`}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-[#F87171]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-400">
            No checked pull requests match your search.
          </div>
        )}
      </div>
    </div>
  );
}
