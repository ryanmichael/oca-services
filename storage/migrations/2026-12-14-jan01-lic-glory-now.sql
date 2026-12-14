-- January 1 (Circumcision + St Basil): the Lord-I-Call "Now and ever…" was
-- filed as numbered sticheron 6, and the Glory was in no row at all.
--
-- What was wrong (stichera table, commemoration "The Circumcision of our Lord
-- and Savior Jesus Christ", 01-01, section lordICall, before this file):
--   order 1  Circumcision T8 "The Savior was willing to be wrapped…"
--   order 2  Circumcision T8 "The God of all goodness did not disdain…"
--   order 3  St Basil T4 "Thy very name means 'the royal one'…"
--   order 4  St Basil T4 "Robed in the vestments of a bishop…"
--   order 5  St Basil T4 "Thou dost dwell with the hosts of heaven…"
--   order 6  Circumcision T8 "The Savior was willing to be wrapped…"  <- the NOW
--   (no order 0, no order -1)
--
-- Six numbered rows for eight stichoi: the vigil's in-place repeat fill
-- doubled the first two and sang the sixth row at stichos 1, so the evening of
-- 12-31 rendered C1 C1 C2 C2 B1 B2 B3 C1 — St Basil lost his repeat, the
-- section ended on the feast's first sticheron, and NO Glory and NO
-- Now-and-ever was sung at all. Audit D20 reported it as a sequence inversion
-- (a "co-celebration" pattern problem); the cause is this mis-key.
--
-- Evidence: reference/scrape/2024-01-01.docx (OCA service texts, Jan 1):
--   V.8 C1, V.7 (Repeat) C1, V.6 C2, V.5 (Repeat) C2, V.4 B1 (Tone 4, "Called
--   from on high"), V.3 (Repeat) B1, V.2 B2, V.1 B3;
--   Glory… Tone 8 (for St. Basil, by Anatolius) "Thou didst become a lover of
--   wisdom, O righteous Father…";
--   now and ever… Tone 8 (for the Circumcision) "The Savior was willing to be
--   wrapped…" — the same text as C1, which is what order 6 holds.
--
-- Target shape:
--   1. Order 6 becomes order -1, the "Now and ever…" slot (the weekday
--      Vigil branch of server-lib/assemble/for-date.js reads it there).
--   2. The Glory is inserted as order 0, verbatim from the docx (lines joined
--      as every other row of this day: the line after "//" on its own line).
--   With five numbered rows the repeat is authored explicitly in
--   variable-sources/lic-repeat-patterns.json ("01-01": 1,1,2,2,3,3,4,5).
--
-- Guard: each statement must change exactly one row. A second application
-- finds no order-6 row to move and aborts the whole file.
BEGIN;
CREATE TEMP TABLE _guard_jan01_lic (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- 1. The Now-and-ever: numbered 6 -> -1.
UPDATE stichera
   SET "order" = -1
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 1 AND day = 1
                              AND title = 'The Circumcision of our Lord and Savior Jesus Christ')
   AND section = 'lordICall'
   AND "order" = 6
   AND tone = 8
   AND text LIKE 'The Savior was willing to be wrapped in swaddling clothes%'
   AND NOT EXISTS (SELECT 1 FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
                    WHERE c.month = 1 AND c.day = 1
                      AND c.title = 'The Circumcision of our Lord and Savior Jesus Christ'
                      AND s.section = 'lordICall' AND s."order" = -1);
INSERT INTO _guard_jan01_lic VALUES ('now-and-ever re-keyed 6 -> -1', 1, changes());

-- 2. The Glory (St Basil, by Anatolius, Tone 8), absent from every row.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT c.id, 'lordICall', 0, 8, '(for St. Basil, by Anatolius)',
       'Thou didst become a lover of wisdom, O righteous Father, preferring life with God above all earthly delights. Contemplating death, thou didst abandon all thy wealth. Thou didst strip away fleshly lusts through rigorous abstinence, and didst study God’s Law, subjecting thy flesh to the Spirit. Thou wast rich in virtues and a conqueror of passions, casting away the world, the flesh and the devil. Now thou dost stand before the throne of Christ.'
         || char(10) || 'Entreat Him to grant us great mercy!',
       '2024-01-01', 'oca-menaion'
  FROM commemorations c
 WHERE c.month = 1 AND c.day = 1
   AND c.title = 'The Circumcision of our Lord and Savior Jesus Christ'
   AND NOT EXISTS (SELECT 1 FROM stichera s
                    WHERE s.commemoration_id = c.id AND s.section = 'lordICall' AND s."order" = 0);
INSERT INTO _guard_jan01_lic VALUES ('glory inserted at order 0', 1, changes());

DROP TABLE _guard_jan01_lic;
COMMIT;
