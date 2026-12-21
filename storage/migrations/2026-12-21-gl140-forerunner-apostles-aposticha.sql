-- The Forerunner (06-24) and Sts Peter and Paul (06-29) get their own
-- Aposticha: OCA's three idiomela and the feast Theotokion at the Now, stored
-- verbatim (GL-140; ruling on GL-135, option A, Ryan 2026-12-21).
--
-- What was wrong. 2026-12-19-gl135-pentecost-stichera-on-0623-0624-0629.sql
-- removed the Pentecostarion hymns (and the troparia and kontakia) that the
-- 2024 Pentecost-week scrapes had stored as these feasts' Aposticha. That left
-- only the Glory row (order 0) on each, so on the 06-23 and 06-28 eves (Vespers
-- and Vigil, every year) the Aposticha printed the two weekday Ps 122 verses
-- back to back with no sticheron, then the Glory and an Octoechos Theotokion.
--
-- The OCA book. In a year when the feast is not in Pentecost week, OCA prints
-- the full Aposticha (files.oca.org/service-texts/2026-0624-texts-tt.docx and
-- 2026-0629-texts-tt.docx, cached as reference/scrape/2026-06-24.docx and
-- 2026-06-29.docx in the main checkout; the 2022, 2023 and 2025 files print
-- the same Aposticha). The stored Glorys (Cassia; Ephrem of Karia) and Lord I
-- Call rows are byte-identical to these files: same translation.
--   06-24: Tone 2 Idiomela "Let us praise John with psalms" /
--          V. Luke 1:68 / "The Voice of the Word of grace has come" /
--          V. Luke 1:76 / "Today John blossoms";
--          Glory Tone 8 Cassia (stored); Now Tone 8 Theotokion
--          "Elizabeth greeted the Virgin Mary".
--   06-29: Tone 1 Idiomela, Andrew of Crete: "O glorious Apostle Paul, who can
--          describe… Who can speak" / V. Ps 18:4 / "O glorious Apostle Paul,
--          who can describe… Thou didst keep watch" / V. Ps 18:1 / "Let us
--          praise Peter and Paul, the two great stars"; Glory Tone 6 Ephrem of
--          Karia (stored); Now Tone 6 Theotokion "My Maker and Redeemer".
--
-- The change. Orders 1-3 are the idiomela; order -1 is the feast's own Now,
-- the slot the assembler already reads for a Menaion Aposticha Theotokion
-- (server-lib/assemble/for-date.js, Saturday and weekday branches). Texts are
-- the docx lines joined by spaces with OCA's "//" final-phrase mark as a
-- newline, the house convention (server-lib/sources/oca-docx-parse.js
-- joinPhrases), as the stored Glorys are. The own verses are
-- variable-sources/menaion-aposticha-verses.json "6-24" and "6-29".
--
-- Tyler: the Raphaela layer (variable-sources/parish-texts/raphaela-menaion.json)
-- addresses rows by order + sha256, so it must be rebuilt
-- (scripts/menaion-ingest/raphaela-parish-build.js) at merge.
--
-- Guard: each INSERT must add exactly 1 row and refuses a text already stored
-- (the two "O glorious Apostle Paul" stichera share their first sentence, so
-- their guards read 100 characters). A second application inserts nothing at
-- the first statement and aborts the whole file.
BEGIN;
CREATE TEMP TABLE _guard_gl140 (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- 06-24 aposticha order 1, Tone 2: "Let us praise John with psalms and hymns…" (reference/scrape/2026-06-24.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John'),
       'aposticha', 1, 2, 'Idiomela(for St. John)',
'Let us praise John with psalms and hymns and spiritual songs, the Prophet of Prophets, the flower of barrenness, the citizen of the desert, the greatest among those born of women! O Baptizer and Forerunner of the Savior, since thou hast boldness before Christ on the day of thy holy birth, entreat Him to grant peace to the world,
and to our souls great mercy!',
       '2026-06-24', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'Let us praise John with %');
INSERT INTO _guard_gl140 VALUES ('06-24 aposticha 1', 1, changes());

-- 06-24 aposticha order 2, Tone 2: "The Voice of the Word of grace has come:…" (reference/scrape/2026-06-24.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John'),
       'aposticha', 2, 2, 'Idiomela(for St. John)',
'The Voice of the Word of grace has come: the preacher of the Light of Light! He is born from the barren womb of Elizabeth. Rejoice, O people! He comes, preparing the way of salvation for us. He leaped in the womb and worshipped his Master: the Lamb of God, Who takes away the sin of the world,
and grants us great mercy.',
       '2026-06-24', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'The Voice of the Word of%');
INSERT INTO _guard_gl140 VALUES ('06-24 aposticha 2', 1, changes());

-- 06-24 aposticha order 3, Tone 2: "Today John blossoms from his mother’s ba…" (reference/scrape/2026-06-24.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John'),
       'aposticha', 3, 2, 'Idiomela(for St. John)',
'Today John blossoms from his mother’s barren womb. He becomes the last of the Prophets. With boldness, he announces the coming of the Lord:
“Repent, for the Kingdom of heaven is at hand!”',
       '2026-06-24', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'Today John blossoms %');
INSERT INTO _guard_gl140 VALUES ('06-24 aposticha 3', 1, changes());

-- 06-24 aposticha Now (Theotokion), Tone 8: "Elizabeth greeted the Virgin Mary: “Why …" (reference/scrape/2026-06-24.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John'),
       'aposticha', -1, 8, 'Theotokion',
'Elizabeth greeted the Virgin Mary: “Why is it that the Mother of my Lord should come to me? Thou dost bear the King, and I His soldier; thou the Giver of the Law, and I its proclaimer; thou dost bear the Word, and I the voice
that preaches the Kingdom of Heaven.”',
       '2026-06-24', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'Elizabeth greeted the Virgin%');
INSERT INTO _guard_gl140 VALUES ('06-24 aposticha -1', 1, changes());

-- 06-29 aposticha order 1, Tone 1: "O glorious Apostle Paul, who can describ…" (reference/scrape/2026-06-29.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul'),
       'aposticha', 1, 1, 'Idiomela(for the Apostles, by Andrew of Crete)',
'O glorious Apostle Paul, who can describe thy bondage and tribulations in the cities? Who can speak of thine endless toil and effort for the Gospel of Christ? Thou didst labor to gain all mankind and to lead them into Christ’s holy Church. Pray that she may guard thy true confession to the ends of the world,
O Paul, Apostle and teacher of the churches!',
       '2026-06-29', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'O glorious Apostle Paul, who can describe thy bondage and tribulations in the cities? Who can speak %');
INSERT INTO _guard_gl140 VALUES ('06-29 aposticha 1', 1, changes());

-- 06-29 aposticha order 2, Tone 1: "O glorious Apostle Paul, who can describ…" (reference/scrape/2026-06-29.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul'),
       'aposticha', 2, 1, 'Idiomela(for the Apostles, by Andrew of Crete)',
'O glorious Apostle Paul, who can describe thy bondage and tribulations in the cities? Thou didst keep watch in hunger and thirst; cold, naked and weary; and fleeing Damascus for thy life, thou wast let down in a basket through the wall. Thy back was torn by rods, thou wast stoned and wast kept a prisoner. Thou wast shipwrecked, cast adrift in the open sea. Truly thou art a spectacle for angels and men. Thou didst endure all these things for Jesus Christ, Who strengthened thee, that thou mightest win the whole world for Him. We entreat thee, as we faithfully keep thy memory:
Pray unceasingly that our souls may be saved!',
       '2026-06-29', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'O glorious Apostle Paul, who can describe thy bondage and tribulations in the cities? Thou didst kee%');
INSERT INTO _guard_gl140 VALUES ('06-29 aposticha 2', 1, changes());

-- 06-29 aposticha order 3, Tone 1: "Let us praise Peter and Paul, the two gr…" (reference/scrape/2026-06-29.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul'),
       'aposticha', 3, 1, 'Idiomela(for the Apostles, by Andrew of Crete)',
'Let us praise Peter and Paul, the two great stars of the Church. They shine brighter than the sun in the sky of faith. Let the nations follow the rays of their preaching, and be led from ignorance to the knowledge of God! One was nailed to a cross and received the keys of the Kingdom from Christ in heaven. The other, beheaded by the sword, departed to the Savior, and is worthily counted blessed. Together they proclaim to Israel: “He Who was stretched out on the Cross is the Lord of all!” By their prayers, O Christ our God, strengthen the Orthodox Faith and destroy our enemies,
as Thou art the Lover of man!',
       '2026-06-29', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'Let us praise Peter and Paul, the two gr%');
INSERT INTO _guard_gl140 VALUES ('06-29 aposticha 3', 1, changes());

-- 06-29 aposticha Now (Theotokion), Tone 6: "My Maker and Redeemer, Christ the Lord, …" (reference/scrape/2026-06-29.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 29 AND title = 'The Holy Glorious and All-Praised Leaders of the Apostles, Peter and Paul'),
       'aposticha', -1, 6, 'Theotokion',
'My Maker and Redeemer, Christ the Lord, was born of thee, O most pure Virgin. By accepting my nature, He freed Adam from his ancient curse. Unceasingly we magnify thee as the Mother of God! Rejoice, O celestial Joy! Rejoice, O Lady:
the Protection, Intercession and Salvation of our souls!',
       '2026-06-29', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'My Maker and Redeemer, Christ %');
INSERT INTO _guard_gl140 VALUES ('06-29 aposticha -1', 1, changes());

DROP TABLE _guard_gl140;
COMMIT;
