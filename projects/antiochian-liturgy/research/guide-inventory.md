# Antiochian Online Liturgical Guide (OLG): file inventory, year coverage, converter spec

Research date: 2026-12-18. Read-only. I recorded structure only: no hymn or prayer text is reproduced here. Placeholders look like `[troparion text]`.

## Sources and method

| Source | What I took from it |
|---|---|
| Guide UI `https://www.antiochian.org/liturgicday` and `https://www.antiochian.org/liturgicday/<N>` (public day pages) | Per-day link labels and file names. I loaded day IDs 3933–4800 (2024-09-01 → 2027-01-16) in the browser. N is a sequential day number: 4771 = 2026-12-18, 4400 = 2025-12-12, 4000 = 2024-11-07. |
| Public Azure container listing `https://antiochianprodsa.blob.core.windows.net/servicetexts?restype=container&comp=list` (and `/liturgicalinstructions?...`) | The full blob inventory: 8,570 names in `servicetexts`, 101 in `liturgicalinstructions`, with Last-Modified and size. **Caller decision needed:** this is Microsoft's documented "List Blobs" REST call. The container allows anonymous listing and no credentials were used. It is not the site's private API, but the Archdiocese does not advertise it either. |
| `https://www.antiochian.org/dashboard?name=Liturgics` | The department's description of scope, and the contact for the Guide. |
| `https://www.antiochian.org/FAQ-website-policies` (resolves to `/regulararticle/378`) | The site's only policy/FAQ page. |
| GitHub `danielgarthur/antiochian-digital-chant-stand` (README and `pipeline/build_library.py`, read only) | Naming and label conventions. I did NOT call its API. |
| 22 sample files downloaded to a temporary folder, parsed for structure, then deleted | RTF/PDF markup spec (section c). |

---

## (a) File types and naming

### A.1 URL forms
- Blob: `https://antiochianprodsa.blob.core.windows.net/servicetexts/<name>.<ext>` (spaces encoded as `%20`).
- The UI links to an equivalent same-site proxy path, `https://www.antiochian.org/servicetexts/<name>.<ext>`, for example `/servicetexts/Dec%2018%202026%20LITART.pdf` (seen in the UI DOM on 2026-12-18).
- Instructions and permanent resources: `.../liturgicalinstructions/<name>`, also proxied as `https://www.antiochian.org/liturgicalinstructions/<name>`.
- Music: `https://antiochianprodsa.blob.core.windows.net/musiclibrary/...`. These links are embedded as hyperlinks inside PDFs (and some RTFs).

### A.2 Four naming families (all from the container listing)

| Family | Pattern | Example | Count | Notes |
|---|---|---|---|---|
| DATED (main) | `<Mon> <DD> <YYYY> [Bilingual ]<TYPE>[ Tr\| (1)].<ext>` | `Dec 13 2026 READ.rtf` | 7,059 | Used for Sundays, Saturday-evening Vespers, Wednesday Vespers, Lenten Presanctified, and some feasts. |
| MMDD (undated, fixed feasts) | `<Mon> <DD> [Bilingual ]<TYPE>.<ext>` | `Nov 21 READ.rtf`, `Dec 24 Bilingual VIGIL.rtf` | 112 month-days | **Re-uploaded and re-edited every year under the same name**, so only the current year's version survives. Example: `Mar 25 READ` for 2026 carries an Akathist-Saturday kontakion because 2026-03-25 fell in Lent. |
| NAMED (movable / special) | `[NN[-A]][- ]<Feast words>[ Bilingual] <TYPE>` | `9-Paschal-READ.rtf`, `4-Palm-Sunday-VESP.rtf`, `Bright Wednesday George ORTHROS.rtf`, `01 Holy Monday Bridegroom Bilingual.pdf` | about 286 base names | Numbered sets: Nativity 1–5, Theophany 1–7, Palm Sunday 4–7, Pascha 8–9A, Lazarus Saturday 1–3, Great Canon 1–4, Holy Week bilingual 01–18. These are also reused year to year. |
| LEGACY 2018–19 | `MM-DD-YYYY <desc> FINAL.<ext>` | `02-25-2018 Tone 5 Eothinon 5 Variables FINAL` | 232 | "Variables" was the old name for READ. Spring 2019 used `MM-DD-YYYY Bilingual READ`. |

Month token in DATED/MMDD names (confirmed across all 7,059 DATED names):
- The three-letter English abbreviation (`Jan Feb Mar Apr May Aug Sep Oct Nov Dec`), **except** `June` and `July`, which are always written in full.
- `April` appears in 18 files from 2021.
- MMDD names also use `Sept` as well as `Sep` (for example `Sept 14 READ`, `Sep 25 VESP`).
- Days are always two digits. A single space separates the parts. There is no comma.

### A.3 TYPE suffixes and the UI label for each

UI labels come from the day-page link text, with " (PDF)" or " (RTF)" removed. "B" = also published as `Bilingual <TYPE>`, shown in the UI as `Bilingual - <label>`.

| TYPE token | UI label(s) | Service | Formats | B? |
|---|---|---|---|---|
| `READ` (old: `Read`, `Variables`) | Divine Liturgy Variables | Liturgy propers only (antiphon refrains, apolytikia, kontakion, epistle, gospel, megalynarion, koinonikon, dismissal) | pdf+rtf | yes |
| `READ BASIL` / `Read JOHN` | Divine Liturgy Variables | Nativity / Theophany eve Liturgy variants | pdf+rtf | yes |
| `ORTHROS` | Sunday Orthros / Festal Orthros / Saturday Orthros / Daily Orthros | Full Orthros text with the variables inserted. The canon itself is omitted: only katavasiae and magnificat are given. | pdf+rtf | yes |
| `VESP` | Great Vespers / Daily Vespers / Lenten Sunday Vespers / Great Vespers - Sunday Evening | Full Vespers text, **filed under the civil-evening date** | pdf+rtf | yes |
| `LITART` (`LitArt`) | Litia/Artoklasia | The Litia and Artoklasia insert for Vespers | pdf+rtf | yes |
| `LITIA` | Litia/Artoklasia | Rare (`Oct 12 Bilingual LITIA`, `Raphael Bilingual LITIA`) | pdf+rtf | B only |
| `Abbr` | Abbreviated Rubrics | Numbered step rubrics for Vespers and Orthros, with HTM page citations and music-setting hyperlinks | **PDF only** (4 docx) | no |
| `PRESAN` | Presanctified Divine Liturgy | Presanctified **variables** (Lord I Have Cried, OT readings). The full text lives in `liturgicalinstructions/Presanctified Liturgy.(pdf\|rtf)`. | pdf+rtf | yes |
| `PROCESS` | Procession of the Cross | Cross procession (Sept 14, 3rd Sunday of Lent, Aug 1) | pdf+rtf | yes |
| `TYPIKA` | Typika Service | Reader's Typika | pdf+rtf | no |
| `Readers VESP` / `Readers ORTHROS` | (2020 COVID era, 12 dates) | Reader's services | pdf+rtf | no |
| `VIGIL` | Vigil Service | Nativity, St Raphael, St Sabbas vigils | pdf+rtf | yes |
| `Vesp LIT` / `Vesperal LIT` / `Vesperal-LIT` | Vesperal Divine Liturgy | Nativity / Theophany eve, Annunciation, Holy Thursday, Holy Saturday | pdf+rtf | yes |
| `Royal Hours` / `Royal HOURS` / `Royal-Hours-BOTH` | Great (Royal) Hours | Nativity, Theophany, Holy Friday | pdf+rtf (Holy Friday: PDF only) | yes |
| `WATERS` | Water Blessing | Theophany | pdf+rtf | yes |
| `COMPLINE` / `Little Compline ...` / `Great Compline` | Little Compline | Lent week 5, Lazarus Saturday, Akathist | pdf+rtf | yes |
| `Repentance-Canon-<DAY>` / `Bilingual_Canon_Part_N_<Day>` | Great Canon of Repentance: First…Fourth Quarter | Clean Week | pdf+rtf | yes |
| Holy Week `NN <Day> <Service> Bilingual` | Bridegroom Orthros / Presanctified / Holy Unction / Holy Thursday Orthros / Holy Friday Orthros / Royal Hours / Great Vespers / Festal Orthros / Vesperal Divine Liturgy / Paschal Vigil Outline | Holy Week, **bilingual only and PDF only** (except Holy Thursday Orthros, which is also English and RTF) | PDF | B only |
| `VIGIL` (Paschal) `8-Paschal VIGIL` | Paschal Vigil Outline | Pascha night | pdf+rtf+docx | yes |
| `Agape-VESP` (11A/11B/11C, 18a/18b) | Great Vespers - Sunday Evening | Agape Vespers | pdf+rtf | yes |
| Modifier ` Tr` / ` TR` | `<label> - Transfer` | A transferred feast on the same date, alongside the normal set (e.g. 2026-06-28) | pdf+rtf | yes |
| Modifier ` (1)`, `1` suffix, `a`, `TEST`, `-Test`, `_CK`, `TGIVE` | (various) | Duplicates, drafts, alternates (`Read TGIVE` = Thanksgiving) | mixed | — |

Formats in `servicetexts` (grouped by base name):
- 3,980 have pdf+rtf.
- **534 are PDF-only**: 438 `Abbr`, the 64 bilingual Holy Week files plus some 2019–2020 `Bilingual ORTHROS`, and a few others.
- 46 are RTF-only.
- 17 docx/doc.

The container also holds stray non-liturgical PDFs (a 2018 bulletin, a 2021 joint statement, a 2021 curfew order, a fasting calendar), so a converter must filter by pattern.

The `liturgicalinstructions` container (101 blobs) holds:
- Yearly `Liturgical Instructions Spring YYYY.pdf` (2018–2026).
- `0-Nativity Instructions for YYYY` (2018–2026) and `0-Theophany Instructions for YYYY` (2019–2027).
- `Liturgical Chart for YYYY English` and `YYYY Fasting Calendar`.
- Permanent full texts, PDF and RTF: Presanctified Liturgy (and its Bilingual version), Great Compline, Lenten Ninth Hour, Paraklesis (Little and Great), Full Great Intercession, Paschal Office, Pascha Hours Bilingual, and Akathist of Thanksgiving.
- Reader-service instructions, PDF only: `Readers Orthros`, `Readers Vespers`, `Readers Compline`, `Typika Service Full`.

### A.4 Date semantics
- `VESP` and `LITART` are filed under the **civil evening date** (Saturday). The file header names the next day, adding "(served on the evening prior)". `Dec 12 2026 VESP.rtf` is headed "Great Vespers of Sunday, December 13, 2026". This matches Gladsome Light's Vespers date-shift.
- The UI does the same: it shows Saturday 2026-12-19 with Great Vespers and Litia, and Sunday 2026-12-20 with Orthros, Liturgy and Abbr.
- Header dates can be wrong. `Dec 12 2026 LITART.rtf` is headed "...of Sunday, December 12, 2026", which mixes Saturday's date with Sunday's name. **Key on the file name or UI date, not the header.**
- Wednesday evening "Daily Vespers" files are headed with Thursday's date ("Daily Vespers of Thursday, December 17, 2026" in `Dec 16 2026 VESP`).
- "Great Vespers - Sunday Evening" is a VESP filed under a Sunday for a Monday feast (e.g. 2026-10-25 for St Demetrios).

---

## (b) Year coverage

### B.1 What the UI links per day (the authoritative "what's offered")

I counted days on which the UI shows each label. English only; bilingual counts follow in brackets.

| Service (UI label) | CY 2025-26 (Sep 1 – Aug 31) | CY 2024-25 (as the UI shows it today) |
|---|---|---|
| Days with any file | **221 / 365** | 161 / 365 |
| Divine Liturgy Variables | 102 (Sun 50, Sat 23, Mon–Fri 29) [B 82] | 66 (Sun 50, Sat 8, weekdays 8) [B 57] |
| Great Vespers (incl. Sat eve) | 89 (Sat 50, weekdays 39) [B 70] | 61 (Sat 48, weekdays 13) [B 51] |
| Sunday Orthros | 49 [B 49] | 50 [B 50] |
| Abbreviated Rubrics (Sundays) | 50 | 50 |
| Litia/Artoklasia | 41 [B 33] | 19 [B 15] |
| Daily Vespers (mostly Wednesday) | 37 (Wed 32) [B 2] | 28 (Wed 27) [B 1] |
| Festal Orthros (weekday/Sat feasts) | 32 [B 23] | 10 [B 3] |
| Daily Orthros | 15 [B 5] | 0 |
| Presanctified Divine Liturgy (variables) | 14 (Wed/Fri of Lent and a few others) [B 15] | 13 [B 13] |
| Great Vespers - Sunday Evening | 9 [B 6] | 2 [B 1] |
| Saturday Orthros (Soul / Lenten Saturdays) | 5 [B 2] | 4 [B 1] |
| Lenten Sunday Vespers (Sunday-evening Vesperal) | 5 [B 2] | 6 [B 1] |
| Vesperal Divine Liturgy | 2 [B 3] | 1 [B 1] |
| Little Compline | 3 [B 3] | 2 |
| Great Canon of Repentance (4 parts) | 4 days [B 4] | 0 (reassigned to 2026) |
| Great (Royal) Hours | 1 [B 2] | 0 (reassigned) |
| Water Blessing | 1 [B 1] | 0 (reassigned) |
| Procession of the Cross | 2 [B 1] | 1 |
| Holy Week (Bridegroom ×3, Unction, Holy Thu Orthros, Holy Fri Orthros, Royal Hours, Vesperal Lit, Paschal Vigil Outline) | Holy Thursday Orthros in English (2 days). Everything else **bilingual only** (≈8 days). | 0 (reassigned) |
| Typika | 0 | 1 (Pascha 2025) |
| Transfer sets (`Tr`) | 2 weekends | 0 |

Gaps, as the UI shows them today:
- **Ordinary weekdays outside Lent have nothing.** CY25-26 had 144 empty days; Monday/Tuesday/Thursday/Friday get files only for feasts or patronal saints.
- **Holy Week has no English** apart from Holy Thursday Orthros. The bilingual files are PDF only.
- **Bright Week is partial:** it consists of saint-specific sets (St George, St Mark, Life-Giving Spring).
- **Past-year gaps** appear where the undated or named file was reassigned to the following year. In CY25-26: Sun 2025-09-14 (Elevation) and Sun 2025-11-30 (St Andrew) are empty. In CY24-25: Palm Sunday, Pentecost, Holy Week, Dec 24–25 2024, Nov 21 2024 and Aug 15 2025 are empty, and Pascha 2025 shows only Typika. Dec 24–25 2025 are also empty now.

Sunday coverage is otherwise complete: 50 of 52 Sundays carry Orthros, Liturgy, Abbr and the bilingual set in both years. Saturday Great Vespers covers 48–50 of 52 Saturdays.

### B.2 DATED blobs by calendar year (container listing)

| Year | Sundays w/ READ | Sat VESP | Wed VESP | LITART | PRESAN | Abbr | Bilingual READ | Bilingual VESP |
|---|---|---|---|---|---|---|---|---|
| 2018 | 43/52 | 43 | 2 | 12 | 13 | 43 | 0 | 2 |
| 2019 | 48/52 | 48 | 2 | 10 | 13 | 48 | 43 | 9 |
| 2020 | 49/52 | 49 | 3 | 14 | 13 | 49 | 50 | 10 |
| 2021 | 49/52 | 49 | 2 | 18 | 12 | 49 | 50 | 44 |
| 2022 | 48/52 | 49 | 28 | 14 | 12 | 48 | 50 | 52 |
| 2023 | 49/53 | 48 | 33 | 7 | 14 | 49 | 51 | 51 |
| 2024 | 49/52 | 49 | 32 | 9 | 14 | 49 | 51 | 52 |
| 2025 | 48/52 | 48 | 34 | 15 | 13 | 48 | 51 | 50 |
| 2026 (to Dec 27) | 49/52 | 49 | 39 | 15 | 14 | 49 | 54 | 54 |

The Sundays missing from the DATED family each year are Palm Sunday, Pascha and Pentecost (NAMED files), plus any Sunday that coincides with a fixed feast (MMDD files).

### B.3 Archive depth and lead time
- **Earliest:** the earliest blob is one orphan, `July 16 2016 LITART`. The continuous series starts on **2018-02-17** (VESP) and 2018-02-18 (READ, ORTHROS, Abbr). Bilingual starts in late 2018 and early 2019.
- **The UI keeps history**, but:
  - MMDD and NAMED files are overwritten each year, so past feast days either point to the new year's text or show nothing.
  - DATED weekend files are true historical copies.
  - For past MMDD days the UI links the current file. The 2025-12-12 page links `Dec 12 LITART`, last modified 2026-12-08.
  - Nearly all pre-May-2026 blobs show Last-Modified **2026-05-10**, which looks like a bulk migration. Older upload dates are lost.
- **Lead time:**
  - On 2026-12-18 the last date with files is **2026-12-27** (Sunday, 9 days ahead). The UI shows nothing from 2026-12-28 to 2027-01-16, including Jan 1 and the Theophany eve.
  - For 122 DATED READ/VESP/ORTHROS PDFs uploaded after May 2026, upload-to-service lead time was median **9 days**, 10th percentile 2, 90th percentile 24, maximum 32.
  - Bilingual files often arrive 1–3 days after the English ones, and files are re-uploaded with corrections (`Dec 20 2026 Abbr` and `ORTHROS.pdf` were re-uploaded on Dec 17).
  - The Guide says it needs two weeks' notice for text requests (contact OLG@antiochian.org, per the UI footer).

---

## (c) Structure spec: heading to JSON key

### C.1 Container format (RTF)
- **Microsoft Word RTF** (`\rtf1\ansi\ansicpg1252`, `\fcharset178` Arabic fonts, `\rtlch` / `\ltrch` run pairs, `\hich\af..\dbch\af..\loch\f..` font triplets, `\insrsid` / `\charrsid` revision IDs). Files run 110–400 KB.
- A converter needs a real RTF tokenizer that handles:
  - groups;
  - `\'hh` decoded **per font charset** (cp1252 for Latin, **cp1256 for `\fcharset178` Arabic**);
  - `\uN` with `\ucN` skip;
  - `\*` destinations to skip: `\stylesheet`, `\fonttbl`, `\colortbl`, `\info`, `\pict`, `\themedata`, `\datastore`, `\latentstyles`, `\listtable`, `\rsidtbl`, `\header*`, `\footer*`, `\fldinst` (keep the HYPERLINK target), `\bkmkstart`.
- **Styles are not semantic.** Body paragraphs are mostly `\s0` "Normal", with some "No Spacing" and "Body Text Indent". All semantics are in **direct formatting**:
  - `\qc` centered;
  - `\ul` underline;
  - `\b` bold;
  - `\i` italic;
  - `\caps`;
  - `\fs28` (14 pt) for title lines, `\fs24` (12 pt) for body, `\fs18`–`\fs20` (9–10 pt) for commemorations, rubric notes and the copyright line.
- **Colour is not semantic.** The colour table index `cf1` is black. `cf2`, `cf19` and `cf21` are used only for hyperlinks and their labels.
- **Footer:** `\footerr` holds "<date> Liturgy Variables · PAGE · <short title>". Ignore it.
- **Bilingual** files use two-column tables (`\trowd ... \cell ... \row`), English left and Arabic right. Readings are given as a centered English block followed by a centered Arabic block. Arabic speaker labels are bold, matching the English ones.
- **PDF vs RTF:** the PDFs carry music-library hyperlinks that the RTFs mostly lack.
  - `Dec 13 2026 READ`: 7 `/URI` links in the PDF, 0 in the RTF.
  - The Pascha and Pentecostarion READ RTFs have 5 to 6 links.
  - So **parse RTF for text and structure, and the PDF only for links.**
  - `Abbr` is PDF only (Word-generated, tagged, about 16 pages, 70 music links).

### C.2 Inline markup conventions (all files)

| Feature | How it is marked | Suggested JSON |
|---|---|---|
| Section heading | Centered (`\qc`), **underlined** (`\ul`), ALL CAPS, 12 pt, e.g. `RESURRECTIONAL APOLYTIKION IN TONE THREE`. Sometimes `\caps` with mixed-case source text. | `{type:"heading", text}` → map with the tables below |
| Sub-heading / source line | Centered, not underlined, e.g. `For the Resurrection from the Octoechos in Tone Three`, `For St. [saint] in Tone Eight`, `First Kathisma`, `The First Reading` | `group.label`, `group.source`, `group.tone` |
| Tone | Text inside the heading: `IN TONE <WORD>` (ONE…EIGHT). The header line `Tone N / Eothinon M` uses digits. | `tone: int` (parse words and digits) |
| Model melody (prosomion) | `(** [model melody] **)`: plain parentheses and asterisks around an *italic* incipit, after a heading or source line | `melody: string` |
| Phrase divisions | ` * ` asterisks inside hymn text mark musical phrase breaks (in prosomia) | keep as is or split into `lines[]` |
| "Glory…" | Its own *italic* paragraph, left-aligned, the full doxology formula. Combined form: one italic paragraph containing both formulas. Abbreviated form in Liturgy antiphons: `Glory… Both now…`. | `{type:"doxology", which:"glory"\|"now"\|"glory+now"}`, attached to the following hymn |
| "Both now…" | Same as "Glory…" | as above |
| Doxasticon / Theotokion | A heading (`DOXASTICON FOR …`, `THEOTOKION FROM THE OCTOECHOS …`) **before** the Glory / Both-now line | `hymn.role = "doxastikon"\|"theotokion"` |
| Psalm verse (Lord I have cried, Aposticha, Praises) | Bold-italic `Verse N.` + italic verse text, left. **Lord I have cried counts down** (10 → 1). Aposticha and Praises count up. | `{type:"verse", n, text}` followed by `{type:"hymn"}` |
| Prokeimenon (Vespers / Orthros) | Bold heading `SATURDAY PROKEIMENON IN TONE SIX`, or a prokeimenon line ending `(twice)` in italics, then bold-italic `Verse 1.` / `Stichos:` lines ending `(Refrain)` | `{type:"prokeimenon", refrain, verses[]}` |
| Prokeimenon (Liturgy READ) | **No label.** Two centered *italic* lines directly after `THE EPISTLE` (and its `(For …)` line), before the bold "The reading from…" line | infer: italic centered lines between the epistle heading and the reading intro become `prokeimenon.refrain` and `.verse` |
| Reading | Centered **bold** `The reading from the … (ref)` (sometimes split over two lines), then body paragraph(s) | `{type:"reading", book, ref, intro, text}` |
| Reading attribution | Centered plain `(For the Archangels)`, `(For the Seventh Sunday of Luke)` | `reading.for` |
| Speaker | Inline prefix `Priest:`, `Deacon:`, `Choir:`, `People:`, `Reader:`, `Clergy:` at the start of a paragraph (plain, not bold, in English-only files; bold in bilingual files) | `speaker` (lower-cased) and the remaining text |
| Response repetition | `(thrice)`, `(twice)`, `(forty times)`, `(Refrain)`, `(Repeat after each verse.)` in *italic* | `repeat: 3`, `refrain: true` |
| Rubric | Whole left-aligned *italic* paragraph, sometimes 10 pt (Presanctified) | `{type:"rubric"}` |
| Plain-reading flag | Bold `(Plain Reading)` inside a heading | `read: true` |
| Ode | Bold `Ode N (1).` prefix inside the katavasiae paragraphs | `{type:"ode", n}` |
| Synaxarion verses | Centered bold-italic `Verses` sub-label, then centered lines | `{type:"synaxarion"}` |
| Refrain in antiphons | Bold-italic `Refrain`, then `:` and the refrain. The underlined part of the second-antiphon refrain marks the variable phrase. | `antiphon.refrain`, `refrain.variable` |
| Copyright / acknowledgement | Last paragraph(s), 10 pt (see section d) | drop; record `copyright: "HTM"` |
| Pronunciation guide | Optional final block (`Pronunciation Guide` underlined, centered 14 pt lines) | `pronunciation[]` (optional) |

### C.3 Header block (first 2–5 centered bold 14 pt lines)

| File kind | Line pattern | JSON |
|---|---|---|
| DATED READ | `Divine Liturgy Variables on\|for <Weekday>, <Month> <D>, <YYYY>`, then `Tone N / Eothinon M` (sometimes `; <Forefeast…>` on the same line), then `<Sunday or feast name>`, then commemorations (sometimes 9–10 pt), with an optional `**Divine Liturgy of St. Basil the Great**` | `date`, `tone`, `eothinon`, `title`, `commemorations[]`, `liturgy:"basil"\|"chrysostom"` |
| DATED ORTHROS | One line: `Orthros on <Weekday>, <Month> <D>, <YYYY>; Tone N / Eothinon M`, then the title and commemoration lines | same |
| DATED VESP | `Great Vespers of <next-day weekday, date>` or `Daily Vespers of …`, then the title lines, then `(served on the evening prior)` | `servedEvening: true` |
| LITART | `The Litia and Artoklasia of …` (date unreliable), then `(served on the evening prior)` | |
| PRESAN | `Presanctified Divine Liturgy Variables on <Month> <D>, <YYYY>`, then `Tone N; <Nth Wednesday in Great Lent>`, then commemorations (9 pt) | |
| MMDD (fixed feast) | `Divine Liturgy Variables on September 14`: **no weekday, year, tone or eothinon**, then the feast name | the date comes from the UI / file name; the year is implied |
| NAMED (Pascha etc.) | `Divine Liturgy Variables for` / `Sunday of Great and All-Holy Pascha`: no date | |
| Royal Hours, Holy Week | A title only (`Great (Royal) Hours of the Nativity …`) | |
| Abbr (PDF) | `Abbreviated Rubrics for <date>`, the title, then sub-blocks `Great Vespers on Saturday, <date>; Tone N` and `Orthros on Sunday, <date>` | |

### C.4 Section headings → suggested keys, by file kind
Headings are shown in the files' own words, with variable parts in `<>`. "opt" means sometimes absent.

**READ (Divine Liturgy Variables)**

| Heading text | Key | Notes |
|---|---|---|
| `VARIOUS ARRANGEMENTS OF "CHRIST IS RISEN"` | `liturgy.paschalOpening` | Paschal season only; music links |
| `THE FIRST ANTIPHON` / `SECOND` / `THIRD` | `liturgy.antiphons[1..3]` | **Opt.** Feasts and the Paschal season give the verses. Ordinary Sundays omit the antiphons and start with a rubric about the little entrance. |
| `THE EISODIKON (ENTRANCE HYMN) OF <feast>` | `liturgy.eisodikon` | opt |
| `RESURRECTIONAL APOLYTIKION IN TONE <n>` | `liturgy.troparia[]{role:"resurrection"}` | Sundays |
| `APOLYTIKION OF <saint/feast> IN TONE <n>` | `liturgy.troparia[]{role:"feast"\|"saint", for}` | 0–3 of these |
| rubric "Now sing the apolytikion of the patron saint…" | `liturgy.troparia[]{role:"patron", placeholder:true}` | Absent on great feasts, which instead have a "Do NOT sing…" rubric |
| `KONTAKION OF <x> IN TONE <n>` (can be 2, e.g. Annunciation + Akathist) | `liturgy.kontakia[]` | |
| `THE ANTI-TRISAGION HYMN` | `liturgy.trisagionSubstitute` | opt (Cross, Pascha, baptismal feasts) |
| `THE EPISTLE` + `(For …)` + [2 italic prokeimenon lines] + bold intro + body | `liturgy.prokeimenon`, `liturgy.epistle{for, ref, text}` | Seven samples each had **exactly one** epistle and one gospel, and the `(For …)` attribution can differ between them. A two-epistle file was not observed: UNCONFIRMED. |
| (Alleluia) | — | **Not present** in the samples. The Alleluia verses are not given. UNCONFIRMED whether ever included. |
| `THE GOSPEL` + `(For …)` + bold intro + body | `liturgy.gospel{for, ref, text}` | |
| `MEGALYNARION …` / `ST. BASIL LITURGY MEGALYNARION` | `liturgy.megalynarion` | opt (feasts, Basil) |
| `KOINONIKON (COMMUNION HYMN) …` | `liturgy.koinonikon` | opt; then a "Post-Communion Hymn" rubric |
| `Procession of the Holy Cross` (bold 14 pt) | `liturgy.procession` | rubric pointer to `PROCESS` |
| `THE DISMISSAL` | `liturgy.dismissal` | speaker lines with an italic `patron saint of the church` slot |
| `NOTES`, `Pronunciation Guide` | `notes` | opt |

**ORTHROS (Sunday or Festal)**

The full service text runs from the opening blessing to the dismissal. Variable blocks, in order:

| Heading | Key |
|---|---|
| (opening; untitled) `PSALM 19/20`, Trisagion, `LITANY`, Six Psalms `PSALM 3/37/62/87/102/142`, `THE GREAT LITANY` | `orthros.fixed.*` |
| `"GOD IS THE LORD" IN TONE <n>` (Lent: `"ALLELUIA" IN TONE <n>`) | `orthros.godIsTheLord{tone, verses[]}` |
| `RESURRECTIONAL APOLYTIKION`, `APOLYTIKION OF …`, interleaved Glory / Both-now | `orthros.troparia[]` |
| `THE LITTLE LITANY` (repeats) | `orthros.fixed.littleLitany` |
| `RESURRECTIONAL KATHISMATA HYMNS IN TONE <n>`, with sub-labels `First/Second/Third Kathisma`, `Theotokion…` | `orthros.sessional[]` |
| `EVLOGETARIA (BENEDICTIONS) IN TONE FIVE` | `orthros.evlogetaria` (Sunday) |
| `<n> TONE RESURRECTIONAL HYPAKOE (Plain Reading)` | `orthros.hypakoe` |
| `ANABATHMOI FROM THE OCTOECHOS IN TONE <n>` + `First/Second/Third Antiphon` | `orthros.anavathmoi` |
| `RESURRECTIONAL PROKEIMENON IN TONE <n>` (+`Stichos:`) | `orthros.prokeimenon` |
| `"LET EVERY BREATH"` | `orthros.letEveryBreath` |
| `THE <ORDINAL> EOTHINON GOSPEL` / `THE ORTHROS GOSPEL` | `orthros.gospel{eothinon}` |
| `PSALM 50`, `TROPARIA AFTER PSALM 50 IN TONE <n>` | `orthros.afterPs50` |
| `THE INTERCESSION` | `orthros.fixed.intercession` |
| `<n> TONE RESURRECTIONAL KONTAKION AND OIKOS (Plain Reading)`, `KONTAKION AND OIKOS FOR <x>` | `orthros.kontakia[]` |
| `THE SYNAXARION (Plain Reading)` + `Verses` | `orthros.synaxarion` |
| `KATAVASIAE OF <canon> IN TONE <n>` (Ode lines) | `orthros.katavasiae[]` — **the full canon is NOT included** in Sunday files. Holy Week files do include it (`THE CANON OF … IN TONE <n>`, `ODE ONE…NINE`, `MESODION KATHISMATA`). |
| `MAGNIFICATIONS IN TONE <n>` | `orthros.magnificat` (opt; omitted on feasts with festal ninth ode) |
| `THE <ORDINAL> EOTHINON EXAPOSTEILARION…`, `THE EXAPOSTEILARION (& THEOTOKION) FOR <x>` | `orthros.exaposteilaria[]` |
| `AINOI (PRAISES) IN TONE <n>` + source sub-labels + `Verse 1..8` | `orthros.praises` |
| `Doxasticon FOR <x> in Tone <n>`, `THEOTOKION IN TONE <n>` | `orthros.praises.glory/now` |
| `THE GREAT DOXOLOGY IN TONE <n>` / `THE LITTLE Doxology` | `orthros.doxology` |
| `TROPARION IN TONE <n>` (after the Doxology) | `orthros.dismissalTroparion` |
| `THE LITANY OF SUPPLICATION`, `THE PEACE`, `THE APOSTICHA…` (weekday or Holy Week) | `orthros.aposticha` (weekday form) |
| `THE DISMISSAL` | `orthros.dismissal` |

**VESP (Great or Daily Vespers)**

| Heading | Key |
|---|---|
| `THE PSALM OF INTRODUCTION—PSALM 103` | `vespers.fixed.psalm103` |
| `THE GREAT LITANY` | `vespers.fixed.greatLitany` |
| (kathisma) | — not printed |
| `"LORD, I HAVE CRIED" IN TONE <n>` → psalm body → source sub-labels `For the Resurrection from the Octoechos in Tone <n>`, `For <saint> in Tone <n> (** <melody> **)` → `Verse 10…1` + hymn | `vespers.lordICall{tone, groups[{source, tone, melody, items[{verse, text}]}]}` |
| `DOXASTICON FOR <x> IN TONE <n>` / `DOXASTICA FROM THE MENAION IN TONE <n>` + Glory line | `vespers.lordICall.glory` |
| `THEOTOKION FROM THE OCTOECHOS IN TONE <n>` (Saturday dogmatikon) + Both-now line | `vespers.lordICall.now` |
| entrance rubric, `GLADSOME LIGHT` / `O GLADSOME LIGHT` | `vespers.fixed.phosHilaron` |
| `<WEEKDAY> PROKEIMENON IN TONE <n>` + `Verse` lines | `vespers.prokeimenon` |
| `THE OLD TESTAMENT READINGS` + `The First/Second/Third Reading` + `Reader: The reading from … (ref)` | `vespers.paremias[]` (opt; feasts) |
| `THE LITANY OF FERVENT SUPPLICATION`, `THE EVENING PRAYER`, `THE LITANY OF SUPPLICATION`, `THE PEACE` | `vespers.fixed.*`. Order differs: in Daily Vespers the fervent litany comes after the troparia. |
| rubric "If your parish will offer the Litia…" | `vespers.litiaPointer` (→ LITART file) |
| `APOSTICHA FOR <x> IN TONE <n>` + `Verse 1..3` | `vespers.aposticha` |
| `DOXASTICON OF/FOR <x> …` (+Glory, +Both now) | `vespers.aposticha.glory/now` |
| `THE HYMN OF ST. SIMEON THE GOD-RECEIVER`, `THE TRISAGION PRAYERS` | `vespers.fixed.*` |
| `RESURRECTIONAL APOLYTIKION …`, `APOLYTIKION OF …`, `THEOTOKION FROM THE HOROLOGION …` | `vespers.troparia[]` |
| `THE DISMISSAL` | `vespers.dismissal` |

**LITART:**

| Heading | Key |
|---|---|
| `DOXASTICON & THEOTOKION AT THE LITIA PROCESSION IN TONE <n>` | `litia.stichera` (only the Glory and Now are printed; a rubric points to the Menaion for the rest) |
| `The Litia` (bold 14 pt) with Deacon petitions, `(forty times)`, `THE PEACE`, `THE INTERCESSION` | `litia.prayers` |
| `The Artoklasia`, `THEOTOKION IN TONE FIVE`, `TROPARION IN TONE SEVEN` | `artoklasia` |
| `THE GREAT DISMISSAL` | `litia.dismissal` |

**PRESAN (variables):**

| Heading | Key |
|---|---|
| Rubric hyperlinking to the full Presanctified text in `liturgicalinstructions` (PDF and RTF) | `presanctified.fixedRef` |
| `"O LORD I HAVE CRIED" IN TONE <n>` with Triodion and Menaion groups, `Verse 10…1` | `presanctified.lordICall` |
| `THEOTOKION FROM THE MENAION …` + combined Glory/Both-now | `presanctified.lordICall.glory+now` |
| `O GLADSOME LIGHT (Plain Reading)` | `presanctified.phosHilaron` |
| `THE OLD TESTAMENT READINGS` + `The First/Second Reading`, with 10 pt italic rubrics for "The Light of Christ" and "Let my prayer arise" | `presanctified.readings[]`, `presanctified.rubrics[]` |
| `The Dismissal` | `presanctified.dismissal` |

**Abbr (PDF):**
- Steps numbered `N.)` (29 in Dec 13 2026), split under `Great Vespers on …` and `Orthros on …`.
- Each step has a rubric sentence, optional full hymn text, source citations `(HTM Octoechos <page>)`, `(HTM December Menaion <page>)`, `(HTM Horologion Vol. <n>, <page>)`, and music-setting tags `(Kazan) (Karam) (STAM) (El Massih)` that link to `musiclibrary`.
- JSON: `abbr.steps[{n, service, rubric, hymns[], citations[], musicLinks[]}]`.
- This is the most useful file for Gladsome Light's rubric logic, because it states counts and ordering explicitly ("with ten stichera").

**Full-service files (Royal Hours, Vigil, Vesperal Liturgy, Holy Week, Compline, Canon):**
- Same markup.
- Royal Hours: a bold `THE FIRST/THIRD/SIXTH/NINTH GREAT (ROYAL) HOUR OF THE NATIVITY` divides each Hour, followed by `PSALM n`, `APOLYTIKION OF THE FOREFEAST`, `THEOTOKION FOR THE <n> HOUR`, `THE IDIOMELA OF THE <n> HOUR` + `In Tone <n>`, `THE OLD TESTAMENT PROPHECY`, `THE EPISTLE`, `THE GOSPEL`, `KONTAKION …`, then `THE TYPIKA SERVICE` (`THE BEATITUDES (Plain Reading)`, `TYPIKA STICHOI`, `THE CREED`, …).
- Holy Thursday Orthros includes the full canon (`ODE ONE`…`ODE NINE`).
- Holy Week bilingual files are PDF only, two-column, about 30 pages, with headings wrapped across lines. Parsing them needs PDF layout analysis: hardest tier.

### C.5 Edge cases a converter must handle
1. Headings wrapped across two paragraphs: `KOINONIKON … FOR THE TRANSFIGURATION` / `IN TONE EIGHT`, and `KONTAKION FOR SUNDAYS IN GREAT LENT …` / `IN TONE EIGHT`. Merge consecutive centered underlined paragraphs.
2. Misspellings and variants in headings: `ANNUNICATION`, `JUSTININAN`, `eotHINON`, `Doxasticon` vs `DOXASTICON`. Match case-insensitively and fuzzily.
3. Inconsistent quote characters (`"` vs curly quotes), `—` in `PSALM OF INTRODUCTION—PSALM 103`, and `&` vs `AND`.
4. Two speakers in one paragraph does not occur. A speaker label may be followed by one or two spaces.
5. Some hymns are wrapped in **color `cf1` (black) explicitly**. Ignore colour.
6. The prokeimenon in READ is unlabeled (see C.2).
7. MMDD and NAMED files have no tone/eothinon header. Take these from the UI date or the calendar.
8. MMDD files change content year to year under the same name. Store them with the **retrieval date and blob ETag / Last-Modified**, and never assume the text applies to another year.
9. The header date of LITART can be wrong. Key on the file name.
10. RTF and PDF can differ: PDFs get later re-uploads, and hyperlinks appear only in the PDF. Compare the Last-Modified of both.
11. Bilingual Arabic uses legacy cp1256 bytes under `\fcharset178`. Decoding as cp1252 produces mojibake.
12. Duplicate or variant blobs: `ORTHROS1`, `(1)`, `a`, `TEST`, `_CK`. The UI sometimes lists both (e.g. Holy Thursday ORTHROS and ORTHROS1).

---

## (d) Feed, terms, copyright

- **No feed, subscription or bulk download was found.**
  - The UI is a client-side app with a date picker and sequential `/liturgicday/<N>` pages.
  - The site footer links only to About, Clergy Resources, Contact and Site FAQ.
  - The FAQ (`https://www.antiochian.org/FAQ-website-policies` → `/regulararticle/378`) covers editorial submissions only. It contains **no terms of use, licence, or copyright policy**.
  - The Liturgics page (`https://www.antiochian.org/dashboard?name=Liturgics`) describes the Guide's scope as Sunday Vespers, Orthros and Liturgy variables, plus great feasts, patron saints, Lenten Presanctified, Great Compline, and many bilingual services. It names Fr. Peter Samore (OLG@antiochian.org) as the contact for posted texts.
  - The only bulk path is the anonymous Azure container listing (section A). Its use is UNCONFIRMED as sanctioned.
  - The third-party chant-stand repo uses an authenticated "LiturgicalTexts" API (client secret). Its fields are `publicUrl` and `typeOfService`, and its legacy labels include "Great Vespers - Sunday Evening", "Sunday Orthros" and "Divine Liturgy Variables" (`pipeline/build_library.py`). That is the undocumented API this research was told not to use.
- **Site copyright:**
  - The page footer has a © line for the Archdiocese.
  - It also says the daily saints and readings come from the Greek Orthodox Archdiocese's "Online Chapel", used with permission. That covers the day-page saint and reading snippets, not the files.
- **Copyright notice in the files:**
  - The **last body paragraph** of every RTF and PDF, about 10 pt, left-aligned, with the book titles in italics.
  - It lists the HTM books used (Menaion, Great Horologion, Pentecostarion, Octoechos, Triodion–Holy Week, Psalter of the Seventy) as © Holy Transfiguration Monastery, Brookline, "used with permission. All rights reserved."
  - It restricts reproduction to "a single copy for personal non-commercial use" without HTM's prior written authorization.
  - Bilingual files add a line crediting the Department of Liturgics, and an acknowledgement of Arabic-text contributors (Hamatoura monastery and the Archdiocese of Tripoli).
  - **Implication:** storing or serving converted HTM text in Gladsome Light needs written HTM authorization, not just Archdiocese permission.
