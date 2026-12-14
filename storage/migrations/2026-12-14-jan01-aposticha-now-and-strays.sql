-- January 1 (Circumcision + St Basil) Aposticha: the "Now and ever" was filed
-- as numbered sticheron 4, and the day's troparia and kontakia were filed as
-- Aposticha 5-8.
--
-- What was wrong (stichera, commemoration "The Circumcision of our Lord and
-- Savior Jesus Christ", 01-01, section aposticha, before this file):
--   order 0  St Basil T6 "O most blessed Basil, thou wast filled…"   (Glory, right)
--   order 1  St Basil T1 (Byzas)        order 2  St Basil T1 (Basil the Monk)
--   order 3  St Basil T2 (John the Monk)
--   order 4  Circumcision T8 "The God of all goodness did not disdain…"  <- the NOW
--   order 5  St Basil troparion T1 "Thy proclamation has gone out…"      <- stray
--   order 6  Circumcision troparion T1 "Enthroned on high…"              <- stray
--   order 7  St Basil kontakion T4 "Thou wast revealed as the sure…"     <- stray
--   order 8  Feast kontakion T3 "The Lord of all accepts…"               <- stray
--
-- Evidence: reference/scrape/2024-01-01.docx (OCA service texts), Aposticha:
--   St Basil T1 (Byzas); V. My mouth shall speak wisdom… (Ps. 48:3);
--   St Basil T1 (Basil the Monk); V. The mouth of the righteous… (Ps. 36:31);
--   St Basil T2 (John the Monk);
--   Glory… St Basil T6 "O most blessed Basil, thou wast filled…";
--   now and ever… Circumcision T8 "The God of all goodness…".
-- The four strays are the docx's Vespers troparia and kontakia, which it prints
-- AFTER the Aposticha, under "Tone 1 Troparion (St. Basil)" etc. The scraper
-- kept reading the section. The assembler takes Aposticha orders 1-3, 0 and -1
-- only, so none of the four was ever sung, but they sit one slice-widening
-- away from it. The service sings its troparia and kontakia from the troparia
-- table (comm 1 Circumcision, comm 2 St Basil) and great-feast-variants.json.
-- The wording there differs slightly from these rows (e.g. Basil's kontakion
-- ends "O venerable and heavenly Father Basil" there, "O venerable Basil,
-- revealer of heaven" here); the docx in reference/scrape/ keeps this wording.
--
-- Target shape:
--   1. Order 4 becomes order -1, the "Now and ever…" slot. for-date.js keeps a
--      Great Feast's Glory and Now apart when such a row exists.
--   2. The four strays are deleted.
--
-- Guard: each statement must change exactly the stated number of rows. A
-- second application finds no order-4 row to move and aborts the whole file.
BEGIN;
CREATE TEMP TABLE _guard_jan01_aposticha (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- 1. The Now-and-ever: numbered 4 -> -1.
UPDATE stichera
   SET "order" = -1
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 1 AND day = 1
                              AND title = 'The Circumcision of our Lord and Savior Jesus Christ')
   AND section = 'aposticha'
   AND "order" = 4
   AND tone = 8
   AND text LIKE 'The God of all goodness did not disdain to be circumcised%'
   AND NOT EXISTS (SELECT 1 FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
                    WHERE c.month = 1 AND c.day = 1
                      AND c.title = 'The Circumcision of our Lord and Savior Jesus Christ'
                      AND s.section = 'aposticha' AND s."order" = -1);
INSERT INTO _guard_jan01_aposticha VALUES ('now-and-ever re-keyed 4 -> -1', 1, changes());

-- 2. The troparia and kontakia filed as Aposticha 5-8.
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 1 AND day = 1
                              AND title = 'The Circumcision of our Lord and Savior Jesus Christ')
   AND section = 'aposticha'
   AND (   ("order" = 5 AND tone = 1 AND text LIKE 'Thy proclamation has gone out into all the earth%')
        OR ("order" = 6 AND tone = 1 AND text LIKE 'Enthroned on high with the Eternal Father%')
        OR ("order" = 7 AND tone = 4 AND text LIKE 'Thou wast revealed as the sure foundation of the Church%')
        OR ("order" = 8 AND tone = 3 AND text LIKE 'The Lord of all accepts to be circumcised%'));
INSERT INTO _guard_jan01_aposticha VALUES ('troparia/kontakia strays deleted', 4, changes());

DROP TABLE _guard_jan01_aposticha;
COMMIT;
