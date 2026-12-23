-- Lambertsen Lord I Call stichera: the italic tone header "*In Tone N:*"
-- taken out of the sung text of 5 rows, and the tone it announced moved into
-- stichera.tone (GL-049).
--
-- What was wrong. Lambertsen's Menaion marks a change of tone in the middle of
-- a set of stichera with an italic header before the hymn: "*In Tone II:* The
-- Lord said…". The scrape kept the header as the first words of the hymn, so
-- the choir reads it as a lyric. drift:check could not see it: its tone-header
-- pattern was /\bin Tone [IVX]+:/ (lowercase "in", no asterisk), and INV-7 in
-- test/contracts/text-well-formedness.test.js had no tone-header pattern at
-- all. Found during GL-034.
--
-- The source: typiconman/english-md (Lambertsen), Great Vespers, "Lord, I
-- have cried". A header governs its own sticheron and every following one in
-- the set until the next tone indication.
--
--   02-01 comm 250 Brigid of Ireland (MenaionLambertsenFebruary/chapters/0201.md)
--     "And 5 stichera of the saint, in Tone I" (orders 4-8); "*In Tone II:*"
--     opens order 7, so 7 and 8 are Tone II. Glory is "in Tone VI".
--     DB: 9833 (7) and 9834 (8) carried tone 1  ->  2.
--   10-24 comm 2198 "Joy of All Who Sorrow" (MenaionLambertsenOctober/chapters/1024567.md)
--     "8 stichera —" with no tone; "*In Tone II:*" opens 1, "*In Tone IV:*"
--     opens 3, "*In Tone VIII:*" opens 5. So 1-2 Tone II, 3-4 Tone IV,
--     5-8 Tone VIII. DB: 10408..10415 carried no tone (NULL)  ->  2,2,4,4,8,8,8,8.
--   09-21 comm 1946 Demetrius of Rostov, relics (MenaionLambertsenSeptember/chapters/0921529.md)
--     "And 4 stichera of the saint — *In the same tone:*" (Tone VI, the feast's
--     tone) then "*In Tone VIII: Spec. Mel.: "O all-glorious wonder…":*" opens
--     order 3. So 3 and 4 are Tone VIII. DB: 10592 (3), 10593 (4) NULL  ->  8.
--     Not touched: 10591 (order 2, Tone VI by the source, NULL here) and the
--     Glory 10594 ("in the same tone", VIII, NULL here). Neither had a header
--     in its text; they are outside this ticket.
--
-- The special melody "O all-glorious wonder" (10592) has no column in
-- stichera; it is recorded here and in the GL-049 handoff, so the strip loses
-- nothing the DB could have held.
--
-- Guards: each text UPDATE is keyed on id, commemoration, source, section,
-- order and the exact header at the start of the text (GLOB is case-
-- sensitive), and must change exactly one row. Each tone UPDATE is keyed on
-- id, commemoration, order and the tone it held before, and must change
-- exactly the counted rows. A final check requires that no sung text in
-- stichera or troparia still opens with an asterisked tone header. A second
-- application matches 0 rows and aborts the file.
--
-- Raphaela layer: this is a stichera edit. Re-run
-- scripts/menaion-ingest/raphaela-parish-build.js at merge (db-merge does it
-- when the corpus is present).
BEGIN;
CREATE TEMP TABLE _guard_lambertsen_tone_header (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- Text: strip the header and the one space after it.
UPDATE stichera SET text = substr(text, length('*In Tone II:* ') + 1)
 WHERE id = 9833 AND commemoration_id = 250 AND source = 'lambertsen'
   AND section = 'lordICall' AND "order" = 7
   AND text GLOB '[*]In Tone II:[*] The Lord said to His disciples:*';
INSERT INTO _guard_lambertsen_tone_header VALUES ('text 9833', 1, changes());

UPDATE stichera SET text = substr(text, length('*In Tone II:* ') + 1)
 WHERE id = 10408 AND commemoration_id = 2198 AND source = 'lambertsen'
   AND section = 'lordICall' AND "order" = 1
   AND text GLOB '[*]In Tone II:[*] O good one, thou intercedest*';
INSERT INTO _guard_lambertsen_tone_header VALUES ('text 10408', 1, changes());

UPDATE stichera SET text = substr(text, length('*In Tone IV:* ') + 1)
 WHERE id = 10410 AND commemoration_id = 2198 AND source = 'lambertsen'
   AND section = 'lordICall' AND "order" = 3
   AND text GLOB '[*]In Tone IV:[*] Rejoice, O all-pure Mother of God!*';
INSERT INTO _guard_lambertsen_tone_header VALUES ('text 10410', 1, changes());

UPDATE stichera SET text = substr(text, length('*In Tone VIII:* ') + 1)
 WHERE id = 10412 AND commemoration_id = 2198 AND source = 'lambertsen'
   AND section = 'lordICall' AND "order" = 5
   AND text GLOB '[*]In Tone VIII:[*] Rejoice, thou joy of the angels!*';
INSERT INTO _guard_lambertsen_tone_header VALUES ('text 10412', 1, changes());

-- The header here also names the special melody; it ends at ":* ".
UPDATE stichera SET text = substr(text, length('*In Tone VIII: Spec. Mel.: “O all-glorious wonder...”:* ') + 1)
 WHERE id = 10592 AND commemoration_id = 1946 AND source = 'lambertsen'
   AND section = 'lordICall' AND "order" = 3
   AND text GLOB '[*]In Tone VIII: Spec. Mel.: “O all-glorious wonder...”:[*] Having adorned thy soul*';
INSERT INTO _guard_lambertsen_tone_header VALUES ('text 10592', 1, changes());

-- Tone: what each header announced, on the stichera it governs.
UPDATE stichera SET tone = 2
 WHERE commemoration_id = 250 AND source = 'lambertsen' AND section = 'lordICall'
   AND ((id = 9833 AND "order" = 7) OR (id = 9834 AND "order" = 8))
   AND tone = 1;
INSERT INTO _guard_lambertsen_tone_header VALUES ('tone 250 7-8', 2, changes());

UPDATE stichera SET tone = 2
 WHERE commemoration_id = 2198 AND source = 'lambertsen' AND section = 'lordICall'
   AND ((id = 10408 AND "order" = 1) OR (id = 10409 AND "order" = 2))
   AND tone IS NULL;
INSERT INTO _guard_lambertsen_tone_header VALUES ('tone 2198 1-2', 2, changes());

UPDATE stichera SET tone = 4
 WHERE commemoration_id = 2198 AND source = 'lambertsen' AND section = 'lordICall'
   AND ((id = 10410 AND "order" = 3) OR (id = 10411 AND "order" = 4))
   AND tone IS NULL;
INSERT INTO _guard_lambertsen_tone_header VALUES ('tone 2198 3-4', 2, changes());

UPDATE stichera SET tone = 8
 WHERE commemoration_id = 2198 AND source = 'lambertsen' AND section = 'lordICall'
   AND ((id = 10412 AND "order" = 5) OR (id = 10413 AND "order" = 6)
     OR (id = 10414 AND "order" = 7) OR (id = 10415 AND "order" = 8))
   AND tone IS NULL;
INSERT INTO _guard_lambertsen_tone_header VALUES ('tone 2198 5-8', 4, changes());

UPDATE stichera SET tone = 8
 WHERE commemoration_id = 1946 AND source = 'lambertsen' AND section = 'lordICall'
   AND ((id = 10592 AND "order" = 3) OR (id = 10593 AND "order" = 4))
   AND tone IS NULL;
INSERT INTO _guard_lambertsen_tone_header VALUES ('tone 1946 3-4', 2, changes());

INSERT INTO _guard_lambertsen_tone_header
SELECT 'no header left', 0, count(*) FROM (
  SELECT text FROM stichera UNION ALL SELECT text FROM troparia
) WHERE text GLOB '[*][Ii]n Tone [IVX]*:*' OR text GLOB '[*][Ii]n the same tone*';

DROP TABLE _guard_lambertsen_tone_header;
COMMIT;
