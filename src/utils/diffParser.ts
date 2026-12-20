import {
  type DiffFile,
  type DiffLine,
  type PullRequestAnalysis,
  type RiskFinding,
  type RiskLevel,
} from '../types/diffguard';

export function inferLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.rs')) return 'rust';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yaml';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.html')) return 'html';
  return 'text';
}

export function parseUnifiedDiff(rawInput: string): DiffFile[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  const hasDiffMarkers =
    /^diff --git /m.test(trimmed) ||
    /^--- /m.test(trimmed) ||
    /^\+\+\+ /m.test(trimmed) ||
    /^@@ -\d+/m.test(trimmed);

  // If the user pasted raw code instead of a unified diff, wrap it as an added file snippet
  if (!hasDiffMarkers) {
    const rawLines = trimmed.split(/\r?\n/);
    const lines: DiffLine[] = [
      {
        id: 'snippet-hunk-0',
        type: 'hunk',
        content: `@@ -0,0 +1,${rawLines.length} @@ Pasted code change`,
      },
      ...rawLines.map((content, idx) => ({
        id: `snippet-add-${idx}`,
        type: 'add' as const,
        content,
        newLine: idx + 1,
      })),
    ];
    return [
      {
        path: 'src/snippet.ts',
        language: 'typescript',
        status: 'added',
        additions: rawLines.length,
        deletions: 0,
        lines,
      },
    ];
  }

  const linesRaw = trimmed.split(/\r?\n/);
  const files: DiffFile[] = [];
  let currentFile: DiffFile | null = null;
  let oldLine = 1;
  let newLine = 1;
  let lineCounter = 0;

  const finalizeCurrent = () => {
    if (currentFile && currentFile.lines.length > 0) {
      files.push(currentFile);
    }
  };

  for (const raw of linesRaw) {
    if (raw.startsWith('diff --git ')) {
      finalizeCurrent();
      const match = raw.match(/b\/(.+)$/);
      const filePath = match ? match[1].trim() : 'unknown.ts';
      currentFile = {
        path: filePath,
        language: inferLanguage(filePath),
        status: 'modified',
        additions: 0,
        deletions: 0,
        lines: [],
      };
      continue;
    }

    if (raw.startsWith('new file mode')) {
      if (currentFile) currentFile.status = 'added';
      continue;
    }

    if (raw.startsWith('deleted file mode')) {
      if (currentFile) currentFile.status = 'deleted';
      continue;
    }

    if (raw.startsWith('--- ')) {
      if (raw.includes('/dev/null') && currentFile) {
        currentFile.status = 'added';
      }
      continue;
    }

    if (raw.startsWith('+++ ')) {
      const cleaned = raw.replace(/^\+\+\+\s+(b\/)?/, '').trim();
      if (cleaned !== '/dev/null') {
        if (!currentFile) {
          currentFile = {
            path: cleaned,
            language: inferLanguage(cleaned),
            status: 'modified',
            additions: 0,
            deletions: 0,
            lines: [],
          };
        } else {
          currentFile.path = cleaned;
          currentFile.language = inferLanguage(cleaned);
        }
      } else if (currentFile) {
        currentFile.status = 'deleted';
      }
      continue;
    }

    if (raw.startsWith('index ') || raw.startsWith('similarity ') || raw.startsWith('rename ')) {
      continue;
    }

    if (raw.startsWith('@@')) {
      if (!currentFile) {
        currentFile = {
          path: 'src/changes.ts',
          language: 'typescript',
          status: 'modified',
          additions: 0,
          deletions: 0,
          lines: [],
        };
      }
      const match = raw.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (match) {
        oldLine = Number.parseInt(match[1], 10);
        newLine = Number.parseInt(match[2], 10);
      }
      currentFile.lines.push({
        id: `h-${lineCounter++}`,
        type: 'hunk',
        content: raw,
      });
      continue;
    }

    if (!currentFile) {
      currentFile = {
        path: 'src/changes.ts',
        language: 'typescript',
        status: 'modified',
        additions: 0,
        deletions: 0,
        lines: [],
      };
    }

    if (raw.startsWith('+')) {
      currentFile.additions += 1;
      currentFile.lines.push({
        id: `a-${lineCounter++}`,
        type: 'add',
        content: raw.slice(1),
        newLine: newLine++,
      });
    } else if (raw.startsWith('-')) {
      currentFile.deletions += 1;
      currentFile.lines.push({
        id: `r-${lineCounter++}`,
        type: 'remove',
        content: raw.slice(1),
        oldLine: oldLine++,
      });
    } else if (raw.startsWith(' ')) {
      currentFile.lines.push({
        id: `c-${lineCounter++}`,
        type: 'context',
        content: raw.slice(1),
        oldLine: oldLine++,
        newLine: newLine++,
      });
    } else if (raw.trim() === '\\ No newline at end of file') {
      continue;
    } else if (raw.length === 0) {
      currentFile.lines.push({
        id: `c-${lineCounter++}`,
        type: 'context',
        content: '',
        oldLine: oldLine++,
        newLine: newLine++,
      });
    }
  }

  finalizeCurrent();
  return files;
}

const SEVERITY_WEIGHT: Record<RiskLevel, number> = {
  critical: 34,
  high: 22,
  moderate: 12,
  low: 5,
};

export function computeRiskSummary(
  findings: RiskFinding[],
  missingTestsCount: number,
): {
  riskScore: number;
  overallRisk: RiskLevel;
  verdict: PullRequestAnalysis['verdict'];
} {
  const active = findings.filter((f) => !f.resolved && !f.dismissed);
  let score = 0;
  for (const item of active) {
    score += SEVERITY_WEIGHT[item.severity];
  }
  score += Math.min(missingTestsCount * 4, 16);
  const clamped = Math.min(100, Math.max(0, score));

  const hasCritical = active.some((f) => f.severity === 'critical');
  const hasHigh = active.some((f) => f.severity === 'high');

  if (hasCritical || clamped >= 75) {
    return {riskScore: clamped, overallRisk: 'critical', verdict: 'Block merge'};
  }
  if (hasHigh || clamped >= 48) {
    return {riskScore: clamped, overallRisk: 'high', verdict: 'Needs changes'};
  }
  if (active.length > 0 || clamped >= 20) {
    return {riskScore: clamped, overallRisk: 'moderate', verdict: 'Approve with notes'};
  }
  return {riskScore: clamped, overallRisk: 'low', verdict: 'Safe to merge'};
}

export function buildMarkdownPrComment(pr: PullRequestAnalysis): string {
  const openFindings = pr.findings.filter((f) => !f.resolved && !f.dismissed);
  const lines: string[] = [
    `## DiffGuard Pre-Merge Review — ${pr.title}`,
    `**Verdict:** ${pr.verdict} · **Risk Score:** ${pr.riskScore}/100 · **Open Findings:** ${openFindings.length} · **Missing Tests:** ${pr.missingTests.length}`,
    '',
    pr.executiveSummary,
    '',
  ];

  if (openFindings.length > 0) {
    lines.push('### Open Risk Findings');
    for (const f of openFindings) {
      lines.push(`- **[${f.severity.toUpperCase()}] ${f.title}** (\`${f.file}:${f.line}\` · ${f.category})`);
      lines.push(`  ${f.summary}`);
      lines.push(`  _Impact:_ ${f.impact}`);
      if (f.afterCode.trim()) {
        lines.push('  ```diff');
        for (const l of f.beforeCode.split('\n')) lines.push(`  - ${l}`);
        for (const l of f.afterCode.split('\n')) lines.push(`  + ${l}`);
        lines.push('  ```');
      }
    }
    lines.push('');
  }

  if (pr.missingTests.length > 0) {
    lines.push('### Missing Test Coverage');
    for (const t of pr.missingTests) {
      lines.push(`- **[${t.priority.toUpperCase()}]** \`${t.target}\` in \`${t.file}\`: ${t.scenario}`);
    }
  }

  return lines.join('\n');
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function safeExternalUrl(raw: string | undefined | null, allowedHosts: string[]): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!allowedHosts.some((allowed) => host === allowed.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
