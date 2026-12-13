-- Feast-window days: name the co-celebrated saint on his own hymns.
--
-- On an Afterfeast / Forefeast / Leavetaking day the Menaion row is the feast's
-- commemoration, and it also hosts the day's saint's stichera. Until this
-- branch, Lord I Call printed the feast's title over all of them. The code half
-- (assemblers/_shared/hymn-label.js preferRowLabelInFeastWindow) now lets a
-- saint's row label win there, so these rows need a label that names the right
-- saint:
--
--   8-21 (comm 1695) 8988-8990 Thaddeus' stichera, NO label     -> the apostle Thaddeus
--   8-22 (comm 1707) 9003-9005 "The blessed Luppus…" etc.,
--                    labelled "the holy martyr Agathonicus"      -> the holy martyr Luppus
--   1-13 (comm 85)   8264-8266 Hermylus and Stratonicus,
--                    "the holy martyrs"                         -> the holy martyrs Hermylus and Stratonicus
--
-- The Glory takes only an explicit "(for X)" label in a feast window (a bare
-- descriptor there is usually bleed on the feast's own doxastikon), so the two
-- saints' Glories take that form:
--
--   1-13 8269 "Thou didst study the law of the Lord day and night, venerable
--             fathers…" (the Sinai/Raithu fathers, appointed on the 13th by
--             St Sergius because the 14th is the Leavetaking)   -> (for the Holy Fathers slain at Sinai and Raithu)
--   8-22 9006 "Aptly wast thou named for a good victory, O much-suffering
--             Agathonicus…"                                    -> (for St. Agathonicus)
BEGIN;

-- Each UPDATE must hit exactly one row, or the whole file aborts.
CREATE TEMP TABLE _one_row (n INTEGER CHECK (n = 1));

UPDATE stichera SET label = 'the apostle Thaddeus'
 WHERE id = 8988 AND commemoration_id = 1695 AND section = 'lordICall' AND "order" = 1
   AND label IS NULL AND text LIKE 'Blessed Apostle Thaddeus,%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the apostle Thaddeus'
 WHERE id = 8989 AND commemoration_id = 1695 AND section = 'lordICall' AND "order" = 2
   AND label IS NULL AND text LIKE 'Blessed Apostle Thaddeus,%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the apostle Thaddeus'
 WHERE id = 8990 AND commemoration_id = 1695 AND section = 'lordICall' AND "order" = 3
   AND label IS NULL AND text LIKE 'O blessed and divinely wise Thaddeus%';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera SET label = 'the holy martyr Luppus'
 WHERE id = 9003 AND commemoration_id = 1707 AND section = 'lordICall' AND "order" = 4
   AND label = 'the holy martyr Agathonicus' AND text LIKE 'The blessed Luppus%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the holy martyr Luppus'
 WHERE id = 9004 AND commemoration_id = 1707 AND section = 'lordICall' AND "order" = 5
   AND label = 'the holy martyr Agathonicus' AND text LIKE 'Thou didst commit the temples of the pagans%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the holy martyr Luppus'
 WHERE id = 9005 AND commemoration_id = 1707 AND section = 'lordICall' AND "order" = 6
   AND label = 'the holy martyr Agathonicus' AND text LIKE 'Thine enemies, torturing thee%';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera SET label = 'the holy martyrs Hermylus and Stratonicus'
 WHERE id = 8264 AND commemoration_id = 85 AND section = 'lordICall' AND "order" = 1
   AND label = 'the holy martyrs' AND text LIKE 'The glorious Hermylus%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the holy martyrs Hermylus and Stratonicus'
 WHERE id = 8265 AND commemoration_id = 85 AND section = 'lordICall' AND "order" = 2
   AND label = 'the holy martyrs' AND text LIKE 'As a servant of the Word, martyr Hermylus%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = 'the holy martyrs Hermylus and Stratonicus'
 WHERE id = 8266 AND commemoration_id = 85 AND section = 'lordICall' AND "order" = 3
   AND label = 'the holy martyrs' AND text LIKE 'Thou didst endure the blows of a hammer%';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera SET label = '(for the Holy Fathers slain at Sinai and Raithu)'
 WHERE id = 8269 AND commemoration_id = 85 AND section = 'lordICall' AND "order" = 0
   AND label = 'the venerable martyrs' AND text LIKE 'Thou didst study the law of the Lord%';
INSERT INTO _one_row VALUES (changes());
UPDATE stichera SET label = '(for St. Agathonicus)'
 WHERE id = 9006 AND commemoration_id = 1707 AND section = 'lordICall' AND "order" = 0
   AND label = 'the holy martyr Agathonicus' AND text LIKE 'Aptly wast thou named for a good victory%';
INSERT INTO _one_row VALUES (changes());

DROP TABLE _one_row;

COMMIT;
