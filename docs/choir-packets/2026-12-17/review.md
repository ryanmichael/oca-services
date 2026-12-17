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
