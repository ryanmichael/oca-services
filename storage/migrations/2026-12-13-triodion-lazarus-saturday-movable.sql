-- Lazarus Saturday (Pascha - 8) back in `commemorations`, keyed movably.
--
-- 2026-12-03 deleted comm 668 "The Raising of Lazarus (Lazarus Saturday)" from
-- fixed 4-4, because on 4-4 it sang Lazarus over the Sunday of the Cross
-- 2027-04-04. The delete was right for 2027-04-04 but took the day itself with
-- it: nothing else gives the Liturgy a Lazarus troparion, so 2027-04-24
-- (Lazarus Saturday) prints Martyr Savva Stratelates' troparion and kontakion,
-- and a re-render of 2026-04-04 prints Ven. Joseph the Hymnographer's.
--
-- The texts are the deleted row's own, verbatim from the ledger 12-03 wrote to
-- restore it: audit/lazarus-0404-projection-removed.json (`troparia`: OCA
-- Menaion yy rows 1084/1085 and their tt rows 37873/37874). Its stichera are
-- NOT restored: the ledger records them as a Lenten Thursday projection (1-5)
-- and Ven. Joseph's own (6-8, now on comm 669).
--
-- The row keeps its 2026 month-day (4-4) for month-day readers and takes
-- pascha_offset = -8 (2026-04-04 minus Pascha 2026-04-12). New ids are
-- assigned, not 668 (migrations README rule 5); the troparia find the row by
-- title + offset.
--
-- Guard: each statement must change exactly one row. A second application
-- finds the row already present (INSERT ... WHERE NOT EXISTS inserts 0) and
-- aborts the file.
BEGIN;
CREATE TEMP TABLE _guard_lazarus (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

INSERT INTO commemorations (month, day, rank, title, oca_slug, tone, saint_type, pascha_offset)
SELECT 4, 4, NULL, 'The Raising of Lazarus (Lazarus Saturday)', NULL, NULL, NULL, -8
 WHERE NOT EXISTS (SELECT 1 FROM commemorations WHERE title = 'The Raising of Lazarus (Lazarus Saturday)');
INSERT INTO _guard_lazarus VALUES ('commemoration', 1, changes());

INSERT INTO troparia (commemoration_id, type, tone, text, pronoun, source)
SELECT id, 'kontakion', 2, 'Christ the Joy, the Truth and the Light of all,
the Life of the World and the Resurrection
has appeared in His goodness, to those on earth.
He has become the Image of our Resurrection,
granting divine forgiveness to all!', 'tt', 'algorithmic-yy2tt'
  FROM commemorations WHERE title = 'The Raising of Lazarus (Lazarus Saturday)' AND pascha_offset = -8;
INSERT INTO _guard_lazarus VALUES ('kontakion tt (ledger 37873)', 1, changes());

INSERT INTO troparia (commemoration_id, type, tone, text, pronoun, source)
SELECT id, 'kontakion', 2, 'Christ the Joy, the Truth and the Light of all,
the Life of the World and the Resurrection
has appeared in His goodness, to those on earth.
He has become the Image of our Resurrection,
granting divine forgiveness to all!', 'yy', 'oca-menaion'
  FROM commemorations WHERE title = 'The Raising of Lazarus (Lazarus Saturday)' AND pascha_offset = -8;
INSERT INTO _guard_lazarus VALUES ('kontakion yy (ledger 1085)', 1, changes());

INSERT INTO troparia (commemoration_id, type, tone, text, pronoun, source)
SELECT id, 'troparion', 1, 'By raising Lazarus from the dead before Thy passion,
Thou didst confirm the universal Resurrection, O Christ God!
Like the children with the palms of victory,
we cry out to Thee, O Vanquisher of death:
Hosanna in the Highest!
Blessed is He that comes in the Name of the Lord!', 'tt', 'algorithmic-yy2tt'
  FROM commemorations WHERE title = 'The Raising of Lazarus (Lazarus Saturday)' AND pascha_offset = -8;
INSERT INTO _guard_lazarus VALUES ('troparion tt (ledger 37874)', 1, changes());

INSERT INTO troparia (commemoration_id, type, tone, text, pronoun, source)
SELECT id, 'troparion', 1, 'By raising Lazarus from the dead before Your passion,
You did confirm the universal Resurrection, O Christ God!
Like the children with the palms of victory,
we cry out to You, O Vanquisher of death:
Hosanna in the Highest!
Blessed is He that comes in the Name of the Lord!', 'yy', 'oca-menaion'
  FROM commemorations WHERE title = 'The Raising of Lazarus (Lazarus Saturday)' AND pascha_offset = -8;
INSERT INTO _guard_lazarus VALUES ('troparion yy (ledger 1084)', 1, changes());

DROP TABLE _guard_lazarus;
COMMIT;
