-- The Portrait: what the Line has been told, in the person's own words. Owner database only. Idempotent.
CREATE TABLE IF NOT EXISTS line_portrait (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  facet TEXT NOT NULL,                          -- one of the eleven facets in functions/lib/line-portrait.js
  text TEXT NOT NULL,                           -- a plain sentence, in the person's own words where possible
  source TEXT NOT NULL DEFAULT 'stated',        -- stated only
  confidence TEXT NOT NULL DEFAULT 'said',      -- said only, never inferred
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS line_portrait_facet ON line_portrait(facet);
-- Onboarding questions: at most one a day in the first week; an ignored question rests for a week.
CREATE TABLE IF NOT EXISTS line_asked (facet TEXT PRIMARY KEY, asked_day TEXT NOT NULL, answered INTEGER NOT NULL DEFAULT 0);
-- The daily answer is the person's own words. The tag only picks a tone and is never shown, summed or charted.
CREATE TABLE IF NOT EXISTS line_answers (
  date TEXT PRIMARY KEY, words TEXT NOT NULL DEFAULT '', tag TEXT NOT NULL CHECK (tag IN ('aligned', 'drifting', 'unsure')), answered_at TEXT NOT NULL
);
