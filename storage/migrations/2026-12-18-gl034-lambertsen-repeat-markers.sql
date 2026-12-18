-- Lambertsen Lord I Call stichera: the "*Twice*" / "*Thrice*" repeat marker
-- taken out of the sung text of 139 rows (GL-034).
--
-- What was wrong. Lambertsen's Menaion prints a repeat rubric after a sticheron
-- that is sung more than once, set in italics: "*Twice*", "*Thrice*". The
-- scrape kept it as the last words of the hymn, so the choir reads it as a
-- lyric. GL-008 found it on 05-10 (Simon the Zealot's Lord I Call printed
-- "…indivisible and undivided. *Twice*" in the 2027 and 2028 renders, base and
-- Tyler) and fixed those two rows (10753, 10754) only. drift:check could not
-- see the rest: its repeat-count pattern required parentheses, "(twice)".
--
-- The rows. All 139 are source 'lambertsen', section 'lordICall', and the
-- marker is the trailing token, written four ways:
--   " *Twice*"   118 rows      " *Thrice*"  18 rows
--   " *twice*"     2 rows      " *Twice*."   1 row (10463, St Cyril 06-09)
-- No row carries a marker anywhere but at its end, and no row carries two.
-- troparia, general_menaion and blocks carry none.
--
-- Where the repeat lives instead. The stichera table has no repeat column and
-- the assembler never read the marker: removing it changes the words, not
-- which hymns sing or how often. When the Menaion fills more stichoi than it
-- has hymns, server-lib/assemble/for-date.js doubles the LEADING stichera in
-- place (1,1,2,2,3), and variable-sources/lic-repeat-patterns.json holds the
-- days whose book doubles differently. See the GL-034 handoff for the days
-- whose rendered doubling was checked against these markers.
--
-- What the book said, so this edit loses nothing. One line per commemoration:
-- content date, commemoration id, the numbered stichera (DB "order") that
-- carried a marker with x2 = *Twice*, x3 = *Thrice*, and how many numbered
-- lordICall stichera the row has.
--   01-02  9     1x2 2x2  (of 3)  Righteous Juliana of Lazarevo, Murom
--   01-08  49    1x2 2x2  (of 3)  Hieromartyr Isidore and 72 others at Y
--   01-09  59    1x2  (of 4)  Hieromartyr Philip, Metropolitan of Mo
--   01-11  72    1x2 2x2 3x2  (of 3)  Venerable Theodosius the Great, the Ce
--   01-28  219   1x2 4x2  (of 6)  Saint Isaac the Syrian, Bishop of Nine
--   02-03  266   1x2 2x2  (of 3)  Saint Nicholas, Enlightener of Japan
--   02-05  278   1x2 2x2  (of 3)  Repose of Saint Theodosius of Chernigo
--   02-06  283   9x2  (of 11)  Saint Photius, Patriarch of Constantin
--   02-12  324   5x2  (of 7)  Saint Alexei, Metropolitan of Moscow, 
--   02-17  361   1x2  (of 7)  Hieromartyr Hermogenes, Patriarch of M
--   02-20  386   1x2 3x2  (of 4)  Beheading of Venerable Cornelius, Abbo
--   03-02  461   1x2 2x2 3x2 4x2  (of 4)  “Reigning” Icon of the Mother of God
--   03-12  524   1x2 2x2  (of 4)  Saint Gregory Dialogus, Pope of Rome
--   03-30  629   1x2 2x2 3x2 4x2  (of 4)  Saint Sophronius, Bishop of Irkutsk
--   04-10  726   1x2 2x2  (of 3)  Hieromartyr Patriarch Gregory V of Con
--   05-03  886   1x2 2x2  (of 3)  Venerable Theodosius, Abbot of the Kie
--   05-07  914   1x2  (of 4)  Repose of Venerable Nilus, Abbot of So
--   05-09  925   1x2 2x2  (of 3)  Translation of the relics of Saint Nic
--   05-11  939   1x2  (of 4)  Equals of the Apostles and Teachers of
--   05-11  941   1x2  (of 4)  Saint Joseph, Metropolitan of Astrakha
--   05-21  1026  1x2 2x2  (of 3)  Equal of the Apostles and Emperor Cons
--   05-27  1057  1x2  (of 4)  Saint John the Russian and Confessor, 
--   06-02  1097  1x2  (of 3)  New Martyr John the New of Sochi, who 
--   06-09  1151  1x2 2x2 3x2  (of 3)  Saint Cyril, Archbishop of Alexandria
--   06-11  1168  1x2 2x2  (of 6)  Apostle Barnabas of the Seventy
--   06-15  1203  1x2 4x2  (of 6)  Saint Jonah, Metropolitan of Moscow
--   06-15  1211  1x2 4x2  (of 6)  Blessed Augustine, Bishop of Hippo
--   06-16  1217  1x2 2x2  (of 6)  Venerable Tikhon of Kaluga Or Medin
--   06-26  1289  5x2  (of 7)  Appearance of the Tikhvin Icon of the 
--   07-06  1359  1x3 2x3 3x2  (of 3)  Uncovering of the relics of Holy Princ
--   07-11  1397  1x2 2x2  (of 4)  Equal-to-the-Apostles Blessed Great Pr
--   07-28  1497  1x2 4x2  (of 6)  Saint Pitirim, Bishop of Tambov
--   07-28  1502  1x3 2x3 3x2  (of 3)  Appearance of the Smolensk “Directress
--   07-30  1525  1x2 4x2  (of 6)  Martyr John the Soldier at Constantino
--   07-30  1526  1x3 2x3 3x2  (of 3)  Uncovering of the relics of Venerable 
--   08-03  1553  1x3 2x3 3x2  (of 3)  Venerable Anthony the Roman and Abbot 
--   08-09  1605  1x2 2x2  (of 3)  Apostle Matthias of the Seventy
--   08-28  1754  1x2 2x2 3x2  (of 3)  Synaxis of the Saints of the Kiev Cave
--   09-04  1805  5x2  (of 7)  Uncovering of the relics of Saint Joas
--   09-05  1816  1x3 2x3 3x2  (of 3)  Martyr Athanasius, Abbot of Bretsk
--   09-07  1835  1x2 2x2 3x2  (of 3)  Hieromartyr Macarius, Archimandrite of
--   09-11  1865  1x2  (of 4)  Translation of the Relics of Venerable
--   09-28  2007  1x2 3x2  (of 4)  Martyr Wenceslaus, Prince of the Czech
--   09-30  2015  1x2 2x2 3x2  (of 3)  Saint Michael, first Metropolitan of K
--   10-06  2061  1x3 2x3 3x2  (of 3)  Holy, Glorious Apostle Thomas
--   10-09  2079  1x3 2x3 3x2  (of 3)  Apostle James, son of Alphaeus
--   10-10  2092  1x2 4x2  (of 6)  Venerable Ambrose of Optina
--   10-12  2108  1x3 2x3 3x2  (of 3)  Saint Martin the Merciful, Bishop of T
--   10-23  2187  1x2 2x2 3x2  (of 3)  Apostle James, the Brother of the Lord
--   10-25  2203  1x2 2x2 3x2  (of 3)  Saint Tabitha the Widow, raised from t
--   10-26  2205  1x2 4x2  (of 6)  Commemoration of the Great Earthquake 
--   10-28  2222  1x2 4x2  (of 6)  Repose of Venerable Job the Wonderwork
--   11-09  2312  1x2 4x2  (of 6)  “Quick to Hear” Icon of the Mother of 
--   11-23  2395  1x2 2x2  (of 3)  Saint Metrophanes (in schema Macarius)
--   11-25  2409  1x2 2x2 3x2  (of 3)  Hieromartyr Clement, Pope of Rome
--   11-26  2413  1x2 2x2 3x2  (of 5)  Repose of Saint Innocent, first Bishop
--   11-30  2444  1x3 2x3 3x2  (of 3)  Apostle Andrew, the Holy and All-Prais
--   12-09  2502  1x2 2x2 3x2  (of 3)  “Unexpected Joy” Icon of the Mother of
--   12-12  2516  1x2 2x2 3x2  (of 3)  Saint Spyridon the Wonderworker, Bisho
--   12-15  2535  1x2 4x2  (of 6)  Venerable Tryphon, Abbot of Pechenga
--   12-18  2554  1x2 2x2  (of 4)  Saint Modestos, Archbishop of Jerusale
--   12-20  2571  1x2  (of 6)  Repose of Saint John of Kronstadt
--   12-21  2576  1x2 2x2  (of 3)  Repose of Saint Peter, Metropolitan of
--   12-23  2587  1x2 2x2  (of 3)  Saint Nahum of Ochrid, disciple of Sai
--
-- Not touched: five Lambertsen rows that OPEN with an italic tone header
-- ("*In Tone II:* …": 9833, 10408, 10410, 10412, 10592). A different rubric,
-- not a repeat marker; left for its own ticket.
--
-- Guards: each UPDATE is keyed on the exact trailing marker (GLOB is
-- case-sensitive), source and section, and must change exactly the counted
-- number of rows; a final check requires that no sung text in stichera or
-- troparia still carries an asterisked repeat marker. A second application
-- matches 0 rows and aborts the file.
--
-- Raphaela layer: this is a stichera edit. Re-run
-- scripts/menaion-ingest/raphaela-parish-build.js at merge (db-merge does it
-- when the corpus is present).
BEGIN;
CREATE TEMP TABLE _guard_lambertsen_repeat (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

UPDATE stichera SET text = substr(text, 1, length(text) - length(' *Twice*'))
 WHERE source = 'lambertsen' AND section = 'lordICall'
   AND text GLOB '* [*]Twice[*]';
INSERT INTO _guard_lambertsen_repeat VALUES (' *Twice*', 118, changes());

UPDATE stichera SET text = substr(text, 1, length(text) - length(' *Thrice*'))
 WHERE source = 'lambertsen' AND section = 'lordICall'
   AND text GLOB '* [*]Thrice[*]';
INSERT INTO _guard_lambertsen_repeat VALUES (' *Thrice*', 18, changes());

UPDATE stichera SET text = substr(text, 1, length(text) - length(' *twice*'))
 WHERE source = 'lambertsen' AND section = 'lordICall'
   AND text GLOB '* [*]twice[*]';
INSERT INTO _guard_lambertsen_repeat VALUES (' *twice*', 2, changes());

-- 10463 (St Cyril of Alexandria, 06-09): the scrape put a period after the
-- marker. Keep the hymn's own period, drop " *Twice*".
UPDATE stichera SET text = substr(text, 1, length(text) - length(' *Twice*.'))
 WHERE id = 10463 AND source = 'lambertsen' AND section = 'lordICall'
   AND text GLOB '*the perfection of the virtues. [*]Twice[*].';
INSERT INTO _guard_lambertsen_repeat VALUES ('row 10463', 1, changes());

INSERT INTO _guard_lambertsen_repeat
SELECT 'no marker left', 0, count(*) FROM (
  SELECT text FROM stichera UNION ALL SELECT text FROM troparia
) WHERE lower(text) LIKE '%*twice*%' OR lower(text) LIKE '%*thrice*%';

DROP TABLE _guard_lambertsen_repeat;
COMMIT;
