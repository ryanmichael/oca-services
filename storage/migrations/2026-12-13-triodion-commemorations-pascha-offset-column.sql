-- commemorations.pascha_offset — the movable key a commemoration can carry.
--
-- `commemorations` is keyed by month-day only. A movable commemoration (a
-- Triodion or Pentecostarion day) scraped in the year it fell on some date was
-- stored on THAT date, so every later year served it there: 2027-03-21 (the
-- Sunday of Orthodoxy) sang the 4th Saturday of Lent's troparion, 2027-04-11
-- (St John Climacus) Holy Saturday's, and Monday 2027-03-01 the Sunday of
-- Orthodoxy's. The rows themselves are right — 2026 sang each on its own day.
-- What they lack is a key that moves with Pascha.
--
-- pascha_offset = days from Pascha (Pascha = 0, Lazarus Saturday = -8,
-- Pentecost = +49). NULL = a fixed-date commemoration, served on month-day.
-- A row that carries one is served on the day that lies that many days from
-- that year's Pascha, and on no other day; its month-day stays as the date it
-- fell on in the scrape year, for the month-day readers that pass no date.
-- See server-lib/sources/paschal-commemorations.js. The rows are keyed in
-- 2026-12-13-triodion-commemorations-pascha-offset-keys.sql.
BEGIN;
ALTER TABLE commemorations ADD COLUMN pascha_offset INTEGER;
CREATE INDEX idx_comm_pascha_offset ON commemorations (pascha_offset);
COMMIT;
