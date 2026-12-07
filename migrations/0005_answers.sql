-- One short answer per check-in question. The principle number is stored so the principle ring can count use.
CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  goal_id TEXT,
  principle INTEGER NOT NULL,
  answer TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS answers_day ON answers(day);
