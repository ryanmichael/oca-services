-- St George's service, stored in the MOVABLE key pentecostarion.week.2.thursday
-- (GL-002).
--
-- What was wrong: in 2026 Pascha fell on April 12, so St George (fixed, 04-23)
-- fell on Thursday of Thomas week (Pascha + 11). The OCA service texts for that
-- date (source files 2026-0423-texts-tt.json / -yy.json) print the day's
-- Pentecostarion hymns AND St George's Menaion service together, and the whole
-- file was loaded into `blocks` under the movable key
-- `pentecostarion.week.2.thursday`. That key is served every year on Thursday of
-- Thomas week (server-lib/sources/db-source.js, buildDbSource), and the weekday
-- Pentecostarion generator asks it for the Lord-I-Call Glory
-- (calendar/generators/pentecostarion.js, `licGlory`). So in 2027, when Thursday
-- of Thomas week is May 13 and St George is long past (04-23, a Lenten Friday),
-- 2027-05-12 eve sang St George's doxastikon "As a tiller of the earth thou
-- didst deserve thy name, O warrior George" (Tone 6) at the Glory, under no
-- label. In 2026 his own commemoration's Glory overrode it, so the defect was
-- silent in the scrape year. The same class as the Bright Tuesday / St Tikhon
-- and Lenten-weekday Menaion rows, which the movable-projection scan now lists
-- in its `menaion-in-movable` bucket.
--
-- Evidence that the rows are St George's, not the Pentecostarion's: each one is
-- labelled "from the Menaion, for St. George" (or "St. George"), names George
-- in its text, or is a reading rubric marked "(St. George)". His own service
-- lives elsewhere and is untouched: commemoration "Greatmartyr, Victory-bearer,
-- and Wonderworker George" (04-23) holds his Lord-I-Call stichera and Glory
-- ("As a tiller of the earth", order 0) and Aposticha in `stichera`, and his
-- troparion and kontakion are in `troparia`. 2026-04-22 eve renders from those.
--
-- Target shape: pentecostarion.week.2.thursday keeps only the Pentecostarion's
-- own rows (the 3 Paschal stichera at Lord I Call, the Thomas "now" hymns, the
-- Paschal troparia) plus psalm verses and markers. No Glory remains in its Lord
-- I Call, so the weekday Glory comes from the day's own Menaion, as on every
-- other Pentecostarion weekday.
--
-- 38 rows: 19 per pronoun (tt, yy) = Lord I Call 5 + Glory, Aposticha 3 +
-- Glory, Litya 2 + Glory, Vespers troparion, Vigil troparion, Liturgy
-- troparion + kontakion, Epistle and Gospel rubrics. The deleted rows are kept,
-- restorable, in audit/pentecostarion-week2-thursday-george-removed.json; the
-- Litya stichera and Aposticha hymns 2 and 4 have no other copy in the DB.
--
-- Guard: exactly 38 rows must go. A second application finds none and aborts
-- the whole file.
BEGIN;
CREATE TEMP TABLE _guard_gl002_george (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

DELETE FROM blocks
 WHERE liturgical_key = 'pentecostarion.week.2.thursday'
   AND date = '2026-04-23'
   AND pronoun IN ('tt', 'yy')
   AND (label LIKE '%St. George%' OR text LIKE '%George%');
INSERT INTO _guard_gl002_george VALUES ('St George rows out of pentecostarion.week.2.thursday', 38, changes());

DROP TABLE _guard_gl002_george;
COMMIT;
