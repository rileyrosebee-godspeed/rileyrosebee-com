-- Commitments live in the Portrait as one more facet ("commitment"). Two small columns: the one follow-up, and the short question the 11:11 text may lead with.
-- Run once per database (the ALTERs are not repeatable). Owner database only.
ALTER TABLE line_portrait ADD COLUMN followed_up TEXT;   -- the day the Line followed up, once. Null until then.
ALTER TABLE line_portrait ADD COLUMN ask TEXT;           -- a follow-up question of eight words or fewer, or null
