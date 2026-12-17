-- 10-16 Martyr Longinus (comm 2134): one row held TWO stichera.
--
-- Wrong: stichera 9277 (stSergius, Tone 8, order 2) is two of Longinus's Tone 8
--   stichera in one 591-character row, each closing on its own "**" mark
--   ("** the Lord and King of all." / "** pray for us to the Lord, that we be
--   saved."). Daily Vespers on the eve (2026-10-15, 2027, 2028) sang both as
--   ONE hymn on V. (2).
-- Target: 9277 keeps the first; the second becomes order 3; the Tone 6
--   sticheron (9278) moves 3 -> 4.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- Later rows of this section move up, highest first (UNIQUE commemoration/section/order).
UPDATE stichera SET "order" = 4
 WHERE id = 9278 AND commemoration_id = 2134 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'In his sufferings, Thy martyr Longinus%';

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 3, tone, label,
       substr(text, instr(text, '.” The Hebrew people') + 3),
       source_date, source, group_role
  FROM stichera
 WHERE id = 9277 AND commemoration_id = 2134 AND section = 'lordICall' AND "order" = 2
   AND text LIKE 'O all-praised martyr Longinus, * seeing the Son of God%'
   AND instr(text, '.” The Hebrew people') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '.” The Hebrew people') + 1)
 WHERE id = 9277 AND commemoration_id = 2134 AND section = 'lordICall' AND "order" = 2
   AND text LIKE 'O all-praised martyr Longinus, * seeing the Son of God%'
   AND instr(text, '.” The Hebrew people') > 0;

COMMIT;
