-- Genesis Research Copilot: spending ledger and administrator limits.
-- Application limits are local protections, not a guarantee against spend
-- by other applications sharing the same PPQ account.

CREATE TABLE IF NOT EXISTS copilot_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  daily_limit_usd NUMERIC(12, 6) NOT NULL DEFAULT 1,
  monthly_limit_usd NUMERIC(12, 6) NOT NULL DEFAULT 10,
  max_output_tokens_research INTEGER NOT NULL DEFAULT 3500,
  max_output_tokens_economical INTEGER NOT NULL DEFAULT 800,
  expensive_request_usd NUMERIC(12, 6) NOT NULL DEFAULT 0.20,
  rate_limit_max INTEGER NOT NULL DEFAULT 8,
  rate_limit_window_ms INTEGER NOT NULL DEFAULT 600000,
  allowed_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES users (id) ON DELETE SET NULL
);

INSERT INTO copilot_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS copilot_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL
    CHECK (status IN ('reserved', 'completed', 'failed', 'cancelled', 'rejected')),
  estimated_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
  reserved_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
  actual_usd NUMERIC(12, 6) NOT NULL DEFAULT 0,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  request_hash TEXT,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS copilot_usage_request_id_uidx ON copilot_usage (request_id);
CREATE INDEX IF NOT EXISTS copilot_usage_created_idx ON copilot_usage (created_at DESC);
CREATE INDEX IF NOT EXISTS copilot_usage_user_created_idx ON copilot_usage (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS copilot_usage_status_idx ON copilot_usage (status);
CREATE INDEX IF NOT EXISTS copilot_usage_hash_idx ON copilot_usage (request_hash, created_at DESC);
