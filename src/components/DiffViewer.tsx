import {useMemo, useState} from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  FileCode2,
  Info,
  RotateCcw,
  Rows3,
  ShieldAlert,
  X,
} from 'lucide-react';
import {type DiffFile, type DiffLine, type RiskFinding} from '../types/diffguard';
import {SEVERITY_META} from './severity';

interface DiffViewerProps {
  file: DiffFile;
  findings: RiskFinding[];
  highlightFindingId?: string | null;
  onToggleResolve: (findingId: string) => void;
  onToggleDismiss: (findingId: string) => void;
  onCopyText: (text: string, label: string) => void;
}

type LineFilter = 'all' | 'changes' | 'risks';

function SeverityIcon({severity}: {severity: RiskFinding['severity']}) {
  if (severity === 'critical') return <AlertOctagon className="h-4 w-4 shrink-0" />;
  if (severity === 'high') return <ShieldAlert className="h-4 w-4 shrink-0" />;
  if (severity === 'moderate') return <AlertTriangle className="h-4 w-4 shrink-0" />;
  return <Info className="h-4 w-4 shrink-0" />;
}

interface InlineFindingCardProps {
  finding: RiskFinding;
  isHighlighted: boolean;
  onToggleResolve: (findingId: string) => void;
  onToggleDismiss: (findingId: string) => void;
  onCopyText: (text: string, label: string) => void;
}

function InlineFindingCard({
  finding,
  isHighlighted,
  onToggleResolve,
  onToggleDismiss,
  onCopyText,
}: InlineFindingCardProps) {
  const meta = SEVERITY_META[finding.severity];
  const [showPatch, setShowPatch] = useState(true);

  const isClosed = finding.resolved || finding.dismissed;
  const beforeLines = finding.beforeCode ? finding.beforeCode.split('\n') : [];
  const afterLines = finding.afterCode ? finding.afterCode.split('\n') : [];

  const handleCopyPatch = () => {
    const patch = [
      ...beforeLines.map((l) => `- ${l}`),
      ...afterLines.map((l) => `+ ${l}`),
    ].join('\n');
    onCopyText(patch || finding.afterCode, 'Suggested patch copied');
  };

  return (
    <div
      id={`inline-finding-${finding.id}`}
      className={`animate-card-reveal my-2 mx-2 sm:mx-3 rounded-xl border transition-colors ${
        isClosed
          ? 'bg-[#0D131C] border-white/10 opacity-75'
          : `${meta.subtleBgClass} ${isHighlighted ? 'border-[#38BDF8]' : meta.ringClass}`
      }`}
    >
      <div className="p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  isClosed ? 'text-[#34D399]' : meta.textClass
                }`}
              >
                {isClosed ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <SeverityIcon severity={finding.severity} />
                )}
                {finding.resolved ? 'Resolved' : finding.dismissed ? 'Dismissed' : meta.label}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-300">{finding.category}</span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-slate-400 tabular-nums">Line {finding.line}</span>
            </div>
            <h4 className="text-sm font-semibold text-white leading-snug">{finding.title}</h4>
          </div>

          <button
            type="button"
            onClick={() => setShowPatch((prev) => !prev)}
            className="text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0 py-1 px-2"
          >
            {showPatch ? 'Hide fix' : 'View fix'}
          </button>
        </div>

        <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">{finding.summary}</p>
        <p className="text-xs text-slate-400 leading-relaxed">
          <span className="text-slate-200 font-medium">Impact: </span>
          {finding.impact}
        </p>

        {showPatch && (beforeLines.length > 0 || afterLines.length > 0) && (
          <div className="animate-card-reveal rounded-lg overflow-hidden border border-white/10 bg-[#090C12]">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10 bg-[#0D121B]">
              <span className="text-[11px] font-medium text-slate-400">Suggested patch</span>
              <button
                type="button"
                onClick={handleCopyPatch}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy fix
              </button>
            </div>
            <div className="overflow-x-auto py-1 font-mono text-[12px] leading-5">
              {beforeLines.map((line, idx) => (
                <div
                  key={`b-${idx}`}
                  className="px-3 py-0.5 bg-[#F87171]/[0.11] text-[#FCA5A5] whitespace-pre"
                >
                  <span className="inline-block w-4 select-none text-[#F87171]">-</span>
                  {line}
                </div>
              ))}
              {afterLines.map((line, idx) => (
                <div
                  key={`a-${idx}`}
                  className="px-3 py-0.5 bg-[#34D399]/[0.11] text-[#A7F3D0] whitespace-pre"
                >
                  <span className="inline-block w-4 select-none text-[#34D399]">+</span>
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => onToggleResolve(finding.id)}
            className={`min-h-[38px] lg:min-h-[34px] inline-flex items-center gap-1.5 px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
                Apply & resolve
              </>
            )}
          </button>

          {!finding.resolved && (
            <button
              type="button"
              onClick={() => onToggleDismiss(finding.id)}
              className="min-h-[38px] lg:min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              {finding.dismissed ? 'Restore' : 'Dismiss'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface SplitRow {
  left: DiffLine | null;
  right: DiffLine | null;
  hunk?: DiffLine;
  attachedFindings: RiskFinding[];
}

export function DiffViewer({
  file,
  findings,
  highlightFindingId,
  onToggleResolve,
  onToggleDismiss,
  onCopyText,
}: DiffViewerProps) {
  const [viewMode, setViewMode] = useState<'unified' | 'split'>('unified');
  const [filter, setFilter] = useState<LineFilter>('all');

  const fileFindings = useMemo(
    () => findings.filter((f) => f.file === file.path),
    [findings, file.path],
  );

  // Map each finding to the best matching line index in this file
  const {findingsByLineIndex, unmatchedFindings} = useMemo(() => {
    const map = new Map<number, RiskFinding[]>();
    const unmatched: RiskFinding[] = [];

    for (const f of fileFindings) {
      let targetIdx = file.lines.findIndex(
        (l) => l.newLine === f.line && (l.type === 'add' || l.type === 'context'),
      );
      if (targetIdx === -1) {
        // Fallback: closest line number
        let bestDiff = Infinity;
        file.lines.forEach((l, idx) => {
          if (typeof l.newLine === 'number') {
            const diff = Math.abs(l.newLine - f.line);
            if (diff < bestDiff && diff <= 12) {
              bestDiff = diff;
              targetIdx = idx;
            }
          }
        });
      }
      if (targetIdx !== -1) {
        const list = map.get(targetIdx) ?? [];
        list.push(f);
        map.set(targetIdx, list);
      } else {
        unmatched.push(f);
      }
    }

    return {findingsByLineIndex: map, unmatchedFindings: unmatched};
  }, [file.lines, fileFindings]);

  const splitRows = useMemo<SplitRow[]>(() => {
    const rows: SplitRow[] = [];
    let i = 0;
    while (i < file.lines.length) {
      const line = file.lines[i];
      if (line.type === 'hunk') {
        rows.push({left: null, right: null, hunk: line, attachedFindings: []});
        i++;
        continue;
      }
      if (line.type === 'remove') {
        const removes: Array<{line: DiffLine; idx: number}> = [];
        const adds: Array<{line: DiffLine; idx: number}> = [];
        while (i < file.lines.length && file.lines[i].type === 'remove') {
          removes.push({line: file.lines[i], idx: i});
          i++;
        }
        while (i < file.lines.length && file.lines[i].type === 'add') {
          adds.push({line: file.lines[i], idx: i});
          i++;
        }
        const max = Math.max(removes.length, adds.length);
        for (let k = 0; k < max; k++) {
          const rightItem = adds[k];
          const attached = rightItem ? findingsByLineIndex.get(rightItem.idx) ?? [] : [];
          rows.push({
            left: removes[k]?.line ?? null,
            right: rightItem?.line ?? null,
            attachedFindings: attached,
          });
        }
        continue;
      }
      rows.push({
        left: line.type === 'context' ? line : null,
        right: line,
        attachedFindings: findingsByLineIndex.get(i) ?? [],
      });
      i++;
    }
    return rows;
  }, [file.lines, findingsByLineIndex]);

  const openRiskCount = fileFindings.filter((f) => !f.resolved && !f.dismissed).length;

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden">
      {/* File Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#121823]">
        <div className="flex items-center gap-2.5 min-w-0">
          <FileCode2 className="h-4 w-4 text-slate-400 shrink-0" />
          <span className="font-mono text-xs sm:text-[13px] font-medium text-white truncate">
            {file.path}
          </span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline font-mono text-xs text-[#34D399] tabular-nums shrink-0">
            +{file.additions}
          </span>
          <span className="hidden sm:inline font-mono text-xs text-[#F87171] tabular-nums shrink-0">
            -{file.deletions}
          </span>
          {openRiskCount > 0 && (
            <>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline text-xs font-medium text-[#F87171] whitespace-nowrap shrink-0">
                {openRiskCount} open {openRiskCount === 1 ? 'risk' : 'risks'}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#090C12] border border-white/10">
            {(
              [
                {id: 'all', label: 'All'},
                {id: 'changes', label: 'Changes'},
                {id: 'risks', label: 'Risks'},
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === item.id
                    ? 'bg-[#1A2332] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="hidden lg:inline-flex items-center p-0.5 rounded-lg bg-[#090C12] border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('unified')}
              title="Unified diff"
              className={`inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'unified'
                  ? 'bg-[#1A2332] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Rows3 className="h-3.5 w-3.5" />
              Unified
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              title="Split diff"
              className={`inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'split'
                  ? 'bg-[#1A2332] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              Split
            </button>
          </div>
        </div>
      </div>

      {/* Unmatched file-level findings */}
      {unmatchedFindings.length > 0 && (
        <div className="border-b border-white/10 py-1 bg-[#0B0F17]">
          {unmatchedFindings.map((f) => (
            <InlineFindingCard
              key={f.id}
              finding={f}
              isHighlighted={highlightFindingId === f.id}
              onToggleResolve={onToggleResolve}
              onToggleDismiss={onToggleDismiss}
              onCopyText={onCopyText}
            />
          ))}
        </div>
      )}

      {/* Diff Code Area */}
      {filter === 'risks' && fileFindings.length === 0 ? (
        <div className="py-12 px-6 text-center space-y-2">
          <CheckCircle2 className="h-6 w-6 text-[#34D399] mx-auto" />
          <p className="text-sm font-medium text-white">No risk findings in this file</p>
          <p className="text-xs text-slate-400">
            Switch to All or Changes to inspect every modified line.
          </p>
        </div>
      ) : viewMode === 'split' ? (
        /* Desktop Split View */
        <div className="hidden lg:block overflow-x-auto bg-[#090C12]">
          <div className="min-w-[820px] font-mono text-[12.5px] leading-6">
            {splitRows.map((row, rowIdx) => {
              if (row.hunk) {
                if (filter === 'risks') return null;
                return (
                  <div
                    key={row.hunk.id}
                    className="px-4 py-1.5 bg-[#111827]/70 text-[#7DD3FC] text-xs border-y border-white/5"
                  >
                    {row.hunk.content}
                  </div>
                );
              }

              const hasChange = row.left?.type === 'remove' || row.right?.type === 'add';
              const hasRisk = row.attachedFindings.length > 0;
              if (filter === 'changes' && !hasChange && !hasRisk) return null;
              if (filter === 'risks' && !hasRisk) return null;

              const leftBg =
                row.left?.type === 'remove' ? 'bg-[#F87171]/[0.11] text-[#FECACA]' : 'text-slate-400';
              const rightBg =
                row.right?.type === 'add' ? 'bg-[#34D399]/[0.11] text-[#D1FAE5]' : 'text-slate-300';

              return (
                <div key={`split-${rowIdx}`}>
                  <div className="grid grid-cols-2 border-b border-white/[0.03]">
                    <div className={`flex min-w-0 border-r border-white/10 ${leftBg}`}>
                      <span className="w-11 shrink-0 select-none text-right pr-2.5 text-slate-600 tabular-nums">
                        {row.left?.oldLine ?? ''}
                      </span>
                      <span className="w-4 shrink-0 select-none text-center text-[#F87171]">
                        {row.left?.type === 'remove' ? '-' : ''}
                      </span>
                      <span className="flex-1 whitespace-pre pr-3">{row.left?.content ?? ''}</span>
                    </div>
                    <div className={`flex min-w-0 ${rightBg}`}>
                      <span className="w-11 shrink-0 select-none text-right pr-2.5 text-slate-600 tabular-nums">
                        {row.right?.newLine ?? ''}
                      </span>
                      <span className="w-4 shrink-0 select-none text-center text-[#34D399]">
                        {row.right?.type === 'add' ? '+' : ''}
                      </span>
                      <span className="flex-1 whitespace-pre pr-3">{row.right?.content ?? ''}</span>
                    </div>
                  </div>
                  {row.attachedFindings.map((f) => (
                    <InlineFindingCard
                      key={f.id}
                      finding={f}
                      isHighlighted={highlightFindingId === f.id}
                      onToggleResolve={onToggleResolve}
                      onToggleDismiss={onToggleDismiss}
                      onCopyText={onCopyText}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Unified View (always shown on mobile/tablet, and on desktop when Unified mode is selected) */}
      <div className={`${viewMode === 'split' ? 'lg:hidden' : 'block'} overflow-x-auto bg-[#090C12]`}>
        <div className="min-w-fit font-mono text-[12px] sm:text-[12.5px] leading-6">
          {file.lines.map((line, idx) => {
            const attached = findingsByLineIndex.get(idx) ?? [];
            const isRiskLine = attached.length > 0;
            const hasOpenRisk = attached.some((f) => !f.resolved && !f.dismissed);

            if (line.type === 'hunk') {
              if (filter === 'risks') return null;
              return (
                <div
                  key={line.id}
                  className="px-3 sm:px-4 py-1.5 bg-[#111827]/70 text-[#7DD3FC] text-[11px] sm:text-xs border-y border-white/5 whitespace-pre"
                >
                  {line.content}
                </div>
              );
            }

            if (filter === 'changes' && line.type === 'context' && !isRiskLine) return null;
            if (filter === 'risks' && !isRiskLine) return null;

            const lineBg =
              line.type === 'add'
                ? 'bg-[#34D399]/[0.10] text-[#D1FAE5]'
                : line.type === 'remove'
                  ? 'bg-[#F87171]/[0.10] text-[#FECACA]'
                  : 'text-slate-300';

            const prefix = line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' ';
            const prefixColor =
              line.type === 'add'
                ? 'text-[#34D399]'
                : line.type === 'remove'
                  ? 'text-[#F87171]'
                  : 'text-slate-600';

            return (
              <div key={line.id}>
                <div
                  className={`flex items-stretch hover:bg-white/[0.03] transition-colors ${lineBg} ${
                    hasOpenRisk ? 'ring-1 ring-inset ring-[#F87171]/35' : ''
                  }`}
                >
                  <span className="hidden sm:inline-block w-11 shrink-0 select-none text-right pr-2.5 text-slate-600 tabular-nums">
                    {line.oldLine ?? ''}
                  </span>
                  <span className="w-10 sm:w-11 shrink-0 select-none text-right pr-2 text-slate-500 tabular-nums">
                    {line.newLine ?? line.oldLine ?? ''}
                  </span>
                  <span className={`w-4 shrink-0 select-none text-center ${prefixColor}`}>
                    {prefix}
                  </span>
                  <span className="flex-1 whitespace-pre pr-4">{line.content}</span>
                </div>
                {attached.map((f) => (
                  <div key={f.id} className="max-w-[calc(100vw-2rem)] lg:max-w-none sticky left-0">
                    <InlineFindingCard
                      finding={f}
                      isHighlighted={highlightFindingId === f.id}
                      onToggleResolve={onToggleResolve}
                      onToggleDismiss={onToggleDismiss}
                      onCopyText={onCopyText}
                    />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
