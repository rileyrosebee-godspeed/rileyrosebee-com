-- The web thread. Run once per database (the ALTERs are not repeatable). Owner database only.
-- Every message carries the channel it came in on, so the thread and the texts are one conversation.
ALTER TABLE line_messages ADD COLUMN channel TEXT NOT NULL DEFAULT 'sms';
-- Reply rule violations, kept server side only and never shown in the thread.
CREATE TABLE IF NOT EXISTS line_violations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  channel TEXT NOT NULL,
  rule TEXT NOT NULL,
  attempt INTEGER NOT NULL DEFAULT 1,           -- 1 first reply, 2 the one regeneration
  action TEXT NOT NULL DEFAULT 'regenerated',   -- regenerated, fallback
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS line_violations_recent ON line_violations(id DESC);
