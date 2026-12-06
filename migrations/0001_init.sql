CREATE TABLE domains (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  declaration TEXT NOT NULL,
  sort INTEGER NOT NULL
);
CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL REFERENCES domains(id),
  bridge TEXT REFERENCES domains(id),
  due TEXT NOT NULL,
  tier INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'live',
  flag INTEGER NOT NULL DEFAULT 0,
  progress INTEGER NOT NULL DEFAULT 0,
  focus INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE practices (
  id TEXT PRIMARY KEY, domain TEXT NOT NULL REFERENCES domains(id),
  text TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL
);
CREATE TABLE checkins (
  practice_id TEXT NOT NULL REFERENCES practices(id),
  day TEXT NOT NULL,
  done INTEGER NOT NULL,
  PRIMARY KEY (practice_id, day)
);
CREATE TABLE daily (
  day TEXT PRIMARY KEY, money_move TEXT NOT NULL DEFAULT '', craft_move TEXT NOT NULL DEFAULT ''
);
CREATE TABLE wins (
  id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, text TEXT NOT NULL, goal_id TEXT
);
CREATE TABLE weekly_focus (
  week_start TEXT NOT NULL, goal_id TEXT NOT NULL, outcome TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (week_start, goal_id)
);
CREATE TABLE reviews (
  week_start TEXT PRIMARY KEY, moved TEXT NOT NULL DEFAULT '', drifted TEXT NOT NULL DEFAULT '',
  parking TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE snapshots (
  day TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
CREATE TABLE login_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX idx_login_attempts ON login_attempts (ip, at);
