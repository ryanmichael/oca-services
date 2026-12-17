-- 05-09 Isaiah / Christopher (comm 923): one row held TWO stichera.
--
-- Wrong: stichera 8561 (stSergius, Tone 4, order 4) is two of Christopher's
--   stichera in one 666-character row, each closing on its own "**" mark
--   ("** and abiding glory." / "** and wast revealed to be victorious.").
--   Not rendered 2026-2028.
-- Target: 8561 keeps the first; the second becomes order 5; Christopher's third
--   (8562) moves 5 -> 6.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- Later rows of this section move up, highest first (UNIQUE commemoration/section/order).
UPDATE stichera SET "order" = 6
 WHERE id = 8562 AND commemoration_id = 923 AND section = 'lordICall' AND "order" = 5
   AND text LIKE 'The hosts of the armies on high%';

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 5, tone, label,
       substr(text, instr(text, '. Illumined with unapproachable divinity') + 2),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8561 AND commemoration_id = 923 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'O most glorious Christopher%'
   AND instr(text, '. Illumined with unapproachable divinity') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '. Illumined with unapproachable divinity') + 0)
 WHERE id = 8561 AND commemoration_id = 923 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'O most glorious Christopher%'
   AND instr(text, '. Illumined with unapproachable divinity') > 0;

COMMIT;
