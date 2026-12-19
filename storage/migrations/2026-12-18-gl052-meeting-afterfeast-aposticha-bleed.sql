-- Afterfeast of the Meeting (02-03, 02-04; comms 254, 267): three Aposticha
-- "stichera" are a prokeimenon, a troparion and a kontakion (GL-052, found in
-- the GL-046 review). Same scraper bleed as GL-038 / GL-046: text printed
-- after the Aposticha in the scrape was stored as Aposticha rows.
--
-- What was wrong (rows as on staging 0260030):
--   6988  comm 254, 02-03, aposticha order 4, Tone 3, "(Song of the Theotokos)"
--         "My soul doth magnify the Lord, / and my spirit hath rejoiced…"
--   7001  comm 267, 02-04, aposticha order 0 (the GLORY slot), Tone 8,
--         "(Ven. Isidore)" "The image of God was truly preserved in thee…"
--   6999  comm 267, 02-04, aposticha order 3, Tone 2, "(Ven. Isidore)"
--         "Finding thee to be another morning star, O glorious one…"
--
-- Evidence (main checkout, reference/scrape/):
--   2024-02-03.docx  Aposticha = "We celebrate the saving grace…" / "Of old,
--     Thou wast beheld…" / "Of old, Thou didst appoint the Law…" (Tone 1,
--     Feast) / Glory, now and ever "Today He Who once gave the Law…" (Tone 1,
--     John the Monk). "My soul doth magnify the Lord" is printed later, under
--     "Tone 3 Prokeimenon (Song of the Theotokos)" (Lk 1:46-47) for the
--     Divine Liturgy, beside the Tone 7 prokeimenon of Sts. Simeon and Anna.
--   2024-02-04.docx  Aposticha = 4 Resurrection stichera, Tone 2 / Glory, now
--     and ever "The holy Virgin brought the Holy One" (Tone 2, Feast). "The
--     image of God was truly preserved in thee" is printed only under "Tone 8
--     Troparion (Ven. Isidore)" (at Great Vespers and the Divine Liturgy);
--     "Finding thee to be another morning star" only under "Tone 4 Kontakion
--     (Ven. Isidore)". Neither is an Aposticha hymn, and the kontakion is
--     Tone 4, not the stored Tone 2.
--
-- Row 7001 was LIVE: the 02-03 evening (content of 02-04) sang Isidore's
-- troparion as the Aposticha Glory, labelled "Afterfeast of the Meeting of our
-- Lord in the Temple", Tone 8. 6988 and 6999 rendered nowhere (latent).
--
-- Not touched here (noted in GL-052): comm 254's Aposticha is also out of
-- shape against its scrape. 6986 (order 2) is the scrape's Glory/Now, and
-- stichera 2-3 are not stored. Orders are not renumbered; gaps are harmless.
--
-- Guard: exactly 1 row per DELETE; a second application finds none and aborts.
BEGIN;
CREATE TEMP TABLE _guard_gl052_meeting_afterfeast (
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
   AND "order" = 4
   AND tone = 3
   AND text LIKE 'My soul doth magnify the Lord, / and my spirit hath rejoiced in God my Savior%';
INSERT INTO _guard_gl052_meeting_afterfeast VALUES ('02-03 Song of the Theotokos prokeimenon deleted from the Aposticha', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 2 AND day = 4
                              AND title = 'Afterfeast of the Meeting of our Lord in the Temple')
   AND section = 'aposticha'
   AND source = 'oca-menaion'
   AND source_date = '2024-02-04'
   AND "order" = 0
   AND tone = 8
   AND text LIKE 'The image of God was truly preserved in thee, O Father%';
INSERT INTO _guard_gl052_meeting_afterfeast VALUES ('02-04 Isidore troparion deleted from the Aposticha Glory', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 2 AND day = 4
                              AND title = 'Afterfeast of the Meeting of our Lord in the Temple')
   AND section = 'aposticha'
   AND source = 'oca-menaion'
   AND source_date = '2024-02-04'
   AND "order" = 3
   AND tone = 2
   AND text LIKE 'Finding thee to be another morning star, O glorious one%';
INSERT INTO _guard_gl052_meeting_afterfeast VALUES ('02-04 Isidore kontakion deleted from the Aposticha', 1, changes());

DROP TABLE _guard_gl052_meeting_afterfeast;
COMMIT;
