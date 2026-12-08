-- Every model call, one row, written by the one wrapper (functions/lib/model.js). Owner database only. Idempotent.
-- (line_usage already exists for the daily answer caps, so this table is model_usage.)
CREATE TABLE IF NOT EXISTS model_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  channel TEXT NOT NULL,                    -- web, sms, guide, eval
  purpose TEXT NOT NULL,                    -- reply, escalate, regen, portrait, daily, guide, eval, budget_warning
  model TEXT NOT NULL DEFAULT '',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  cache_write_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS model_usage_ts ON model_usage(ts);
