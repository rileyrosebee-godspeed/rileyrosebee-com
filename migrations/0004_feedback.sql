-- Founder feedback on guide replies. Used in the demo database. Schema only.
CREATE TABLE coach_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id TEXT NOT NULL,
  rating TEXT NOT NULL,            -- 'right' or 'not_quite'
  note TEXT NOT NULL DEFAULT '',
  user_message TEXT NOT NULL DEFAULT '',
  reply TEXT NOT NULL,
  sources TEXT NOT NULL DEFAULT '[]',   -- source ids only
  promoted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_coach_feedback_created ON coach_feedback (created_at);
-- Source ids used by each assistant reply, shown by the Sources toggle (titles only).
ALTER TABLE coach_messages ADD COLUMN sources TEXT NOT NULL DEFAULT '[]';
