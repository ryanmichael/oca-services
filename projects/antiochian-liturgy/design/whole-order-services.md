# Design note: services our build lacks, and reordered services (GL-093)

2026-12-21. Approved by Ryan 12-21 (architect review); built as GL-148 and GL-149. Serves Phases 5 and 6 and the Nativity Eve Vigil. Companion to `any-date.md`, which covers services the shared assembler already builds.

## What exists today (code survey, 12-21)

- **Every special service is a hand-written assembler.** Its order is a run of `blocks.push(makeBlock(...))` calls in `assemblers/<name>.js`. Nothing renders an ordered list of blocks from data. The closest are the Akathist (`assemblers/akathist-thanksgiving.js:57-78` walks a `sections` array, but its opening is still JS) and the Royal Hours (the parts within an hour are data, but the hours' order is JS). Nothing reads `service-structure/*.json` at run time.
- **The propers swap** (`server-lib/overlays/jurisdiction-propers.js`) edits a finished render:
  - it replaces a section in place;
  - an empty list deletes a section;
  - it can **insert** a section before a named one, but only on the Litia path (`applyLitiaPropers`, `placement.before`, :242-269).
- **No service can be limited to one jurisdiction.** `dayContext`/`servicesForDay` (`server-lib/search/service-catalog.js:218-235`) take no translation, and no route checks `jurisdictionOf`.
- **Lamentations:** the order is JS (`assemblers/lamentations.js:23-342`): stases → Evlogetaria → Ps 50 → canon. The route passes no rubrics.
- **A new service touches:**
  - a registered base fixed stem (`server-lib/boot/load-fixed.js`);
  - an assembler and its export;
  - a route and its dispatch line;
  - a catalog entry;
  - the client's `serviceUrl` map, day rows and panel title in `public/scripts/app.js`;
  - two contracts: `jurisdiction-propers-every-route` (every date service needs a ROUTES entry and must be served on a 2027 date for `antiochian`) and `service-catalog` INV-1/INV-3.

  The booklet and the Parish Book are generic: they fetch `/api/<service>`.

## Decision: three mechanisms, chosen by what the jurisdiction changes

| The jurisdiction… | Mechanism | Committed | Tickets |
|---|---|---|---|
| **reorders** a service we build | **Rubric knob** in that assembler (registry entry, OCA default off, set in the manifest), as GL-075/081 did for Vespers and Matins. The route passes `getOverlayRubrics(translation)`. | Yes: rules only | GL-105 Lamentations (`lamentations.stasesAfterOde9`) |
| **adds a section** to a service we build | **`placement` in a propers file**, generalized from the Litia path: any section in a file may carry `placement: { before \| after: '<section>' }`. When the render lacks that section, it is inserted there through the same placeholder-then-swap the Litia uses. | Yes: mechanism only | GL-107 Pascha (outdoor Gospel and gate dialogue; the omitted Great Doxology is already an empty list) |
| **serves a service we do not build** | **An order file** (private) rendered by **one generic assembler** (committed) | Assembler, route, catalog: yes. Files: no | GL-095 Great Compline, GL-096 Little Compline + Akathist, GL-102 Holy Unction, GL-108 Agape Vespers + Paschal Office, Nativity Eve Great Compline + Litia |

Why not order files for everything: an order file for a service we build would fork its order from our assembler for good. Every later fix to, say, the Lamentations canon would then need making twice. A knob or a `placement` keeps one order and states the difference.

Why not a JS assembler per new service: these services' text is all licensed. The Guide prints each of them whole, in order, and the converter already turns a Guide file into ordered sections. Hand-coding five orders would hard-code the Archdiocese's layout in a public repo, and it would still need the files for the words.

## The order file

The same `sections` vocabulary as a propers file, so the converters (GL-060/074/080) emit one shape. The only difference is that `sections` is an **ordered array**, because nothing exists for it to be merged into:

```json
{
  "_source": "<Guide file name + ETag>",
  "jurisdiction": "antiochian",
  "service": "greatCompline",
  "date": "2027-03-15",            // or null for a dateless order (Unction, Paschal Office)
  "title": "Great Compline",
  "sections": [
    { "name": "Opening", "blocks": [
      { "type": "rubric", "text": "<synthetic>" },
      { "part": "trisagionPrayers" },                 // a shared part, see below
      { "psalm": 4 }
    ]},
    { "name": "Canon", "blocks": [ { "id": "...", "type": "hymn", "speaker": "choir", "text": "<synthetic>", "tone": 6 } ] }
  ]
}
```

A block is one of three things:
- **inline**: the ServiceBlock shape, with the Guide's own text;
- **`{ part: <name>, args? }`**: a shared part from a **committed allowlist** (`greatLitany`, `smallLitany`, `trisagionPrayers`, `ourFather`, `dismissal`…). Each name maps to an existing helper in `vespers-parts/`, `liturgy-parts/` or `common-parts/`, resolved through `getOverlayFixed(stem, translation)`, so the private Antiochian fixed root applies;
- **`{ psalm: N }`**: the psalter.

An unknown part name is an error.

**One translation per service.** A part or psalm whose text is not supplied by an Antiochian layer (committed overlay or private root) is OCA text. The render then marks the block `stillOca: true`, and the weekly check (GL-069) reports it, exactly as it does for the Liturgy's still-OCA sections. In production such a service is served only when there are no `stillOca` blocks; previews show them flagged. This is the same rule as `any-date.md`'s precedence item 3.

**Where the files live:** `local-sources/<jur>/order/<service>/<date|default>.json` and `$JURISDICTION_PROPERS_DIR/<jur>/order/...`. They are fail-closed exactly like propers files: a store file applies only when `JURISDICTION_PUBLIC` lists the jurisdiction. `default.json` is a dateless service's order. A dated file wins over `default` for its date.

## Catalog, route, client

- **Catalog:** a new optional field, `jurisdictions: ['antiochian']`, on an entry. `dayContext` gains the translation's jurisdiction. `servicesForDay` and `searchServices` skip an entry whose `jurisdictions` excludes it, so OCA and Tyler day lists stay byte-identical (year diff). The `isServed` of an order-file service is "an order file exists for this date and is allowed to be served". It uses `peekJurisdictionPropers`'s logic, so the day list never offers a service whose file is missing.
- **Route:** one handler, `server-lib/routes/api-jurisdiction-order.js`, registered for every catalog entry with `order: true`, plus one `serviceUrl` pattern in the client. The hook chain is the usual one:
  1. assemble (the generic assembler);
  2. `tagBlocksWithOverlay`;
  3. stamp every inline block for attribution (as `stampPropers` does);
  4. the you/your pass;
  5. `attributionField`.

  It does not call `applyServicePropers`, because the order file already is the jurisdiction's text. A missing or unservable file returns 404 with the same `status` names the propers path uses (`no-file`, `not-public`, `still-oca`).
- **Contracts to amend:**
  - `jurisdiction-propers-every-route` exempts `order: true` entries from the propers ROUTES list and checks instead that each is served on a date when a synthetic order file sits in a temp store;
  - `service-catalog` INV-1 learns `jurisdictions` and `order`;
  - INV-3 runs for both `oca` and `antiochian`.
- **Booklet and Parish Book:** nothing to do; they fetch `/api/<service>`.
- **Base fixed stems:** none needed. The order file carries its own text, and parts reuse stems that are already registered. This avoids committing an empty "skeleton" stem per new service only to satisfy `drift.js`.

## The Lamentations knob (GL-105)

`lamentations.stasesAfterOde9`, default off. When on:
- the three stases (each with its Small Litany) and the Evlogetaria move from after "God is the Lord" to after Ode 9 and its censing, as the Typikon cites (`research/other-services.md` §10);
- Psalm 50 and the canon move up.

Blocks keep their ids; only the order changes. The route passes the rubrics in. The Antiochian text arrives through the ordinary propers swap, by section, as on any other route. Contract: stases after Ode 9 for `antiochian`, before the canon for the base and Tyler, falsified once. Year render byte-identical for the base and Tyler.

## Build order

1. **GL-148: the generic order assembler**, with:
   - the file shape and part allowlist;
   - the `jurisdictions`/`order` catalog fields and `dayContext` translation;
   - the route;
   - the contracts above, on synthetic files only.

   Done when the synthetic Great Compline renders for `antiochian` with no `stillOca`, the OCA and Tyler day lists for 2026–2028 are byte-identical, and each contract is falsified.

   **As built (GL-148, 2026-12-22):** assembler `assemblers/order.js`, allowlist `assemblers/order-parts.js` (`blessedIsOurGod`, `trisagionPrayers`, `ourFather`, `greatLitany`, `smallLitany`, `augmentedLitany`; each declares the stem paths it prints, and only helpers that print nothing but those paths are listed, so no dismissal yet), lookup and the one serve/list decision `server-lib/overlays/jurisdiction-order.js` (`resolveOrder`), route `GET /api/order/<key>` (`server-lib/routes/api-jurisdiction-order.js`), contract `test/contracts/jurisdiction-order.test.js`. Choices made here:
   - "Supplied by an Antiochian layer" = every string under the part's paths sits in a layer of the translation's chain whose jurisdiction is `antiochian` (committed or private), even where the wording equals the OCA's. A psalm counts when a layer replaces it.
   - "Preview" = a `local-sources/` file: it renders with `stillOca` blocks flagged. A store file with any is 404 `still-oca`.
   - The day list counts **dated** files only; `default.json` answers the route on any date but is never listed (open question 1 decides whether dateless services want a form entry instead).
   - `/api/days` adds `orderServices: [{ key, name }]` on a day that has one (never for OCA or Tyler), so the client lists and opens order services without a list of its own. A request for an order service from another jurisdiction is 404 `other-jurisdiction`.
2. **GL-149: `placement` for any propers section.** The Litia path becomes its first user, with a byte-identical Litia render. A contract inserts a synthetic section `after` and `before`.
3. **GL-105** as filed, with the knob above.
4. **Converters:** an `--order` mode that writes an order file from a COMPLINE / UNCTION / VESPLIT Guide file. Each is judged on the real archive with `corpus-run` (agent rule 10). The service tickets GL-095/096/102/108 then each become: a converter mode, a catalog entry, and the date rule for when the Guide posts it.

   **As built (GL-095, 2026-12-23):** Great Compline is the first converter: `scripts/lib/antiochian-compline.js`, kind `COMPLINE`, run on a night's quarter of the Great Canon with the service file beside it; one dated file per night, Clean Monday to Thursday (from Pascha). Every block is inline, so nothing is `stillOca`. The Guide's rubrics place the quarter (after the Little Doxology) and the night's Gospel (KJV, GL-152); the position rules live in `checkGreatCompline`, run by `antiochian-check` for every file of the service. Notes: `notes/GL-095.md`.

   **As built (GL-096, 2026-12-23):** Little Compline (`scripts/lib/antiochian-little-compline.js`, kind `LCOMPLINE`, catalog `littleCompline`) reuses GL-095's readers. One Guide file prints each service whole, and one dated file is written per evening, from Pascha:
   - Fridays 1-4 of Lent, from one file: the 1-4 file serves four evenings, so `--friday N`, or all four;
   - Friday 5;
   - the 5th Monday, Wednesday and Thursday;
   - the eve of Lazarus Saturday.

   The Guide's rubrics choose Friday N's stasis, the Gospel (Friday 1 only, KJV), the kontakion after the Trisagion (March 23 included) and the 5th week's theotokion. Every block is inline. The position rules (`checkLittleCompline`) compare each file's shape, its stases and canon odes in section order, with the printed one. Notes: `notes/GL-096.md`.

GL-148, GL-149 and GL-105 touch separate files and can run in parallel. GL-148 changes `service-catalog.js`, a hot file: no other ticket touching it runs alongside.

## Open questions (Ryan)

1. **Dateless orders** (Unction, the Paschal Office): is one `default.json` per service right, or does the Archdiocese revise them yearly, so they should be keyed by year like the Guide's MMDD files?
2. **Still-OCA parts:** is "refuse to serve in production until every part is Antiochian" right for Compline? The Trisagion prayers and Psalm 50 have no Antiochian text yet: they need the pew book, the Liturgikon or HTM's Horologion (the letters of 12-21).
