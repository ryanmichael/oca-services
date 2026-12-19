# Feature: Church list (who a visitor can pray with)

**Status:** built 2026-12-13 on lane `texts-server` (projects/texts-picker, Lane A); not yet merged
**Contract tests:** `test/contracts/church-list.test.js` (INV-19, INV-24), `test/contracts/interest-beacon.test.js` (INV-23)
**Design record:** `front-end/mockups/translation-picker/proposal.html` (Option 2)
**Client side:** `features/parish-switcher.md` (Lane B: the sheet's sections, Settings → Texts)

## Purpose

Production listed 11 translation choices. Only three changed the words (OCA,
ROCOR partly, Holy Myrrh-bearers). Five rendered the base text under another
name and three only moved the calendar. The app must never offer a choice that
doesn't change what a person reads.

So the server now serves ONE ordered list, `churches`, that the parish sheet
shows to a visitor without a parish ("Without a parish", then "Coming"). A
church is `ready` or `partial` only if its texts render differently from the
base. Churches we can't serve yet are `coming`: choosing one saves nothing and
sends a count-only request beacon.

Every non-parish translation that is not in `churches` is `listed: false`. Its
id still resolves, so saved choices and `?translation=` links keep working —
in particular `antiochian`, whose Liturgy propers come from the private store
once `JURISDICTION_PUBLIC` lists it (`projects/antiochian-liturgy`,
`server-lib/overlays/jurisdiction-propers.js`).

## Interface

| Surface | What |
|---|---|
| `server-lib/overlays/churches.js` | The list and its copy. `getChurches()`, `findComingChurch(id)`. |
| `GET /api/translations` → `churches` | `[{ id, name, jurisdiction, readiness, translationId, style, blurb, gap?, variantsLabel?, variants? }]`, in display order. |
| `variants` | One church, more than one way to pray its texts: `[{ id, name, translationId, style, blurb }]`, shown as a sub-choice under the church's ONE row (`variantsLabel`, e.g. "Sunday hymns"). The first variant is the church's own `translationId`. Each variant must change the words (INV-19a). Since 2026-12-13 the OCA's are `oca` and `myrrhbearers` (Ryan: "one category for OCA and then a sub selection"); Myrrh-bearers is no longer a church of its own. |
| `readiness` | `ready` · `partial` (carries `gap`: what is here and what stands in) · `coming` (`translationId: null`, `style: null`). |
| `style` | The calendar, `new` / `old`, read from the translation's manifest chain (`getOverlayStyle`, falling back to `new` like `resolveStyle`). The sheet prints it in the tag beside the church's name ("Old Calendar · Partly ready"); the blurb never names the calendar (INV-19d). |
| `GET /api/translations` → parish entries | Also carry `defaultPronoun` (`tt`/`yy`) and `style` (`new`/`old`): the EFFECTIVE values a service request gets when it names neither, from `resolvePronoun({}, getOverlayRubrics(id))` and `resolveStyle({}, id)`. Never read off the parish's own manifest: Tyler's rubrics omit `defaultPronoun` (it equals the registry default) and its calendar comes from `oca`. |
| `GET` or `POST /api/interest?church=<id>` | Always 204, empty body, no cookie, nothing stored. For a Coming id, one stdout line `[interest] church=<id>` (the id from our list). Anything else logs nothing. Any method, because `navigator.sendBeacon` POSTs. |
| manifests `listed: false` | `antiochian`, `antiochian-aocana`, `hapgood`, `htm-boston`, `jordanville`, `julian`, `serbian`, `georgian` (plus the already-hidden `dmitri-royster`, `oca-modern`, `oca-tt`, `sts-sluzhebnik`). |

Copy is written as what a reader sees on the sheet: whose texts, from which
books. Never "overlay", "stack" or "layer" (asserted).

## Invariants

- **INV-19 honesty.**
  - (a) Every `ready`/`partial` church's `translationId` renders a Sunday
    Liturgy (2026-12-20) whose text differs from the base AND from every other
    ready/partial church. That second half is what catches "OCA under another
    name": Holy Myrrh-bearers extends `oca`, and differs from it only through
    its Sunday Octoechos (the Beatitudes on that date).
  - (b) Every listed non-parish translation is some church's `translationId`;
    otherwise it is `listed: false`. Every church's `translationId` is listed.
  - (c) ROCOR's `gap` names every text Jordanville changes: each key in
    `/api/translations/rocor/diff` (liturgy, vespers) maps to a phrase that
    must appear in `gap`, and an unmapped key fails. New Jordanville texts
    fail the test until the gap is rewritten.
  - (d) Shape: ids unique; readiness in the enum; partial carries `gap`;
    coming has `translationId: null` and `style: null`; a ready/partial
    `style` equals `resolveStyle({}, translationId)`; no copy says
    overlay/stack/layer.
  - (e) `antiochian` is `listed: false`, and while `JURISDICTION_PUBLIC` does
    not list it a store file is never served, `?preview=demo` included; the
    response says `status: 'not-public'` (GL-057).
- **INV-23 interest beacon.** A Coming id → 204, empty body, no `Set-Cookie`,
  exactly one `[interest] church=<id>` line (GET and POST alike). A ready id,
  an unknown id, a missing parameter, or a value that merely starts with a
  Coming id → 204 and no line. A hostile value (newline-forged log line, HTML,
  a unique marker) never appears in the server's stdout or stderr.
- **INV-24 parish fields.** Tyler carries `defaultPronoun: "tt"` and
  `style: "new"`. A fixture parish registered in memory with
  `rubrics.defaultPronoun: "yy"` over `rocor` carries `"yy"` and `"old"`, so
  neither value can be hard-coded or read from the parish's own manifest.

## Falsified (2026-12-13)

Each was broken on purpose, the test seen to fail, then restored:

| Break | Fails |
|---|---|
| `hapgood` manifest re-listed | INV-19b |
| `hapgood` added to `churches` as ready | INV-19a (renders the base) |
| Myrrh-bearers variant pointed at `oca` | INV-19a + INV-19b (verified 2026-12-13) |
| Myrrh-bearers listed as the OCA's first variant | INV-19d (verified 2026-12-13) |
| Myrrh-bearers re-added as its own church | e2e 05 "the OCA is one row" |
| `myrrhbearers` church pointed at `oca` | INV-19a (same text as OCA) |
| "the Creed" removed from ROCOR's `gap` | INV-19c |
| `antiochian/` moved away | INV-19e (id no longer resolves) |
| `antiochian` manifest's jurisdiction set to `oca` | INV-19e (demo propers no longer swap in) |
| `/api/interest` never logs | INV-23 (Coming id) |
| `/api/interest` logs every value raw | INV-23 (ready/unknown ids log; hostile marker reaches stdout) |
| `/api/interest` matches a Coming-id prefix and logs the raw value | INV-23 (same two) |
| `/api/interest` matches case-insensitively | INV-23 (`ANTIOCHIAN` logs) |
| `/api/interest` answers 200 with a body | INV-23 (all three) |
| parish `defaultPronoun` hard-coded `'tt'` | INV-24 (fixture) |
| parish `style` read from its own manifest | INV-24 (Tyler `null`, fixture) |

## Not here

- The sheet, Settings → Texts and saved-choice migration: Lane B,
  `features/parish-switcher.md` (INV-7, INV-20..22).
- The server's default translation is unchanged (`default: null`, the base).
  The client asks for `oca` when nothing is chosen.
