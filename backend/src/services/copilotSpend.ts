import { createHash, randomUUID } from 'node:crypto';
import type { AppConfig } from '../config.js';
import type { DbPool } from '../db/pool.js';
import { conflict, paymentRequired, tooManyRequests } from '../errors.js';

export type CopilotSettings = {
  dailyLimitUsd: number;
  monthlyLimitUsd: number;
  maxOutputTokensResearch: number;
  maxOutputTokensEconomical: number;
  expensiveRequestUsd: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  allowedEmails: string[];
  updatedAt: string | null;
};

export type SpendSnapshot = {
  dailySpentUsd: number;
  monthlySpentUsd: number;
  reservedUsd: number;
  dailyLimitUsd: number;
  monthlyLimitUsd: number;
};

type SettingsRow = {
  daily_limit_usd: string | number;
  monthly_limit_usd: string | number;
  max_output_tokens_research: number;
  max_output_tokens_economical: number;
  expensive_request_usd: string | number;
  rate_limit_max: number;
  rate_limit_window_ms: number;
  allowed_emails: unknown;
  updated_at: Date | string | null;
};

let reservationChain: Promise<void> = Promise.resolve();

function withReservationLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = reservationChain.then(fn, fn);
  reservationChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function asNumber(value: string | number): number {
  return typeof value === 'number' ? value : Number(value);
}

function asEmails(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string').map((item) => item.toLowerCase());
}

export function hashCopilotRequest(parts: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

export async function loadCopilotSettings(pool: DbPool, config: AppConfig): Promise<CopilotSettings> {
  const result = await pool.query<SettingsRow>('SELECT * FROM copilot_settings WHERE id = $1', ['default']);
  const row = result.rows[0];
  if (!row) {
    return {
      dailyLimitUsd: config.copilotDailyLimitUsd,
      monthlyLimitUsd: config.copilotMonthlyLimitUsd,
      maxOutputTokensResearch: 3500,
      maxOutputTokensEconomical: 800,
      expensiveRequestUsd: 0.2,
      rateLimitMax: 8,
      rateLimitWindowMs: 600_000,
      allowedEmails: [],
      updatedAt: null,
    };
  }
  return {
    dailyLimitUsd: asNumber(row.daily_limit_usd),
    monthlyLimitUsd: asNumber(row.monthly_limit_usd),
    maxOutputTokensResearch: row.max_output_tokens_research,
    maxOutputTokensEconomical: row.max_output_tokens_economical,
    expensiveRequestUsd: asNumber(row.expensive_request_usd),
    rateLimitMax: row.rate_limit_max,
    rateLimitWindowMs: row.rate_limit_window_ms,
    allowedEmails: asEmails(row.allowed_emails),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

export async function saveCopilotSettings(
  pool: DbPool,
  config: AppConfig,
  userId: string,
  patch: Partial<CopilotSettings>,
  current: CopilotSettings,
): Promise<CopilotSettings> {
  const next: CopilotSettings = {
    ...current,
    ...patch,
    allowedEmails: (patch.allowedEmails ?? current.allowedEmails).map((email) => email.toLowerCase()),
  };
  await pool.query(
    `UPDATE copilot_settings SET
      daily_limit_usd = $1,
      monthly_limit_usd = $2,
      max_output_tokens_research = $3,
      max_output_tokens_economical = $4,
      expensive_request_usd = $5,
      rate_limit_max = $6,
      rate_limit_window_ms = $7,
      allowed_emails = $8::jsonb,
      updated_at = now(),
      updated_by = $9
     WHERE id = 'default'`,
    [
      next.dailyLimitUsd,
      next.monthlyLimitUsd,
      next.maxOutputTokensResearch,
      next.maxOutputTokensEconomical,
      next.expensiveRequestUsd,
      next.rateLimitMax,
      next.rateLimitWindowMs,
      JSON.stringify(next.allowedEmails),
      userId,
    ],
  );
  return loadCopilotSettings(pool, config);
}

async function sumSpend(pool: DbPool, sinceIso: string): Promise<{ spent: number; reserved: number }> {
  const result = await pool.query<{ spent: string | number; reserved: string | number }>(
    `SELECT
        COALESCE(SUM(CASE WHEN status IN ('completed', 'failed') THEN actual_usd ELSE 0 END), 0) AS spent,
        COALESCE(SUM(CASE WHEN status = 'reserved' THEN reserved_usd ELSE 0 END), 0) AS reserved
     FROM copilot_usage
     WHERE created_at >= $1`,
    [sinceIso],
  );
  return {
    spent: asNumber(result.rows[0]?.spent ?? 0),
    reserved: asNumber(result.rows[0]?.reserved ?? 0),
  };
}

export async function getSpendSnapshot(pool: DbPool, settings: CopilotSettings): Promise<SpendSnapshot> {
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const daily = await sumSpend(pool, dayStart);
  const monthly = await sumSpend(pool, monthStart);
  return {
    dailySpentUsd: daily.spent,
    monthlySpentUsd: monthly.spent,
    reservedUsd: daily.reserved,
    dailyLimitUsd: settings.dailyLimitUsd,
    monthlyLimitUsd: settings.monthlyLimitUsd,
  };
}

export async function assertRateLimit(
  pool: DbPool,
  userId: string,
  settings: CopilotSettings,
): Promise<void> {
  const since = new Date(Date.now() - settings.rateLimitWindowMs).toISOString();
  const result = await pool.query<{ count: string | number }>(
    `SELECT COUNT(*) AS count FROM copilot_usage
     WHERE user_id = $1 AND created_at >= $2 AND status IN ('reserved', 'completed', 'failed')`,
    [userId, since],
  );
  if (asNumber(result.rows[0]?.count ?? 0) >= settings.rateLimitMax) {
    throw tooManyRequests('Copilot request rate limit reached. Please wait before sending another request.');
  }
}

export async function assertNoDuplicate(
  pool: DbPool,
  requestHash: string,
  windowMs = 45_000,
): Promise<void> {
  const since = new Date(Date.now() - windowMs).toISOString();
  const result = await pool.query(
    `SELECT 1 FROM copilot_usage
     WHERE request_hash = $1 AND created_at >= $2 AND status IN ('reserved', 'completed')
     LIMIT 1`,
    [requestHash, since],
  );
  if (result.rowCount && result.rowCount > 0) {
    throw conflict('DUPLICATE_REQUEST', 'An identical Copilot request was submitted recently.');
  }
}

export type Reservation = {
  requestId: string;
  estimatedUsd: number;
};

export async function reserveSpend(options: {
  pool: DbPool;
  userId: string;
  purpose: string;
  model: string;
  estimatedUsd: number;
  requestHash: string;
  settings: CopilotSettings;
  approveExpensive: boolean;
}): Promise<Reservation> {
  return withReservationLock(async () => {
    const snapshot = await getSpendSnapshot(options.pool, options.settings);
    const projectedDaily = snapshot.dailySpentUsd + snapshot.reservedUsd + options.estimatedUsd;
    const projectedMonthly = snapshot.monthlySpentUsd + snapshot.reservedUsd + options.estimatedUsd;

    if (options.estimatedUsd > options.settings.expensiveRequestUsd && !options.approveExpensive) {
      throw paymentRequired(
        'EXPENSIVE_REQUEST',
        `This request is estimated at $${options.estimatedUsd.toFixed(4)}, which exceeds the expensive-request threshold of $${options.settings.expensiveRequestUsd.toFixed(2)}. Explicit approval is required.`,
      );
    }
    if (projectedDaily > options.settings.dailyLimitUsd) {
      throw paymentRequired(
        'DAILY_LIMIT',
        `This request would exceed the local daily Copilot spending limit of $${options.settings.dailyLimitUsd.toFixed(2)}.`,
      );
    }
    if (projectedMonthly > options.settings.monthlyLimitUsd) {
      throw paymentRequired(
        'MONTHLY_LIMIT',
        `This request would exceed the local monthly Copilot spending limit of $${options.settings.monthlyLimitUsd.toFixed(2)}.`,
      );
    }

    const requestId = randomUUID();
    await options.pool.query(
      `INSERT INTO copilot_usage (
        user_id, request_id, purpose, model, status, estimated_usd, reserved_usd, request_hash
      ) VALUES ($1, $2, $3, $4, 'reserved', $5, $5, $6)`,
      [
        options.userId,
        requestId,
        options.purpose,
        options.model,
        options.estimatedUsd,
        options.requestHash,
      ],
    );
    return { requestId, estimatedUsd: options.estimatedUsd };
  });
}

export async function reconcileSpend(
  pool: DbPool,
  requestId: string,
  result: {
    status: 'completed' | 'failed' | 'cancelled';
    actualUsd: number;
    promptTokens: number;
    completionTokens: number;
    errorCode?: string;
  },
): Promise<void> {
  const existing = await pool.query<{
    actual_usd: string | number;
    prompt_tokens: number;
    completion_tokens: number;
    error_code: string | null;
  }>(
    `SELECT actual_usd, prompt_tokens, completion_tokens, error_code
     FROM copilot_usage WHERE request_id = $1`,
    [requestId],
  );
  const row = existing.rows[0];
  const actualUsd = result.actualUsd === 0 && row && Number(row.actual_usd) > 0 ? Number(row.actual_usd) : result.actualUsd;
  const promptTokens = result.promptTokens === 0 && row && row.prompt_tokens > 0 ? row.prompt_tokens : result.promptTokens;
  const completionTokens =
    result.completionTokens === 0 && row && row.completion_tokens > 0 ? row.completion_tokens : result.completionTokens;

  await pool.query(
    `UPDATE copilot_usage SET
      status = $2,
      reserved_usd = 0,
      actual_usd = $3,
      prompt_tokens = $4,
      completion_tokens = $5,
      error_code = $6,
      completed_at = now()
     WHERE request_id = $1`,
    [
      requestId,
      result.status,
      actualUsd,
      promptTokens,
      completionTokens,
      result.errorCode ?? row?.error_code ?? null,
    ],
  );
}

export async function listUsage(pool: DbPool, limit = 50) {
  const result = await pool.query(
    `SELECT request_id, purpose, model, status, estimated_usd, actual_usd,
            prompt_tokens, completion_tokens, created_at, completed_at, error_code
     FROM copilot_usage
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit],
  );
  return result.rows;
}
