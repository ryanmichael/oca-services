# Packet review — 2026-12-04 blast (Connie, "St John Choir Email Blast 12/04")

Reviewed 2026-12-04 against a fresh `node server.js`, parish render
(`translation=st-john-damascus-tyler`). Oracle: `reference/scrape/2024-12-06.docx`
(OCA DLMT, St Nicholas) + `reference/orders/2026-1206-order-services.txt`.
Mapping verify: 0/0/0. No vigil appointed 12-05..12-10.

| Sheet | API | Content |
|---|---|---|
| 12.05.26 Great Vespers (11pp) | `/api/service?date=2026-12-05` | 12-06 St Nicholas on Sunday, Tone 2 |
| 12.06.26 Divine Liturgy (8pp) | `/api/liturgy?date=2026-12-06` | 27th Sunday after Pentecost + St Nicholas |
| 12.09.26 Daily Vespers (9pp) | `/api/service?date=2026-12-09` | 12-10 Martyrs Menas, Hermogenes, Eugraphus (sheet: "Wed Eve Vespers") |

## Findings (most service-critical first)

| # | Service | Piece | Packet | Ours | OCA | Bucket |
|---|---|---|---|---|---|---|
| 1 | Liturgy 12-06 | St Nicholas prokeimenon | **Tone 7** "The righteous one shall rejoice in the Lord, and shall set his hope on Him" / Vs "Hearken, O God, to my voice" (p.7) | **Tone 1** "My mouth shall speak wisdom" — `general-menaion-propers.json` `hierarch` fallback | Tone 7 "The righteous shall rejoice in the Lord / and shall hope in Him" (order + 2024 scrape) | our-defect |
| 2 | Liturgy 12-06 | St Nicholas Alleluia | (no sheet) | **Tone 2** "The mouth of the righteous shall meditate wisdom" — GM fallback | **Tone 4** "Thy priests shall be clothed in righteousness…" / "The Lord has chosen Zion…" | our-defect |
| 3 | GV + Liturgy | St Nicholas troparion T4 | "In truth thou wast revealed to thy flock…" (Liturgy p.2, ©2018 OCA; GV p.10 is the ©2003 you-register edition) | "The truth of things revealed thee to thy flock…" (`menaion/december-06.json`, st-sergius source) | = packet | our-defect (base + Tyler) |
| 4 | Liturgy 12-06 | St Nicholas kontakion T3 | "Thou didst appear as a priest in Myra, O Saint Nicholas…" (p.4) | "Thou wast shown forth in Myra as an officiant of the sacred rites…" | = packet | our-defect (base + Tyler) |
| 5 | GV 12-05 | Aposticha "Now and ever" | "(Theotokion of the Preparation)" "Unwedded Virgin, from where have you come?" (p.8) | "My Maker and Redeemer, Christ the Lord…" T6 (Octoechos) | Tone 6 (for the Forefeast) "O unwedded Virgin, from whence hast thou come?" | our-defect |
| 6 | GV 12-05 | LIC 6th Nicholas sticheron (v1) | "What crowns of praise…" marked **(twice)** (p.4) | "What songs shall we sing to praise the bishop?" | v3 = "(Repeat: 'What crowns of praise…')"; Sunday takes v8→v3 | our-defect (repeat marker dropped) |
| 7 | DV 12-09 | LIC Glory/Now | ONE "Glory… now and ever…" — "Theotokion in the tone of the week" (Menaion rubric, p.3) → Octoechos T2 "Like a great Sun, the Word…" (p.4) | Glory: "Without corruption didst thou give birth unto God" T1 (comm 2504 order=0) + Now: Octoechos T2 — **two Theotokia** | Menaion rubric = packet | our-defect — known baseline row `2504:lordICall` ([[project_glory_slot_theotokion]]) |
| 8 | GV 12-05 | Aposticha Res. sticheron 4 | "…great mercy!" ; "as the Almighty One" | "great **mer - - - - cy!**" ; "as the Mighty One" | — | our-defect: music-syllable artifact; 6 in `variable-sources/octoechos.json` (lines ~1445, 2724, 2742, 4036, 5307, 6785) |
| 9 | GV 12-05 | Aposticha Glory (St Nicholas) | **Tone 2**, pen pitches "G B♭ D B♭"; "O Man of God, faithful servant, and minister of the Lord, man of desire… Let your supplication for us to the King be unceasing!" | Tone 6, OCA text "O man of God and faithful servant, minister of the Lord and man of desires…" | Tone 6 (by John the Monk) | Tyler text (match Connie); **tone = ask Connie** |
| 10 | DV 12-09 | LIC Now Theotokion text | "Like a great Sun, the Word…" | "The Word, equal in honor with the Father…" | — | Tyler text |
| 11 | DV 12-09 | Aposticha (3 Wed stichera) | "Our unrighteous deeds…", "ye protect your people", "Not only did you defeat the enemy in thy sufferings" — **mixed you/thy in the sheet itself** | thee/thy consistently | — | Tyler text; packet mixes register — ask before copying |
| 12 | GV 12-05 | small wording | LIC v6 "O bishop of Christ", "O Father"; Glory "O Ye that love the feasts" | "bishop of Christ", "Father"; "You that love the feasts" | — | Tyler text (trivial) |
| 13 | Liturgy 12-06 | Beatitudes | (no sheet — reader-led) | 6 Resurrection troparia only | 6 Res + 4 from Ode 3 of St Nicholas 1st canon | known gap ([[project_beatitudes_oca_gap]]) |

Packet notes (for the director, low stakes): the prokeimenon sheet is headed
"Forerunner; A Service for a Martyr (and Tuesday)" and the koinonikon "Koinonikon —
Tuesday" — reused sheets, texts correct for St Nicholas.

## Matched (verified)
- GV: 4 Resurrection LIC stichera T2 (verbatim); 5 St Nicholas stichera 1–5 (verbatim but for the "O"s);
  LIC Glory T6 "…love the feasts"; Dogmatikon T2; Resurrection Aposticha 1–3 verbatim;
  troparia Res T2 → Glory Nicholas T4 → Now "The mystery of all eternity" T4 (= OCA "GV alone").
- Liturgy: Res troparion T2, Res kontakion T2, Steadfast Protectress T6 — Connie's pen
  corrections ("your"→"thy", "you"→"thee"/"thou") match our tt register; communion hymns
  "Praise the Lord…" + "The righteous shall be in everlasting remembrance" ✓.
- DV: 3 Octoechos Wed LIC stichera T2 + 3 Martyrs T1 (Raphaela layer, verbatim to Connie);
  Wed prokeimenon; Aposticha structure; troparion T8 + Wednesday dismissal Theotokion T8.

## Resolution

- #1–8 fixed in `944490a`; #9 (Tyler Aposticha Glory → Raphaela Tone 2 "Man of God") in the same commit.
- 2026-12-05, standing rule: **always defer to Connie's packet** (text, tone and register; no "ask Connie").
  - #10 was already covered by the `martyrs-menas-lic-now` variant ("Like a great Sun…").
  - #11 → Tyler Octoechos overlay `tone2.wednesday.vespers.aposticha`, transcribed as printed (register mix kept).
    Reaches every Tone 2 Wednesday evening: 12-09, 2027-02-03, 05-19, 09-08, 11-03.
  - #12 → variants `nicholas-lic-living-in-myra` and `nicholas-lic-glory`, pinned for Tyler (the director's "O"s).

### 2026-12-09 re-check before the service (DV 12-09)

A line-by-line re-read of the DV sheet against the live Tyler render found two
audible differences the first pass had counted as matched:

- LIC Wednesday Tone 2 sticheron (5): sheet "**O** stars of the spiritual east; shining
  lights of the sun" vs ours "Stars…; **O** shining lights" → Tyler Octoechos overlay
  `tone2.wednesday.vespers.lordICall`, all three stichera transcribed as printed
  (others differ in spelling only: ploughed, travelled, Word, faith, Heaven).
- Martyrs' troparion T8 (pp.7–8): sheet "**naked** bones pour forth healing" vs ours
  "**bare** bones" → variant `martyrs-menas-troparion/oca-music`, pinned for Tyler.
  The sheet's "**though** their ascetic labors" reads as an engraving typo for
  "through" and is NOT carried — flag to the director.
