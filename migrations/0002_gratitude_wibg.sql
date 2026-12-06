CREATE TABLE gratitudes (
  day TEXT NOT NULL,
  slot TEXT NOT NULL,
  pos INTEGER NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY (day, slot, pos)
);
CREATE TABLE wibg (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  text TEXT NOT NULL,
  goal_id TEXT,
  created_at TEXT NOT NULL
);
-- Two practices that complete themselves when five gratitude lines exist. Generic app config, not personal data.
INSERT OR IGNORE INTO practices (id, domain, text, active, sort) SELECT 'p-grat-am', 'home', 'Morning gratitudes', 1, 10 WHERE EXISTS (SELECT 1 FROM domains WHERE id = 'home');
INSERT OR IGNORE INTO practices (id, domain, text, active, sort) SELECT 'p-grat-pm', 'home', 'Evening gratitudes', 1, 11 WHERE EXISTS (SELECT 1 FROM domains WHERE id = 'home');
