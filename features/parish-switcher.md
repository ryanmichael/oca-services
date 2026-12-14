# Feature: Parish switcher

**Status:** in production since 2026-11-29 (gladsomelight.org); shared service links + reader Share since `64ca250`
**Contract test:** `test/contracts/parish-switcher.test.js`
**Last verified:** 2026-11-29 (shared service links + Share added), npm test + e2e + test:contracts green
**Design record:** `front-end/mockups/version-placement/` (options A–D, mocked on the live app; the user chose A + D)

## Purpose

The parish a visitor prays with changes every service, the week list, the
hierarchs named in the litanies and the printed booklet. It used to be a
"Version:" link inside one service's reader, beside "Type: Standard", and two
taps deep on a phone. It now lives in the app's frame:

- **A. Header switcher.** "GLADSOME LIGHT | St. John of Damascus *Tyler, TX* ⌄"
  on every screen (a second header line on phones). Clicking it opens the parish
  sheet. Without a parish it names the jurisdiction ("Orthodox Church in
  America"). On a phone, where an open service covers the header, the reader's
  footer names the parish beside the service.
- **D. Entry path.** A parish link, `/p/<slug>`, chooses the parish. Once two
  or more parishes are listed, a first visit with nothing chosen is asked once,
  "Where do you worship?".

The parish sheet is the ONE place that chooses whose texts are read: a
parish, a church without a parish, or (Coming) a request for one we can't serve
yet. The "Jurisdictions & translations" screen (`#view-service-text`, its
jurisdiction pills and its eight choices, five of which changed no words) was
retired on 2026-12-13 (`projects/texts-picker/`).
**Settings → Texts** names three axes, each with where its value comes from:
**Church** (never a personal override; Change opens the sheet), **Language**
(Thee / You: yours to set, with a way back to the parish's) and **Calendar**
(the parish's while one is chosen; yours to set only without one).
**Type** (Standard / Hierarchical) is per-service and stays in the reader.

## Interface

| Surface | What |
|---|---|
| `GET /p/<slug>` | 302 → `/?parish=<id>`; unknown slug → `/`. `<slug>` = parish id or a short name in `SHORT_LINKS` (`server-lib/parishes/links.js`), e.g. `/p/tyler`. |
| `?parish=<id>` (bare, from `/p/`) | Saved as the visitor's choice (`localStorage.translation`), marks the welcome answered, then stripped from the address. |
| `?date=…&svc=…&parish=<id>` (shared service link) | While a parish is active every service, day and Panikhida address carries `&parish=<id>`, so a link copied from the address bar opens in that parish. A recipient with nothing saved gets it saved (as a `/p/` link does); a recipient who has chosen anything else sees it for that visit only (it survives reloads of that link), their own choice untouched. The address keeps the parameter. |
| Reader **Share** (`#btn-share`) | In the reader head's action row: left of Print at a desk, left of the × on a phone. Shares the address (with its parish) through `navigator.share`; without a share sheet it copies the link and shows "Link copied". Share title: "Divine Liturgy · Sunday, December 6, 2026 · St. John of Damascus". |
| `?translation=<id>` | Unchanged: a non-persisting pin (the parish-admin preview iframe). |
| `localStorage.parishAsked` | Set by any pick or any exit from the welcome. |
| `localStorage.pronoun`, `localStorage.style` | The visitor's own language (`tt`/`yy`) and calendar (`new`/`old`). **Unset until chosen**, and an unset value is never sent: no `pronoun=`/`style=` on any request, so the server applies the parish's `defaultPronoun` and calendar (INV-20). |
| Decisions (`app.js`, top) | `NO_PARISH_TEXTS = 'oca'` (D1): with nothing chosen every request asks for `translation=oca`, the OCA's curated texts, and the sheet marks that row; the server's own default (the base) is unchanged, so API-level audits don't move. `WELCOME_MIN_PARISHES = 2` (D2, INV-6). `REQUEST_INBOX = ''` (D3, INV-21). Each is one line. |
| Retired saved ids | `migrateRetiredTexts()` runs before anything reads `localStorage.translation` (INV-22). A `?translation=` pin is never migrated: the ids still resolve on the server. |
| `localStorage.welcomeUnderAutomation` | Test opt-in: the welcome is skipped under `navigator.webdriver` otherwise. |
| `/api/translations` | Parish entries now carry `city` (from `parish_settings.city`). `churches` (ordered; `readiness` ready/partial/coming, `translationId`, `blurb`, `gap`) feeds the sheet's second and third sections; contract in `projects/texts-picker/PLAN.md`, server spec `features/church-list.md`. |
| `/api/interest?church=<id>` | Sent by `sendBeacon` (a POST) when a Coming church is chosen. 204, nothing stored. |
| `/?parish=<id>` share tags | og:title "<parish name> · Gladsome Light", og:url `/p/<short>`; an unlisted id previews as the site. |
| `/?date=…&svc=…&parish=<id>` share tags | og:title "Divine Liturgy · Sunday, December 6, 2026 · St. John of Damascus" (city dropped), og:url keeps `&parish=`; a date without a service: "Services for <date> · <parish>". An unlisted id adds nothing. |
| Retired host | `oca-services-production.up.railway.app` 301s (308 for non-GET) to `https://gladsomelight.org` + path; `/healthz` still answers there; staging's host is untouched. |
| Parish admin | `GET /parish-admin/<slug>/settings` carries `parish_link` ("/p/tyler") and `parish_url` (always `https://gladsomelight.org/p/tyler`); the page shows the URL with Copy, and its QR code with SVG and GIF downloads. |
| `GET /p/<slug>/qr.svg`, `/qr.gif` | The parish link as a QR code (black on white, 4-module quiet zone, error correction M), always encoding the production URL. Unknown parish → 404. Library: `qrcode-generator` 2.0.4, pinned, MIT, no dependencies. |
| Overview | `/dashboard` is no longer linked from the app (an admin space for now); it still answers by URL. |
| `/booklet?parish=<text>` | Optional line heading page 1 ("St. John of Damascus · Tyler, TX"). The app's Print adds it while a parish is active; phone Standard print shows the same line in `#print-header-parish`. |

## Behavior table

| Situation | Header shows | Welcome? |
|---|---|---|
| Parish chosen | parish name (city stripped) + italic city | no |
| A church chosen without a parish (e.g. ROCOR) | the church's name, as the sheet lists it | no |
| Nothing chosen, first visit, bare URL, 2+ parishes listed | "Orthodox Church in America" | **yes, once** |
| Same, but only one parish listed (today) | "Orthodox Church in America" | no (it would read as that parish's app) |
| Nothing chosen, link opens a service (`svc=`) | "Orthodox Church in America" | no (the service comes first) |
| Nothing chosen, shared service link with `&parish=` | the shared parish (now saved) | no |
| Another parish or translation chosen, shared service link with `&parish=` | the shared parish, for that visit | no |
| Arrived by `/p/<slug>` | the parish | no |
| Inside an iframe (parish-admin preview) | the pinned parish | no |
| Browser automation without the opt-in | as above | no |

Sheet sections, top to bottom (INV-21; design: `front-end/mockups/translation-picker/proposal.html`, Option 2):
1. **Parishes**: every listed parish (name; jurisdiction · city).
2. **Without a parish**: the `churches` whose texts we have (`ready`, or
   `partial` with its `gap` as a second line), in the server's order, each
   with its blurb. A Cinzel tag beside each name gives its calendar, from
   `style` (the chosen variant's, if any), then "Partly ready" when partial:
   "Old Calendar · Partly ready". The blurb never names the calendar. A
   church with `variants` shows them under its row; the first (the church's
   own texts) shows no blurb. Choosing one leaves a parish.
3. **Coming**: the `coming` churches as italic words between middots. Choosing
   one saves nothing and asks for no texts: it opens a capture line in the
   sheet and sends one count-only `navigator.sendBeacon('/api/interest?church=<id>')`
   (once per church per page load). When `REQUEST_INBOX` is set, the line adds
   a "Write to us" `mailto:` (church in the subject) and the address as text
   with Copy.
There is no "No parish" row and no "Other jurisdictions & translations" link.
With no `churches` in the response (an older server) the sheet shows Parishes
only. Church names and blurbs come from the server; the client hard-codes none.
The welcome marks no option active.

## Code surface

- `public/index.html` — `#header-parish` in `.view-main > header`; `#parish-sheet`; reader `p-meta-overlay-btn` and phone `pd-version-btn` removed; Settings `#texts-group` (`#church-value`/`#church-src`/`#church-change`, `#pronoun-toggle`/`#pronoun-src`/`#pronoun-reset`, `#calendar-value`/`#style-toggle`/`#calendar-src`/`#style-reset`) replaced the PRONOUNS, CALENDAR and TRANSLATION groups; `#view-service-text` deleted.
- `public/scripts/app.js` — `INITIAL_PARAMS`/`LINKED_PARISH`, `JURISDICTION_NAMES`, `parishDisplayName`, `versionLabel`, `syncHeaderParish`, `initParishSwitcher`, `openParishSheet`, `closeParishSheet`, `renderParishOptions`, `maybeWelcome`; `updateMetaRow` now Type-only; `populateTranslationSelect` and `renderServiceTextView` no longer list parishes.
- `public/styles/main.css` — PARISH SWITCHER section (end of file).
- `server-lib/parishes/links.js` — `SHORT_LINKS`, `resolveParishLink`, `handleParishLink`.
- `server-lib/routes/index.js` — `/p/` route.
- `server-lib/parishes/index.js`, `server-lib/overlays/manifest.js` — `city` on parish manifests.
- `server-lib/parishes/links.js` `CANONICAL_ORIGIN`, `parishUrl`, `parishQr` + the `/p/<slug>/qr.*` branch of `handleParishLink`; `package.json` `qrcode-generator`.
- `server-lib/_shared/share-meta.js` `homeShareInfo(query, parishes)`; `server-lib/routes/home.js` `listedParishes`; `server-lib/routes/index.js` `redirectRetiredHost`; `server-lib/routes/parish-admin.js` `parish_link`; `public/parish-admin.html` + `public/scripts/parish-admin.js` `renderParishLink`/`copyParishLink`.
- `public/scripts/app.js` `WELCOME_MIN_PARISHES`, footer `#pf-parish` in `syncHeaderParish`; `syncTextsGroup`, `textsPronoun`, `textsStyle`, `effectiveStyle`, `activeParishEntry`, `reloadDays` (Settings → Texts replaced `syncTranslationSummary`; `renderServiceTextView`, `openServiceTextView`, `filteredTranslations` and `activeJurisdiction` deleted); `.texts-row`/`.texts-src` in `main.css`.
- `public/scripts/app.js` `PARISH_LINK_BARE`, `urlParish`, `parishSuffix`, `syncUrlParish` (called from `syncHeaderParish` and popstate), `setUrlState`, `showPanikhidaPanel`; Share: `shareService`, `copyText`, `showShareStatus`; `public/index.html` `#btn-share` + `#share-status`; `.btn-share`/`.share-status` in `main.css`; `server-lib/_shared/share-meta.js` `parishShortName`; `server-lib/routes/home.js` passes `city`.
- `public/scripts/app.js` `sheetChurches`, `renderParishOptions` (three sections), `renderComingNames`, `pickComing`, `sendInterest`, `fillCapture`, `REQUEST_INBOX`; `pronounParam`, `effectivePronoun`, `RETIRED_TEXTS`/`migrateRetiredTexts`; `public/index.html` `#ps-without`, `#ps-coming`, `#ps-capture`; `.ps-sec`, `.ps-pr`, `.ps-coming*`, `.ps-capture`, `.ps-write` in `main.css`.
- `public/scripts/app.js` `parishPrintLine` + `printBooklet`; `public/booklet.html` (reads `parish`, escapes `title`/`sub`/`parish`); `public/scripts/booklet.js` `paginate(…, TITLE_PARISH)`; `.bk-parish` and `.print-header-parish` in `main.css`.

## Invariants

- **INV-1** The parish is named in `.view-main > header`, visible above the week list, at desktop and phone width, as name + city.
- **INV-2** The reader has no Version control (head or phone drawer); Type stays for the Liturgy.
- **INV-3** With nothing chosen the header names the jurisdiction, with no city.
- **INV-4** A pick in the sheet is saved, shown in the header, and sent as `translation=<id>` on the next service request.
- **INV-5** `/p/<slug>` 302s to `/?parish=<id>` (unknown → `/`), saves the parish, strips the parameter, and the welcome does not show.
- **INV-6** With two or more listed parishes, a first bare visit with nothing chosen gets the welcome once, with Skip and no pre-marked answer; Skip saves nothing and it is not asked again; a deep link to a service never gets it. With one listed parish it never shows.
- **INV-7** Settings → Texts heads Settings and names Church, Language and Calendar, one row each in that order, each with a source line ("your parish", "from your parish", "your choice · Reset (…)", "not chosen yet"). Church → Change closes Settings and opens the parish sheet. With a parish the calendar is shown, not offered; without one, New / Old (and Reset once chosen). There is no other chooser: `#view-service-text`, its pills and `#translation-change` are gone, and no element anywhere carries `data-translation-id`.
- **INV-8** Parish links resolve by id or short name only, case-insensitively, and only to a listed parish.
- **INV-10** `/?parish=<id>` previews as the parish, with og:url the short link; an unlisted id previews as the site.
- **INV-11** The retired production Railway host redirects to gladsomelight.org keeping path and query; `/healthz` there, and staging's host, are not redirected.
- **INV-12** On a phone, with a parish active, the reader footer shows "SERVICE · Parish" above a still full-width Print; without one, no line.
- **INV-13** `/p/<slug>/qr.svg` and `.gif` encode `https://gladsomelight.org/p/<short>` whatever host serves them; an unknown parish is a 404.
- **INV-14** While a parish is active the address carries `&parish=<id>` on a service, a day, after Back, and on a Panikhida; leaving the parish drops it at once; with no parish it is never there.
- **INV-15** A visitor with nothing chosen who opens a shared service link gets that parish's texts (requests carry `translation=<id>`, its bishop in the litanies), saved as their choice, no welcome, and the address still names the parish.
- **INV-16** A visitor who chose another parish opens a shared service link in the shared parish, again after a reload; their saved choice is unchanged, and the plain site opens in their own parish.
- **INV-17** A shared service link previews as "<service> · <date> · <parish short name>", og:url keeping `&parish=`; an unlisted id adds nothing and never reaches a tag.
- **INV-18** The reader's Share sits in the head, level with and left of its neighbour (Print above phone width, the × on a phone), a 44px target; it hands the share sheet the address with its parish and a "<service> · <date> · <parish>" title, and without a share sheet copies the same link and says "Link copied".
- **INV-21** The sheet reads Parishes, Without a parish, Coming, in that order inside the card. Choosing a Coming church saves nothing (`localStorage.translation` unchanged), sends no text request, leaves the header as it was, and sends exactly one `/api/interest?church=<id>` beacon; a second tap on it sends none. Without a `churches` field the sheet shows parishes only, with no error.
- **INV-20** With nothing chosen, service, Panikhida, Baptism, choir-prep and print (booklet `src`) requests carry **no** `pronoun=` and no `style=`; a parish adds only `translation=<id>`, so its own `defaultPronoun` applies. After the visitor chooses a language or calendar every one of them carries it; Settings → Texts → Reset removes it again. While a parish is in use a saved calendar is not sent (the calendar is the parish's); `init()` waits for `/api/translations` before the first request only when both a calendar and texts are saved, to know whether the texts are a parish. Asserted on request URLs (`test/contracts/texts-provenance.test.js`).
- **D1** With nothing chosen every text request (days, services, print) carries `translation=<NO_PARISH_TEXTS>`, and nothing is saved; `/api/translations` `default` is unchanged.
- **INV-22** A saved `serbian`/`georgian`/`julian` becomes no translation + `style=old` (an explicit New/Old already saved is kept: it was what they saw). `antiochian`/`antiochian-aocana`/`hapgood`/`htm-boston` become `oca`; `jordanville` becomes `rocor`. A parish or live id is untouched, and a `?translation=<retired id>` link is sent as given and never saved.
- **INV-9** Print with a parish active sends the parish to `/booklet`, whose page 1 (and only page 1) opens with the parish line above the title; with no parish there is no line; the booklet's query values print as text, never as HTML.

## Edge cases

- **Long parish names** truncate with an ellipsis on desktop (the button is capped at 52% of the header); the city never truncates.
- **Phone reader** covers the header; the footer line (INV-12) names the parish there instead.
- **The welcome tests** add a second, fake parish by stubbing `/api/translations`, since production lists one.
- **A shared link is not a `/p/` link.** Only a bare `/?parish=<id>` (no `date`, no `svc`) is treated as choosing; that is what `/p/` redirects to. The app never writes a bare `?parish=`: an address with no date or service carries no parish.
- **The parish-admin preview iframe** shares the admin's storage, so a service URL with `&parish=` reloaded there pins and never saves.
- **Back after a parish change**: history entries keep the parish they were pushed with; popstate rewrites the address to the parish in use before anything reloads.
- **Short names are permanent** once printed in a bulletin: never point one at a different parish.
- **Sheet search** is deliberately absent while there is one parish; add a filter field when the list grows past a screenful.

## Follow-ups (plan, 2026-11-29)

Done 2026-11-29, by the user's calls on each:
1. ~~Every first visitor asked~~ → asked only once 2+ parishes are listed (INV-6).
2. ~~Link previews~~ → INV-10.
3. ~~Old Railway host~~ → 301 to gladsomelight.org (INV-11).
4. ~~Admin shows its link~~ → link + Copy, and its QR code (SVG for print, GIF)
   (INV-13). Decoded independently with macOS CoreImage: it reads
   `https://gladsomelight.org/p/tyler`.
5. ~~Phone reader shows no parish~~ → footer line (INV-12).
6. ~~Two places for translations~~ → the screen only; Settings names and links (INV-7). Superseded 2026-12-13: the sheet only; Settings → Texts (INV-7 rewritten).
7. ~~Overview header~~ → the Overview link is removed from the app instead: it is
   an admin space that needs work before users see it.

Still open:
- Short names (`SHORT_LINKS`) live in code; an admin can't set one until
  migrations stop failing silently ([[project-migrations-abort-silently]]).
- Sheet search once the parish list passes about eight.
- Option B (parish-first header) for `/p/` visits only, if a parish asks.

Found in passing and fixed 2026-11-29: a JavaScript template expression in
`main.css` (`#bk-root $ {activeEducation …}`), left there when the booklet
moved out of a popup in `799c110`, was deleted. Browsers dropped it as invalid,
and the booklet page renders no education notes, so nothing changes.

## Keep in sync

- `test/e2e/05-translation-switch.spec.js` asserts Settings → Change → a church in the sheet re-renders the open service and the header follows.
- `test/e2e/06-style-toggle.spec.js` asserts the calendar row (New / Old + Reset without a parish, fixed with one).
- `test/e2e/08-mobile.spec.js` asserts the phone drawer has no VERSION row, and the phone sheet and Settings → Texts.
- `test/e2e/13-settings.spec.js` asserts the Settings groups in order (TEXTS first).
- `test/contracts/texts-provenance.test.js` asserts request URLs (INV-20, INV-22).
- `features/booklet-print.md`: `paginate`/`prepare` take HTML; each caller escapes its own text (the Parish Book passes a `<br>`).
