-- Sts Peter and Paul (06-29), Lord I Call Glory (John the Monk, Tone 6):
-- put back the four spaces lost where the source breaks a line (GL-145).
--
-- What was wrong. Row 7488 (comm 1306, lordICall order 0) printed
--   "Dost thou love Me?”In this way Christ set aright…"
-- and the same join three more times in the same hymn:
--   "hidden things:“Lord", "I love Thee!”Then", "said to him:“Feed".
-- On the 06-28 eve (Vespers and Vigil, every year) the choir sheet ran the
-- words together.
--
-- The OCA book. files.oca.org/service-texts/2024-0629-texts-tt.docx and
-- 2026-0629-texts-tt.docx (cached as reference/scrape/2024-06-29.docx and
-- 2026-06-29.docx in the main checkout) print this Glory with a line break
-- (<w:br/>) at each of the four places, not run-together words:
--   …love Me?” | In this way… | …hidden things: | “Lord, Thou knowest…
--   …I love Thee!” | Then the Savior said to him: | “Feed My sheep…
-- The house convention joins docx lines with a space (server-lib/sources/
-- oca-docx-parse.js joinPhrases), as every other line join in this row
-- already is ("denial. Therefore", "chosen ones, feed"). Only the joins next
-- to a curly quote lost theirs. Nothing else in the row changes.
--
-- The change. One UPDATE of row 7488, matched by id AND by its current text
-- (all four run-together joins), so it cannot touch a different row in
-- another copy of the DB.
--
-- Tyler: the Raphaela layer (variable-sources/parish-texts/raphaela-menaion.json,
-- entry "June 29#lordICall#0", baseId 7488) addresses this row by order +
-- sha256 of its base text, so it must be rebuilt
-- (scripts/menaion-ingest/raphaela-parish-build.js) at merge or Tyler's
-- override detaches.
--
-- Guard: the UPDATE must change exactly 1 row. A second application finds no
-- row with the run-together text and aborts the whole file.
BEGIN;
CREATE TEMP TABLE _guard_gl145 (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

UPDATE stichera
   SET text = replace(replace(replace(replace(text,
                'love Me?”In this',       'love Me?” In this'),
                'hidden things:“Lord',    'hidden things: “Lord'),
                'I love Thee!”Then',      'I love Thee!” Then'),
                'said to him:“Feed',      'said to him: “Feed')
 WHERE id = 7488
   AND section = 'lordICall' AND "order" = 0
   AND text LIKE 'Three times Christ asked Peter: “Dost thou love Me?”In this way%'
   AND text LIKE '%hidden things:“Lord,%'
   AND text LIKE '%I love Thee!”Then the Savior%'
   AND text LIKE '%said to him:“Feed My sheep%';
INSERT INTO _guard_gl145 VALUES ('7488 line joins', 1, changes());

DROP TABLE _guard_gl145;
COMMIT;
