# Research: an Antiochian version of all services

2026-12-14. Read-only research. No code, no servers, no tests, nobody contacted. No Antiochian, AOCANA or HTM hymn or prayer text is quoted here.

**How to read the claims.** Web pages were read by research agents on 2026-12-14; tags such as [D1] point to the source list at the end. "Snippet" means only a search result was seen. **UNCONFIRMED** means exactly that. Code claims carry `file:line`. Effort sizes are this document's judgment, not measurements.

## Recommendation

**Do not start an "all services" sprint. Ask for permission first, and if it comes, build the Sunday Liturgy only, fed weekly from the Archdiocese's files.**

- Every per-date source found carries another party's copyright, and HTM's bars display without written authorization [R1][H1].
- "Any date" is not available: the Online Liturgical Guide's calendar showed dates only about a week ahead [D2].
- Vespers and Orthros can follow one at a time. Orthros is closer to our code than it sounds.
- Holy Week and Pascha are last, or never.

## Summary table

| Service | Source for Antiochian text | Licence status | Structural gaps vs our OCA build | Effort |
|---|---|---|---|---|
| Divine Liturgy (Sunday, great feast) | Guide variables [D1]; antiphons not in the daily files (`NOTES.md`); fixed text from Liturgikon / pew book [B1] | Needs HTM + Archdiocese permission | Antiphons, no Beatitudes, one kontakion, seasonal kontakion table, temple patron | **M** |
| Divine Liturgy (weekday) | Only some weekdays have files [D2] | Same | Same, with gaps in source | M, incomplete |
| Great Vespers (Sat, feast eve) | Guide variables [D1] | Same | Sticheron split and Kathisma practice differ; otherwise the same outline | **M** |
| Daily Vespers | Some dates [S5] | Same | No Kathisma in the sheet read | S after Great Vespers |
| All-Night Vigil | None found | n/a | Whether Antiochian parishes serve it: UNCONFIRMED | Skip |
| Orthros (Sunday) | Guide variables [D1][S4] | Same | No Psalter kathismata, no canon troparia printed, closing differs, different alternation rule | **L** |
| Typika (reader) | Guide: a full Typika service PDF among its permanent files [D2] | Assume same | Not compared | Not sized |
| Presanctified | Guide: variables and full text [D1] | Needs permission | Set days differ in detail [S10] | M |
| Royal Hours (Nativity, Great Friday) | Guide files [S11][D2] | Needs permission | Forefeast/Eve variants [S11] | M |
| Vesperal Liturgy | Guide (Holy Thursday seen [D2]) | Needs permission | Annunciation and Lent rules vary by year [S9] | M |
| Holy Week (Bridegroom, Passion Gospels, Lamentations, Burial Vespers) | Guide files, some PDF only [D2]; Antakya Press book [B2] | Needs permission | Own book and own schedule; revision announced for 2027 [B2] | **XL** |
| Pascha, Paschal Hours, Bright Week | Holy Week book [B2] | Needs permission | Rush service, Agape Vespers, Paschal Office [S9] | L |
| Kneeling Vespers | Not seen | UNCONFIRMED | UNCONFIRMED | S, text unknown |
| Memorial (Panikhida) | Camp service books [B5]; Guide: none seen | UNCONFIRMED | Days it is omitted [S9] | S, if licensed |
| Baptism and Chrismation | *Services of Initiation*, 2nd ed. [B3] | No permission statement; assume needed | Internal order UNCONFIRMED | S to M |
| Akathist of Thanksgiving | Not researched | n/a | n/a | Skip |

Sizes: S under about 200 lines with no new selection rules; M 200–800; L 800–2,000; XL a new subsystem. The list of services is `server-lib/search/service-catalog.js`.

## 1. Sources

**Online Liturgical Guide (AOCANA)** [D1][D2]
- The Department of Liturgics says it covers Great Vespers, Orthros and Liturgy variables for every Sunday, great feast and parish patron, plus Presanctified variables in Lent, the full Presanctified text and Great Compline [D1]. This answers PLAN's question: it is not Liturgy only.
- Also seen on sampled dates: Litia/Artoklasia, abbreviated rubrics, Holy Week files, Pascha evening Vespers [D2].
- PDF and RTF, English and English/Arabic. RTF is the easier one to parse. Some Holy Week files are PDF only and numbered rather than dated.
- **Horizon:** on 2026-12-14 the calendar marked dates only through 12-20.
- **Archive:** the date index starts in 2018. Completeness UNCONFIRMED.
- Permanent files include a Readers Orthros, Readers Vespers and a Typika service, and this year's Nativity and next year's Theophany instructions are posted (seen 2026-12-14, not read) [D2].
- Missing texts can be requested on two weeks' notice from the editor [D1].
- Its website calls an undocumented data address. One third-party repository reads it with a credential lifted from the site's JavaScript [G1]. **Do not use that route**; ask for a feed.

**Other sources, none a substitute**
- Sacred Music Library: sheet music by book and service, no licence stated [D3].
- AGES / Digital Chant Stand is now run by the Greek Orthodox Archdiocese: parish copying is allowed, other uses need written permission, website reuse is not addressed, and no Antiochian edition was found [A1]. It is Greek usage. `agesinitiatives.org` now redirects to an unrelated domain; do not link it.
- Antiochian House of Studies (AHOS) has some dated service pages (snippet). No parish site was found that is an independent source of weekly texts.
- No openly licensed Antiochian corpus was found.

## 2. Fixed texts

| Book | Holder | Note |
|---|---|---|
| Liturgikon, 4th ed. (2021) [B1] | Antakya Press (snippet) | The book's own notice UNCONFIRMED |
| Divine Liturgy pew book 2024; English/Arabic 2025 | Archdiocese | Likely the best match for what a parish sings |
| Holy Week and Pascha, 3rd ed. [B2] | Antakya Press (snippet) | Revision planned for 2027 |
| Hieratikon A (Najim and O'Grady) [B4] | AHOS | New translation |
| *Services of Initiation* [B3] | AHOS | Whether parishes use it is UNCONFIRMED |
| Hapgood *Service Book* | Publisher not stated | Largely superseded (snippet). The early editions are probably public domain by age; later printings may not be |
| Nassar, *Divine Prayers and Services*; red and Kazan books | UNCONFIRMED | Still cited in current Vespers and Orthros rubrics |

No current standalone Antiochian Orthros or Vespers book was confirmed. Movable and Menaion texts in the Guide draw on HTM; fixed texts are the Archdiocese's own line.

**How far from our base:** not measured. It would need a licensed book in hand and a key-by-key comparison with `fixed-texts/liturgy-fixed.json`.

**What the existing overlays cover: nothing.** `fixed-texts/translations/antiochian/liturgy-fixed.json` and `.../antiochian-aocana/liturgy-fixed.json` hold only a `_note` key. There are no Vespers or Matins files at all. `server-lib/overlays/churches.js` is right to list the church as coming.

## 3. Structural differences

The written typikon [S1] and the published parish sheets disagree in places. **Ask which one a parish follows**, and treat sheet observations as examples: few were sampled. [S1] is an Antiochian-adapted English rendering of the Arabic Violakis typikon, hosted by a third party.

### Divine Liturgy
| Difference | Confidence | Cite | Our code |
|---|---|---|---|
| Ordinary Sunday antiphons are refrains only; Third Antiphon is the resurrectional troparion; no Beatitudes | Observed at one parish (12-13 demo). **Conflicts with the written typikon**, which prescribes Typika psalms and Beatitudes every Sunday. No ordinary-Sunday sheet printing antiphons was read | `NOTES.md`; [S1] | `assemblers/liturgy-parts/antiphons.js:35,70,103` |
| Weekday and Saturday: psalm verses with refrains, no Beatitudes | Two sheets | [S7][S8] | same |
| Troparia order: Resurrection, feast, saint, temple patron, then **one** kontakion | Three sheets and typikon | [S6][S1] | We chain several kontakia |
| Seasonal kontakion follows its own date table, not the tone | Typikon, one sheet | [S1][S6] | New table needed |
| Sunday with a great saint: saint's Epistle, Sunday's Gospel; some ranks take both readings; one communion hymn | Typikon, one sheet | [S1][S6] | Our two-set pairing differs |
| Some litanies usually omitted | Parish booklet only | [S7] | `litanies.faithful` knob exists |
| Commemorations name the Metropolitan and local bishop | Parish booklet | [S7] | Needs parish data |

### Great and Daily Vespers
- Kathisma 1 is prescribed on Saturdays [S1]; the sheet read goes from the Great Litany straight to Lord I Call [S3]. We already have `vespers.omitReadKathisma` (`assemblers/vespers-parts/kathisma.js:52`).
- Sunday Lord I Call is 10 stichera; the split between Resurrection and saint depends on the saint's rank [S1][S3].
- Aposticha end with a Theotokion in the tone of the saint's Glory [S1][S3].
- Daily Vespers: 6 stichera; the Octoechos drops out when the saint has enough [S1][S5]. No Kathisma printed [S5].

### Orthros
Our Matins already puts the Sunday Gospel before Psalm 50 and the canon (`assemblers/matins.js:363,411,464`), and so does the Antiochian sheet [S4][S1]. **That is not a gap.** Greek practice differs from both [S1].
- No Psalter kathismata printed; poetic kathismata only [S4] (we emit readings, `matins.js:223`).
- No canon troparia printed, only the seasonal katavasiae, though the typikon prescribes canons [S4][S1].
- Praises 8, Resurrection 4 and saint 4 [S4].
- The sheet ends after the troparion that follows the Great Doxology, with no closing litanies or dismissal [S4]. That it runs into the Liturgy is an inference.
- That troparion alternates by tone block (1–4 and 5–8) [S1]. Ours alternates odd and even tones (`matins.js:576-582`).

### Lent, Holy Week, Pascha, other services
- Presanctified days and Lord I Call counts [S10]; services anticipated the evening before [S9]; Pascha is Midnight Office, Rush, Orthros and Liturgy unbroken, with Agape Vespers that afternoon [S9]. The order inside the Rush service is UNCONFIRMED.
- Royal Hours texts depend on whether they fall on the Forefeast or the Eve [S11].
- Fixed calendar is New (Revised Julian) [S1], which our `new` style already covers.

**Not confirmed:** the content of this year's Nativity and Theophany instructions, Litia and Artoklasia internals, and how far parishes follow the abbreviations above.

## 4. Licensing

| Source | Holder | Terms | May we display it? |
|---|---|---|---|
| Guide variables (Vespers, Orthros, Liturgy, rubrics, Royal Hours PDFs checked) | HTM for portions of the Menaion, Horologion, Pentecostarion, Octoechos, Triodion and Psalter; Archdiocese for the rest | The notice says the Archdiocese uses HTM's works with permission, and that beyond one personal printed copy nothing may be reproduced without HTM's "prior written authorization" [R1] | **No, not without written permission** |
| HTM generally | HTM | Bars reproduction, upload, display and derivative works [H1]. HTM has litigated online posting and won on appeal in 2012 (snippet) | No |
| Archdiocese site and books | Archdiocese / Antakya Press | Footer copyright; no terms of use found. One parish-texts PDF says all rights reserved | Ask |
| AHOS books | AHOS / translators | No statement on the pages read | Ask |
| AGES / Chant Stand | GOA and translators | Parish use only [A1] | Ask |
| Sheet music | Composers and arrangers | None stated | Ask; not needed for text |

- Nothing found says the Archdiocese's HTM permission extends to anyone else.
- A converter's output is a copy too. The request should cover **storing and converting**, not only display.
- **The 12-12 demo's env vars:** `docs/next-round-prompt.md:187` records that the texts are still served on production until the env bundle and `JURISDICTION_PREVIEW_TOKEN` are deleted. (GL-057 removed the code that read both.) Not checked today. The token is not secret. **Delete both on production and staging now.**
- **Also worth a look:** `fixed-texts/translations/htm-boston/vespers-fixed.json` is in the public repo with four entries labelled as HTM's translation. Their origin and permission were not checked.

## 5. Architecture

### What the demo does
`server-lib/overlays/jurisdiction-propers.js` runs **after** OCA assembly and replaces whole sections of one date from one JSON file. Only `server-lib/routes/api-liturgy.js:395-408` calls it.

Its limits:
- A section the OCA render does not have is skipped. It cannot add or reorder sections.
- Everything not replaced stays OCA, chosen by OCA rules.
- The server-rendered service page (`server-lib/routes/service-page.js`) never applies it. It renders Vespers only, so this matters from Phase 2 on.
- The Parish Book path (`server-lib/parish-book/service-source.js:49`) does not pass `preview`, so env-var texts would not reach it.
- `keep` refers to base block ids, so an OCA change can break a file. The report lists missing keeps, but nothing fails.

### Does it extend?
- **Liturgy: yes.** Good enough for Sunday.
- **Vespers: yes, with work.** The outline matches. Call the same hook from `api-service.js` (and `api-vigil.js` if ever wanted). Because a section is replaced whole, a different sticheron count needs no rule: the file carries it, psalm verses included.
- **Orthros: partly.** Omitted sections can be dropped: an empty list for a section deletes it (`applyJurisdictionPropers`), though no test covers that. The alternation rule and the closing need either complete sections in every file or a jurisdiction switch in `assemblers/matins.js`.
- **A separate assembler and typikon engine: only for "any date".** That needs a licensed corpus of the whole Octoechos, Menaion, Triodion and Pentecostarion plus Antiochian selection rules beside `calendar/` and `server-lib/sources/` (about 11,000 lines of OCA logic with `for-date.js`). XL, and pointless without the corpus.
- **New structure files would do nothing.** No code loads `service-structure/*.json`; the order of a service lives in `assemblers/`.

### Where the text can live
- Not `storage/oca.db` or `fixed-texts/`: both are committed to a public repo. The overlay loader reads only `fixed-texts/translations/` (`server-lib/overlays/manifest.js:9,40`), so licensed **fixed** texts need a second, untracked directory.
- Not an env var for long. The Liturgy demo is about 5 KB per date after compression, and Linux caps one variable at 128 KiB (Railway's own cap UNCONFIRMED), so a few dozen Liturgy dates at most, and far fewer with Vespers and Orthros.
- So: a mounted volume or private object store, loaded at run time. A real decision, since parish-admin saves already do not survive a deploy.

### Pieces and sizes
| Piece | Files | Size |
|---|---|---|
| Converter, Guide RTF to `sections` JSON, output outside git | new `scripts/`, synthetic fixtures | M |
| Private storage and loader | `jurisdiction-propers.js`, `server.js` / boot, deploy config | M |
| Untracked fixed-text directory | `server-lib/overlays/manifest.js`, `cascade.js` | S |
| Apply beyond the Liturgy | `service-page.js`, `api-service.js`, `api-matins.js` | S–M |
| Antiochian fixed Liturgy text | private overlay; keys in `liturgy-fixed.json` | M, mostly careful typing and checking |
| Position assertions for the structure rules | `test/contracts/` | S |
| Turn the church on | `server-lib/overlays/churches.js`, `public/scripts/app.js`, `church-list` test | S |
| Vespers hook | `api-service.js`, converter | M |
| Orthros | converter, `assemblers/matins.js` | L |
| Full engine | new calendar rules, sources, corpus | XL |

A weekly pipeline is also a weekly duty: someone converts and checks the files before each Sunday, or a scheduled job does and someone checks its report.

## Phased plan

**Phase 0: no code.**
1. Delete the two Railway variables.
2. Send one written request (Ryan sends it) to HTM (copyright@htmp.org [H2]), copying the Archdiocese's Liturgics chairman and Guide editor [D1]. Ask for: display on a public site; storing and converting the files; which books; attribution wording; whether an official feed exists.
3. Ask one parish: which books, which antiphons on an ordinary Sunday, whether they follow the sheets or the typikon, and which service they would use first.

**Stop here if the answer is no or silence.** A non-licensed fallback (Antiochian order over our OCA wording) is possible, but the words would not match what the parish sings; not recommended.

**Phase 1: Sunday and great-feast Liturgy.** Converter, private storage, antiphons, alleluia, communion hymn, hierarchs, contract tests. This is what a parish can use first.

**Phase 2: Saturday Great Vespers.** Same pipeline, one more route.

**Phase 3: Sunday Orthros.** Likely high value, since it precedes the Liturgy, but the largest of the three.

**Phase 4: Baptism and memorial.** Fixed text only, no weekly duty, if AHOS and the Archdiocese permit. Could move earlier.

**Phase 5: Presanctified, Royal Hours, Vesperal Liturgy.** Holy Week and Pascha after the announced 2027 book revision, if at all.

Code for Phase 1 could be written against synthetic fixtures before permission arrives, but it has no use if the answer is no. Wait.

## Questions only Ryan or the Archdiocese can answer

**Ryan**
1. Are the two Railway variables deleted?
2. Will you send the permission request, and under what name?
3. Which parish is this for? Is there one person there who will check output each week?
4. Sunday Liturgy only, or is Vespers or Orthros the real need?
5. Who runs the weekly conversion, and will you pay for private storage?
6. Keep the local demo file while permission is pending? HTM's notice allows one printed copy, which a converted JSON file is not obviously within.

**HTM and the Archdiocese**
7. May a free third-party website display these texts? Publicly, or only to named parishes?
8. May we store and convert the files?
9. Is there an official feed or earlier delivery than about a week?
10. Which fixed-text books may we use, the Liturgikon, the pew book, or neither?
11. On an ordinary Sunday, what are the appointed antiphons?

## Sources

- [D1] Department of Liturgics: https://www.antiochian.org/dashboard?name=Liturgics
- [D2] Online Liturgical Guide: https://www.antiochian.org/liturgicday
- [D3] https://www.antiochian.org/sacred-music-library
- [A1] https://dcs.goarch.org/goa/dcs/and/about_app.html
- [G1] https://github.com/danielgarthur/antiochian-digital-chant-stand
- [H1] https://htmp.org/copyright-terms-of-use.html
- [H2] https://htmp.org/contact-us.html
- [R1] The copyright notice printed in the Guide's service PDFs, e.g. [S4], [S5]
- [B1] https://store.antiochianvillage.org/Liturgikon-4th-Edition.html
- [B2] Antiochian Village store and its FAQ (Holy Week book; publisher from a search snippet): https://store.antiochianvillage.org/
- [B3] https://ahos.edu/the-services-of-initiation-a-new-book-release-by-antiochian-house-of-studies/
- [B4] https://ahos.edu/new-release-hieratikon-a-the-divine-liturgy-of-st-john-chrysostom-with-complete-services-and-appendices/
- [B5] https://avcamp.org/liturgical-resources/service-books/
- [S1] https://almoutran.com/wp-content/uploads/2011/04/typikon.pdf
- [S3] https://antiochianprodsa.blob.core.windows.net/servicetexts/July%2005%202020%20Abbr.pdf
- [S4] https://antiochianprodsa.blob.core.windows.net/servicetexts/Nov%2009%202025%20ORTHROS.pdf
- [S5] https://antiochianprodsa.blob.core.windows.net/servicetexts/Sep%2004%202024%20VESP.pdf
- [S6] https://antiochianprodsa.blob.core.windows.net/servicetexts/June%2019%202022%20Bilingual%20READ.pdf, https://antiochianprodsa.blob.core.windows.net/servicetexts/Nov%2016%202025%20Bilingual%20READ.pdf, https://antiochianprodsa.blob.core.windows.net/servicetexts/Dec%2028%202025%20Bilingual%20READ.pdf
- [S7] https://orthodoxkansas.org/Service_Texts/2026-10-24-Liturgy.pdf
- [S8] https://ahos.edu/sep-04-thur-divine-liturgy/
- [S9] https://antiochianprodsa.blob.core.windows.net/liturgicalinstructions/Liturgical%20Instructions%20Spring%202025.pdf
- [S10] https://antiochianprodsa.blob.core.windows.net/liturgicalinstructions/Presanctified%20Liturgy.pdf
- [S11] https://antiochianprodsa.blob.core.windows.net/servicetexts/1%20Nativity%20Bilingual%20Royal%20Hours%20BOTH.pdf
