-- "I am" statements: every save is kept, so the earlier version can always be brought back. Scope is 'master' or a domain id. Idempotent.
CREATE TABLE IF NOT EXISTS iam_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS iam_scope ON iam_history(scope, id DESC);
