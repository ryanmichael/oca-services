-- 05-02 St Athanasius (comm 879, titled "Saint Matrona of Moscow"): one row held THREE stichera.
--
-- Wrong: stichera 8547 (stSergius, Tone 5, order 4) is the three Tone 5
--   "O venerable father..." stichera in one 1668-character row.
-- Evidence: Raphaela, May 2 (reference/raphaela/corpus/txt/May 02.txt) prints
--   them as three stichera ("Venerable Father, divinely revealed...",
--   "...divinely-spoken...", "...divine preacher Athanasius"), each closing on
--   "...unity of mind, peace and great mercy". NOTE: Raphaela sings them at the
--   APOSTICHA, not Lord I Call; this file only splits them where they are.
--   Re-sectioning is a separate decision. Not rendered 2026-2028 (Paschal-season
--   weekday Vespers takes orders 1-3 only).
-- Target: 8547 keeps the first; orders 5, 6 take the rest.
-- Splits at the text's own boundaries (a closing mark, then the next hymn's
-- incipit). No word is added, changed or dropped; only the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- The later stichera, cut from the fused row before it is trimmed.
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 5, tone, label,
       substr(text, instr(text, '. O venerable father, divinely eloquent') + 2, instr(text, '. O venerable father Athanasius, preacher') + 0 - (instr(text, '. O venerable father, divinely eloquent') + 2) + 1),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8547 AND commemoration_id = 879 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'O venerable father, divinely revealed Athanasius%'
   AND instr(text, '. O venerable father, divinely eloquent') > 0 AND instr(text, '. O venerable father Athanasius, preacher') > 0;

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT commemoration_id, section, 6, tone, label,
       substr(text, instr(text, '. O venerable father Athanasius, preacher') + 2),
       source_date, source, group_role
  FROM stichera
 WHERE id = 8547 AND commemoration_id = 879 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'O venerable father, divinely revealed Athanasius%'
   AND instr(text, '. O venerable father, divinely eloquent') > 0 AND instr(text, '. O venerable father Athanasius, preacher') > 0;

UPDATE stichera SET text = substr(text, 1, instr(text, '. O venerable father, divinely eloquent') + 0)
 WHERE id = 8547 AND commemoration_id = 879 AND section = 'lordICall' AND "order" = 4
   AND text LIKE 'O venerable father, divinely revealed Athanasius%'
   AND instr(text, '. O venerable father, divinely eloquent') > 0 AND instr(text, '. O venerable father Athanasius, preacher') > 0;

COMMIT;
