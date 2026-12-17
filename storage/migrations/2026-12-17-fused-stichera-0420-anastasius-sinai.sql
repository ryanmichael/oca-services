-- 04-20 Theodore Trichinas / Anastasius of Sinai (comm 795): one row held THREE stichera.
--
-- Wrong: stichera 8516 (stSergius, Tone 1, order 1) is Anastasius of Sinai's
--   three Lord I Call stichera in one 925-character row. Daily Vespers on the eve
--   (2026-04-19) sang all three as ONE hymn on V. (1).
-- Evidence: St Sergius E-Menaion 04-20 (st-sergius.org/services/Emenaion/04-20.pdf):
--   "On 'Lord I have cried ...,' 3 Stichera of the venerable one, in Tone I":
--   "Emulating the God-seer of old..." / "Aflame with divine zeal..." / "The
--   wondrous author of the Ladder...". The first and third close on the same
--   refrain, "Pray thou that our souls be saved." Found by the guard's
--   repeated-refrain signal; it is under the length bar and has no "**".
-- Target: 8516 keeps the first; orders 2, 3 take the rest (order 0 is the
--   Glory; nothing sits above 1).
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 2, tone, label,
       substr(text, instr(text, '. Aflame with divine zeal') + 2, instr(text, '. The wondrous author of the Ladder') + 0 - (instr(text, '. Aflame with divine zeal') + 2) + 1),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8516 AND commemoration_id = 795 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Emulating the God-seer of old%'
   AND instr(text, '. Aflame with divine zeal') > 0 AND instr(text, '. The wondrous author of the Ladder') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 3, tone, label,
       substr(text, instr(text, '. The wondrous author of the Ladder') + 2),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8516 AND commemoration_id = 795 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Emulating the God-seer of old%'
   AND instr(text, '. Aflame with divine zeal') > 0 AND instr(text, '. The wondrous author of the Ladder') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '. Aflame with divine zeal') + 0)
 WHERE id = 8516 AND commemoration_id = 795 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'Emulating the God-seer of old%'
   AND instr(text, '. Aflame with divine zeal') > 0 AND instr(text, '. The wondrous author of the Ladder') > 0;

COMMIT;
