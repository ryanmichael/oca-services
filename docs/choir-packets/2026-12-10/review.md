# Packet review — 2026-12-10 blast (GV 12-12, DL 12-13, DV 12-16)

Rendered as Tyler: `?translation=st-john-damascus-tyler` at `7fc8a5f`. (`?parish=` is
silently ignored and renders the OCA base, which is the false-green trap.)
Oracle: `reference/orders/2026-1213-order-services.txt` (no scrape docx for the week).
`choir-week-verify` = 0/0/0. **Every defect below passed it.**

## Root cause (GV + DL): Forefathers keyed as a FIXED 12-13 commemoration

`commemorations` id 2521 "Sunday of the Forefathers" sits at month 12 / day 13. Its
`stichera` rows are **Herman's texts** (LIC 3×T2 "With what wreaths…" + 3×T4, Glory T5
"Thou didst send forth Thine Apostles", Aposticha Glory T1 "O Holy Father"). Herman's own row
(2522) has troparion T4 + kontakion T3 but **no stichera**, and neither reaches the render.
The real Forefathers stichera (LIC 4×T8 "Today as we celebrate the forefathers' memory";
Aposticha Now T3 "Come all who love the feast") are **not in the DB**.
Spillover: **2027-12-13 is a Monday and renders Forefathers ×4**, while the real 2027
Forefathers Sunday (12-12) renders ×1. This is the class described in
`project_movable_service_projection` / `project_triodion_year_specific_rows`.

## Findings

| # | Service · piece | Packet (Connie) | Ours (Tyler) | OCA order | Bucket |
|---|---|---|---|---|---|
| 1 | GV · LIC stichera | Res + **4 Forefathers T8** + 3 Herman T2 | 4 Res + 6 Herman (3 T2 + 3 T4), **0 Forefathers**; labelled "Sunday of the Forefathers" | 3 Res + 4 FF T8 + 3 Herman T2 | **our-defect** (mis-key) |
| 2 | GV · Aposticha Now | Forefathers T3 "Come all who love the feast" (sticker "Both now…") | "Behold, Isaiah's prophecy" T1 | Forefathers T3 | **our-defect** |
| 3 | GV · Troparia | Herman T4 (Moleben troparion "O blessed Father Herman… North Star") + Forefathers T2 | Res T3 · Glory Forefathers · Now dismissal theotokion T2; **no Herman** | Res · Glory Herman T7 · Now Forefathers T2 | **our-defect** |
| 4 | GV · OT readings | Wisdom 3:1-9 · 5:15-6:3 · 4:7-15 | **none rendered** | same three | **our-defect** (paremia gap) |
| 5 | DL · Troparia/Kontakia | Forefathers trop T2, Herman trop T4, **Herman kontakion T3** (9 Aug Glorification text), Forefathers kontakion T6 | Res, St John, Forefathers trop · Res, St John, Forefathers, Protection kont; **no Herman trop or kontakion** | + Herman trop T7, Glory Herman kont T3, Now Forefathers kont T6 | **our-defect** |
| 6 | DL · Prokeimenon | Forefathers T4 "Blessed art Thou, O Lord God of our fathers" + Herman T7 "Precious in the sight" | Resurrection T3 "Sing praises to our God" only | Forefathers T4 + Herman T7 | **our-defect** → `liturgy-propers-wire` |
| 7 | DL · Alleluia | (no sheet) | Resurrection T3 | Forefathers T4 + Herman T6 | **our-defect** → `liturgy-propers-wire` |
| 8 | DL · Gospel | (no sheet) | Luke 14:16-24 only | + Luke 6:17-23 (Herman) | **our-defect**: the Epistle pair (Col + Gal) renders and the Gospel pair does not |
| 9 | DL · Koinonikon | "Praise the Lord" + **"Rejoice in the Lord, O you righteous"** (Freyshov) | "Praise the Lord" only | both | **our-defect** → `liturgy-propers-wire` |
| 10 | DV 12-16 · Aposticha Glory/Now | "Daniel, the Man of Desires" T6 | Octoechos Theotokion T3 "O Maiden, my sins are many" | (Menaion Glory/Now) | **our-defect**: the row exists (`aposticha:1:T6`, id 2545) but does not render |
| 11 | DV · LIC Glory | Raphaela "Faithful, today the prophet Daniel has gathered us in Spirit" | OCA thee/thou "Today, the Prophet Daniel hath spiritually assembled us" | — | **our-defect (Tyler layer)**: the Raphaela layer missed the Glory slot |
| 12 | DV · Troparion | "…rejoiced in the **fountain** of flames" (OCA engraved ©2006) | "…in the **source** of the flame" | — | **our-defect (Tyler)**, small word diff |
| 13 | GV · LIC Now | **Tone 5** Dogmatikon "In the Red Sea of old" (flagged) | Tone 3 Dogmatikon "How can we not wonder" | Tone 3 | **DECISION**: pp. 3-5 are a reused "December 13 / Vespers" Herman sheet. Tyler rule = defer to Connie, but it may be a reused-sheet error |
| 14 | GV · LIC Resurrection count | header "(Six stikhera for the Resurrection and)" (truncated, from a Forefathers-only sheet) | 4 | 3 | **DECISION**: how many Res does Tyler sing with 4 FF + 3 Herman? |
| 15 | DL · Beatitudes | (no sheet; reader-led) | 6 Resurrection | 4 Res + 4 FF Ode 3 + 4 Herman Ode 6 | known gap (`project_beatitudes_oca_gap`), low |

## Matched (verified)
- Mapping: GV 12-12 → content 12-13; DL 12-13; DV 12-16 → content 12-17 (Daniel). All Tone 3.
- GV LIC Glory: Herman T5 "Thou didst send forth Thine Apostles" ✓ (Tyler text matches).
- GV Aposticha: Resurrection T3 ✓; Glory Herman T1 "O Holy Father" ✓ (Tyler text = Connie's "you").
- GV Forefathers troparion T2 ✓; Prokeimenon "The Lord is King" ✓.
- DL Epistles Col 3:4-11 + Gal 5:22-6:2 ✓; Gospel Luke 14:16-24 ✓; Forefathers kontakion T6 ✓.
- DV LIC: 3 Octoechos + 3 Daniel T4, **Raphaela text = Connie's** ✓ (she adds "O" before "wondrous Daniel"); Now Forefeast "Come, let us faithfully celebrate in advance" ✓; troparion T2 ✓ (bar #12).
- Rector 12-06 schedule confirms GV Sat 6pm / DL Sun 10am. Sat 9am **Akathist to St Spyridon** has no sheet.
