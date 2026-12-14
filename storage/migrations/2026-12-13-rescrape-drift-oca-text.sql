-- Rescrape drift (issue #7, nightly 2026-12-14): two commemorations whose
-- base text is not OCA's published text, and one leftover funeral hymn.
--
-- 1. Holy Fathers of the 7th Council (comm 2095), Lord I Call no. 5 (row
--    10836): "by putting to death Arius" is OCA's 2024 and 2025 wording
--    (reference/scrape/2024-10-13.docx, 2025-10-12.docx). OCA's 2026 edition,
--    which the row's source_date names (reference/scrape/2026-10-11.docx),
--    reads "by condemning Arius". The base follows OCA's current edition.
--    Tyler is unaffected: its packet (docs/choir-packets/2026-10-07, great
--    vespers 10-10, line 108) sings Mother Raphaela's own wording through the
--    Raphaela layer.
--
-- 2. Martyrs Marcian and Martyrius (comm 2200), 10-25: cad7170 (2026-10-15)
--    replaced this saint's funeral texts with his own propers, but copied them
--    from Tyler's 10-24 packet, i.e. Mother Raphaela's translation, while the
--    rows still claim source oca-menaion / 2025-10-25. OCA's 2025-10-25 file
--    is Demetrius Saturday and holds none of them. OCA publishes all five in
--    its own translation in reference/scrape/2026-10-25.docx (Sunday 10-25,
--    the martyrs' day). The base takes OCA's text and that source_date;
--    Tyler keeps Raphaela's through the layer (rebuilt by db-merge).
--      6041 LIC Glory T1 (Germanos)   6035-6037 LIC 1-3 T4
--      6045 Aposticha Glory T3 (Germanos)
--
-- 3. Row 6042 on comm 2200 (aposticha 1, "Great is the glory you obtained by
--    faith, O saints") is a Demetrius-Saturday martyrikon left behind by
--    cad7170. The same hymn survives on comm 340, Memorial Saturday of
--    Meatfare (row 6523). Deleted, as cad7170 deleted the others.
--
-- Every statement is guarded to change exactly one row: the temp table's
-- CHECK aborts the transaction otherwise, so applying this twice fails.

BEGIN;
CREATE TEMP TABLE _one_row (n INTEGER CHECK (n = 1));

UPDATE stichera
   SET text = replace(text, 'by putting to death Arius', 'by condemning Arius')
 WHERE id = 10836 AND commemoration_id = 2095
   AND text LIKE 'It would have been enough for Elisha%'
   AND instr(text, 'by putting to death Arius') > 0;
INSERT INTO _one_row VALUES (changes());

UPDATE stichera
   SET text = 'You were disciples and followers of the one who preached and confessed the consubstantial Trinity. Persecuted with him, O blessed ones, you preferred death by the sword to blasphemous heresy. Therefore, God has adorned you with crowns of martyrdom, and you have received boldness before Him, pray that those who honor your memory
may be delivered from misfortunes!',
       source_date = '2026-10-25'
 WHERE id = 6041 AND commemoration_id = 2200 AND section = 'lordICall'
   AND text LIKE 'You were disciples and followers%' AND source_date = '2025-10-25';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera
   SET text = 'Having completed the course and kept the Faith, O Marcian and Martyrius, you have been wreathed with a crown of martyrdom. You are unshakable pillars of the Church, breasts flowing with the milk of truth, beacons and shining pearls,
who have enlightened creation with the splendor of piety.',
       source_date = '2026-10-25'
 WHERE id = 6035 AND commemoration_id = 2200 AND section = 'lordICall'
   AND text LIKE 'Having completed the course%' AND source_date = '2025-10-25';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera
   SET text = 'You were godly twins, sharing a single heart and mind. You destroyed the division of Arius, by teaching all to worship the Son as consubstantial with the Father, and equally unoriginate with the Spirit: the Trinity in Unity and Unity in Trinity,
one Essence in three undivided Persons.',
       source_date = '2026-10-25'
 WHERE id = 6036 AND commemoration_id = 2200 AND section = 'lordICall'
   AND text LIKE 'You were godly twins%' AND source_date = '2025-10-25';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera
   SET text = 'You showed yourselves to be followers of the holy preacher Paul, like him in zeal and one with him in mind and heart: you drowned the adversaries with the blood you poured out, drying up the torrent of wicked heresies. O Marcian and Martyrius, revealed as rivers of piety
watering the Church of Christ.',
       source_date = '2026-10-25'
 WHERE id = 6037 AND commemoration_id = 2200 AND section = 'lordICall'
   AND text LIKE 'You showed yourselves to be followers%' AND source_date = '2025-10-25';
INSERT INTO _one_row VALUES (changes());

UPDATE stichera
   SET text = 'Marcian and Martyrius conquered heresies with the shield of Faith and enlightened the world with the light of Orthodoxy. They are champions of the Trinity and spiritual beacons of the Church. Obedient to Paul, the equal of the Apostles, they cast down the teachings of Arius and Nestorius, refuting also the confusions of Sabellius and Severus. They theologized about the Unity in Trinity, the God Who was incarnate of the Virgin. The most blessed ones preached to all one Christ in two natures. Now that they have received crowns of victory from heaven,
these heralds of God intercede on our behalf for great mercy.',
       source_date = '2026-10-25'
 WHERE id = 6045 AND commemoration_id = 2200 AND section = 'aposticha'
   AND text LIKE 'O Marcian and Martyrius conquered%' AND source_date = '2025-10-25';
INSERT INTO _one_row VALUES (changes());

DELETE FROM stichera
 WHERE id = 6042 AND commemoration_id = 2200 AND section = 'aposticha'
   AND text LIKE 'Great is the glory you obtained by faith%'
   AND EXISTS (SELECT 1 FROM stichera WHERE commemoration_id = 340
               AND text LIKE 'Great is the glory you obtained by faith%');
INSERT INTO _one_row VALUES (changes());

DROP TABLE _one_row;
COMMIT;
