# Feature: attribution notice and provenance for licensed texts

**Status:** built 2026-12-18 (GL-067). Wording is the grantors' own, footnote
once per document since 2026-12-19 (GL-122). HTM's texts on the OCA side
carry it since 2026-12-21 (GL-123).
**Contract tests:** `test/contracts/attribution-notice.test.js`,
`test/contracts/htm-granted-sources.test.js` (GL-123)
**Code:** `server-lib/overlays/attribution.js` (the one place for the wording)

## Why

The Antiochian Archdiocese and Holy Transfiguration Monastery let us show
their service texts on condition that we do not monetize (GL-032). Until this
feature, a section swapped in from an Antiochian propers file had no
`provenance`, so `/api/liturgy` fell back to `'OCA'`. The Guide's text, much
of it HTM's translation, was credited to the OCA, and no surface said whose
texts they were.

## What it does

A jurisdiction whose texts we show by permission is listed in `NOTICES`
(`server-lib/overlays/attribution.js`). Only `antiochian` is listed. Its
notice is the 12-19 grant's, which covers Holy Transfiguration Monastery's
texts too: see "Texts the grant covers on the OCA side" below.

1. **Provenance, per block.** Each block carrying a licensed text gets
   `attribution: '<jurisdiction>'` and a `provenance` naming its source:
   - **propers** (the Guide's date file, swapped in by
     `jurisdiction-propers.js`): the file's `_source`, or an entry's own
     `_source` when it names a second document (`stampPropers`, called by
     `applyServicePropers`, the propers hook every service route runs before
     its `'OCA'` fallback, GL-072).
   - **fixed text** introduced by the jurisdiction's overlays, committed or
     private root (GL-058), i.e. the pew book: `'Antiochian pew book'`
     (`stampLicensedFixed`, called from `tagBlocksWithOverlay`, so every route
     that tags overlay text gets it). Only the deepest non-parish overlay of
     the jurisdiction counts: a parish's own wording on top is the parish's.
2. **The notice, per response.** Every route that tags overlay text, plus
   `/api/liturgy`, returns `attribution: [{ jurisdiction, notice, sources }]`
   when any block is stamped, and no `attribution` key otherwise.
   `/api/choir-prep` passes each service's through.
3. **The surfaces: ONE footnote per document.** `renderBlocks(blocks,
   { attribution })` (`public/scripts/renderer.js`) prints the notice once,
   after the document's last service, as a footnote
   (`footer.attribution-footnote`: small type under a short rule). It is not
   a section: no `.svc-sec`, no heading, and no section carries a notice of
   its own. Given several services' arrays (choir prep), it prints one
   notice per jurisdiction, at the end. The surfaces:
   - the app page (`app.js`: services, Panikhida, Baptism, choir prep);
   - the booklet (`booklet.html`; the paginator, `booklet.js`, takes the
     footnote as one item after the last section, so it prints);
   - the Parish Book: the insert (`/api/parish-book/insert` judges from the
     blocks the insert prints) and the book (`/api/parish-book/book` judges
     from the frozen book's blocks);
   - the server-rendered sheet (`format=html`, `render/service-page.js`,
     via `attributionHtml`).

## Texts the grant covers on the OCA side (GL-123)

GL-054 found five HTM translations committed and served on the OCA side
before the grant (`projects/antiochian-liturgy/research/repo-licence-audit.md`)
and ruled KEEP, with the footnote. `GRANTED_SOURCES` in
`server-lib/overlays/attribution.js` lists each **by its source label, never by
its wording** (HTM's "Blessed is the Man" is word for word Jordanville's):

| Source | Label kind | Where it is detected |
|---|---|---|
| Sunday Beatitudes, `variable-sources/octoechos.json` (`source: htm-octoechos-sunday-beatitudes`) and the copies in `variable-sources/calendar/*.json` | `label` | the block's `_source`/`source`, else the nearest labelled node on its `src` address (the label sits on the set, not each hymn) |
| `MENAION_HYMN_OVERRIDES['Synaxis of All Saints']` (`_source: 'HTM-Boston'`), `server-lib/sources/liturgy-from-orthocal.js` | `label` | the block's `_source` |
| `fixed-texts/variant-library/pre-communion-prayer.json` variant `htm` | `variant` | a parish overlay in the render's chain was built from that pick (`variantPicks` on the in-memory overlay, recorded by `buildParishOverlay`) and nothing above it replaced the slot |
| `fixed-texts/variant-library/blessed-is-the-man.json` variant `htm-boston` | `variant` | as above (Tyler picks it: every Tyler Great Vespers with Kathisma I) |
| `fixed-texts/translations/htm-boston/` (committed or private root) | `overlay` | the overlay is in the render's chain |

They are credited under the grant's notice (`attribution: 'antiochian'`), so a
render carrying both the Guide's text and one of these prints ONE footnote.
For `variant` and `overlay` the label says which text is HTM's; its blocks
are then found by its strings, minus any string a base fixed-text file
already holds ("Alleluia", "Glory to the Father…"), in both registers, and
paragraph by paragraph (the pre-Communion prayer prints one block per
paragraph). `stampGrantedFixed` runs from `applyServicePropers` (every service
route; Vespers tags no overlay text) and from `tagBlocksWithOverlay`.
`stampGrantedLabels` runs when the notice is computed (`attributionFor`).

A granted block's `provenance` is left as it was (the Synaxis hymns still read
`OCA`): the provenance ratchet (`scripts/provenance-sweep.js`) fails a service
whose claimed labels leave the parish's books. The notice's `sources` names
the credit (`Holy Transfiguration Monastery`) and never lists `OCA`.

Where it shows (year diff 2026-2027, every date-kind route, base and Tyler,
JSON and `format=html`, 2026-12-21): Liturgy on 86 Sundays (all but Palm
Sunday through Pentecost), base and Tyler; Typika on All Saints Sunday; Tyler
Vespers on 123 evenings (every Saturday but Lazarus and Holy Saturday, plus
Friday evenings that sing Kathisma I); Tyler Vigil on 10. Nothing else
changed.

**Not credited, pending a ruling (GL-138):** the scan also finds HTM labels on
the base Beatitudes verses (`fixed-texts/liturgy-fixed.json`, printed at every
base Liturgy), the Typika refrains (`fixed-texts/typika-fixed.json`) and the
`septuagint` variants of `lic-psalm-140/141`. The test lists them as PENDING.
Four Pentecostarion Sundays (2026-05-17/24, 2027-06-06/13) print Beatitudes
labelled `stSergius-pentecostarion` whose words are HTM's; by label they are
not credited.

The "texts picker" (the parish sheet) has no per-section labels and lists the
Antiochian Archdiocese as Coming. The per-section label a reader can see is
the dev-mode source tag on each section heading (`renderer.js`), which shows
the block's `provenance`: for a swapped section, the Guide file, not OCA.
When the church turns on (GL-070), its blurb should name its sources.

## The wording

`notice` in `NOTICES.antiochian` is the grantors' own wording, as Ryan
recorded it from the 12-19 grant (Archdiocese and HTM, whole library, any
date; `projects/antiochian-liturgy/NOTES.md`), word for word:

> All rights and permissions owned by Antiochian Orthodox Christian
> Archdiocese of North America and of Holy Transfiguration Monastery.

Changing it is a one-line edit to `notice`. Tests import the constant; INV-6
fails if the wording is copied into another source file, and every surface
test compares the printed text to it character for character.

The Guide file's own copyright line (`_notice` in a converted file) is NOT
printed: it limits reproduction to one personal copy, which would contradict
the booklet. The grant's wording replaces it.

## Invariants (tested)

- **INV-1** A swapped section sits where the base one sat; each block is
  credited to its document, never `'OCA'`.
- **INV-2** One notice per jurisdiction, from the one constant; the OCA render
  of the same date carries none.
- **INV-3** Pew-book text is credited `'Antiochian pew book'`; a parish layer
  above it is not stamped.
- **INV-4** The Parish Book insert and book carry the notice exactly when they
  print licensed text.
- **INV-5** The `format=html` sheet prints the notice once, verbatim, as a
  footnote after the service.
- **INV-6** The wording appears in one source file; no `placeholder` in the
  constant, the response or the attribution code.
- **INV-7** (browser) Once per document: one footnote, verbatim, after the
  last service and inside no section, on the app page, the booklet (and its
  printed sheets), the Parish Book insert and the book, and a choir-prep page
  holding two services that both carry licensed text.
- **INV-8** No section carries a notice of its own (no block's text holds it).
- **INV-9** (no browser) The renderer, handed two services' arrays, prints
  the wording verbatim once, as a footnote, after the last service.

GL-123 (`htm-granted-sources.test.js`):

- **PROV-1** Every HTM-labelled source in the repo (label fields of
  variable-source and fixed-text JSON, translation overlay directories,
  `source:`/`_source:` literals in server code, the DB's source columns) is
  in `GRANTED_SOURCES` or in the test's PENDING list with a ticket. The scan
  is the test's own. **PROV-2** No stale entries.
- **HTM-1..6** The Octoechos Beatitudes (base, Tyler, the calendar copies),
  All Saints, the two variants when picked (Jordanville's identical words are
  not credited), the `htm-boston` overlay, a render with both Antiochian and
  HTM text (one footnote), and the `format=html` sheet.

Since GL-123 the two Sundays of `attribution-notice.test.js` carry the HTM
credit in their base render; its "no notice" controls compare the notice's
sources other than HTM's, and a weekday with no licensed text (2027-01-13)
checks that no notice prints at all.

Falsified 2026-12-18: removing `stampPropers` fails INV-1/2/4/7a-c; removing
`stampLicensedFixed` fails INV-2/3/4; removing the insert's attribution fails
INV-4/7c; dropping the `attribution` option at the app, booklet, insert or
book call site fails INV-7a, 7b, 7c, 7d respectively.

Falsified 2026-12-19 (GL-122): one footnote per service array fails INV-7e/9;
one character of the wording changed in `renderer.js` only fails INV-7a-e/9;
the footnote wrapped as a `.svc-sec` fails INV-7a-e/9; `placeholder: true`
restored fails INV-6; the paginator's footnote branch removed fails
INV-7b-d; the sheet printing it twice fails INV-5.

Falsified 2026-12-21 (GL-123): dropping each of the five `GRANTED_SOURCES`
entries in turn fails PROV-1 and that source's HTM test; a new
`_source: 'HTM …'` in a calendar file fails PROV-1; crediting a variant by
its key instead of its picked id fails HTM-3 (Jordanville credited).

## Keep in sync

- `server-lib/overlays/attribution.js`: the wording and the labels
- `server-lib/overlays/jurisdiction-propers.js`: the `<jurisdiction>-propers`
  source tag `stampPropers` keys on
- a new route that renders fixed text calls `tagBlocksWithOverlay` and returns
  `...attributionField(blocks)`
- a new HTM (or other granted) source: add it to `GRANTED_SOURCES`, or the
  GL-123 test fails; `server-lib/parishes/index.js` must keep recording
  `variantPicks` for the variant kind to work
