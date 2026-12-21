-- Key the Synaxis of the Saints of North America by its distance from Pascha.
--
-- What was wrong. Comm 1196 "Synaxis of the Saints of North America" sits on
-- fixed 6-14 with pascha_offset NULL. The feast is the 2nd Sunday after
-- Pentecost (Pascha + 63), a movable day: 6-14 is where it fell in 2026
-- (Pascha 04-12), the year its stichera were inserted
-- (2026-06-13-jun14-insert-synaxis-na.sql). So 2026 was right only by accident.
-- Before this file (/api/service, /api/liturgy, base and ?parish=tyler alike):
--   2027-06-13 eve   Vespers for MONDAY 06-14 made the Synaxis its principal
--                    (Lord I Call, Aposticha, troparion, dismissal)
--   2027-06-14 Mon   the Liturgy sang its troparion + kontakion
--   2027-07-04 Sun   the real day (Pascha 05-02 + 63): none of it
--   2028-06-18 Sun   the real day (Pascha 04-16 + 63): none of it
--
-- Evidence that it is movable: orthocal places "All Saints of America" on the
-- 2nd Sunday after Pentecost in every year we hold (data/orthocal/2026-06-14,
-- 2027-07-04, 2028-06-18), and nothing on 2027-06-14; the Antiochian chart
-- keys All Saints of Antioch to the same Sunday (sundayAfterPentecost n=2).
--
-- The fix is the key the 41 Triodion / Pentecostarion rows already use
-- (2026-12-13-triodion-commemorations-pascha-offset-keys.sql): relocatePaschal
-- (server-lib/sources/paschal-commemorations.js) serves a keyed row on Pascha
-- + offset and on no other day. Its 9 stichera and 4 troparia move with it;
-- none is deleted. 1196 is the lowest id on 6-14, so 2026 keeps its order.
-- The row's two code-side keys (the Liturgy prokeimenon + communion hymn in
-- cocelebrated-overlays.json, the Beatitudes canon in beatitudes.js) are
-- re-keyed in the same commit.
--
-- Guard: the UPDATE must change exactly one row; a drifted title or a second
-- application aborts and rolls back the file.
BEGIN;
CREATE TEMP TABLE _guard_na_synaxis (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

UPDATE commemorations SET pascha_offset = 63
 WHERE id = 1196 AND month = 6 AND day = 14 AND pascha_offset IS NULL
   AND title = 'Synaxis of the Saints of North America';
INSERT INTO _guard_na_synaxis VALUES ('1196 Synaxis of the Saints of North America', 1, changes());

DROP TABLE _guard_na_synaxis;
COMMIT;
