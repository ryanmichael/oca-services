-- January 3 on a Sunday: the Sunday before the Theophany (Forefeast + Prophet
-- Malachi). Found 2027-01-01 reviewing the choir packet of 2026-12-31.
--
-- Two witnesses agree on the Great Vespers of 2027-01-02:
--   reference/orders/2027-0103-order-services.txt — Lord I Call: 4 Resurrection
--     T6, 3 Forefeast T6, 3 Prophet T8, Glory Forefeast T4, Now Dogmatikon T6;
--     Aposticha: Resurrection, "Glory... now and ever... Forefeast, Tone 5";
--     "the service to St. Gordius is set aside".
--   docs/choir-packets/2026-12-31 great-vespers-2027-01-02.pdf pp.1-11.
--
-- What we sang: Malachi x3 and St. Gordius x3, no Forefeast stichera; at the
-- Glory "Afire with the love of Jesus, O wise martyr..." under the Prophet's
-- name; the Octoechos Theotokion at the Aposticha.
--
-- The rows came from a WEEKDAY text (Malachi 3, Gordius 3). The Forefeast's two
-- doxastika sat at orders 7 and 2, where nothing reads them as a Glory.
--
-- The Sunday set is stored beside the weekday one, tagged group_role
-- 'sunday-set'; server-lib/sources/menaion.js (pickSundaySet) sings it on a
-- Sunday and leaves it out on every other day.
BEGIN;

-- The Forefeast's doxastika take the Glory slot (order 0), every year.
UPDATE stichera SET "order" = 0
 WHERE id = 6836 AND section = 'lordICall' AND "order" = 7
   AND text LIKE 'Oh, the marvelous wonder!%by John in the Jordan%';
UPDATE stichera SET "order" = 0
 WHERE id = 6838 AND section = 'aposticha' AND "order" = 2
   AND text LIKE 'Christ our God is coming to be baptized in the river Jordan%';

-- "O wise martyr" is addressed to the martyr of the day, not to the Prophet.
UPDATE stichera
   SET commemoration_id = (SELECT id FROM commemorations
                            WHERE month = 1 AND day = 3 AND title LIKE '%Gordius%')
 WHERE id = 10304 AND section = 'lordICall' AND "order" = 0
   AND text LIKE 'Afire with the love of Jesus, O wise martyr%'
   AND (SELECT COUNT(*) FROM commemorations
         WHERE month = 1 AND day = 3 AND title LIKE '%Gordius%') = 1;

-- Forefeast, Tone 6 (packet p.4, OCA text; the first is also our Aposticha row 6837).
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source, group_role)
SELECT c.id, 'lordICall', v.o, 6, '(for the Forefeast)', v.t, 'oca-menaion', 'sunday-set'
  FROM commemorations c
  JOIN (
    SELECT 11 AS o, 'Behold the Enlightenment of the faithful! See, our Atonement desires to enter the streams of the river, that He may wash away man’s filth and corruption,' || char(10) || 'refashioning us, who had been broken to pieces!' AS t
    UNION ALL SELECT 12, 'O Lord, Thy Forerunner cried out in fear, when he saw Thee approaching and asking to be baptized: “O my God! My Creator!' || char(10) || 'How can I baptize Thee, the sinless One?”'
    UNION ALL SELECT 13, 'O faithful, let us assemble in spirit at the streams of Jordan, that we may clearly behold the great wonder! We shall see the Creator of all made manifest,' || char(10) || 'as He comes to be baptized.'
  ) v
 WHERE c.month = 1 AND c.day = 3 AND c.title LIKE 'Forefeast of the Theophany%';

-- Prophet Malachi, Tone 8: the three weekday rows, after the Forefeast's.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source, group_role)
SELECT s.commemoration_id, s.section, s."order" + 13, s.tone, s.label, s.text, s.source, 'sunday-set'
  FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
 WHERE c.month = 1 AND c.day = 3 AND c.title LIKE 'Forefeast of the Theophany%'
   AND s.section = 'lordICall' AND s."order" BETWEEN 1 AND 3
   AND s.label LIKE '(for Prophet Malachi)%';

-- St John of Damascus (Tyler): the wording on the choir's engraved sheets
-- (fixed-texts/variant-library/forefeast-jan3-troparion.json,
-- prophet-malachi-kontakion.json).
INSERT OR REPLACE INTO parish_variant_picks (parish_id, variant_key, variant_id)
  SELECT parish_id, 'forefeast-jan3-troparion', 'oca-music'
    FROM parish_settings WHERE parish_id = 'st-john-damascus-tyler';
INSERT OR REPLACE INTO parish_variant_picks (parish_id, variant_key, variant_id)
  SELECT parish_id, 'prophet-malachi-kontakion', 'oca-music'
    FROM parish_settings WHERE parish_id = 'st-john-damascus-tyler';

COMMIT;
