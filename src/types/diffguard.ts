export type RiskLevel = 'critical' | 'high' | 'moderate' | 'low';

export type FindingCategory =
  | 'Security'
  | 'Logic Bug'
  | 'Missing Test'
  | 'Performance'
  | 'Data Safety'
  | 'API Contract'
  | 'Error Handling';

export type AnalysisFocus = 'balanced' | 'security' | 'tests';

export interface DiffLine {
  id: string;
  type: 'add' | 'remove' | 'context' | 'hunk';
  content: string;
  oldLine?: number;
  newLine?: number;
}

export interface DiffFile {
  path: string;
  language: string;
  status: 'modified' | 'added' | 'deleted';
  additions: number;
  deletions: number;
  lines: DiffLine[];
}

export interface RiskFinding {
  id: string;
  severity: RiskLevel;
  category: FindingCategory;
  file: string;
  line: number;
  title: string;
  summary: string;
  impact: string;
  beforeCode: string;
  afterCode: string;
  resolved: boolean;
  dismissed: boolean;
}

export interface MissingTest {
  id: string;
  file: string;
  target: string;
  priority: 'high' | 'medium' | 'low';
  scenario: string;
  suggestedTestFile: string;
  starterCode: string;
  generated?: boolean;
}

export interface VerifiedGitHubRepo {
  url: string;
  owner: string;
  repo: string;
  fullName: string;
  defaultBranch: string;
  ownerAvatarUrl: string;
  method: 'file' | 'readme' | 'description';
  verifiedAt: string;
  proofSignature: string;
}

export interface GitHubChallengeResponse {
  challengeId: string;
  token: string;
  url: string;
  owner: string;
  repo: string;
  fullName: string;
  defaultBranch: string;
  ownerAvatarUrl: string;
  expiresAt: string;
}

export interface PullRequestAnalysis {
  id: string;
  number: string;
  title: string;
  author: string;
  baseBranch: string;
  headBranch: string;
  repository: string;
  github?: VerifiedGitHubRepo;
  analyzedAt: string;
  source: 'ai';
  focus: AnalysisFocus;
  verdict: 'Block merge' | 'Needs changes' | 'Approve with notes' | 'Safe to merge';
  riskScore: number;
  overallRisk: RiskLevel;
  executiveSummary: string;
  files: DiffFile[];
  findings: RiskFinding[];
  missingTests: MissingTest[];
  rawDiff: string;
}

export interface AnalyzeRequestPayload {
  title: string;
  baseBranch: string;
  headBranch: string;
  rawDiff: string;
  focus: AnalysisFocus;
}

export interface GenerateTestRequestPayload {
  prTitle: string;
  file: string;
  target: string;
  scenario: string;
  rawDiffExcerpt: string;
}

export interface CodeProblem {
  id: string;
  severity: RiskLevel;
  category: string;
  line: number;
  title: string;
  explanation: string;
  howToFix: string;
  problemCode: string;
  fixedSnippet: string;
  fixed?: boolean;
}

export type CodeGrade = 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';

export interface CodeRatingBreakdown {
  correctness: number;
  security: number;
  readability: number;
  performance: number;
}

export interface CodeRating {
  score: number;
  grade: CodeGrade;
  label: string;
  reason: string;
  breakdown: CodeRatingBreakdown;
}

export interface CodeCheckResult {
  id: string;
  language: string;
  outputLanguage?: string;
  goal: string;
  originalCode: string;
  overallStatus: 'Critical issues' | 'Needs fixes' | 'Minor improvements' | 'Looks solid';
  summary: string;
  rating?: CodeRating;
  problems: CodeProblem[];
  fixedCode: string;
  checkedAt: string;
}

export type HardwareVerdict =
  | 'SAFE'
  | 'BOTTLENECK'
  | 'WARNING'
  | 'CRITICAL (Do Not Install)';

export type HardwareStatus = 'OK' | 'WARN' | 'FAIL' | 'UNKNOWN';

export interface HardwareComponentCheck {
  index: number;
  category: string;
  status: HardwareStatus;
  specified: boolean;
  detail: string;
}

export interface HardwareCheckResult {
  id: string;
  mode: 'upgrade' | 'full';
  osPreference: string;
  summaryInput: string;
  verdict: HardwareVerdict;
  riskScore: number;
  components: HardwareComponentCheck[];
  topRisks: string[];
  companionUpgrades: string[];
  checkedAt: string;
}

export interface HardwarePriceItem {
  category: string;
  name: string;
  priceText: string;
  lowPrice: number | null;
  highPrice: number | null;
  retailer: string;
  note: string;
}

export interface HardwarePriceSource {
  title: string;
  url: string;
}

export interface HardwarePricesResult {
  currency: string;
  items: HardwarePriceItem[];
  estimatedTotalLow: number;
  estimatedTotalHigh: number;
  sources: HardwarePriceSource[];
  checkedAt: string;
}


