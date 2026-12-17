-- 07-22 Mary Magdalene / Phocas (comm 1469): one row held THREE stichera.
--
-- Wrong: stichera 8855 (stSergius, Tone 8, order 1) is Mary Magdalene's three
--   Tone 8 stichera in one 1004-character row, each closing on its own "**"
--   mark. Daily Vespers on the eve (2026-07-21, 2027, 2028) sang all three as
--   ONE hymn on V. (3).
-- Target: 8855 keeps the first; orders 2, 3 take the rest; Phocas's three move
--   2-4 -> 4-6.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- Later rows of this section move up, highest first (UNIQUE commemoration/section/order).
UPDATE stichera SET "order" = 6
 WHERE id = 8858 AND commemoration_id = 1469 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'We who are beset by misfortunes%';
UPDATE stichera SET "order" = 5
 WHERE id = 8857 AND commemoration_id = 1469 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'By thine endurance of suffering%';
UPDATE stichera SET "order" = 4
 WHERE id = 8856 AND commemoration_id = 1469 AND section = 'lordICall' AND "order" = 2
   AND text LIKE 'Thou didst offer thyself wholly%';

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 2, tone, label,
       substr(text, instr(text, '!” Serving Christ God') + 3, instr(text, '?” We celebrate thy sacred memory') + 1 - (instr(text, '!” Serving Christ God') + 3) + 1),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8855 AND commemoration_id = 1469 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Bearing myrrh with tears%'
   AND instr(text, '!” Serving Christ God') > 0 AND instr(text, '?” We celebrate thy sacred memory') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 3, tone, label,
       substr(text, instr(text, '?” We celebrate thy sacred memory') + 3),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8855 AND commemoration_id = 1469 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Bearing myrrh with tears%'
   AND instr(text, '!” Serving Christ God') > 0 AND instr(text, '?” We celebrate thy sacred memory') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '!” Serving Christ God') + 1)
 WHERE id = 8855 AND commemoration_id = 1469 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Bearing myrrh with tears%'
   AND instr(text, '!” Serving Christ God') > 0 AND instr(text, '?” We celebrate thy sacred memory') > 0;

COMMIT;
