-- 8-21 (comm 1695, Afterfeast of the Dormition) and 9-19 (comm 1934, Afterfeast
-- of the Elevation of the Cross): the same scrape label bleed as 7-22
-- (2026-12-13-magdalene-0722-label-bleed.sql). Each afterfeast row also carries
-- the co-commemorated saints' hymns, and the labels slid between them: the
-- feast's own doxastika are labelled as the martyrs', and two saints' hymns
-- are labelled "the feast".
--
--   8994  8-21 LIC Glory   "Come, let us keep the feast… of the Dormition"   the holy martyr  -> the feast
--   8998  8-21 Aposticha   "O holy Apostle Thaddeus, * entreat…"             the feast        -> the apostle
--   9156  9-19 LIC Glory   "…Save us by thy might, O Cross!"                 the holy martyrs -> the feast
--   9160  9-19 Aposticha   "…a trinity of martyrs: * Trophimus, Sabbatius…"  the feast        -> the holy martyrs
--
-- The new labels match each row's siblings: the feast rows are "the feast",
-- Thaddeus' own row (comm 1696) is "the apostle", and the martyrs' LIC
-- sticheron 9155 is "the holy martyrs".
--
-- Latent today: neither eve's Lord-I-Call or Aposticha slot holds two subjects,
-- so the slot title prints and the 8-20 / 9-18 renders are unchanged by this
-- file. But a bare descriptor wins as soon as a slot is mixed (de4e6e1), which
-- is how 7-22's bleed reached the page. Under that rule each OLD label prints
-- the wrong subject (the Dormition Glory as "the holy martyr", the Thaddeus
-- hymn as the Afterfeast), and each NEW label prints its own.
BEGIN;

-- Each UPDATE must hit exactly one row. A text guard that misses (the Raphaela
-- rows carry line breaks) would otherwise commit as a silent no-op; this CHECK
-- aborts the whole file instead.
CREATE TEMP TABLE _one_row (n INTEGER CHECK (n = 1));

UPDATE stichera SET label = 'the feast'
 WHERE id = 8994 AND commemoration_id = 1695 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy martyr' AND text LIKE 'Come, let us keep the feast shared by al%';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera SET label = 'the apostle'
 WHERE id = 8998 AND commemoration_id = 1695 AND section = 'aposticha' AND "order" = 4
   AND label = 'the feast' AND text LIKE 'O holy Apostle Thaddeus%';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera SET label = 'the feast'
 WHERE id = 9156 AND commemoration_id = 1934 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy martyrs' AND text LIKE 'Let us clap our hands today%';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera SET label = 'the holy martyrs'
 WHERE id = 9160 AND commemoration_id = 1934 AND section = 'aposticha' AND "order" = 4
   AND label = 'the feast' AND text LIKE 'God Who is praised in the Trinity hath glorified a trinity of martyrs%';
INSERT INTO _one_row VALUES (changes());

DROP TABLE _one_row;

COMMIT;
