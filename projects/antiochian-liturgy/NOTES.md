# Notes: Antiochian Liturgy

**A ticket's notes go in `notes/GL-NNN.md`, not here (since 2026-12-22).** This file keeps the older entries and what belongs to no single ticket.

A running log, newest first. Record decisions **with the reason**, and record dead ends so nobody tries them again. **Quote no licensed text here.**

## 2026-12-22 — GL-128 rework: hymns, not texts (the archive run)
- **Dead end: "newest text wins".** The archive pairs DIFFERENT hymns with one slot when type, tone and marks agree: a feast's prokeimenon on the weekly prokeimenon slot, or a saint's verse on an Octoechos Lauds verse. On the archive (2,114 converted files) the newest text was a different hymn from the best-attested one at about 100 addresses.
- **Now:** the texts at an address are grouped into hymns by word overlap (`SAME_HYMN = 0.3`, complete-linkage: an edition joins a hymn only when it overlaps EVERY edition already in it, because single-linkage chains psalm verses through shared words). The hymn attested on the most dates is written, as its newest edition. The outvoted hymns go to `otherHymns` (sha256 and dates). Two hymns on as many dates are **ambiguous**: nothing is written for that address.
- **The threshold:** pairwise overlaps between distinct texts at one address are bimodal. Most fall at 0–0.2 (different hymns). The trough is at about 0.21–0.33, where each 0.03-wide bin holds 21–52 pairs; the two bins either side of 0.3 hold 21 and 26. At 0.25 the grouping merges different hymns at 20 addresses; at 0.35, 31 re-edits split off as separate hymns.
- **Verses go with their hymns:** when the render's verse slot is followed by a hymn slot, the Guide verse pairs only if the Guide hymn after it pairs with that slot. A prokeimenon's verses have no hymn slot after them (the refrain repeats are one slot), so they stand alone.
- **Found on the run: a `{ text, verse }` array was written with BASE verses.** `textLeaves` counted only an object's `text`, so a Lauds array whose hymns were covered was written whole with the OCA verses left in it. Now the sung keys beside `text` (`verse`, `psalmVerse`, `refrain`, `ikos`, `glory`, `bothNow`, surveyed over `variable-sources/`) must be covered too.
- **Archive counts (dry run):** 2,660 paired addresses, 2,128 written, 499 with re-edits, 279 with another hymn outvoted, 176 ambiguous, 76 arrays pending. An independent check (the text whose same-hymn neighbourhood covers the most dates) finds **0** addresses where the written hymn is not the best-attested one; the old rule would get 103 wrong.

## 2026-12-21 — GL-150: no "Dismissal Troparia" repeat in an Antiochian Liturgy
- The OCA ending repeats the feast troparion + kontakion (great feasts) or the whole troparia + kontakia set (Pentecostarion Sundays) after the Closing Doxology. No propers file names that section, so an Antiochian render kept the OCA text there even with a file, and `checkRendered` did not list the section: a silent leak.
- Rubric `liturgy.omitDismissalTroparia` (registry; on in fixed-texts/translations/antiochian/rubrics/liturgy.json) leaves it out, with or without a file. 2027 year diff: base 0, Tyler 0, antiochian 20 dates, every change a removal of that section only.
- `scripts/antiochian-check.js` `SOMETIMES_SECTIONS`: sections on some dates only, checked on the render (a leftover is still-OCA text) but never counted as missing from a file.
- Corpus check (counts only): 1,098 READ files, 702 with a Dismissal heading; none prints a troparion or kontakion repeat there (3 have a hymn heading after the dismissal: a synaxarion reading with its saint's apolytikion, and two Basil-Liturgy megalynaria printed late; neither is a repeat). Converted Dismissal sections (553 files) are all priest/choir lines.

## 2026-12-21 — GL-128: filling the layers from converted Guide files
- `node scripts/antiochian/fill-layers.js <converted-dir> [--out <dir>] [--report <file>] [--dry-run]`. It reads every converted file under the directory (the converter's `<jurisdiction>/<service>/<date>.json` tree) and renders the same date and service in process, with the Antiochian rules and the base text. The render stack extends `antiochian`, names no jurisdiction with propers, and reads empty private roots. Each Guide section is then paired with that render's slots by `src`, and the layers are written to `--out` (default `local-sources/variable-sources`: `antiochian/<relPath>` and `menaion-layers/antiochian.json`). It refuses an output inside the checkout that git does not ignore. It never overwrites a file it did not write unless `--force` is given, and it removes its own stale files.
- Pairing is an order-preserving alignment that pairs as many hymns as it can. A pair needs the same block type, tones that do not conflict, and compatible Glory / Now marks. A single "Glory… now and ever" hymn stands for either mark. Word overlap only breaks ties. On a full tie the earliest pairing wins, so an extra Guide hymn is taken to come after the hymns it shares with the base.
- **Arrays:** the overlay merge replaces an array whole, so an array is written only when the archive covers every hymn in it. Until then its covered hymns wait in the file's `_fill.pending`, which the merge ignores, and the report lists the array as incomplete. One example: tone 4's Saturday Lord-I-Call resurrectional set is sung 4 of 6 on 2026-12-19. Never fill the rest with base text.
- **Adds:** a Guide hymn with no slot becomes an `add` of the commemoration whose stichera row is its nearest paired neighbour (before it, else after it). A Glory hymn takes order 0, a Now hymn -1, and a body hymn the neighbour's order ±0.1 per step. With no row neighbour, the render's single Menaion commemoration takes it in Lord I Call, Aposticha or Litia. Anything else is reported as Guide-only and unattached.
- Each address has one entry: `_meta` (rows) or `_fill.entries` (nodes) lists `sources` (every date) and `editions` (sha256 and dates; newest written; superseded 12-22: see above). The report holds addresses, dates and counts, never text. Addresses no layer can take (`general_menaion`, Lenten `blocks`, `code`) are counted as unlayerable.
- Not run on the archive by the agent: the ticket leaves that to review.

## 2026-12-21 — GL-065: the temple patron's two slots are filled (or removed) at render time
- **Where:** `server-lib/overlays/jurisdiction-patron.js`, run by `applyServicePropers` after the whole-section swap, so every route that applies a propers file gets it. Knob: the parish overlay's `rubrics.temple` (the OCA's existing one: `title`, `naturalKey`), plus two optional fields: `temple.troparion` `{ text, tone, _source }` (the parish's own text) and `temple.dismissalName` (the words that replace the placeholder; default `title`). Contract: `test/contracts/antiochian-patron.test.js` (synthetic only).
- **Plain `antiochian` (no parish, ruling 2026-12-21):** the Troparia slot is removed (no patron troparion, no rubric about one). In the dismissal the placeholder's whole clause goes with the separator after it (and its brackets, if bracketed): "…; of Saint N., <words>; of the next …" becomes "…; of the next …". Real render (scratch store of real files, base vs branch): on 5 Sundays only the slot rubric and that clause changed; OCA and Tyler byte-identical.
- **A parish with a patron:** the slot becomes our rubric "Apolytikion of the Patron of the Temple, <title>, Tone N:" and the hymn, in the printed place (last of the Troparia in all 87 of the 2026 READ files that print it). Text: the parish's own, else the Guide's own file for the patron's day in the store (this year's, else last year's): the one apolytikion whose rubric names him. With none, the Guide's rubric stays as a cue. The dismissal's placeholder becomes the parish's name for him.
- **Suppression follows the Guide's own rubric, not a calendar rule of ours** (whether a feast is "of the Lord" is a human ruling, agent rule 4). Measured: in 2026 the Guide prints "do not sing" on Thomas Sunday, Aug 6, Aug 15, Palm Sunday, Lazarus Saturday, Ascension, Nativity and Theophany. 21 of the 2026 READ files (mostly saints' days, e.g. Apr 23, Apr 25, Aug 29, Dec 19) make the rubric conditional on the day's saint not being the patron: on the temple's own patron day that slot is left empty. The dismissal is filled on suppressed days too: the Guide prints the placeholder there.
- **Dismissal shapes measured** over every READ/VESP/ORTHROS file of 2018–2026 that converts (1,351 files, 1,668 placeholders, every one placed): whole clause italic; the italic run carrying its own ";" (2026 Vespers, which first dropped the next clause too: fixed); "Saint N." plain with an italic note in brackets; the whole clause in brackets with the ";" inside; bare "N." (one bilingual Vespers). Sept 13 2026 VESP has a ";;" in the source itself.
- **Open:** what a parish sings when its patron's day is a Sunday and the rubric is unconditional (GL-033 item 4; research found no sheet). Today it sings the patron troparion unless the same text is already among the day's troparia. A DB-built parish's `rubrics_extra_json.temple` replaces the built `temple` object whole (buildRubrics is a shallow assign), so it must repeat `naturalKey` and `title`.

## 2026-12-22 — Sunday texts are in the Guide archive; Scripture proposal; shorter letter
- **Correction:** the Guide does print the ordinary Sunday refrains, entrance hymn and communion hymn, in older files. Our earlier check read 2026 only. GL-063 is split: GL-151 takes these from the archive now; GL-063 keeps the rest and waits for the pew book (GL-059).
- **Scripture, approved by Ryan 2026-12-22 (GL-152):** print the King James Version, not the Guide's RSV Gospel. The RSV's free-use rule stops at 500 verses per site and allows no changes; the 2026 Liturgy Gospels are about 1,200. The KJV is public domain in the US and already on disk: all 99 distinct 2026 Gospels, 80 of 83 Epistles. The converter copies the RSV Gospel today, so GL-070 now depends on GL-152.
- **Letters:** the 12-21 Archdiocese draft is replaced by a 12-22 one with three questions (kneeling prayers, Holy Week book as a file, Scripture). No letter to the National Council of Churches is needed, since the KJV is approved.
- **Holy Week book:** the Archdiocese's documents say 2027. Until then parishes use the 2nd or 3rd edition plus the Guide.

## 2026-12-21 — Decision sitting (Ryan): Phase 1 on the Archdiocese default; letters first; harvest started
- **GL-033, Phase 1 scope:** serve the **Archdiocese's common practice** now instead of waiting for a named parish. Metropolitan SABA is named; the diocesan bishop and the temple patron are **slots** a parish overlay fills later. Why: the parish was the only thing holding GL-062/065/066, and they hold GL-070. GL-062, GL-065 and GL-066 dropped their GL-033 dependency and are agent-ok.
- **Ordinary-Sunday antiphons: refrains only**, no Beatitudes, exactly one kontakion. This is GL-062's contract. Why: it matches the Guide's files (49/49 Sundays), the 12-13 demo, and 18/18 parish sheets with no Beatitudes.
- **Still open on GL-033, and needed before GL-070 turns the church on:** which parish, who checks the output each week, its pew-book edition, its patron, and who runs the weekly conversion.
- **Books the Guide does not print: letters first.** One letter to the Archdiocese asks where the alleluia verses come from (GL-064), when the Holy Week book's 4th edition appears (GL-100), and whether the pew book, Liturgikon and Holy Week book can come as files (GL-059). A second letter asks HTM for digital files (GL-124). Print books are bought only for what cannot be sent. The drafts are git-ignored (`local-sources/antiochian/letters/`). Ryan sends them.
- **GL-126 done (harvest, 2026-12-21):** Ryan approved downloading the rest of the Guide archive.
  - **Listing:** 8,578 blobs; 4,513 selected (one format per base name, RTF first). By family: dated 3,758, legacy 115, MMDD 375, named 265.
  - **On disk:** all 4,513 in `local-sources/antiochian/guide-raw/<year>/` (git-ignored), 1.6 GB: RTF 4,027, PDF 484, docx 2.
  - **By year:** 2016 1, 2018 329, 2019 396, 2020 413, 2021 426, 2022 451, 2023 441, 2024 458, 2025 464, 2026 1,134. The 2026 count includes the MMDD and named files, which the Archdiocese re-uploads each year.
  - **Run:** this run downloaded 3,749 files and skipped 764 already on disk (same ETag). Nothing failed and no `.part` file is left. `git ls-files local-sources` is empty.
  - **Yearly duty:** re-run `node scripts/antiochian/guide-fetch.js` once a year (January). The MMDD and named files are overwritten in place, so each year's edition lands in that year's folder, filed by its Last-Modified.

## 2026-12-21 — GL-076: the Litia and Artoklasia are one block before the Aposticha
- Knob `vespers.litiaArtoklasia` (registry `litiaArtoklasia`, default off; on in the `antiochian` manifest's one `rubrics` block). Spec: `features/antiochian-litia-artoklasia.md`; contract `test/contracts/antiochian-litia-artoklasia.test.js` (synthetic only).
- **On the render's own Litya days** the OCA's two parts become one section, `Litia and Artoklasia`, where the Litya stood (after the head-bowing prayer, before the Aposticha): the Litya's blocks unchanged, then "Rejoice, O Virgin" once (Tone 5), the prayer over the loaves, and the Ps 33 "Rich men" verse in Tone 7, clergy once and choir twice. No Blessing of Bread after the Troparia; a Vigil's hand-over to Matins is headed `Vigil Blessing`. Texts are the base's: only order and counts changed. The "Rich men" text is `liturgy-fixed.json` psalm-33 v10, copied to `vespers-fixed.json` `prayers.artoklasiaTroparion` (the Vespers Ps 33 body is another translation and has no such verse).
- **A Guide LITART file** (`antiochian/litia/<civil evening>.json`, GL-074's output) is read by the shared Vespers hook: it replaces the block in place, or inserts it before the Aposticha on an evening with no Litya (the Sundays the Archdiocese allows). The file's presence is the signal; the chart's starred Sundays are not in the repo. An optional Litia is not added when the parish's `servesLitya` is not `always`.
- **Year diff (base, Tyler, yy, antiochian × /api/service, /api/vigil, /service; 2026–2028):** base, Tyler and yy 0 changes. Antiochian: exactly the evenings that had `The Litya` (2026: 22, 2027: 24, 2028: 22), and in each nothing outside the reshaped sections moved.
- Not built: Bright Week's "Christ is risen" in place of "Rejoice" (no base Litya day falls then); the title of a file-only Litia evening stays "Great Vespers".

## 2026-12-21 — GL-080 rework: run over the real 2026 ORTHROS files
- The 12-21 review found every 2026 Sunday ORTHROS file failing (0/100). The rework was measured over the real files in the main checkout's `local-sources/antiochian/guide-raw/2026/`, converted in memory with nothing written; only headings, error messages and structure counts were printed. The branch was rebased onto staging (GL-074's rework and GL-081 are in it).
- **Now:** every 2026 Sunday ORTHROS file converts, 100/100 (50 English, 50 bilingual, counting the June 28 transfer and duplicate uploads). All dated or MMDD ORTHROS files (`--year 2026`): English 98/118 (was 1/119), bilingual 59/84 (was 0/84). The 53 named files need `--date` and were not run.
- **Checked beyond "it converts"** (Sunday files):
  - every one has Troparia, Prokeimenon, Gospel (non-empty text), Post-Gospel Stichera, Exapostilarion, Lauds and Great Doxology, and either the Magnificat (85) or the ninth odes (12, Paschaltide and feasts);
  - the English and bilingual files of each Sunday agree on every section, unplaced part, fixed part, Lauds verse count and prokeimenon shape;
  - a scan for body paragraphs missing from the output found only formatting differences (melodies, peeled repeats, split lines).
- VESP, LITART and READ outputs are unchanged by the shared-reader changes (390 files compared with staging's code; only six refusal messages now also name ORTHROS).
- **Shapes learned from the real files:**
  - **Prokeimenon:** refrain "(twice)", an italic "Stichos:", then the refrain printed again in plain type. The repeat must have the same words; any other line still stops the run (in the shared `prokLine`).
  - **Bilingual:** English in the FIRST column, headings centred bold, read by the shared bilingual heading rule (it now takes the Orthros classifier). The prokeimenon runs on into the litany and "Let every breath" with no heading: the deacon's line after the repeated refrain opens the fixed part. A mixed-case "Theotokion of …" heading sits inside the kathisma hymns; a later "Second Kathisma" heading continues the part without repeating its heading. "In Tone N (**melody**)" is set as a heading.
  - **Gospel:** read in a "Priest:" line after "Let us attend"; "In that we have beheld" printed under the Gospel's heading goes to `fixed.havingBeheld`. "(To be read from the Beautiful Gate)" set as a heading is a rubric (under the Gospel only).
  - **Katavasiae:** on ordinary Sundays the ninth katavasia ("Ode 9.") is printed under the Magnifications, after their verses. It is the katavasiae's Ode 9 (the base sings it at `canon-ode9-katav`), never a Magnificat line. An ode may carry several music marks ("Ode 9. (a) (b)").
  - **Paschaltide and feasts:** "THE NINTH ODES OF …" (italic megalynaria, plain troparia) and then "THE NINTH KATAVASIA OF …" both go to the unplaced festal ninth ode. "THE PASCHAL STICHERA" follows the Praises with its own verses 1-4, counted like the Praises.
  - **Headings:** "THE THIRD EOTHINON DOXASTICON", "THE DOXASTICON OF ST. X", "THE FESTAL ORTHROS GOSPEL (FOR …)". '"A GOOD WORD" (FROM PSALM 44)' is a Theotokos feast's polyeleos verses.
  - **Notices:** a hymn's translation credit ("… copyright © … Department of Liturgics") is a notice line, never the hymn's last paragraph.
  - **Kathisma hymns:** "(For the After-feast) Both now …" on one line is the doxology plus the next hymn's label. It had been glued onto the hymn above.
  - **Cross procession** (Third Sunday of Lent): a note pointing to its own file. Printed in full, it is refused.
- **One misprint corrected, and recorded in `headingCorrections`:** the Aug 16 bilingual file heads the eothinon exaposteilarion "THE ELEVENTH EOTHINON THEOTOKION". It is read as the exaposteilarion only where the exaposteilarion stands (after the Magnificat or ninth ode, before any exaposteilarion or the Praises); anywhere else the heading is what it says, or it stops.
- **Still refused, named** (weekday and feast files): a feast's second katavasiae (7), a bilingual "IDIOMELON" after Psalm 50, the heirmoi of Menaion or Triodion canons, three feast prokeimena with an extra line, two feast Gospel layouts, an extra heirmos between the kathisma hymns and the Doxology.
- **Base order, not the converter's job:** the base sings "Let us pray to the Lord / For holy art Thou" after "Let every breath" (`gospel-intro`); the Antiochian files print it before. It is kept in `fixed.letEveryBreath`. This is a structure question for GL-081/GL-083.

## 2026-12-21 — GL-074 rework: run over the real 2026 VESP and LITART files
- The 12-21 review ran the 12-19 converter over the real files (downloaded with Ryan's OK into `local-sources/antiochian/guide-raw/2026/`) and found 0/97 Saturday VESP files converting. The rework was measured over all of them, converted in memory with nothing written; only headings and error messages were printed.
- **Now** (dated files; undated ones with `--year 2026`):
  - Saturday VESP converts 50/50 English and 49/49 bilingual. Every dated LITART converts: 61/61 English, 47/47 bilingual.
  - Weekday and feast VESP: 95/100 English and 31/33 bilingual convert.
  - Every other file stops with a named reason (next bullet).
  - The 58 READ files convert byte-identically. The 60 VESP/LITART files the 12-19 code converted change in two ways only. First, the rubric after an answer moves out of the text ("(thrice)", "(for each petition)"). Second, two theotokia that had been labelled with the previous source are corrected.
- **Refused on purpose** (named, not guessed):
  - An undated feast file on a Saturday evening: "no SATURDAY prokeimenon among the weekdays printed". The dated Saturday file covers that evening.
  - Two Aposticha sets each with its own Glory (Oct 05, Sept 23). This is the parish's choice of saint.
  - Lenten weekday Vespers with a prokeimenon before each reading (Mar 23).
  - Cheesefare Wednesday's weekday + Triodion prokeimena (Feb 18).
  - The Sunday of Orthodoxy procession (Mar 01: litanies at four stops, synodicon, creed, a second great prokeimenon).
  - The Nativity-eve troparion with stichoi (Dec 24 bilingual VESP), and Theophany eve's second readings block (Jan 05 bilingual).
- **Shapes learned from the real files**:
  - **Prokeimenon:** the Saturday one is "Choir: … (ONCE)" then "Verse N. … (Refrain)". An undated feast file prints the prokeimenon of EVERY weekday (Sunday to Friday). The converter sings the civil evening's own and records `prokeimenonDay`.
  - **Bilingual files:** they set the two languages in table cells, Arabic first in VESP and English first in LITART. Some Arabic sits in a Latin font and decodes as accented Latin letters. The English is kept by language, per cell, never by column. Headings are centred BOLD capitals (not underlined); "The Litia", "The Artoklasia" and some theotokia are centred bold mixed case.
  - **Lord I have cried:** a weekday or feast LIC prints Verse 10 and 9 with no sticheron (eight stichera). Those verses are allowed only before the first source label.
  - **Labels:** "Also for … in Tone N" is a source label. It had been glued silently onto the sticheron before it in 23 files, which no check caught; found by scanning the outputs for label-shaped lines.
  - **Paschaltide:** "Various arrangements of Christ is risen" (fixed, links kept out), and the Paschal stichera at the Aposticha, each after its verse.
  - **Readings:** New Testament readings go to the base's "Readings" section, chosen by the books read, since the two editions head the same lessons differently.
  - **Forgiveness Vespers:** the ceremony after the dismissal is kept `unplaced`.
  - **Soul Saturday eve:** "Alleluia" is sung in the prokeimenon's place.
- **Fuzz trap:** THEOTOKOS is two edits from THEOTOKION, so "APOSTICHA FOR THE NATIVITY OF THE THEOTOKOS" was read as a theotokion. THEOTOKOS is now a protected word.
- **Bilingual vs English, same evening:** the two editions' outputs agree section by section, except where the two print differently. They use different translations of some hymns and verses, the bilingual LITART prints the choir's answers as lines, and a few lines are split or joined differently.

## 2026-12-19 — GL-080: the converter reads Orthros files
- **Built from the inventory only** (`research/guide-inventory.md` A.3, C.2-C.5; `research/other-services.md` 4). No real ORTHROS file has been seen or downloaded. Code: `scripts/lib/antiochian-orthros.js`, called by `scripts/antiochian-convert.js` for an `ORTHROS` name. It reuses the GL-074 line readers. (Rebased onto staging on 12-21, after GL-074 merged.)
- Output: `antiochian/matins/<date>.json`, which `/api/matins` reads (GL-072). Orthros is not date-shifted.
- **Placed** (each base section is ONE run of blocks, so the whole-section swap lands it in place): God is the Lord (or Alleluia), Troparia (with the patron slot), Antiphons of Degrees, Matins Prokeimenon, Matins Gospel, Post-Gospel Stichera, Magnificat, Exapostilarion, Lauds, Great Doxology (the base's Doxology kept; the printed tone and the troparion after it), and for Daily Orthros the Aposticha, Closing Prayers and Dismissal.
- **Unplaced, kept whole with `target`** (for GL-081): kathisma hymns, the polyeleos, hypakoe, kontakion and oikos, synaxarion, katavasiae, and the festal ninth ode.
  - The base splits "Kathisma N" around its psalm sections.
  - The base splits "Canon" around the litanies, kontakion and Magnificat.
  - The base splits "Kontakion" between Ode 3 and Ode 6 on a day with two commemorations (2027-01-10, 01-12, 01-16, 08-01).
  - The base has no Hypakoe or Synaxarion section.
  - A whole-section swap MOVES these parts: it puts the new content at the section's first run.
- Fixed parts go to `fixed` (GL-083): the opening, royal psalms, Six Psalms, litanies, Evlogetaria, "Let every breath", "Having beheld", Psalm 50, the Intercession, the Doxology text, Kathisma 17, and the Praises' psalm lines. A Soul Saturday's memorial Trisagion goes to `memorial`.
- A Sunday file prints no dismissal (it runs into the Liturgy). Since GL-082 the antiochian render has none either: `matins.endsIntoLiturgy` drops the closing litanies and the Dismissal after the troparion that follows the Great Doxology (`features/antiochian-orthros-into-liturgy.md`).
- Real-server render (synthetic files under 2027 dates; no missing keeps; every replaced section contiguous). These sections were skipped because the base lacks them on that day: Antiphons of Degrees on 01-10 and 01-17; Lauds on Saturday 01-16; Magnificat, Exapostilarion and Lauds on Soul Saturday 03-06; Exapostilarion on 03-21 and 05-09. These are Antiochian structure questions for GL-081, not converter ones.
- Refused, not guessed:
  - an unknown heading;
  - a full canon (`THE CANON OF`, `ODE ONE`; Holy Week, Phase 6);
  - odes out of order or empty;
  - Praises verses that skip or have no sticheron;
  - a second Gospel;
  - text after the Gospel's closing lines;
  - an apolytikion between the kathisma hymns and the Doxology;
  - a troparion after the Little Doxology;
  - the memorial Trisagion before the Praises;
  - Holy Week and reader's Orthros names;
  - a non-Orthros title.
- KATHISMA (the Psalter) and KATHISMATA (the hymns) are both fuzz keywords, so neither is ever read as the other. Fuzz reads RESURRECTION as RESURRECTIONAL, so "Having beheld" matches on BEHELD.

## 2026-12-19 — GL-074: the converter reads Vespers and Litia files
- **Built from the inventory only** (`research/guide-inventory.md` A.3, C.2-C.5; `research/other-services.md` 1-2). No real VESP or LITART file has been seen: none is in `local-sources/`, and none was downloaded. Code: `scripts/lib/antiochian-vespers.js`, called by `scripts/antiochian-convert.js` from the file's TYPE suffix. Fixtures: `test/fixtures/antiochian/vesp-files.js` (synthetic). Test: `test/contracts/antiochian-vespers-convert.test.js`.
- **VESP** (Great, Daily, Lenten Sunday, Sunday evening) → `antiochian/vespers/<civil evening>.json`, which the GL-072 hook already reads. The date is the file name's (the civil evening); `servedFor` is the next day, which the header names.
  - Sections replaced: Lord, I Have Cried (stichera by source label, melody, Glory/Both now), Evening Prokeimenon, Old Testament Readings (when printed), Aposticha, Troparia, Dismissal (from the priest's "May …"; the base keeps its opening exchange).
  - Kept from the base: the LIC refrain and Psalms 140/141, the prokeimenon's "Let us attend", the dismissal's opening exchange. These are fixed texts, which GL-077 owns.
  - Printed fixed parts (Psalm 103, the litanies, Gladsome Light, Simeon, the Trisagion prayers, St Ephrem, the LIC psalms) are recorded in `fixed`, placed in no section.
  - The "If your parish will offer the Litia …" rubric → `litiaPointer`.
  - A Soul Saturday eve's memorial Trisagion → `memorial`, and the departed heirmoi → `unplaced`, as GL-060 does for the Liturgy.
- **Counted, not guessed.** Lord I have cried counts DOWN to Verse 1 with one sticheron per verse from the first printed (10, 8 or 6); a "(twice)" sticheron covers the verse after it. The Aposticha sings one sticheron, then counts UP. Any other count stops the run and names the part.
- **LITART / LITIA** → `antiochian/litia/<civil evening>.json`, the whole insert in printed order under `sections['Litia and Artoklasia']` with `placement.placed: false`. No route reads `litia`: placing it before the Aposticha is GL-076. Its Great Dismissal is kept unplaced.
- **Seen on renders with synthetic store files (2027 dates):** every section applied in place, with no missing keep. Two sections are skipped because the base lacks them: the Vigil's Vespers half (02-01) has no Dismissal, and Lenten Sunday evening (03-14) has no Troparia. On 03-14 the Evening Prokeimenon replacement also drops the base's Lenten lessons in that section. All three are structure questions for GL-075 / Phase 5.
- **Most likely to differ from the real files:**
  - how the LIC psalm body is printed before Verse 10;
  - whether the prokeimenon refrain is italic, and where "(Refrain)" is printed;
  - how a sticheron sung twice is printed;
  - the reading sub-heads;
  - the Lenten Sunday headings, which the inventory does not list.

## 2026-12-19 — GL-090: Antiochian calendar layer
- `data/jurisdiction-calendars/antiochian.json` (committed: names, dates, ranks, rules, no text) layers the CHART p.4 saints on the OCA calendar, selected by `rubrics.calendarLayer` in the `antiochian` manifest. Mechanism: `server-lib/sources/jurisdiction-calendar.js`. Read by the day list, the Vespers/Vigil/Liturgy headers, search, and the Vigil/Litya predicate in `getCalendarEntry`.
- Rules: St Raphael on the Saturday before 8 Nov (Vigil); Ignatius of Antioch on 20 Dec, or Sat 19 Dec when the 20th is a Sunday (Great Vespers with Litya, no Matins joined: the 2026 Guide's shape); All Saints of Antioch on Pascha + 63. Most chart saints are already OCA rows on the same day: those keep their OCA place. Only Nicholas and Habib Khasha and Peter the Hesychast are added.
- Generalised from one year: Ignatius's move and rank (2026 is the only year in hand with the 20th on a Sunday; weekday years take the same Litya rank). Not entered: Raphael's "July 18" (unconfirmed).
- **Gap: the hymns do not follow yet.** The eve of Raphael's Saturday is a Vigil headed by him, but its stichera are still the 1-7 November Menaion's, and Ignatius on 19 Dec sings the 19 Dec saints. Moving the propers is the Menaion-selection path (`getMenaionRanked`), not this layer.

## 2026-12-19 — GL-069: propers check for the next 4 Sundays
- The deployed server checks its own store: `/healthz/propers` renders each of the next 4 Sundays' Liturgy in-process (the same `/api/liturgy` route) and applies that date's file. Per jurisdiction and Sunday it reports a **missing file**, a section in the file that **did not apply** (the render has no such section, or a kept block is gone), and each variable section **still OCA**, measured on the render. Names, dates and block ids only; no text, no path.
- It covers a jurisdiction that is not public yet (a store directory): the file is applied only to be measured, the site still serves OCA. So the report can be read before GL-070 turns the church on.
- Read it: `node scripts/antiochian-check.js --upcoming --http https://gladsomelight.org` (exit 1 on a missing file, an unapplied section or a file error; still-OCA is a warning). `npm run report:verification` prints the same lines and adds them to its HTML report.
- Not in CI: CI cannot see the Railway volume. Not in `/healthz` itself: that stays a few stat calls for uptime monitors.

## 2026-12-19 — Full permission (Archdiocese AND HTM)
- **Reply to our 12-19 letters (Ryan):** both the Archdiocese and HTM give **full permission**: HTM's whole library (Menaion, Octoechos, Triodion, Pentecostarion, Horologion, Psalter) and the Archdiocese's texts, **any date**, stored and converted, on one condition: every page states their rights in their words: "All rights and permissions owned by Antiochian Orthodox Christian Archdiocese of North America and of Holy Transfiguration Monastery."
- **Ryan, later 12-19:** "We have free use of all as long as we use for free ministry, which we are." The rights note is **one general footnote at the end of the booklet, not in every section** (GL-122).
- We keep the terms our letters offered: non-commercial, private store, no download or bulk export, never in git. Still to file here: who signed and the date (keep the replies themselves outside the repo).
- Consequences: GL-116 done (licence); GL-117 decided GO (Ryan 12-19: "serve more parts of the liturgical year"), on the shared engine per the design note; GL-054 resolved KEEP with the notice (the 5 HTM places on the OCA side). What remains is sourcing, not permission: texts the Guide never printed exist only in HTM's books (GL-124, GL-132). Only AHOS's Baptism book is another publisher's (GL-111).

## 2026-12-19 — Scripture translation in the Guide
- **Gospel = RSV.** Luke 14:16, Luke 18:11 and John 17:1 in three 2026 READ files match the RSV exactly, and not ESV, NRSV, NKJV or KJV. RSV rights: National Council of the Churches of Christ, so NOT covered by the Archdiocese/HTM grant on its face.
- **Epistle:** one sample (2 Tim 3:10-15) is no standard Bible: a liturgical text, probably the Archdiocese's *Book of the Epistles*.
- Until the Archdiocese says how it holds the RSV (and whether that reaches us) or NCC grants it: reading references only (GL-118). Ryan did not know the translation (12-19).

## 2026-12-18
- **GL-060 review round: all 57 real 2026 READ files convert** (before: 23). The reviewer's files were already in the main checkout's git-ignored `local-sources/`; the converter ran over them there, and nothing was downloaded or copied into git. Fixtures stay synthetic. What the real files showed, with how each is handled now:
  - **Prokeimenon as ONE italic paragraph** (refrain and verse as two sentences, about half the files): it is split at the first sentence end. A full stop is preferred over "!", because a refrain can carry a "!" inside it. Every 2026 case has exactly one sentence end. Output `prokeimenon.from` says which form the file used.
  - **"THE EPISTLE (For St. X)" / "THE GOSPEL (For St. X)"** (saints' weekdays): this is the ONE reading, with its attribution in the heading, and not a second Epistle as the review first read it. A true second Epistle is still refused.
  - **Soul Saturdays: "TROPARIA FOR THE DEPARTED", "THE LITANY / PRAYER FOR THE DEPARTED", "SOULS SATURDAY TRISAGION"** are the memorial Trisagion service printed AFTER the koinonikon (after "Blessed be the Name of the Lord"). They are not Little Entrance troparia. They go to the output's `memorial` (whole, in order, `placed: false`) and into no Liturgy section; the base has none for them. Placing them is open, so file a ticket if wanted. If they come before the readings, the converter refuses.
  - **"THE GREAT DISMISSAL" printing the whole ending** (deacon, blessing, "Glory to Thee, O Christ"): the Dismissal starts at the priest's "May … Christ our true God". The lines before it go to `dismissalLead` (`placed: false`), because the base sings them in its Closing Doxology.
  - **Notes:** "SPECIAL NOTE ON …" headings, a sermon/homily heading and its "By Fr. …" byline, and a note's "As done on …" sub-title all go to `notes`, never sung. A byline or sub-title anywhere other than under a note is still an unknown heading.
  - A melody printed after a heading, "(**melody**)", becomes the hymn's `melody`, and the heading's tone is read.
  - Weekday files print only a Second Antiphon refrain, and the converter replaces the OCA Second Antiphon with it. This was unchanged in this round and is not yet judged against the weekday base.
- **Converter covers every READ shape in the inventory (GL-060).** Built from `research/guide-inventory.md` C.2-C.5 with synthetic fixtures only (`test/fixtures/antiochian/read-files.js`); no Guide file was downloaded for it. Not yet run on real files: the reviewer runs it over the 2026 Sunday READ files, and an unknown heading sends it back.
  - **`textutil` dropped:** the RTF is read in plain JavaScript (`scripts/lib/rtf-paragraphs.js`), so the weekly run works off a Mac. The meaning is in Word's direct formatting (centred + underlined = heading; italic = rubric, prokeimenon, verse, doxology; list items = chanters' notes), which `textutil`'s HTML partly lost (no underline or centring).
  - New sections, only when the file prints them: the three antiphons (verses, refrains with the underlined variable phrase, Glory), the eisodikon, the anti-trisagion, the megalynarion ("instead of It is truly meet", St Basil's), the koinonikon, the post-communion hymn. "Various arrangements of Christ is risen", NOTE(S), Pronunciation Guide and "Procession of the Holy Cross" go to `notes`, never sung.
  - **Patron:** the Guide's "sing the patron's apolytikion" rubric becomes a Troparia block with `slot: "patron"` where it is printed; "Do NOT sing" sets `patron.troparion: false`; neither leaves it `null`. The italic placeholder in the dismissal becomes `slots: [{ name: "patron", text }]` on that line. GL-065 fills both.
  - **Date from the file name only.** An undated feast file needs `--year`, a named one `--date`; the header date is kept as `headerDate` and only compared. Transfer (`Tr`), `READ BASIL`/`Read JOHN` and bilingual files write `<date>.<variant>.json`, which the loader does not read until renamed.
  - **Provenance:** every output records the input's sha256, ETag and Last-Modified (`curl -D <file>.headers`, a `.meta.json`, or flags). Without them the run stops; `--no-provenance` goes on and the check warns. Overwriting an existing day's file names the ETag change.
  - Bilingual: English column only; Arabic paragraphs (cp1256 under `\fcharset178`) are dropped.
  - Still refused, not guessed: a second Epistle (never observed), an Alleluia heading (never printed), a prokeimenon that is neither two lines nor one paragraph with a sentence end.
  - `jurisdiction-propers.js` gained `optional: true` on a keep: the converter's keep of OCA's second communion hymn matched nothing on most dates and was reported as missing.
- **Permission granted (Ryan, 12-18, later the same day):** both the **Archdiocese and HTM** allow us to use the service texts, **including storing and converting them**, on condition that we **do not monetize**. Still worth filing here: the written grants themselves (who signed, date, any attribution wording). Consequences: Gladsome Light stays free for anything carrying these texts (no paywall, subscription, ads or sales); licensed text still never enters the public repo.
- **Permission (Ryan, 12-18):** the written permission reported on 12-14 came from the **Archdiocese** and covers **display only**. Not yet recorded: the grantor's name, date, exact wording, attribution required. Not covered: HTM's translations inside the Guide's files (the Archdiocese uses them under its own HTM permission, which does not pass to us; *Society of the Holy Transfiguration Monastery v. Archbishop Gregory of Denver*, 1st Cir. 2012), and storing or converting the files (ask the Archdiocese whether display includes them).
- Parity research done: `RESEARCH-parity.md` and `research/`. Phase plan in `PLAN.md`; tickets under GL-031 and the later phase milestones.
- The demo is no longer served: both `JURISDICTION_*` Railway variables were deleted on staging and production and both redeployed (18:35); `?preview=demo` returns OCA only on both (GL-023 done). A CLI variable delete does not redeploy, and a dashboard delete needs its staged change deployed.
- Branch `claude/antiochian-liturgy-p1` (`0704dae`: the 12-14 converter, check script and private store, and the 12-14 entry below) merged into staging 12-18 (GL-055). Reviewed on a trial merge: Liturgy and Vespers renders 2026-11-29..2027-01-31 identical for base, Tyler and Antiochian (both demo files applied on both sides); 14/14 tests, 5 falsifications each failed a test. `JURISDICTION_PUBLIC` and `JURISDICTION_PROPERS_DIR` are set on neither Railway environment, so the merge exposes nothing new.

## 2026-12-14
- **Permission:** Ryan says they have written permission. **Still to record here:** who granted it (HTM, the Archdiocese, or both), what it covers (display, storing and converting, which books, Vespers and Orthros), who may see the texts, and the required attribution. It does not change the first rule: licensed text never enters this public repo.
- Built Phase 1 groundwork: a private store (`JURISDICTION_PROPERS_DIR`) served only to a jurisdiction in `JURISDICTION_PUBLIC` or with the preview token, and `scripts/antiochian-check.js` for a day's file. Neither variable is set anywhere yet.
- Converter: `node scripts/antiochian-convert.js <file.rtf>` turns a Guide "Liturgy Variables" file (`READ.rtf`) into a day's file. It fills Troparia, Kontakia, Prokeimenon, Epistle, Gospel and Dismissal, and drops the base list of troparia under the communion hymn. It stops on an unknown heading. Built from one file (12-20): expect feast days to have other shapes.
- That file has no antiphons, entrance hymn text, alleluia verses or communion hymn, so those stay OCA. The second communion hymn on 12-20 is OCA's too, and whether an Antiochian parish sings one or two is open.
- Downloaded with Ryan's OK: the 12-20 `READ.rtf`. It and the converted file are in `local-sources/` in the main checkout (git-ignored).
- Attribution (GL-067, 12-18): every render carrying Antiochian text (a swapped propers section, or pew-book fixed text) prints a notice after the service on the page, booklet and Parish Book, and each such block's provenance names its source (the Guide date file's `_source`, or "Antiochian pew book"), never OCA. The wording is ONE constant in `server-lib/overlays/attribution.js`, a PLACEHOLDER until the grants' attribution wording is filed here. The Guide's own `_notice` (one personal copy only) is deliberately not printed. Spec: `features/attribution-notice.md`.
- The booklet and parish book already read `/api/liturgy`, and the server-rendered page is Vespers only, so no other Liturgy surface needs the hook. A parish-book edition on env or store texts would need `JURISDICTION_PUBLIC` (it does not pass `preview`).

## 2026-12-13
- Ryan decided to keep the demo for a future sprint instead of discarding it.
- The demo worktree `.claude/worktrees/antiochian-demo` and branch `demo/antiochian-liturgy` were removed. The branch was already in main (`cbebbee`). The worktree held the only copy of the texts outside Railway, so the file was first copied, byte for byte, to the main checkout's `local-sources/antiochian/liturgy/2026-12-13.json` (git-ignored).
- The demo file's own `_license` says "local demo only, never commit or deploy". Even so, the 12-12 shadow link served it from production through an env var behind a token that isn't secret (`demo`). Recommendation: delete both `JURISDICTION_*` variables on staging and production now that the test is over. Ryan does this.
- Learned on 12-12/13: Antiochian Sunday antiphons are refrains only, with no psalm verses. The Third Antiphon is the resurrectional troparion. There are no Beatitudes. AOCANA's daily files never print the antiphons.

## 2026-12-18 — GL-057: private store only
- `jurisdiction-propers.js` reads `local-sources/` (dev) and `JURISDICTION_PROPERS_DIR` only; the env bundle and `?preview=` token are gone (code, tests, front end). The store is read only for a jurisdiction `JURISDICTION_PUBLIC` lists.
- Fails closed and says why: `/api/liturgy` for a non-OCA jurisdiction carries `jurisdictionPropers.status` (`local`, `store`, `not-public`, `no-store`, `no-file`, `unreadable`) and `applied`.
- `/healthz` carries `jurisdictionPropers: { store: unset|mounted|missing, jurisdictions: { <jur>: { nextSundays: 4, withFile, missing: [dates] } } }` when either variable is set.
- Contract tests: `jurisdiction-propers.test.js` (loader), `jurisdiction-propers-store.test.js` (HTTP, listed), `church-list.test.js` INV-19e (HTTP, not listed). Synthetic text only.
- Provisioning the volume and setting the two variables is GL-121 (services lane). The two leftover demo Railway variables can be deleted: nothing reads them.
