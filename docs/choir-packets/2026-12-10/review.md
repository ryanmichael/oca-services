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

## Resolution — DV 12-16 (findings 10-12), 2026-12-10
- **10** — The row the review pointed at (stichera 9530, `aposticha:1:T6`) is a *different* hymn, "Great are the accomplishments of faith! In the fountain of flame". It was left alone. "Daniel, the Man of Desires" was in no row at all. It is now stichera **10853** (comm 2545, aposticha order 0, T6, thee/Thee wording as on scan p.3), and `menaion-aposticha-verses.json` 12-17 sets `apostichaGloryClaimsNow`. Both base and Tyler now sing ONE "Glory… now and ever…" over it, with no Octoechos Theotokion.
- **11** — Curated pair `reference/raphaela/parish-pairs.json` 12-17: lordICall 9528 → corpus December 17 #6. The Aposticha pair is carried inline with Connie's "Thee" wording.
- **12** — Variant `fixed-texts/variant-library/prophet-daniel-troparion.json` (`oca-music`, the engraved ©2006 sheet p.4) is picked for Tyler. It reaches Liturgy 12-17 too. The base troparion also sang a stray oca.org footnote "1" after "restful waters,". That class was swept across **166 troparia rows** and is now guarded in `drift:check` (footnote markers).
- Contract: `test/contracts/daily-vespers-1216-daniel.test.js` (7 tests). corrections_log 52-54.
- Packet-diff baseline: the three new sheets are recaptured. DV 12-16 has 5/5 located and in order. GV 12-12 has 6/7; the miss is Herman's Aposticha verse from the reused Dec 13 sheet. DL 12-13 has 1/4; the Forefathers kontakion is rendered (`kont-3`), but the OCR split it across the music lines. All three verbatim scores are 0 because OCR headers are glued onto the hymns.
- Provenance baseline: 2026-12-13 and 12-14 eves (Thyrsos, Eleutherius) are now General-Menaion. Until 6ee40c6 they sang the Forefathers' stichera under their own names.

## Resolution — follow-ups, 2026-12-10 evening
- **8** — Not a defect for the parish. St John reads one Gospel on Sundays ("We read 1 gospel on sundays (typically)"). The second Gospel was added in bdfce47 and removed again at Ryan's request (corrections_log 58). St Herman's Luke 6:17-23 stays behind the `includeSecondGospel` opt-in.
- **13, 14** — Ryan is tracking these down.
- **"O"** — Tyler prefers the vocative O (decided 2026-12-10). Applied: "O Holy Father," (GV Aposticha Glory, row 8139) and "O wondrous Daniel" (DV LIC, row 9522), as inline pairs in `reference/raphaela/parish-pairs.json`.
- **Akathist to St Spyridon** — out of scope; Akathists are ignored.
- corrections_log 55-58 (58 reverts 55).

## Resolution — GV 12-12 + DL 12-13 word diff, 2026-12-11

Read visually from the scans, then Ryan's decision: **"Follow the sheet"**, meaning Tyler takes the sheet's text *and* register. All changes below are Tyler-only unless marked.

- **Troparia/kontakia.** Four new variant-library keys, each `oca-music`, picked for Tyler:
  - `forefathers-sunday-troparion` (©2018)
  - `forefathers-sunday-kontakion` (©2018)
  - `herman-alaska-troparion` (©2003; OCA's own modern row 4097, word for word)
  - `herman-alaska-kontakion` (©2019)
- **Lord I Call.** Inline pairs in `parish-pairs.json` 12-13:
  - Forefathers 2–4 (10847–10849), in the sheet's modern register.
  - St Herman ×3 (8130–8132): "leader of the Aleuts", "an untamed people", "the native peoples".
  - Herman's Glory keeps "send"; the sheet's "sent" is a typo.
- **Second Communion Hymn** "O you righteous": Tyler `daily-propers.json` overlay.
- **All parishes.** A stray oca.org footnote digit after a closing quote ("…if Thou wilt."1) was removed from 18 troparia rows. `drift:check` FOOTNOTE_RE now catches that shape.
- **Known gap.** The overrides are keyed to 12-13. In 2027 the Forefathers fall on 12-12, and Tyler will hear the OCA text for the Forefathers hymns (Herman stays on 12-13).
- **Still open:** 13 (Lord I Call Theotokion, "In the Red Sea" T5 vs our T3 Dogmatikon), 14.
