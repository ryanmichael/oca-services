-- Afterfeast of the Meeting (02-03, 02-04, 02-08; comms 254, 267, 297): the
-- feast's dismissal troparion sits in the Aposticha (GL-046, found in GL-038).
--
-- What was wrong: each comm's Aposticha holds a Tone 1 row labelled "(Feast)"
-- whose text is "Rejoice, O Virgin Theotokos, Full of Grace! From thee shone
-- the Sun of Righteousness…". That is the Meeting's dismissal TROPARION, not a
-- sticheron, the same scraper bleed GL-038 removed from comm 302 (02-09):
--   comm 254, 02-03, order 3, source_date 2024-02-03  (row 6987 on staging)
--   comm 267, 02-04, order 2, source_date 2024-02-04  (row 6998 on staging)
--   comm 297, 02-08, order 1, source_date 2026-02-08  (row 6512 on staging)
--
-- Evidence (main checkout, reference/scrape/):
--   2024-02-03.docx  Aposticha = 3 Feast stichera, Tone 1, with the Nunc
--     Dimittis verses / Glory, now and ever "Today He Who once gave the Law to
--     Moses on Sinai" (Tone 1, John the Monk). "Rejoice, O Virgin Theotokos"
--     is printed only after it, under "(at Vespers) Tone 1 Troparion (Feast)"
--     and "(at the Divine Liturgy) Tone 1 Troparion (Feast)".
--   2024-02-04.docx  Aposticha = 4 Resurrection stichera, Tone 2 / Glory, now
--     and ever "The holy Virgin brought the Holy One" (Tone 2). The text is
--     printed only under "Tone 1 Troparion (Feast)" at Great Vespers, Vigil
--     and the Divine Liturgy.
--   2026-02-08.docx  Aposticha = 4 Resurrection stichera, Tone 2 / Glory "I, a
--     wretched man" (Tone 6, Lenten Triodion) / Now "The Ancient of Days"
--     (Tone 5). The text is printed only under "Tone 1 Troparion (Feast)" at
--     Great Vespers, Vigil and the Divine Liturgy.
-- The troparion itself lives in the troparia table (type 'troparion', Tone 1,
-- "Hail, Virgin Theotokos, full of grace…", tt and yy rows for each of 254,
-- 267 and 297), so the feast keeps its troparion.
--
-- The rows rendered nowhere before this change (latent; see GL-038 review:
-- no 02-01..02-08 evening of 2026-2031 sings the text as a hymn). They would
-- surface the day the Aposticha reads these comms' Menaion rows.
--
-- Target: the three rows are gone; every other Aposticha row of 254/267/297
-- is untouched (orders are not renumbered; the gaps are harmless, as in 302).
--
-- Guard: exactly 1 row per DELETE; a second application finds none and aborts.
BEGIN;
CREATE TEMP TABLE _guard_gl046_meeting_afterfeast (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 2 AND day = 3
                              AND title = 'Afterfeast of the Meeting of our Lord in the Temple')
   AND section = 'aposticha'
   AND source = 'oca-menaion'
   AND source_date = '2024-02-03'
   AND "order" = 3
   AND tone = 1
   AND text LIKE 'Rejoice, O Virgin Theotokos, Full of Grace! From thee shone the Sun of Righteousness%';
INSERT INTO _guard_gl046_meeting_afterfeast VALUES ('02-03 troparion deleted from the Aposticha', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 2 AND day = 4
                              AND title = 'Afterfeast of the Meeting of our Lord in the Temple')
   AND section = 'aposticha'
   AND source = 'oca-menaion'
   AND source_date = '2024-02-04'
   AND "order" = 2
   AND tone = 1
   AND text LIKE 'Rejoice, O Virgin Theotokos, Full of Grace! From thee shone the Sun of Righteousness%';
INSERT INTO _guard_gl046_meeting_afterfeast VALUES ('02-04 troparion deleted from the Aposticha', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 2 AND day = 8
                              AND title = 'Afterfeast of the Meeting of our Lord in the Temple')
   AND section = 'aposticha'
   AND source = 'oca-menaion'
   AND source_date = '2026-02-08'
   AND "order" = 1
   AND tone = 1
   AND text LIKE 'Rejoice, O Virgin Theotokos, Full of Grace! From thee shone the Sun of Righteousness%';
INSERT INTO _guard_gl046_meeting_afterfeast VALUES ('02-08 troparion deleted from the Aposticha', 1, changes());

DROP TABLE _guard_gl046_meeting_afterfeast;
COMMIT;
