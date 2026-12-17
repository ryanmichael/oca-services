-- "24 stichera by Simeon the Translator" (comm 777): one row held TEN stichera.
--
-- Wrong: stichera 7233 (oca-menaion, Tone 4, lordICall order 10) holds the
--   last ten of Simeon the Translator's penitential stichera in one
--   2483-character row: "The devil has prepared his weapons...", "I am
--   completely enslaved by the passions...", "The harlot washed Thy pure and
--   precious feet...", "For my sake Thou wast made poor...", "Strengthen my
--   soul, O Master!...", "Be our unshakeable rampart...", "I am like the
--   Prodigal Son...", "Out of envy the author of evil...", "Stretch out Thy
--   hand to me as to Peter...", "Receive me as I sing to Thee each day...".
--   Each hymn's "//" stood as a line break before its refrain, so in the row
--   every refrain opens the NEXT line, glued to the next hymn by a space.
-- Evidence: OCA 2024-04-18 texts (reference/scrape/2024-04-18.docx, the
--   Great Canon week) print each as its own sticheron, every one closing
--   "...// (“)Save me before I completely perish, O Lord!(”)". The sibling rows
--   7224-7232 and 7234 already have that shape: body, line break, refrain.
-- Not rendered 2026-2028: comm 777 is keyed to Bright Saturday
--   (pascha_offset 6), whose Pentecostarion Vespers draws no Menaion stichera.
--   That key looks wrong in its own right (the scrape is the Thursday of the
--   Great Canon, 2024 = pascha_offset -17); not changed here.
-- Target: 7233 keeps the first sticheron (its refrain re-attached at its end);
--   the other nine become orders 11-19 (nothing sits above 10). The cut falls
--   on the space after each refrain, so each hymn keeps its own refrain and
--   the text order is unchanged. No word is added, changed or dropped; only
--   the joining space goes.
-- Class guard: drift.js validateSticheraFusedRows (npm run drift:check).

BEGIN;

-- The cut after each refrain: 'perish, O Lord! ' (space at +15) or
-- 'perish, O Lord!” ' (space at +16), whichever comes first.
WITH RECURSIVE
  src AS (
    SELECT * FROM stichera
     WHERE id = 7233 AND commemoration_id = 777 AND section = 'lordICall' AND "order" = 10
       AND text LIKE 'The devil has prepared his weapons%'
       AND instr(text, 'I am completely enslaved by the passions') > 0
  ),
  cut(n, piece, rest) AS (
    SELECT 0, NULL, text FROM src
    UNION ALL
    SELECT n + 1,
           CASE
             WHEN instr(rest, 'perish, O Lord! ') > 0
              AND (instr(rest, 'perish, O Lord!” ') = 0 OR instr(rest, 'perish, O Lord! ') < instr(rest, 'perish, O Lord!” '))
               THEN substr(rest, 1, instr(rest, 'perish, O Lord! ') + 14)
             WHEN instr(rest, 'perish, O Lord!” ') > 0
               THEN substr(rest, 1, instr(rest, 'perish, O Lord!” ') + 15)
             ELSE rest
           END,
           CASE
             WHEN instr(rest, 'perish, O Lord! ') > 0
              AND (instr(rest, 'perish, O Lord!” ') = 0 OR instr(rest, 'perish, O Lord! ') < instr(rest, 'perish, O Lord!” '))
               THEN substr(rest, instr(rest, 'perish, O Lord! ') + 16)
             WHEN instr(rest, 'perish, O Lord!” ') > 0
               THEN substr(rest, instr(rest, 'perish, O Lord!” ') + 17)
             ELSE NULL
           END
      FROM cut
     WHERE rest IS NOT NULL AND n < 20
  )
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source, group_role)
SELECT src.commemoration_id, src.section, 10 + cut.n - 1, src.tone, src.label, cut.piece,
       src.source_date, src.source, src.group_role
  FROM cut, src
 WHERE cut.n >= 2
 ORDER BY cut.n;

UPDATE stichera SET text = substr(text, 1, instr(text, 'perish, O Lord! ') + 14)
 WHERE id = 7233 AND commemoration_id = 777 AND section = 'lordICall' AND "order" = 10
   AND text LIKE 'The devil has prepared his weapons%'
   AND instr(text, 'I am completely enslaved by the passions') > 0;

COMMIT;
