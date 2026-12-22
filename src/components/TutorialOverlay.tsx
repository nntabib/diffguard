import {useState} from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FlaskConical,
  GitBranch,
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {TUTORIAL_STEPS} from '../data/tutorialData';
import {BrandMark} from './BrandMark';

interface TutorialOverlayProps {
  onFinish: () => void;
  onSkip: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export function TutorialOverlay({
  onFinish,
  onSkip,
  theme = 'dark',
  onToggleTheme,
}: TutorialOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [previewFixByStep, setPreviewFixByStep] = useState<Record<string, boolean>>({});

  const step = TUTORIAL_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;
  const showFix = Boolean(previewFixByStep[step.id]);

  const toggleFix = () => {
    setPreviewFixByStep((prev) => ({...prev, [step.id]: !prev[step.id]}));
  };

  const handleNext = () => {
    if (isLast) {
      onFinish();
    } else {
      setStepIndex((idx) => idx + 1);
    }
  };

  const handleBack = () => {
    if (!isFirst) {
      setStepIndex((idx) => idx - 1);
    }
  };

  const accentText =
    step.severityColor === 'risk'
      ? 'text-[#F87171]'
      : step.severityColor === 'warn'
        ? 'text-[#FBBF24]'
        : 'text-[#38BDF8]';

  const calloutBorder =
    step.severityColor === 'risk'
      ? 'border-[#F87171]/30 bg-[#F87171]/[0.07]'
      : step.severityColor === 'warn'
        ? 'border-[#FBBF24]/30 bg-[#FBBF24]/[0.07]'
        : 'border-[#38BDF8]/30 bg-[#38BDF8]/[0.07]';

  return (
    <div className="min-h-screen bg-[#090C12] text-[#E6ECF5] flex flex-col">
      {/* Top Bar with Brand & Skip button */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 px-4 sm:px-8 border-b border-white/10 bg-[#0B0F17]/95 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark size="sm" showWordmark />
          <span className="hidden sm:inline text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-xs font-medium text-slate-400">
            Interactive tutorial
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="btn-press min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-slate-300 hover:text-white transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onSkip}
            className="min-h-[40px] px-4 rounded-lg border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-xs font-semibold text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Skip tutorial
          </button>
        </div>
      </header>

      {/* Main Tutorial Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 flex flex-col gap-6">
        {/* Step Progress Indicator */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
            <span className="font-mono font-semibold text-[#38BDF8]">
              Step {stepIndex + 1} of {TUTORIAL_STEPS.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-300 truncate max-w-[200px] sm:max-w-none">
              {step.filePath}
            </span>
          </div>

          <div className="flex items-center gap-1.5" aria-hidden="true">
            {TUTORIAL_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all duration-300 ease-out ${
                  idx === stepIndex
                    ? 'w-7 bg-[#38BDF8]'
                    : idx < stepIndex
                      ? 'w-3 bg-[#34D399]'
                      : 'w-3 bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Animated Step Body */}
        <div key={step.id} className="space-y-6 animate-view-enter">
        {/* Title & Explanation */}
        <section className="space-y-2 max-w-3xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
            {step.title}
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed">
            {step.description}
          </p>
        </section>

        {/* Interactive Example Panel */}
        {step.diffLines.length > 0 ? (
          <section className="rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden">
            {/* Code Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-[#121823]">
              <span className="font-mono text-xs sm:text-[13px] text-white font-medium truncate">
                {step.filePath}
              </span>
              <div className="flex items-center gap-3 text-xs">
                <span className={`inline-flex items-center gap-1.5 font-semibold ${accentText}`}>
                  {step.severityColor === 'risk' ? (
                    <AlertOctagon className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  {step.severityLabel}
                </span>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-400">Tutorial example</span>
              </div>
            </div>

            {/* Diff Code Lines */}
            <div className="overflow-x-auto bg-[#090C12] font-mono text-[12px] leading-6 py-1">
              {step.diffLines.map((line, idx) => {
                if (line.type === 'hunk') {
                  return (
                    <div
                      key={`th-${idx}`}
                      className="px-4 py-1 bg-[#111827]/70 text-[#7DD3FC] text-[11px] border-y border-white/5 whitespace-pre"
                    >
                      {line.content}
                    </div>
                  );
                }

                const bg =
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
                  <div
                    key={`tl-${idx}`}
                    className={`flex items-stretch ${bg} ${
                      line.highlight ? 'ring-1 ring-inset ring-[#F87171]/35' : ''
                    }`}
                  >
                    <span className="hidden sm:inline-block w-10 shrink-0 text-right pr-2.5 text-slate-600 select-none tabular-nums">
                      {line.oldLine ?? ''}
                    </span>
                    <span className="w-10 shrink-0 text-right pr-2 text-slate-500 select-none tabular-nums">
                      {line.newLine ?? line.oldLine ?? ''}
                    </span>
                    <span className={`w-4 shrink-0 text-center select-none ${prefixColor}`}>
                      {prefix}
                    </span>
                    <span className="flex-1 whitespace-pre pr-4">{line.content}</span>
                  </div>
                );
              })}
            </div>

            {/* Inline Callout & Actionable Patch Toggle */}
            <div className="p-4 sm:p-5 space-y-4 border-t border-white/10">
              <div className={`rounded-xl border p-4 space-y-2.5 ${calloutBorder}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h2 className="text-sm font-semibold text-white">{step.calloutTitle}</h2>
                    <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed max-w-2xl">
                      {step.calloutBody}
                    </p>
                  </div>

                  {step.patchAfter && (
                    <button
                      type="button"
                      onClick={toggleFix}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        showFix
                          ? 'bg-[#34D399]/20 text-[#6EE7B7]'
                          : 'bg-[#38BDF8] text-[#090C12] hover:bg-[#7DD3FC]'
                      }`}
                    >
                      {showFix ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Fix previewed
                        </>
                      ) : (
                        'Preview suggested fix'
                      )}
                    </button>
                  )}
                </div>

                {showFix && step.patchBefore && step.patchAfter && (
                  <div className="animate-card-reveal rounded-lg overflow-hidden border border-white/10 bg-[#090C12] font-mono text-[12px] leading-5 py-1 overflow-x-auto">
                    {step.patchBefore.map((line, i) => (
                      <div
                        key={`pb-${i}`}
                        className="px-3 py-0.5 bg-[#F87171]/[0.11] text-[#FCA5A5] whitespace-pre"
                      >
                        <span className="inline-block w-4 select-none text-[#F87171]">-</span>
                        {line}
                      </div>
                    ))}
                    {step.patchAfter.map((line, i) => (
                      <div
                        key={`pa-${i}`}
                        className="px-3 py-0.5 bg-[#34D399]/[0.11] text-[#A7F3D0] whitespace-pre"
                      >
                        <span className="inline-block w-4 select-none text-[#34D399]">+</span>
                        {line}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {step.testSnippet && (
                <div className="rounded-xl overflow-hidden border border-white/10 bg-[#090C12]">
                  <div className="flex items-center gap-2 px-3.5 py-2 border-b border-white/10 bg-[#121823] text-xs text-slate-300">
                    <FlaskConical className="h-3.5 w-3.5 text-[#FBBF24] shrink-0" />
                    <span className="font-medium">Suggested missing test</span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-slate-400 truncate">
                      src/auth/sessionRefresh.test.ts
                    </span>
                  </div>
                  <pre className="p-3.5 overflow-x-auto font-mono text-[12px] leading-5 text-[#CBD5E1]">
                    <code>{step.testSnippet}</code>
                  </pre>
                </div>
              )}
            </div>
          </section>
        ) : (
          /* Step 3: GitHub Ownership Verification Tutorial */
          <section className="rounded-2xl border border-white/10 bg-[#0F141D] p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="card-lift animate-card-reveal animate-stagger-1 rounded-xl border border-white/10 bg-[#090C12] p-4 space-y-2">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#38BDF8]/15 text-[#38BDF8]">
                  <GitBranch className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-white">01. Enter URL &amp; get token</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Paste your public repo link (e.g.{' '}
                  <span className="font-mono text-slate-300">github.com/you/project</span>), click{' '}
                  <span className="font-semibold text-slate-200">Verify owner</span>, then click{' '}
                  <span className="font-semibold text-slate-200">Copy token</span>.
                </p>
              </div>

              <div className="card-lift animate-card-reveal animate-stagger-2 rounded-xl border border-white/10 bg-[#090C12] p-4 space-y-2">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#FBBF24]/15 text-[#FBBF24]">
                  <KeyRound className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-white">02. Add token on GitHub</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Pick <span className="font-semibold text-slate-200">one</span> method: paste it in{' '}
                  <span className="font-semibold text-slate-200">About → Description</span> (fastest,
                  no commit), a <span className="font-mono text-slate-300">.diffguard-verify</span>{' '}
                  file, or <span className="font-mono text-slate-300">README.md</span> on the default
                  branch.
                </p>
              </div>

              <div className="card-lift animate-card-reveal animate-stagger-3 rounded-xl border border-white/10 bg-[#090C12] p-4 space-y-2">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#34D399]/15 text-[#34D399]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold text-white">03. Confirm ownership</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Return to DiffGuard and click{' '}
                  <span className="font-semibold text-slate-200">Confirm ownership</span>. Once
                  verified, you can remove the token and load any pull request by number.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11.5px] animate-card-reveal animate-stagger-3">
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-1">
                <div className="font-semibold text-white">Fastest: Repo description</div>
                <p className="text-slate-400 leading-relaxed">
                  Click the gear icon next to <span className="text-slate-200">About</span> → paste
                  token in Description → Save changes.
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-1">
                <div className="font-semibold text-white">Option 2: .diffguard-verify</div>
                <p className="text-slate-400 leading-relaxed">
                  Add file → Create new file named{' '}
                  <span className="font-mono text-slate-200">.diffguard-verify</span> → Commit to{' '}
                  <span className="font-mono text-slate-200">main</span>.
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-3 space-y-1">
                <div className="font-semibold text-white">Option 3: README.md</div>
                <p className="text-slate-400 leading-relaxed">
                  Edit <span className="font-mono text-slate-200">README.md</span> → paste the token
                  anywhere → Commit changes.
                </p>
              </div>
            </div>

            <div className="animate-card-reveal animate-stagger-4 rounded-xl border border-[#34D399]/25 bg-[#34D399]/[0.06] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-[13px] text-slate-200">
              <CheckCircle2 className="h-4 w-4 text-[#34D399] shrink-0 mt-0.5" />
              <span>
                You can also tap <strong className="text-white">How to verify</strong> anytime next
                to the GitHub URL box. No tutorial code stays in your workspace after this step.
              </span>
            </div>
          </section>
        )}
        </div>

        {/* Bottom Controls */}
        <footer className="mt-auto pt-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {!isFirst ? (
              <button
                type="button"
                onClick={handleBack}
                className="btn-press min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-sm font-medium text-slate-200 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={onSkip}
                className="btn-press min-h-[44px] px-3 text-sm font-medium text-slate-400 hover:text-white whitespace-nowrap shrink-0"
              >
                Skip for now
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="btn-press min-h-[46px] inline-flex items-center gap-2 px-5 sm:px-6 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#090C12] text-sm font-semibold whitespace-nowrap shrink-0"
          >
            {isLast ? 'Finish and start clean' : 'Next step'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </footer>
      </main>
    </div>
  );
}
