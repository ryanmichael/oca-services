# Feature: Week-bar icon buttons

**Status:** built 2026-11-29 (design option D)
**Contract test:** `test/contracts/week-bar-icons.test.js`
**Design record:** `front-end/mockups/search-date-icons/` (options A–D mocked on the live app)

## Purpose

Search and Date sat at the right of the week bar as underlined words, styled
like the text links inside a service, so the bar read as one line of text. A
magnifier and a calendar page are recognised without a label, so they are
icon buttons now. The calendar page shows the day in view, so the Date button
tells you something before you tap it.

## Interface

| Element | What |
|---|---|
| `#search-btn.bar-icon` | Magnifier. `aria-label`/`title` "Search". Opens the search view. |
| `#date-btn.bar-icon` | Calendar page, cinnabar top band, day number in `#date-btn-day`. `aria-label`/`title` "Go to a date (showing December 6)". Opens the calendar view; `.active` while it is open. |
| `setDateIconDay(dateStr)` | Sets the number and the accessible name. |

## Behavior table

| Event | Calendar shows |
|---|---|
| Page load, before the week arrives | today |
| Bare visit | today (`jumpToDate(todayStr())`) |
| `?date=YYYY-MM-DD` link | that day |
| A date picked in the calendar view | that day |
| A service opened (week list, search, deep link) | that service's day |
| Scrolling the week list | unchanged |

## Code surface

- `public/index.html` — the two buttons in `.center-bar .bar-btns`.
- `public/styles/main.css` — `.bar-icon` rules (after `.bar-btn`), phone sizes in the ≤767px block.
- `public/scripts/app.js` — `setDateIconDay`; called from `init`, `jumpToDate`, `_showPanel`.

## Invariants

- **INV-1** Search and Date are `<button>`s in the week bar, icon only (no word label), each with an accessible name, at least 40px square on desktop and 44px on phones.
- **INV-2** On a bare visit the calendar shows today's day of the month.
- **INV-3** It follows a `?date=` link, a service opened on another day, and a pick from the calendar view; the accessible name names the day.
- **INV-4** The glyph takes its colours from the theme tokens: the band is the accent, distinct from the ink, and both change in Lamplight.
- **INV-5** The buttons still open the search and calendar views.

## Edge cases

- The day number is drawn in SVG `<text>` with EB Garamond; before the web font loads it falls back to the browser's serif for a moment.
- `.bar-btns:has(.bar-icon)` tightens the gap and pulls the pair to the bar's edge so the glyphs, not their 40px boxes, align with the margin. Browsers without `:has()` keep the old 8px gap.

## Keep in sync

- `test/e2e/02-date-pick.spec.js`, `04-search.spec.js`, `07-panikhida.spec.js`, `08-mobile.spec.js` click these buttons by id.
