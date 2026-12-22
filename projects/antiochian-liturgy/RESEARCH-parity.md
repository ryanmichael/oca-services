# Research: Antiochian parity with the OCA service texts

2026-12-18. Completes `RESEARCH-all-services.md` (12-14), which stays the record of sources and architecture. Read-only research: five parallel passes (Liturgy practice, Guide file inventory, other services, corpus and licensing, code survey) plus a repo licence audit. Each pass's full notes, with a URL for every claim, are in `research/`. **No Antiochian, AOCANA or HTM hymn or prayer text is quoted here or there.** Downloaded files were read in a scratch folder and deleted.

## Verdict

**Parity is reachable for what Antiochian parishes actually serve, but only through the Archdiocese's own per-date files, and only with HTM's permission as well as the Archdiocese's.** A true any-date engine like our OCA one needs HTM's whole library, which has no digital edition and has never been licensed to a third-party site.

- **What parishes sing is the Guide.** In 13 of 18 parish sheets sampled (13 parishes, 7 of 8 dioceses), the sheet is the Guide's file for that date, copied verbatim, sometimes with the parish patron added ([research/liturgy-practice.md](research/liturgy-practice.md)). So "parity" means rendering the Guide's files faithfully, not re-deriving them.
- **Permission is half done.** The Archdiocese has granted display only (Ryan, 2026-12-14; recorded in NOTES.md). Most variable text in its files is HTM's translation, and the Archdiocese's own HTM permission does not pass to a third party: the First Circuit held a free religious site liable for posting HTM texts (*Society of the Holy Transfiguration Monastery v. Archbishop Gregory of Denver*, 689 F.3d 29, 2012) ([research/corpus-licensing.md](research/corpus-licensing.md)). HTM has granted web display before (the Guide itself; saintjonah.org).
- **"Display only" needs one clarification.** Serving a page means storing and converting the file on our server. Ask the Archdiocese whether its grant covers that.

## What changed since 12-14

| Question (12-14) | Answer now |
|---|---|
| Ordinary-Sunday antiphons, Beatitudes | **No Beatitudes anywhere** (0/18 sheets, 0/49 Guide Sundays in 2026). Antiphons: refrains only, or a few "typical" verses with refrains; full Typika psalms on 0 sheets. Third Antiphon: Sunday verses with the resurrectional troparion as refrain. No Archdiocese instruction states the rule, and its rubrics are being aligned to Patriarch John X's liturgikon (2025 Liturgics report), so they may change. |
| Kontakia | **Exactly one** (49/49 Guide Sundays). On an ordinary Sunday it is the Theotokos kontakion "O protection of Christians" (Tone 2); the resurrectional kontakion appears on 0/49. |
| Troparia | Resurrection, feast or season, day's saints, then the parish patron (rubric in 48/49; suppressed on Lord's and Theotokos feasts and Thomas Sunday). |
| Readings | One Epistle, one Gospel, always (49/49). A ranked saint gets the saint's Epistle and prokeimenon with the Sunday Gospel (10/49); both readings only for St Luke and the Fathers Sundays. **The lectionary differs from OCA's** after the autumn Lukan jump: some Luke Gospels are fixed to set Sundays (e.g. 2026-11-29 Luke 18:18-27 vs OCA Luke 13:10-17). |
| Sections the Guide doesn't print | Sunday antiphon refrains, Sunday entrance hymn and Sunday communion hymn are FIXED (corrected 2026-12-22: older Guide files do print them, GL-151; also pew book, Liturgikon, Sacred Music Library); the Third Antiphon refrain is by TONE; great-feast antiphons ARE in the Guide's feast files. **Alleluia is never printed** (0/61 files); probably the Archdiocese's Book of the Epistles: a SOURCE GAP. |
| Hierarchs | Metropolitan SABA; 6 diocesan auxiliary bishops ("His Grace Bishop"), 2 dioceses under archiepiscopal vicars (Toledo, Wichita). The Great Entrance names the Metropolitan only; no parish priest names the Patriarch. |
| Vigil | Rare: Saturday is Great Vespers, Orthros next morning. Guide "Vigil" texts exist for St Raphael and Nativity Eve. |
| Typika | Official, with a Guide template; readings from a Bible, no prokeimenon or alleluia; Communion from the Reserved Sacrament with the bishop's blessing. |
| Lamentations | **Reordered**: the three stases come AFTER Ode 9 of the canon, not with Psalm 118 before it. |
| Litia / Artoklasia | One optional block after the head-bowing prayer, before the Aposticha; "Rejoice, O Virgin" once; the 2026 chart stars the Sundays allowing it. |
| Presanctified | Wednesdays mandatory, Fridays optional, Holy Mon–Wed; 10 stichera (30 on the 5th Wednesday); "O Gladsome Light" read; no Prayer of St Ephrem after "Let my prayer". |
| Vesperal Liturgies | Nativity/Theophany Eve on Sat/Sun: no Vesperal Liturgy; Great Vespers with readings, Basil moves to the feast. Annunciation ruled yearly. |
| Pascha | Midnight Office = Holy Saturday canon only; outdoor Gospel Mark 16:1-8 and the gates dialogue; no Great Doxology; Agape Vespers with John 20:19-25 in many languages. Paschal Hours = the Archdiocese's "Paschal Office" (structure not read). |
| Memorial | "Trisagion (Memorial) Service"; none on Palm Sunday or Pascha–Thomas Sunday; book UNCONFIRMED (probably the Liturgikon). |
| Baptism | AHOS *Services of Initiation* (2017; 2nd revised edition announced, date unknown); reception of converts by chrismation. |
| Services OCA list lacks | Great Compline with St Andrew's Canon, Little Compline with Akathist stases on Lenten Fridays, Holy Unction on Holy Wednesday (mandatory), Little Paraklesis, Forgiveness Vespers, Lenten Ninth Hour. |
| Calendar | New Style. Antiochian-only commemorations (~30 saints on the 2026 chart, e.g. Joseph of Damascus 10 Jul); St Raphael also on the Saturday before Nov 8 with a Vigil; Ignatius of Antioch (20 Dec) festal; 2nd Sunday after Pentecost = All Saints of Antioch. |

Full table per service, with confidence: [research/other-services.md](research/other-services.md).

## The Guide as a source

See [research/guide-inventory.md](research/guide-inventory.md) for file types, naming, the year's coverage per service, and the heading-to-section map a converter needs. (Summary filled in below once that pass reports.)

**Coverage, from the Guide's own day pages (bilingual counts in brackets):**

| Service | Sep 2025–Aug 2026 | Sep 2024–Aug 2025 (as shown today) |
|---|---|---|
| Days with any file | 221/365 | 161/365 |
| Liturgy Variables | 102 (Sun 50, Sat 23, weekdays 29) [82] | 66 [57] |
| Great Vespers | 89 (Sat 50) [70] | 61 [51] |
| Sunday Orthros | 49 [49] | 50 [50] |
| Abbreviated Rubrics (PDF only) | 50 | 50 |
| Litia | 41 [33] | 19 [15] |
| Wednesday Daily Vespers | 32 | 27 |
| Festal / Daily Orthros | 32 / 15 | 10 / 0 |
| Presanctified | 14 [15] | 13 [13] |
| Holy Week | English Holy Thursday Orthros only; the rest bilingual PDF | none |

- **Gaps:** 144 ordinary weekdays outside Lent have nothing. Bright Week has only St George, St Mark and Life-Giving Spring. English Holy Week is almost absent.
- **The archive is lossy:** fixed-feast and named files (`Mar 25 READ`, `9-Paschal-READ`) are overwritten each year under the same name, so past feast days lose their text, and a same-name file can change text between years. Store each converted file's upload time and ETag.
- **Lead time:** median 9 days (0–32); files are re-uploaded with fixes. No feed, no bulk download, no terms of use on antiochian.org.
- **Format:** Word RTF whose meaning is in direct formatting (centred underlined capitals = heading; bold-italic "Verse N." = psalm verse; italic paragraph = rubric or Glory/Now; inline speaker labels; `*` = phrase breaks). The Liturgy prokeimenon has no label. Bilingual files are two-column tables with cp1256 Arabic. Music links are only in the PDFs.
- **The Abbreviated Rubrics file** (50 a year, PDF only) gives numbered steps with HTM page citations: the best source for our rubric logic.
- **Every file ends with HTM's notice:** no reproduction beyond one personal printed copy without HTM's written authorization. A converter's output needs HTM's permission, not only the Archdiocese's.
- **Method note:** the file list (8,570 names) came from Azure's documented anonymous List Blobs call on the Archdiocese's public container, with no credentials. The Archdiocese does not advertise it; ask whether it minds (GL-032).

## The corpus for an any-date engine

| Book | Holder | Complete? | Digital? |
|---|---|---|---|
| Menaion, 12 vols (2005) | HTM | Yes | None found |
| Octoechos (2019) | HTM | UNCONFIRMED (may be partial) | None |
| Triodion; Holy Week & Pascha (2022) | HTM | Yes | None |
| Pentecostarion (1990; 2014) | HTM | Yes | None authorised found |
| Great Horologion (1997; 2020) | HTM | Yes | None |
| Psalter of the Seventy | HTM | Yes | None authorised found |
| Liturgikon 4th ed. (2021) | Archdiocese / Antakya Press (UNCONFIRMED) | Fixed texts | No |
| Divine Liturgy pew book (2024; Eng–Arabic 2025) | Archdiocese | Liturgy | No |
| *Services of Initiation* | AHOS | Initiation | No |

No public-domain or openly licensed corpus matches what parishes sing. Hapgood (1906/1922) is public domain but deprecated and fixed-text only; Nassar (1938) is probably public domain but lacks most of the Menaion.

## What our code assumes (code survey)

Full map: [research/code-survey.md](research/code-survey.md). What it means for parity:
- **Jurisdiction is read in one place** (`jurisdiction-propers.js`, called only by `api-liturgy.js`). Every other route keys on a translation id.
- **8 of 17 fixed-text files bypass the overlay cascade** (Paschal hours, midnight office, Paschal matins, Passion Gospels, Bridegroom matins, Lamentations, both Vesperal Liturgies, both Royal Hours), and `/api/matins` and `/api/vigil` ignore a Matins overlay (`api-matins.js:161`, `api-vigil.js:183`). The Psalter is one shared copy.
- **Readings and dismissal saints come only from orthocal's OCA feed** (`server-lib/cache/orthocal.js:45`). The Antiochian lectionary differs on some Sundays.
- **The propers swap cannot add or reorder sections.** Lamentations (stases after Ode 9) and any service the OCA build lacks (Great Compline, Holy Unction, Paraklesis) need a jurisdiction file that carries the whole order, or a new assembler.
- **The database cannot hold a second translation beside OCA's**: `troparia` and `stichera` keep a `source` column, but their unique keys omit it and no read filters on it. (Licensed text must not go in the committed DB anyway.)
- **OCA selection logic is about 21,900 lines** (calendar, sources, assemblers). An Antiochian engine would be a second one.

## Licence findings in this repo (not only Antiochian)

[research/repo-licence-audit.md](research/repo-licence-audit.md). Text labelled as HTM's is committed in five places: the eight Sunday Beatitudes in `variable-sources/octoechos.json` (served on 37 of 49 Sundays, from saintjonah.org, whose own HTM permission does not pass to us), the Synaxis of All Saints troparion and kontakion in `server-lib/sources/liturgy-from-orthocal.js`, the `htm` variant of the pre-Communion prayer, the `htm-boston` variant of "Blessed is the man", and the `htm-boston` Vespers overlay (Psalm 1). No AOCANA Guide text is in git or its history; `local-sources/` is ignored. Production still serves the 12-13 demo at `?preview=demo` (checked 12-18).

## The unmerged Phase 1 branch

`claude/antiochian-liturgy-p1` (`0704dae`, worktree `.claude/worktrees/antiochian-p1`), 12-14, not merged: a converter for the Liturgy Variables file (`scripts/antiochian-convert.js`, built from one file and run through macOS `textutil`), a check script, and a private store (`JURISDICTION_PROPERS_DIR`, `JURISDICTION_PUBLIC`). The tickets build on it rather than redo it.

## Parity in phases

See `PLAN.md`. Each phase is one milestone in `.dg/`; Phase 1 is GL-031.

1. Sunday Divine Liturgy (GL-031)
2. Saturday and feast-eve Great Vespers, with Litia and Artoklasia; Daily Vespers on feasts
3. Sunday and feast Orthros
4. The feast cycle on weekdays: weekday feast Liturgy, Royal Hours and Vesperal Liturgies of Nativity and Theophany, Kneeling Vespers, Antiochian saints' days (St Raphael Vigil)
5. Great Lent: Presanctified, Lenten Sunday Basil, Great and Little Compline, Akathist, Soul Saturdays
6. Holy Week and Pascha (after the announced 2027 Holy Week book revision)
7. Dateless services: Trisagion for the departed, Baptism and Chrismation, the reader services (Typika, Readers Vespers and Orthros)
8. Any date: weekdays the Guide does not cover. Gated on an HTM corpus licence; may never open.
