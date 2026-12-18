-- St Tikhon's service, stored in the MOVABLE key brightWeek.tuesday (GL-042).
--
-- What was wrong: St Tikhon of Moscow's repose (fixed, 04-07) fell on Holy
-- Tuesday in 2026 (Pascha April 12). The OCA moved his service to Bright
-- Tuesday, 2026-04-14, and that date's service texts (source files
-- 2026-0414-texts-tt.json / -yy.json) print Bright Tuesday and St Tikhon
-- together. The whole file was loaded into `blocks` under the movable key
-- `brightWeek.tuesday`, which is served every year on Bright Tuesday
-- (server-lib/sources/db-source.js; calendar/generators/bright-week.js reads
-- `brightWeek.tuesday.vespers.lordICall` for 6 stichera plus `.glory`). So
-- 2027-05-03 eve (content: Bright Tuesday 2027-05-04) sang 3 Resurrection
-- stichera, then 3 Tikhon stichera "from the Menaion, for St. Tikhon", and
-- Tikhon's doxastikon "Thou didst appear as a light, O God-bearing Father" at
-- the Glory. Base and Tyler both did. 2028-04-17 eve (Bright Tuesday 04-18)
-- did the same. The
-- movable-projection scan's `menaion-in-movable` bucket could not see it: the
-- scrape date (04-14) is not his month-day (04-07).
--
-- Evidence the rows are St Tikhon's: each is labelled "St. Tikhon" / "from the
-- Menaion, for St. Tikhon", names Tikhon in its text, or is a reading rubric
-- marked "(St. Tikhon)". The Vespers Aposticha also ends with a SECOND Glory/Now
-- pair, his troparion and a Resurrectional Dismissal Theotokion. That pair is
-- the troparia of his 2026 service, and no other Bright Week evening has it
-- (brightWeek.monday/.wednesday/.thursday/.saturday end on "Glory… now and
-- ever…" "This is the day of resurrection"). The generator already skips it
-- (it reads `aposticha.nows.0`), and it goes too. His own service is untouched:
-- commemoration "Repose of Saint Tikhon, Patriarch of Moscow, Enlightener of
-- North America" (04-07) keeps its `troparia` rows. This file changes `blocks`
-- only. That commemoration has NO `stichera` rows, so the deleted Lord I Call
-- stichera, the two doxastika ("Thou didst appear as a light", "I call upon
-- you, archpastors and pastors") and the kontakion "A gentle manner adorned
-- thee" have no other copy in the DB. They are kept in the ledger below for a
-- follow-up that gives 04-07 its own service.
--
-- Target shape: what the OCA prints for every Bright Week evening that has no
-- saint. Bright Monday (Tone 2), Wednesday (4), Thursday (5) and Saturday (8)
-- sing the Octoechos Resurrection stichera 1–6 of the day's tone on verses 6–1.
-- The 7th (the Resurrectional Doxastichon) goes at "Glory", and the Dogmatikon
-- at "now and ever". All four match variable-sources/octoechos.json
-- `toneN.saturday.vespers.lordICall` hymn for hymn. In 2026 Bright Tuesday
-- (Tone 3) kept Resurrection stichera 1–3 and gave slots 4–6 and the Glory to
-- St Tikhon. The rows that refill them are Tone 3 Resurrection stichera 4, 5
-- and 6 ("We bow down in worship before Thy precious Cross", "We praise the
-- Savior incarnate of the Virgin", "Christ descended to hell proclaiming the
-- glad tidings") and the Doxastichon ("Standing unworthily in Thy most pure
-- house"). They are copied, both pronouns, from the OCA service texts for
-- 2026-05-03 (source files 2026-0503-texts-tt/yy.json, liturgical key
-- pentecostarion.week.4.sunday, Vespers Lord I Call, block_order 8/10/12/14).
-- Those are the same edition: that file's stichera 1–3 are byte-identical to
-- brightWeek.tuesday's 1–3 in both pronouns. The new rows sit at Tikhon's old
-- block_orders. The stichera are labelled "for the Resurrection", like 1–3. The
-- Doxastichon has no label and position 'glory', like Bright Monday's Glory.
--
-- Rows: 26 out (13 per pronoun): Lord I Call 3 + Glory; Aposticha Tikhon Glory,
-- plus the closing Glory marker, troparion, Now marker and Dismissal
-- Theotokion; Liturgy troparion and kontakion; Epistle and Gospel rubrics. 8 in
-- (4 per pronoun). The deleted rows are kept, restorable, in
-- audit/brightweek-tuesday-tikhon-removed.json.
--
-- Not touched: the Liturgy Alleluia verses under brightWeek.tuesday
-- (Ps 131:8, 131:11a, 36:31). They name no saint, and the 2027 Liturgy does not
-- read them.
--
-- Guard: every step must change exactly the counted rows. A second application
-- finds no Tikhon rows and aborts the whole file.
BEGIN;
CREATE TEMP TABLE _guard_gl042_tikhon (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

DELETE FROM blocks
 WHERE liturgical_key = 'brightWeek.tuesday'
   AND date = '2026-04-14'
   AND pronoun IN ('tt', 'yy')
   AND (label LIKE '%Tikhon%' OR text LIKE '%Tikhon%');
INSERT INTO _guard_gl042_tikhon VALUES ('St Tikhon rows out of brightWeek.tuesday', 20, changes());

-- The 2026-only second Glory/Now pair that closed the Aposticha (its troparion,
-- block 16, went with the step above): Glory marker 15, Now marker 17,
-- Dismissal Theotokion 18.
DELETE FROM blocks
 WHERE liturgical_key = 'brightWeek.tuesday'
   AND date = '2026-04-14'
   AND pronoun IN ('tt', 'yy')
   AND service = 'vespers' AND section = 'aposticha'
   AND ((block_order = 15 AND type = 'glory_marker')
     OR (block_order = 17 AND type = 'now_marker')
     OR (block_order = 18 AND type = 'hymn' AND label = 'Resurrectional Dismissal Theotokion'));
INSERT INTO _guard_gl042_tikhon VALUES ('Aposticha 2026 troparia pair out', 6, changes());

-- Tone 3 Resurrection stichera 4–6 and the Doxastichon into Lord I Call.
INSERT INTO blocks (source_file_id, date, pronoun, liturgical_key, service, section,
                    block_order, type, tone, label, verse_number, verse_text, position,
                    attribution, text)
SELECT (SELECT DISTINCT t.source_file_id FROM blocks t
         WHERE t.liturgical_key = 'brightWeek.tuesday' AND t.date = '2026-04-14'
           AND t.pronoun = src.pronoun AND t.service = 'vespers' AND t.section = 'lordICall'),
       '2026-04-14', src.pronoun, 'brightWeek.tuesday', 'vespers', 'lordICall',
       src.block_order, 'hymn', 3,
       CASE WHEN src.block_order = 14 THEN NULL ELSE 'for the Resurrection' END,
       NULL, NULL,
       CASE WHEN src.block_order = 14 THEN 'glory' ELSE NULL END,
       NULL, src.text
  FROM blocks src
 WHERE src.liturgical_key = 'pentecostarion.week.4.sunday'
   AND src.date = '2026-05-03'
   AND src.pronoun IN ('tt', 'yy')
   AND src.service = 'vespers' AND src.section = 'lordICall'
   AND src.type = 'hymn' AND src.tone = 3 AND src.label = 'for the Resurrection'
   AND ((src.block_order = 8  AND src.text LIKE 'We bow down in worship before %precious Cross%')
     OR (src.block_order = 10 AND src.text LIKE 'We praise the Savior incarnate of the Virgin%')
     OR (src.block_order = 12 AND src.text LIKE 'Christ descended to hell proclaiming%')
     OR (src.block_order = 14 AND src.text LIKE 'Standing unworthily in %most pure house%'));
INSERT INTO _guard_gl042_tikhon VALUES ('Tone 3 stichera 4-6 + Doxastichon in', 8, changes());

-- Each pronoun's source file id resolved (no NULL source_file_id slipped in).
INSERT INTO _guard_gl042_tikhon
SELECT 'new rows have a source file', 0, COUNT(*) FROM blocks
 WHERE liturgical_key = 'brightWeek.tuesday' AND source_file_id IS NULL;

-- Lord I Call now holds 6 stichera "for the Resurrection" + 1 Glory per pronoun.
INSERT INTO _guard_gl042_tikhon
SELECT 'Lord I Call shape', 14, COUNT(*) FROM blocks
 WHERE liturgical_key = 'brightWeek.tuesday' AND date = '2026-04-14'
   AND pronoun IN ('tt', 'yy') AND service = 'vespers' AND section = 'lordICall'
   AND type = 'hymn' AND tone = 3
   AND (label = 'for the Resurrection' OR (block_order = 14 AND position = 'glory'));

DROP TABLE _guard_gl042_tikhon;
COMMIT;
