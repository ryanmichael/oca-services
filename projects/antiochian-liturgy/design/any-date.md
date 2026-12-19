# Design note: Antiochian services for any date (GL-127)

2026-12-19. Decides GL-117's "how" (GO, Ryan 12-19). Splits GL-119 and GL-120.

## Decision

**No second engine and no second database.** The assembler that builds OCA services builds Antiochian ones. Its inputs change through three mechanisms the code already has, each proven on a parish:

| Input | Mechanism (exists today) | Antiochian use | Committed? |
|---|---|---|---|
| Rules (what is sung, in what order) | Overlay `manifest.json` `rubrics`, merged along `extends` (`project_overlay_rubrics`); knobs in `data/rubric-registry.json` | Antiochian knobs declared in `fixed-texts/translations/antiochian/manifest.json` | Yes: rules are not licensed text |
| Fixed text | Private fixed-text root (GL-058, `server-lib/overlays/private-root.js`) | Pew book, Liturgikon, Reader's templates | No: `local-sources/` and the volume |
| Variable text: Octoechos, Triodion, Pentecostarion, feast files, prokeimena | Variable-source overlay by path (`server-lib/sources/variable-source-overlay.js`, `octoechos-overlay.js`) | Same overlays, read from a **private** root with GL-058's layout | No |
| Variable text: Menaion rows in `oca.db` | Raphaela layer: entries addressed by position (commemoration, section, order), verified by the sha256 of the base row (`menaion-overrides.js`, Tyler since 09-2026) | An Antiochian layer file of the same shape, private | No |
| Calendar | Commemorations in `oca.db` + `calendar/` | Antiochian saints and ranks (GL-090) | Yes: names and ranks are facts |
| Readings | orthocal feed | Antiochian lectionary (GL-118) | References yes; scripture text: see Open questions |

Why not a new database (GL-119 as filed): `oca.db`'s unique keys omit `source` and no read filters on it (`research/code-survey.md`), so a second translation in it touches every read. The Raphaela path already substitutes a translation row by row, detaches rather than redirects when the base changes, and has been heard in church every week.

Why not a second engine: the OCA selection logic is about 21,900 lines. Antiochian practice keeps the same Typikon; the known differences are structural (one kontakion, no Psalter kathismata at Orthros, Praises 4+4, no read kathisma on Saturday evening, Litia placement) and already filed as knobs in Phases 1–3 (GL-062, GL-075, GL-081, GL-082). Any further difference must be found by the oracle (below), not guessed.

## How the layers are filled (GL-128)

Text comes from the Guide archive (about 8,570 files since 2018-02-17) through the converters (GL-060, GL-074, GL-080), then from HTM's books (GL-132).

A converted Guide file is one day's service in order. To turn it into layer entries, **align it with our own render of the same date and service**:

1. Render the date with the Antiochian rules and no Antiochian text (base text). Every variable block carries its **source address** (`src`, below).
2. Per section, pair the Guide's hymns with the render's slots: by order, tone, and the Glory / Now marks, as the Raphaela build does. Word overlap is only a tie-break: HTM and the OCA translate the same Greek in different words, so it is weaker here than between Raphaela and the OCA.
3. Each pair becomes an entry at the slot's address:
   - Octoechos / Triodion / Pentecostarion / feast file node: a sparse overlay key in the private variable-source root.
   - Menaion row: a layer entry (commemoration, section, order, sha256 of the base row).
4. The same address across years becomes one entry listing every source date. Different texts at one address are kept as **editions** (newest wins) and listed in the report, never merged silently.
5. A Guide hymn with no slot = **the Guide sings something we do not** (a rule difference, or a commemoration our calendar lacks). A slot with no Guide hymn = **a gap** (coverage, GL-129). Both are reported by address and count, never text.

Hymns the base has no row for (an Antiochian saint, a hymn the OCA does not appoint) need an `add` entry: attached to a commemoration and section, with an order. The Raphaela layer only replaces today, so the layer format gains `add` (Raphaela unchanged).

### Prerequisite: source addresses on blocks

Today a variable block carries `key` (`auto.<date>.lordICall.glory`), `commemorationId` and `provenance`, but not where its text came from. Alignment and the oracle both need it. Every variable block gains `src`:
- `{ kind: 'node', file: 'octoechos.json', path: ['tone3', 'saturday', 'vespers', 'lordICall', 2] }`, or
- `{ kind: 'row', table: 'stichera', commemoration, section, order }`.

It is metadata only: a year render with `src` stripped must be byte-identical.

## Precedence when serving

1. **A current Guide file for the date and service:** the propers swap applies on top, section by section, as today. The Guide wins.
2. **No file:** the engine render from the layers, `jurisdictionPropers.status = 'corpus'` (GL-131).
3. **A slot with no Antiochian text:** never filled silently with OCA text, because the project rule is one translation per service. A date and service is offered from the corpus **only when every variable slot has Antiochian text** and its service and season pass the oracle threshold. Otherwise it stays `no-file` and the response names the missing sections. Previews (dev, staging) may show the incomplete render with those sections flagged.

## The oracle (GL-130)

Every archived Guide date is a test whose answer the Archdiocese has already published. The engine renders that date **without that date's own file**, and the result is compared with the file slot by slot (by `src`).

**Leave-one-out:** the layers were filled from the same files, so a plain comparison would always match. Each entry lists its source dates. For date D, an entry whose only source is D counts as missing. The check is therefore "do the other years, plus the rules, reproduce D?"

Per slot the result is `match` (normalized text equal), `differs` (same hymn, another edition), `wrong-hymn` (the rules chose a different hymn: a rule ticket) or `missing` (a gap). The scorecard is per service and season, worst addresses first, in keys and counts only.

**Threshold for serving from the corpus** (GL-131): a service and season serves only at ≥ 98% `match` + `differs` and zero `wrong-hymn` over the last two archived years. Ryan can change the numbers; the rule of zero `wrong-hymn` should stay.

## Rules: from the oracle, one knob at a time

GL-120 stays the umbrella. Each `wrong-hymn` cluster in the scorecard becomes one ticket: a rubric knob in `data/rubric-registry.json` (OCA default unchanged; Antiochian value in the manifest), plus a position contract, plus the scorecard moving. No knob without an oracle finding or a cited rubric source. Candidates from research, to confirm or drop: Lord I Call split by rank, the kontakion table by season, troparia order with the patron, Matins alternation by tone block, readings pairing.

## Whole-order services (GL-093)

This note covers services the assembler builds. Services we do not build, or build in another order (Great Compline, Holy Unction, the Lamentations reorder), are GL-093's whole-order files. They read their fixed parts from the private fixed root and their variable parts from these same layers. GL-093's note is still due before Phase 5.

## Safety (unchanged rules)

- Private roots fail closed: a store file applies only when `JURISDICTION_PUBLIC` lists the jurisdiction (GL-057, GL-058). Local files apply in a dev checkout.
- Never log a private file's content. Reports and CI print addresses and counts only. Tests use synthetic fixtures in temp dirs; agents never fetch real files.
- Every block whose text came from a private layer is stamped for attribution; the document ends with one rights footnote (GL-122).
- Caches: merged overlays are cached until restart (as GL-058), so a deploy or restart picks up new files.

## Open questions

1. **Scripture text** (checked 12-19, GL-118): the Guide's **Gospel is the RSV** (three verses match it and no other translation), whose rights are the National Council of the Churches of Christ's, not the Archdiocese's or HTM's. The **Epistle** looks like the Archdiocese's own liturgical text (one sample). Until the Archdiocese confirms how it holds the RSV and whether that extends to us (or NCC grants it), GL-118 serves reading references only, never the text.
2. **Editions:** newest wins. Is that right when the Archdiocese corrects a text, then a later year reverts it? Report both; decide case by case.
3. **The 98% threshold** (above).

## Tickets

| Ticket | What | Waits for | Agent? |
|---|---|---|---|
| GL-119 (rescoped) | Private root for variable-source overlays (GL-058's layout and guards) | GL-058 merged | yes |
| GL-133 | Menaion layer: `menaion.textSource` names a layer file, committed or private; `add` entries; Raphaela byte-identical | — | yes |
| GL-134 | Source address `src` on every variable block (metadata only) | — | yes |
| GL-128 (rescoped) | Fill the layers by aligning converted Guide files with renders | GL-119, GL-133, GL-134, converters | yes, synthetic; Claude runs it on the archive |
| GL-129 | Coverage report | GL-128 | yes |
| GL-130 (rescoped) | Oracle with leave-one-out, by `src` | GL-128, GL-134 | yes |
| GL-131 (rescoped) | Serve from the corpus only when complete and over threshold | GL-130 | yes |
| GL-120 | Umbrella: one rule ticket per `wrong-hymn` cluster | first oracle run | per finding |
