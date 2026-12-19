# Feature: attribution notice and provenance for licensed texts

**Status:** built 2026-12-18 (GL-067). Wording is a PLACEHOLDER.
**Contract test:** `test/contracts/attribution-notice.test.js`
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
(`server-lib/overlays/attribution.js`). Only `antiochian` is listed.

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
   `/api/liturgy`, returns `attribution: [{ jurisdiction, notice,
   placeholder, sources }]` when any block is stamped, and no `attribution`
   key otherwise. `/api/choir-prep` passes each service's through.
3. **The surfaces.** `renderBlocks(blocks, { attribution })`
   (`public/scripts/renderer.js`) prints the notice after the service's last
   section, as its own `.svc-sec.attribution-sec`:
   - the app page (`app.js`: services, Panikhida, Baptism, choir prep);
   - the booklet (`booklet.html`; paginated like any section, so it prints);
   - the Parish Book: the insert (`/api/parish-book/insert` judges from the
     blocks the insert prints) and the book (`/api/parish-book/book` judges
     from the frozen book's blocks);
   - the server-rendered sheet (`format=html`, `render/service-page.js`).

The "texts picker" (the parish sheet) has no per-section labels and lists the
Antiochian Archdiocese as Coming. The per-section label a reader can see is
the dev-mode source tag on each section heading (`renderer.js`), which shows
the block's `provenance`: for a swapped section, the Guide file, not OCA.
When the church turns on (GL-070), its blurb should name its sources.

## Changing the wording

Edit `notice` in `NOTICES.antiochian` and set `placeholder: false`. INV-6
fails if the wording is copied anywhere else.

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
- **INV-5** The `format=html` sheet prints the notice after the service.
- **INV-6** The wording appears in one source file.
- **INV-7** (browser) The notice is on the app page, the booklet, the Parish
  Book insert and the book, after the last section, printed once.

Falsified 2026-12-18: removing `stampPropers` fails INV-1/2/4/7a-c; removing
`stampLicensedFixed` fails INV-2/3/4; removing the insert's attribution fails
INV-4/7c; dropping the `attribution` option at the app, booklet, insert or
book call site fails INV-7a, 7b, 7c, 7d respectively.

## Keep in sync

- `server-lib/overlays/attribution.js`: the wording and the labels
- `server-lib/overlays/jurisdiction-propers.js`: the `<jurisdiction>-propers`
  source tag `stampPropers` keys on
- a new route that renders fixed text calls `tagBlocksWithOverlay` and returns
  `...attributionField(blocks)`
