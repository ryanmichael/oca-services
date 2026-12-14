-- The Sunday after the Nativity (Righteous David, Joseph, James): its OCA
-- stichera sat on the wrong rows, both ways. Same class as the Forefathers and
-- the Sunday before the Nativity (server-lib/sources/movable-commemorations.js).
--
-- What was wrong (stichera table, before this file):
--   * Comm "Commemoration of the Holy Righteous David the King, Joseph the
--     Betrothed, and James the Brother of the Lord" (fixed 12-27) held the
--     2024-12-27 WEEKDAY set (a Friday): 3 St Stephen + 3 Ven. Theodore + the
--     Feast at Lord I Call, Theodore's Aposticha Glory. Sunday 2026-12-27 sang
--     Stephen and Theodore under the Righteous Ones' name.
--   * The Righteous Ones' Sunday set was keyed onto the Afterfeast row of the
--     date each year's Sunday fell on: 12-28 (from 2025-12-28) and 12-29 (from
--     2024-12-29), byte-identical copies. Every weekday 12-28 and 12-29 sang
--     "Let us celebrate the memory of the God-fearing David and James" at the
--     Lord-I-Call Glory and the Righteous Ones' troparion at the Aposticha Glory.
--
-- Evidence:
--   reference/scrape/2025-12-28.docx and 2024-12-29.docx (OCA texts, Sundays):
--     Lord I Call: Resurrection, 4 Feast T2 (Germanus/Anatolius), King David,
--     St Joseph, St James T1 (Joy of the Heavenly Hosts); Glory… Righteous Ones
--     T6 "Let us celebrate the memory…"; Now… Dogmatikon.
--     Aposticha: Resurrection; Glory… Righteous Ones T6 "Thy Nativity became
--     the commemoration of priests…"; Now… Feast T6 "Today the Invisible
--     Nature…".
--   reference/scrape/2024-12-27.docx: the Friday 12-27 set (Stephen, Theodore).
--   reference/orders/2026-1227, 2025-1228, 2024-1229, 2023-1231: "3
--   Resurrection, 4 Feast T2, 3 Righteous T1, Glory… Righteous T6"; Aposticha
--   "Glory… Righteous T6, Now and ever… Feast T6" (2023: Feast T4).
--
-- Target shape:
--   1. The 2024-12-27 weekday set moves to Protomartyr Stephen (12-27), whose
--      day it is. Nothing in it changes.
--   2. The 2025-12-28 Sunday set moves to the Righteous Ones' row (12-27).
--      The registry relocates that row onto the Sunday of Dec 26-31.
--      Its Aposticha:
--        - "Today the Invisible Nature" (Feast T6) becomes order -1, the
--          "Now and ever…" slot.
--        - The Glory, "Thy Nativity became the commemoration of priests" (T6),
--          was in NO row. It is inserted verbatim from 2025-12-28.docx
--          (identical in 2024-12-29.docx).
--        - Four rows filed as Aposticha were the troparia and kontakia: the
--          Righteous Ones' troparion "Proclaim the wonder, O Joseph" (as order
--          0, the Glory), the Feast troparion, the Righteous Ones' kontakion and
--          the Feast kontakion. Deleted: all four are in `troparia` already
--          (comms 2601-2604, 2591/2593/2605/2609/2615).
--   3. The 2024-12-29 duplicate on the 12-29 Afterfeast is deleted.
--   4. Both Afterfeast rows (12-28, 12-29) keep what they sang before at Lord I
--      Call verses 4-1 — the Feast's four Tone-2 stichera (Germanus) — and lose
--      only the Righteous Ones' hymns. The four are copied from the Second Day
--      of the Nativity (12-26), whose rows come from the 2024-12-26 WEEKDAY OCA
--      text and are byte-identical to the Sunday set's four (checked
--      2026-12-13). Without them a weekday 12-28/12-29 Daily Vespers sang
--      nothing at verses 3-1. No OCA text in reference/ gives a weekday 12-28
--      or 12-29, so nothing more is claimed for them.
--
-- Guard: every statement must change exactly the stated number of rows. A
-- second application finds nothing to move and aborts the whole file.
BEGIN;
CREATE TEMP TABLE _guard_sun_after_nativity (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- 1. Stephen + Theodore (2024-12-27 Friday set): Righteous Ones -> St Stephen.
UPDATE stichera
   SET commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 12 AND day = 27 AND title = 'Protomartyr and Archdeacon Stephen')
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 12 AND day = 27
                              AND title = 'Commemoration of the Holy Righteous David the King, Joseph the Betrothed, and James the Brother of the Lord')
   AND source_date = '2024-12-27'
   AND NOT EXISTS (SELECT 1 FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
                    WHERE c.month = 12 AND c.day = 27 AND c.title = 'Protomartyr and Archdeacon Stephen');
INSERT INTO _guard_sun_after_nativity VALUES ('stephen set moved off the Righteous Ones', 14, changes());

-- 2a. The Righteous Ones' Sunday set (2025-12-28): Afterfeast 12-28 -> Righteous Ones.
-- Only the Lord-I-Call rows and the Feast's Aposticha "Now"; the rest of its
-- Aposticha is deleted below.
UPDATE stichera
   SET commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 12 AND day = 27
                              AND title = 'Commemoration of the Holy Righteous David the King, Joseph the Betrothed, and James the Brother of the Lord')
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 12 AND day = 28
                              AND title = 'Afterfeast of the Nativity of our Lord and Savior Jesus Christ')
   AND source_date = '2025-12-28'
   AND section = 'lordICall'
   AND (    ("order" = 0 AND text LIKE 'Let us celebrate the memory of the God-fearing David and James%')
         OR ("order" BETWEEN 1 AND 4 AND tone = 2)
         OR ("order" = 5 AND text LIKE 'Let us all praise King David%')
         OR ("order" = 6 AND text LIKE 'In his old age Joseph the Betrothed%')
         OR ("order" = 7 AND text LIKE 'Let us all praise the brother of the Lord%'));
INSERT INTO _guard_sun_after_nativity VALUES ('righteous LIC moved from 12-28', 8, changes());

UPDATE stichera
   SET commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 12 AND day = 27
                              AND title = 'Commemoration of the Holy Righteous David the King, Joseph the Betrothed, and James the Brother of the Lord'),
       "order" = -1
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 12 AND day = 28
                              AND title = 'Afterfeast of the Nativity of our Lord and Savior Jesus Christ')
   AND source_date = '2025-12-28'
   AND section = 'aposticha' AND "order" = 1
   AND text LIKE 'Today the Invisible Nature is joined to mortal men%';
INSERT INTO _guard_sun_after_nativity VALUES ('aposticha Now (Feast T6) moved from 12-28', 1, changes());

-- 2b. Troparia / kontakia filed as Aposticha on the 12-28 Afterfeast (orders 0, 2, 3, 4).
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 12 AND day = 28
                              AND title = 'Afterfeast of the Nativity of our Lord and Savior Jesus Christ')
   AND source_date = '2025-12-28'
   AND section = 'aposticha'
   AND (    ("order" = 0 AND text LIKE 'Proclaim the wonder, O Joseph%')
         OR ("order" = 2 AND text LIKE 'Thy Nativity, O Christ our God%')
         OR ("order" = 3 AND text LIKE 'Today godly David is filled with joy%')
         OR ("order" = 4 AND text LIKE 'Today the Virgin gives birth to the Transcendent One%'));
INSERT INTO _guard_sun_after_nativity VALUES ('troparia filed as aposticha on 12-28', 4, changes());

-- 2c. The Aposticha Glory, absent from every row. Verbatim, 2025-12-28.docx
-- ("Tone 6 (for the Righteous Ones)" after "Glory…" of the Aposticha).
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT id, 'aposticha', 0, 6, '(for the Righteous Ones)',
       'Thy Nativity became the commemoration of priests, and the strength and joy of kings, Rejoicing in it, we say: “Our Father, in heaven,
hallowed be Thy Name, O Lover of man!”',
       '2025-12-28', 'oca-menaion'
  FROM commemorations
 WHERE month = 12 AND day = 27
   AND title = 'Commemoration of the Holy Righteous David the King, Joseph the Betrothed, and James the Brother of the Lord';
INSERT INTO _guard_sun_after_nativity VALUES ('aposticha Glory inserted', 1, changes());

-- 3. The 2024-12-29 duplicate of the same Sunday set on the 12-29 Afterfeast.
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 12 AND day = 29
                              AND title = 'Afterfeast of the Nativity of our Lord and Savior Jesus Christ')
   AND source_date = '2024-12-29'
   AND EXISTS (SELECT 1 FROM stichera s
                WHERE s.section = 'lordICall' AND s."order" = 0
                  AND s.text LIKE 'Let us celebrate the memory of the God-fearing David and James%'
                  AND s.commemoration_id = (SELECT id FROM commemorations
                                             WHERE month = 12 AND day = 27
                                               AND title = 'Commemoration of the Holy Righteous David the King, Joseph the Betrothed, and James the Brother of the Lord'));
INSERT INTO _guard_sun_after_nativity VALUES ('2024-12-29 duplicate deleted from 12-29', 13, changes());

-- 4. The Feast's four stichera back onto both Afterfeast rows, copied from 12-26.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT (SELECT id FROM commemorations
         WHERE month = 12 AND day = 28
           AND title = 'Afterfeast of the Nativity of our Lord and Savior Jesus Christ'),
       s.section, s."order", s.tone, s.label, s.text, s.source_date, s.source, s.group_role
  FROM stichera s
 WHERE s.commemoration_id = (SELECT id FROM commemorations
                              WHERE month = 12 AND day = 26 AND title = 'Second Day of the Nativity of our Lord')
   AND s.section = 'lordICall' AND s."order" BETWEEN 1 AND 4 AND s.tone = 2
   AND s.source_date = '2024-12-26';
INSERT INTO _guard_sun_after_nativity VALUES ('feast stichera copied onto 12-28', 4, changes());

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT (SELECT id FROM commemorations
         WHERE month = 12 AND day = 29
           AND title = 'Afterfeast of the Nativity of our Lord and Savior Jesus Christ'),
       s.section, s."order", s.tone, s.label, s.text, s.source_date, s.source, s.group_role
  FROM stichera s
 WHERE s.commemoration_id = (SELECT id FROM commemorations
                              WHERE month = 12 AND day = 26 AND title = 'Second Day of the Nativity of our Lord')
   AND s.section = 'lordICall' AND s."order" BETWEEN 1 AND 4 AND s.tone = 2
   AND s.source_date = '2024-12-26';
INSERT INTO _guard_sun_after_nativity VALUES ('feast stichera copied onto 12-29', 4, changes());

DROP TABLE _guard_sun_after_nativity;
COMMIT;
