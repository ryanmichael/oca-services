-- 12-24 Eve of the Nativity: Lord I Call stichera split, the Glory's tone.
--
-- Wrong (choir packet review 2026-12-17, D1/D2; Daily Vespers sung 12-23 eve):
--   * stichera 9549 holds all THREE stichera of the Eve in one row
--     ("O Thou Who art completely perfect…", "Beholding the pre-eternal God…",
--     "The pure one heard the magi…"). Rendered as one 1480-character hymn on
--     a single stichos.
--   * stichera 9553 ("Behold, the time of our salvation hath drawn nigh!"),
--     the Eve's "Glory… Now and ever…", is Tone 6 and labelled "the martyr".
-- Evidence: Raphaela's December 24 (docs/choir-packets/2026-12-17/pdf/
--   _correction/December 24.doc, the director's correction to that week's
--   sheet) prints "Lord I call… Tone 5 (of Christmas Eve)" as three stichera,
--   then three to Eugenia in Tone 8, then "Glory… Now and ever… (of Christmas
--   Eve) Tone 2 / The time of our salvation draws near!". The same hymn is
--   stichera 8194 on 12-23, Tone 2.
-- Target: 9549 keeps the first sticheron; the second and third become rows
--   order 2 and 3 (same tone, label, source); Eugenia's three move to 4–6;
--   9553 is Tone 2, "the forefeast". Splits at the text's own closing quotes;
--   no word is added or changed.

BEGIN;

UPDATE stichera SET "order" = 6
 WHERE id = 9552 AND commemoration_id = 2588 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'The Creator of righteousness%';
UPDATE stichera SET "order" = 5
 WHERE id = 9551 AND commemoration_id = 2588 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'Thou didst adorn thyself with teaching%';
UPDATE stichera SET "order" = 4
 WHERE id = 9550 AND commemoration_id = 2588 AND section = 'lordICall' AND "order" = 2
   AND text LIKE 'Forsaking the beauty of the world%';

-- Second and third stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 2, tone, label,
       substr(text, instr(text, '” Beholding') + 2,
              instr(text, '!” The pure one heard') + 2 - (instr(text, '” Beholding') + 2)),
       source_date, source, group_role
  FROM stichera
 WHERE id = 9549 AND text LIKE 'O Thou Who art completely perfect%'
   AND instr(text, '” Beholding') > 0 AND instr(text, '!” The pure one heard') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 3, tone, label,
       substr(text, instr(text, '!” The pure one heard') + 3),
       source_date, source, group_role
  FROM stichera
 WHERE id = 9549 AND text LIKE 'O Thou Who art completely perfect%'
   AND instr(text, '!” The pure one heard') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '” Beholding'))
 WHERE id = 9549 AND text LIKE 'O Thou Who art completely perfect%'
   AND instr(text, '” Beholding') > 0;

UPDATE stichera SET tone = 2, label = 'the forefeast'
 WHERE id = 9553 AND commemoration_id = 2588 AND section = 'lordICall' AND "order" = 0
   AND text LIKE 'Behold, the time of our salvation%';

COMMIT;
