-- Pentecostarion hymns stored as three fixed saints' own stichera (GL-135).
-- The movable-on-fixed mis-key class: the 2024 OCA Menaion pages for 06-23,
-- 06-24 and 06-29 were scraped in Pentecost week (Pentecost 2024 = 06-23,
-- leavetaking 06-29). Each page printed the Pentecostarion's hymns beside the
-- saint's, and the scraper stored every hymn on the page as the saint's own
-- Lord I Call / Aposticha row (source 'oca-menaion'). They then sang every
-- year on the fixed date, whatever the Paschal cycle. The same pages also
-- stored the saints' troparia, kontakia, a Liturgy prokeimenon and the
-- Vespers reading references as Aposticha / Lord I Call rows (the GL-038 /
-- GL-046 / GL-052 scraper bleed).
--
-- Evidence (main checkout, reference/scrape/; each hymn's book is printed in
-- the scrape beside it):
--   2024-06-23.docx  "SUNDAY, JUNE 23 / Holy Pentecost". Agrippina is not
--     printed anywhere on the page. All 16 rows of comm 1262 are Pentecost:
--     LIC idiomela "(from the Pentecostarion)", the Litya stichera, the
--     Glory/Now by Leo the Master, the Aposticha, the Matins canon heirmoi
--     (Cosmas, John of Damascus), both exapostilaria, the Praises idiomelon.
--   2024-06-24.docx  "Day of the Holy Spirit / Nativity of ... John".
--     LIC: 3 Pentecostarion idiomela (Tone 4, first repeated), then "for St.
--     John": John the Monk x2, Anatolius (not stored), Andrew of Crete;
--     Glory Byzantius (St. John); Now "O heavenly King" (from the
--     Pentecostarion). Aposticha: 3 Pentecostarion stichera, Glory Cassia (St.
--     John), Now Leo the Master (from the Pentecostarion). "O Prophet and
--     Forerunner" is printed only as the Tone 4 Troparion (St. John); "Today
--     the formerly barren woman" only as the Tone 3 Kontakion (St. John);
--     "Blessed art Thou, O Christ our God" as the Tone 8 Troparion (Feast).
--   2024-06-29.docx  "Leavetaking of Pentecost / ... Peter and Paul".
--     LIC: 6 Pentecostarion idiomela, then 3 Automela of the Apostles (Andrew
--     Pyrrhus, Tone 2, first repeated), Glory John the Monk (Apostles), Now
--     Leo the Master (from the Pentecostarion). "Readings (Apostles) 1 Peter
--     ..." follow. Aposticha: Pentecostarion stichera, Glory Ephrem of Karia
--     (Apostles), Now "The arrogance of building the tower" (from the
--     Pentecostarion). "O first-enthroned of the Apostles" = Tone 4 Troparion
--     (Apostles); "O Lord, Thou hast taken up to eternal rest" = Tone 2
--     Kontakion (Apostles); "Their proclamation has gone out" = Tone 8
--     Prokeimenon (Pentecostarion and Apostles) at the Liturgy.
--
-- Kept (the saint's own, per the scrape): comm 1271 LIC orders 0 (Glory,
-- Byzantius), 4, 5 (John the Monk), 6 (Andrew of Crete), Aposticha 0 (Glory,
-- Cassia); comm 1306 LIC orders 0 (Glory, John the Monk), 7, 8, 9 (Andrew
-- Pyrrhus), Aposticha 0 (Glory, Ephrem of Karia). Comm 1262 keeps nothing.
-- Orders are not renumbered; gaps are harmless.
--
-- Guard: exactly 1 row per DELETE; a second application finds none and aborts.
BEGIN;
CREATE TEMP TABLE _guard_gl135 (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- ===== 06-23 Martyr Agrippina of Rome (comm 1262), scrape 2024-06-23
-- 7446: lordICall order 1, Tone 1, Pentecost LIC idiomelon 1 (Tone 1)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 1 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'We celebrate the feast of Pentecost and the coming of the Sp%';
INSERT INTO _guard_gl135 VALUES ('7446 lordICall 1', 1, changes());
-- 7447: lordICall order 2, Tone 1, Pentecost LIC idiomelon 2
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 2 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'Thou hast renewed Thy Disciples, O Christ, by giving them th%';
INSERT INTO _guard_gl135 VALUES ('7447 lordICall 2', 1, changes());
-- 7448: lordICall order 3, Tone 1, Pentecost LIC idiomelon 3
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 3 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'The Holy Spirit provides all things: He pours forth propheci%';
INSERT INTO _guard_gl135 VALUES ('7448 lordICall 3', 1, changes());
-- 7449: lordICall order 4, Tone 2, Pentecost LIC (Tone 2) 1
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 4 AND tone = 2
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'We have seen the True Light. We have received the heavenly S%';
INSERT INTO _guard_gl135 VALUES ('7449 lordICall 4', 1, changes());
-- 7450: lordICall order 5, Tone 1, Pentecost Litya sticheron (Tone 2)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 5 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'In the Prophets, O our Savior, Thou didst proclaim to us the%';
INSERT INTO _guard_gl135 VALUES ('7450 lordICall 5', 1, changes());
-- 7451: lordICall order 6, Tone 1, Pentecost Litya sticheron (Tone 2)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 6 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'In Thy courts I will praise Thee, the Savior of the world. O%';
INSERT INTO _guard_gl135 VALUES ('7451 lordICall 6', 1, changes());
-- 7452: lordICall order 7, Tone 1, Pentecost Litya sticheron (Tone 2)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 7 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'In Thy courts, O Lord, we faithful bend the knees of soul an%';
INSERT INTO _guard_gl135 VALUES ('7452 lordICall 7', 1, changes());
-- 7453: lordICall order 8, Tone 1, Pentecost Matins Praises sticheron
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 8 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'Let us praise in song the consubstantial Trinity: the Father%';
INSERT INTO _guard_gl135 VALUES ('7453 lordICall 8', 1, changes());
-- 7454: lordICall order 9, Tone 8, Pentecost LIC Glory/Now (Leo the Master)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'lordICall' AND "order" = 9 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'Come, O people, let us worship the Godhead in three Persons:%';
INSERT INTO _guard_gl135 VALUES ('7454 lordICall 9', 1, changes());
-- 7455: aposticha order 1, Tone 6, Pentecost Aposticha idiomelon 1
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'aposticha' AND "order" = 1 AND tone = 6
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'The nations did not know the power of the Holy Spirit, which%';
INSERT INTO _guard_gl135 VALUES ('7455 aposticha 1', 1, changes());
-- 7456: aposticha order 2, Tone 8, Pentecost Aposticha Glory/Now
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'aposticha' AND "order" = 2 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'The arrogance of building the tower in the days of old led t%';
INSERT INTO _guard_gl135 VALUES ('7456 aposticha 2', 1, changes());
-- 7457: aposticha order 3, Tone 7, Pentecost Matins 1st canon ode 1 heirmos (Cosmas)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'aposticha' AND "order" = 3 AND tone = 7
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'He destroys His enemies with His mighty hand; He covered Pha%';
INSERT INTO _guard_gl135 VALUES ('7457 aposticha 3', 1, changes());
-- 7458: aposticha order 4, Tone 4, Pentecost Matins 2nd canon ode 1 heirmos (John of Damascus)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'aposticha' AND "order" = 4 AND tone = 4
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'After he was covered by divine darkness, Moses, the slow of %';
INSERT INTO _guard_gl135 VALUES ('7458 aposticha 4', 1, changes());
-- 7459: aposticha order 5, Tone 1, Pentecost Matins 1st exapostilarion
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'aposticha' AND "order" = 5 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'O All-holy Spirit, proceeding from the Father, and dwelling %';
INSERT INTO _guard_gl135 VALUES ('7459 aposticha 5', 1, changes());
-- 7460: aposticha order 6, Tone 2, Pentecost Matins 2nd exapostilarion
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'aposticha' AND "order" = 6 AND tone = 2
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'The Father is Light, the Son is Light, the Holy Spirit is al%';
INSERT INTO _guard_gl135 VALUES ('7460 aposticha 6', 1, changes());
-- 7461: aposticha order 7, Tone 4, Pentecost Matins Praises idiomelon (Tone 4)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 23 AND title = 'Martyr Agrippina of Rome')
   AND section = 'aposticha' AND "order" = 7 AND tone = 4
   AND source = 'oca-menaion' AND source_date = '2024-06-23'
   AND text LIKE 'Today in the city of David all the nations beheld glorious w%';
INSERT INTO _guard_gl135 VALUES ('7461 aposticha 7', 1, changes());

-- ===== 06-24 Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John (comm 1271), scrape 2024-06-24
-- 7462: lordICall order 1, Tone 4, Pentecostarion LIC 1 (sung twice)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'lordICall' AND "order" = 1 AND tone = 4
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'Today in the city of David all the nations beheld glorious w%';
INSERT INTO _guard_gl135 VALUES ('7462 lordICall 1', 1, changes());
-- 7463: lordICall order 2, Tone 4, Pentecostarion LIC 2
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'lordICall' AND "order" = 2 AND tone = 4
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'The Holy Spirit was, and is, and ever shall be, without begi%';
INSERT INTO _guard_gl135 VALUES ('7463 lordICall 2', 1, changes());
-- 7464: lordICall order 3, Tone 4, Pentecostarion LIC 3
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'lordICall' AND "order" = 3 AND tone = 4
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'The Holy Spirit is Light and Life, a living Fountain of spir%';
INSERT INTO _guard_gl135 VALUES ('7464 lordICall 3', 1, changes());
-- 7468: lordICall order 7, Tone 6, Pentecostarion LIC "Now and ever" (O heavenly King)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'lordICall' AND "order" = 7 AND tone = 6
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'O heavenly King, the Comforter, the Spirit of Truth, Who art%';
INSERT INTO _guard_gl135 VALUES ('7468 lordICall 7', 1, changes());
-- 7470: aposticha order 1, Tone 3, Pentecostarion Aposticha 1
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'aposticha' AND "order" = 1 AND tone = 3
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'Now the fiery tongues have become a bright sign for all peop%';
INSERT INTO _guard_gl135 VALUES ('7470 aposticha 1', 1, changes());
-- 7471: aposticha order 2, Tone 8, Pentecostarion Aposticha "Now and ever" (Leo the Master)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'aposticha' AND "order" = 2 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'Come, O people, let us worship the Godhead in three Persons:%';
INSERT INTO _guard_gl135 VALUES ('7471 aposticha 2', 1, changes());
-- 7472: aposticha order 3, Tone 4, Forerunner TROPARION (Great Vespers dismissal), not an Aposticha sticheron
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'aposticha' AND "order" = 3 AND tone = 4
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'O Prophet and Forerunner of the coming of Christ, although w%';
INSERT INTO _guard_gl135 VALUES ('7472 aposticha 3', 1, changes());
-- 7473: aposticha order 4, Tone 8, Pentecost TROPARION (Feast)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'aposticha' AND "order" = 4 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'Blessed art Thou, O Christ our God, Who hast revealed the fi%';
INSERT INTO _guard_gl135 VALUES ('7473 aposticha 4', 1, changes());
-- 7474: aposticha order 5, Tone 3, Forerunner KONTAKION (Liturgy), not an Aposticha sticheron
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'aposticha' AND "order" = 5 AND tone = 3
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'Today the formerly barren woman gives birth to Christ’s Fore%';
INSERT INTO _guard_gl135 VALUES ('7474 aposticha 5', 1, changes());

-- ===== 06-29 The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul (comm 1306), scrape 2024-06-29
-- 7477: lordICall order 1, Tone 1, Pentecostarion LIC 1
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'lordICall' AND "order" = 1 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'We celebrate the feast of Pentecost and the coming of the Sp%';
INSERT INTO _guard_gl135 VALUES ('7477 lordICall 1', 1, changes());
-- 7478: lordICall order 2, Tone 1, Pentecostarion LIC 2
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'lordICall' AND "order" = 2 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'Thou hast renewed Thy Disciples, O Christ, by giving them th%';
INSERT INTO _guard_gl135 VALUES ('7478 lordICall 2', 1, changes());
-- 7479: lordICall order 3, Tone 1, Pentecostarion LIC 3
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'lordICall' AND "order" = 3 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'The Holy Spirit provides all things: He pours forth propheci%';
INSERT INTO _guard_gl135 VALUES ('7479 lordICall 3', 1, changes());
-- 7480: lordICall order 4, Tone 2, Pentecostarion LIC 4 (Tone 2)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'lordICall' AND "order" = 4 AND tone = 2
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'We have seen the True Light. We have received the heavenly S%';
INSERT INTO _guard_gl135 VALUES ('7480 lordICall 4', 1, changes());
-- 7481: lordICall order 5, Tone 1, Pentecostarion LIC 5
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'lordICall' AND "order" = 5 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'In the Prophets, O our Savior, Thou didst proclaim to us the%';
INSERT INTO _guard_gl135 VALUES ('7481 lordICall 5', 1, changes());
-- 7482: lordICall order 6, Tone 1, Pentecostarion LIC 6
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'lordICall' AND "order" = 6 AND tone = 1
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'In Thy courts I will praise Thee, the Savior of the world. O%';
INSERT INTO _guard_gl135 VALUES ('7482 lordICall 6', 1, changes());
-- 7486: lordICall order 10, Tone 8, Pentecostarion LIC "Now and ever" (Leo the Master)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'lordICall' AND "order" = 10 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'Come, O people, let us worship the Godhead in three Persons:%';
INSERT INTO _guard_gl135 VALUES ('7486 lordICall 10', 1, changes());
-- 7487: lordICall order 11, Tone 8, Vespers reading references (1 Peter x3), not a hymn
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'lordICall' AND "order" = 11 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE '1 Peter 1:3-9 1 Peter 1:13-19 1 Peter 2:11-24%';
INSERT INTO _guard_gl135 VALUES ('7487 lordICall 11', 1, changes());
-- 7489: aposticha order 1, Tone 6, Pentecostarion Aposticha 1
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'aposticha' AND "order" = 1 AND tone = 6
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'The nations did not know the power of the Holy Spirit, which%';
INSERT INTO _guard_gl135 VALUES ('7489 aposticha 1', 1, changes());
-- 7490: aposticha order 2, Tone 8, Pentecostarion Aposticha "Now and ever"
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'aposticha' AND "order" = 2 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'The arrogance of building the tower in the days of old led t%';
INSERT INTO _guard_gl135 VALUES ('7490 aposticha 2', 1, changes());
-- 7491: aposticha order 3, Tone 4, Apostles TROPARION (Great Vespers dismissal), not an Aposticha sticheron
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'aposticha' AND "order" = 3 AND tone = 4
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'O first-enthroned of the Apostles, and teachers of the unive%';
INSERT INTO _guard_gl135 VALUES ('7491 aposticha 3', 1, changes());
-- 7492: aposticha order 4, Tone 8, Pentecost TROPARION (Feast)
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'aposticha' AND "order" = 4 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'Blessed art Thou, O Christ our God, Who hast revealed the fi%';
INSERT INTO _guard_gl135 VALUES ('7492 aposticha 4', 1, changes());
-- 7493: aposticha order 5, Tone 2, Apostles KONTAKION (Liturgy), not an Aposticha sticheron
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'aposticha' AND "order" = 5 AND tone = 2
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'O Lord, Thou hast taken up to eternal rest and to the enjoym%';
INSERT INTO _guard_gl135 VALUES ('7493 aposticha 5', 1, changes());
-- 7494: aposticha order 6, Tone 8, Liturgy PROKEIMENON (Pentecostarion and Apostles), not a hymn
DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul')
   AND section = 'aposticha' AND "order" = 6 AND tone = 8
   AND source = 'oca-menaion' AND source_date = '2024-06-29'
   AND text LIKE 'Their proclamation has gone out into all the earth, / and th%';
INSERT INTO _guard_gl135 VALUES ('7494 aposticha 6', 1, changes());

DROP TABLE _guard_gl135;
COMMIT;
