-- 9-02, comm 1790 (Saint John the Faster, Patriarch of Constantinople): his three
-- Lord-I-Call stichera carry Martyr Mamas' label, "the holy martyr" (the same
-- St Sergius scrape bleed as 7-22, 8-21 and 9-19). Each addresses him by name:
--   9048 "O most honored father John, * withdrawing from the tumultuous…"
--   9049 "O most honored father John, * honorably adorned with vestments…"
--   9050 "O all-wise father John, * becoming godly…"
--
-- VISIBLE when 9-02 is a Sunday (2029, 2035, …): Saturday Great Vespers sings
-- 3 of Mamas' stichera and these 3 in one merged slot, and all six print as
-- "Martyr Mamas of Caesarea in Cappadocia". The row label "the holy martyr"
-- shares "martyr" with the slot title, so preferRowLabel takes it for Mamas'.
-- On weekday eves John's stichera are not sung, so 2026–2028 are unchanged.
--
-- Target label "the holy hierarch John", in the named-descriptor form the table
-- already uses ("the venerable Melania", "the venerable George"). Against the
-- Mamas slot it prints itself; in a slot of John's own it shares "john" with his
-- title, so the full title prints.
BEGIN;

-- Each UPDATE must hit exactly one row, or the whole file aborts (see
-- 2026-12-13-afterfeast-0821-0919-label-bleed.sql for why).
CREATE TEMP TABLE _one_row (n INTEGER CHECK (n = 1));

UPDATE stichera SET label = 'the holy hierarch John'
 WHERE id = 9048 AND commemoration_id = 1790 AND section = 'lordICall' AND "order" = 1
   AND label = 'the holy martyr' AND text LIKE 'O most honored father John, * withdrawing%';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera SET label = 'the holy hierarch John'
 WHERE id = 9049 AND commemoration_id = 1790 AND section = 'lordICall' AND "order" = 2
   AND label = 'the holy martyr' AND text LIKE 'O most honored father John, * honorably%';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera SET label = 'the holy hierarch John'
 WHERE id = 9050 AND commemoration_id = 1790 AND section = 'lordICall' AND "order" = 3
   AND label = 'the holy martyr' AND text LIKE 'O all-wise father John, * becoming godly%';
INSERT INTO _one_row VALUES (changes());

DROP TABLE _one_row;

COMMIT;
