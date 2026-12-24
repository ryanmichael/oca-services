# Packet review — 2026-12-17 blast

Services: Great Vespers 12-19 (content 12-20), Divine Liturgy 12-20, Daily Vespers 12-23 (content 12-24).
Renders compared: base + `?translation=st-john-damascus-tyler`, pulled 2026-12-17 from a fresh :3000.
Oracles: `reference/orders/2026-1220-order-services.txt`; OCA scrapes `2024-12-22` (Sunday before Nativity),
`2024-12-20/21/23` (weekday forefeast analogs — **no OCA scrape exists for weekday Dec 24**), `2024-02-18` (T4 Resurrection set).
Every page read visually (GV 12/12, DL 8/8, DV 9/9). Every non-no-op row below was re-checked against the scan and the render.

## Our defects

| # | Service | Piece | Packet / oracle | Ours | Fix |
|---|---|---|---|---|---|
| D1 | DV 12-23 | LIC shape | Correction doc (Raphaela Dec 24) + OCA weekday-forefeast analogs: 6 Menaion stichera — 3 forefeast T5 at V6–V4, 3 Eugenia T8 at V3–V1, no Octoechos | 3 Octoechos T4 at V6–V4; all 3 forefeast stichera **fused into one block** (`lic-hymn-v3`, DB stichera 9549, 1480 chars); Eugenia #3 (DB 9552) **dropped** | split 9549 into 3 rows (migration); then the slot logic fills 6 Menaion |
| D2 | DV 12-23 | LIC Glory/Now | Doc: one "Glory… Now and ever… (of Christmas Eve) Tone 2" "The time of our salvation draws near!" | `lic-glory-hymn` T6, labelled "the martyr" (DB 9553); then an Octoechos Theotokion at Now | tone 2, label forefeast, Glory+Now as one hymn |
| D3 | DV 12-23 | Aposticha | Doc: forefeast T1 "The kings of the east have come" (DB 9554/9555) + Glory/Now T6 "Celebrate, Zion!"; OCA analogs use forefeast aposticha | Octoechos T4 ×3 + "Celebrate, Zion" T6 + Octoechos Theotokion T6 | use the Menaion aposticha, no Theotokion |
| D4 | DV 12-23 | Troparia | Packet: Eugenia (p.7) then Eve troparion (p.8–9); OCA analogs: saint, Glory… forefeast troparion | Eve troparion + Dismissal Theotokion; Eugenia troparion absent (DB troparia 4213 exists) | saint troparion + Glory/Now forefeast; no Theotokion |
| D5 | GV 12-19 | Troparion of the Fathers (Glory) | OCA 2024-12-22 + packet p.10: "rejoiced in the fountain of flames as though in the waters of rest… a shepherd to the lions as though they were sheep.// So by their prayers" | the Dec 17 Prophet Daniel wording ("source of the flame, as if by restful waters… shepherd of lions as of sheep") | Sunday-before-Nativity row → OCA Sunday text (base + Tyler) |
| D6 | DL 12-20 | Fathers troparion T2 | same as D5 (packet p.2) | same Dec 17 wording | same fix as D5 |
| D7 | DL 12-20 | Fathers kontakion T1 | OCA + packet p.5: "Rejoice, O Bethlehem! Prepare thyself… Chief Shepherd… Forefathers… glorify the Virgin nursing Him" | "Be glad, O Bethlehem!… Great Shepherd… Fathers… praise the Virgin who nurses Him" | OCA text (Tyler register: "yourself", per packet) |
| D8 | DL 12-20 | Forefeast kontakion T3 | OCA + packet p.6: "to give birth to the Eternal Word. Hear the glad tidings and rejoice, O universe!" | "give birth ineffably to the pre-eternal Word. Hearing this, rejoice, O inhabited earth!" | OCA text |
| D9 | DL 12-20 | Resurrection kontakion | OCA order 2026-12-20 (and 2025/2024/2023): Glory… Fathers T1, Now… Forefeast T3 — **no Resurrection kontakion** | `kont-0` T4 "My Savior and Redeemer" rendered | drop on Sunday before Nativity |
| D10 | GV 12-19 (all tones) | Octoechos hyphens | OCA "life-creating", "all-powerful", "life-bearing" | "lifecreating", "allpowerful", "lifebearing" — 10 compounds stripped in `variable-sources/octoechos.json` (from the original scrape, `7a4ef4c`) | restore hyphens |

> **Corrected 2026-12-23, after the service (Ryan, in church).** For Tyler, D1-D3 read
> the correction doc too widely. The choir sang the sheet's p.2 (3 Octoechos to the
> Apostles), 3 to Eugenia from the doc *in place of p.3 only*, the p.4 Theotokion, and
> the p.5-6 Octoechos Aposticha + Theotokion. No Nativity stichera. Tyler now follows
> that (`vespersWeekdayOctoechosOn` = 12-24); D1-D3 stand for the base.

## Tyler parish practice (packet ≠ OCA; Tyler follows Connie)

| # | Service | Piece | Packet | Ours |
|---|---|---|---|---|
| P1 | GV 12-19 | Aposticha Glory (Fathers) | **Tone 8** (Raphaela); "Rejoice, honored prophets… They became" | T2 (OCA order); "Rejoice, O honored Prophets… You became" |
| P2 | GV + DL | Forefeast troparion T4 | "Adorn **yourself**… Christ comes to restore the image which He made in the beginning!" (OCA music ed.) | "Adorn thyself… Christ is born to raise up again what fell in former times, His image." (= OCA scrape) — also `pot-close-troparion` |
| P3 | GV 12-19 | Aposticha Now | "O Bethlehem", "O cave", "O you mountains" | "Bethlehem", "O cavern", "you mountains" |
| P4 | GV 12-19 | LIC forefeast ×3, Glory, Now | Raphaela you/your edition, added vocative "O"s | OCA thee/thou |
| P5 | DV 12-23 | LIC forefeast ×3 | Raphaela you/your (doc) | stSergius thou (DB 9549) — fold into D1 |
| P6 | DV 12-23 | Eve troparion ending | "Christ is born to raise up again what fell in former times, His image." | "Christ is born, raising up the image that fell of old." |
| P7 | DV 12-23 | Eugenia troparion | common martyr "Your holy martyrs, O Lord" (pen title "Nun Martyr Eugenia of Rome") | (absent — D4) |

## Packet issues (for Connie)

- **DV 12-23 pp.2–4:** the Octoechos LIC stichera (numbered 6/5/4) and the Wednesday common Theotokion fall with the retracted p.3, which was the 2023 *Sunday* Dec 24 (Holy Fathers) set. The correction doc has 6 Menaion stichera.
- **DV 12-23 pp.5–6:** the Aposticha are Wednesday Octoechos + a Theotokion; the doc (and OCA practice) use forefeast Aposticha ("The kings of the east") + "Celebrate, Zion!". The email corrected only LIC — **ask whether the Aposticha change too.**
- **DV 12-23 p.1:** LIC refrain set in T4; with the corrected stichera the first is T5.
- **GV 12-19 p.5:** rubric "Now and ever… (Of the Tone of the Resurrection)" contradicts p.6, which supplies the forefeast Now (as OCA appoints). p.6 is what gets sung.
- **DL 12-20 p.8:** koinonikon sheet headed "Saturday / First Sunday of Lent, Sixth Sunday after Pascha" — reused sheet; the hymn ("Rejoice in the Lord, O you righteous") is right for today.

## Matched (no-op)

GV: LIC refrain; Resurrection stichera ×4 T4 (bar hyphens); Fathers stichera ×3 T6 verbatim; Aposticha Resurrection ×4 T4; Resurrectional troparion T4. Order, count and tone in every slot except P1.
DL: Resurrection troparion T4; order of troparia/kontakia = OCA order; prokeimenon "Song of the Fathers" T4 (Tyler already carries the packet's "for ever"/"Thou art righteous"); Alleluia T4; koinonikon "Rejoice in the Lord".
DV: Eugenia LIC #1–#2 text = doc (Raphaela, you/your); Aposticha Octoechos #2.

## Not covered

- Sunday 12-20 **Matins** (no sheet). Ruling 2026-12-17: Matins flows straight into Liturgy at Tyler, no dismissal — not rendered (see body.md).
- Beatitudes (reader-led; Forefathers/Forefeast troparia missing — the known Beatitudes OCA gap).
- Patron troparion/kontakion at the 12-20 Liturgy (Tyler INV-1/2) — packet silent.

---

# Nativity sheets — reviewed 2026-12-22

Sheets pulled 2026-12-22 from the choir site's Great Feasts page: Royal Hours
(28 pp), Vesperal Liturgy (14 pp), Compline (13 pp, unclassified), Matins
(25 pp), Festal Liturgy (21 pp). Every page was read by one reader per
service. Every row below that is not a match was checked against the scan
and our block. Renders: base and `st-john-damascus-tyler`; base and Tyler
agree on every row here unless stated.

Correction to an earlier note: the rubric "At the Litya (Sung at Compline,
unless Christmas falls on Sunday or Monday)" is Raphaela, `December 25.txt`
line 254, not the 2023 OCA order. That order is the Sunday-of-the-Fathers
vigil and has no Nativity Matins.

## Our defects

| Service | Piece | Sheet / oracle | Ours | Where |
|---|---|---|---|---|
| Evening 12-24 | Service shape | Great Compline (God is with us, Intercessions, troparion, kontakion, Litya stichera ×2 T1, Aposticha T2/T3/T3, Glory/Now T4, St Symeon sung, troparion, blessing of bread), then Matins | `/api/vigil` = Great Vespers again (Lord I Call "Come, let us greatly rejoice" already sung that morning) + Litya petitions with **no stichera** + **no Aposticha** + Matins | **FIXED `f2ce3b9`** (staging 12-22): Great Compline + Matins on weekday Nativity/Theophany eves; Tyler prints the sheet's Intercessions, 2 Litya stichera and Aposticha |
| Matins | Post-Gospel | p7 (= Raphaela 439-463): Glory **and** Now "All things are filled with joy today" T2; after Ps 50, T6 "Glory to God in the highest … Today Bethlehem receives Him" | ordinary Sunday "Through the prayers of the Apostles / Theotokos"; T2 hymn after Ps 50; **T6 absent** | T6 text is held: `variable-sources/menaion/december-25.json:85` (unwired) |
| Matins | Ypakoe after Ode 3 | p10 (= Raphaela 580) T8 "Calling the Magi by a star" | `mt-canon-sed3-0` T8 "How can a womb contain Him…", labelled "Sessional Hymn after the Polyeleios"; Ypakoe in no render | |
| Matins | Ode 9 | p18-19: "Magnify, O my soul…" refrain **then** irmos, ×2 (Raphaela 926 "Repeat Megalynarion and Irmos") | irmos first with no megalynarion; megalynarion tacked on after the katavasia (`mt-canon-ode9-mega`); katavasia block carries an "(or, the ninth heirmos of the second canon…)" rubric as sung text | |
| Matins | Ode 8 | p17 "We praise, we bless, we worship the Lord" (Raphaela 907) | absent from every render | |
| Matins | Praises opening | p21 "Let everything that breathes … Praise the Lord from the heavens … To You, O God, is due a song" | Lauds starts at "Praise Him for His mighty deeds" | check whether this is every Matins |
| Matins | Gospel dialogue | p6 LHM ×3 / And to thy spirit / Glory to Thee, O Lord (before and after) | only the reading | same gap at all 4 Royal Hours |
| Matins | Magnification | p3-4 (OCA music) Glory… Now… then "We magnify" once more; pen strikes the Alleluia | 2 verses, no Glory/Now, no final repeat | |
| Festal Liturgy | Troparion | OCA 12-24 text "light of wisdom … the Orient from on high"; sheet p7/p21 same; our own `a3-r*` same | `trop-0`, `dt-trop`, `pot-close-troparion`: "Light of knowledge … the Dayspring" — two translations in one service | `variable-sources/great-feast-variants.json:98` |
| Festal Liturgy | Kontakion | OCA 12-24 "the eternal God was born as a little Child"; sheet (OCA music) "Eternal God is born as a Little Child" | `kont-0`/`dt-kont` "the Pre-Eternal God was born as a young Child" | same file |
| Festal Liturgy | Entrance | p7 pen "Priest: Introit → Troparion" (Raphaela 1097 "Out of the womb before the morning star…") | no entrance verse; choir "Come, let us worship … O Son of God, born of the Virgin" | `nativity` entry has no `entranceVerse` (Transfiguration/Elevation do) |
| Royal Hours | Reader before the troparion | p1 "Reader: Alleluia ×3, Glory to Thee O God ×3 / Glory to the Father…", troparion, then "Both now and ever" + Theotokion (reader) | troparion, then one block "Glory … now and ever … Amen", then Theotokion as **choir** | all four Hours |
| Royal Hours | Gospel dialogue | p5/11/17/25 LHM ×3, And to thy spirit, Glory to Thee O Lord | reading only | |
| Royal Hours | Hours 3/6/9 | "(Begins as usual…)" | each starts straight at the psalms | |
| Royal Hours | Ending | p27 (pen): Meet it is / More Honorable / Glory… Now… / LHM ×3 / Father, bless; priest lines struck, "Glory to thee O God, glory to thee" added; **no Typika** | Typika rubric + Typika kontakion + dismissal | needs a ruling: is the Typika served at Tyler? |
| Vesperal Liturgy | LIC verse 7 | sheet p3 and OCA "supplications" | "supplication" | minor; reader |

## Tyler parish practice (packet ≠ ours; Tyler follows Connie)

- **Royal Hours, every hymn:** troparion, stichera, Glory/Now stichera = Raphaela (you/your, e.g. "Make ready, Bethlehem", "Christ is born, raising up the image that fell of old!"); each sticheron sung once (ours repeats, adds 2nd verse); Theotokia read by the reader. Kontakion = OCA (matches).
- **Vesperal Liturgy troparia after readings 1-3 and 4-6:** Raphaela verbatim ("You were born secretly in the cave" / "You have shone forth from a Virgin, O Christ", refrains "And it brought Magi…" / "You have led Magi…", verse "dwellings of Judah"). Not in our data anywhere.
- **Vesperal Liturgy wording:** LIC v8 "O Lord, hear my voice"; "the wall which divided"; "born of a Virgin"; ep. prokeimenon "unto me".
- **Matins:** canon irmoi, Lauds stichera, doxastikon, sedalia in Raphaela wording; troparion setting "dawned upon the world"; matins prokeimenon "hath sworn and will not repent".
- **Festal Liturgy:** antiphon verses (different psalm translation; Antiphon 1 has 3 verses, ours 4); prokeimenon "Let all the earth worship Thee" (**misfiled here, corrected 12-22:** OCA 2025-1225 divlit has the same wording, so it was OUR defect; fixed with the Alleluia verses, see below); Ode 9 refrain + irmos wording at the Hymn to the Theotokos; canon irmoi at Communion; **final troparion alone, pen strikes Glory/Now + kontakion**; one Slavonic pass of "As many as".

## Packet issues (for Connie)

1. **Vesperal Liturgy prokeimenon sheet is "Wednesday Evening", Tone 5 "O God, save me in Thy name" (PDF p11).** 12-24-2026 is a **Thursday**; we render Tone 6 "My help is from the Lord". The sheet looks reused from 2025, when 12-24 was a Wednesday.
2. **Vesperal Liturgy Glory sticheron (Cassia) breaks off** at the foot of booklet p7 ("…of the pure Virgin, the"); booklet p8 is not in the PDF. Also "Thou was" (for "wast") and "Thou has" in the stichera.
3. Royal Hours p19 printed "Third" Royal Hour for the Ninth (pen-fixed already). Blessing-of-bread sheet footer "Ss Peter and Paul – Vigil" (harmless).

## Matched (no-op)

Royal Hours kontakia (×4) and 2nd prokeimenon; Vesperal LIC refrain + tone, stichera count/order/tones, O Gladsome Light (Tyler), Alleluia Tone 5 (pen-confirmed), Trisagion; Matins God is the Lord T4, exapostilarion ×3, troparion after the Doxology, kontakion position; Festal Liturgy "As many as", Communion hymn, patron troparion dropped (feast trumps), troparion/kontakion tones.

## Not covered by the packet

Vesperal Liturgy Hymn to the Theotokos (our **Tyler** text "In thee rejoiceth all creation" ≠ OCA "All of creation rejoices", base = OCA) and Communion hymn; Matins Polyeleos psalms, Great Doxology; all ordinary responses.

## Correction 2026-12-22 (after the fixes)

- **Festal Liturgy prokeimenon and Alleluia:** listed above as Tyler parish practice. They are
  our defect: OCA's `2025-1225-texts-divlit-tt.docx` (now in `reference/oca-service-texts/`)
  reads "Let all the earth worship Thee and praise Thee…", as the packet does, and "The heavens
  are telling… His handiwork" / "Day to day…". Ours had "All the earth shall worship Thee…" and
  "The heavens declare… the work of His hands". Switched to OCA's wording.
- **Entrance verse:** the OCA text is that file's "Entrance Verse" (Ps. 109:3-4); added.

## Tyler wording applied 2026-12-23 (Ryan: "use her wording")

Every row under "Tyler parish practice" for the Royal Hours, Vesperal Liturgy and Matins is applied for
Tyler, except the Matins canon irmoi, Ode 9 refrain and "We praise, we bless" (p8-19): that setting is the
licensed Holy Transfiguration Monastery translation and cannot be committed here. Correction to the row above:
the irmoi are not Raphaela wording, and of the sessional hymns only the Ypakoe is printed.

## Festal Liturgy applied 2026-12-23

Tyler: the struck troparion on p7 ("New Version" = p8, "dawned upon the world") everywhere it is sung, the
antiphon verses and refrain, "with a star… is born", and the last troparion alone (p21). Every parish: OCA's own
antiphon verses (2025-1225 divlit) and no "Come, let us worship" after the entrance verse. Not taken: the Ode 9
hymn and the Communion irmoi (licensed translation).

## Vesperal Liturgy troparia, corrected after the service 2026-12-24

Sheet p12-13 ("You were born secretly in the cave" / "You have shone forth from a Virgin") was not what the choir
sang: Ryan heard "Wise Men", the OCA text. Tyler takes the OCA troparia and verses there. The Nativity sheets were
scanned 12-09 and sit on the site's standing Great Feasts page; this one also carries a Wednesday prokeimenon for a
Thursday, so it was probably reused from an earlier year. Treat such sheets as less certain than the weekly ones.
