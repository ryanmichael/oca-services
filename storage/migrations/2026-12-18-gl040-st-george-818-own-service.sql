-- St George (04-23): his own Litya and full Aposticha; the 2026
-- Thomas-Thursday Pentecostarion rows off his commemoration (GL-040).
--
-- What was wrong: in 2026 Pascha fell on April 12, so St George fell on
-- Thursday of Thomas week, and the OCA service texts for that day
-- (reference/scrape/2026-04-23.docx) print the Pentecostarion and his Menaion
-- service together. GL-002 took his hymns off the movable key
-- pentecostarion.week.2.thursday. This is the reverse residue: the
-- Pentecostarion rows that were scraped onto his FIXED commemoration
-- ("Greatmartyr, Victory-bearer, and Wonderworker George", 04-23, `stichera`).
--
--   Lord I Call 1-3   Pentecostarion, Tone 2 ("Joseph of Arimathea")
--   Lord I Call 9     Pentecostarion, Tone 4 Now ("Doubt bore certain faith")
--   Aposticha 2       Pentecostarion, Tone 4 Now ("Thomas placed his hand")
--   Aposticha 3       his Vespers troparion, misread as an aposticha hymn
--                     (the troparion is in `troparia`)
--   Aposticha 4       Pentecostarion troparion, Tone 7 ("From the sealed tomb")
--   Aposticha 5       Thomas kontakion, Tone 8 ("Thomas touched Thy side")
--
-- A weekday takes its 3 Menaion Lord-I-Call stichera from the lowest orders,
-- so every Paschaltide 04-22 eve sang the 2026 Thomas-THURSDAY stichera,
-- labelled St George, in place of his own: 2029-04-22 eve (Monday of the
-- Myrrhbearers' week) and 2031-04-22 eve (Thomas Wednesday) as well as 2026.
-- No year ever sang his own five Lord-I-Call stichera (orders 4-8). His
-- Aposticha hymns 2 and 4 and his Litya were never on this commemoration: they
-- sat under the movable key and GL-002 deleted them (ledger
-- audit/pentecostarion-week2-thursday-george-removed.json).
--
-- Target shape, from reference/scrape/2026-04-23.docx (word-for-word the same
-- as the GL-002 ledger; the ledger's first Litya row fused two stichera):
--   Lord I Call  1-3 empty, 4-8 his five Tone 4 stichera, 0 = Glory "As a
--                tiller of the earth" (Tone 6). Orders 4-8 and 0 stay where
--                they are: the Raphaela parish layer addresses them by
--                position (variable-sources/parish-texts/raphaela-menaion.json).
--   Aposticha    1 "All peoples praise thy memory", 2 "Thou hast borne the
--                shield of Christ", 3 "Thou wearest a crown of victory" (all
--                Tone 4, "Called from on high"), 0 = Glory "Come, brethren"
--                (Tone 4, the Studite). Verses: variable-sources/
--                menaion-aposticha-verses.json "4-23".
--   Litya        1 "The illustrious and most excellent George", 2 "Cultivating
--                the better things" (Tone 1 idiomela), 3 "Come, O assemblies of
--                the faithful" (Tone 4), 0 = Glory "Let us rejoice, for spring
--                has come!" (Tone 5, Theophanes). No Now row: the docx's Now is
--                the Pentecostarion's (Tone 8, Anatolius), which stays with
--                pentecostarion.week.2.thursday.
-- Texts follow the table's convention: lines joined by spaces, the "//"
-- break before the last line kept as a newline.
--
-- Deleted rows, restorable: audit/st-george-818-pentecostarion-removed.json.
-- Guard: 8 rows out, 6 in, each step checked. A second application deletes
-- nothing and aborts the whole file.
BEGIN;
CREATE TEMP TABLE _guard_gl040_george (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George')
   AND section = 'lordICall' AND "order" = 1 AND text LIKE 'Without leaving the Father’s bosom, O Christ,%';
INSERT INTO _guard_gl040_george VALUES ('delete lordICall 1', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George')
   AND section = 'lordICall' AND "order" = 2 AND text LIKE 'Nailed upon the Cross, Thy side was pierced by a lance.%';
INSERT INTO _guard_gl040_george VALUES ('delete lordICall 2', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George')
   AND section = 'lordICall' AND "order" = 3 AND text LIKE 'Pascha is the present feast!%';
INSERT INTO _guard_gl040_george VALUES ('delete lordICall 3', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George')
   AND section = 'lordICall' AND "order" = 9 AND text LIKE 'O most glorious wonder! Doubt bore certain faith!%';
INSERT INTO _guard_gl040_george VALUES ('delete lordICall 9', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George')
   AND section = 'aposticha' AND "order" = 2 AND text LIKE 'O most glorious wonder! Thomas placed his hand%';
INSERT INTO _guard_gl040_george VALUES ('delete aposticha 2', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George')
   AND section = 'aposticha' AND "order" = 3 AND text LIKE 'As a martyr of Christ, thou wast bound for good deeds, O George;%';
INSERT INTO _guard_gl040_george VALUES ('delete aposticha 3', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George')
   AND section = 'aposticha' AND "order" = 4 AND text LIKE 'From the sealed tomb, Thou didst shine forth, O Life!%';
INSERT INTO _guard_gl040_george VALUES ('delete aposticha 4', 1, changes());

DELETE FROM stichera
 WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George')
   AND section = 'aposticha' AND "order" = 5 AND text LIKE 'Thomas touched Thy life-giving side%';
INSERT INTO _guard_gl040_george VALUES ('delete aposticha 5', 1, changes());

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
VALUES ((SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George'), 'litya', 1, 1, 'Idiomela (from the Menaion, for St. George)',
  'The illustrious and most excellent George, by his glorious contest gladdens the hosts on high; and now, rejoicing with them, he has inspired a festival for the faithful on earth. As Christ’s servant he is present with us who are gathered together on his account. Therefore, let us worthily honor him, who intercedes unceasingly with the God of all,' || char(10) || 'that we may be granted great mercy!',
  '2026-04-23', 'oca-menaion');
INSERT INTO _guard_gl040_george VALUES ('insert litya 1', 1, changes());

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
VALUES ((SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George'), 'litya', 2, 1, 'Idiomela (from the Menaion, for St. George)',
  'Cultivating the better things by the greatness of thy struggles, O all-blessed Martyr George, thou didst offer to Christ thy sufferings as the fruits of thy labors. Having resisted desire by faith and having cast away fear by hope, through love thou hast obtained the things of heaven, O all-praiseworthy saint. Therefore, since thou hast boldness before God,' || char(10) || 'pray that our souls be granted peace, forgiveness of sins, and great mercy!',
  '2026-04-23', 'oca-menaion');
INSERT INTO _guard_gl040_george VALUES ('insert litya 2', 1, changes());

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
VALUES ((SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George'), 'litya', 3, 4, NULL,
  'Come, O assemblies of the faithful, let us prepare a feast, for the brilliant day commemorating the passion-bearer George has arrived. Invisibly it enlightens our hearts, making them bright with virtues. Therefore, singing with one accord, let us say: “Rejoice, O soldier of Christ, the great King! Rejoice, O brightest exultation of faith! Rejoice, most radiant and glorious saint! Entreat the Master, Christ our God, that He may save our souls, O most blessed martyr,' || char(10) || 'and that we may be preserved from the temptations of the Evil One!”',
  '2026-04-23', 'oca-menaion');
INSERT INTO _guard_gl040_george VALUES ('insert litya 3', 1, changes());

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
VALUES ((SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George'), 'litya', 0, 5, '(from the Menaion, for St. George, by Theophanes)',
  'Let us rejoice, for spring has come! Christ’s Resurrection has shined with brilliance; Come, let us be joyful! The memorial of the Passion-bearer shines, enlightening the faithful. Come, therefore, all who love the feasts of the Church, let us mystically celebrate it! For he, as a good soldier, has contended bravely against the tyrants, and as a courageous warrior he put them to shame. As an imitator of the suffering of Christ the Savior, he did not spare his vessel of clay, but stripped it bare, altering it through sufferings. Let us cry aloud to him:' || char(10) || '“O Victory-bearer, pray that our souls may be saved!”',
  '2026-04-23', 'oca-menaion');
INSERT INTO _guard_gl040_george VALUES ('insert litya 0', 1, changes());

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
VALUES ((SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George'), 'aposticha', 2, 4, '(from the Menaion, for St. George) (Called from on high)',
  'Thou hast borne the shield of Christ and wast consumed by fire for His sake. Thou didst despise the corruption of idolatry, crying out to thy tormentors: “I am enlisted in the army of Christ my King! Neither beast nor wheel, neither fire nor sword, can separate me from the love of Christ!”' || char(10) || 'Pray that He will enlighten and save our souls!',
  '2026-04-23', 'oca-menaion');
INSERT INTO _guard_gl040_george VALUES ('insert aposticha 2', 1, changes());

INSERT INTO stichera (commemoration_id, section, "order", tone, label, text, source_date, source)
VALUES ((SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George'), 'aposticha', 3, 4, '(from the Menaion, for St. George) (Called from on high)',
  'Thou wearest a crown of victory, O George, for thou hast mocked the fury of thy torturers. Thou didst finish thine ordeal in true faith. Therefore we honor thy memory with garlands of psalms and wreaths of songs, and we salute thy venerable relics, embracing them with faith. As thou standest before the throne of Christ in thy robe of light,' || char(10) || 'pray that He will enlighten and save our souls!',
  '2026-04-23', 'oca-menaion');
INSERT INTO _guard_gl040_george VALUES ('insert aposticha 3', 1, changes());

-- Final shape: Lord I Call 6 rows (0, 4-8), Aposticha 4 (0-3), Litya 4 (0-3).
INSERT INTO _guard_gl040_george
  SELECT 'final lordICall', 6, count(*) FROM stichera WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George') AND section = 'lordICall';
INSERT INTO _guard_gl040_george
  SELECT 'final aposticha', 4, count(*) FROM stichera WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George') AND section = 'aposticha';
INSERT INTO _guard_gl040_george
  SELECT 'final litya', 4, count(*) FROM stichera WHERE commemoration_id = (SELECT id FROM commemorations WHERE month = 4 AND day = 23 AND title = 'Greatmartyr, Victory-bearer, and Wonderworker George') AND section = 'litya';

DROP TABLE _guard_gl040_george;
COMMIT;
