-- 04-28 Apostles Jason and Sosipater (comm 848): one row held THREE stichera.
--
-- Wrong: stichera 8531 (stSergius, Tone 8, order 1) is Jason's three stichera
--   in one 862-character row, each closing on the refrain "By his
--   supplications, O Lord, bestow great mercy upon (us) all." Daily Vespers on
--   the eve (2026-04-27, 2028-04-27) sang all three as ONE hymn on V. (3), base
--   and Tyler. Found by the guard's repeated-refrain signal; it is under the
--   length bar and has no "**".
-- Evidence: Raphaela, April 28 (reference/raphaela/corpus/txt/April 28.txt),
--   "Lord I Call... Tone 8": "Blessed Jason, a stream of salvation..." / "The
--   divinely inspired Jason..." / "The wealthy Jason pours out healing...",
--   each ending "By his supplications, Lord, grant great mercy to all."
-- Target: 8531 keeps the first; orders 2, 3 take the rest; the martyrs' rows
--   2-5 move to 4-7.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- Later rows of this section move up, highest first (UNIQUE commemoration/section/order).
UPDATE stichera SET "order" = 7
 WHERE id = 8535 AND commemoration_id = 848 AND section = 'lordICall' AND "order" = 5
   AND text LIKE 'The Sovereign Lady, the unblemished ewe-lamb%';
UPDATE stichera SET "order" = 6
 WHERE id = 8534 AND commemoration_id = 848 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'With hymns, O ye faithful%';
UPDATE stichera SET "order" = 5
 WHERE id = 8533 AND commemoration_id = 848 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'O invincible martyrs%';
UPDATE stichera SET "order" = 4
 WHERE id = 8532 AND commemoration_id = 848 AND section = 'lordICall' AND "order" = 2
   AND text LIKE 'Having confessed the uncreated Trinity%';

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 2, tone, label,
       substr(text, instr(text, '. The divinely inspired Jason became') + 2, instr(text, '. Jason, the most noetically rich apostle') + 0 - (instr(text, '. The divinely inspired Jason became') + 2) + 1),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8531 AND commemoration_id = 848 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'The blessed Jason, the stream of salvation%'
   AND instr(text, '. The divinely inspired Jason became') > 0 AND instr(text, '. Jason, the most noetically rich apostle') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 3, tone, label,
       substr(text, instr(text, '. Jason, the most noetically rich apostle') + 2),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8531 AND commemoration_id = 848 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'The blessed Jason, the stream of salvation%'
   AND instr(text, '. The divinely inspired Jason became') > 0 AND instr(text, '. Jason, the most noetically rich apostle') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '. The divinely inspired Jason became') + 0)
 WHERE id = 8531 AND commemoration_id = 848 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'The blessed Jason, the stream of salvation%'
   AND instr(text, '. The divinely inspired Jason became') > 0 AND instr(text, '. Jason, the most noetically rich apostle') > 0;

COMMIT;
