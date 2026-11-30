# Feature: Parish switcher

**Status:** on staging 2026-11-29; not yet promoted to production
**Contract test:** `test/contracts/parish-switcher.test.js`
**Last verified:** 2026-11-29, npm test + e2e + test:contracts green
**Design record:** `front-end/mockups/version-placement/` (options A–D, mocked on the live app; the user chose A + D)

## Purpose

The parish a visitor prays with changes every service, the week list, the
hierarchs named in the litanies and the printed booklet. It used to be a
"Version:" link inside one service's reader, beside "Type: Standard", and two
taps deep on a phone. It now lives in the app's frame:

- **A. Header switcher.** "GLADSOME LIGHT | St. John of Damascus *Tyler, TX* ⌄"
  on every screen (a second header line on phones). Clicking it opens the parish
  sheet. Without a parish it names the jurisdiction ("Orthodox Church in
  America").
- **D. Entry path.** A parish link, `/p/<slug>`, chooses the parish. A first
  visit with nothing chosen is asked once, "Where do you worship?".

Jurisdictions and translation traditions are a separate, expert choice: the
sheet's "Other jurisdictions & translations" link and Settings → Translation.
**Type** (Standard / Hierarchical) is per-service and stays in the reader.

## Interface

| Surface | What |
|---|---|
| `GET /p/<slug>` | 302 → `/?parish=<id>`; unknown slug → `/`. `<slug>` = parish id or a short name in `SHORT_LINKS` (`server-lib/parishes/links.js`), e.g. `/p/tyler`. |
| `?parish=<id>` | Saved as the visitor's choice (`localStorage.translation`), marks the welcome answered, then stripped from the address. |
| `?translation=<id>` | Unchanged: a non-persisting pin (the parish-admin preview iframe). |
| `localStorage.parishAsked` | Set by any pick or any exit from the welcome. |
| `localStorage.welcomeUnderAutomation` | Test opt-in: the welcome is skipped under `navigator.webdriver` otherwise. |
| `/api/translations` | Parish entries now carry `city` (from `parish_settings.city`). |
| `/booklet?parish=<text>` | Optional line heading page 1 ("St. John of Damascus · Tyler, TX"). The app's Print adds it while a parish is active; phone Standard print shows the same line in `#print-header-parish`. |

## Behavior table

| Situation | Header shows | Welcome? |
|---|---|---|
| Parish chosen | parish name (city stripped) + italic city | no |
| Jurisdiction default chosen (e.g. ROCOR) | jurisdiction name | no |
| Translation tradition chosen (e.g. Hapgood) | tradition name | no |
| Nothing chosen, first visit, bare URL | "Orthodox Church in America" | **yes, once** |
| Nothing chosen, link opens a service (`svc=`) | "Orthodox Church in America" | no (the service comes first) |
| Arrived by `/p/<slug>` | the parish | no |
| Inside an iframe (parish-admin preview) | the pinned parish | no |
| Browser automation without the opt-in | as above | no |

Sheet options: every listed parish (name; jurisdiction · city), then **No
parish**. "No parish" leaves a non-parish jurisdiction/translation in place and
drops a parish back to the default texts. The welcome marks no option active.

## Code surface

- `public/index.html` — `#header-parish` in `.view-main > header`; `#parish-sheet`; reader `p-meta-overlay-btn` and phone `pd-version-btn` removed; Settings group relabelled TRANSLATION.
- `public/scripts/app.js` — `INITIAL_PARAMS`/`LINKED_PARISH`, `JURISDICTION_NAMES`, `parishDisplayName`, `versionLabel`, `syncHeaderParish`, `initParishSwitcher`, `openParishSheet`, `closeParishSheet`, `renderParishOptions`, `maybeWelcome`; `updateMetaRow` now Type-only; `populateTranslationSelect` and `renderServiceTextView` no longer list parishes.
- `public/styles/main.css` — PARISH SWITCHER section (end of file).
- `server-lib/parishes/links.js` — `SHORT_LINKS`, `resolveParishLink`, `handleParishLink`.
- `server-lib/routes/index.js` — `/p/` route.
- `server-lib/parishes/index.js`, `server-lib/overlays/manifest.js` — `city` on parish manifests.
- `public/scripts/app.js` `parishPrintLine` + `printBooklet`; `public/booklet.html` (reads `parish`, escapes `title`/`sub`/`parish`); `public/scripts/booklet.js` `paginate(…, TITLE_PARISH)`; `.bk-parish` and `.print-header-parish` in `main.css`.

## Invariants

- **INV-1** The parish is named in `.view-main > header`, visible above the week list, at desktop and phone width, as name + city.
- **INV-2** The reader has no Version control (head or phone drawer); Type stays for the Liturgy.
- **INV-3** With nothing chosen the header names the jurisdiction, with no city.
- **INV-4** A pick in the sheet is saved, shown in the header, and sent as `translation=<id>` on the next service request.
- **INV-5** `/p/<slug>` 302s to `/?parish=<id>` (unknown → `/`), saves the parish, strips the parameter, and the welcome does not show.
- **INV-6** A first bare visit with nothing chosen gets the welcome once, with Skip and no pre-marked answer; Skip saves nothing and it is not asked again; a deep link to a service never gets it.
- **INV-7** Settings' translation list has no Parishes group; an active parish appears only as a disabled "Set by your parish" line.
- **INV-8** Parish links resolve by id or short name only, case-insensitively, and only to a listed parish.
- **INV-9** Print with a parish active sends the parish to `/booklet`, whose page 1 (and only page 1) opens with the parish line above the title; with no parish there is no line; the booklet's query values print as text, never as HTML.

## Edge cases

- **Long parish names** truncate with an ellipsis on desktop (the button is capped at 52% of the header); the city never truncates.
- **Phone reader** covers the header, so the parish is not visible while reading a service on a phone. The week view and every desktop screen show it.
- **Short names are permanent** once printed in a bulletin: never point one at a different parish.
- **Sheet search** is deliberately absent while there is one parish; add a filter field when the list grows past a screenful.

## Follow-ups (plan, 2026-11-29)

Ordered by what a parishioner or parish would notice first.

1. **Decide whether every first visitor should be asked.** With one parish
   listed, a visitor from anywhere is asked "Where do you worship?" and offered
   only St. John's, Tyler. "No parish" answers it, but it reads as a Tyler app.
   Options: ask only on `/p/` links and from the header; or ask only once two or
   more parishes exist; or keep it. *Product call.*
2. **Link previews for parish links.** `/p/tyler` 302s to `/?parish=…`, and
   `share-meta.js` has no parish case, so a bulletin link pasted into a parish
   chat previews as plain "Gladsome Light". Add a parish title ("St. John of
   Damascus · Gladsome Light") for `?parish=`, and answer `/p/` itself with the
   tags for crawlers that don't follow redirects.
3. **Redirect the old Railway host** to gladsomelight.org (from the 11-29
   handoff). Matters more now: `/p/` links get printed, and any printed from
   the railway.app host would carry the wrong domain forever.
4. **Parish admin shows its link.** The admin page should show
   `gladsomelight.org/p/<short>` with a copy button, plus the QR code a
   bulletin needs. Short names live in code (`SHORT_LINKS`), so an admin
   can't set one; a DB column would need a migration, and new migrations
   currently fail silently ([[project-migrations-abort-silently]]). Keep it in
   code until that is fixed.
5. **Phone reader shows no parish.** An open service covers the header on a
   phone. Options: the parish in the reader's footer beside the service name
   ("Divine Liturgy · St. John of Damascus"), or a PARISH row in the Settings
   drawer that opens the sheet.
6. **One place for translations.** Settings → Translation (a select) and the
   sheet's "Other jurisdictions & translations" screen (a list with pills) set
   the same thing two ways. Keep the screen and point Settings at it.
7. **Overview page header** (`/dashboard`) has the wordmark but no switcher.
   Add it read-only, or leave the Overview as the product's own page.
8. **Sheet search** once the parish list passes about eight.
9. **Option B** (parish-first header) for `/p/` visits only, if a parish asks
   for its own front door.

Found in passing, not part of this feature: `main.css` line ~1581 is a
JavaScript template expression pasted into the stylesheet
(`#bk-root $ {activeEducation …}`). Browsers drop it as an invalid rule, so
whatever it meant to hide in the booklet is not hidden by it.

## Keep in sync

- `test/e2e/05-translation-switch.spec.js` asserts the header follows a Settings pick.
- `test/e2e/08-mobile.spec.js` asserts the phone drawer has no VERSION row.
- `features/booklet-print.md`: `paginate`/`prepare` take HTML; each caller escapes its own text (the Parish Book passes a `<br>`).
