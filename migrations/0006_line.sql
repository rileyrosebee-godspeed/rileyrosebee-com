-- The Line: one daily text, an open text channel, all in the owner database. Idempotent.
CREATE TABLE IF NOT EXISTS line_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  direction TEXT NOT NULL,            -- in | out
  kind TEXT NOT NULL,                 -- daily | intro | digit | keyword | guide | reply | crisis | foreign | proposal
  body TEXT NOT NULL DEFAULT '',
  twilio_sid TEXT UNIQUE,
  day TEXT,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ok'   -- ok | sending | sent | dryrun | error | flag
);
-- At most one scheduled text a day, enforced by the database as well as by the code.
CREATE UNIQUE INDEX IF NOT EXISTS line_one_scheduled_a_day ON line_messages(day) WHERE kind IN ('daily', 'intro');
CREATE INDEX IF NOT EXISTS line_messages_recent ON line_messages(id DESC);
CREATE TABLE IF NOT EXISTS line_checkins (
  date TEXT PRIMARY KEY, aligned INTEGER NOT NULL CHECK (aligned BETWEEN 1 AND 3), note TEXT NOT NULL DEFAULT '', answered_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS line_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, message_id INTEGER, intent TEXT NOT NULL, goal_id TEXT,
  action TEXT NOT NULL,               -- proposed_add | proposed_done | add_goal | complete_goal | win | none
  payload TEXT NOT NULL DEFAULT '{}', confirmed INTEGER NOT NULL DEFAULT 0, reversed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS line_config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS line_consent (number_hash TEXT PRIMARY KEY, opted_in_at TEXT NOT NULL, consent_text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS line_usage (day TEXT PRIMARY KEY, answered INTEGER NOT NULL DEFAULT 0, tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0);
INSERT OR IGNORE INTO line_config (key, value) VALUES ('send_time', '19:30'), ('daily_cap', '20'), ('monthly_tokens', '400000'), ('paused', '0'), ('stopped', '0');
