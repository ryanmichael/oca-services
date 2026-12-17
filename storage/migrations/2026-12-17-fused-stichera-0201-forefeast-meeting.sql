-- 02-01 Forefeast of the Meeting / Tryphon (comm 244): one row held TWO stichera.
--
-- Wrong: stichera 8355 (stSergius, Tone 4, order 1) is two forefeast stichera in
--   one 659-character row: each closes on its own "**" final-phrase mark
--   ("** O Word Who hath become a Babe in the flesh for my sake!" and
--   "** be delivered from corruption and misfortunes."). The St Sergius texts
--   mark every sticheron's last phrase with exactly one "**". Not rendered
--   2026-2028 (the Lord I Call of these eves draws elsewhere).
-- Target: 8355 keeps the first; the second becomes order 2; Raphaela's third
--   forefeast sticheron (8356) moves 2 -> 3 and Tryphon's three 3-5 -> 4-6.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- Later rows of this section move up, highest first (UNIQUE commemoration/section/order).
UPDATE stichera SET "order" = 6
 WHERE id = 8359 AND commemoration_id = 244 AND section = 'lordICall' AND "order" = 5
   AND text LIKE 'O all-blessed Tryphon%';
UPDATE stichera SET "order" = 5
 WHERE id = 8358 AND commemoration_id = 244 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'O most glorious Tryphon%';
UPDATE stichera SET "order" = 4
 WHERE id = 8357 AND commemoration_id = 244 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'O all-praised Tryphon%';
UPDATE stichera SET "order" = 3
 WHERE id = 8356 AND commemoration_id = 244 AND section = 'lordICall' AND "order" = 2
   AND text LIKE 'Let us now offer to Christ%';

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 2, tone, label,
       substr(text, instr(text, '!” The most radiant bridal-chamber') + 3),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8355 AND commemoration_id = 244 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'The honored temple prepareth%'
   AND instr(text, '!” The most radiant bridal-chamber') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '!” The most radiant bridal-chamber') + 1)
 WHERE id = 8355 AND commemoration_id = 244 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'The honored temple prepareth%'
   AND instr(text, '!” The most radiant bridal-chamber') > 0;

COMMIT;
