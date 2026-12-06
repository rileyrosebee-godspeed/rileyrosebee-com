CREATE TABLE coach_knowledge (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  authority INTEGER NOT NULL,
  text TEXT NOT NULL
);
CREATE TABLE coach_threads (
  id TEXT PRIMARY KEY, mode TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE coach_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, thread_id TEXT NOT NULL REFERENCES coach_threads(id) ON DELETE CASCADE,
  role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX idx_coach_messages_thread ON coach_messages (thread_id, id);
CREATE TABLE coach_usage (day TEXT NOT NULL, tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0, messages INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day));
-- Editable without a deploy: keys persona, profile, core, cap_messages, cap_tokens.
CREATE TABLE coach_config (key TEXT PRIMARY KEY, value TEXT NOT NULL);
