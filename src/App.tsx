import {useEffect, useMemo, useState} from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Cpu,
  DollarSign,
  ExternalLink,
  FileCode2,
  FlaskConical,
  GitBranch,
  History,
  Monitor,
  Moon,
  Plus,
  ScanSearch,
  ShieldAlert,
  Sun,
  Zap,
} from 'lucide-react';
import {AnalyzeForm} from './components/AnalyzeForm';
import {BrandMark} from './components/BrandMark';
import {CodeChecker} from './components/CodeChecker';
import {DiffViewer} from './components/DiffViewer';
import {FindingsList} from './components/FindingsList';
import {HardwareGuard} from './components/HardwareGuard';
import {HistoryView} from './components/HistoryView';
import {MissingTestsPanel} from './components/MissingTestsPanel';
import {MobileBottomSheet} from './components/MobileBottomSheet';
import {SEVERITY_META, VERDICT_META} from './components/severity';
import {TermsModal} from './components/TermsModal';
import {TutorialOverlay} from './components/TutorialOverlay';
import {type PullRequestAnalysis} from './types/diffguard';
import {
  buildMarkdownPrComment,
  computeRiskSummary,
  formatRelativeTime,
  safeExternalUrl,
} from './utils/diffParser';

type AppTab = 'review' | 'findings' | 'tests' | 'code' | 'hardware' | 'analyze' | 'history';

const STORAGE_KEY = 'diffguard_analyses_v2';
const TUTORIAL_KEY = 'diffguard_tutorial_done_v1';
const THEME_KEY = 'diffguard_theme_v1';
const TERMS_KEY = 'diffguard_terms_accepted_v1';

function loadTermsAccepted(): boolean {
  try {
    return window.localStorage.getItem(TERMS_KEY) === 'true';
  } catch {
    return false;
  }
}

type ThemeMode = 'dark' | 'light';

function loadInitialTheme(): ThemeMode {
  try {
    return window.localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function loadInitialPrs(): PullRequestAnalysis[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadTutorialDone(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function App() {
  const [showTutorial, setShowTutorial] = useState<boolean>(() => !loadTutorialDone());
  const [prs, setPrs] = useState<PullRequestAnalysis[]>(loadInitialPrs);
  const [activePrId, setActivePrId] = useState<string | null>(() => loadInitialPrs()[0]?.id ?? null);
  const [activeTab, setActiveTab] = useState<AppTab>('review');
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [highlightFindingId, setHighlightFindingId] = useState<string | null>(null);
  const [fileSheetOpen, setFileSheetOpen] = useState(false);
  const [prSheetOpen, setPrSheetOpen] = useState(false);
  const [hardwareSection, setHardwareSection] = useState<
    'core' | 'power' | 'system' | 'report' | 'prices'
  >('core');
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState<boolean>(loadTermsAccepted);

  const handleAcceptTerms = () => {
    setTermsAccepted(true);
    setTermsOpen(false);
    try {
      window.localStorage.setItem(TERMS_KEY, 'true');
    } catch {
      // ignore storage failures
    }
    showToast('Terms & Conditions accepted');
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#F5F7FB' : '#090C12');
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage failures
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prs));
    } catch {
      // ignore storage quota failures
    }
  }, [prs]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  const completeTutorial = (skipped: boolean) => {
    try {
      window.localStorage.setItem(TUTORIAL_KEY, 'true');
    } catch {
      // ignore storage failures
    }
    setShowTutorial(false);
    // Ensure workspace starts with NO code loaded if user hasn't analyzed anything yet
    if (prs.length === 0) {
      setActivePrId(null);
      setSelectedFilePath(null);
      setActiveTab('analyze');
    }
    showToast(
      skipped
        ? 'Tutorial skipped — workspace is empty and ready'
        : 'Tutorial complete — workspace is empty and ready',
    );
  };

  const activePr = useMemo(() => {
    if (prs.length === 0) return null;
    return prs.find((p) => p.id === activePrId) ?? prs[0];
  }, [prs, activePrId]);

  const activeFile = useMemo(() => {
    if (!activePr || activePr.files.length === 0) return null;
    if (selectedFilePath) {
      const match = activePr.files.find((f) => f.path === selectedFilePath);
      if (match) return match;
    }
    return activePr.files[0];
  }, [activePr, selectedFilePath]);

  const openFindingsCount = useMemo(
    () => (activePr ? activePr.findings.filter((f) => !f.resolved && !f.dismissed).length : 0),
    [activePr],
  );

  const criticalOrHighCount = useMemo(
    () =>
      activePr
        ? activePr.findings.filter(
            (f) =>
              !f.resolved &&
              !f.dismissed &&
              (f.severity === 'critical' || f.severity === 'high'),
          ).length
        : 0,
    [activePr],
  );

  const totals = useMemo(() => {
    if (!activePr) return {additions: 0, deletions: 0};
    return activePr.files.reduce(
      (acc, f) => ({
        additions: acc.additions + f.additions,
        deletions: acc.deletions + f.deletions,
      }),
      {additions: 0, deletions: 0},
    );
  }, [activePr]);

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      showToast('Clipboard blocked — select text to copy');
    }
  };

  const updatePrFindings = (
    findingId: string,
    updater: (f: PullRequestAnalysis['findings'][number]) => PullRequestAnalysis['findings'][number],
  ) => {
    if (!activePr) return;
    setPrs((prev) =>
      prev.map((pr) => {
        if (pr.id !== activePr.id) return pr;
        const nextFindings = pr.findings.map((f) => (f.id === findingId ? updater(f) : f));
        const summary = computeRiskSummary(nextFindings, pr.missingTests.length);
        return {...pr, findings: nextFindings, ...summary};
      }),
    );
  };

  const handleToggleResolve = (findingId: string) => {
    if (!activePr) return;
    const current = activePr.findings.find((f) => f.id === findingId);
    updatePrFindings(findingId, (f) => ({
      ...f,
      resolved: !f.resolved,
      dismissed: false,
    }));
    showToast(current?.resolved ? 'Finding reopened' : 'Fix applied — finding resolved');
  };

  const handleToggleDismiss = (findingId: string) => {
    if (!activePr) return;
    const current = activePr.findings.find((f) => f.id === findingId);
    updatePrFindings(findingId, (f) => ({
      ...f,
      dismissed: !f.dismissed,
    }));
    showToast(current?.dismissed ? 'Finding restored' : 'Finding dismissed');
  };

  const handleJumpToFileLine = (file: string, findingId: string) => {
    setSelectedFilePath(file);
    setHighlightFindingId(findingId);
    setActiveTab('review');
    window.setTimeout(() => {
      const el = document.getElementById(`inline-finding-${findingId}`);
      if (el) {
        el.scrollIntoView({behavior: 'smooth', block: 'center'});
      }
    }, 100);
  };

  const handleTestGenerated = (
    testId: string,
    updatedCode: string,
    suggestedTestFile: string,
  ) => {
    if (!activePr) return;
    setPrs((prev) =>
      prev.map((pr) => {
        if (pr.id !== activePr.id) return pr;
        return {
          ...pr,
          missingTests: pr.missingTests.map((t) =>
            t.id === testId
              ? {...t, starterCode: updatedCode, suggestedTestFile, generated: true}
              : t,
          ),
        };
      }),
    );
    showToast('Full unit test suite generated');
  };

  const handleAnalysisComplete = (analysis: PullRequestAnalysis) => {
    setPrs((prev) => [analysis, ...prev]);
    setActivePrId(analysis.id);
    setSelectedFilePath(analysis.files[0]?.path ?? null);
    setActiveTab('review');
    setHighlightFindingId(null);
    showToast('PR risk check complete');
  };

  const handleSelectPr = (id: string) => {
    const target = prs.find((p) => p.id === id);
    setActivePrId(id);
    setSelectedFilePath(target?.files[0]?.path ?? null);
    setHighlightFindingId(null);
    setActiveTab('review');
    setPrSheetOpen(false);
  };

  const handleDeletePr = (id: string) => {
    const remaining = prs.filter((p) => p.id !== id);
    setPrs(remaining);
    if (activePrId === id) {
      setActivePrId(remaining[0]?.id ?? null);
      setSelectedFilePath(remaining[0]?.files[0]?.path ?? null);
    }
    showToast('Review removed from history');
  };

  if (showTutorial) {
    return (
      <TutorialOverlay
        onFinish={() => completeTutorial(false)}
        onSkip={() => completeTutorial(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const verdictStyle = activePr
    ? VERDICT_META[activePr.verdict] ?? VERDICT_META['Approve with notes']
    : VERDICT_META['Approve with notes'];

  const desktopNavItems: Array<{id: AppTab; label: string}> = [
    {id: 'review', label: 'Review'},
    {id: 'findings', label: 'Findings'},
    {id: 'tests', label: 'Tests'},
    {id: 'code', label: 'Code Check'},
    {id: 'hardware', label: 'PC & OS Guard'},
    {id: 'history', label: 'History'},
  ];

  const mobileNavItems: Array<{id: AppTab; label: string; icon: typeof FileCode2}> = [
    {id: 'review', label: 'Review', icon: FileCode2},
    {id: 'findings', label: 'Findings', icon: ShieldAlert},
    {id: 'tests', label: 'Tests', icon: FlaskConical},
    {id: 'code', label: 'Code', icon: Code2},
    {id: 'analyze', label: 'PR Check', icon: ScanSearch},
  ];

  return (
    <div className="min-h-screen bg-[#090C12] text-[#E6ECF5] flex flex-col">
      {/* Desktop Top Bar (3-zone contract) */}
      <header className="hidden lg:flex items-center justify-between gap-8 h-16 px-8 border-b border-white/10 bg-[#0B0F17]/95 backdrop-blur-md sticky top-0 z-30">
        <button
          type="button"
          onClick={() => setActiveTab(activePr ? 'review' : 'analyze')}
          className="whitespace-nowrap shrink-0"
        >
          <BrandMark size="sm" showWordmark />
        </button>

        <nav className="flex items-center gap-7 text-sm font-medium" aria-label="Primary">
          {desktopNavItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-[#38BDF8] animate-bar-slide"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="btn-press min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-slate-300 hover:text-white transition-colors"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('analyze')}
            className="btn-press min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#090C12] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New PR check
          </button>
        </div>
      </header>

      {/* Mobile Compact Sticky Top Bar (48px) */}
      <header className="lg:hidden sticky top-0 z-30 h-12 px-4 flex items-center justify-between gap-3 bg-[#0B0F17]/92 backdrop-blur-md border-b border-white/10">
        <button
          type="button"
          onClick={() => (activePr ? setPrSheetOpen(true) : setActiveTab('analyze'))}
          className="flex items-center gap-2 min-w-0 min-h-[44px]"
        >
          <BrandMark size="sm" />
          <span className="font-display text-sm font-bold text-white truncate">
            DiffGuard
          </span>
          {activePr && (
            <>
              <span className="text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-mono text-xs text-slate-300 truncate">{activePr.number}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </>
          )}
        </button>

        <div className="flex items-center gap-0.5 -mr-2">
          <button
            type="button"
            onClick={() => setActiveTab('hardware')}
            aria-label="Open Hardware & OS Guard"
            className={`min-h-[44px] px-2.5 inline-flex items-center gap-1 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'hardware'
                ? 'text-[#38BDF8] bg-[#38BDF8]/10'
                : 'text-slate-200 hover:text-white'
            }`}
          >
            <Cpu className="h-4 w-4 shrink-0" />
            <span>PC Guard</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white transition-colors"
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            aria-label="Open review history"
            className={`min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
              activeTab === 'history' ? 'text-[#38BDF8]' : 'text-slate-300 hover:text-white'
            }`}
          >
            <History className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:py-7">
        {activeTab === 'code' ? (
          <div key="tab-code" className="animate-view-enter">
            <CodeChecker onCopyText={handleCopyText} onNotify={showToast} />
          </div>
        ) : activeTab === 'hardware' ? (
          <div key="tab-hardware" className="animate-view-enter">
            <HardwareGuard
              onCopyText={handleCopyText}
              onNotify={showToast}
              onActiveSectionChange={setHardwareSection}
            />
          </div>
        ) : activeTab === 'analyze' ? (
          <div key="tab-analyze" className="animate-view-enter">
            <AnalyzeForm
              onAnalysisComplete={handleAnalysisComplete}
              onNotify={showToast}
              onReplayTutorial={() => setShowTutorial(true)}
            />
          </div>
        ) : activeTab === 'history' ? (
          <div key="tab-history" className="animate-view-enter">
            <HistoryView
              items={prs}
              activePrId={activePr?.id ?? null}
              onSelectPr={handleSelectPr}
              onDeletePr={handleDeletePr}
              onStartNewCheck={() => setActiveTab('analyze')}
            />
          </div>
        ) : !activePr ? (
          /* Post-tutorial empty workspace — NO sample code left */
          <section
            key="tab-empty"
            className="max-w-2xl mx-auto py-12 sm:py-20 text-center space-y-5 animate-view-enter"
          >
            <div className="flex justify-center animate-logo-float">
              <BrandMark size="lg" />
            </div>
            <div className="space-y-2 animate-view-enter animate-stagger-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Safer code &amp; hardware for student and community teams
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-400 leading-relaxed max-w-lg mx-auto">
                Catch risky PRs, broken configs, and leaked keys in club or open-source repos — or
                audit all 11 PC &amp; Linux dual-boot parts before your next student or lab upgrade.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1 animate-view-enter animate-stagger-2">
              <button
                type="button"
                onClick={() => setActiveTab('code')}
                className="btn-press min-h-[46px] inline-flex items-center gap-2 px-5 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#090C12] text-sm font-semibold"
              >
                <Code2 className="h-4 w-4" />
                Check a snippet
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('analyze')}
                className="btn-press min-h-[46px] inline-flex items-center gap-2 px-5 rounded-xl border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-sm font-medium text-slate-200"
              >
                <Plus className="h-4 w-4" />
                Review club / OSS PR
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('hardware')}
                className="btn-press min-h-[46px] inline-flex items-center gap-2 px-5 rounded-xl border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-sm font-medium text-slate-200"
              >
                <Cpu className="h-4 w-4 text-[#38BDF8]" />
                Open PC &amp; OS Guard
              </button>
              <button
                type="button"
                onClick={() => setShowTutorial(true)}
                className="btn-press min-h-[46px] inline-flex items-center px-3 text-sm font-medium text-slate-400 hover:text-white"
              >
                Replay tutorial
              </button>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            {/* PR Summary Header */}
            <section className="space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="space-y-2 min-w-0 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                    <span className="font-mono text-slate-200 font-medium">{activePr.number}</span>
                    <span aria-hidden="true">·</span>
                    {activePr.github ? (
                      safeExternalUrl(activePr.github.url, ['github.com', 'www.github.com']) ? (
                        <a
                          href={safeExternalUrl(activePr.github.url, ['github.com', 'www.github.com'])!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-slate-200 hover:text-white transition-colors"
                        >
                          {activePr.github.fullName}
                          <ExternalLink className="h-3 w-3 text-slate-400" />
                        </a>
                      ) : (
                        <span className="font-mono text-slate-200">{activePr.github.fullName}</span>
                      )
                    ) : (
                      <span className="font-mono truncate max-w-[200px] sm:max-w-none">
                        {activePr.repository}
                      </span>
                    )}
                    {activePr.github && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[#34D399] font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          Owner verified @{activePr.github.owner}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono text-slate-300 truncate max-w-[220px] sm:max-w-none">
                      <GitBranch className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      {activePr.baseBranch} ← {activePr.headBranch}
                    </span>
                    <span className="hidden sm:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="hidden sm:inline">{formatRelativeTime(activePr.analyzedAt)}</span>
                  </div>

                  <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-white leading-tight">
                    {activePr.title}
                  </h1>

                  <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                    {activePr.executiveSummary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <span
                    className={`min-h-[38px] inline-flex items-center px-3.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${verdictStyle.surfaceClass} ${verdictStyle.borderClass} ${verdictStyle.textClass}`}
                  >
                    {activePr.verdict}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(buildMarkdownPrComment(activePr), 'PR review comment copied')
                    }
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy PR comment
                  </button>
                </div>
              </div>

              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="card-lift animate-card-reveal animate-stagger-1 rounded-xl border border-white/10 bg-[#0F141D] p-3.5 sm:p-4 space-y-1">
                  <div className="text-xs text-slate-400">Risk score</div>
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={`font-mono text-2xl font-semibold tabular-nums ${
                        SEVERITY_META[activePr.overallRisk].textClass
                      }`}
                    >
                      {activePr.riskScore}
                    </span>
                    <span className="font-mono text-xs text-slate-500">/100</span>
                  </div>
                </div>

                <div className="card-lift animate-card-reveal animate-stagger-2 rounded-xl border border-white/10 bg-[#0F141D] p-3.5 sm:p-4 space-y-1">
                  <div className="text-xs text-slate-400">Open findings</div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-semibold text-white tabular-nums">
                      {openFindingsCount}
                    </span>
                    <span className="text-xs text-slate-400 truncate">
                      {criticalOrHighCount > 0 ? `${criticalOrHighCount} high/crit` : 'no blockers'}
                    </span>
                  </div>
                </div>

                <div className="card-lift animate-card-reveal animate-stagger-3 rounded-xl border border-white/10 bg-[#0F141D] p-3.5 sm:p-4 space-y-1">
                  <div className="text-xs text-slate-400">Missing tests</div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-semibold text-[#FBBF24] tabular-nums">
                      {activePr.missingTests.length}
                    </span>
                    <span className="text-xs text-slate-400 truncate">
                      {activePr.missingTests.filter((t) => t.generated).length} generated
                    </span>
                  </div>
                </div>

                <div className="card-lift animate-card-reveal animate-stagger-4 rounded-xl border border-white/10 bg-[#0F141D] p-3.5 sm:p-4 space-y-1">
                  <div className="text-xs text-slate-400">Lines changed</div>
                  <div className="flex items-baseline gap-2 font-mono text-xl sm:text-2xl font-semibold tabular-nums">
                    <span className="text-[#34D399]">+{totals.additions}</span>
                    <span className="text-[#F87171]">-{totals.deletions}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Active Workspace View */}
            {activeTab === 'review' && (
              <div className="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-5 items-start">
                <aside className="hidden lg:block space-y-5 sticky top-24">
                  <div className="rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-slate-300 flex items-center justify-between">
                      <span>Changed files</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {activePr.files.length}
                      </span>
                    </div>
                    <div className="divide-y divide-white/[0.06]">
                      {activePr.files.map((file) => {
                        const isSelected = activeFile?.path === file.path;
                        const fileRisks = activePr.findings.filter(
                          (f) => f.file === file.path && !f.resolved && !f.dismissed,
                        ).length;
                        const shortName = file.path.split('/').pop() ?? file.path;
                        return (
                          <button
                            key={file.path}
                            type="button"
                            onClick={() => {
                              setSelectedFilePath(file.path);
                              setHighlightFindingId(null);
                            }}
                            className={`w-full px-4 py-3 text-left transition-colors ${
                              isSelected ? 'bg-[#38BDF8]/[0.09]' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-mono text-xs font-medium truncate ${
                                  isSelected ? 'text-white' : 'text-slate-300'
                                }`}
                              >
                                {shortName}
                              </span>
                              {fileRisks > 0 && (
                                <span className="font-mono text-[11px] font-semibold text-[#F87171] tabular-nums shrink-0">
                                  {fileRisks}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1 text-[11px] font-mono">
                              <span className="text-slate-500 truncate">{file.path}</span>
                              <span className="shrink-0 tabular-nums">
                                <span className="text-[#34D399]">+{file.additions}</span>{' '}
                                <span className="text-[#F87171]">-{file.deletions}</span>
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {prs.length > 1 && (
                    <div className="rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden">
                      <div className="px-4 py-3 border-b border-white/10 text-xs font-semibold text-slate-300">
                        Recent checks
                      </div>
                      <div className="divide-y divide-white/[0.06]">
                        {prs.slice(0, 5).map((pr) => {
                          const isActive = pr.id === activePr.id;
                          const open = pr.findings.filter((f) => !f.resolved && !f.dismissed).length;
                          return (
                            <button
                              key={pr.id}
                              type="button"
                              onClick={() => handleSelectPr(pr.id)}
                              className={`w-full px-4 py-3 text-left transition-colors ${
                                isActive ? 'bg-white/[0.04]' : 'hover:bg-white/[0.025]'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-mono text-slate-400">{pr.number}</span>
                                <span
                                  className={`font-semibold ${
                                    SEVERITY_META[pr.overallRisk].textClass
                                  }`}
                                >
                                  {pr.riskScore}/100
                                </span>
                              </div>
                              <div className="text-xs font-medium text-slate-200 line-clamp-1 mt-1">
                                {pr.title}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                {open} open · {pr.missingTests.length} tests missing
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </aside>

                <div className="space-y-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setFileSheetOpen(true)}
                    className="lg:hidden w-full min-h-[48px] px-4 rounded-xl border border-white/10 bg-[#0F141D] flex items-center justify-between gap-3 text-left"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileCode2 className="h-4 w-4 text-[#38BDF8] shrink-0" />
                      <span className="font-mono text-xs text-white truncate">
                        {activeFile?.path ?? 'Select file'}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 whitespace-nowrap shrink-0">
                      {activePr.files.length} {activePr.files.length === 1 ? 'file' : 'files'}
                      <ChevronDown className="h-4 w-4" />
                    </span>
                  </button>

                  {activeFile ? (
                    <DiffViewer
                      file={activeFile}
                      findings={activePr.findings}
                      highlightFindingId={highlightFindingId}
                      onToggleResolve={handleToggleResolve}
                      onToggleDismiss={handleToggleDismiss}
                      onCopyText={handleCopyText}
                    />
                  ) : (
                    <div className="rounded-2xl border border-white/10 bg-[#0F141D] p-10 text-center space-y-2">
                      <p className="text-sm font-medium text-white">No changed files parsed</p>
                      <p className="text-xs text-slate-400">
                        Paste a unified diff in Analyze to inspect inline lines.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'findings' && (
              <FindingsList
                findings={activePr.findings}
                onJumpToFileLine={handleJumpToFileLine}
                onToggleResolve={handleToggleResolve}
                onToggleDismiss={handleToggleDismiss}
                onCopyText={handleCopyText}
              />
            )}

            {activeTab === 'tests' && (
              <MissingTestsPanel
                prTitle={activePr.title}
                rawDiff={activePr.rawDiff}
                missingTests={activePr.missingTests}
                onTestGenerated={handleTestGenerated}
                onCopyText={handleCopyText}
              />
            )}
          </div>
        )}
      </main>

      {/* Compact Footer with Terms & Conditions */}
      <footer className="hidden lg:flex items-center justify-between gap-4 px-8 py-3 border-t border-white/10 bg-[#0B0F17] text-[11px] text-slate-500">
        <span>DiffGuard · Cosmo Hacks 2026</span>
        <button
          type="button"
          onClick={() => setTermsOpen(true)}
          className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors"
        >
          {termsAccepted && <Check className="h-3 w-3 text-[#34D399]" />}
          Terms &amp; Conditions (Web, .exe &amp; .apk)
        </button>
      </footer>

      {/* Mobile Terms link placed neatly above fixed bottom bar */}
      <div className="lg:hidden pb-20 -mt-16 px-4 text-center">
        <button
          type="button"
          onClick={() => setTermsOpen(true)}
          className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-white transition-colors py-2"
        >
          {termsAccepted && <Check className="h-3 w-3 text-[#34D399]" />}
          Terms &amp; Conditions
        </button>
      </div>

      <TermsModal
        open={termsOpen}
        accepted={termsAccepted}
        onClose={() => setTermsOpen(false)}
        onAccept={handleAcceptTerms}
      />

      {/* Mobile Bottom Tab Bar (64px height) — context-aware for PC Guard */}
      {activeTab === 'hardware' ? (
        <nav
          key="mobile-nav-hardware"
          aria-label="PC Guard navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#0B0F17]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 animate-fade-in"
        >
          {(
            [
              {id: 'core', label: 'Core', target: 'hw-section-core', icon: Cpu},
              {id: 'power', label: 'Power', target: 'hw-section-power', icon: Zap},
              {id: 'system', label: 'System', target: 'hw-section-system', icon: Monitor},
              {id: 'report', label: 'Report', target: 'hw-section-report', icon: ShieldAlert},
              {id: 'prices', label: 'Prices', target: 'hw-section-prices', icon: DollarSign},
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isActive = hardwareSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setHardwareSection(item.id);
                  document.getElementById(item.target)?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  });
                }}
                className={`btn-press relative flex flex-col items-center justify-center min-h-[44px] ${
                  isActive ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-[#38BDF8] animate-bar-slide"
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-medium tracking-tight mt-1">{item.label}</span>
              </button>
            );
          })}
        </nav>
      ) : (
        <nav
          key="mobile-nav-default"
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#0B0F17]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 animate-fade-in"
        >
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`btn-press relative flex flex-col items-center justify-center min-h-[44px] ${
                  isActive ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-[#38BDF8] animate-bar-slide"
                    aria-hidden="true"
                  />
                )}
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-medium tracking-tight mt-1">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Mobile Changed Files Bottom Sheet */}
      {activePr && (
        <MobileBottomSheet
          open={fileSheetOpen}
          onClose={() => setFileSheetOpen(false)}
          title="Changed files"
        >
          <div className="divide-y divide-white/[0.08]">
            {activePr.files.map((file) => {
              const isSelected = activeFile?.path === file.path;
              const fileRisks = activePr.findings.filter(
                (f) => f.file === file.path && !f.resolved && !f.dismissed,
              ).length;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => {
                    setSelectedFilePath(file.path);
                    setHighlightFindingId(null);
                    setFileSheetOpen(false);
                  }}
                  className="w-full min-h-[58px] py-3 flex items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0">
                    <div
                      className={`font-mono text-xs font-medium truncate ${
                        isSelected ? 'text-[#38BDF8]' : 'text-white'
                      }`}
                    >
                      {file.path}
                    </div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5 tabular-nums">
                      <span className="text-[#34D399]">+{file.additions}</span>{' '}
                      <span className="text-[#F87171]">-{file.deletions}</span>
                      {fileRisks > 0 && (
                        <span className="text-[#F87171] ml-2">
                          · {fileRisks} open {fileRisks === 1 ? 'risk' : 'risks'}
                        </span>
                      )}
                    </div>
                  </div>
                  {isSelected && <Check className="h-4 w-4 text-[#38BDF8] shrink-0" />}
                </button>
              );
            })}
          </div>
        </MobileBottomSheet>
      )}

      {/* Mobile PR Switcher Bottom Sheet */}
      {activePr && (
        <MobileBottomSheet
          open={prSheetOpen}
          onClose={() => setPrSheetOpen(false)}
          title="Switch pull request"
        >
          <div className="space-y-3">
            <div className="divide-y divide-white/[0.08]">
              {prs.map((pr) => {
                const isSelected = pr.id === activePr.id;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => handleSelectPr(pr.id)}
                    className="w-full min-h-[64px] py-3 flex items-start justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-slate-400">{pr.number}</span>
                        <span className={`font-semibold ${VERDICT_META[pr.verdict].textClass}`}>
                          {pr.verdict}
                        </span>
                        <span className="font-mono text-slate-300 tabular-nums">
                          {pr.riskScore}/100
                        </span>
                      </div>
                      <div
                        className={`text-sm font-medium leading-snug ${
                          isSelected ? 'text-[#38BDF8]' : 'text-white'
                        }`}
                      >
                        {pr.title}
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-[#38BDF8] mt-1 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                setPrSheetOpen(false);
                setActiveTab('analyze');
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#38BDF8] text-[#090C12] text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Check a new PR diff
            </button>
          </div>
        </MobileBottomSheet>
      )}

      {/* Subtle Action Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#141B26] border border-white/15 text-xs font-medium text-white shadow-xl flex items-center gap-2 whitespace-nowrap animate-toast-in"
        >
          <Check className="h-3.5 w-3.5 text-[#34D399]" />
          {toast}
        </div>
      )}
    </div>
  );
}
