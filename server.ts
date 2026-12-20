import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL = 'gemini-helium';

// Ephemeral HMAC key if no secret is supplied; signs ownership proofs server-side.
const PROOF_HMAC_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface GitHubChallenge {
  id: string;
  token: string;
  owner: string;
  repo: string;
  fullName: string;
  defaultBranch: string;
  ownerAvatarUrl: string;
  url: string;
  expiresAt: number;
}

const CHALLENGE_TTL_MS = 15 * 60 * 1000;
const MAX_CHALLENGES = 500;
const githubChallenges = new Map<string, GitHubChallenge>();

function pruneChallenges() {
  const now = Date.now();
  for (const [id, entry] of githubChallenges.entries()) {
    if (entry.expiresAt <= now) {
      githubChallenges.delete(id);
    }
  }
  while (githubChallenges.size > MAX_CHALLENGES) {
    const oldestKey = githubChallenges.keys().next().value;
    if (!oldestKey) break;
    githubChallenges.delete(oldestKey);
  }
}

const RATE_WINDOW_MS = 60 * 1000;
const MAX_RATE_BUCKETS = 2000;
const rateBuckets = new Map<string, number[]>();

function pruneRateBuckets(now: number) {
  for (const [key, timestamps] of rateBuckets.entries()) {
    const active = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
    if (active.length === 0) {
      rateBuckets.delete(key);
    } else {
      rateBuckets.set(key, active);
    }
  }
  while (rateBuckets.size > MAX_RATE_BUCKETS) {
    const oldest = rateBuckets.keys().next().value;
    if (!oldest) break;
    rateBuckets.delete(oldest);
  }
}

function createRateLimiter(bucketName: string, maxRequests: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketName}:${clientIp}`;

    if (rateBuckets.size > MAX_RATE_BUCKETS - 50) {
      pruneRateBuckets(now);
    }

    const recent = (rateBuckets.get(key) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
    if (recent.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - recent[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
      });
      return;
    }

    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

function cleanInputText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function getAllowedOrigin(req: express.Request): string | null {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      return new URL(appUrl).origin;
    } catch {
      // fall back to forwarded host
    }
  }
  const forwardedHost = req.get('x-forwarded-host') || req.get('host');
  if (!forwardedHost) return null;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  return `${proto}://${forwardedHost}`;
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signOwnershipProof(fullName: string, owner: string, verifiedAt: string): string {
  return crypto
    .createHmac('sha256', PROOF_HMAC_KEY)
    .update(`${fullName.toLowerCase()}|${owner.toLowerCase()}|${verifiedAt}`)
    .digest('hex');
}

function verifyOwnershipProof(
  fullName: string,
  owner: string,
  verifiedAt: string,
  signature: string,
): boolean {
  if (!fullName || !owner || !verifiedAt || !signature) return false;
  const expected = signOwnershipProof(fullName, owner, verifiedAt);
  return safeEqualText(expected, signature);
}

function parseGitHubRepoUrl(rawUrl: string): {owner: string; repo: string; normalizedUrl: string} | null {
  const trimmed = cleanInputText(rawUrl, 300);
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname !== 'github.com' && hostname !== 'www.github.com') {
    return null;
  }

  const segments = parsed.pathname
    .replace(/\.git$/i, '')
    .split('/')
    .filter(Boolean);

  if (segments.length < 2) return null;

  const owner = segments[0];
  const repo = segments[1];
  const validName = /^[A-Za-z0-9_.-]{1,100}$/;
  if (
    !validName.test(owner) ||
    !validName.test(repo) ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..'
  ) {
    return null;
  }

  return {
    owner,
    repo,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

function githubHeaders(accept = 'application/vnd.github+json'): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    'User-Agent': 'DiffGuard-Verifier',
    'Cache-Control': 'no-cache',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function fetchGitHubFileText(
  owner: string,
  repo: string,
  filePath: string,
  branch: string,
): Promise<string | null> {
  const safePath = filePath
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo,
  )}/contents/${safePath}?ref=${encodeURIComponent(branch)}&_ts=${Date.now()}`;

  const res = await fetch(url, {
    headers: githubHeaders(),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;

  const payload = (await res.json()) as {content?: string; encoding?: string};
  if (!payload || typeof payload.content !== 'string') return null;

  if (payload.encoding === 'base64') {
    return Buffer.from(payload.content.replace(/\s+/g, ''), 'base64').toString('utf8');
  }
  return payload.content;
}

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey: string | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return cachedGeminiClient;
}

function getFriendlyApiError(err: unknown): {status: number; message: string} {
  const raw = err instanceof Error ? err.message : String(err);
  if (/GEMINI_API_KEY is not configured/i.test(raw)) {
    return {
      status: 503,
      message: 'API key is not configured yet. Please check Settings > Secrets to enable live PR analysis.',
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Please verify your API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message: 'Rate limit or quota exceeded. Wait a moment and retry, or check your billing quota in Settings > Secrets.',
    };
  }
  const isProd = process.env.NODE_ENV === 'production';
  return {
    status: 500,
    message: isProd
      ? 'Could not complete analysis right now. Please try again.'
      : raw || 'Failed to analyze diff with Gemini API.',
  };
}

const analyzeSchema = {
  type: 'object',
  properties: {
    executiveSummary: {
      type: 'string',
      description: 'Concise 2-sentence engineering risk summary explaining what changed and why it matters before merge.',
    },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: {
            type: 'string',
            enum: ['critical', 'high', 'moderate', 'low'],
          },
          category: {
            type: 'string',
            enum: [
              'Security',
              'Logic Bug',
              'Missing Test',
              'Performance',
              'Data Safety',
              'API Contract',
              'Error Handling',
            ],
          },
          file: {type: 'string', description: 'Relative file path matching the diff.'},
          line: {type: 'integer', description: 'Line number in the new file where the risk appears.'},
          title: {type: 'string', description: 'Short actionable headline (under 10 words).'},
          summary: {type: 'string', description: 'Plain-language explanation of the exact bug, risk, or gap.'},
          impact: {type: 'string', description: 'Concrete production consequence if merged as-is.'},
          beforeCode: {type: 'string', description: 'The risky snippet from the diff (1-6 lines).'},
          afterCode: {type: 'string', description: 'The safer replacement snippet (1-8 lines).'},
        },
        required: [
          'severity',
          'category',
          'file',
          'line',
          'title',
          'summary',
          'impact',
          'beforeCode',
          'afterCode',
        ],
      },
    },
    missingTests: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          file: {type: 'string'},
          target: {type: 'string', description: 'Function, handler, or component needing test coverage.'},
          priority: {type: 'string', enum: ['high', 'medium', 'low']},
          scenario: {type: 'string', description: 'Specific untested edge case or failure path.'},
          suggestedTestFile: {type: 'string', description: 'Recommended test file path (e.g. foo.test.ts).'},
          starterCode: {type: 'string', description: 'Short runnable Vitest/Jest test snippet (6-18 lines).'},
        },
        required: ['file', 'target', 'priority', 'scenario', 'suggestedTestFile', 'starterCode'],
      },
    },
  },
  required: ['executiveSummary', 'findings', 'missingTests'],
};

const generateTestSchema = {
  type: 'object',
  properties: {
    suggestedTestFile: {type: 'string'},
    explanation: {type: 'string'},
    testCode: {type: 'string'},
  },
  required: ['suggestedTestFile', 'explanation', 'testCode'],
};

const checkCodeSchema = {
  type: 'object',
  properties: {
    detectedLanguage: {
      type: 'string',
      description: 'Programming language detected from the pasted code.',
    },
    overallStatus: {
      type: 'string',
      enum: ['Critical issues', 'Needs fixes', 'Minor improvements', 'Looks solid'],
    },
    summary: {
      type: 'string',
      description: 'Friendly, plain-English 1-2 sentence summary explaining the main issues found (or confirming the code looks solid).',
    },
    problems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: {type: 'string', enum: ['critical', 'high', 'moderate', 'low']},
          category: {
            type: 'string',
            enum: ['Bug', 'Security', 'Edge Case', 'Performance', 'Readability', 'Error Handling'],
          },
          line: {type: 'integer', description: '1-based line number in the pasted code.'},
          title: {type: 'string', description: 'Short plain-English title of the problem.'},
          explanation: {type: 'string', description: 'Clear explanation of why this breaks or causes trouble.'},
          howToFix: {type: 'string', description: 'Concrete step telling the coder how to fix it.'},
          problemCode: {type: 'string', description: 'Exact buggy line(s) from the pasted code.'},
          fixedSnippet: {type: 'string', description: 'Direct fixed replacement line(s).'},
        },
        required: [
          'severity',
          'category',
          'line',
          'title',
          'explanation',
          'howToFix',
          'problemCode',
          'fixedSnippet',
        ],
      },
    },
    rating: {
      type: 'object',
      properties: {
        score: {
          type: 'integer',
          description: 'Overall code quality rating from 0 to 100.',
        },
        grade: {
          type: 'string',
          enum: ['A+', 'A', 'B', 'C', 'D', 'F'],
        },
        label: {
          type: 'string',
          description: 'Short 2-3 word label such as Clean & ready, Solid work, Needs polish, Needs fixes, or Risky code.',
        },
        reason: {
          type: 'string',
          description: 'One concise plain-English sentence explaining why this code earned its rating.',
        },
        breakdown: {
          type: 'object',
          properties: {
            correctness: {type: 'integer', description: 'Score from 1 to 10 for logic and bug-free behavior.'},
            security: {type: 'integer', description: 'Score from 1 to 10 for safety and input handling.'},
            readability: {type: 'integer', description: 'Score from 1 to 10 for clarity and structure.'},
            performance: {type: 'integer', description: 'Score from 1 to 10 for efficiency and scalability.'},
          },
          required: ['correctness', 'security', 'readability', 'performance'],
        },
      },
      required: ['score', 'grade', 'label', 'reason', 'breakdown'],
    },
    fixedCode: {
      type: 'string',
      description: 'The complete updated code with all problems fixed cleanly. If no problems exist, return the original code.',
    },
  },
  required: ['detectedLanguage', 'overallStatus', 'summary', 'rating', 'problems', 'fixedCode'],
};

const HARDWARE_CATEGORIES = [
  'CPU (Processor)',
  'GPU (Graphics Card)',
  'Motherboard',
  'RAM (Memory)',
  'PSU (Power Supply)',
  'Storage (SSD/HDD)',
  'CPU Cooler',
  'Case (Chassis)',
  'Operating System & Drivers (Linux / Windows)',
  'Monitor / Display',
  'Networking & Peripherals',
] as const;

const hardwareCheckSchema = {
  type: 'object',
  properties: {
    verdict: {
      type: 'string',
      enum: ['SAFE', 'BOTTLENECK', 'WARNING', 'CRITICAL (Do Not Install)'],
    },
    riskScore: {
      type: 'integer',
      description: 'Risk score from 0 to 100 where higher means more risk.',
    },
    components: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: {type: 'integer', description: '1-based index from 1 to 11.'},
          category: {type: 'string'},
          status: {type: 'string', enum: ['OK', 'WARN', 'FAIL', 'UNKNOWN']},
          specified: {type: 'boolean', description: 'True if user named this part/OS, false if omitted.'},
          detail: {type: 'string', description: 'Concise 1-2 line compatibility/risk analysis.'},
        },
        required: ['index', 'category', 'status', 'specified', 'detail'],
      },
    },
    topRisks: {
      type: 'array',
      items: {type: 'string'},
      description: 'Exactly 3 crisp bullet items describing what could break, crash, bottleneck, or overheat.',
    },
    companionUpgrades: {
      type: 'array',
      items: {type: 'string'},
      description: 'Minimum companion upgrades needed to make the build balanced and safe.',
    },
  },
  required: ['verdict', 'riskScore', 'components', 'topRisks', 'companionUpgrades'],
};

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers (iframe-compatible: no X-Frame-Options: DENY)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (isProd) {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com data:",
          "img-src 'self' https://avatars.githubusercontent.com data:",
          "connect-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; '),
      );
    } else {
      res.setHeader('Content-Security-Policy', "object-src 'none'; base-uri 'self'");
    }
    next();
  });

  // Block hidden dotfiles and internal server/config paths before static/SPA handlers
  app.use((req, res, next) => {
    let decodedPath = req.path;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      res.status(400).json({error: 'Invalid request path.'});
      return;
    }
    const lower = decodedPath.toLowerCase();
    const blockedExact = new Set([
      '/server.ts',
      '/package.json',
      '/bun.lock',
      '/tsconfig.json',
      '/vite.config.ts',
      '/metadata.json',
      '/.env',
      '/.env.example',
      '/.gitignore',
      '/admin',
      '/api/admin',
      '/api/debug',
    ]);
    if (
      blockedExact.has(lower) ||
      lower.startsWith('/.git') ||
      lower.startsWith('/.env') ||
      lower.startsWith('/admin/') ||
      lower.startsWith('/api/admin/') ||
      lower.startsWith('/api/debug/') ||
      (isProd && lower.startsWith('/node_modules/'))
    ) {
      res.status(404).json({error: 'Not found.'});
      return;
    }
    next();
  });

  // Strict same-origin CORS guard for API endpoints (no wildcard '*')
  app.use('/api', (req, res, next) => {
    res.setHeader('Vary', 'Origin');
    const origin = req.get('origin');
    if (origin) {
      const allowed = getAllowedOrigin(req);
      const isLocalDev = !isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
      const isSameOrigin = allowed !== null && origin === allowed;
      if (!isSameOrigin && !isLocalDev) {
        res.status(403).json({error: 'Cross-origin API requests are not allowed.'});
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({limit: '512kb'}));

  const apiLimiter = createRateLimiter('api', 60);
  const aiLimiter = createRateLimiter('ai', 15);
  const githubLimiter = createRateLimiter('github', 12);

  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  // Step 1: Validate a GitHub repository URL and issue a single-use ownership challenge token
  app.post('/api/github/challenge', githubLimiter, async (req, res) => {
    try {
      const rawUrl = cleanInputText(req.body?.url, 300);
      const parsed = parseGitHubRepoUrl(rawUrl);
      if (!parsed) {
        res.status(400).json({
          error: 'Enter a valid GitHub repository URL, such as https://github.com/owner/repo.',
        });
        return;
      }

      const repoRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(
          parsed.repo,
        )}`,
        {headers: githubHeaders(), signal: AbortSignal.timeout(10000)},
      );

      if (repoRes.status === 404) {
        res.status(404).json({
          error:
            'Repository not found or is private. Make sure the URL is correct and publicly readable for ownership verification.',
        });
        return;
      }

      if (repoRes.status === 403 || repoRes.status === 429) {
        res.status(429).json({
          error: 'GitHub API rate limit reached. Please wait a minute and try again.',
        });
        return;
      }

      if (!repoRes.ok) {
        res.status(502).json({
          error: 'Could not reach GitHub right now. Please try again shortly.',
        });
        return;
      }

      const repoData = (await repoRes.json()) as {
        full_name: string;
        default_branch: string;
        owner: {login: string; avatar_url?: string};
        html_url?: string;
      };

      pruneChallenges();
      const challengeId = crypto.randomBytes(12).toString('hex');
      const token = `diffguard-verify=${crypto.randomBytes(8).toString('hex')}`;
      const expiresAt = Date.now() + CHALLENGE_TTL_MS;

      const challenge: GitHubChallenge = {
        id: challengeId,
        token,
        owner: repoData.owner.login,
        repo: parsed.repo,
        fullName: repoData.full_name,
        defaultBranch: repoData.default_branch || 'main',
        ownerAvatarUrl: repoData.owner.avatar_url || '',
        url: repoData.html_url || parsed.normalizedUrl,
        expiresAt,
      };

      githubChallenges.set(challengeId, challenge);

      res.json({
        challengeId: challenge.id,
        token: challenge.token,
        url: challenge.url,
        owner: challenge.owner,
        repo: challenge.repo,
        fullName: challenge.fullName,
        defaultBranch: challenge.defaultBranch,
        ownerAvatarUrl: challenge.ownerAvatarUrl,
        expiresAt: new Date(expiresAt).toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create verification challenge.',
      });
    }
  });

  // Step 2: Check live GitHub repo proof (file, README, or description) to prove caller owns the project
  app.post('/api/github/verify', githubLimiter, async (req, res) => {
    try {
      const challengeId = cleanInputText(req.body?.challengeId, 64);
      if (!/^[a-f0-9]{24}$/.test(challengeId)) {
        res.status(400).json({error: 'Invalid verification challenge ID.'});
        return;
      }
      pruneChallenges();
      const challenge = githubChallenges.get(challengeId);

      if (!challenge) {
        res.status(400).json({
          error: 'Verification challenge expired or was not found. Request a new token and try again.',
        });
        return;
      }

      const repoRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(challenge.owner)}/${encodeURIComponent(
          challenge.repo,
        )}?_ts=${Date.now()}`,
        {headers: githubHeaders(), signal: AbortSignal.timeout(10000)},
      );

      if (repoRes.status === 403 || repoRes.status === 429) {
        res.status(429).json({
          error: 'GitHub API rate limit reached. Wait a moment and click Verify again.',
        });
        return;
      }

      if (!repoRes.ok) {
        res.status(404).json({
          error: 'Could not read repository metadata from GitHub.',
        });
        return;
      }

      const repoData = (await repoRes.json()) as {
        description?: string | null;
        default_branch?: string;
        full_name?: string;
        owner?: {login?: string; avatar_url?: string};
        html_url?: string;
      };

      const defaultBranch = repoData.default_branch || challenge.defaultBranch;
      const expectedToken = challenge.token;
      let matchedMethod: 'file' | 'readme' | 'description' | null = null;

      // 1. Check dedicated .diffguard-verify file on default branch
      const verifyFile = await fetchGitHubFileText(
        challenge.owner,
        challenge.repo,
        '.diffguard-verify',
        defaultBranch,
      );
      if (verifyFile && verifyFile.includes(expectedToken)) {
        matchedMethod = 'file';
      }

      // 2. Check repository About / Description
      if (!matchedMethod && typeof repoData.description === 'string') {
        if (repoData.description.includes(expectedToken)) {
          matchedMethod = 'description';
        }
      }

      // 3. Check README.md on default branch
      if (!matchedMethod) {
        const readme = await fetchGitHubFileText(
          challenge.owner,
          challenge.repo,
          'README.md',
          defaultBranch,
        );
        if (readme && readme.includes(expectedToken)) {
          matchedMethod = 'readme';
        }
      }

      if (!matchedMethod) {
        res.status(422).json({
          error: `Token not found yet in ${challenge.fullName}. Add "${expectedToken}" to .diffguard-verify, README.md, or the repository Description, then click Verify again.`,
        });
        return;
      }

      githubChallenges.delete(challengeId);

      const verifiedAt = new Date().toISOString();
      const fullName = repoData.full_name || challenge.fullName;
      const owner = repoData.owner?.login || challenge.owner;
      const proofSignature = signOwnershipProof(fullName, owner, verifiedAt);

      res.json({
        verified: {
          url: repoData.html_url || challenge.url,
          owner,
          repo: challenge.repo,
          fullName,
          defaultBranch,
          ownerAvatarUrl: repoData.owner?.avatar_url || challenge.ownerAvatarUrl,
          method: matchedMethod,
          verifiedAt,
          proofSignature,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Verification failed. Please retry.',
      });
    }
  });

  // Step 3: Optionally fetch a real PR unified diff from a verified repository
  app.post('/api/github/fetch-pr', githubLimiter, async (req, res) => {
    try {
      const verified = req.body?.verified;
      const prNumberRaw = cleanInputText(String(req.body?.prNumber ?? ''), 12).replace(/^#/, '');
      const prNumber = Number.parseInt(prNumberRaw, 10);

      if (
        !verified ||
        typeof verified.fullName !== 'string' ||
        typeof verified.owner !== 'string' ||
        typeof verified.verifiedAt !== 'string' ||
        typeof verified.proofSignature !== 'string' ||
        !verifyOwnershipProof(
          verified.fullName,
          verified.owner,
          verified.verifiedAt,
          verified.proofSignature,
        )
      ) {
        res.status(403).json({
          error: 'Repository ownership must be verified before fetching pull requests.',
        });
        return;
      }

      if (!/^\d+$/.test(prNumberRaw) || !Number.isFinite(prNumber) || prNumber <= 0 || prNumber > 1000000) {
        res.status(400).json({error: 'Enter a valid pull request number (e.g. 42).'});
        return;
      }

      const [owner, repo] = verified.fullName.split('/');
      if (!owner || !repo) {
        res.status(400).json({error: 'Invalid repository name.'});
        return;
      }

      const metaRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
          repo,
        )}/pulls/${prNumber}`,
        {headers: githubHeaders(), signal: AbortSignal.timeout(10000)},
      );

      if (metaRes.status === 404) {
        res.status(404).json({error: `Pull request #${prNumber} was not found in ${verified.fullName}.`});
        return;
      }

      if (!metaRes.ok) {
        res.status(502).json({error: 'Could not load pull request metadata from GitHub.'});
        return;
      }

      const meta = (await metaRes.json()) as {
        title?: string;
        base?: {ref?: string};
        head?: {ref?: string};
      };

      const diffRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
          repo,
        )}/pulls/${prNumber}`,
        {
          headers: githubHeaders('application/vnd.github.v3.diff'),
          signal: AbortSignal.timeout(10000),
        },
      );

      if (!diffRes.ok) {
        res.status(502).json({error: 'Could not download unified diff from GitHub.'});
        return;
      }

      const rawDiff = await diffRes.text();
      if (!rawDiff.trim()) {
        res.status(422).json({error: `Pull request #${prNumber} has no diff content.`});
        return;
      }

      res.json({
        title: meta.title || `PR #${prNumber}`,
        baseBranch: meta.base?.ref || 'main',
        headBranch: meta.head?.ref || `pr-${prNumber}`,
        rawDiff: rawDiff.slice(0, 60000),
        truncated: rawDiff.length > 60000,
      });
    } catch (err) {
      res.status(500).json({
        error: isProd ? 'Failed to fetch pull request diff.' : err instanceof Error ? err.message : 'Failed to fetch pull request diff.',
      });
    }
  });

  app.post('/api/analyze', aiLimiter, async (req, res) => {
    try {
      const rawDiff = typeof req.body?.rawDiff === 'string' ? req.body.rawDiff.trim() : '';
      const title = cleanInputText(req.body?.title, 200, 'Untitled pull request');
      const baseBranch = cleanInputText(req.body?.baseBranch, 120, 'main');
      const headBranch = cleanInputText(req.body?.headBranch, 120, 'feature/update');
      const focus = ['balanced', 'security', 'tests'].includes(req.body?.focus)
        ? req.body.focus
        : 'balanced';

      if (!rawDiff) {
        res.status(400).json({error: 'Please provide a git diff or code snippet to analyze.'});
        return;
      }

      if (rawDiff.length > 60000) {
        res.status(400).json({error: 'Diff is too large. Please keep input under 60,000 characters.'});
        return;
      }

      // If caller supplies a GitHub ownership proof, verify its HMAC signature server-side
      const githubProof = req.body?.github;
      if (githubProof) {
        const validProof =
          typeof githubProof.fullName === 'string' &&
          typeof githubProof.owner === 'string' &&
          typeof githubProof.verifiedAt === 'string' &&
          typeof githubProof.proofSignature === 'string' &&
          verifyOwnershipProof(
            githubProof.fullName,
            githubProof.owner,
            githubProof.verifiedAt,
            githubProof.proofSignature,
          );
        if (!validProof) {
          res.status(403).json({
            error: 'GitHub ownership verification could not be confirmed. Re-verify your repository URL first.',
          });
          return;
        }
      }

      const focusInstruction =
        focus === 'security'
          ? 'Prioritize security vulnerabilities (injection, auth bypass, secrets, SSRF, XSS, timing attacks, unsafe deserialization) first, then correctness and tests.'
          : focus === 'tests'
            ? 'Prioritize missing unit/integration/edge-case test coverage thoroughly, identifying untested branches, error paths, and boundary values alongside critical bugs.'
            : 'Balance security flaws, logic regressions, data safety, error handling, performance traps, and missing test coverage equally.';

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction: `You are DiffGuard, a senior staff code reviewer helping student teams, university clubs, capstone groups, and open-source maintainers catch pre-merge PR risks, broken configs, leaked secrets, and missing tests.
${focusInstruction}
Rules:
- Only report concrete, grounded issues actually visible in the provided diff or snippet. Never invent unrelated files or fake line numbers.
- For every finding, provide realistic, drop-in beforeCode and afterCode snippets that directly fix the problem.
- For missingTests, identify real untested branches, boundary inputs, concurrency/retry edge cases, or error paths introduced by the change.
- Return crisp, direct, developer-friendly language with zero fluff or marketing speak.
- Limit findings to the 3–8 highest-signal items and missingTests to 2–5 specific scenarios.`,
        input: `PR Title: ${title}
Branches: ${baseBranch} <- ${headBranch}
Review Focus: ${focus}

Diff / Code Input:
\`\`\`diff
${rawDiff}
\`\`\``,
        generation_config: {thinking_level: 'minimal'},
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: analyzeSchema,
        },
        store: false,
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({error: 'Gemini returned an empty response. Please try again.'});
        return;
      }

      let parsed: {
        executiveSummary?: string;
        findings?: Array<Record<string, unknown>>;
        missingTests?: Array<Record<string, unknown>>;
      };
      try {
        parsed = JSON.parse(outputText);
      } catch {
        res.status(502).json({error: 'Failed to parse structured review output from Gemini.'});
        return;
      }

      res.json(parsed);
    } catch (err) {
      const {status, message} = getFriendlyApiError(err);
      res.status(status).json({error: message});
    }
  });

  app.post('/api/generate-test', aiLimiter, async (req, res) => {
    try {
      const prTitle = cleanInputText(req.body?.prTitle, 200);
      const file = cleanInputText(req.body?.file, 300);
      const target = cleanInputText(req.body?.target, 200);
      const scenario = cleanInputText(req.body?.scenario, 1000);
      const rawDiffExcerpt =
        typeof req.body?.rawDiffExcerpt === 'string' ? req.body.rawDiffExcerpt.slice(0, 16000) : '';

      if (!file || !scenario) {
        res.status(400).json({error: 'Missing file or test scenario description.'});
        return;
      }

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You are a senior test engineer writing concise, idiomatic, runnable unit tests (Vitest/Jest style) tailored to the exact code diff and missing scenario provided. Include clear arrange/act/assert structure and realistic mocks. Avoid vague TODO comments.',
        input: `PR: ${prTitle}
Source File: ${file}
Target Function / Path: ${target}
Scenario to cover: ${scenario}

Relevant Diff:
\`\`\`diff
${rawDiffExcerpt}
\`\`\``,
        generation_config: {thinking_level: 'minimal'},
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: generateTestSchema,
        },
        store: false,
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({error: 'Gemini returned an empty test suite response.'});
        return;
      }

      const parsed = JSON.parse(outputText);
      res.json(parsed);
    } catch (err) {
      const {status, message} = getFriendlyApiError(err);
      res.status(status).json({error: message});
    }
  });

  app.post('/api/check-code', aiLimiter, async (req, res) => {
    try {
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      const language = cleanInputText(req.body?.language, 32, 'auto');
      const targetLanguage = cleanInputText(req.body?.targetLanguage, 32, 'same');
      const goal = cleanInputText(req.body?.goal, 300);

      if (!code) {
        res.status(400).json({error: 'Please paste your code before running a check.'});
        return;
      }

      if (code.length > 50000) {
        res.status(400).json({error: 'Code is too long. Please keep snippets under 50,000 characters.'});
        return;
      }

      const numberedCode = code
        .split(/\r?\n/)
        .map((line: string, i: number) => `${i + 1}: ${line}`)
        .join('\n');

      const wantsConversion =
        Boolean(targetLanguage) &&
        targetLanguage !== 'same' &&
        targetLanguage !== 'auto' &&
        targetLanguage.toLowerCase() !== language.toLowerCase();

      const languageRule = wantsConversion
        ? `- Write fixedCode in ${targetLanguage}, fixing all bugs while cleanly converting the logic to idiomatic ${targetLanguage}.`
        : '- Write fixedCode in the same programming language as the input code.';

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction: `You are DiffGuard, a fast senior code reviewer supporting students, club developers, and open-source contributors.
Rules:
- Be concise and fast: report at most 6 highest-impact problems with short 1-sentence plain-English explanations and howToFix steps.
- Reference accurate 1-based line numbers matching the numbered code provided.
- Look for real bugs, crashes, leaked keys/secrets, security issues, unhandled errors, edge cases, and performance traps.
- If the code is clean, return overallStatus "Looks solid" and an empty problems array.
- Rate fairly from 0 to 100 (A+: 95-100, A: 88-94, B: 75-87, C: 55-74, D: 35-54, F: 0-34) with 1-10 scores for correctness, security, readability, and performance.
${languageRule}
- Return fixedCode ready to copy with minimal unnecessary comments.`,
        input: `Input language: ${language}
Target output language: ${wantsConversion ? targetLanguage : 'same as input'}
${goal ? `Goal: ${goal}\n` : ''}
Code:
\`\`\`
${numberedCode}
\`\`\``,
        generation_config: {thinking_level: 'minimal'},
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: checkCodeSchema,
        },
        store: false,
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({error: 'Gemini returned an empty response. Please try again.'});
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(outputText);
      } catch {
        res.status(502).json({error: 'Could not parse code check results. Please try again.'});
        return;
      }

      const rawRating = (parsed.rating && typeof parsed.rating === 'object'
        ? parsed.rating
        : {}) as Record<string, unknown>;
      const rawBreakdown = (rawRating.breakdown && typeof rawRating.breakdown === 'object'
        ? rawRating.breakdown
        : {}) as Record<string, unknown>;
      const clamp = (val: unknown, min: number, max: number, fallback: number) => {
        const n = Math.round(Number(val));
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, n));
      };
      const score = clamp(rawRating.score, 0, 100, 70);
      const validGrades = ['A+', 'A', 'B', 'C', 'D', 'F'];
      const computedGrade =
        score >= 95 ? 'A+' : score >= 88 ? 'A' : score >= 75 ? 'B' : score >= 55 ? 'C' : score >= 35 ? 'D' : 'F';
      const grade =
        typeof rawRating.grade === 'string' && validGrades.includes(rawRating.grade)
          ? rawRating.grade
          : computedGrade;
      const defaultLabel =
        score >= 95
          ? 'Clean & ready'
          : score >= 88
            ? 'Great code'
            : score >= 75
              ? 'Solid work'
              : score >= 55
                ? 'Needs polish'
                : score >= 35
                  ? 'Needs fixes'
                  : 'Risky code';

      parsed.rating = {
        score,
        grade,
        label: cleanInputText(rawRating.label, 40, defaultLabel),
        reason: cleanInputText(rawRating.reason, 240, 'Rating based on correctness, safety, clarity, and efficiency.'),
        breakdown: {
          correctness: clamp(rawBreakdown.correctness, 1, 10, Math.max(1, Math.round(score / 10))),
          security: clamp(rawBreakdown.security, 1, 10, Math.max(1, Math.round(score / 10))),
          readability: clamp(rawBreakdown.readability, 1, 10, Math.max(1, Math.round(score / 10))),
          performance: clamp(rawBreakdown.performance, 1, 10, Math.max(1, Math.round(score / 10))),
        },
      };

      if (wantsConversion) {
        parsed.outputLanguage = targetLanguage;
      }

      res.json(parsed);
    } catch (err) {
      const {status, message} = getFriendlyApiError(err);
      res.status(status).json({error: message});
    }
  });

  app.post('/api/hardware-check', aiLimiter, async (req, res) => {
    try {
      const description = cleanInputText(req.body?.description, 12000);
      const mode = req.body?.mode === 'full' ? 'full' : 'upgrade';
      const osPreference = cleanInputText(req.body?.osPreference, 60, 'Unspecified');
      const partsInput =
        req.body?.parts && typeof req.body.parts === 'object'
          ? (req.body.parts as Record<string, unknown>)
          : {};

      const partEntries: string[] = [];
      const partLabels: Array<[string, string]> = [
        ['cpu', 'CPU'],
        ['gpu', 'GPU'],
        ['motherboard', 'Motherboard'],
        ['ram', 'RAM'],
        ['psu', 'PSU'],
        ['storage', 'Storage'],
        ['cooler', 'CPU Cooler'],
        ['case', 'Case'],
        ['os', 'OS & Drivers'],
        ['monitor', 'Monitor'],
        ['networking', 'Networking & Peripherals'],
      ];
      for (const [key, label] of partLabels) {
        const val = cleanInputText(partsInput[key], 300);
        if (val) {
          partEntries.push(`${label}: ${val}`);
        }
      }

      if (!description && partEntries.length === 0) {
        res.status(400).json({
          error: 'Describe your PC setup, upgrade, or fill in at least one component field.',
        });
        return;
      }

      const combinedInput = [
        `Build mode: ${mode === 'full' ? 'Full PC build' : 'Upgrade / Part swap'}`,
        `Target OS: ${osPreference}`,
        description ? `User description:\n${description}` : '',
        partEntries.length > 0 ? `Structured parts:\n${partEntries.join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: MODEL,
        system_instruction: `You are DiffGuard Hardware & OS Guard, a strict PC build compatibility and Linux/Windows system risk analyzer for budget student builds, college computer lab upgrades, Linux dual-boot setups, and community/club workstations.

You MUST evaluate ALL 11 categories in exact order 1 to 11. Do NOT skip any category, and NEVER repeat or reuse the same description across two different components — every component MUST have specific, category-tailored technical guidance.
If the user does not specify a part, set specified: false, status: "UNKNOWN", start detail with "Not specified — assume risk / verify before buying." and concisely explain what specific specs to verify for THAT category only.

Evaluate every single category concisely (1-2 lines each):
1. CPU (Processor): Socket match, generation, core/thread count, estimated bottleneck % at 1080p / 1440p / 4K (when paired with a GPU), IPC limits, PCIe lane count.
2. GPU (Graphics Card): Length/slot clearance, VRAM limits, PCIe version bottleneck (4.0 vs 5.0), power connector type (12V-2x6 / 8-pin).
3. Motherboard: Socket compatibility, chipset features, BIOS update requirement, VRM thermal capability, M.2/PCIe bandwidth sharing.
4. RAM (Memory): DDR4 vs DDR5 compatibility, capacity, speed (MT/s), XMP/EXPO stability, dual-channel setup.
5. PSU (Power Supply): Total wattage headroom, transient spike tolerance, ATX 3.0/3.1 standard, required native cables, efficiency rating.
6. Storage (SSD/HDD): NVMe Gen 3/4/5 speed compatibility, M.2 heatsink clearance, SATA port conflicts.
7. CPU Cooler: TDP cooling capacity, socket mounting bracket, air cooler height clearance or AIO radiator fit.
8. Case (Chassis): Max GPU length, max CPU cooler height, PSU length/shroud clearance, front/top airflow path.
9. Operating System & Drivers (Linux / Windows):
   - Linux: Minimum kernel version, NVIDIA/AMD/Intel driver support, Wayland vs X11 quirks, CUDA/ROCm compatibility, Secure Boot signing issues.
   - Windows: Driver version notes, TPM/Secure Boot/Win11 requirements, chipset drivers.
10. Monitor / Display: Resolution vs GPU pairing (flag severe bottleneck like RTX 5090 at 1080p), refresh rate, DisplayPort/HDMI bandwidth.
11. Networking & Peripherals: Wi-Fi/Ethernet card slots, USB power limits, UPS battery backup load.

Strict verdict rules:
- CRITICAL (Do Not Install): Physical incompatibility, wrong socket/DDR generation, insufficient PSU risking shutdown/damage, or severe BIOS/fitment blocker.
- WARNING: Missing critical specs, heavy thermal/VRM/PSU headroom risk, Linux driver/kernel traps, or BIOS update needed before boot.
- BOTTLENECK: Physically safe and compatible, but major CPU/GPU/display/PCIe mismatch limits performance.
- SAFE: Compatible, balanced, adequate headroom, and clean OS/driver path.

Return strictly valid JSON matching the schema:
- riskScore: integer 0-100 (higher = more risk).
- topRisks: exactly 3 concise bullets on what could break, crash, bottleneck, or overheat.
- companionUpgrades: minimum upgrades needed for a balanced, safe build (or state none needed if SAFE).`,
        input: combinedInput,
        generation_config: {thinking_level: 'minimal'},
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: hardwareCheckSchema,
        },
        store: false,
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({error: 'Gemini returned an empty hardware report. Please try again.'});
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(outputText);
      } catch {
        res.status(502).json({error: 'Could not parse hardware compatibility report. Please try again.'});
        return;
      }

      const validVerdicts = new Set([
        'SAFE',
        'BOTTLENECK',
        'WARNING',
        'CRITICAL (Do Not Install)',
      ]);
      const validStatuses = new Set(['OK', 'WARN', 'FAIL', 'UNKNOWN']);
      const verdict =
        typeof parsed.verdict === 'string' && validVerdicts.has(parsed.verdict)
          ? parsed.verdict
          : 'WARNING';
      const rawScore = Math.round(Number(parsed.riskScore));
      const riskScore = Number.isFinite(rawScore) ? Math.min(100, Math.max(0, rawScore)) : 50;

      const rawComponents = Array.isArray(parsed.components) ? parsed.components : [];
      const unspecifiedPrefix = 'Not specified — assume risk / verify before buying.';
      const UNIQUE_COMPONENT_FALLBACKS: Record<number, string> = {
        1: `${unspecifiedPrefix} Confirm CPU socket, generation, core/thread count, PCIe lane count, and expected bottleneck % at 1080p/1440p/4K with your GPU.`,
        2: `${unspecifiedPrefix} Verify GPU length and slot thickness, VRAM capacity for your workloads, PCIe link version (4.0 vs 5.0), and power connector type (12V-2x6 or 8-pin).`,
        3: `${unspecifiedPrefix} Check motherboard socket match, chipset features, BIOS update requirement for your CPU, VRM thermal headroom, and shared M.2/PCIe lanes.`,
        4: `${unspecifiedPrefix} Confirm DDR4 vs DDR5 slot compatibility, total capacity, rated speed (MT/s), dual-channel kit layout, and XMP/EXPO stability.`,
        5: `${unspecifiedPrefix} Verify total wattage headroom, transient spike tolerance, ATX 3.0/3.1 rating, required native GPU/CPU power cables, and 80+ efficiency tier.`,
        6: `${unspecifiedPrefix} Check NVMe Gen 3/4/5 slot compatibility, M.2 heatsink clearance under the GPU, and whether populated M.2 slots disable any SATA ports.`,
        7: `${unspecifiedPrefix} Confirm cooler TDP rating, included socket mounting bracket, tower air height clearance, or AIO radiator size support inside your case.`,
        8: `${unspecifiedPrefix} Measure max GPU length, max CPU cooler height, PSU length and shroud clearance, and unobstructed front/top airflow paths.`,
        9: `${unspecifiedPrefix} Review target OS driver support: Linux kernel version, GPU Wayland/X11 behavior, CUDA/ROCm, and Secure Boot signing; or Windows 11 TPM 2.0 and chipset drivers.`,
        10: `${unspecifiedPrefix} Check display resolution and refresh rate against GPU capability to avoid severe bottlenecks, plus DisplayPort/HDMI version bandwidth.`,
        11: `${unspecifiedPrefix} Verify free PCIe/M.2 slots for Wi-Fi or Ethernet cards, USB power limits for hubs/docks, and UPS battery backup wattage load.`,
      };
      const seenDetails = new Set<string>();
      const components = HARDWARE_CATEGORIES.map((category, idx) => {
        const expectedIndex = idx + 1;
        const categoryFallback =
          UNIQUE_COMPONENT_FALLBACKS[expectedIndex] ??
          `${unspecifiedPrefix} Verify exact model specifications, fitment, and compatibility for ${category}.`;
        const match = rawComponents.find(
          (c) =>
            c &&
            typeof c === 'object' &&
            (Number((c as Record<string, unknown>).index) === expectedIndex ||
              String((c as Record<string, unknown>).category || '')
                .toLowerCase()
                .startsWith(category.split(' ')[0].toLowerCase())),
        ) as Record<string, unknown> | undefined;

        if (!match) {
          seenDetails.add(categoryFallback.toLowerCase().trim());
          return {
            index: expectedIndex,
            category,
            status: 'UNKNOWN',
            specified: false,
            detail: categoryFallback,
          };
        }

        const specified = Boolean(match.specified);
        const rawStatus = String(match.status || 'UNKNOWN').toUpperCase();
        const status = specified
          ? validStatuses.has(rawStatus)
            ? rawStatus
            : 'UNKNOWN'
          : rawStatus === 'FAIL' || rawStatus === 'WARN'
            ? rawStatus
            : 'UNKNOWN';
        let detail = cleanInputText(match.detail, 450, categoryFallback);
        if (!specified && !/^not specified/i.test(detail)) {
          detail = `${unspecifiedPrefix} ${detail}`;
        }

        const normalizedDetail = detail.toLowerCase().replace(/\s+/g, ' ').trim();
        if (seenDetails.has(normalizedDetail)) {
          detail = specified
            ? `${categoryFallback.replace(unspecifiedPrefix, 'Verify this part closely:')} (Ensure no conflict with adjacent parts in this build.)`
            : categoryFallback;
        }
        seenDetails.add(detail.toLowerCase().replace(/\s+/g, ' ').trim());

        return {
          index: expectedIndex,
          category,
          status,
          specified,
          detail,
        };
      });

      const topRisks = Array.isArray(parsed.topRisks)
        ? parsed.topRisks
            .map((r) => cleanInputText(r, 280))
            .filter(Boolean)
            .slice(0, 3)
        : [];
      const companionUpgrades = Array.isArray(parsed.companionUpgrades)
        ? parsed.companionUpgrades
            .map((u) => cleanInputText(u, 280))
            .filter(Boolean)
            .slice(0, 6)
        : [];

      res.json({
        verdict,
        riskScore,
        components,
        topRisks,
        companionUpgrades,
      });
    } catch (err) {
      const {status, message} = getFriendlyApiError(err);
      res.status(status).json({error: message});
    }
  });

  interface CachedPriceItem {
    category: string;
    name: string;
    priceText: string;
    lowPrice: number | null;
    highPrice: number | null;
    retailer: string;
    note: string;
  }

  interface CachedPriceEntry {
    item: CachedPriceItem;
    sources: Array<{title: string; url: string}>;
    expiresAt: number;
  }

  const PRICE_CACHE = new Map<string, CachedPriceEntry>();
  const PRICE_CACHE_TTL_MS = 30 * 60 * 1000;
  const PRICE_CACHE_MAX_ENTRIES = 250;
  const PRICE_BATCH_SIZE = 3;
  const PRICE_BATCH_TIMEOUT_MS = 20_000;

  function setPriceCache(key: string, entry: CachedPriceEntry) {
    if (PRICE_CACHE.size >= PRICE_CACHE_MAX_ENTRIES) {
      const oldestKey = PRICE_CACHE.keys().next().value;
      if (oldestKey !== undefined) PRICE_CACHE.delete(oldestKey);
    }
    PRICE_CACHE.set(key, entry);
  }

  function isFreeLinuxOs(category: string, name: string): boolean {
    if (category !== 'OS License') return false;
    const lower = name.toLowerCase();
    if (/windows/.test(lower)) return false;
    return /(ubuntu|fedora|arch\b|debian|linux mint|pop!_os|popos|nixos|opensuse|cachyos|bazzite|manjaro|endeavouros|steamos|linux)/.test(
      lower,
    );
  }

  function extractGroundedSources(
    stepsRaw: unknown,
  ): Array<{title: string; url: string}> {
    const sourceMap = new Map<string, {title: string; url: string}>();
    const steps = Array.isArray(stepsRaw) ? stepsRaw : [];
    for (const step of steps) {
      if (step && step.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block && block.type === 'text' && Array.isArray(block.annotations)) {
            for (const ann of block.annotations) {
              if (ann && ann.type === 'url_citation' && typeof ann.url === 'string') {
                try {
                  const parsedUrl = new URL(ann.url);
                  if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
                    if (!sourceMap.has(parsedUrl.href)) {
                      sourceMap.set(parsedUrl.href, {
                        title: cleanInputText(ann.title, 80, parsedUrl.hostname),
                        url: parsedUrl.href,
                      });
                    }
                  }
                } catch {
                  // skip invalid URLs
                }
              }
            }
          }
        }
      }
    }
    return Array.from(sourceMap.values());
  }

  function extractJsonObject(text: string): Record<string, unknown> | null {
    let candidate = text;
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      candidate = fenced[1].trim();
    } else {
      const firstBrace = text.indexOf('{');
      const lastBrace = text.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        candidate = text.slice(firstBrace, lastBrace + 1);
      }
    }
    try {
      const parsed = JSON.parse(candidate);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  app.post('/api/hardware-prices', aiLimiter, async (req, res) => {
    try {
      const allowedCurrencies = new Set(['USD', 'EUR', 'GBP', 'INR', 'BDT', 'CAD', 'AUD']);
      const rawCurrency = cleanInputText(req.body?.currency, 8, 'USD').toUpperCase();
      const currency = allowedCurrencies.has(rawCurrency) ? rawCurrency : 'USD';
      const wantStream = req.body?.stream === true;
      const partsInput =
        req.body?.parts && typeof req.body.parts === 'object'
          ? (req.body.parts as Record<string, unknown>)
          : {};

      const partLabels: Array<[string, string]> = [
        ['cpu', 'CPU'],
        ['gpu', 'GPU'],
        ['motherboard', 'Motherboard'],
        ['ram', 'RAM'],
        ['psu', 'PSU'],
        ['storage', 'Storage'],
        ['cooler', 'CPU Cooler'],
        ['case', 'Case'],
        ['os', 'OS License'],
        ['monitor', 'Monitor'],
        ['networking', 'Networking / UPS'],
      ];

      const selectedParts: Array<{order: number; category: string; name: string; cacheKey: string}> = [];
      for (const [key, label] of partLabels) {
        const val = cleanInputText(partsInput[key], 250);
        if (val) {
          selectedParts.push({
            order: selectedParts.length,
            category: label,
            name: val,
            cacheKey: `${currency}|${label.toLowerCase()}|${val.toLowerCase()}`,
          });
        }
      }

      if (selectedParts.length === 0) {
        res.status(400).json({
          error: 'Enter or pick at least one PC component above to look up real prices.',
        });
        return;
      }

      const toNum = (v: unknown): number | null => {
        if (v === null || v === undefined || v === '') return null;
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
      };

      const now = Date.now();
      const resolvedByOrder = new Map<number, CachedPriceItem>();
      const sourceMap = new Map<string, {title: string; url: string}>();
      const uncachedParts: typeof selectedParts = [];
      let fromCacheCount = 0;

      for (const part of selectedParts) {
        if (isFreeLinuxOs(part.category, part.name)) {
          resolvedByOrder.set(part.order, {
            category: part.category,
            name: part.name,
            priceText: 'Free (Open Source)',
            lowPrice: 0,
            highPrice: 0,
            retailer: 'Official distro ISO',
            note: 'No license fee required',
          });
          fromCacheCount += 1;
          continue;
        }
        const cached = PRICE_CACHE.get(part.cacheKey);
        if (cached && cached.expiresAt > now) {
          resolvedByOrder.set(part.order, cached.item);
          for (const s of cached.sources) {
            if (!sourceMap.has(s.url)) sourceMap.set(s.url, s);
          }
          fromCacheCount += 1;
          continue;
        }
        uncachedParts.push(part);
      }

      const buildSnapshot = () => {
        const items = selectedParts
          .filter((p) => resolvedByOrder.has(p.order))
          .map((p) => resolvedByOrder.get(p.order)!);
        const estimatedTotalLow = items.reduce((sum, item) => sum + (item.lowPrice ?? 0), 0);
        const estimatedTotalHigh = items.reduce(
          (sum, item) => sum + (item.highPrice ?? item.lowPrice ?? 0),
          0,
        );
        return {
          currency,
          items,
          estimatedTotalLow,
          estimatedTotalHigh,
          sources: Array.from(sourceMap.values()).slice(0, 8),
          completedCount: items.length,
          totalParts: selectedParts.length,
          fromCacheCount,
        };
      };

      let clientClosed = false;
      if (wantStream) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        if (typeof res.flushHeaders === 'function') res.flushHeaders();
        req.on('close', () => {
          clientClosed = true;
        });
        // Emit cached & free OS items immediately
        if (resolvedByOrder.size > 0 && !clientClosed) {
          res.write(`${JSON.stringify({type: 'progress', ...buildSnapshot()})}\n`);
        } else if (!clientClosed) {
          res.write(`${JSON.stringify({type: 'progress', ...buildSnapshot()})}\n`);
        }
      }

      // Split only uncached parts into small parallel batches
      const batches: Array<typeof uncachedParts> = [];
      for (let i = 0; i < uncachedParts.length; i += PRICE_BATCH_SIZE) {
        batches.push(uncachedParts.slice(i, i + PRICE_BATCH_SIZE));
      }

      const ai = batches.length > 0 ? getGeminiClient() : null;

      const fetchBatch = async (batch: typeof uncachedParts) => {
        if (!ai) return;
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        try {
          const callPromise = ai.interactions.create({
            model: MODEL,
            tools: [{type: 'google_search'}],
            system_instruction: `You are DiffGuard Price Scout. Use fast Google Search to find current street/retail prices in ${currency}.
Rules:
- Keep output ultra-compact JSON ONLY (no prose outside JSON).
- For Windows 11/10, return realistic retail license price. For Linux distros, return 0.
- Use numeric lowPrice and highPrice in ${currency} (set equal if single price).
- Keep note to 3-6 words max. Never invent URLs.
Schema:
{"items":[{"i":1,"priceText":"$449-$479","lowPrice":449,"highPrice":479,"retailer":"Amazon/Newegg","note":"Current street range"}]}`,
            input: `Currency: ${currency}\n${batch
              .map((p, idx) => `${idx + 1}. ${p.category}: ${p.name}`)
              .join('\n')}`,
            generation_config: {thinking_level: 'minimal'},
            store: false,
          });

          const timeoutPromise = new Promise<never>((_, reject) => {
            timeoutId = setTimeout(
              () => reject(new Error('Batch price search timed out')),
              PRICE_BATCH_TIMEOUT_MS,
            );
          });

          const interaction = await Promise.race([callPromise, timeoutPromise]);
          const outputText = (interaction.output_text || '').trim();
          const batchSources = extractGroundedSources(interaction.steps);
          for (const s of batchSources) {
            if (!sourceMap.has(s.url)) sourceMap.set(s.url, s);
          }

          const parsed = outputText ? extractJsonObject(outputText) : null;
          const rawItems = Array.isArray(parsed?.items) ? parsed!.items : [];

          batch.forEach((part, idx) => {
            const match = rawItems.find(
              (item) =>
                item &&
                typeof item === 'object' &&
                (Number((item as Record<string, unknown>).i) === idx + 1 ||
                  String((item as Record<string, unknown>).category || '').toLowerCase() ===
                    part.category.toLowerCase()),
            ) as Record<string, unknown> | undefined;
            const fallbackPos = rawItems[idx] && typeof rawItems[idx] === 'object'
              ? (rawItems[idx] as Record<string, unknown>)
              : undefined;
            const chosen = match ?? fallbackPos;

            const lowPrice = chosen ? toNum(chosen.lowPrice) : null;
            const highPrice = chosen ? toNum(chosen.highPrice) ?? lowPrice : null;

            const resolvedItem: CachedPriceItem = {
              category: part.category,
              name: part.name,
              priceText: cleanInputText(chosen?.priceText, 60, 'Verify locally'),
              lowPrice,
              highPrice,
              retailer: cleanInputText(chosen?.retailer, 80, 'Check local retailers'),
              note: cleanInputText(chosen?.note, 90, 'Live retail range'),
            };

            resolvedByOrder.set(part.order, resolvedItem);
            if (lowPrice !== null) {
              setPriceCache(part.cacheKey, {
                item: resolvedItem,
                sources: batchSources.slice(0, 3),
                expiresAt: Date.now() + PRICE_CACHE_TTL_MS,
              });
            }
          });
        } catch {
          // Graceful per-batch fallback so other parallel batches still finish fast
          for (const part of batch) {
            resolvedByOrder.set(part.order, {
              category: part.category,
              name: part.name,
              priceText: 'Timed out — retry',
              lowPrice: null,
              highPrice: null,
              retailer: 'Check local retailers',
              note: 'Search took too long',
            });
          }
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
        }

        if (wantStream && !clientClosed) {
          res.write(`${JSON.stringify({type: 'progress', ...buildSnapshot()})}\n`);
        }
      };

      await Promise.all(batches.map((b) => fetchBatch(b)));

      const finalPayload = {
        ...buildSnapshot(),
        checkedAt: new Date().toISOString(),
      };

      if (wantStream) {
        if (!clientClosed) {
          res.write(`${JSON.stringify({type: 'done', ...finalPayload})}\n`);
          res.end();
        }
        return;
      }

      res.json(finalPayload);
    } catch (err) {
      if (!res.headersSent) {
        const {status, message} = getFriendlyApiError(err);
        res.status(status).json({error: message});
      } else {
        res.end();
      }
    }
  });



  // Global error handler — never expose stack traces or raw parser errors
  app.use(
    (err: Error & {status?: number; type?: string}, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      if (err?.type === 'entity.too.large') {
        res.status(413).json({error: 'Request payload is too large.'});
        return;
      }
      if (err instanceof SyntaxError && err.status === 400) {
        res.status(400).json({error: 'Invalid JSON request body.'});
        return;
      }
      res.status(500).json({error: 'Internal server error.'});
    },
  );

  // Unknown API route returns clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({error: 'Endpoint not found.'});
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, {dotfiles: 'deny', maxAge: '1h'}));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DiffGuard server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DiffGuard server:', err);
  process.exit(1);
});
