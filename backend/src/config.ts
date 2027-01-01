import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

function loadDotEnvSync(): void {
  try {
    const envPath = path.join(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return;
    const text = fs.readFileSync(envPath, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  } catch {
    // Production relies on real environment variables from the host.
  }
}

loadDotEnvSync();

function applyDatabaseUrlAliases(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  if (env.DATABASE_URL?.trim()) return env;
  const alias =
    env.POSTGRES_URL?.trim() ||
    env.POSTGRES_PRISMA_URL?.trim() ||
    env.DATABASE_URL_UNPOOLED?.trim() ||
    env.POSTGRES_URL_NON_POOLING?.trim();
  if (!alias) return env;
  return { ...env, DATABASE_URL: alias };
}

function resolveAllowedOrigin(env: NodeJS.ProcessEnv): string | undefined {
  if (env.ALLOWED_ORIGIN?.trim()) return env.ALLOWED_ORIGIN.trim();
  const origins = [
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_URL,
  ]
    .filter((value): value is string => Boolean(value?.trim()))
    .map((value) => (value.startsWith('http') ? value : `https://${value}`));
  return origins.length ? [...new Set(origins)].join(',') : undefined;
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(3100),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET must be at least 16 characters'),
  ALLOWED_ORIGIN: z.string().default('http://localhost:5173'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      return v === '1' || v.toLowerCase() === 'true';
    }),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(14),
  PPQ_API_KEY: z.string().optional().default(''),
  PPQ_BASE_URL: z.string().url().default('https://api.ppq.ai/v1'),
  PPQ_RESEARCH_MODEL: z.string().default('openai/gpt-6.2-sol'),
  PPQ_ECONOMICAL_MODEL: z.string().default('openai/gpt-6-luna'),
  COPILOT_ADMIN_EMAILS: z.string().optional().default(''),
  COPILOT_ALLOWED_EMAILS: z.string().optional().default(''),
  COPILOT_DAILY_LIMIT_USD: z.coerce.number().positive().default(1),
  COPILOT_MONTHLY_LIMIT_USD: z.coerce.number().positive().default(10),
});

export type AppConfig = {
  nodeEnv: 'development' | 'test' | 'production';
  host: string;
  port: number;
  databaseUrl: string;
  sessionSecret: string;
  allowedOrigin: string;
  cookieSecure: boolean;
  sessionTtlDays: number;
  sessionCookieName: string;
  ppqApiKey: string;
  ppqBaseUrl: string;
  ppqResearchModel: string;
  ppqEconomicalModel: string;
  copilotAdminEmails: string[];
  copilotAllowedEmails: string[];
  copilotDailyLimitUsd: number;
  copilotMonthlyLimitUsd: number;
};

function parseEmailList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

let cached: AppConfig | null = null;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cached && env === process.env) return cached;

  const withAliases = applyDatabaseUrlAliases(env);
  const allowedOrigin = resolveAllowedOrigin(withAliases);
  const parsed = envSchema.safeParse({
    ...withAliases,
    ...(allowedOrigin ? { ALLOWED_ORIGIN: allowedOrigin } : {}),
    ...(withAliases.VERCEL === '1' && !withAliases.NODE_ENV ? { NODE_ENV: 'production' } : {}),
  });
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid backend configuration: ${details}`);
  }

  const data = parsed.data;
  const cookieSecure = data.COOKIE_SECURE ?? data.NODE_ENV === 'production';

  const config: AppConfig = {
    nodeEnv: data.NODE_ENV,
    host: data.HOST,
    port: data.PORT,
    databaseUrl: data.DATABASE_URL,
    sessionSecret: data.SESSION_SECRET,
    allowedOrigin: data.ALLOWED_ORIGIN,
    cookieSecure,
    sessionTtlDays: data.SESSION_TTL_DAYS,
    sessionCookieName: 'genesis_session',
    ppqApiKey: data.PPQ_API_KEY.trim(),
    ppqBaseUrl: data.PPQ_BASE_URL.replace(/\/$/, ''),
    ppqResearchModel: data.PPQ_RESEARCH_MODEL,
    ppqEconomicalModel: data.PPQ_ECONOMICAL_MODEL,
    copilotAdminEmails: parseEmailList(data.COPILOT_ADMIN_EMAILS),
    copilotAllowedEmails: parseEmailList(data.COPILOT_ALLOWED_EMAILS),
    copilotDailyLimitUsd: data.COPILOT_DAILY_LIMIT_USD,
    copilotMonthlyLimitUsd: data.COPILOT_MONTHLY_LIMIT_USD,
  };

  if (env === process.env) cached = config;
  return config;
}

/** Test helper: reset memoized config. */
export function resetConfigCache(): void {
  cached = null;
}
