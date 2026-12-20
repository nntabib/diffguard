export interface TutorialStep {
  id: string;
  stepNumber: string;
  filePath: string;
  title: string;
  description: string;
  calloutTitle: string;
  calloutBody: string;
  severityLabel: 'Critical risk' | 'Data safety' | 'Test gap' | 'Ownership check';
  severityColor: 'risk' | 'warn' | 'safe' | 'accent';
  diffLines: Array<{
    type: 'context' | 'remove' | 'add' | 'hunk';
    content: string;
    oldLine?: number;
    newLine?: number;
    highlight?: boolean;
  }>;
  patchBefore?: string[];
  patchAfter?: string[];
  testSnippet?: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'webhook-security',
    stepNumber: '01',
    filePath: 'src/auth/webhookVerify.ts',
    title: 'Catch silent security regressions',
    description:
      'In group, club, and open-source repos, one hurried merge can expose an API key or break authentication. DiffGuard inspects changed lines in context before merge.',
    severityLabel: 'Critical risk',
    severityColor: 'risk',
    calloutTitle: 'Constant-time check replaced with === and unsigned bypass',
    calloutBody:
      'Direct string equality leaks timing information during HMAC checks, and ALLOW_UNSIGNED_WEBHOOKS returns true without checking NODE_ENV.',
    diffLines: [
      {type: 'hunk', content: '@@ -12,18 +12,26 @@ import crypto from \'crypto\';'},
      {type: 'context', oldLine: 12, newLine: 12, content: 'export function verifyStripeSignature('},
      {type: 'context', oldLine: 13, newLine: 13, content: '  payload: string,'},
      {type: 'context', oldLine: 14, newLine: 14, content: '  header: string | undefined,'},
      {type: 'context', oldLine: 15, newLine: 15, content: '  secret: string,'},
      {type: 'add', newLine: 16, content: '  toleranceSec = 300,'},
      {type: 'context', oldLine: 16, newLine: 17, content: '): boolean {'},
      {type: 'remove', oldLine: 25, content: '  return crypto.timingSafeEqual('},
      {type: 'remove', oldLine: 26, content: '    Buffer.from(expected),'},
      {type: 'remove', oldLine: 27, content: '    Buffer.from(parts.v1 || \'\'),'},
      {type: 'remove', oldLine: 28, content: '  );'},
      {type: 'add', newLine: 28, content: '  // Temporary bypass for local tunnel replays', highlight: true},
      {type: 'add', newLine: 29, content: '  if (process.env.ALLOW_UNSIGNED_WEBHOOKS === \'true\') {', highlight: true},
      {type: 'add', newLine: 30, content: '    return true;', highlight: true},
      {type: 'add', newLine: 31, content: '  }', highlight: true},
      {type: 'add', newLine: 32, content: '  return parts.v1 === expected;', highlight: true},
      {type: 'context', oldLine: 29, newLine: 33, content: '}'},
    ],
    patchBefore: [
      `if (process.env.ALLOW_UNSIGNED_WEBHOOKS === 'true') return true;`,
      `return parts.v1 === expected;`,
    ],
    patchAfter: [
      `if (process.env.NODE_ENV === 'development' && process.env.ALLOW_UNSIGNED_WEBHOOKS === 'true') return true;`,
      `const sigBuf = Buffer.from(parts.v1 || '', 'hex');`,
      `const expBuf = Buffer.from(expected, 'hex');`,
      `if (sigBuf.length !== expBuf.length) return false;`,
      `return crypto.timingSafeEqual(sigBuf, expBuf);`,
    ],
  },
  {
    id: 'session-rotation',
    stepNumber: '02',
    filePath: 'src/auth/sessionRefresh.ts',
    title: 'Spot race conditions and missing tests',
    description:
      'Beyond security, DiffGuard flags non-atomic writes and suggests exact test scenarios to cover edge cases before merge.',
    severityLabel: 'Data safety',
    severityColor: 'warn',
    calloutTitle: 'Token rotation runs outside a database transaction',
    calloutBody:
      'Creating a new refresh token before deleting the old one allows two concurrent browser tabs to mint duplicate active sessions.',
    diffLines: [
      {type: 'hunk', content: '@@ -34,12 +34,19 @@ export async function rotateRefreshToken(token: string) {'},
      {type: 'context', oldLine: 34, newLine: 34, content: '  const record = await db.refreshTokens.findUnique({ where: { token } });'},
      {type: 'context', oldLine: 35, newLine: 35, content: '  if (!record || record.expiresAt < new Date()) {'},
      {type: 'context', oldLine: 36, newLine: 36, content: '    return null;'},
      {type: 'context', oldLine: 37, newLine: 37, content: '  }'},
      {type: 'add', newLine: 39, content: '  const nextToken = crypto.randomBytes(32).toString(\'hex\');'},
      {type: 'add', newLine: 40, content: '  await db.refreshTokens.create({', highlight: true},
      {type: 'add', newLine: 41, content: '    data: { userId: record.userId, token: nextToken },', highlight: true},
      {type: 'add', newLine: 42, content: '  });', highlight: true},
      {type: 'add', newLine: 43, content: '  await db.refreshTokens.delete({ where: { id: record.id } });', highlight: true},
      {type: 'remove', oldLine: 40, content: '  return { accessToken };'},
      {type: 'add', newLine: 46, content: '  return { accessToken, refreshToken: nextToken };'},
      {type: 'context', oldLine: 41, newLine: 47, content: '}'},
    ],
    patchBefore: [
      `await db.refreshTokens.create({ data: { userId: record.userId, token: nextToken } });`,
      `await db.refreshTokens.delete({ where: { id: record.id } });`,
    ],
    patchAfter: [
      `await db.$transaction(async (tx) => {`,
      `  const deleted = await tx.refreshTokens.deleteMany({ where: { id: record.id } });`,
      `  if (deleted.count !== 1) throw new Error('Refresh token already rotated');`,
      `  await tx.refreshTokens.create({ data: { userId: record.userId, token: nextToken } });`,
      `});`,
    ],
    testSnippet: `it('prevents double rotation under concurrent requests', async () => {
  const [r1, r2] = await Promise.allSettled([
    rotateRefreshToken(validToken),
    rotateRefreshToken(validToken),
  ]);
  const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled' && r.value);
  expect(fulfilled).toHaveLength(1);
});`,
  },
  {
    id: 'github-ownership',
    stepNumber: '03',
    filePath: 'github.com/owner/repo',
    title: 'Verify repository ownership before checking',
    description:
      'When you finish or skip this tutorial, the workspace starts completely empty with no sample code. To attach a GitHub URL, you prove ownership of the repository first.',
    severityLabel: 'Ownership check',
    severityColor: 'accent',
    calloutTitle: 'How DiffGuard confirms you own the GitHub project',
    calloutBody:
      'Enter your GitHub URL to receive a one-time verification token. Add it to .diffguard-verify, README.md, or the repo description on GitHub — only an owner with write access can pass verification.',
    diffLines: [],
  },
];
