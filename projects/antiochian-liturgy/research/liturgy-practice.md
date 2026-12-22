# AOCANA (Antiochian) Sunday Divine Liturgy — practice, sources, hierarchs

Research date: 2026-12-18. Structure only — no hymn or prayer text is reproduced here (incipits of 5 words or fewer, only where needed to identify an item).
Downloaded files were read in a scratch folder and deleted afterwards.

Method note: the Archdiocese's blob containers `servicetexts` and `liturgicalinstructions` are publicly listable through the standard Azure "List Blobs" REST call (`?restype=container&comp=list`), with no credentials. That is how the file names below were found. No site-JavaScript API and no credentials were used. antiochian.org is an Angular single-page app, so its pages were read in a browser.

---

## 0. Headline findings

1. **The Guide is the de-facto parish source.** In at least 13 of the 18 parish sheet-rows (all except Chicago, Kansas and the partly-seen All Saints MO, York and Van Nuys rows), the hymn order is a copy of the Online Liturgical Guide's "Divine Liturgy Variables" (READ) file for that date (same headings, same order, same readings), sometimes with the parish patron's troparion added. Kansas has its own full text, but in the Guide order; the Chicago handout uses a different translation. So the Guide's per-date READ file is the practical "typikon" for parish Sunday Liturgy.
2. **One kontakion, never the resurrectional kontakion.** In 49 of 49 Sunday READ files for 2026 there is exactly ONE kontakion. On Sundays outside a feast period it is the **"Ordinary Kontakion in Tone Two"** (the Theotokos kontakion "O protection of Christians"; the Sacred Music Library files it as "Kontakion for Usual Sundays"). The Sunday resurrectional kontakion of the tone appears in **0 of 49**. Otherwise the seasonal or feast kontakion is used. This is a major difference from OCA practice.
3. **No Beatitudes.** The Guide prints no Beatitudes in any of the 49 Sunday files, nor in the 12 older feast files checked. No parish sheet shows Beatitudes. The only full-text parish Liturgy found (Kansas) has 1st and 2nd Typical Antiphons (selected verses of Ps 102/145 with refrains), then a 3rd antiphon of Sunday verses with the resurrectional apolytikion as its refrain. No Beatitudes. The Sacred Music Library's Divine Liturgy section has First Antiphon, Little Litany, Second Antiphon, Entrance Hymn and Kontakion parts, with **no Third-Antiphon/Typika/Beatitudes category**.
4. **Readings: always exactly one Epistle + one Gospel** (49/49 Sundays). When a ranked saint falls on a Sunday, the usual pairing is **the saint's Epistle (with its prokeimenon) + the Sunday's Gospel** (10/49). Examples: St Nicholas 12-06, Forefathers/St Herman 12-13, Theodosius 01-11, Athanasius & Cyril 01-18, Gregory 01-25, Athanasius Athonite 07-05, Paraskeva 07-26, Cosmas & Damian 11-01, Archangels 11-08, All Saints of Antioch 06-14. The saint gets BOTH readings only for St Luke (10-18) and the Fathers Sundays (07-19, 10-11).
5. **Alleluia verses are never printed by the Guide** (0 of 61 Liturgy READ files checked). They appear in only one parish source (Kansas full text).
6. **The patron (temple) troparion is a standing rubric.** "Now sing the apolytikion of the patron saint or feast of the temple" appears in 48/49 Sunday files. The exception is "Do NOT sing…" on Thomas Sunday, and also on great feasts of the Lord and of the Theotokos (Aug 6, Aug 15, Sep 8, Nov 21, Feb 2, Mar 25, Palm Sunday). Parish sheets confirm it: Phoenix adds St George every week, Pawtucket adds the Dormition, Montreal adds St George, York adds St John Chrysostom, Kansas adds St Mary Magdalene.
7. **The St Basil Liturgy is used on the Lenten Sundays.** 5/5 Lenten Sundays in 2026 print the St Basil megalynarion in place of "It is truly meet".
8. **The hierarch commemoration names the Metropolitan, then optionally the diocesan bishop.** The Patriarch is not named in ordinary parish litanies. All diocesan bishops are styled "Bishop" (auxiliary to the Metropolitan). Two dioceses (Toledo, Wichita) currently have an archimandrite as **archiepiscopal vicar**, not a bishop.

---

## TASK A — Parish Sunday sheets

### A.1 Sample table (14 sheets, 13 parishes/chapels, 7 of 8 dioceses; Miami not found)

Abbreviations:
- R = Resurrectional apolytikion; P = parish patron troparion; K = kontakion; E/G = Epistle/Gospel.
- "Guide-copy" = the sheet reproduces the Guide READ file's headings and order.

| # | Parish | Diocese | Date (type) | URL | Antiphons | Beatitudes | Entrance | Troparia order | K | Readings | Alleluia | Koinonikon | Hierarchs named |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | St George, Phoenix AZ | LA & West | 2026-08-09 (afterfeast Transfiguration) | https://www.stgeorgeaz.org/wp-content/uploads/2026/08/SundayBulletin20260809.pdf | not printed | no | not printed | R, Transfiguration, P (St George) | 1 (Transfig.) | 1E (10th Sun. after Pentecost) + 1G (10th Matthew) | no | no | "His Eminence, Metropolitan SABA, Archbishop of New York and Metropolitan of all North America"; "His Grace, Bishop ANTHONY – Diocese of LA & the West" |
| 2 | St George, Phoenix | LA & West | 2026-10-11 (Fathers of 7th Council) | https://www.stgeorgeaz.org/wp-content/uploads/2026/10/SundayBulletin20261011.pdf | no | no | no | R, Holy Fathers, P | 1 ("Ordinary Kontakion Tone Two") | Titus 3:8-15 + Luke 8:5-15 | no | no | same |
| 3 | St George, Phoenix | LA & West | 2026-03-01 (Lent I) | https://www.stgeorgeaz.org/wp-content/uploads/2026/02/SundayBulletin20260301.pdf | no | no | no | R, Lent I, P | 1 (Lenten Sundays) | Lent I E + G | no | no | same |
| 4 | St George, Phoenix | LA & West | 2026-04-05 (Palm Sunday, Lord's feast on Sunday) | https://www.stgeorgeaz.org/wp-content/uploads/2026/04/SundayBulletin20260405.pdf | no | no | no | Lazarus Sat., Palm Sunday (no R, no P) | 1 | Phil 4:4-9 + John 12:1-18 | no | no | same |
| 5 | St George, Phoenix | LA & West | 2026-11-08 (Archangels on Sunday) | https://www.stgeorgeaz.org/wp-content/uploads/2026/11/SundayBulletin20261108.pdf | no | no | no | R, Archangels, P | 1 (Entrance of Theotokos) | Heb 2:2-10 (Archangels) + Luke 8:41-56 (7th Luke) | no | no | same |
| 6 | St George, Phoenix | LA & West | 2026-12-13 (Forefathers + St Herman) | https://www.stgeorgeaz.org/wp-content/uploads/2026/12/SundayBulletin20261213.pdf | no | no | no | R, Forefathers, St Herman, P | 1 (Nativity forefeast) | Gal 5:22-6:2 (St Herman) + Luke 14:16-24 (Forefathers) | no | no | same |
| 7 | Ss Peter & Paul, Potomac MD | NY & Washington DC (Metropolitan's own) | 2026-07-12 (ordinary) | https://www.peterpaulpotomac.org/uploads/2/4/1/4/24145676/07-12-2026_bulletin.pdf | no | no | no | R, St Paisios, P (Ss Peter & Paul) | 1 ("Ordinary Kontakion Tone Two") | Rom 12:6-14 + Matt 9:1-8 | no | no | "Metropolitan SABA, Primate of the Antiochian Archdiocese" only, no bishop. Consistent: this diocese is under the Metropolitan directly |
| 8 | St George, El Paso TX | Wichita & Mid-America (Texas is listed as a DOWAMA state; this parish's assignment not separately verified) | 2026-10-11 | https://stgeorge-elpaso.org/files/Weekly%20Bulletins/2026/Weekly-Bulletin-Sunday-Oct-11-2026.pdf | no | no | no | R, Holy Fathers, P (St George) | 1 (Ordinary Tone 2) | Titus 3:8-15 + Luke 8:5-15 | no | no | "His Eminence Metropolitan SABA" only. That day the priest was absent: Reader Orthros + **Typika with communion** |
| 9 | St Mary, Pawtucket RI | Worcester & New England | 2026-03-01 (Lent I / Orthodoxy) | https://stmarypawtucket.org/wp-content/uploads/2026/03/March-1-2026-Sunday-of-Orthodoxy.pdf | **printed: 3 antiphons, psalm verses + refrains** (Guide-copy) | no | Sunday, printed in the rubric | R, Lent I, P (Dormition) | 1 (Lenten) | Heb 11:24-26,32-40 + John 1:43-51 | no | no | "His Eminence Metropolitan SABA, Archbishop of New York & Metropolitan of all North America"; "His Grace Bishop JOHN, Auxiliary and Bishop of the [Diocese of Worcester…]" |
| 10 | St Mary, Pawtucket | Worcester | 2026-01-11 (Sunday after Theophany) | https://stmarypawtucket.org/wp-content/uploads/2026/01/2026.1.11-Sunday-After-Theophany-of-Christ-1.pdf | printed, festal verses; 2nd-antiphon refrain = Theophany refrain | no | Sunday | R, Theophany, St Theodosios, P | 1 (Theophany) | Heb 13:7-16 (Theodosios) + Matt 4:12-17 (Sun. after Theophany) | no | no | same |
| 11 | St Mary, Pawtucket | Worcester | 2026-04-26 (Myrrhbearers, Pentecostarion) | https://stmarypawtucket.org/wp-content/uploads/2026/04/Sunday-of-the-Myrrh–Bearing-Women-April-26-2026.pdf | printed: Paschal antiphons (Ps 65/66/67 verses); 3rd = Christ is risen | no | **Eisodikon of Pascha** | R, Joseph of Arimathea, Myrrhbearers, P | 1 (Pascha) | Acts 6:1-7 + Mark 15:43-16:8 | no | Pascha koinonikon (Guide) | same |
| 12 | St George, Montreal QC | Ottawa, Eastern Canada & Upstate NY | 2026-03-22 (Lent IV) | https://saintgeorgemontreal.org/wp-content/uploads/2025/10/Sunday-March-22-2026.pdf | no | no | no | R, St John Climacus, P (St George) | 1 (Lenten) | Heb 6:13-20 + Mark 9:17-31 | no | no; prints the **St Basil megalynarion** | "His Eminence Metropolitan SABA, Archbishop of New York and Metropolitan…"; "His Grace Bishop ALEXANDER, Auxiliary Bishop of the Diocese of Ottawa…"; also "Rt. Rev. Bishop ALEXANDER Mufarrij" |
| 13 | St George, Montreal | Ottawa | 2026-04-05 (Palm Sunday) and 2026-05-31 (Pentecost) — great feasts on Sunday | …/Sunday-April-5-2026.pdf and …/Sunday-May-31-bulletin-1.pdf (same folder) | printed: festal antiphons; Palm Sunday 2nd refrain = feast refrain | no | **feast eisodikon** | feast troparia only, no R, no P | 1 | feast E/G | no | feast koinonikon | same |
| 14 | St John Chrysostom, York PA | Oakland, Charleston & Mid-Atlantic | 2026-03-01, 2026-01-11, 2026-04-19 | https://www.orthodoxyork.org/uploads/7/3/5/0/7350771/20260301_-_weekly_bulletin.pdf (and 20260111…, 20260419a…) | not printed (known separately: the parish sings refrains only; 3rd = resurrection troparion) | no | — | R, seasonal/feast, P (St John Chrysostom) | 1 | — | — | — | "His Eminence Metropolitan SABA, Metropolitan of New York and North America"; "His Grace Bishop Thomas, Auxiliary Bishop of the Diocese of Oakland and the Mid-Atlantic" |
| 15 | All Saints, Chicago IL | Toledo & Midwest | 2026-04-19 (Thomas Sunday) | https://allsaintsorthodox.org/wp-content/uploads/2026/04/2026-04-19-St-Thomas-Sunday.pdf | Paschal troparion only | no | Paschal eisodikon | Thomas troparion (no R) | 1 (Pascha) | **prints Prokeimenon** + Acts 5:12-20 + John 20:19-31 | **not printed** | printed (Thomas Sunday) | "His Eminence Metropolitan SABA" only. Prints **2 megalynaria** (Thomas + Paschal). Not a Guide-copy: different translation of the troparion and kontakion |
| 16 | All Saints of North America, Maryland Heights MO | Toledo & Midwest | 2026-12-13 | https://irp.cdn-website.com/a2fa0645/files/uploaded/Bulletin+12-13-2026.pdf (top of page 1 only: the site 403s to scripts, read in a browser) | **refrains only**, with page refs: "A: First Antiphon (pg. 18): [refrain]"; "B: Second Antiphon (pg. 20): [refrain]"; "C: Third Antiphon and Little Entrance (pg. 24)" | — (not visible) | "D: Entrance Hymn" = Sunday | "E. Troparia" (rest not visible) | (search snippet from another issue: "Kontakion for Ordinary Sundays – Tone 2 (pg. 27…)") | — | — | — | "His Eminence, Metropolitan SABA, Primate…"; "Archimandrite Jeremy (Davis), Archiepiscopal Vicar for Toledo and the Midwest". Page refs point into **"The Divine Liturgy for Clergy and Laity"** (the 2024 pew book) |
| 17 | St Mary Magdalene Chapel, Manhattan KS (Antiochian per a directory listing) | Wichita & Mid-America | 2026-11-01 (Cosmas & Damian on Sunday; 22nd after Pentecost / 5th Luke) | https://orthodoxkansas.org/Service_Texts/2026-11-01-Orthros_and_Liturgy.pdf | **FULL TEXT: "First Typical Antiphon, Tone 2"** (4 selected verses of Ps 102 + Theotokos refrain + Glory) and **"Second Typical Antiphon, Tone 2"** (selected verses of Ps 145 + Son-of-God refrain + "Only-begotten Son"); **"Third Antiphon, Tone 5"** = Sunday verses (Ps 117:24; Ps 68) with the **resurrectional apolytikion as refrain** | **no** | "The Sunday Eisodikon" | R, Cosmas & Damian, P (Mary Magdalene) | 1 ("Kontakion of the Season, Tone 2" = Protection) | Prokeimenon + Epistle for the Unmercenaries + Gospel of 5th Luke (16:19-31) | **yes: Tone 1, 2 verses (saint's)** | "The Sunday Koinonikon, Tone 8" | Litany: "For our (metropolitan or archbishop or bishop), N."; anaphora: "our Metropolitan N., and our bishop N." |
| 18 | St Michael, Van Nuys CA | LA & West | 2026-06-28; 2026-05-31 | https://files.constantcontact.com/445de509901/0fbe4c74-23f1-4856-b5e8-4befd9d6d621.pdf ; …/cf6539b4-cd4a-4bc5-bc12-9e4f1fe0c0bc.pdf | no | no | no | 06-28: R, P (Archangel Michael); 05-31: Pentecost only | 1 ("Kontakion (Tone 2)" / Pentecost) | Rom 6:18-23 + Matt (Sunday) | no | no | "His Eminence, Metropolitan SABA, of the Antiochian…"; "His Grace, Bishop ANTHONY, Auxiliary to the Metropolitan" |

Not counted toward the parish total:
- **Antiochian Village Camp** booklet (https://avcamp.org/wp-content/uploads/2021/09/Divine-Liturgy.pdf). It is not a parish sheet and its music pages are images. Headings: First Antiphon, Second Antiphon, then "(At this point the Troparion of the Day is sung.)" → Little Entrance → repeat troparion → patron troparion → Kontakion of the day. The Great Litany names "our Father and Metropolitan N." plus a 2013–2021-era petition for two captive hierarchs.
- **Montreal 08-09** bulletin (https://saintgeorgemontreal.org/wp-content/uploads/2025/10/Sunday-August-9-bulletin-2.pdf). It shows Transfiguration-afterfeast antiphons, but its Gospel is Matt 14:14-22, while the 2026 Guide has 17:14-23 for that Sunday. The year is UNCONFIRMED.

Scenario coverage:
- ordinary Octoechos Sunday: #2, #7, #8, #17, #18
- Lenten Sunday: #3, #9, #12, #14
- Pentecostarion: #11, #14 (04-19), #15
- great saint on Sunday: #5, #6, #17, #10
- great feast on Sunday: #4, #13 (Palm, Pentecost)
- parish patron's own feast day: **NOT FOUND** (UNCONFIRMED). No 2026 sheet was found for a parish on its own patronal Sunday.

### A.2 Majority practice per question (parish sheets; counts are over sheets where the item is visible)

| Question | Finding |
|---|---|
| Sheet content source | Guide-copy in at least 13/18 rows; Kansas = own full text in Guide order; Chicago = own translation |
| Antiphons on an ordinary Sunday | Not printed in 9/9 ordinary-Sunday sheets. When the actual practice is visible: **refrains only** (All Saints MO; York, known separately); **Typical (Ps 102/145) selected verses + refrains** (Kansas). Typika *psalms in full* + Beatitudes: **0** |
| Antiphons on afterfeast / Lord's-feast / Pentecostarion Sundays | Printed with festal psalm verses + refrains (Pawtucket ×3, Montreal ×2), following the Guide |
| Beatitudes | **0/18** |
| Entrance hymn | Sunday: "O come… risen from the dead" (also on afterfeast Sundays). Pascha → Paschal eisodikon. Great feast → feast eisodikon |
| Troparia order | Resurrection → feast/afterfeast or season → saint(s) of day → **patron**. Then one kontakion. Lord's great feast / Palm Sunday / Pentecost: feast troparion only (no R, no P) |
| Number of kontakia | **1** in 18/18 |
| Readings | 1 Epistle + 1 Gospel in every sheet. Saint on a Sunday → saint's Epistle + Sunday Gospel (#5, #6, #10, #17) |
| Alleluia | printed 1/18 (Kansas) |
| Koinonikon | printed only when non-Sunday (feast, Pascha, saint) in Guide-copies. Kansas prints the Sunday one |
| Litanies omitted | No sheet shows omissions. Kansas full text keeps the **Litany for the Catechumens**, Fervent Supplication, 2 Litanies of the Faithful |
| Hierarch naming | Metropolitan SABA everywhere. The diocesan bishop is named in every bishop-led diocese (Anthony, Alexander, John, Thomas). In Toledo the archiepiscopal vicar is named (Archimandrite Jeremy (Davis)). Potomac (Metropolitan's own diocese) and El Paso name only the Metropolitan |

### A.3 Differences from OCA practice (from the above)
- One kontakion only, and on ordinary Sundays it is the Theotokos "Protection" kontakion, not the resurrectional kontakion.
- The patron troparion is sung every Sunday after the day's troparia.
- No Beatitudes. The third antiphon is the resurrectional troparion with verses.
- One Epistle + one Gospel. A saint displaces the Sunday Epistle, not the Gospel. OCA often reads both sets.
- During Lord's-feast afterfeasts the 2nd-antiphon refrain is the feast's, even on Sunday, while the entrance hymn stays Sunday's (see B).
- "Instead of It is truly meet": megalynaria on feasts and the St Basil megalynarion on Lenten Sundays (same as OCA). The Paschal "The angel cried" is used through the Pentecostarion Sundays (Guide).

### A.4 The Archdiocese's own guidance on ordinary-Sunday antiphons
- **Liturgical Instructions** (Spring 2018–2026, Nativity 2018–2026, Theophany 2019–2027, in container `liturgicalinstructions`): **no rule** about Sunday antiphons, Typika or Beatitudes. "Antiphon" occurs only in Nativity 2022 (Royal Hours). Example: https://antiochianprodsa.blob.core.windows.net/liturgicalinstructions/Liturgical%20Instructions%20Spring%202026.pdf
- **Department of Liturgics page** (https://www.antiochian.org/liturgics): no antiphon rule. It says the Guide gives "Divine Liturgy Variables for every Sunday".
- **2025 Convention report**, Department of Liturgics (https://antiochianprodsa.blob.core.windows.net/websiteattachments/Department%20of%20Liturgics.pdf):
  - a pew Divine Liturgy book was released in English and English-Arabic;
  - a 2024 camp service book was released;
  - at the Metropolitan's direction, Liturgics is reviewing Patriarch John X's liturgikon so that its rubrics become the Archdiocesan standard ("only minor differences").
  - This points to a coming change; the rubric for the antiphons is UNCONFIRMED.
- **Sacred Music Library**, Divine Liturgy section (https://www.antiochian.org/sacred-music-library → Divine Liturgy). Parts: 01 Great Litany; 02 First Antiphon (3 settings); 03 Little Litany; 04 Second Antiphon (6); 05 Entrance Hymn (4); 05.1 Kontakion (Sunday, Tone 2; "Kontakion for Usual Sundays"); 06–11 Trisagion/anti-Trisagion; 12 Phimi of Metropolitan SABA / of Patriarch JOHN X; 13 Epistle-Gospel Responses; … 17 Megalynarion-Chrysostom; 18 Megalynarion-Basil; 21–28 Communion hymns (Sunday + one per weekday Mon–Sat); 31 We Have Seen the True Light; 35 Dismissal; 36 Hierarchical Dismissal; 37 Polychronion of Metropolitan/Patriarch. **There is no Third Antiphon, Typika or Beatitudes part.**
- The **Guide's Typika service** (Instructions for Typika Service, https://antiochianprodsa.blob.core.windows.net/liturgicalinstructions/Typika%20Service%20Full.pdf) has Ps 102, Ps 145 and the Beatitudes (Tone 8). That is the reader service used without a priest (El Paso 10-11), not the Liturgy.
- **Conflict stands:** the written Typikon (almoutran.com) prescribes Typika psalms + Beatitudes every Sunday, while the Guide, the SML and all parish evidence show no Beatitudes at Liturgy.

---

## TASK B — Sources for sections the Guide does or does not print

Corpus checked:
- all **57 Liturgy READ RTFs dated 2026** in `servicetexts` (49 Sundays + 6 Saturdays + 2 Thursdays);
- **12 older/undated feast READ files**: `Aug 15 READ`, `Aug 15 2021 READ` (Sunday), `Aug 06 READ`, `Sep 08 2024 READ` (Sunday), `Nov 21 2021 READ` (Sunday), `Mar 25 READ`, `Feb 02 2025 READ` (Sunday), `Dec 06/13 2026`, etc.

Naming: `https://antiochianprodsa.blob.core.windows.net/servicetexts/<Mon DD[ YYYY]> READ.rtf|.pdf`.

**Undated great-feast files exist** (`Aug 06 READ`, `Aug 15 READ`, `Mar 25 READ`, `Feb 02 READ`, `Jan 01 READ`, `Nov 21 READ`, `June 29 READ`). They serve as a perennial file per feast. Dated versions exist when the feast falls on Sunday (e.g. `Aug 15 2021`, `Sep 08 2024`, `Feb 02 2025`, `Nov 21 2021`). There are **no 2026 READ files** for Mar 25, Aug 15, Sep 8, Sep 14, Nov 21 or Dec 25 (weekday feasts in 2026). For those, use the undated file.

### B.1 What a Guide READ file contains (counts over 49 Sundays of 2026)

| Element | Printed? | Count |
|---|---|---|
| Header: date, Tone / Eothinon, commemorations | always | 49/49 |
| Antiphons (verses + refrains) | only festal/seasonal | 16/49. Afterfeasts of Lord's feasts: 01-11, 02-08, 05-24, 08-09, 09-20, 12-27. Theotokos afterfeast: 08-16, 11-22. Cross Sunday 03-15. Lent I 03-01 (reason UNCONFIRMED). Pentecostarion 04-19…05-17 (Paschal antiphons). Others |
| Eisodikon rubric or text | always | 49/49 (rubric on ordinary Sundays, full heading on feasts/Pascha) |
| Resurrectional apolytikion | always except Thomas Sunday | 48/49 |
| Patron rubric ("Now sing…" / "Do NOT sing…") | always | 48 + 1 |
| Kontakion | exactly one | 49/49 (Ordinary Tone 2 in 14) |
| Epistle (with prokeimenon) + Gospel, full text | always | 49/49 (always 1 + 1) |
| **Alleluia** | **never** | **0/49** (and 0/12 feast files) |
| Megalynarion ("Instead of It is truly meet") | when not default | 11/49 (5 Lenten = St Basil; 5 Pentecostarion; Dormition leavetaking 08-23) |
| Koinonikon | when not Sunday default | 11/49 (Pascha ×5, Cross, All Saints, St Luke, Archangels, St Nicholas, 08-23) |
| Post-communion ("We have seen…") replacement | when applicable | Pascha (Christ is risen), Cross, Ascension, Transfiguration |
| **Dismissal, full per-date text** | always | 49/49 (Sunday or feast opening; full intercessor list incl. patron placeholder and day's saints) |
| Beatitudes | never | 0/49 |
| Special notes | sometimes | e.g. Bright-season ending matches "The Liturgikon (fourth edition, p. 14)"; 2021 petition for the captive hierarchs |

Great-feast files (Aug 6, Aug 15, Sep 8, Nov 21, Feb 2, Mar 25) print:
- the feast antiphons (3, with verses);
- feast eisodikon (Lord's feasts) or the weekday eisodikon (Theotokos feasts on weekdays);
- feast apolytikion (+ R if Sunday), "Do NOT sing" the patron;
- 1 kontakion (Mar 25 prints 2: the feast's + Akathist "Champion Leader", with a NOTE);
- E + G, feast megalynarion, feast koinonikon, post-communion note, feast dismissal.
- No alleluia.

### B.2 Source map for sections the Guide does not (always) print

> **Corrected 2026-12-22.** The rows below were checked against 2026 files only. The full archive (2018 on) does print the ordinary Sunday texts: the First and Second Antiphon refrains (226 and 117 English READ files), and the Sunday entrance hymn under its own heading "OF ORDINARY SUNDAYS" (2018 and 2019 files). The Sunday communion hymn's words are in the Jan 1 READ files and the Nativity and Theophany eve Vesperal Liturgies. The pew book is not needed for these (GL-151). The alleluia row stands: no READ file prints alleluia verses.

| Section | Where it is carried | Fixed / Tone / Feast / Date | Evidence |
|---|---|---|---|
| **Sunday antiphon refrains** (1st: Theotokos; 2nd: Son of God risen + Only-begotten; 3rd: resurrectional apolytikion) | **2024 pew book "The Divine Liturgy for Clergy and Laity"** (pp. 18, 20, 24 per All Saints MO), the Liturgikon (4th ed., 2021), and SML "First/Second Antiphon" | **FIXED** (refrains). The 3rd antiphon's refrain = resurrectional apolytikion **BY TONE**. The verses used (Typical Ps 102/145 selections vs none) vary by parish | All Saints MO bulletin; Kansas full text; SML. Guide omits them on ordinary Sundays |
| **Antiphons of the 12 great feasts** (and festal Sundays / afterfeasts) | **Guide READ files** (feast file + afterfeast Sundays); presumably also the Liturgikon/Menaion (UNCONFIRMED: Liturgikon contents not seen) | **BY FEAST**. The 2nd-antiphon refrain varies by feast. On a Sunday within a **Lord's** feast's afterfeast the feast refrain is kept (01-11, 02-08, 05-24, 08-09, 09-20, 12-27). For a **Theotokos** feast on/after Sunday it reverts to "risen from the dead" (Aug 15 2021, Sep 8 2024, Nov 21 2021, 11-22-2026) | Guide READ files listed above |
| **Entrance hymn (eisodikon)** | Pew book/Liturgikon (ordinary). Guide gives a rubric every Sunday and the full text for feasts/Pascha | **Sunday: FIXED** ("risen from the dead", 45/49 rubric incl. all afterfeast Sundays). **Weekday:** "wondrous in the saints" (Sat 12-19, Thu 11-26; Aug 15 non-Sunday). **BY FEAST** for Lord's feasts (Aug 6, Mar 25, Feb 2, Palm Sunday, Pentecost). **Pascha→Ascension:** Paschal eisodikon | Guide READ files |
| **Alleluia (tone + verses)** | **Not in the Guide** (0/61). Likely the Archdiocese's **"The Book of the Epistles"**, whose pages the Sunday Readings Chart cites for each Epistle. That it carries alleluia verses is **UNCONFIRMED** | **BY DATE** (Sunday tone/Octoechos verses, or saint/feast verses when the saint's Epistle is read). Kansas used the saint's Alleluia (Tone 1) with the saint's Epistle | Kansas full text; Readings Chart notes: https://antiochianprodsa.blob.core.windows.net/liturgicalinstructions/Liturgical%20Chart%20for%202026%20English.pdf |
| **Communion hymn (koinonikon)** | Sunday one ("Praise the Lord from the heavens"): pew book/Liturgikon + SML "Communion Hymn (Sunday)". Others: Guide when non-default + SML weekday set (Mon–Sat) + "25 Communion hymns for the year" | **Sunday: FIXED.** **Weekday: BY DAY OF WEEK** (SML 23–28). **BY FEAST/SAINT/SEASON** when printed by the Guide: Pascha period (Paschal; Thomas Sunday its own), Cross, All Saints, St Luke, Archangels, St Nicholas | Guide READ files; SML; Dec 06 2026 file: "The only remaining variable is the Koinonikon" |
| **Dismissal formula** | **Guide, every file** (49/49) | **PER DATE.** Opening by Sunday/feast. Intercessor list: Theotokos, Cross, Bodiless Powers, Forerunner, Apostles, the Liturgy's author, Martyrs, venerable Fathers, **patron of the church (placeholder)**, Joachim & Anna, then the day's saints, then "all the saints". Bright-season Paschal ending per Liturgikon 4th ed. p. 14 | Dec 13 2026 file (and all) |
| **"Instead of It is truly meet"** (megalynarion / feast hirmos) | **Guide** when non-default; SML 17 (Chrysostom) / 18 (Basil) for the music | **BY FEAST** (12 great feasts + leavetakings). **BY SEASON** for Lenten Sundays (St Basil "All creation") and Pentecostarion Sundays (Paschal megalynarion + Sunday-specific). Otherwise FIXED | 11/49 Sundays printed |
| **Kontakion** (for completeness) | Guide every date | **BY DATE/SEASON.** Ordinary Sundays use the "Ordinary Kontakion in Tone Two" (FIXED), never the resurrectional kontakion of the tone | 14/49 Ordinary; 0/49 resurrectional |

Books named in Archdiocesan documents:
- *The Liturgikon*, 4th ed. (2021). Store listing: https://store.antiochianvillage.org/Liturgikon-4th-Edition.html (no table of contents online).
- *Divine Liturgy* 2024 paperback, English, 108 pp., © 2024 AOCANA: https://store.antiochianvillage.org/Divine_Liturgy_2024_Paperback.html (no table of contents online).
- *Divine Liturgy* 2025 spiral, English-Arabic: https://store.antiochianvillage.org/Divine_Liturgy_2025_Spiral.html
- *The Book of the Epistles*; *The Divine and Holy Gospel Book* (Readings Chart notes).
- *The Services of Great and Holy Week and Pascha*, 2nd/3rd ed. (4th ed. planned for 2027) (Spring 2026 Instructions).

---

## TASK C — Hierarchs (antiochian.org, read 2026-12-18)

Diocese list: https://www.antiochian.org/dioceses says "eight Dioceses". Each diocese page is `https://www.antiochian.org/dashboard?name=<Diocese name>`.

| Diocese | Ruling hierarch (as the site words it) | Rank/style |
|---|---|---|
| New York and Washington, D.C. | "under the direct jurisdiction of the Metropolitan"; His Eminence Metropolitan **Saba** | Metropolitan. Full style in bulletins: "Archbishop of New York and Metropolitan of all North America". Surname given as (Isper) in his own column (Montreal bulletin); Wikipedia spells it Esber/Esper |
| Los Angeles and the West | His Grace Bishop **Anthony** | Bishop ("Auxiliary to the Metropolitan", St Michael Van Nuys) |
| Ottawa, Eastern Canada, and Upstate New York | His Grace Bishop **Alexander** ("led by") | Bishop; "Auxiliary Bishop of the Diocese of Ottawa…"; surname Mufarrij (Montreal bulletin) |
| Miami and the Southeast | His Grace Bishop **Nicholas** ("led by") | Bishop (surname not on page: UNCONFIRMED) |
| Toledo and the Midwest | **Archimandrite Jeremy Davis, archiepiscopal vicar** ("overseen by") | no bishop |
| Wichita and Mid-America | **Archimandrite Calinic (Berger), Archiepiscopal Vicar** | no bishop |
| Worcester and New England | His Grace Bishop **John** ("led by") | Bishop; "Auxiliary and Bishop of the Diocese of Worcester…" (Pawtucket) |
| Oakland, Charleston and the Mid-Atlantic | His Grace Bishop **Thomas** ("led by"); page also: "Rt. Rev. Bishop THOMAS (Joseph)", "Auxiliary Bishop" | Bishop |

There is no Archbishop rank among the diocesan hierarchs. All are "Bishop", styled "His Grace", auxiliary to the Metropolitan.

### Commemoration formula — STRUCTURE only
- **Litany of Peace** (Archdiocesan Presanctified Liturgy text and Paraklesis, `liturgicalinstructions`): "For our father and metropolitan N., (our bishop N.,) the honorable presbytery…". So: **Metropolitan by name, then the diocesan bishop by name in parentheses (optional, where there is one)**, then clergy and people. The Kansas parish text uses a neutral "(metropolitan or archbishop or bishop), N." form.
- **Augmented/fervent litany**: "Again we pray for our Father and Metropolitan N., (and for our Bishop N.)…" (Paraklesis; Presanctified).
- **Great Entrance** (camp booklet): "our Father and Metropolitan N., and all our brotherhood…" (Metropolitan only).
- **"Among the first…"** (Kansas text): Metropolitan N., then bishop N.
- **The Patriarch (John X) is not named by a parish priest.** The Primate commemorates the Patriarch when he himself celebrates. The Pheme and Polychronion of the Patriarch and of the Metropolitan exist (SML parts 12 and 37) and are chanted only at hierarchical services.
- **Hierarch present** (Convention liturgical-order guidelines, linked from the Liturgics page; https://antiochianprodsa.blob.core.windows.net/websiteattachments/f2a691eea70618256e9e84e66343a848.pdf — an older document naming Patriarch Ignatius IV and Metropolitan Philip):
  - Patriarch present → only the Patriarch.
  - Primate present → only the Primate.
  - Another Metropolitan/Archbishop/Bishop is the senior hierarch → Primate first, then that senior hierarch only ("ALL HIERARCHY PRESENT ARE NOT COMMEMORATED").
  - Great Entrance → only the senior present hierarch, by rank title ("Thy Metropolitanate/Archiepiscopate/Episcopate…").
- **Bulletin mastheads** (not liturgical text):
  - Metropolitan SABA, then "His Grace Bishop X, Auxiliary (Bishop) of the Diocese of Y";
  - in vicar-led dioceses the Archimandrite vicar is listed (All Saints MO);
  - in the Metropolitan's own diocese, the Metropolitan only (Potomac).

---

## UNCONFIRMED / open
1. Contents of *The Liturgikon* 4th ed. and the 2024/2025 pew books (which antiphon verses, typika or not, alleluia tables, koinonikon tables, feast antiphons). No table of contents is online. The pew-book page refs come only from All Saints MO (pp. 18/20/24/27).
2. Whether *The Book of the Epistles* carries the prokeimena and alleluia verses (the likely source of the alleluia, which the Guide never prints).
3. Why the Guide printed Sunday antiphons (Ps 92/105/106 + Ps 67/117 verses) for Lent I, 2026-03-01.
4. Practice when a Sunday is the parish's own patronal feast: no 2026 sheet found. Whether the patron troparion is then sung once, and whether the patron's readings displace the Sunday's.
5. A Miami-diocese parish sheet: none found. Bishop Nicholas's and Bishop John's surnames are not on the diocese pages.
6. El Paso's diocese (inferred from the Wichita page's state list; note both the Wichita and Miami pages list Louisiana).
7. St Mary Magdalene, Manhattan KS jurisdiction: from a directory listing, not antiochian.org.
8. Montreal "Aug 9" bulletin year: its Gospel does not match 2026.
9. Readings-chart vs Guide conflict: the 2026 Readings Chart gives Forefathers (12-13) Epistle Col 3:4-11, but the Guide READ file and the Phoenix bulletin read Gal 5:22-6:2 (for St Herman).
10. Whether the planned adoption of Patriarch John X's liturgikon rubrics will change the antiphon or Beatitudes practice.
11. Litany for the Catechumens: kept in Kansas. Whether parishes generally omit it is not shown in any Guide-copy sheet.
