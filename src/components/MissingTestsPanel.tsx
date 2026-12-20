import {useState} from 'react';
import {AlertTriangle, CheckCircle2, Copy, FlaskConical, Loader2, Wand2} from 'lucide-react';
import {type MissingTest} from '../types/diffguard';
import {PRIORITY_META} from './severity';

interface MissingTestsPanelProps {
  prTitle: string;
  rawDiff: string;
  missingTests: MissingTest[];
  onTestGenerated: (testId: string, updatedCode: string, suggestedTestFile: string) => void;
  onCopyText: (text: string, label: string) => void;
}

export function MissingTestsPanel({
  prTitle,
  rawDiff,
  missingTests,
  onTestGenerated,
  onCopyText,
}: MissingTestsPanelProps) {
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  const handleGenerate = async (test: MissingTest) => {
    setGeneratingId(test.id);
    setErrorById((prev) => {
      const next = {...prev};
      delete next[test.id];
      return next;
    });

    try {
      const res = await fetch('/api/generate-test', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          prTitle,
          file: test.file,
          target: test.target,
          scenario: test.scenario,
          rawDiffExcerpt: rawDiff,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not generate unit test right now.');
      }
      onTestGenerated(
        test.id,
        typeof data.testCode === 'string' ? data.testCode : test.starterCode,
        typeof data.suggestedTestFile === 'string'
          ? data.suggestedTestFile
          : test.suggestedTestFile,
      );
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [test.id]: err instanceof Error ? err.message : 'Test generation failed.',
      }));
    } finally {
      setGeneratingId(null);
    }
  };

  if (missingTests.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0F141D] p-10 text-center space-y-2">
        <CheckCircle2 className="h-7 w-7 text-[#34D399] mx-auto" />
        <h3 className="text-base font-semibold text-white">No missing test gaps detected</h3>
        <p className="text-sm text-slate-400">
          Every changed branch in this pull request has test recommendations covered.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-white">Missing test coverage</h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Actionable scenarios missing assertions before merge. Expand any gap into a full test suite.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const bundle = missingTests
              .map((t) => `// ${t.suggestedTestFile} — ${t.scenario}\n${t.starterCode}`)
              .join('\n\n');
            onCopyText(bundle, 'All starter tests copied');
          }}
          className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 px-3.5 rounded-lg border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy all tests
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {missingTests.map((test) => {
          const priority = PRIORITY_META[test.priority];
          const isGenerating = generatingId === test.id;
          const errorMsg = errorById[test.id];

          return (
            <article
              key={test.id}
              className="rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden"
            >
              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className={`font-semibold ${priority.textClass}`}>
                        {priority.label}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-300">{test.target}</span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-400 truncate max-w-[240px] sm:max-w-none">
                        {test.file}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed">{test.scenario}</p>
                  </div>

                  {test.generated && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34D399] shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Full suite ready
                    </span>
                  )}
                </div>

                <div className="rounded-xl overflow-hidden border border-white/10 bg-[#090C12]">
                  <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/10 bg-[#121823]">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] sm:text-xs text-slate-400 truncate">
                      <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                      {test.suggestedTestFile}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyText(test.starterCode, 'Test snippet copied')}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 ml-2"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </button>
                  </div>
                  <pre className="p-3.5 overflow-x-auto font-mono text-[12px] leading-5 text-[#CBD5E1]">
                    <code>{test.starterCode}</code>
                  </pre>
                </div>

                {errorMsg && (
                  <div className="flex items-start gap-2 rounded-lg border border-[#F87171]/30 bg-[#F87171]/[0.08] px-3 py-2 text-xs text-[#FCA5A5]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => handleGenerate(test)}
                    className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] disabled:opacity-60 text-[#090C12] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Generating test...
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-3.5 w-3.5" />
                        {test.generated ? 'Regenerate full test' : 'Generate full test'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
