-- 06-19 St John of Shanghai (comm 1230), Lord I Call: one row held FOUR stichera.
--
-- Wrong: stichera 8707 (stSergius, Tone 6, order 3) is the 3rd-6th of St John's
--   eight Tone 6 stichera in one 1493-character row. Daily Vespers on the eve
--   (2026-06-18, 2028-06-18) sang all four as ONE hymn on V. (1).
-- Evidence: St Sergius E-Menaion 06-19 (st-sergius.org/services/Emenaion/06-19.pdf),
--   "On 'Lord, I have cried ...,' 8 Stichera of the holy hierarch, in Tone VI":
--   "Thou wast a vessel..." (twice), "Join chorus..." (twice), then four
--   separate stichera: "Shall not one who is beloved...", "O the mystery of thy
--   divine love!...", "Straightway after thy blessed repose...", "As a protector
--   of Orthodoxy in America...".
-- Target: 8707 keeps the first; orders 4, 5, 6 take the rest (same tone, label,
--   source). Nothing sits above order 3, so no renumbering.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 4, tone, label,
       substr(text, instr(text, '? O the mystery of thy divine love!') + 2, instr(text, '. Straightway after thy blessed repose') + 0 - (instr(text, '? O the mystery of thy divine love!') + 2) + 1),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8707 AND commemoration_id = 1230 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'Shall not one who is beloved return that love?%'
   AND instr(text, '? O the mystery of thy divine love!') > 0 AND instr(text, '. Straightway after thy blessed repose') > 0 AND instr(text, '? As a protector of Orthodoxy') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 5, tone, label,
       substr(text, instr(text, '. Straightway after thy blessed repose') + 2, instr(text, '? As a protector of Orthodoxy') + 0 - (instr(text, '. Straightway after thy blessed repose') + 2) + 1),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8707 AND commemoration_id = 1230 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'Shall not one who is beloved return that love?%'
   AND instr(text, '? O the mystery of thy divine love!') > 0 AND instr(text, '. Straightway after thy blessed repose') > 0 AND instr(text, '? As a protector of Orthodoxy') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 6, tone, label,
       substr(text, instr(text, '? As a protector of Orthodoxy') + 2),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8707 AND commemoration_id = 1230 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'Shall not one who is beloved return that love?%'
   AND instr(text, '? O the mystery of thy divine love!') > 0 AND instr(text, '. Straightway after thy blessed repose') > 0 AND instr(text, '? As a protector of Orthodoxy') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '? O the mystery of thy divine love!') + 0)
 WHERE id = 8707 AND commemoration_id = 1230 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'Shall not one who is beloved return that love?%'
   AND instr(text, '? O the mystery of thy divine love!') > 0 AND instr(text, '. Straightway after thy blessed repose') > 0 AND instr(text, '? As a protector of Orthodoxy') > 0;

COMMIT;
