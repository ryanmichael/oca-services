-- The Forerunner (06-24) gets his own Lord I Call set: the 4 OCA stichera the
-- DB lacked, stored verbatim (GL-135, part 2).
--
-- What was wrong. Comm 1271 kept 3 numbered Lord I Call stichera after
-- 2026-12-19-gl135-pentecost-stichera-on-0623-0624-0629.sql removed the
-- Pentecostarion hymns the 2024 scrape had stored with them: John the Monk x2
-- (orders 4, 5) and Andrew of Crete (order 6). The Vigil fills 8 stichoi, so
-- the assembler fell back to doubling the leading hymns: "John is born" x4,
-- "Today the voice of the Word" x2, "Today the great Forerunner" x2. No book
-- prints that scheme.
--
-- The OCA book. In a year when the feast is not in Pentecost week, OCA prints
-- the Forerunner's full Lord I Call (files.oca.org/service-texts/
-- 2026-0624-texts-tt.docx, cached as reference/scrape/2026-06-24.docx in the
-- main checkout; the 2022, 2023 and 2025 files print the same set):
--   v8 John is born (John the Monk)          v7 (Repeat: "John is born…")
--   v6 Today the voice of the Word is born   v5 The messenger of God's Word (Anatolius)
--   v4 Today the great Forerunner (Andrew of Crete)
--   v3 Today the Prophet and Forerunner appears from the womb
--   v2 Most glorious wonder! Zachariah asked the Angel
--   v1 O John most praised, apostle to the universe
--   Glory: Byzantius (stored, order 0). Now: Theotokion "Elizabeth conceived"
--   (not stored; the Now is outside this ticket).
-- The 3 rows already stored are byte-identical to that file's text (checked
-- with server-lib/sources/oca-docx-parse.js), so this is the same translation.
-- The 2024 scrape (reference/scrape/2024-06-24.docx) printed only the first 4
-- of the 7, one per stichos v4..v1, because Pentecost took v8..v5. Its
-- Anatolius sticheron is byte-identical to the 2026 file's.
--
-- The change. Andrew of Crete moves from order 6 to 7, so the stored order is
-- the book's. Anatolius goes in at 6 (text and label from the 2024 scrape).
-- The last 3 go in at 8, 9 and 10 (from the 2026 file). The book prints them
-- under the Andrew of Crete heading, so they carry that label, the way the
-- scraper labels a sticheron with no heading of its own. The repeat ("John is
-- born" twice) lives in variable-sources/lic-repeat-patterns.json 06-24, not in
-- a row.
--
-- Tyler: the Raphaela layer (variable-sources/parish-texts/raphaela-menaion.json)
-- addresses rows by order + sha256, so the moved and new rows need the layer
-- rebuilt (scripts/menaion-ingest/raphaela-parish-build.js) at merge.
--
-- Guard: each statement must change exactly 1 row. A second application finds
-- Andrew of Crete no longer at order 6 and aborts before anything else runs.
-- Each INSERT also refuses a text that is already stored.
BEGIN;
CREATE TEMP TABLE _guard_gl135b (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- 7467: Andrew of Crete, order 6 -> 7 (makes room for Anatolius before it)
UPDATE stichera SET "order" = 7
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John')
   AND section = 'lordICall' AND "order" = 6 AND tone = 4
   AND source = 'oca-menaion' AND source_date = '2024-06-24'
   AND text LIKE 'Today the great Forerunner comes from the barren womb of Eli%';
INSERT INTO _guard_gl135b VALUES ('Andrew of Crete 6 -> 7', 1, changes());

-- lordICall order 6, Tone 4: "The messenger of God’s Word comes forth …" (reference/scrape/2024-06-24.docx (also 2026-06-24.docx))
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John'),
       'lordICall', 6, 4, '(for St. John, by Anatolius)',
'The messenger of God’s Word comes forth from the womb: the greatest among those born of women; the most high of the Prophets. Wonderful events precede the divine mystery: a seedless conception; a marvelous birth!
Glory to Thee, Who hast worked miracles for our salvation!',
       '2024-06-24', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'The messenger of God’s Word comes forth %');
INSERT INTO _guard_gl135b VALUES ('insert order 6', 1, changes());

-- lordICall order 8, Tone 4: "Today the Prophet and Forerunner appears…" (reference/scrape/2026-06-24.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John'),
       'lordICall', 8, 4, '(for St. John, by Andrew of Crete)',
'Today the Prophet and Forerunner appears from the womb: John, the Baptizer of our Lord Jesus Christ. When he saw the Queen come to the handmaid, bearing in her womb the timeless God,
he leaped in his mother’s womb and sang for joy.',
       '2026-06-24', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'Today the Prophet and Forerunner appears%');
INSERT INTO _guard_gl135b VALUES ('insert order 8', 1, changes());

-- lordICall order 9, Tone 4: "Most glorious wonder! Zachariah asked th…" (reference/scrape/2026-06-24.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John'),
       'lordICall', 9, 4, '(for St. John, by Andrew of Crete)',
'Most glorious wonder! Zachariah asked the Angel of the Word: “How can Elizabeth conceive and bear a son? I am an old man; my wife is advanced in years.” And for his unbelief, he was condemned to silence, but today he beholds the birth and resumes his speech, entering into joy and crying out: “Blessed be the Lord God of Israel, for He has visited and redeemed His people,
granting to the world great mercy!”',
       '2026-06-24', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'Most glorious wonder! Zachariah asked th%');
INSERT INTO _guard_gl135b VALUES ('insert order 9', 1, changes());

-- lordICall order 10, Tone 4: "O John most praised, apostle to the univ…" (reference/scrape/2026-06-24.docx)
INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
SELECT (SELECT id FROM commemorations WHERE month = 6 AND day = 24 AND title = 'Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John'),
       'lordICall', 10, 4, '(for St. John, by Andrew of Crete)',
'O John most praised, apostle to the universe, the good news of Gabriel, the fruit of barrenness, the holy and righteous flower of the desert, the beloved friend of the Bridegroom Christ;
pray to Him that He save our souls!',
       '2026-06-24', 'oca-menaion'
 WHERE NOT EXISTS (SELECT 1 FROM stichera WHERE text LIKE 'O John most praised, apostle to the univ%');
INSERT INTO _guard_gl135b VALUES ('insert order 10', 1, changes());

DROP TABLE _guard_gl135b;
COMMIT;
