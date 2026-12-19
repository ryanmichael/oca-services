# Feature: attribution notice and provenance for licensed texts

**Status:** built 2026-12-18 (GL-067). Wording is the grantors' own, footnote
once per document since 2026-12-19 (GL-122).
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

Falsified 2026-12-18: removing `stampPropers` fails INV-1/2/4/7a-c; removing
`stampLicensedFixed` fails INV-2/3/4; removing the insert's attribution fails
INV-4/7c; dropping the `attribution` option at the app, booklet, insert or
book call site fails INV-7a, 7b, 7c, 7d respectively.

Falsified 2026-12-19 (GL-122): one footnote per service array fails INV-7e/9;
one character of the wording changed in `renderer.js` only fails INV-7a-e/9;
the footnote wrapped as a `.svc-sec` fails INV-7a-e/9; `placeholder: true`
restored fails INV-6; the paginator's footnote branch removed fails
INV-7b-d; the sheet printing it twice fails INV-5.

## Keep in sync

- `server-lib/overlays/attribution.js`: the wording and the labels
- `server-lib/overlays/jurisdiction-propers.js`: the `<jurisdiction>-propers`
  source tag `stampPropers` keys on
- a new route that renders fixed text calls `tagBlocksWithOverlay` and returns
  `...attributionField(blocks)`
