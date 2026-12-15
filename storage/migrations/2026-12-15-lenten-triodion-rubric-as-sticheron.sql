-- Lenten weekday Vespers: typikon rubric stored, and sung, as a sticheron.
-- GL-003.
--
-- What was wrong: the St Sergius Lenten Triodion scrape (source_files
-- stSergius-triod-NN.pdf-tt / -yy, blocks.liturgical_key 'lent.week.N.<dow>')
-- typed the book's rubric lines as `hymn`. db-source.js feeds every `hymn` row
-- of a section into the sung slots, so the choir sheet printed the rubric as a
-- sticheron. Example, 2027-03-25 evening (Friday, 2nd week of Lent), Lord I
-- Call:
--   V. (2) … "the Tone of the week, and 4 Stichera from the Menaion (Repeating
--            the first)"
--   V. (1) … "Both now ..., Dogmatic Theotokion, in the Tone of the week."
-- The same rows feed the Presanctified Liturgy's Vespers. `audit:date` passed
-- all of it: the drift guard's rubric-bleed check reads `stichera` and
-- `troparia`, never `blocks`.
--
-- Two shapes, both from the same scrape:
--
-- 1. The WHOLE row is rubric. Re-typed `rubric`. transformSectionBlocks()
--    skips every non-`hymn` row, so it leaves the sung slots, and the row is
--    kept as what it is. Rows (each has a tt and a yy copy):
--      lent.week.1.friday    #2  "the Tone of the week. Then four Stichera to
--                                 St. Theodore the Recruit:"
--      lent.week.2.friday    #2  "the Tone of the week, and 4 Stichera from the
--                                 Menaion (Repeating the first)"
--      lent.week.2.friday    #3  "Both now ..., Dogmatic Theotokion, in the
--                                 Tone of the week."
--      lent.week.3.friday    #2  "the Tone of the week, and 4 Stichera to the
--                                 saint of the day from the Menaion (Repeating
--                                 the first)"
--      lent.week.3.friday    #3  "Both now ..., Dogmatic Theotokion, …"
--      lent.week.4.friday    #2  as week 2 #2
--      lent.week.4.friday    #3  "Both now ..., Dogmatic Theotokion, …"
--      lent.week.4.tuesday   #6  "“O joyous Light ...”:"
--      lent.week.5.wednesday #0  "(beginning at the following verse of the
--                                 Psalm “Set O Lord a watch ...” )"
--      lent.week.5.wednesday #5  "By Joseph in Tone VIII:"
--      lent.week.5.wednesday #8  "By Theodore in Tone VIII:"
--      lent.week.5.wednesday #10 "By Simeon the translator in Tone IV:"
--    = 12 rows x 2 pronouns = 24.
--
-- 2. A rubric HEADER glued to the front of a real sticheron. The header is
--    stripped and the hymn kept. Where the header names the hymn's tone, that
--    tone goes into the `tone` column, so the information the header carried is
--    not lost. Several stored tones contradicted their own header (week 2
--    Wednesday #1 was stored Tone 8 under "Two more by Joseph, in Tone III").
--      key                    #   header stripped                         tone
--      lent.week.2.tuesday    0   "These 3 Stichera from the Triodion, two
--                                  by Joseph, in Tone I:"                   NULL -> 1
--      lent.week.3.tuesday    0   "These 3 Stichera from the Triodion, two
--                                  by Joseph, in Tone III:"                 NULL -> 3
--      lent.week.4.tuesday    0   "By Joseph, in Tone VI:"                  NULL -> 6
--      lent.week.4.tuesday    2   "Tone I:"                                 NULL -> 1
--      lent.week.4.tuesday    3   "Tone IV:"                                NULL -> 4
--      lent.week.2.wednesday  1   "Two more by Joseph, in Tone III:"        8 -> 3
--      lent.week.3.wednesday  1   "Two more by Joseph, in Tone VI:"         4 -> 6
--      lent.week.4.wednesday  1   "Tone V:"                                 4 -> 5
--      lent.week.4.wednesday  3   "To the Martyrs, in Tone V:"              4 -> 5
--      lent.week.4.wednesday  4   "To the Cross in Tone I:"                 4 -> 1
--      lent.week.4.wednesday  6   "In Tone VII:"                            4 -> 7
--      lent.week.5.wednesday  34  "Both now ..., Theotokion:"               (unchanged)
--    = 12 rows x 2 pronouns = 24. Only the header row takes the header's tone;
--    a header that covers two hymns ("Two more by Joseph") does not re-tone
--    the second one. That needs the book.
--
-- No hymn text is authored here: rows are re-typed, or a leading rubric is cut
-- off. The full original text of every row is in the committed oca.db before
-- this file.
--
-- NOT fixed here (a different defect, listed in the GL-003 handoff): week 5
-- Wednesday's Lord I Call interleaves Psalm 140/141 verse fragments with the
-- stichera across 33 rows ("the Lord have I made supplication.", "before Him
-- will I declare / Of the holy martyrs, in Tone VIII: …"), and the Tuesday
-- Aposticha rows begin with the end of their psalm verse ("heaven. Behold, as
-- the eyes of servants …").
--
-- Guard: every statement must change exactly the stated number of rows. A
-- second application finds no `hymn` row with the rubric text and aborts.
BEGIN;
CREATE TEMP TABLE _guard_lenten_rubric (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- 1. Whole-row rubric -> type 'rubric'.
UPDATE blocks
   SET type = 'rubric'
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn'
   AND pronoun IN ('tt', 'yy')
   AND (   (liturgical_key = 'lent.week.1.friday' AND block_order = 2
            AND text = 'the Tone of the week. Then four Stichera to St. Theodore the Recruit:')
        OR (liturgical_key IN ('lent.week.2.friday', 'lent.week.4.friday') AND block_order = 2
            AND text LIKE 'the Tone of the week, and 4 Stichera from the Menaion (Repeating the%first)')
        OR (liturgical_key = 'lent.week.3.friday' AND block_order = 2
            AND text LIKE 'the Tone of the week, and 4 Stichera to the saint of the day from the%Menaion (Repeating the first)')
        OR (liturgical_key IN ('lent.week.2.friday', 'lent.week.3.friday', 'lent.week.4.friday') AND block_order = 3
            AND text = 'Both now ..., Dogmatic Theotokion, in the Tone of the week.')
        OR (liturgical_key = 'lent.week.4.tuesday' AND block_order = 6
            AND text = '“O joyous Light ...”:')
        OR (liturgical_key = 'lent.week.5.wednesday' AND block_order = 0
            AND text LIKE '(beginning at the following verse of the Psalm “Set O Lord a watch ...” )')
        OR (liturgical_key = 'lent.week.5.wednesday' AND block_order = 5
            AND text = 'By Joseph in Tone VIII:')
        OR (liturgical_key = 'lent.week.5.wednesday' AND block_order = 8
            AND text = 'By Theodore in Tone VIII:')
        OR (liturgical_key = 'lent.week.5.wednesday' AND block_order = 10
            AND text = 'By Simeon the translator in Tone IV:'));
INSERT INTO _guard_lenten_rubric VALUES ('whole-row rubric re-typed', 24, changes());

-- 2. Leading rubric header stripped; the header's tone kept in `tone`.
--    ltrim drops the space or newline that followed the header.
UPDATE blocks
   SET text = ltrim(substr(text, length('These 3 Stichera from the Triodion, two by Joseph, in Tone I:') + 1), ' ' || char(10) || char(13)),
       tone = 1
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.2.tuesday' AND block_order = 0
   AND substr(text, 1, length('These 3 Stichera from the Triodion, two by Joseph, in Tone I:'))
       = 'These 3 Stichera from the Triodion, two by Joseph, in Tone I:';
INSERT INTO _guard_lenten_rubric VALUES ('wk2 tue #0', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('These 3 Stichera from the Triodion, two by Joseph, in Tone III:') + 1), ' ' || char(10) || char(13)),
       tone = 3
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.3.tuesday' AND block_order = 0
   AND substr(text, 1, length('These 3 Stichera from the Triodion, two by Joseph, in Tone III:'))
       = 'These 3 Stichera from the Triodion, two by Joseph, in Tone III:';
INSERT INTO _guard_lenten_rubric VALUES ('wk3 tue #0', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('By Joseph, in Tone VI:') + 1), ' ' || char(10) || char(13)),
       tone = 6
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.4.tuesday' AND block_order = 0
   AND substr(text, 1, length('By Joseph, in Tone VI:')) = 'By Joseph, in Tone VI:';
INSERT INTO _guard_lenten_rubric VALUES ('wk4 tue #0', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('Tone I:') + 1), ' ' || char(10) || char(13)),
       tone = 1
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.4.tuesday' AND block_order = 2
   AND substr(text, 1, length('Tone I:')) = 'Tone I:';
INSERT INTO _guard_lenten_rubric VALUES ('wk4 tue #2', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('Tone IV:') + 1), ' ' || char(10) || char(13)),
       tone = 4
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.4.tuesday' AND block_order = 3
   AND substr(text, 1, length('Tone IV:')) = 'Tone IV:';
INSERT INTO _guard_lenten_rubric VALUES ('wk4 tue #3', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('Two more by Joseph, in Tone III:') + 1), ' ' || char(10) || char(13)),
       tone = 3
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.2.wednesday' AND block_order = 1
   AND substr(text, 1, length('Two more by Joseph, in Tone III:')) = 'Two more by Joseph, in Tone III:';
INSERT INTO _guard_lenten_rubric VALUES ('wk2 wed #1', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('Two more by Joseph, in Tone VI:') + 1), ' ' || char(10) || char(13)),
       tone = 6
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.3.wednesday' AND block_order = 1
   AND substr(text, 1, length('Two more by Joseph, in Tone VI:')) = 'Two more by Joseph, in Tone VI:';
INSERT INTO _guard_lenten_rubric VALUES ('wk3 wed #1', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('Tone V:') + 1), ' ' || char(10) || char(13)),
       tone = 5
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.4.wednesday' AND block_order = 1
   AND substr(text, 1, length('Tone V:')) = 'Tone V:';
INSERT INTO _guard_lenten_rubric VALUES ('wk4 wed #1', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('To the Martyrs, in Tone V:') + 1), ' ' || char(10) || char(13)),
       tone = 5
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.4.wednesday' AND block_order = 3
   AND substr(text, 1, length('To the Martyrs, in Tone V:')) = 'To the Martyrs, in Tone V:';
INSERT INTO _guard_lenten_rubric VALUES ('wk4 wed #3', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('To the Cross in Tone I:') + 1), ' ' || char(10) || char(13)),
       tone = 1
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.4.wednesday' AND block_order = 4
   AND substr(text, 1, length('To the Cross in Tone I:')) = 'To the Cross in Tone I:';
INSERT INTO _guard_lenten_rubric VALUES ('wk4 wed #4', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('In Tone VII:') + 1), ' ' || char(10) || char(13)),
       tone = 7
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.4.wednesday' AND block_order = 6
   AND substr(text, 1, length('In Tone VII:')) = 'In Tone VII:';
INSERT INTO _guard_lenten_rubric VALUES ('wk4 wed #6', 2, changes());

UPDATE blocks
   SET text = ltrim(substr(text, length('Both now ..., Theotokion:') + 1), ' ' || char(10) || char(13))
 WHERE service = 'vespers' AND section = 'lordICall' AND type = 'hymn' AND pronoun IN ('tt', 'yy')
   AND liturgical_key = 'lent.week.5.wednesday' AND block_order = 34
   AND substr(text, 1, length('Both now ..., Theotokion:')) = 'Both now ..., Theotokion:';
INSERT INTO _guard_lenten_rubric VALUES ('wk5 wed #34', 2, changes());

DROP TABLE _guard_lenten_rubric;
COMMIT;
