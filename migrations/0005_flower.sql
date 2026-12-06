-- The Flower of Life has six slots. Domains now carry their own color and pattern, and a sixth domain, Contribution, is added.
-- Contribution starts with no goals and no practices for the owner. Nothing is invented.
ALTER TABLE domains ADD COLUMN color TEXT NOT NULL DEFAULT '';
ALTER TABLE domains ADD COLUMN pattern TEXT NOT NULL DEFAULT '';
UPDATE domains SET color = '#F5C518', pattern = 'diag' WHERE id = 'wealth' AND color = '';
UPDATE domains SET color = '#30A46C', pattern = 'dots' WHERE id = 'craft' AND color = '';
UPDATE domains SET color = '#3E63DD', pattern = 'dash' WHERE id = 'connection' AND color = '';
UPDATE domains SET color = '#E5484D', pattern = 'cross' WHERE id = 'home' AND color = '';
UPDATE domains SET color = '#F76B15', pattern = 'vert' WHERE id = 'body' AND color = '';
INSERT OR IGNORE INTO domains (id, label, declaration, sort, color, pattern)
  VALUES ('contribution', 'Contribution', 'I give to my community, and what I make helps other people.', 5, '#8E4EC6', 'ring');
