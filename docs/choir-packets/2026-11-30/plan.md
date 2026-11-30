# Week of 2026-11-30: ingest and update plan

Source: Connie's "St John Choir Email Blast 11/30" (Mon 11-30) and the Google
Site "This Week @ St. John's". All three Drive files were readable (`%PDF`), so
nothing had to be requested from her.

## Services this week (parish: St John of Damascus, Tyler)

| When | Service | Sheet | Our route | Content day |
|---|---|---|---|---|
| Wed 12-02 eve | Daily Vespers | `daily-vespers-2026-12-02.pdf` (8 pp) | `/api/service?date=2026-12-02` | 12-03 Prophet Zephaniah |
| **Thu 12-03, 6pm** | **Great Vespers w/ Litya (PATRONAL)** | `great-vespers-2026-12-03.pdf` (7 pp) | `/api/service?date=2026-12-03` | 12-04 St John of Damascus |
| **Fri 12-04, 9am** | **Festal Liturgy (PATRONAL)** | `liturgy-2026-12-04.pdf` (6 pp) | `/api/liturgy?date=2026-12-04` | 12-04 |

No weekend sheets were sent, so Sat 12-05 GV and Sun 12-06 Liturgy (St Nicholas)
are not covered by this blast.

## Intake status: DONE

- Packet filed at `docs/choir-packets/2026-11-30/` (manifest, OCR sidecars, `body.md`, index rebuilt)
- The mapping is correct. The DV is the civil evening and matches the body's "Wednesday's Daily Vespers".
- Renamed on intake: `12.03 GV wLitya …` became `12.03 Great Vespers wLitya …`, because the parser does not know "GV".
- Verify: `vigil-trap` and `missing-special` on 12-03. We serve an **All-Night Vigil**; the parish sings **Great Vespers with Litya** and no Matins.

## Findings from the first pass (OCR index plus our live render). Not yet a full review.

### The root cause: we do not treat the patronal feast as the feast

For Tyler on 12-04 we rank **Glorification of Priestmartyr Alexander Hotovitzky** as
principal, then Barbara, with St John third. The patron-of-temple feature
(`features/patron-of-temple.md`, INV-1..5) only shapes **Sunday** troparia and kontakia.
It never makes the patron the principal on **his own day**. Everything below follows from that.

### Great Vespers 12-03: HIGH, sung Thursday

| Section | Connie's sheet | We render |
|---|---|---|
| Lord I Call | all St John, Tone 8 ("O most wise father John…") | 5 Barbara (t2) + 3 St John (t8, a *different translation*: "What shall we call thee") |
| Glory | St John, Tone 6 ("Preserving within thee the original image…") | Barbara, Tone 6 |
| Litya | 3 St John stichera, Tone 2 ("Thou didst distribute thy wealth…") | **no stichera at all**, only the litany |
| Aposticha | St John's own, Tone 1, with verses "Precious in the sight…" / "Blessed is the man…"; Glory Tone 6 "O ven'rable father, report of thy corrections" | Octoechos Cross/martyr hymns + Barbara, labelled Hotovitzky; stavrotheotokion |
| Troparion | St John, Tone 3 "Thou wast a holy instrument" (Greek chant) | Hotovitzky ×3 |
| Prokeimenon | (not on sheet) | Thursday daily, Tone 6: correct |
| OT readings | (not on sheet) | none rendered. A Litya feast usually has 3 paremias, so check the rank |

### Festal Liturgy 12-04: HIGH, sung Friday

| Section | Connie's sheet | We render |
|---|---|---|
| Troparia | St John, Tone 3 only | Hotovitzky (t6), then St John (t3) |
| Kontakion | St John, Tone 4 "Let us praise the hymnographer John" | **Hotovitzky only. St John's is missing.** |
| Prokeimenon | Tone 4 "God is wondrous in His saints" (Royster) | Friday daily, Tone 7 "Exalt ye the Lord" |
| Alleluia | Tone 1 (verses on a music page: read visually) | Friday daily, Tone 1 "Remember Thy congregation" |
| Koinonikon | "Rejoice in the Lord, O ye righteous" (Frøyshov) | Friday "Salvation is created" |
| At Communion | St John sticheron, Tone 6 "O most blessed God-bearer John" | Nativity-Fast seasonal communion hymns |

### Daily Vespers 12-02: LOW

The shape lines up: Zephaniah as principal, Tone 1 Octoechos LIC and Aposticha, troparion Tone 2, Wednesday dismissal theotokion. The words have not been compared yet.

## Plan

**Deadline:** promote to PROD by **Thu 12-03 midday** (GV at 6pm). DV needs Wed 12-02 midday.

1. **Full text review** (`/choir-packet-review 2026-11-30`). Read all 21 pages visually, using OCR only as an index. Order: GV, then Liturgy, then DV. This confirms the tables above word for word and reads the music-only pages (Alleluia verses, troparion and kontakion wording).
2. **Structural fix: the patron is principal on his own feast** (`/audit-driven-fix`). When the date is the parish patron's feast, the patron leads Vespers (LIC, Glory, Litya, Aposticha, Troparion) and Liturgy (troparion, kontakion, prokeimenon, alleluia, koinonikon). Add an INV-6 and a contract test to `features/patron-of-temple.md`. Render Tyler for the whole year before and after the change (standing rule).
3. **St John's texts in Connie's translation** (`/choir-correction`, Tyler text layer, per the "match Connie" rule). This covers the LIC, Glory, Litya stichera (likely absent from the DB entirely), Aposticha with its verses, and the Communion sticheron. Any stichera DB edit means rebuilding `raphaela-parish-build.js`, and the WAL must be checkpointed before commit.
4. **Liturgy propers for the patron** (`/liturgy-propers-wire`): prokeimenon Tone 4, Alleluia, and koinonikon "Rejoice in the Lord".
5. **Service flavour** (`/choir-correction`, rubric flag): Tyler 12-03 is Great Vespers with Litya, not an All-Night Vigil.
6. **Parser:** teach `choir-mail-parse.js` the "GV" abbreviation and add the filename to `test/choir-mail-parse.test.js`.
7. **Ship:** `test:contracts`, `npm run scorecard`, `choir:packet-diff`, then push to staging, verify the remote, and promote. Render the parish config before calling it done.

## Questions for Connie / Fr. Joshua

- Is Hotovitzky's glorification commemorated at all on 12-03/04, or is it dropped for the patron?
- Are there OT readings at Thursday's Great Vespers?
- Does the Greek-antiphon Liturgy (the seasonal layer, 11-29 → 3-14) apply to a weekday festal Liturgy?
- Will weekend sheets (Sat 12-05 / St Nicholas Sun 12-06) follow?
