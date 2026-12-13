-- Key the movable commemorations stored on a FIXED month-day by their distance
-- from Pascha (column added by 2026-12-13-triodion-commemorations-pascha-offset-column.sql).
--
-- Evidence. Each row below sits on the date its day fell on in 2026 (Pascha
-- 2026-04-12): the offset is that date minus Pascha, and gen-checked against
-- calculatePascha(2026) for every row. Each is the lowest id on its date and
-- the 2026 render makes it the day's principal (vespers + liturgy, before set
-- 2026-12-13). Its troparia/kontakia are that movable day's own; the Liturgy
-- takes the day's troparia ONLY from this table, so deleting a row would strip
-- the day in every year — what the 12-03 delete of Lazarus Saturday (comm 668)
-- did to both 2026-04-04 and 2027-04-24. So every row is MOVED, none deleted.
--
-- What each one rendered in 2027 before this file (before set, /api/service +
-- /api/matins + /api/liturgy on :3800): on its 2026 month-day — e.g. 03-01
-- (a Monday in 2027) sang the Sunday of Orthodoxy's troparion, 03-21 (the
-- Sunday of Orthodoxy) the 4th Saturday's, 04-11 (Climacus) Holy Saturday's —
-- and on its real 2027 day nothing of its own.
--
-- Stichera on several rows were scraped from ANOTHER year's date (source_date
-- below; 2024-04-07 was the Sunday of the Cross, not Holy Tuesday). That is the
-- stichera-projection class (audit:movable-projection), not fixed here: keying
-- the row carries what 2026 sang onto the right 2027 day, no more.
--
-- Not keyed: 679 "The Life Giving Fountain of the Mother of God" on 4-4. Its
-- kontakion is Bright Friday's, but 4-4 is never Bright Friday (Bright Friday
-- runs 04-09..05-13 for every Pascha 1900-2099): a fixed icon commemoration.
-- 1450 / 2095 (Fathers of the Six / Seventh Councils) and 2521 / 2565 are
-- movable by a Sunday WINDOW, not by Pascha: movable-commemorations.js.
--
-- Guard: every UPDATE must change exactly one row (CHECK on changes()); a
-- title that drifted or a second application aborts and rolls back the file.
--
--     id  stored  off  2027   st/tr source_date            title
--    244  2-1    -70  02-21  11/1  -                      Sunday of the Publican and the Pharisee Beginning of the Len
--    296  2-8    -63  02-28  13/1  -                      Sunday of the Prodigal Son
--    340  2-14   -57  03-06  11/2  2026-02-14             Memorial Saturday of Meatfare
--    348  2-15   -56  03-07   6/1  -                      Sunday of Meatfare of the Last Judgment
--    390  2-21   -50  03-13   9/2  2026-02-21             Saturday of Cheesefare Commemoration of all our God-bearing 
--    398  2-22   -49  03-14   6/1  -                      Sunday of Cheesefare: Expulsion of Adam from Paradise
--    433  2-28   -43  03-20   8/2  2025-02-28             1st Saturday of Great Lent: The Miracle of the Boiled Wheat
--    445  3-1    -42  03-21   7/2  2026-03-01             1st Sunday of Great Lent: Sunday of Orthodoxy
--    491  3-7    -36  03-27   5/2  -                      2nd Saturday of Great Lent: Memorial Saturday
--    497  3-8    -35  03-28   5/2  2024-03-08             2nd Sunday of Great Lent: St Gregory Palamas
--    534  3-14   -29  04-03   9/2  2024-03-14             3rd Saturday of Great Lent: Memorial Saturday
--    540  3-15   -28  04-04   8/2  2024-03-15             3rd Sunday of Great Lent: Veneration of the Cross
--    575  3-21   -22  04-10   8/2  2024-03-21             4th Saturday of Great Lent: Memorial Saturday
--    581  3-22   -21  04-11   6/2  2026-03-22             4th Sunday of Great Lent: St John Climacus (of the Ladder)
--    613  3-28   -15  04-17   8/2  2024-03-28             5th Saturday of Great Lent: of the Akathist to the Theotokos
--    621  3-29   -14  04-18   6/2  2026-03-29             5th Sunday of Great Lent: St Mary of Egypt
--    681  4-5     -7  04-25   0/2  -                      Entry of Our Lord into Jerusalem (Palm Sunday)
--    694  4-6     -6  04-26   6/2  2025-04-06             Great and Holy Monday
--    702  4-7     -5  04-27  11/2  2024-04-07             Great and Holy Tuesday
--    709  4-8     -4  04-28  12/2  2024-04-08             Great and Holy Wednesday
--    716  4-9     -3  04-29   2/2  -                      Great and Holy Thursday
--    722  4-10    -2  04-30   9/2  2026-04-10,2025-04-10  Great and Holy Friday
--    727  4-11    -1  05-01   9/2  2024-04-11             Great and Holy Saturday
--    735  4-12     0  05-02   5/2  -                      HOLY PASCHA: The Resurrection of Our Lord
--    749  4-14     2  05-04   6/2  2024-04-14             Bright Tuesday
--    768  4-17     5  05-07   8/1  -                      Bright Friday: The Life Giving Fountain of the Mother of God
--    777  4-18     6  05-08  12/2  2025-04-18,2024-04-18  Bright Saturday
--    785  4-19     7  05-09  12/2  2026-04-19,2024-04-19  Antipascha: Saint Thomas Sunday
--    840  4-26    14  05-16   5/2  -                      Sunday of the Holy Myrrhbearing Women with the Noble Joseph
--    884  5-3     21  05-23   8/2  2024-05-03,2025-05-03  Sunday of the Paralytic
--    904  5-6     24  05-26   0/2  -                      Midfeast of Pentecost
--    928  5-10    28  05-30   8/1  -                      Sunday of the Samaritan Woman
--    997  5-17    35  06-06   4/1  -                      Sunday of the Blind Man
--   1025  5-21    39  06-10  11/2  2024-05-21             The Ascension of our Lord
--   1040  5-24    42  06-13   0/2  -                      Commemoration of the Holy Fathers of the First Ecumenical Co
--   1081  5-30    48  06-19   7/2  -                      Memorial Saturday
--   1083  5-31    49  06-20   9/2  -                      Holy Pentecost
--   1090  6-1     50  06-21   0/2  -                      Postfeast of Pentecost — Day of the Holy Spirit
--   1095  6-2     51  06-22  12/2  2024-06-02             Postfeast of Pentecost — 3rd Day of the Trinity
--   1135  6-7     56  06-27  11/2  2025-06-07             Synaxis of All Saints
BEGIN;
CREATE TEMP TABLE _guard_pascha_keys (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

UPDATE commemorations SET pascha_offset = -70
 WHERE id = 244 AND month = 2 AND day = 1 AND pascha_offset IS NULL
   AND title = 'Sunday of the Publican and the Pharisee Beginning of the Lenten Triodion';
INSERT INTO _guard_pascha_keys VALUES ('244 Sunday of the Publican and the Pharisee ', 1, changes());

UPDATE commemorations SET pascha_offset = -63
 WHERE id = 296 AND month = 2 AND day = 8 AND pascha_offset IS NULL
   AND title = 'Sunday of the Prodigal Son';
INSERT INTO _guard_pascha_keys VALUES ('296 Sunday of the Prodigal Son', 1, changes());

UPDATE commemorations SET pascha_offset = -57
 WHERE id = 340 AND month = 2 AND day = 14 AND pascha_offset IS NULL
   AND title = 'Memorial Saturday of Meatfare';
INSERT INTO _guard_pascha_keys VALUES ('340 Memorial Saturday of Meatfare', 1, changes());

UPDATE commemorations SET pascha_offset = -56
 WHERE id = 348 AND month = 2 AND day = 15 AND pascha_offset IS NULL
   AND title = 'Sunday of Meatfare of the Last Judgment';
INSERT INTO _guard_pascha_keys VALUES ('348 Sunday of Meatfare of the Last Judgment', 1, changes());

UPDATE commemorations SET pascha_offset = -50
 WHERE id = 390 AND month = 2 AND day = 21 AND pascha_offset IS NULL
   AND title = 'Saturday of Cheesefare Commemoration of all our God-bearing Fathers and Mothers who shone forth in asceticism';
INSERT INTO _guard_pascha_keys VALUES ('390 Saturday of Cheesefare Commemoration of ', 1, changes());

UPDATE commemorations SET pascha_offset = -49
 WHERE id = 398 AND month = 2 AND day = 22 AND pascha_offset IS NULL
   AND title = 'Sunday of Cheesefare: Expulsion of Adam from Paradise';
INSERT INTO _guard_pascha_keys VALUES ('398 Sunday of Cheesefare: Expulsion of Adam ', 1, changes());

UPDATE commemorations SET pascha_offset = -43
 WHERE id = 433 AND month = 2 AND day = 28 AND pascha_offset IS NULL
   AND title = '1st Saturday of Great Lent: The Miracle of the Boiled Wheat';
INSERT INTO _guard_pascha_keys VALUES ('433 1st Saturday of Great Lent: The Miracle ', 1, changes());

UPDATE commemorations SET pascha_offset = -42
 WHERE id = 445 AND month = 3 AND day = 1 AND pascha_offset IS NULL
   AND title = '1st Sunday of Great Lent: Sunday of Orthodoxy';
INSERT INTO _guard_pascha_keys VALUES ('445 1st Sunday of Great Lent: Sunday of Orth', 1, changes());

UPDATE commemorations SET pascha_offset = -36
 WHERE id = 491 AND month = 3 AND day = 7 AND pascha_offset IS NULL
   AND title = '2nd Saturday of Great Lent: Memorial Saturday';
INSERT INTO _guard_pascha_keys VALUES ('491 2nd Saturday of Great Lent: Memorial Sat', 1, changes());

UPDATE commemorations SET pascha_offset = -35
 WHERE id = 497 AND month = 3 AND day = 8 AND pascha_offset IS NULL
   AND title = '2nd Sunday of Great Lent: St Gregory Palamas';
INSERT INTO _guard_pascha_keys VALUES ('497 2nd Sunday of Great Lent: St Gregory Pal', 1, changes());

UPDATE commemorations SET pascha_offset = -29
 WHERE id = 534 AND month = 3 AND day = 14 AND pascha_offset IS NULL
   AND title = '3rd Saturday of Great Lent: Memorial Saturday';
INSERT INTO _guard_pascha_keys VALUES ('534 3rd Saturday of Great Lent: Memorial Sat', 1, changes());

UPDATE commemorations SET pascha_offset = -28
 WHERE id = 540 AND month = 3 AND day = 15 AND pascha_offset IS NULL
   AND title = '3rd Sunday of Great Lent: Veneration of the Cross';
INSERT INTO _guard_pascha_keys VALUES ('540 3rd Sunday of Great Lent: Veneration of ', 1, changes());

UPDATE commemorations SET pascha_offset = -22
 WHERE id = 575 AND month = 3 AND day = 21 AND pascha_offset IS NULL
   AND title = '4th Saturday of Great Lent: Memorial Saturday';
INSERT INTO _guard_pascha_keys VALUES ('575 4th Saturday of Great Lent: Memorial Sat', 1, changes());

UPDATE commemorations SET pascha_offset = -21
 WHERE id = 581 AND month = 3 AND day = 22 AND pascha_offset IS NULL
   AND title = '4th Sunday of Great Lent: St John Climacus (of the Ladder)';
INSERT INTO _guard_pascha_keys VALUES ('581 4th Sunday of Great Lent: St John Climac', 1, changes());

UPDATE commemorations SET pascha_offset = -15
 WHERE id = 613 AND month = 3 AND day = 28 AND pascha_offset IS NULL
   AND title = '5th Saturday of Great Lent: of the Akathist to the Theotokos';
INSERT INTO _guard_pascha_keys VALUES ('613 5th Saturday of Great Lent: of the Akath', 1, changes());

UPDATE commemorations SET pascha_offset = -14
 WHERE id = 621 AND month = 3 AND day = 29 AND pascha_offset IS NULL
   AND title = '5th Sunday of Great Lent: St Mary of Egypt';
INSERT INTO _guard_pascha_keys VALUES ('621 5th Sunday of Great Lent: St Mary of Egy', 1, changes());

UPDATE commemorations SET pascha_offset = -7
 WHERE id = 681 AND month = 4 AND day = 5 AND pascha_offset IS NULL
   AND title = 'Entry of Our Lord into Jerusalem (Palm Sunday)';
INSERT INTO _guard_pascha_keys VALUES ('681 Entry of Our Lord into Jerusalem (Palm S', 1, changes());

UPDATE commemorations SET pascha_offset = -6
 WHERE id = 694 AND month = 4 AND day = 6 AND pascha_offset IS NULL
   AND title = 'Great and Holy Monday';
INSERT INTO _guard_pascha_keys VALUES ('694 Great and Holy Monday', 1, changes());

UPDATE commemorations SET pascha_offset = -5
 WHERE id = 702 AND month = 4 AND day = 7 AND pascha_offset IS NULL
   AND title = 'Great and Holy Tuesday';
INSERT INTO _guard_pascha_keys VALUES ('702 Great and Holy Tuesday', 1, changes());

UPDATE commemorations SET pascha_offset = -4
 WHERE id = 709 AND month = 4 AND day = 8 AND pascha_offset IS NULL
   AND title = 'Great and Holy Wednesday';
INSERT INTO _guard_pascha_keys VALUES ('709 Great and Holy Wednesday', 1, changes());

UPDATE commemorations SET pascha_offset = -3
 WHERE id = 716 AND month = 4 AND day = 9 AND pascha_offset IS NULL
   AND title = 'Great and Holy Thursday';
INSERT INTO _guard_pascha_keys VALUES ('716 Great and Holy Thursday', 1, changes());

UPDATE commemorations SET pascha_offset = -2
 WHERE id = 722 AND month = 4 AND day = 10 AND pascha_offset IS NULL
   AND title = 'Great and Holy Friday';
INSERT INTO _guard_pascha_keys VALUES ('722 Great and Holy Friday', 1, changes());

UPDATE commemorations SET pascha_offset = -1
 WHERE id = 727 AND month = 4 AND day = 11 AND pascha_offset IS NULL
   AND title = 'Great and Holy Saturday';
INSERT INTO _guard_pascha_keys VALUES ('727 Great and Holy Saturday', 1, changes());

UPDATE commemorations SET pascha_offset = 0
 WHERE id = 735 AND month = 4 AND day = 12 AND pascha_offset IS NULL
   AND title = 'HOLY PASCHA: The Resurrection of Our Lord';
INSERT INTO _guard_pascha_keys VALUES ('735 HOLY PASCHA: The Resurrection of Our Lor', 1, changes());

UPDATE commemorations SET pascha_offset = 2
 WHERE id = 749 AND month = 4 AND day = 14 AND pascha_offset IS NULL
   AND title = 'Bright Tuesday';
INSERT INTO _guard_pascha_keys VALUES ('749 Bright Tuesday', 1, changes());

UPDATE commemorations SET pascha_offset = 5
 WHERE id = 768 AND month = 4 AND day = 17 AND pascha_offset IS NULL
   AND title = 'Bright Friday: The Life Giving Fountain of the Mother of God';
INSERT INTO _guard_pascha_keys VALUES ('768 Bright Friday: The Life Giving Fountain ', 1, changes());

UPDATE commemorations SET pascha_offset = 6
 WHERE id = 777 AND month = 4 AND day = 18 AND pascha_offset IS NULL
   AND title = 'Bright Saturday';
INSERT INTO _guard_pascha_keys VALUES ('777 Bright Saturday', 1, changes());

UPDATE commemorations SET pascha_offset = 7
 WHERE id = 785 AND month = 4 AND day = 19 AND pascha_offset IS NULL
   AND title = 'Antipascha: Saint Thomas Sunday';
INSERT INTO _guard_pascha_keys VALUES ('785 Antipascha: Saint Thomas Sunday', 1, changes());

UPDATE commemorations SET pascha_offset = 14
 WHERE id = 840 AND month = 4 AND day = 26 AND pascha_offset IS NULL
   AND title = 'Sunday of the Holy Myrrhbearing Women with the Noble Joseph';
INSERT INTO _guard_pascha_keys VALUES ('840 Sunday of the Holy Myrrhbearing Women wi', 1, changes());

UPDATE commemorations SET pascha_offset = 21
 WHERE id = 884 AND month = 5 AND day = 3 AND pascha_offset IS NULL
   AND title = 'Sunday of the Paralytic';
INSERT INTO _guard_pascha_keys VALUES ('884 Sunday of the Paralytic', 1, changes());

UPDATE commemorations SET pascha_offset = 24
 WHERE id = 904 AND month = 5 AND day = 6 AND pascha_offset IS NULL
   AND title = 'Midfeast of Pentecost';
INSERT INTO _guard_pascha_keys VALUES ('904 Midfeast of Pentecost', 1, changes());

UPDATE commemorations SET pascha_offset = 28
 WHERE id = 928 AND month = 5 AND day = 10 AND pascha_offset IS NULL
   AND title = 'Sunday of the Samaritan Woman';
INSERT INTO _guard_pascha_keys VALUES ('928 Sunday of the Samaritan Woman', 1, changes());

UPDATE commemorations SET pascha_offset = 35
 WHERE id = 997 AND month = 5 AND day = 17 AND pascha_offset IS NULL
   AND title = 'Sunday of the Blind Man';
INSERT INTO _guard_pascha_keys VALUES ('997 Sunday of the Blind Man', 1, changes());

UPDATE commemorations SET pascha_offset = 39
 WHERE id = 1025 AND month = 5 AND day = 21 AND pascha_offset IS NULL
   AND title = 'The Ascension of our Lord';
INSERT INTO _guard_pascha_keys VALUES ('1025 The Ascension of our Lord', 1, changes());

UPDATE commemorations SET pascha_offset = 42
 WHERE id = 1040 AND month = 5 AND day = 24 AND pascha_offset IS NULL
   AND title = 'Commemoration of the Holy Fathers of the First Ecumenical Council';
INSERT INTO _guard_pascha_keys VALUES ('1040 Commemoration of the Holy Fathers of the', 1, changes());

UPDATE commemorations SET pascha_offset = 48
 WHERE id = 1081 AND month = 5 AND day = 30 AND pascha_offset IS NULL
   AND title = 'Memorial Saturday';
INSERT INTO _guard_pascha_keys VALUES ('1081 Memorial Saturday', 1, changes());

UPDATE commemorations SET pascha_offset = 49
 WHERE id = 1083 AND month = 5 AND day = 31 AND pascha_offset IS NULL
   AND title = 'Holy Pentecost';
INSERT INTO _guard_pascha_keys VALUES ('1083 Holy Pentecost', 1, changes());

UPDATE commemorations SET pascha_offset = 50
 WHERE id = 1090 AND month = 6 AND day = 1 AND pascha_offset IS NULL
   AND title = 'Postfeast of Pentecost — Day of the Holy Spirit';
INSERT INTO _guard_pascha_keys VALUES ('1090 Postfeast of Pentecost — Day of the Holy', 1, changes());

UPDATE commemorations SET pascha_offset = 51
 WHERE id = 1095 AND month = 6 AND day = 2 AND pascha_offset IS NULL
   AND title = 'Postfeast of Pentecost — 3rd Day of the Trinity';
INSERT INTO _guard_pascha_keys VALUES ('1095 Postfeast of Pentecost — 3rd Day of the ', 1, changes());

UPDATE commemorations SET pascha_offset = 56
 WHERE id = 1135 AND month = 6 AND day = 7 AND pascha_offset IS NULL
   AND title = 'Synaxis of All Saints';
INSERT INTO _guard_pascha_keys VALUES ('1135 Synaxis of All Saints', 1, changes());

DROP TABLE _guard_pascha_keys;
COMMIT;
