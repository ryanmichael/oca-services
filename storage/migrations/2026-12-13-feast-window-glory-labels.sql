-- Feast-window Glories: the stored label names whose hymn it is.
--
-- On an Afterfeast / Forefeast / Leavetaking day the Menaion row is the feast's
-- commemoration and also hosts the day's saint's hymns. The St Sergius scrape
-- stamped the saint's bare descriptor ("the holy martyr", "the venerable
-- George") onto the whole day, the feast's own Glory (doxastikon) included.
--
-- Lord I Call has ignored a bare descriptor at a feast-window Glory since
-- fcc0729 (hymn-label.js preferRowLabelInFeastWindow, explicitOnly), so those
-- rows print the feast's title either way. The Aposticha Glory does NOT: it
-- takes the row's descriptor (aposticha.js preferOwn), so four of these rows
-- print a saint's name over the feast's hymn today, e.g. 2026-01-08 eve:
-- "the holy martyr" over the Theophany troparion "When Thou wast baptized".
--
-- Each row below was decided by its TEXT, not its label.
--
-- The feast's hymn -> "the feast", matching its sibling feast stichera:
--   LIC   1-8  8245 "He who covers the heaven with clouds"      the venerable George
--   LIC   8-5  8910 "Come, let us ascend the mountain"          the holy martyr
--   LIC   8-7  8920 "Prefiguring Thy Resurrection"              the venerable martyr
--   LIC   8-14 8958 "Pure and most holy Virgin"                 the holy prophet
--   LIC   8-19 8970 "At thy departing, Virgin Theotokos"        the holy martyr
--   LIC   8-20 8982 "O Theotokos, Mother of Life"               the holy prophet
--   LIC   9-10 9097 "What is this noise of revelers?"           the holy martyrs
--   LIC   9-11 9109 "In accordance with the angel's prophecy"   the venerable one
--   LIC   9-17 9134 "Exalted today, the Tree of life"           the holy martyrs
--   LIC   12-30 9566 "Glory to God in the highest!"             the venerable Melania
--   Apos  1-8  8250 "Seeing Thou, Christ our God, draw near"    the venerable George
--   Apos  1-9  8263 "When Thou wast baptized in the Jordan"     the holy martyr
--   Apos  2-5  8380 "Rejoice, O Virgin Theotokos, full of grace" the martyr
--   Apos  2-7  8408 "Rejoice, O Virgin Theotokos, full of grace" the venerable one
--   Apos  8-7  8925 "Thou wast transfigured on the mountain"    the venerable martyr
--
-- The SAINT's hymn -> the explicit "(for X)" form, the only form a feast-window
-- Lord I Call Glory honours, so his Glory stops printing the feast's title:
--   LIC   1-9  8257 "The hosts of the angels today join chorus to commemorate
--                    the martyr Polyeuctus"                    -> (for St. Polyeuctus)
--   LIC   8-12 8944 "We honor thee, Maximus, our father"        -> (for Ven. Maximus the Confessor)
--   Apos  8-12 10799 "The sound of thy teachings … venerable
--                    Father Maximus"                           -> (for Ven. Maximus the Confessor)
--
-- 8257 was believed to be the feast's doxastikon (features/hymn-label-choice.md
-- INV-13); its text names Polyeuctus, the day's martyr.
--
-- Left alone: 1-13 aposticha 10801 "the venerable fathers" ("Thou didst reach
-- the life of the angels…") IS the Sinai/Raithu fathers' hymn, and the
-- Aposticha Glory prints a bare descriptor, so it is right as it stands.
BEGIN;

-- Each UPDATE must hit exactly one row, or the whole file aborts. Text guards
-- are SHORT prefixes: Raphaela-source texts contain line breaks.
CREATE TEMP TABLE _one_row (n INTEGER CHECK (n = 1));

-- ── Lord I Call Glory: the feast's hymn ─────────────────────────────────────
UPDATE stichera SET label = 'the feast'
 WHERE id = 8245 AND commemoration_id = 43 AND section = 'lordICall' AND "order" = 0
   AND label = 'the venerable George' AND text LIKE 'He who covers the heaven with clouds%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8910 AND commemoration_id = 1561 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy martyr' AND text LIKE 'Come, let us ascend the mountain%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8920 AND commemoration_id = 1573 AND section = 'lordICall' AND "order" = 0
   AND label = 'the venerable martyr' AND text LIKE 'Prefiguring Thy Resurrection%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8958 AND commemoration_id = 1636 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy prophet' AND text LIKE 'Pure and most holy Virgin%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8970 AND commemoration_id = 1683 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy martyr' AND text LIKE 'At thy departing, Virgin Theotokos%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8982 AND commemoration_id = 1689 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy prophet' AND text LIKE 'O Theotokos, Mother of Life%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 9097 AND commemoration_id = 1856 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy martyrs' AND text LIKE 'What is this noise of revelers%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 9109 AND commemoration_id = 1863 AND section = 'lordICall' AND "order" = 0
   AND label = 'the venerable one' AND text LIKE 'In accordance with the angel%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 9134 AND commemoration_id = 1920 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy martyrs' AND text LIKE 'Exalted today, the Tree of life%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 9566 AND commemoration_id = 2623 AND section = 'lordICall' AND "order" = 0
   AND label = 'the venerable Melania' AND text LIKE '%Glory to God in the highest!%is heard from%';
INSERT INTO _one_row VALUES (changes());

-- ── Lord I Call Glory: the saint's hymn ─────────────────────────────────────
UPDATE stichera SET label = '(for St. Polyeuctus)'
 WHERE id = 8257 AND commemoration_id = 57 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy martyr' AND text LIKE 'The hosts of the angels today join chorus%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = '(for Ven. Maximus the Confessor)'
 WHERE id = 8944 AND commemoration_id = 1621 AND section = 'lordICall' AND "order" = 0
   AND label = 'the venerable one' AND text LIKE 'We honor thee, Maximus%';
INSERT INTO _one_row VALUES (changes());

-- ── Aposticha Glory: the feast's hymn ───────────────────────────────────────
UPDATE stichera SET label = 'the feast'
 WHERE id = 8250 AND commemoration_id = 43 AND section = 'aposticha' AND "order" = 0
   AND label = 'the venerable George' AND text LIKE 'Seeing Thou, Christ our God%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8263 AND commemoration_id = 57 AND section = 'aposticha' AND "order" = 0
   AND label = 'the holy martyr' AND text LIKE 'When Thou wast baptized in the Jordan%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8380 AND commemoration_id = 276 AND section = 'aposticha' AND "order" = 0
   AND label = 'the martyr' AND text LIKE 'Rejoice, O Virgin Theotokos, full of grace%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8408 AND commemoration_id = 291 AND section = 'aposticha' AND "order" = 0
   AND label = 'the venerable one' AND text LIKE 'Rejoice, O Virgin Theotokos, full of grace%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the feast'
 WHERE id = 8925 AND commemoration_id = 1573 AND section = 'aposticha' AND "order" = 0
   AND label = 'the venerable martyr' AND text LIKE 'Thou wast transfigured on the mountain%';
INSERT INTO _one_row VALUES (changes());

-- ── Aposticha Glory: the saint's hymn ───────────────────────────────────────
UPDATE stichera SET label = '(for Ven. Maximus the Confessor)'
 WHERE id = 10799 AND commemoration_id = 1621 AND section = 'aposticha' AND "order" = 0
   AND label = 'the venerable one' AND text LIKE 'The sound of thy teachings%';
INSERT INTO _one_row VALUES (changes());

DROP TABLE _one_row;

COMMIT;
