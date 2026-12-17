-- 06-25 Afterfeast of the Forerunner's Nativity / Febronia (comm 1276): one row held THREE stichera.
--
-- Wrong: stichera 8732 (stSergius, Tone 4, order 1) is the three Forerunner
--   stichera in one 1144-character row, the third with its attribution
--   "By Anatolius:" inline, where it would be read aloud. Daily Vespers on the
--   eve (2026-06-24, 2027-06-24) sang all three as ONE hymn on V. (3); Febronia's
--   three followed on V. (2), (1).
-- Evidence: Raphaela, June 25 (reference/raphaela/corpus/txt/June 25.txt):
--   "Tone 4 (for the Forerunner by John the monk)": "John is born..." / "Today
--   the voice of the Word is born..." / "(Anatolian stikheron)" "The angel of
--   God's Word comes forth...", then three to Febronia.
-- Target: 8732 keeps the first; orders 2, 3 take the rest; Febronia's three move
--   2-4 -> 4-6. The attribution moves from the third hymn's text to its label
--   ("the holy forerunner (by Anatolius)"); the hymn's words are untouched.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- Later rows of this section move up, highest first (UNIQUE commemoration/section/order).
UPDATE stichera SET "order" = 6
 WHERE id = 8735 AND commemoration_id = 1276 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'Most-praised Febronia%';
UPDATE stichera SET "order" = 5
 WHERE id = 8734 AND commemoration_id = 1276 AND section = 'lordICall' AND "order" = 3
   AND text LIKE 'The divine beauty of thy soul%';
UPDATE stichera SET "order" = 4
 WHERE id = 8733 AND commemoration_id = 1276 AND section = 'lordICall' AND "order" = 2
   AND text LIKE 'Most praised Febronia%';

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 2, tone, label,
       substr(text, instr(text, '. Today the voice of the Word looseth') + 2, instr(text, '. By Anatolius: When the Word of God') + 0 - (instr(text, '. Today the voice of the Word looseth') + 2) + 1),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8732 AND commemoration_id = 1276 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'When John was born, he loosed the muteness of Zacharias%'
   AND instr(text, '. Today the voice of the Word looseth') > 0 AND instr(text, '. By Anatolius: When the Word of God') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 3, tone, 'the holy forerunner (by Anatolius)',
       substr(text, instr(text, '. By Anatolius: When the Word of God') + 16),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8732 AND commemoration_id = 1276 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'When John was born, he loosed the muteness of Zacharias%'
   AND instr(text, '. Today the voice of the Word looseth') > 0 AND instr(text, '. By Anatolius: When the Word of God') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '. Today the voice of the Word looseth') + 0)
 WHERE id = 8732 AND commemoration_id = 1276 AND section = 'lordICall' AND "order" = 1
   AND text LIKE 'When John was born, he loosed the muteness of Zacharias%'
   AND instr(text, '. Today the voice of the Word looseth') > 0 AND instr(text, '. By Anatolius: When the Word of God') > 0;

COMMIT;
