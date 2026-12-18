-- 02-09 Leavetaking of the Meeting of our Lord in the Temple (comm 302): the
-- feast's dismissal troparion sits in the Aposticha (GL-038, found in GL-010).
--
-- What was wrong: comm 302's Aposticha holds two rows, both scraped from
-- 2025-02-09 (source oca-menaion):
--   order 1, Tone 8, "(for the Feast, by Andrew of Crete)"
--            "He Who is borne on high by the Cherubim…"   (the real Now)
--   order 2, Tone 1, "(Feast)"
--            "Rejoice, O Virgin Theotokos, Full of Grace! From thee shone…"
-- The order-2 row is the Meeting's dismissal TROPARION, not a sticheron.
--
-- Evidence: reference/scrape/2025-02-09.docx (main checkout). Its Aposticha
-- is Resurrection Tone 8 (4 stichera with verses) / Glory "The weight of my
-- transgressions", Tone 5, from the Lenten Triodion / Now "He Who is borne on
-- high", Tone 8, for the Feast, by Andrew of Crete. "Rejoice, O Virgin
-- Theotokos, Full of Grace!" appears only after it, under the "Tone 1
-- Troparion (Feast)" headings (at Great Vespers, at Vigil). The troparion
-- itself lives in the troparia table, so nothing is lost.
--
-- The row rendered nowhere before this change (2025-2028 evenings of 02-08,
-- Matins of 02-08/02-09, base and st-john-damascus-tyler): weekday
-- Leavetaking evenings take the Octoechos Aposticha. It is a latent bleed
-- that would surface the day the Aposticha reads the Menaion's rows.
--
-- Target: comm 302 Aposticha holds only order 1, "He Who is borne on high".
--
-- Guard: exactly 1 row; a second application finds none and aborts.
BEGIN;
CREATE TEMP TABLE _guard_gl038_0209_aposticha (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 2 AND day = 9
                              AND title = 'Leavetaking of the Meeting of our Lord in the Temple')
   AND section = 'aposticha'
   AND source = 'oca-menaion'
   AND source_date = '2025-02-09'
   AND "order" = 2
   AND tone = 1
   AND text LIKE 'Rejoice, O Virgin Theotokos, Full of Grace! From thee shone the Sun of Righteousness,%';
INSERT INTO _guard_gl038_0209_aposticha VALUES ('02-09 troparion deleted from the Aposticha', 1, changes());

DROP TABLE _guard_gl038_0209_aposticha;
COMMIT;
