-- Troparia: scraped footnote digits deleted; the Nativity troparion (thee/thy)
-- becomes OCA's own text on the 7 days of the feast.
--
-- 1. FOOTNOTE DIGITS. oca.org prints footnote references as superscript
--    digits; the scrape kept them as plain text glued to the word
--    ("the Dayspring2 from on High", "A great exploit2 of faith"). 94 troparia
--    rows carried one. drift:check's FOOTNOTE_RE only caught a digit AFTER
--    punctuation ("waters,1", swept 2026-12-13), never one glued to a letter;
--    it now catches both (server-lib/overlays/drift.js). Every hit was read:
--    all are footnotes, none is text. Stichera: none.
--    Seen on production 2026-12-13: 86 of 108 renders Dec 24 - Jan 1 printed
--    "Dayspring2" (Vespers 12-24..30, Liturgy 12-26..31, Matins 12-31).
--
-- 2. NATIVITY TROPARION, tt. Rows 'algorithmic-yy2tt' are our machine
--    conversion of OCA's modern-language Menaion, and it rendered the object
--    "You" as a subject: "and to know Thou, the Dayspring2 from on High". OCA's
--    own thee/thy text for these days is a different translation:
--      reference/scrape/2024-12-26.docx and 2025-12-28.docx (OCA service texts,
--      afterfeast): "Thy Nativity, O Christ our God, / has shone to the world
--      the light of wisdom! ... and to know Thee, the Orient from on high.//
--      O Lord, glory to Thee!"
--    variable-sources/menaion/december-25.json holds it verbatim, and 12-25
--    itself already sings it. The 7 tt rows (12-25..12-31) take that text
--    ("//" musical mark dropped, as stored rows carry none) and source
--    'oca-menaion'. The 7 yy rows are OCA's genuine modern Menaion
--    ("Light of knowledge ... Dayspring"): digit deleted only.
--
-- Guards: each statement matches one row by id AND its exact current text and
-- must change exactly 1 row. A second application matches nothing and aborts.
-- No parish override (fixed-texts/variant-library _target.expect) pins any of
-- these rows; the Raphaela layer pairs stichera only.
BEGIN;
CREATE TEMP TABLE _guard_trop_footnotes (
  step TEXT NOT NULL, want INTEGER NOT NULL, got INTEGER NOT NULL,
  CHECK (got = want)
);

-- 2. Nativity troparion, tt: OCA's own text.
UPDATE troparia SET text = 'Thy Nativity, O Christ our God,
has shone to the world the light of wisdom!
For by it, those who worshipped the stars,
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thee, the Orient from on high.
O Lord, glory to Thee!', source = 'oca-menaion'
 WHERE id = 40831 AND text = 'Thy Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thou, the Dayspring2 from on High.
O Lord, glory to Thee!';
INSERT INTO _guard_trop_footnotes VALUES ('nativity tt 40831', 1, changes());
UPDATE troparia SET text = 'Thy Nativity, O Christ our God,
has shone to the world the light of wisdom!
For by it, those who worshipped the stars,
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thee, the Orient from on high.
O Lord, glory to Thee!', source = 'oca-menaion'
 WHERE id = 40836 AND text = 'Thy Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thou, the Dayspring2 from on High.
O Lord, glory to Thee!';
INSERT INTO _guard_trop_footnotes VALUES ('nativity tt 40836', 1, changes());
UPDATE troparia SET text = 'Thy Nativity, O Christ our God,
has shone to the world the light of wisdom!
For by it, those who worshipped the stars,
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thee, the Orient from on high.
O Lord, glory to Thee!', source = 'oca-menaion'
 WHERE id = 40854 AND text = 'Thy Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thou, the Dayspring2 from on High.
O Lord, glory to Thee!';
INSERT INTO _guard_trop_footnotes VALUES ('nativity tt 40854', 1, changes());
UPDATE troparia SET text = 'Thy Nativity, O Christ our God,
has shone to the world the light of wisdom!
For by it, those who worshipped the stars,
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thee, the Orient from on high.
O Lord, glory to Thee!', source = 'oca-menaion'
 WHERE id = 40859 AND text = 'Thy Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thou, the Dayspring2 from on High.
O Lord, glory to Thee!';
INSERT INTO _guard_trop_footnotes VALUES ('nativity tt 40859', 1, changes());
UPDATE troparia SET text = 'Thy Nativity, O Christ our God,
has shone to the world the light of wisdom!
For by it, those who worshipped the stars,
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thee, the Orient from on high.
O Lord, glory to Thee!', source = 'oca-menaion'
 WHERE id = 40868 AND text = 'Thy Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thou, the Dayspring2 from on High.
O Lord, glory to Thee!';
INSERT INTO _guard_trop_footnotes VALUES ('nativity tt 40868', 1, changes());
UPDATE troparia SET text = 'Thy Nativity, O Christ our God,
has shone to the world the light of wisdom!
For by it, those who worshipped the stars,
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thee, the Orient from on high.
O Lord, glory to Thee!', source = 'oca-menaion'
 WHERE id = 40877 AND text = 'Thy Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thou, the Dayspring2 from on High.
O Lord, glory to Thee!';
INSERT INTO _guard_trop_footnotes VALUES ('nativity tt 40877', 1, changes());
UPDATE troparia SET text = 'Thy Nativity, O Christ our God,
has shone to the world the light of wisdom!
For by it, those who worshipped the stars,
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thee, the Orient from on high.
O Lord, glory to Thee!', source = 'oca-menaion'
 WHERE id = 40893 AND text = 'Thy Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore Thee,
the Sun of Righteousness,
and to know Thou, the Dayspring2 from on High.
O Lord, glory to Thee!';
INSERT INTO _guard_trop_footnotes VALUES ('nativity tt 40893', 1, changes());

-- 1. Footnote digits glued to a word.
-- 242 (yy): desires1
UPDATE troparia SET text = 'Be glad, O desert which hast not given birth; be of good cheer, you who have not travailed; for a man of desires has multiplied your spiritual children and planted them in piety, and through abstinence, he brought them unto the perfection of the virtues. Through his supplications, O Christ our God, make our life peaceful.'
 WHERE id = 242 AND text = 'Be glad, O desert which hast not given birth; be of good cheer, you who have not travailed; for a man of desires1 has multiplied your spiritual children and planted them in piety, and through abstinence, he brought them unto the perfection of the virtues. Through his supplications, O Christ our God, make our life peaceful.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 242', 1, changes());
-- 248 (yy): exploit2
UPDATE troparia SET text = 'A great exploit of faith;
bound by the ice, as if by the water of rest,
Saints Innas, Pinnas, and Rimmas rejoiced,
but the torturer, in his foolish frenzy, tried to destroy the fruits of their vineyard;
nevertheless to this day, Christ accepts holy clusters from the Slavic peoples,
and crowns the Slavic Protomartyrs with crowns.
Therefore, as the children of the faithful you nurtured,
we thank and implore you, O Saints:
"By your prayers, fervently entreat Him,
so that we also, in the Spirit of truth, may be zealous for God."'
 WHERE id = 248 AND text = 'A great exploit2  of faith;
bound by the ice, as if by the water of rest,
Saints Innas, Pinnas, and Rimmas rejoiced,
but the torturer, in his foolish frenzy, tried to destroy the fruits of their vineyard;
nevertheless to this day, Christ accepts holy clusters from the Slavic peoples,
and crowns the Slavic Protomartyrs with crowns.
Therefore, as the children of the faithful you nurtured,
we thank and implore you, O Saints:
"By your prayers, fervently entreat Him,
so that we also, in the Spirit of truth, may be zealous for God."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 248', 1, changes());
-- 323 (yy): face1
UPDATE troparia SET text = 'Assuage the sickness of my much-sighing soul,
you who wipe away every tear from the face of the earth:
for you drive away the sicknesses of mankind,
and end the despondency of sinners.
Through you, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.'
 WHERE id = 323 AND text = 'Assuage the sickness of my much-sighing soul,
you who wipe away every tear from the face1 of the earth:
for you drive away the sicknesses of mankind,
and end the despondency of sinners.
Through you, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 323', 1, changes());
-- 394 (yy): Evangelίstria2
UPDATE troparia SET text = '(Podoben: "O victorious leader...")
We celebrate the discovery of your all-holy Evangelίstria Icon,
and we praise your beneficence;
for from it you pour forth abundant grace on all,
and grant healing to all who cry to you: "Hail, Bride who knew not wedlock."'
 WHERE id = 394 AND text = '(Podoben: "O victorious leader...")
We celebrate the discovery of your all-holy Evangelίstria2 Icon,
and we praise your beneficence;
for from it you pour forth abundant grace on all,
and grant healing to all who cry to you: "Hail, Bride who knew not wedlock."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 394', 1, changes());
-- 518 (yy): Liubov1
UPDATE troparia SET text = 'You were called Liubov in Holy Baptism, and you knew the love of Christ in your life;
you served God and man with love, and you acquired great boldness;
we also resort to you continuously, crying out from the depths of our hearts:
"Pray to the Lord, O Blessed godly-wise Liubov,
that He grant peace to the world and great mercy to our souls."'
 WHERE id = 518 AND text = 'You were called Liubov1 in Holy Baptism, and you knew the love of Christ in your life;
you served God and man with love, and you acquired great boldness;
we also resort to you continuously, crying out from the depths of our hearts:
"Pray to the Lord, O Blessed godly-wise Liubov,
that He grant peace to the world and great mercy to our souls."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 518', 1, changes());
-- 525 (yy): blameless1
UPDATE troparia SET text = 'Let us the faithful lovingly glorify the blameless shepherd
and preacher of faith among the peoples of Mongolia,
the glory and adornment of the flock of Irkutsk,
for he is the guardian of Siberia and intercessor for our souls.'
 WHERE id = 525 AND text = 'Let us the faithful lovingly glorify the blameless1 shepherd
and preacher of faith among the peoples of Mongolia,
the glory and adornment of the flock of Irkutsk,
for he is the guardian of Siberia and intercessor for our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 525', 1, changes());
-- 712 (yy): good1
UPDATE troparia SET text = 'In the love of the living brethren,
you beheld the Hater of good who defeated you, turning you toward enmity,
but knowing your previous works, the Lord, the fountain of love,
turned you once more toward brotherly love, in which you lived, O God pleaser.
Pray for us, that we may live in brotherly love.'
 WHERE id = 712 AND text = 'In the love of the living brethren,
you beheld the Hater of good1 who defeated you, turning you toward enmity,
but knowing your previous works, the Lord, the fountain of love,
turned you once more toward brotherly love, in which you lived, O God pleaser.
Pray for us, that we may live in brotherly love.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 712', 1, changes());
-- 775 (yy): Trinity1
UPDATE troparia SET text = 'From your youth, O most wise one, you disdained worldly vanity and forsook corruptible treasures,
neither did you love perishable clothing,
but you received the Holy Angelic Schema with reverence and preserved it with a clear conscience, and with good works.
Even before your death you became a temple of the Holy Trinity because of your godly life,
and you enlightened the faithful who came to you;
therefore we all cry out to you: "Rejoice, Father Gerasimos, worthy of special reverence."'
 WHERE id = 775 AND text = 'From your youth, O most wise one, you disdained worldly vanity and forsook corruptible treasures,
neither did you love perishable clothing,
but you received the Holy Angelic Schema with reverence and preserved it with a clear conscience, and with good works.
Even before your death you became a temple of the Holy Trinity1 because of your godly life,
and you enlightened the faithful who came to you;
therefore we all cry out to you: "Rejoice, Father Gerasimos, worthy of special reverence."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 775', 1, changes());
-- 1139 (yy): temple1
UPDATE troparia SET text = 'From your youth, O blessed one, you devoted yourself entirely to the Lord,
always obeying God and resisting the devil, you overcame sinful passions,
thereby becoming a temple of God and you built a beautiful monastery for the glory of the Most Holy Trinity,
and for Christ''s flock gathered in them, O God-pleaser, you departed to the eternal abodes, O Father Daniel.
Entreat the tri-hypostatic God, one in essence, for the salvation of our souls.'
 WHERE id = 1139 AND text = 'From your youth, O blessed one, you devoted yourself entirely to the Lord,
always obeying God and resisting the devil, you overcame sinful passions,
thereby becoming a temple1 of God and you built a beautiful monastery for the glory of the Most Holy Trinity,
and for Christ''s flock gathered in them, O God-pleaser, you departed to the eternal abodes, O Father Daniel.
Entreat the tri-hypostatic God, one in essence, for the salvation of our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1139', 1, changes());
-- 1253 (yy): yoke1
UPDATE troparia SET text = 'As a bright star, you have shone forth now in the Russian lands, O Father,
having settled in the wilderness, you wished to walk with diligence in the footsteps of Christ;
and taking up His holy yoke, the revered Cross, on your shoulder,
you mortified the waywardness of the flesh through your ascetic struggles.
Therefore, we pray to you: "Save your flock, which you have gathered, O wise one,
so that we may cry out to you: "Hail, Venerable Father Alexander."'
 WHERE id = 1253 AND text = 'As a bright star, you have shone forth now in the Russian lands, O Father,
having settled in the wilderness, you wished to walk with diligence in the footsteps of Christ;
and taking up His holy yoke1, the revered Cross, on your shoulder,
you mortified the waywardness of the flesh through your ascetic struggles.
Therefore, we pray to you: "Save your flock, which you have gathered, O wise one,
so that we may cry out to you: "Hail, Venerable Father Alexander."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1253', 1, changes());
-- 1345 (yy): Maramureş1
UPDATE troparia SET text = 'Great servant of God, Holy Hierarch Father Joseph,
we honor and remember your name in songs.
For by confessing Christ in Maramureş and defending the true Faith,
you became the protector of your flock.
Therefore, pray to Christ God to save our souls.'
 WHERE id = 1345 AND text = 'Great servant of God, Holy Hierarch Father Joseph,
we honor and remember your name in songs.
For by confessing Christ in Maramureş1 and defending the true Faith,
you became the protector of your flock.
Therefore, pray to Christ God to save our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1345', 1, changes());
-- 1354 (yy): above1, Scribes2, fervent3
UPDATE troparia SET text = '(Podoben: "You appeared to your flock as a rule of faith...")
You visited Christ the Lord in the night,
and were born from above being received, as it were, as a secret Apostle.
With good courage you disputed with the Pharisees and Scribes
and followed the Savior.
Taking Him dead from the Cross,
you wrapped Him in cloths with myrrh and laid Him in the tomb,
O fervent Νikόdēmos.'
 WHERE id = 1354 AND text = '(Podoben: "You appeared to your flock as a rule of faith...")
You visited Christ the Lord in the night,
and were born from above1 being received, as it were, as a secret Apostle.
With good courage you disputed with the Pharisees and Scribes2
and followed the Savior.
Taking Him dead from the Cross,
you wrapped Him in cloths with myrrh and laid Him in the tomb,
O fervent3 Νikόdēmos.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1354', 1, changes());
-- 1374 (yy): enemy1
UPDATE troparia SET text = 'By Divine command, the Holy Nine Martyrs from various cities were united in a single alliance, and courageously suffered martyrdom for Christ;
by your patience, the invisible enemy was defeated,
the wicked princes and tormentors were put to shame,
the spiritual fire of love for God was kindled, and the material fire which tormented you was cooled.
Therefore, grace has been given unto you by Christ God to heal the plague,
and we pray that you will save us from it, and from other afflictions, by your protection.'
 WHERE id = 1374 AND text = 'By Divine command, the Holy Nine Martyrs from various cities were united in a single alliance, and courageously suffered martyrdom for Christ;
by your patience, the invisible enemy1  was defeated,
the wicked princes and tormentors were put to shame,
the spiritual fire of love for God was kindled, and the material fire which tormented you was cooled.
Therefore, grace has been given unto you by Christ God to heal the plague,
and we pray that you will save us from it, and from other afflictions, by your protection.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1374', 1, changes());
-- 1375 (yy): sunned2
UPDATE troparia SET text = 'The steadfast and most radiant Nine Martyrs,
confessing the three-sunned God at His judgment seat they cried out:
"We offer to You our blood, our souls, and our bodies, as an unblemished sacrifice, O Master."'
 WHERE id = 1375 AND text = 'The steadfast and most radiant Nine Martyrs,
confessing the three-sunned2 God at His judgment seat they cried out:
"We offer to You our blood, our souls, and our bodies, as an unblemished sacrifice, O Master."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1375', 1, changes());
-- 1465 (yy): Mountain1
UPDATE troparia SET text = 'Now the image of Your Cross has shone brighter than the sun,
spreading from the Holy Mountain to the Place of the Skull,
and in it O Savior, You revealed Your power, thereby strengthening us.
Keep us always in peace, through the intercessions of the Theotokos, O Christ God, and save us.'
 WHERE id = 1465 AND text = 'Now the image of Your Cross has shone brighter than the sun,
spreading from the Holy Mountain1 to the Place of the Skull,
and in it O Savior, You revealed Your power, thereby strengthening us.
Keep us always in peace, through the intercessions of the Theotokos, O Christ God, and save us.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1465', 1, changes());
-- 1581 (yy): vine1
UPDATE troparia SET text = 'Today, on the glorious day of your remembrance, joy shines forth for the faithful,
for you sprouted forth as a good branch of the vine and offered yourself as comely fruit to Christ.
Therefore, after you were murdered, He preserved your blood-stained body incorrupt.
O noble Saint Demetrios, keep all Orthodox Christians unharmed, for you are their confirmation.'
 WHERE id = 1581 AND text = 'Today, on the glorious day of your remembrance, joy shines forth for the faithful,
for you sprouted forth as a good branch of the vine1  and offered yourself as comely fruit to Christ.
Therefore, after you were murdered, He preserved your blood-stained body incorrupt.
O noble Saint Demetrios, keep all Orthodox Christians unharmed, for you are their confirmation.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1581', 1, changes());
-- 1703 (yy): body1
UPDATE troparia SET text = '(Podoben: "Be quick to anticipate...")
He Who called you from earth into the heavenly abodes,
keeps your body incorrupt even after your death, O righteous John;
for you were taken as a prisoner into Asia
where you also won Christ as your friend.
Therefore, entreat Him that our souls may be saved.'
 WHERE id = 1703 AND text = '(Podoben: "Be quick to anticipate...")
He Who called you from earth into the heavenly abodes,
keeps your body1 incorrupt even after your death, O righteous John;
for you were taken as a prisoner into Asia
where you also won Christ as your friend.
Therefore, entreat Him that our souls may be saved.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1703', 1, changes());
-- 1762 (yy): Knowledge2
UPDATE troparia SET text = '(Podoben: "Today the Virgin...")
As a breath from Paradise, the dew descending upon Aermon,
Christ the Power and the Peace and Wisdom of God the Father,
came upon your thirsting spirit, O Martyr Justin,
making you a Fount of Knowledge for all the faithful,
when with true valor you endured death as a Martyr, to live forever in Christ.'
 WHERE id = 1762 AND text = '(Podoben: "Today the Virgin...")
As a breath from Paradise, the dew descending upon Aermon,
Christ the Power and the Peace and Wisdom of God the Father,
came upon your thirsting spirit, O Martyr Justin,
making you a Fount of Knowledge2 for all the faithful,
when with true valor you endured death as a Martyr, to live forever in Christ.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1762', 1, changes());
-- 1812 (yy): virtues1
UPDATE troparia SET text = 'You grew up up devoutly, like a sprout from a pious root,
and though you reposed at a young age,
you fulfilled long years by your virtues O Right-Believing Prince Theodore.
Therefore entreat Him Who governs time, that by your prayers He may grant us long life,
and bestow upon our country great and abundant mercy.
1 He, being made perfect in a short time, fulfilled a long time (Wisdom of Solomon 4:13).'
 WHERE id = 1812 AND text = 'You grew up up devoutly, like a sprout from a pious root,
and though you reposed at a young age,
you fulfilled long years by your virtues1 O Right-Believing Prince Theodore.
Therefore entreat Him Who governs time, that by your prayers He may grant us long life,
and bestow upon our country great and abundant mercy.
1 He, being made perfect in a short time, fulfilled a long time (Wisdom of Solomon 4:13).';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 1812', 1, changes());
-- 2328 (yy): wall1
UPDATE troparia SET text = 'O Most Holy Theotokos,
we your servants, having you as an Indestructible wall
and a fountain of miracles, the power of our enemies is overthrown.
Therefore, we entreat you:
"Give peace to your city and great mercy to our souls."'
 WHERE id = 2328 AND text = 'O Most Holy Theotokos,
we your servants, having you as an Indestructible wall1
and a fountain of miracles, the power of our enemies is overthrown.
Therefore, we entreat you:
"Give peace to your city and great mercy to our souls."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 2328', 1, changes());
-- 2448 (yy): tree1
UPDATE troparia SET text = 'Like the barren fig tree I, the accursed one, do not bear the fruit of humility at all,
and I fear being cut down, but beholding your wonderworking Tenderness Icon,
O Sovereign Lady, I sigh from my heart and cry out:
"Have mercy on me, who am hard-hearted, O Merciful one.
Bless me and grant me spiritual and heartfelt humility."'
 WHERE id = 2448 AND text = 'Like the barren fig tree1  I, the accursed one, do not bear the fruit of humility at all,
and I fear being cut down, but beholding your wonderworking Tenderness Icon,
O Sovereign Lady, I sigh from my heart and cry out:
"Have mercy on me, who am hard-hearted, O Merciful one.
Bless me and grant me spiritual and heartfelt humility."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 2448', 1, changes());
-- 2660 (yy): unsleeping1
UPDATE troparia SET text = 'Neither the tomb, nor death had power over the Theotokos,
who is unsleeping in her intercessions and an unchanging hope in her protection.
For as the Mother of Life,
she was translated into life by Him who dwelt in her ever-virginal womb.'
 WHERE id = 2660 AND text = 'Neither the tomb, nor death had power over the Theotokos,
who is unsleeping1 in her intercessions and an unchanging hope in her protection.
For as the Mother of Life,
she was translated into life by Him who dwelt in her ever-virginal womb.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 2660', 1, changes());
-- 2764 (yy): virgins1
UPDATE troparia SET text = 'You were filled with heavenly meekness, silence, and unearthly joy,
young and unseen until now, O virgin of Diveyevo, our venerable Mother Martha;
you were tonsured into the Great Schema by Saint Seraphim,
therefore you dwell with the wise virgins in heaven,
and with the Angels, you always stand before the Ruler of All.'
 WHERE id = 2764 AND text = 'You were filled with heavenly meekness, silence, and unearthly joy,
young and unseen until now, O virgin of Diveyevo, our venerable Mother Martha;
you were tonsured into the Great Schema by Saint Seraphim,
therefore you dwell with the wise virgins1 in heaven,
and with the Angels, you always stand before the Ruler of All.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 2764', 1, changes());
-- 2823 (yy): unacquisitive2
UPDATE troparia SET text = 'Desiring heavenly beauty, you diligently forsook earthly bodily pleasures,
while living the angelic life in the unacquisitive world,
and after death, Blessed Pelagia, Paraskeva, and Maria
pray unceasingly to Christ God for all of us.'
 WHERE id = 2823 AND text = 'Desiring heavenly beauty, you diligently forsook earthly bodily pleasures,
while living the angelic life in the unacquisitive2 world,
and after death, Blessed Pelagia, Paraskeva, and Maria
pray unceasingly to Christ God for all of us.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 2823', 1, changes());
-- 2836 (yy): yourself1
UPDATE troparia SET text = 'Taking the yoke of Christ upon yourself from your youth, O Venerable Father Job,
for many years you contested in the field of piety at Ugornitsky Monastery on the island of Dubensk;
and arriving at Pochaev Mountain, marked by the healing footprint of the Most Holy Theotokos,
you often enclosed yourself in a narrow rock cave, for the sake of divine contemplation and prayers.
Strengthened by the grace of God,
you labored courageously for the good of Christ''s Church and of your community,
against the enemies of Orthodoxy, and for Christian piety,
as well as instructing a multitude of monks,
whom you brought as victors to our Master and God.
Entreat Him that our souls may be saved.'
 WHERE id = 2836 AND text = 'Taking the yoke of Christ upon yourself1 from your youth, O Venerable Father Job,
for many years you contested in the field of piety at Ugornitsky Monastery on the island of Dubensk;
and arriving at Pochaev Mountain, marked by the healing footprint of the Most Holy Theotokos,
you often enclosed yourself in a narrow rock cave, for the sake of divine contemplation and prayers.
Strengthened by the grace of God,
you labored courageously for the good of Christ''s Church and of your community,
against the enemies of Orthodoxy, and for Christian piety,
as well as instructing a multitude of monks,
whom you brought as victors to our Master and God.
Entreat Him that our souls may be saved.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 2836', 1, changes());
-- 2863 (yy): yoke1
UPDATE troparia SET text = 'As a bright star, you have shone forth now in the Russian lands, O Father,
having settled in the wilderness, you wished to walk with diligence in the footsteps of Christ;
and taking up His holy yoke, the revered Cross, on your shoulder,
you mortified the waywardness of the flesh through your ascetic struggles.
Therefore, we pray to you: "Save your flock, which you have gathered, O wise one,
so that we may cry out to you: "Hail, Venerable Father Alexander."'
 WHERE id = 2863 AND text = 'As a bright star, you have shone forth now in the Russian lands, O Father,
having settled in the wilderness, you wished to walk with diligence in the footsteps of Christ;
and taking up His holy yoke1, the revered Cross, on your shoulder,
you mortified the waywardness of the flesh through your ascetic struggles.
Therefore, we pray to you: "Save your flock, which you have gathered, O wise one,
so that we may cry out to you: "Hail, Venerable Father Alexander."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 2863', 1, changes());
-- 3026 (yy): Neva1
UPDATE troparia SET text = 'You left the world to follow in Christ’s footsteps,
reaching Lake Neva and the island of Valaam.
There you lived the angelic life
and were translated to the heavenly bridal chamber.
As you stand with the Angels remember the children whom you have gathered,
that we may joyfully cry to you:
Rejoice, blessed Fathers Sergius and Herman!”'
 WHERE id = 3026 AND text = 'You left the world to follow in Christ’s footsteps,
reaching Lake Neva1 and the island of Valaam.
There you lived the angelic life
and were translated to the heavenly bridal chamber.
As you stand with the Angels remember the children whom you have gathered,
that we may joyfully cry to you:
Rejoice, blessed Fathers Sergius and Herman!”';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3026', 1, changes());
-- 3093 (yy): trimmed1
UPDATE troparia SET text = '(Slavic usage)
You loved your Bridegroom Christ,
and your lamp was well trimmed shining with virtue, O All-praised Euphēmia,
and so you went in with Him to the wedding feast,
receiving from Him a crown of martyrdom.
Deliver us from misfortune, who revere your memory with faith.'
 WHERE id = 3093 AND text = '(Slavic usage)
You loved your Bridegroom Christ,
and your lamp was well trimmed1 shining with virtue, O All-praised Euphēmia,
and so you went in with Him to the wedding feast,
receiving from Him a crown of martyrdom.
Deliver us from misfortune, who revere your memory with faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3093', 1, changes());
-- 3224 (yy): face1
UPDATE troparia SET text = 'Assuage the sickness of my much-sighing soul,
you who wipe away every tear from the face of the earth:
for you drive away the sicknesses of mankind,
and end the despondency of sinners.
Through you, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.'
 WHERE id = 3224 AND text = 'Assuage the sickness of my much-sighing soul,
you who wipe away every tear from the face1 of the earth:
for you drive away the sicknesses of mankind,
and end the despondency of sinners.
Through you, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3224', 1, changes());
-- 3380 (yy): face1
UPDATE troparia SET text = 'Assuage the sickness of my much-sighing soul,
you who wipe away every tear from the face of the earth:
for you drive away the sicknesses of mankind,
and end the despondency of sinners.
Through you, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.'
 WHERE id = 3380 AND text = 'Assuage the sickness of my much-sighing soul,
you who wipe away every tear from the face1 of the earth:
for you drive away the sicknesses of mankind,
and end the despondency of sinners.
Through you, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3380', 1, changes());
-- 3636 (yy): praise1
UPDATE troparia SET text = 'By making prosphora with your hands, and unceasing psalmody with your lips,
you offered a sacrifice of praise to the Lord, together with the honorable Νikόdēmos.
O blessed Spyridon, with him entreat Christ God for our souls.'
 WHERE id = 3636 AND text = 'By making prosphora with your hands, and unceasing psalmody with your lips,
you offered a sacrifice of praise1 to the Lord, together with the honorable Νikόdēmos.
O blessed Spyridon, with him entreat Christ God for our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3636', 1, changes());
-- 3685 (yy): Zachariah1
UPDATE troparia SET text = '(Original Melody)
Your confession of the Divine Faith,
has shown you to the Church as another Paul, and a zealot among priests;
the righteous blood of Abel and Zachariah cries out to the Lord with yours.
O Venerable Father,
entreat Christ God to grant us great mercy.'
 WHERE id = 3685 AND text = '(Original Melody)
Your confession of the Divine Faith,
has shown you to the Church as another Paul, and a zealot among priests;
the righteous blood of Abel and Zachariah1 cries out to the Lord with yours.
O Venerable Father,
entreat Christ God to grant us great mercy.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3685', 1, changes());
-- 3691 (yy): podvig1
UPDATE troparia SET text = 'From your youth, you took up the yoke of Christ with zeal,
by the podvig of vigil, fasting and prayer, you became renowned.
Therefore, you were called by God to serve the Church in the newly-enlightened kingdom of Kazan,
together with the Hierarch Gouria.
You became the head of the Monastery you founded in the city of Sviyazhsk,
and a worthy successor of the primate.
Standing before the Master''s Throne in spirit,
pray, O Hierarch Herman,
together with the Hierarch Guria,
that the Orthodox flock may flourish in piety,
and that the darkness of the heterodox may be dispersed by the light of faith.'
 WHERE id = 3691 AND text = 'From your youth, you took up the yoke of Christ with zeal,
by the podvig1 of vigil, fasting and prayer, you became renowned.
Therefore, you were called by God to serve the Church in the newly-enlightened kingdom of Kazan,
together with the Hierarch Gouria.
You became the head of the Monastery you founded in the city of Sviyazhsk,
and a worthy successor of the primate.
Standing before the Master''s Throne in spirit,
pray, O Hierarch Herman,
together with the Hierarch Guria,
that the Orthodox flock may flourish in piety,
and that the darkness of the heterodox may be dispersed by the light of faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3691', 1, changes());
-- 3788 (yy): Faith1
UPDATE troparia SET text = 'Today we celebrate joyously the remembrance of the appearance of your wonderworking Icon on the Cross, O Sovereign Lady,
which became the shield of the Orthodox Faith in the days of severe trials,
strengthening and saving all those who come to you with faith.
Therefore, we pray earnestly:
"Always be our Protector."'
 WHERE id = 3788 AND text = 'Today we celebrate joyously the remembrance of the appearance of your wonderworking Icon on the Cross, O Sovereign Lady,
which became the shield of the Orthodox Faith1 in the days of severe trials,
strengthening and saving all those who come to you with faith.
Therefore, we pray earnestly:
"Always be our Protector."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3788', 1, changes());
-- 3869 (yy): Know2
UPDATE troparia SET text = 'Know your brethren, O Russian Joseph,
reigning not in Egypt, but in Heaven,
O right-believing Prince Alexander,
and accept their prayers, multiplying the number of fruits to men by the fruits of the land under your authority,
and by praying for all Orthodox Christians in the struggle against their enemies by providing help.'
 WHERE id = 3869 AND text = 'Know2 your brethren, O Russian Joseph,
reigning not in Egypt, but in Heaven,
O right-believing Prince Alexander,
and accept their prayers, multiplying the number of fruits to men by the fruits of the land under your authority,
and by praying for all Orthodox Christians in the struggle against their enemies by providing help.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3869', 1, changes());
-- 3910 (yy): irreproachable1
UPDATE troparia SET text = 'Let us the faithful lovingly glorify the irreproachable shepherd
and preacher of faith among the peoples of Mongolia,
the glory and adornment of the flock of Irkutsk,
for he is the guardian of Siberia and intercessor for our souls.'
 WHERE id = 3910 AND text = 'Let us the faithful lovingly glorify the irreproachable1 shepherd
and preacher of faith among the peoples of Mongolia,
the glory and adornment of the flock of Irkutsk,
for he is the guardian of Siberia and intercessor for our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 3910', 1, changes());
-- 4019 (yy): unblemished1
UPDATE troparia SET text = '(Podoben: "O Victorious Leader...")
From your youth you were offered to God  as an unblemished sacrifice because of your virtue,
having been dedicated to Him before your birth, O blessed Savva.
You were an adornment of monastics and a praiseworthy citizen of the desert.
Therefore, we cry to you:  "Hail, greatly renowned Father."'
 WHERE id = 4019 AND text = '(Podoben: "O Victorious Leader...")
From your youth you were offered to God  as an unblemished1 sacrifice because of your virtue,
having been dedicated to Him before your birth, O blessed Savva.
You were an adornment of monastics and a praiseworthy citizen of the desert.
Therefore, we cry to you:  "Hail, greatly renowned Father."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4019', 1, changes());
-- 4216 (yy): Dayspring2
UPDATE troparia SET text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring from on High.
O Lord, glory to You!'
 WHERE id = 4216 AND text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring2 from on High.
O Lord, glory to You!';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4216', 1, changes());
-- 4219 (yy): Dayspring2
UPDATE troparia SET text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring from on High.
O Lord, glory to You!'
 WHERE id = 4219 AND text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring2 from on High.
O Lord, glory to You!';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4219', 1, changes());
-- 4237 (yy): Dayspring2
UPDATE troparia SET text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring from on High.
O Lord, glory to You!'
 WHERE id = 4237 AND text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring2 from on High.
O Lord, glory to You!';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4237', 1, changes());
-- 4239 (yy): fury1
UPDATE troparia SET text = '(Podoben: "Go quickly before...")
Your head is crowned with a royal diadem,
because of the struggles you endured for Christ God, O first of the Martyrs to suffer;
for when you rebuked the fury of the Jews,
you saw your Savior at the Father''s right hand.
Always pray to Him for our souls.'
 WHERE id = 4239 AND text = '(Podoben: "Go quickly before...")
Your head is crowned with a royal diadem,
because of the struggles you endured for Christ God, O first of the Martyrs to suffer;
for when you rebuked the fury1 of the Jews,
you saw your Savior at the Father''s right hand.
Always pray to Him for our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4239', 1, changes());
-- 4243 (yy): Dayspring2
UPDATE troparia SET text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring from on High.
O Lord, glory to You!'
 WHERE id = 4243 AND text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring2 from on High.
O Lord, glory to You!';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4243', 1, changes());
-- 4252 (yy): Dayspring2
UPDATE troparia SET text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring from on High.
O Lord, glory to You!'
 WHERE id = 4252 AND text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring2 from on High.
O Lord, glory to You!';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4252', 1, changes());
-- 4264 (yy): Dayspring2
UPDATE troparia SET text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring from on High.
O Lord, glory to You!'
 WHERE id = 4264 AND text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring2 from on High.
O Lord, glory to You!';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4264', 1, changes());
-- 4278 (yy): temple1
UPDATE troparia SET text = 'From your youth, O blessed one, you devoted yourself entirely to the Lord,
always obeying God and resisting the devil, you overcame sinful passions,
thereby becoming a temple of God and you built a beautiful monastery for the glory of the Most Holy Trinity,
and for Christ''s flock gathered in them, O God-pleaser, you departed to the eternal abodes, O Father Daniel.
Entreat the tri-hypostatic God, one in essence, for the salvation of our souls.'
 WHERE id = 4278 AND text = 'From your youth, O blessed one, you devoted yourself entirely to the Lord,
always obeying God and resisting the devil, you overcame sinful passions,
thereby becoming a temple1 of God and you built a beautiful monastery for the glory of the Most Holy Trinity,
and for Christ''s flock gathered in them, O God-pleaser, you departed to the eternal abodes, O Father Daniel.
Entreat the tri-hypostatic God, one in essence, for the salvation of our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4278', 1, changes());
-- 4280 (yy): Dayspring2
UPDATE troparia SET text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring from on High.
O Lord, glory to You!'
 WHERE id = 4280 AND text = 'Your Nativity, O Christ our God,
has shone to the world the Light of knowledge;
for by it, those who worshipped the stars
were taught by a star to adore You,
the Sun of Righteousness,
and to know You, the Dayspring2 from on High.
O Lord, glory to You!';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4280', 1, changes());
-- 4286 (yy): Tazlău2
UPDATE troparia SET text = 'Forsaking the world in your youth,
you left your parental home with their blessing and entered Tazlău Monastery to serve in the house of the Lord,
where you made yourself an accomplished monk and then went to the hermitage,
making yourself a chosen vessel of the Spirit.
Therefore, we cry out to you:
"Rejoice, Holy Father Kyriakos, adornment of Moldova and boast of hesychasts."'
 WHERE id = 4286 AND text = 'Forsaking the world in your youth,
you left your parental home with their blessing and entered Tazlău2 Monastery to serve in the house of the Lord,
where you made yourself an accomplished monk and then went to the hermitage,
making yourself a chosen vessel of the Spirit.
Therefore, we cry out to you:
"Rejoice, Holy Father Kyriakos, adornment of Moldova and boast of hesychasts."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 4286', 1, changes());
-- 37068 (tt): exploit2
UPDATE troparia SET text = 'A great exploit of faith;
bound by the ice, as if by the water of rest,
Saints Innas, Pinnas, and Rimmas rejoiced,
but the torturer, in his foolish frenzy, tried to destroy the fruits of their vineyard;
nevertheless to this day, Christ accepts holy clusters from the Slavic peoples,
and crowns the Slavic Protomartyrs with crowns.
Therefore, as the children of the faithful you nurtured,
we thank and implore you, O Saints:
"By your prayers, fervently entreat Him,
so that we also, in the Spirit of truth, may be zealous for God."'
 WHERE id = 37068 AND text = 'A great exploit2  of faith;
bound by the ice, as if by the water of rest,
Saints Innas, Pinnas, and Rimmas rejoiced,
but the torturer, in his foolish frenzy, tried to destroy the fruits of their vineyard;
nevertheless to this day, Christ accepts holy clusters from the Slavic peoples,
and crowns the Slavic Protomartyrs with crowns.
Therefore, as the children of the faithful you nurtured,
we thank and implore you, O Saints:
"By your prayers, fervently entreat Him,
so that we also, in the Spirit of truth, may be zealous for God."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37068', 1, changes());
-- 37078 (tt): desires1
UPDATE troparia SET text = 'Be glad, O desert which hast not given birth; be of good cheer, thou who have not travailed; for a man of desires has multiplied thy spiritual children and planted them in piety, and through abstinence, he brought them unto the perfection of the virtues. Through his supplications, O Christ our God, make our life peaceful.'
 WHERE id = 37078 AND text = 'Be glad, O desert which hast not given birth; be of good cheer, thou who have not travailed; for a man of desires1 has multiplied thy spiritual children and planted them in piety, and through abstinence, he brought them unto the perfection of the virtues. Through his supplications, O Christ our God, make our life peaceful.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37078', 1, changes());
-- 37158 (tt): face1
UPDATE troparia SET text = 'Assuage the sickness of my much-sighing soul,
thou who wipe away every tear from the face of the earth:
for thou drive away the sicknesses of mankind,
and end the despondency of sinners.
Through thee, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.'
 WHERE id = 37158 AND text = 'Assuage the sickness of my much-sighing soul,
thou who wipe away every tear from the face1 of the earth:
for thou drive away the sicknesses of mankind,
and end the despondency of sinners.
Through thee, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37158', 1, changes());
-- 37207 (tt): Evangelίstria2
UPDATE troparia SET text = '(Podoben: "O victorious leader...")
We celebrate the discovery of thine all-holy Evangelίstria Icon,
and we praise thy beneficence;
for from it thou pour forth abundant grace on all,
and grant healing to all who cry to thee: "Hail, Bride who knew not wedlock."'
 WHERE id = 37207 AND text = '(Podoben: "O victorious leader...")
We celebrate the discovery of thine all-holy Evangelίstria2 Icon,
and we praise thy beneficence;
for from it thou pour forth abundant grace on all,
and grant healing to all who cry to thee: "Hail, Bride who knew not wedlock."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37207', 1, changes());
-- 37320 (tt): Liubov1
UPDATE troparia SET text = 'Thou wast called Liubov in Holy Baptism, and thou didst know the love of Christ in thy life;
thou didst serve God and man with love, and thou didst acquire great boldness;
we also resort to thee continuously, crying out from the depths of our hearts:
"Pray to the Lord, O Blessed godly-wise Liubov,
that He grant peace to the world and great mercy to our souls."'
 WHERE id = 37320 AND text = 'Thou wast called Liubov1 in Holy Baptism, and thou didst know the love of Christ in thy life;
thou didst serve God and man with love, and thou didst acquire great boldness;
we also resort to thee continuously, crying out from the depths of our hearts:
"Pray to the Lord, O Blessed godly-wise Liubov,
that He grant peace to the world and great mercy to our souls."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37320', 1, changes());
-- 37334 (tt): blameless1
UPDATE troparia SET text = 'Let us the faithful lovingly glorify the blameless shepherd
and preacher of faith among the peoples of Mongolia,
the glory and adornment of the flock of Irkutsk,
for he is the guardian of Siberia and intercessor for our souls.'
 WHERE id = 37334 AND text = 'Let us the faithful lovingly glorify the blameless1 shepherd
and preacher of faith among the peoples of Mongolia,
the glory and adornment of the flock of Irkutsk,
for he is the guardian of Siberia and intercessor for our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37334', 1, changes());
-- 37513 (tt): good1
UPDATE troparia SET text = 'In the love of the living brethren,
thou didst behold the Hater of good who defeated thee, turning thou toward enmity,
but knowing thy previous works, the Lord, the fountain of love,
turned thee once more toward brotherly love, in which thou didst live, O God pleaser.
Pray for us, that we may live in brotherly love.'
 WHERE id = 37513 AND text = 'In the love of the living brethren,
thou didst behold the Hater of good1 who defeated thee, turning thou toward enmity,
but knowing thy previous works, the Lord, the fountain of love,
turned thee once more toward brotherly love, in which thou didst live, O God pleaser.
Pray for us, that we may live in brotherly love.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37513', 1, changes());
-- 37570 (tt): Trinity1
UPDATE troparia SET text = 'From thy youth, O most wise one, thou didst disdain worldly vanity and forsook corruptible treasures,
neither did thou lovest perishable clothing,
but thou didst receive the Holy Angelic Schema with reverence and preserved it with a clear conscience, and with good works.
Even before thy death thou didst become a temple of the Holy Trinity because of thy godly life,
and thou didst enlighten the faithful who came to thee;
therefore we all cry out to thee: "Rejoice, Father Gerasimos, worthy of special reverence."'
 WHERE id = 37570 AND text = 'From thy youth, O most wise one, thou didst disdain worldly vanity and forsook corruptible treasures,
neither did thou lovest perishable clothing,
but thou didst receive the Holy Angelic Schema with reverence and preserved it with a clear conscience, and with good works.
Even before thy death thou didst become a temple of the Holy Trinity1 because of thy godly life,
and thou didst enlighten the faithful who came to thee;
therefore we all cry out to thee: "Rejoice, Father Gerasimos, worthy of special reverence."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37570', 1, changes());
-- 37924 (tt): temple1
UPDATE troparia SET text = 'From thy youth, O blessed one, thou didst devote thyself entirely to the Lord,
always obeying God and resisting the devil, thou didst overcome sinful passions,
thereby becoming a temple of God and thou didst build a beautiful monastery for the glory of the Most Holy Trinity,
and for Christ''s flock gathered in them, O God-pleaser, thou didst depart to the eternal abodes, O Father Daniel.
Entreat the tri-hypostatic God, one in essence, for the salvation of our souls.'
 WHERE id = 37924 AND text = 'From thy youth, O blessed one, thou didst devote thyself entirely to the Lord,
always obeying God and resisting the devil, thou didst overcome sinful passions,
thereby becoming a temple1 of God and thou didst build a beautiful monastery for the glory of the Most Holy Trinity,
and for Christ''s flock gathered in them, O God-pleaser, thou didst depart to the eternal abodes, O Father Daniel.
Entreat the tri-hypostatic God, one in essence, for the salvation of our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 37924', 1, changes());
-- 38025 (tt): yoke1
UPDATE troparia SET text = 'As a bright star, thou hast shone forth now in the Russian lands, O Father,
having settled in the wilderness, thou didst wish to walk with diligence in the footsteps of Christ;
and taking up His holy yoke, the revered Cross, on thy shoulder,
thou didst mortify the waywardness of the flesh through thine ascetic struggles.
Therefore, we pray to thee: "Save thy flock, which thou hast gathered, O wise one,
so that we may cry out to thee: "Hail, Venerable Father Alexander."'
 WHERE id = 38025 AND text = 'As a bright star, thou hast shone forth now in the Russian lands, O Father,
having settled in the wilderness, thou didst wish to walk with diligence in the footsteps of Christ;
and taking up His holy yoke1, the revered Cross, on thy shoulder,
thou didst mortify the waywardness of the flesh through thine ascetic struggles.
Therefore, we pray to thee: "Save thy flock, which thou hast gathered, O wise one,
so that we may cry out to thee: "Hail, Venerable Father Alexander."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38025', 1, changes());
-- 38109 (tt): Maramureş1
UPDATE troparia SET text = 'Great servant of God, Holy Hierarch Father Joseph,
we honor and remember thy name in songs.
For by confessing Christ in Maramureş and defending the true Faith,
thou didst become the protector of thy flock.
Therefore, pray to Christ God to save our souls.'
 WHERE id = 38109 AND text = 'Great servant of God, Holy Hierarch Father Joseph,
we honor and remember thy name in songs.
For by confessing Christ in Maramureş1 and defending the true Faith,
thou didst become the protector of thy flock.
Therefore, pray to Christ God to save our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38109', 1, changes());
-- 38130 (tt): above1, Scribes2, fervent3
UPDATE troparia SET text = '(Podoben: "Thou didst appear to thy flock as a rule of faith...")
Thou didst visit Christ the Lord in the night,
and wast born from above being received, as it were, as a secret Apostle.
With good courage thou didst dispute with the Pharisees and Scribes
and followed the Savior.
Taking Him dead from the Cross,
thou didst wrap Him in cloths with myrrh and laid Him in the tomb,
O fervent Νikόdēmos.'
 WHERE id = 38130 AND text = '(Podoben: "Thou didst appear to thy flock as a rule of faith...")
Thou didst visit Christ the Lord in the night,
and wast born from above1 being received, as it were, as a secret Apostle.
With good courage thou didst dispute with the Pharisees and Scribes2
and followed the Savior.
Taking Him dead from the Cross,
thou didst wrap Him in cloths with myrrh and laid Him in the tomb,
O fervent3 Νikόdēmos.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38130', 1, changes());
-- 38140 (tt): sunned2
UPDATE troparia SET text = 'The steadfast and most radiant Nine Martyrs,
confessing the three-sunned God at His judgment seat they cried out:
"We offer to Thee our blood, our souls, and our bodies, as an unblemished sacrifice, O Master."'
 WHERE id = 38140 AND text = 'The steadfast and most radiant Nine Martyrs,
confessing the three-sunned2 God at His judgment seat they cried out:
"We offer to Thee our blood, our souls, and our bodies, as an unblemished sacrifice, O Master."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38140', 1, changes());
-- 38141 (tt): enemy1
UPDATE troparia SET text = 'By Divine command, the Holy Nine Martyrs from various cities were united in a single alliance, and courageously suffered martyrdom for Christ;
by thy patience, the invisible enemy was defeated,
the wicked princes and tormentors were put to shame,
the spiritual fire of love for God was kindled, and the material fire which tormented thee was cooled.
Therefore, grace has been given unto thee by Christ God to heal the plague,
and we pray that thou wilt save us from it, and from other afflictions, by thy protection.'
 WHERE id = 38141 AND text = 'By Divine command, the Holy Nine Martyrs from various cities were united in a single alliance, and courageously suffered martyrdom for Christ;
by thy patience, the invisible enemy1  was defeated,
the wicked princes and tormentors were put to shame,
the spiritual fire of love for God was kindled, and the material fire which tormented thee was cooled.
Therefore, grace has been given unto thee by Christ God to heal the plague,
and we pray that thou wilt save us from it, and from other afflictions, by thy protection.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38141', 1, changes());
-- 38228 (tt): Mountain1
UPDATE troparia SET text = 'Now the image of Thy Cross has shone brighter than the sun,
spreading from the Holy Mountain to the Place of the Skull,
and in it O Savior, Thou didst reveal Thy power, thereby strengthening us.
Keep us always in peace, through the intercessions of the Theotokos, O Christ God, and save us.'
 WHERE id = 38228 AND text = 'Now the image of Thy Cross has shone brighter than the sun,
spreading from the Holy Mountain1 to the Place of the Skull,
and in it O Savior, Thou didst reveal Thy power, thereby strengthening us.
Keep us always in peace, through the intercessions of the Theotokos, O Christ God, and save us.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38228', 1, changes());
-- 38335 (tt): vine1
UPDATE troparia SET text = 'Today, on the glorious day of thy remembrance, joy shines forth for the faithful,
for thou didst sprout forth as a good branch of the vine and offered thyself as comely fruit to Christ.
Therefore, after thou wast murdered, He preserved thy blood-stained body incorrupt.
O noble Saint Demetrios, keep all Orthodox Christians unharmed, for thou art their confirmation.'
 WHERE id = 38335 AND text = 'Today, on the glorious day of thy remembrance, joy shines forth for the faithful,
for thou didst sprout forth as a good branch of the vine1  and offered thyself as comely fruit to Christ.
Therefore, after thou wast murdered, He preserved thy blood-stained body incorrupt.
O noble Saint Demetrios, keep all Orthodox Christians unharmed, for thou art their confirmation.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38335', 1, changes());
-- 38457 (tt): body1
UPDATE troparia SET text = '(Podoben: "Be quick to anticipate...")
He Who called thee from earth into the heavenly abodes,
keeps thy body incorrupt even after thy death, O righteous John;
for thou wast taken as a prisoner into Asia
where thou also didst win Christ as thy friend.
Therefore, entreat Him that our souls may be saved.'
 WHERE id = 38457 AND text = '(Podoben: "Be quick to anticipate...")
He Who called thee from earth into the heavenly abodes,
keeps thy body1 incorrupt even after thy death, O righteous John;
for thou wast taken as a prisoner into Asia
where thou also didst win Christ as thy friend.
Therefore, entreat Him that our souls may be saved.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38457', 1, changes());
-- 38506 (tt): Knowledge2
UPDATE troparia SET text = '(Podoben: "Today the Virgin...")
As a breath from Paradise, the dew descending upon Aermon,
Christ the Power and the Peace and Wisdom of God the Father,
came upon thy thirsting spirit, O Martyr Justin,
making thou a Fount of Knowledge for all the faithful,
when with true valor thou didst endure death as a Martyr, to live forever in Christ.'
 WHERE id = 38506 AND text = '(Podoben: "Today the Virgin...")
As a breath from Paradise, the dew descending upon Aermon,
Christ the Power and the Peace and Wisdom of God the Father,
came upon thy thirsting spirit, O Martyr Justin,
making thou a Fount of Knowledge2 for all the faithful,
when with true valor thou didst endure death as a Martyr, to live forever in Christ.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38506', 1, changes());
-- 38556 (tt): virtues1
UPDATE troparia SET text = 'Thou didst grow up up devoutly, like a sprout from a pious root,
and though thou didst repose at a young age,
thou didst fulfil long years by thy virtues O Right-Believing Prince Theodore.
Therefore entreat Him Who governs time, that by thy prayers He may grant us long life,
and bestow upon our country great and abundant mercy.
1 He, being made perfect in a short time, fulfilled a long time (Wisdom of Solomon 4:13).'
 WHERE id = 38556 AND text = 'Thou didst grow up up devoutly, like a sprout from a pious root,
and though thou didst repose at a young age,
thou didst fulfil long years by thy virtues1 O Right-Believing Prince Theodore.
Therefore entreat Him Who governs time, that by thy prayers He may grant us long life,
and bestow upon our country great and abundant mercy.
1 He, being made perfect in a short time, fulfilled a long time (Wisdom of Solomon 4:13).';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 38556', 1, changes());
-- 39030 (tt): wall1
UPDATE troparia SET text = 'O Most Holy Theotokos,
we thy servants, having thou as an Indestructible wall
and a fountain of miracles, the power of our enemies is overthrown.
Therefore, we entreat thee:
"Give peace to thy city and great mercy to our souls."'
 WHERE id = 39030 AND text = 'O Most Holy Theotokos,
we thy servants, having thou as an Indestructible wall1
and a fountain of miracles, the power of our enemies is overthrown.
Therefore, we entreat thee:
"Give peace to thy city and great mercy to our souls."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39030', 1, changes());
-- 39146 (tt): tree1
UPDATE troparia SET text = 'Like the barren fig tree I, the accursed one, do not bear the fruit of humility at all,
and I fear being cut down, but beholding thy wonderworking Tenderness Icon,
O Sovereign Lady, I sigh from my heart and cry out:
"Have mercy on me, who am hard-hearted, O Merciful one.
Bless me and grant me spiritual and heartfelt humility."'
 WHERE id = 39146 AND text = 'Like the barren fig tree1  I, the accursed one, do not bear the fruit of humility at all,
and I fear being cut down, but beholding thy wonderworking Tenderness Icon,
O Sovereign Lady, I sigh from my heart and cry out:
"Have mercy on me, who am hard-hearted, O Merciful one.
Bless me and grant me spiritual and heartfelt humility."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39146', 1, changes());
-- 39358 (tt): unsleeping1
UPDATE troparia SET text = 'Neither the tomb, nor death had power over the Theotokos,
who is unsleeping in her intercessions and an unchanging hope in her protection.
For as the Mother of Life,
she was translated into life by Him who dwelt in her ever-virginal womb.'
 WHERE id = 39358 AND text = 'Neither the tomb, nor death had power over the Theotokos,
who is unsleeping1 in her intercessions and an unchanging hope in her protection.
For as the Mother of Life,
she was translated into life by Him who dwelt in her ever-virginal womb.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39358', 1, changes());
-- 39453 (tt): virgins1
UPDATE troparia SET text = 'Thou wast filled with heavenly meekness, silence, and unearthly joy,
young and unseen until now, O virgin of Diveyevo, our venerable Mother Martha;
thou wast tonsured into the Great Schema by Saint Seraphim,
therefore thou dwellest with the wise virgins in heaven,
and with the Angels, thou always stand before the Ruler of All.'
 WHERE id = 39453 AND text = 'Thou wast filled with heavenly meekness, silence, and unearthly joy,
young and unseen until now, O virgin of Diveyevo, our venerable Mother Martha;
thou wast tonsured into the Great Schema by Saint Seraphim,
therefore thou dwellest with the wise virgins1 in heaven,
and with the Angels, thou always stand before the Ruler of All.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39453', 1, changes());
-- 39500 (tt): unacquisitive2
UPDATE troparia SET text = 'Desiring heavenly beauty, thou diligently forsook earthly bodily pleasures,
while living the angelic life in the unacquisitive world,
and after death, Blessed Pelagia, Paraskeva, and Maria
pray unceasingly to Christ God for all of us.'
 WHERE id = 39500 AND text = 'Desiring heavenly beauty, thou diligently forsook earthly bodily pleasures,
while living the angelic life in the unacquisitive2 world,
and after death, Blessed Pelagia, Paraskeva, and Maria
pray unceasingly to Christ God for all of us.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39500', 1, changes());
-- 39524 (tt): yourself1
UPDATE troparia SET text = 'Taking the yoke of Christ upon yourself from thy youth, O Venerable Father Job,
for many years thou didst contest in the field of piety at Ugornitsky Monastery on the island of Dubensk;
and arriving at Pochaev Mountain, marked by the healing footprint of the Most Holy Theotokos,
thou often enclosed thyself in a narrow rock cave, for the sake of divine contemplation and prayers.
Strengthened by the grace of God,
thou didst labor courageously for the good of Christ''s Church and of thy community,
against the enemies of Orthodoxy, and for Christian piety,
as well as instructing a multitude of monks,
whom thou didst bring as victors to our Master and God.
Entreat Him that our souls may be saved.'
 WHERE id = 39524 AND text = 'Taking the yoke of Christ upon yourself1 from thy youth, O Venerable Father Job,
for many years thou didst contest in the field of piety at Ugornitsky Monastery on the island of Dubensk;
and arriving at Pochaev Mountain, marked by the healing footprint of the Most Holy Theotokos,
thou often enclosed thyself in a narrow rock cave, for the sake of divine contemplation and prayers.
Strengthened by the grace of God,
thou didst labor courageously for the good of Christ''s Church and of thy community,
against the enemies of Orthodoxy, and for Christian piety,
as well as instructing a multitude of monks,
whom thou didst bring as victors to our Master and God.
Entreat Him that our souls may be saved.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39524', 1, changes());
-- 39554 (tt): yoke1
UPDATE troparia SET text = 'As a bright star, thou hast shone forth now in the Russian lands, O Father,
having settled in the wilderness, thou didst wish to walk with diligence in the footsteps of Christ;
and taking up His holy yoke, the revered Cross, on thy shoulder,
thou didst mortify the waywardness of the flesh through thine ascetic struggles.
Therefore, we pray to thee: "Save thy flock, which thou hast gathered, O wise one,
so that we may cry out to thee: "Hail, Venerable Father Alexander."'
 WHERE id = 39554 AND text = 'As a bright star, thou hast shone forth now in the Russian lands, O Father,
having settled in the wilderness, thou didst wish to walk with diligence in the footsteps of Christ;
and taking up His holy yoke1, the revered Cross, on thy shoulder,
thou didst mortify the waywardness of the flesh through thine ascetic struggles.
Therefore, we pray to thee: "Save thy flock, which thou hast gathered, O wise one,
so that we may cry out to thee: "Hail, Venerable Father Alexander."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39554', 1, changes());
-- 39699 (tt): Neva1
UPDATE troparia SET text = 'Thou didst leave the world to follow in Christ’s footsteps,
reaching Lake Neva and the island of Valaam.
There thou didst live the angelic life
and wast translated to the heavenly bridal chamber.
As thou standest with the Angels remember the children whom thou hast gathered,
that we may joyfully cry to thee:
Rejoice, blessed Fathers Sergius and Herman!”'
 WHERE id = 39699 AND text = 'Thou didst leave the world to follow in Christ’s footsteps,
reaching Lake Neva1 and the island of Valaam.
There thou didst live the angelic life
and wast translated to the heavenly bridal chamber.
As thou standest with the Angels remember the children whom thou hast gathered,
that we may joyfully cry to thee:
Rejoice, blessed Fathers Sergius and Herman!”';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39699', 1, changes());
-- 39764 (tt): trimmed1
UPDATE troparia SET text = '(Slavic usage)
Thou didst love thy Bridegroom Christ,
and thy lamp was well trimmed shining with virtue, O All-praised Euphēmia,
and so thou didst go in with Him to the wedding feast,
receiving from Him a crown of martyrdom.
Deliver us from misfortune, who revere thy memory with faith.'
 WHERE id = 39764 AND text = '(Slavic usage)
Thou didst love thy Bridegroom Christ,
and thy lamp was well trimmed1 shining with virtue, O All-praised Euphēmia,
and so thou didst go in with Him to the wedding feast,
receiving from Him a crown of martyrdom.
Deliver us from misfortune, who revere thy memory with faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39764', 1, changes());
-- 39876 (tt): face1
UPDATE troparia SET text = 'Assuage the sickness of my much-sighing soul,
thou who wipe away every tear from the face of the earth:
for thou drive away the sicknesses of mankind,
and end the despondency of sinners.
Through thee, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.'
 WHERE id = 39876 AND text = 'Assuage the sickness of my much-sighing soul,
thou who wipe away every tear from the face1 of the earth:
for thou drive away the sicknesses of mankind,
and end the despondency of sinners.
Through thee, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 39876', 1, changes());
-- 40021 (tt): face1
UPDATE troparia SET text = 'Assuage the sickness of my much-sighing soul,
thou who wipe away every tear from the face of the earth:
for thou drive away the sicknesses of mankind,
and end the despondency of sinners.
Through thee, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.'
 WHERE id = 40021 AND text = 'Assuage the sickness of my much-sighing soul,
thou who wipe away every tear from the face1 of the earth:
for thou drive away the sicknesses of mankind,
and end the despondency of sinners.
Through thee, Most Holy Virgin Mother,
all of us acquire hope and affirmation of faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40021', 1, changes());
-- 40280 (tt): praise1
UPDATE troparia SET text = 'By making prosphora with thy hands, and unceasing psalmody with thy lips,
thou didst offer a sacrifice of praise to the Lord, together with the honorable Νikόdēmos.
O blessed Spyridon, with him entreat Christ God for our souls.'
 WHERE id = 40280 AND text = 'By making prosphora with thy hands, and unceasing psalmody with thy lips,
thou didst offer a sacrifice of praise1 to the Lord, together with the honorable Νikόdēmos.
O blessed Spyridon, with him entreat Christ God for our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40280', 1, changes());
-- 40325 (tt): podvig1
UPDATE troparia SET text = 'From thy youth, thou didst take up the yoke of Christ with zeal,
by the podvig of vigil, fasting and prayer, thou didst become renowned.
Therefore, thou wast called by God to serve the Church in the newly-enlightened kingdom of Kazan,
together with the Hierarch Gouria.
Thou didst become the head of the Monastery thou didst found in the city of Sviyazhsk,
and a worthy successor of the primate.
Standing before the Master''s Throne in spirit,
pray, O Hierarch Herman,
together with the Hierarch Guria,
that the Orthodox flock may flourish in piety,
and that the darkness of the heterodox may be dispersed by the light of faith.'
 WHERE id = 40325 AND text = 'From thy youth, thou didst take up the yoke of Christ with zeal,
by the podvig1 of vigil, fasting and prayer, thou didst become renowned.
Therefore, thou wast called by God to serve the Church in the newly-enlightened kingdom of Kazan,
together with the Hierarch Gouria.
Thou didst become the head of the Monastery thou didst found in the city of Sviyazhsk,
and a worthy successor of the primate.
Standing before the Master''s Throne in spirit,
pray, O Hierarch Herman,
together with the Hierarch Guria,
that the Orthodox flock may flourish in piety,
and that the darkness of the heterodox may be dispersed by the light of faith.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40325', 1, changes());
-- 40327 (tt): Zachariah1
UPDATE troparia SET text = '(Original Melody)
Thy confession of the Divine Faith,
has shown thee to the Church as another Paul, and a zealot among priests;
the righteous blood of Abel and Zachariah cries out to the Lord with thine.
O Venerable Father,
entreat Christ God to grant us great mercy.'
 WHERE id = 40327 AND text = '(Original Melody)
Thy confession of the Divine Faith,
has shown thee to the Church as another Paul, and a zealot among priests;
the righteous blood of Abel and Zachariah1 cries out to the Lord with thine.
O Venerable Father,
entreat Christ God to grant us great mercy.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40327', 1, changes());
-- 40421 (tt): Faith1
UPDATE troparia SET text = 'Today we celebrate joyously the remembrance of the appearance of thy wonderworking Icon on the Cross, O Sovereign Lady,
which became the shield of the Orthodox Faith in the days of severe trials,
strengthening and saving all those who come to thee with faith.
Therefore, we pray earnestly:
"Always be our Protector."'
 WHERE id = 40421 AND text = 'Today we celebrate joyously the remembrance of the appearance of thy wonderworking Icon on the Cross, O Sovereign Lady,
which became the shield of the Orthodox Faith1 in the days of severe trials,
strengthening and saving all those who come to thee with faith.
Therefore, we pray earnestly:
"Always be our Protector."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40421', 1, changes());
-- 40506 (tt): Know2
UPDATE troparia SET text = 'Know thy brethren, O Russian Joseph,
reigning not in Egypt, but in Heaven,
O right-believing Prince Alexander,
and accept their prayers, multiplying the number of fruits to men by the fruits of the land under thine authority,
and by praying for all Orthodox Christians in the struggle against their enemies by providing help.'
 WHERE id = 40506 AND text = 'Know2 thy brethren, O Russian Joseph,
reigning not in Egypt, but in Heaven,
O right-believing Prince Alexander,
and accept their prayers, multiplying the number of fruits to men by the fruits of the land under thine authority,
and by praying for all Orthodox Christians in the struggle against their enemies by providing help.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40506', 1, changes());
-- 40536 (tt): irreproachable1
UPDATE troparia SET text = 'Let us the faithful lovingly glorify the irreproachable shepherd
and preacher of faith among the peoples of Mongolia,
the glory and adornment of the flock of Irkutsk,
for he is the guardian of Siberia and intercessor for our souls.'
 WHERE id = 40536 AND text = 'Let us the faithful lovingly glorify the irreproachable1 shepherd
and preacher of faith among the peoples of Mongolia,
the glory and adornment of the flock of Irkutsk,
for he is the guardian of Siberia and intercessor for our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40536', 1, changes());
-- 40649 (tt): unblemished1
UPDATE troparia SET text = '(Podoben: "O Victorious Leader...")
From thy youth thou wast offered to God  as an unblemished sacrifice because of thy virtue,
having been dedicated to Him before thy birth, O blessed Savva.
Thou wast an adornment of monastics and a praiseworthy citizen of the desert.
Therefore, we cry to thee:  "Hail, greatly renowned Father."'
 WHERE id = 40649 AND text = '(Podoben: "O Victorious Leader...")
From thy youth thou wast offered to God  as an unblemished1 sacrifice because of thy virtue,
having been dedicated to Him before thy birth, O blessed Savva.
Thou wast an adornment of monastics and a praiseworthy citizen of the desert.
Therefore, we cry to thee:  "Hail, greatly renowned Father."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40649', 1, changes());
-- 40849 (tt): fury1
UPDATE troparia SET text = '(Podoben: "Go quickly before...")
Thy head is crowned with a royal diadem,
because of the struggles thou didst endure for Christ God, O first of the Martyrs to suffer;
for when thou didst rebuke the fury of the Jews,
thou didst see thy Savior at the Father''s right hand.
Always pray to Him for our souls.'
 WHERE id = 40849 AND text = '(Podoben: "Go quickly before...")
Thy head is crowned with a royal diadem,
because of the struggles thou didst endure for Christ God, O first of the Martyrs to suffer;
for when thou didst rebuke the fury1 of the Jews,
thou didst see thy Savior at the Father''s right hand.
Always pray to Him for our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40849', 1, changes());
-- 40886 (tt): temple1
UPDATE troparia SET text = 'From thy youth, O blessed one, thou didst devote thyself entirely to the Lord,
always obeying God and resisting the devil, thou didst overcome sinful passions,
thereby becoming a temple of God and thou didst build a beautiful monastery for the glory of the Most Holy Trinity,
and for Christ''s flock gathered in them, O God-pleaser, thou didst depart to the eternal abodes, O Father Daniel.
Entreat the tri-hypostatic God, one in essence, for the salvation of our souls.'
 WHERE id = 40886 AND text = 'From thy youth, O blessed one, thou didst devote thyself entirely to the Lord,
always obeying God and resisting the devil, thou didst overcome sinful passions,
thereby becoming a temple1 of God and thou didst build a beautiful monastery for the glory of the Most Holy Trinity,
and for Christ''s flock gathered in them, O God-pleaser, thou didst depart to the eternal abodes, O Father Daniel.
Entreat the tri-hypostatic God, one in essence, for the salvation of our souls.';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40886', 1, changes());
-- 40897 (tt): Tazlău2
UPDATE troparia SET text = 'Forsaking the world in thy youth,
thou didst leave thy parental home with their blessing and entered Tazlău Monastery to serve in the house of the Lord,
where thou didst make thyself an accomplished monk and then went to the hermitage,
making thyself a chosen vessel of the Spirit.
Therefore, we cry out to thee:
"Rejoice, Holy Father Kyriakos, adornment of Moldova and boast of hesychasts."'
 WHERE id = 40897 AND text = 'Forsaking the world in thy youth,
thou didst leave thy parental home with their blessing and entered Tazlău2 Monastery to serve in the house of the Lord,
where thou didst make thyself an accomplished monk and then went to the hermitage,
making thyself a chosen vessel of the Spirit.
Therefore, we cry out to thee:
"Rejoice, Holy Father Kyriakos, adornment of Moldova and boast of hesychasts."';
INSERT INTO _guard_trop_footnotes VALUES ('footnote 40897', 1, changes());

DROP TABLE _guard_trop_footnotes;
COMMIT;
