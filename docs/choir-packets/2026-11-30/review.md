# Packet review: 2026-11-30 (DV 12-02, patronal GV 12-03, Festal Liturgy 12-04)

All 21 pages were read visually; the OCR was used only as an index. Our side is the
render for parish `st-john-damascus-tyler`. **Decided 11-30:** St John is
principal on his feast, and Barbara and Hotovitzky are dropped entirely (Connie's lead).

Pen marks the OCR missed:
- GV Lord I Call: "on 6", and each "(x3)/(x3)/(x2)" is struck and changed to **2**. That gives **6 stichera**: 3 texts sung twice each.
- GV Litya: "GNE" before the 3rd sticheron.
- GV Aposticha: "Glory… + NE". Glory and Now are combined, with no theotokion.
- Liturgy: "GNE" after the troparion. Praises page re-headed "Communion Prer St John". The Now theotokion is struck.

## Findings, most service-critical first

| # | Service | Piece | Packet | Ours | Bucket | Do |
|---|---|---|---|---|---|---|
| 1 | GV + Lit | Precedence | St John only, throughout | Hotovitzky principal, then Barbara, then John | **our-defect (structural)** | `audit-driven-fix`: patron is principal on his feast, others dropped; INV-6 |
| 2 | GV | DB keying | n/a | Row 2469 (Hotovitzky) holds the whole combined Barbara+John Vespers. Row 2471 (John) holds Barbara's 4 Lambertsen stichera (orders 0–3) | **our-defect (mis-key)** | `audit-driven-fix`; a movable-propers-on-fixed-saint instance |
| 3 | GV | Lord I Call | Tone 8, St John ×6: "O most wise father John" ×2, "O glorious father John" ×2, "Come, O ye earthborn" ×2 | 5 Barbara (t2) + 3 John in the OCA "What shall we call thee" translation | our-defect + parish text | Texts 1–2 match Lambertsen row 2471 ord 4–5 verbatim. Text 3 wording differs ("O mortals" in ours, "O ye earthborn" in hers), so use her wording |
| 4 | GV | LIC Glory | Tone 6, St John: "Preserving within thee the original image untainted…" | Barbara, Tone 6 | parish-practice | Not in our corpus. Author from the packet into the Tyler layer (`choir-correction`) |
| 5 | GV | LIC Now | **not in packet** (booklet pp. 3–5 skipped) | Glory+Now combined, no theotokion | open | Ask Connie which theotokion is sung |
| 6 | GV | Litya stichera | Tone 2, 3 stichera; "GNE" before the 3rd | **none rendered**, litany only | parish-practice | Connie built these from St John's **canon troparia**: Ode 3 tr. 3–4 and Ode 4 tr. 3 in `menaion/december-04.json` (Lambertsen). Route to `choir-correction`, and check that the assembler has a Litya-stichera slot |
| 7 | GV | Aposticha | Tone 1, the General Menaion monastic set (rows 900–902, (name)=John), verses "Precious in the sight…" / "Blessed is the man…"; wording "Thy **festival**" | Octoechos + Barbara + John hymn, labelled Hotovitzky | parish-practice | Use the GM set with her wording (`choir-correction`) |
| 8 | GV | Aposticha Glory+Now | Tone 6 "O ven'rable father, report of thy corrections hath gone forth…", no theotokion | John (t8) at Glory, then stavrotheotokion | parish-practice | Same hymn as Jan-11 / Sep-28 in a different translation. Use hers |
| 9 | GV | Troparion | St John, Tone 3, "Thou wast a holy instrument" (Menologion 2.0), 3× | Hotovitzky ×3 | our-defect | Text already held (troparia 2471 `menologion-2.0` tt). Falls out of #1 |
| 10 | GV | Service type | Great Vespers **with Litya** | `allNightVigil` (Vespers + Matins) | parish-practice | Rubric flag for Tyler 12-03 (`choir-correction`) |
| 11 | Lit | Troparia/Kontakia | St John t3 troparion → Glory/Now → St John t4 kontakion "Let us praise the illustrious hymnographer" | Troparia: Hotovitzky + John. Kontakion: **Hotovitzky only** | our-defect | Both texts held (2471, menologion-2.0). Falls out of #1 |
| 12 | Lit | Prokeimenon | Tone 4 "God is wondrous in His saints" / v. "In the churches bless ye God" (Royster) | Friday, Tone 7 "Exalt ye the Lord" | parish-practice | OCA appoints this for **Barbara**. The parish keeps it. `liturgy-propers-wire` |
| 13 | Lit | Alleluia | Tone 1, **verses not printed** | Friday, Tone 1 "Remember Thy congregation" | open | OCA's Tone 1 Alleluia that day is Hotovitzky's ("I waited patiently"). Ask Connie which verses |
| 14 | Lit | Epistle/Gospel | not in packet | 2 Tim + Heb 13:7-16 (Hotovitzky) / Luke (Friday daily) | open | OCA has no readings for St John (Barbara: Gal 3:23-29, Mk 5:24-34). Ask Fr. Joshua |
| 15 | Lit | Koinonikon | "Rejoice in the Lord, O you righteous" (Frøyshov) | Friday "Salvation is created" | our-defect | OCA's second koinonikon that day. Wire it |
| 16 | Lit | At Communion | St John's Praises stichera, Tone 6: "O most blessed God-bearer John" ×2, "Today shines forth", "O most blessed God-bearer, Father John!"; Glory Tone 2 "O holy Father!"; **Now struck** | Nativity-Fast seasonal communion hymns | parish-practice | Not in our corpus. Author from the packet. Ask whether the seasonal hymns are also sung |
| 17 | DV | LIC Glory | Glory/Now together → Dogmaticon Tone 1 | an extra "Glory" sticheron, "In that I have fallen into the abyss…" (row 9495, Zephaniah order 0) | **our-defect (known class)** | "Glory slot held a Theotokion" (N17). `audit-driven-fix` |
| 18 | DV | Zephaniah LIC + troparion | OCA **yy** text ("you", "beseech You") | stSergius **tt** text ("thee", "entreat") | translation choice | Parish decision. Tyler's register is tt, so leave it unless Connie wants hers |
| 19 | all | Footers | "December 4 · Vigil / Liturgy", page numbers 1, 2, 6, 7, 8, 23, 24 | n/a | packet-issue (benign) | Pages were pulled from a vigil booklet. No action |

## Matched (no-op)

DV: 3 Octoechos LIC (orders 6, 5, 4, Tone 1) are verbatim. 3 Zephaniah stichera in Tone 4 (position and tone match). Dogmaticon Tone 1 "The stormy sea…" is verbatim. 3 Octoechos Aposticha + theotokion "Rejoice, O Virgin" are verbatim. The troparion is Tone 2. The Wednesday dismissal theotokion "Through thee, O ever-Virgin" is verbatim. All tones are right. The DV mapping is correct (civil evening Wed → content 12-03).

GV: the evening prokeimenon (Thursday, Tone 6) is correct and not on the sheet. St John's LIC texts 1–2 and the troparion text are already held verbatim.

## Sources used

`variable-sources/menaion/december-04.json` (Lambertsen), DB `stichera`/`troparia`/`general_menaion`, `reference/scrape/2024-12-04.docx` (OCA). Nothing was authored from memory.
