-- Apostle Simon the Zealot (05-10), Lord I Call: the repeat marker taken out
-- of the sung text of four stichera (GL-008).
--
-- What was wrong. The source books print "(twice)" / "*Twice*" after the first
-- two stichera of the holy apostle, and the scrapes kept it as the last words
-- of the hymn, so the choir reads the rubric as a lyric:
--   8566, 8567  Mother Raphaela's text (source 'raphaela'), ending
--               "…indivisible and undivided!  (twice)". drift:check flagged both
--               (RUBRIC_BLEED_PATTERNS, "repeat-count rubric inside sung text").
--   10753, 10754  Lambertsen's text on Simon's own row (comm 929), ending
--               "…indivisible and undivided. *Twice*". These are the rows the
--               05-10 Vespers actually sings (2027-05-09 and 2028-05-09
--               evenings, base and Tyler): lic-hymn-v3 / v2 printed "*Twice*".
--               drift:check does not see them (its pattern needs parentheses).
--
-- Where the repeat lives instead. The stichera table has no repeat column and
-- needs none: the book's rule is already in the repo and in the code.
--   - variable-sources/menaion/may-10.json (St Sergius 05-10) marks stichera 1
--     and 2 of the apostle `"_note": "Sung twice."` (3 Pentecostarion + 5 of
--     the apostle = 8 at Lord I Call).
--   - When the Menaion fills more stichoi than it has hymns, the assembler
--     (server-lib/assemble/for-date.js, vigil branch) doubles the LEADING
--     stichera in place: 1,1,2,2,3 for five slots, which is that same rule.
--     A daily Vespers with 3 Octoechos + 3 Menaion sings each once.
-- So no lic-repeat-patterns.json entry is added: that file is for books whose
-- doubling the fallback cannot derive (09-08, 01-01).
--
-- Not fixed here: 8566-8568 (and the rest of comm 928's eight raphaela rows)
-- are Simon's hymns stored on comm 928, the movable "Sunday of the Samaritan
-- Woman" (pascha_offset 28), so they never render on 05-10 outside 2026 and
-- feed only the Tyler Raphaela layer's pairing. That mis-key is its own ticket.
--
-- Raphaela layer: its entries "May 10#lordICall#0/#1" pin 8566/8567 by sha256
-- of the old text; this edit detaches them until
-- scripts/menaion-ingest/raphaela-parish-build.js is re-run (needs the corpus,
-- so at merge in the main checkout).
--
-- Guards: each UPDATE matches one row by id, commemoration, opening words and
-- the exact tail, and must change exactly 1 row. A second application matches
-- nothing and aborts the file.
BEGIN;
CREATE TEMP TABLE _guard_simon_repeat (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

UPDATE stichera SET text = substr(text, 1, length(text) - length('  (twice)'))
 WHERE id = 8566 AND commemoration_id = 928 AND section = 'lordICall'
   AND text LIKE 'The wondrous Simon, boast of the apostles,%'
   AND substr(text, -length('undivided!  (twice)')) = 'undivided!  (twice)';
INSERT INTO _guard_simon_repeat VALUES ('row 8566', 1, changes());

UPDATE stichera SET text = substr(text, 1, length(text) - length('  (twice)'))
 WHERE id = 8567 AND commemoration_id = 928 AND section = 'lordICall'
   AND text LIKE 'Like a rolling wheel, the blessed Simon%'
   AND substr(text, -length('undivided!  (twice)')) = 'undivided!  (twice)';
INSERT INTO _guard_simon_repeat VALUES ('row 8567', 1, changes());

UPDATE stichera SET text = substr(text, 1, length(text) - length(' *Twice*'))
 WHERE id = 10753 AND commemoration_id = 929 AND section = 'lordICall'
   AND text LIKE 'The wondrous Simon, the boast of the apostles,%'
   AND substr(text, -length('undivided. *Twice*')) = 'undivided. *Twice*';
INSERT INTO _guard_simon_repeat VALUES ('row 10753', 1, changes());

UPDATE stichera SET text = substr(text, 1, length(text) - length(' *Twice*'))
 WHERE id = 10754 AND commemoration_id = 929 AND section = 'lordICall'
   AND text LIKE 'The apostle Simon, going about the ends of the earth,%'
   AND substr(text, -length('undivided. *Twice*')) = 'undivided. *Twice*';
INSERT INTO _guard_simon_repeat VALUES ('row 10754', 1, changes());

DROP TABLE _guard_simon_repeat;
COMMIT;
