import {useMemo, useState} from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {type RiskFinding, type RiskLevel} from '../types/diffguard';
import {SEVERITY_META} from './severity';

interface FindingsListProps {
  findings: RiskFinding[];
  onJumpToFileLine: (file: string, findingId: string) => void;
  onToggleResolve: (findingId: string) => void;
  onToggleDismiss: (findingId: string) => void;
  onCopyText: (text: string, label: string) => void;
}

type StatusFilter = 'open' | 'all' | 'resolved';

function SeverityGlyph({severity}: {severity: RiskLevel}) {
  if (severity === 'critical') return <AlertOctagon className="h-4 w-4 shrink-0" />;
  if (severity === 'high') return <ShieldAlert className="h-4 w-4 shrink-0" />;
  if (severity === 'moderate') return <AlertTriangle className="h-4 w-4 shrink-0" />;
  return <Info className="h-4 w-4 shrink-0" />;
}

export function FindingsList({
  findings,
  onJumpToFileLine,
  onToggleResolve,
  onToggleDismiss,
  onCopyText,
}: FindingsListProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
  const [severityFilter, setSeverityFilter] = useState<'all' | RiskLevel>('all');
  const [expandedId, setExpandedId] = useState<string | null>(findings[0]?.id ?? null);

  const filtered = useMemo(() => {
    return findings
      .filter((f) => {
        if (statusFilter === 'open' && (f.resolved || f.dismissed)) return false;
        if (statusFilter === 'resolved' && !f.resolved && !f.dismissed) return false;
        if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
        return true;
      })
      .sort((a, b) => SEVERITY_META[a.severity].order - SEVERITY_META[b.severity].order);
  }, [findings, statusFilter, severityFilter]);

  const openCount = findings.filter((f) => !f.resolved && !f.dismissed).length;
  const resolvedCount = findings.length - openCount;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0F141D] border border-white/10 w-fit">
          {(
            [
              {id: 'open', label: `Open (${openCount})`},
              {id: 'resolved', label: `Closed (${resolvedCount})`},
              {id: 'all', label: `All (${findings.length})`},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[36px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === tab.id
                  ? 'bg-[#1A2332] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(['all', 'critical', 'high', 'moderate', 'low'] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setSeverityFilter(level)}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                severityFilter === level
                  ? 'bg-[#1A2332] text-white border-white/15'
                  : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              {level === 'all' ? 'All severities' : SEVERITY_META[level].label}
            </button>
          ))}
        </div>
      </div>

      {/* Findings Rows */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0F141D] p-10 text-center space-y-2">
          <CheckCircle2 className="h-7 w-7 text-[#34D399] mx-auto" />
          <h3 className="text-base font-semibold text-white">No matching findings</h3>
          <p className="text-sm text-slate-400 max-w-sm mx-auto">
            {statusFilter === 'open'
              ? 'All risk findings in this filter have been resolved or dismissed.'
              : 'Try broadening your severity or status filter to inspect other items.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-[#0F141D] divide-y divide-white/[0.08] overflow-hidden">
          {filtered.map((finding) => {
            const meta = SEVERITY_META[finding.severity];
            const isExpanded = expandedId === finding.id;
            const isClosed = finding.resolved || finding.dismissed;
            const beforeLines = finding.beforeCode ? finding.beforeCode.split('\n') : [];
            const afterLines = finding.afterCode ? finding.afterCode.split('\n') : [];

            return (
              <div key={finding.id} className={isClosed ? 'opacity-75' : ''}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : finding.id)}
                  className="w-full min-h-[68px] px-4 sm:px-5 py-4 flex items-start justify-between gap-4 text-left hover:bg-white/[0.025] transition-colors"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          isClosed ? 'text-[#34D399]' : meta.textClass
                        }`}
                      >
                        {isClosed ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                        ) : (
                          <SeverityGlyph severity={finding.severity} />
                        )}
                        {finding.resolved
                          ? 'Resolved'
                          : finding.dismissed
                            ? 'Dismissed'
                            : meta.label}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-300">{finding.category}</span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-400 truncate max-w-[210px] sm:max-w-none tabular-nums">
                        {finding.file}:{finding.line}
                      </span>
                    </div>
                    <h4 className="text-[15px] font-semibold text-white leading-snug">
                      {finding.title}
                    </h4>
                  </div>

                  <span className="text-slate-400 pt-1 shrink-0">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="animate-card-reveal px-4 sm:px-5 pb-5 space-y-3.5 bg-[#0C1018]">
                    <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
                      {finding.summary}
                    </p>
                    <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed max-w-3xl">
                      <span className="text-slate-200 font-medium">Impact if merged: </span>
                      {finding.impact}
                    </p>

                    {(beforeLines.length > 0 || afterLines.length > 0) && (
                      <div className="rounded-xl overflow-hidden border border-white/10 bg-[#090C12]">
                        <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/10 bg-[#121823]">
                          <span className="text-xs font-medium text-slate-400">
                            Actionable fix diff
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const patch = [
                                ...beforeLines.map((l) => `- ${l}`),
                                ...afterLines.map((l) => `+ ${l}`),
                              ].join('\n');
                              onCopyText(patch, 'Fix patch copied');
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy patch
                          </button>
                        </div>
                        <div className="overflow-x-auto py-1.5 font-mono text-[12px] leading-5">
                          {beforeLines.map((line, i) => (
                            <div
                              key={`b-${i}`}
                              className="px-3.5 py-0.5 bg-[#F87171]/[0.11] text-[#FCA5A5] whitespace-pre"
                            >
                              <span className="inline-block w-4 select-none text-[#F87171]">-</span>
                              {line}
                            </div>
                          ))}
                          {afterLines.map((line, i) => (
                            <div
                              key={`a-${i}`}
                              className="px-3.5 py-0.5 bg-[#34D399]/[0.11] text-[#A7F3D0] whitespace-pre"
                            >
                              <span className="inline-block w-4 select-none text-[#34D399]">+</span>
                              {line}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onJumpToFileLine(finding.file, finding.id)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#38BDF8]/15 text-[#7DD3FC] hover:bg-[#38BDF8]/25 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      >
                        Open in diff
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleResolve(finding.id)}
                        className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          finding.resolved
                            ? 'bg-white/5 text-slate-200 hover:bg-white/10'
                            : 'bg-[#34D399]/15 text-[#6EE7B7] hover:bg-[#34D399]/25'
                        }`}
                      >
                        {finding.resolved ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reopen
                          </>
                        ) : (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Mark resolved
                          </>
                        )}
                      </button>

                      {!finding.resolved && (
                        <button
                          type="button"
                          onClick={() => onToggleDismiss(finding.id)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
                        >
                          <X className="h-3.5 w-3.5" />
                          {finding.dismissed ? 'Restore' : 'Dismiss'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
