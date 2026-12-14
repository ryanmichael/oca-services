# Plan: Texts picker (Option 2: one sheet, one Texts group)

## Goal
A visitor chooses whose texts they pray with in one place, the parish sheet, and the app never offers a choice that doesn't change the words.
Settings shows one **Texts** group with three rows: Church, Language (Thee/You) and Calendar. Each row says where its value comes from ("from your parish").
Churches we can't serve yet show as **Coming** and collect requests.

Design record: `front-end/mockups/translation-picker/proposal.html` (published: https://claude.ai/artifact/Rc1FxdYMgvVS8ijFQ15NmD). It holds the audit, the PM recommendations R1–R7, the UX options 1–3 and the Option 2 mock-ups.

## Why (one paragraph)
Production lists 11 translation choices. Three change the words (OCA, ROCOR/Jordanville partly, Holy Myrrh-bearers). Five render the default text under another name (Antiochian, AOCANA, Hapgood, HTM Boston, "Default"). Three only switch the calendar (Serbian, Georgian, Julian), and the GOA pill is empty.
"Default" and "OCA" are different texts, yet the header calls the default "Orthodox Church in America".
Separately, the client always sends `&pronoun=` (`app.js:256`), so a parish's `defaultPronoun` never reaches the app.

## Lanes: two code lanes in parallel, then integration

The split is by **file ownership**: no file is edited by both lanes. The two lanes meet only at the API contract below, which is fixed before either starts. Neither lane touches `storage/oca.db`, so no migrations are involved.

| Lane | Worktree branch | Owns (only these) | Size |
|---|---|---|---|
| **A · Server: church list + honesty** | `lane/texts-server` | `server-lib/overlays/churches.js` (new), `server-lib/routes/api-translations.js`, `server-lib/routes/api-interest.js` (new), `server-lib/routes/index.js` (one route line), `server-lib/overlays/manifest.js`, `fixed-texts/translations/*/manifest.json`, `features/church-list.md` (new), `test/contracts/church-list.test.js` (new, port **3167**), `test/contracts/interest-beacon.test.js` (new, port **3168**), `test/contracts/port-ledger.test.js` (only if its reserved list needs the ports) | S–M, ~1.5 days |
| **B · Client: sheet, Texts group, provenance** | `lane/texts-client` | `public/index.html`, `public/scripts/app.js`, `public/styles/main.css`, `features/parish-switcher.md`, `test/contracts/parish-switcher.test.js`, `test/contracts/texts-provenance.test.js` (new, port **3169**), `test/e2e/05-translation-switch.spec.js`, `06-style-toggle.spec.js`, `08-mobile.spec.js`, `13-settings.spec.js` | M, ~4 days |

**Wall-clock:** about 4 days, not 5½. Lane A finishes first, and Lane B builds against a stub of the contract until then.

**Lane B is internally sequential.** All of it lives in `app.js`, so it can't be split further without two writers on one file. Each step is a commit that is shippable alone:
1. **B1 provenance:** the visitor's language and calendar are unset until chosen, so nothing is sent; plus `migrateRetiredTexts()`. INV-20, INV-22. Visibly a no-op today (Tyler = `tt`); it fixes the parish register override.
2. **B2 sheet:** three sections (Parishes · Without a parish · Coming), the Coming capture, `#ps-more` removed. INV-21.
3. **B3 Settings → Texts:** Church / Language / Calendar rows with source lines. Delete `#view-service-text`, `renderServiceTextView`, `openServiceTextView`, `filteredTranslations`, `activeJurisdiction` and the pill row. INV-7 rewritten.
4. **B4 decision switches:** `NO_PARISH_TEXTS`, `WELCOME_MIN_PARISHES`, `REQUEST_INBOX` (see Decisions). Isolated in one commit so a "no" is a one-line revert.

**Not parallel on purpose:**
- `app.js` B1 and B2/B3 stay in one lane (same file).
- Copy (blurbs, the Coming list) lives in `churches.js` → Lane A. Lane B never hard-codes a church name.

## The contract between lanes (fixed now; change it only in this file, and tell the other lane)

### `GET /api/translations` (additive; existing fields unchanged)
```jsonc
{
  "default": null,
  "translations": [ /* unchanged, plus on kind:"parish" entries: */
    { "id": "st-john-damascus-tyler", "kind": "parish", /* …existing… */,
      "defaultPronoun": "tt",      // "tt" | "yy" | null  (parish rubric, resolved through extends)
      "style": "new" }             // effective calendar: "new" | "old" (resolveStyle over the chain)
  ],
  "churches": [                    // NEW. Ordered: what the sheet's "Without a parish" + "Coming" sections show, top to bottom
    { "id": "oca",               "name": "Orthodox Church in America",               "jurisdiction": "oca",   "readiness": "ready",   "translationId": "oca",          "style": "new", "blurb": "The OCA's own texts. Priest's prayers from the St. Tikhon's Service Book; hymns from the OCA's weekly service texts." },
    { "id": "rocor",             "name": "ROCOR",                                     "jurisdiction": "rocor", "readiness": "partial", "translationId": "rocor",        "style": "old", "blurb": "…", "gap": "Liturgy prayers from Jordanville; other texts OCA for now." },
    { "id": "antiochian",        "name": "Antiochian Archdiocese",                    "jurisdiction": "antiochian", "readiness": "coming", "translationId": null, "style": null }
    // …goa (“Greek Orthodox Archdiocese”), serbian, georgian, romanian, bulgarian; order and wording are Lane A's call
  ]
}
```
- `readiness`: `"ready" | "partial" | "coming"`. `partial` must carry `gap`. `coming` has `translationId: null`.
- *(Lane A, built 12-13, additive)* Every entry has a `blurb`, Coming ones too. The last Coming entry is `{ id: "other", name: "Another church", jurisdiction: null }`. A parish's `defaultPronoun` is its effective register, so it is always `"tt"`/`"yy"`, never null.
- The final blurb wording is Lane A's, written as what a reader will see. Avoid "overlay", "stack" and "layer".
- Retired from the pickers (`listed:false`, ids still resolve so saved choices and `?translation=` keep working): `antiochian`, `antiochian-aocana`, `hapgood`, `htm-boston`, `jordanville`, `julian`, `serbian`, `georgian`.
  **Keep the `antiochian` id resolving:** the `?preview=demo` shadow link uses it (`projects/antiochian-liturgy`).

### `GET /api/interest?church=<id>` (NEW)
- Always **204**, no body, no cookie, nothing stored. *(Lane A, 12-13)* Any method gets the same answer, since `navigator.sendBeacon` sends a POST.
- When `<id>` is a `churches` entry with `readiness:"coming"`, it writes exactly one server log line: `[interest] church=<id>`.
- Any other value logs nothing. The raw value never reaches a log.

### Client constants (Lane B, step B4)
- `NO_PARISH_TEXTS = 'oca'`: what the client requests when nothing is chosen. The server default does **not** change.
- `WELCOME_MIN_PARISHES`: 2 today.
- `REQUEST_INBOX = ''`: when empty, the Coming capture shows the thank-you line and sends the beacon, with no mailto row.

### Lane B before A merges
Stub `/api/translations` with a `churches` array in the contract/e2e tests; the welcome tests already stub this route. The client must not crash if `churches` is absent: show Parishes only.

## Invariants (where each lives)
- **Lane A** (`features/church-list.md`):
  - **INV-19 honesty.** Every `churches` entry with readiness `ready`/`partial` names a `translationId` whose rendered Liturgy differs from the base. Check through `/api/translations/<id>/diff`, or for a variable-source stack (Myrrh-bearers), a Sunday whose Octoechos differs. Every listed non-parish overlay appears in `churches`; otherwise it is `listed:false`. Falsify by re-listing `hapgood`.
  - **INV-23 interest.** A Coming id → 204 + one log line. An unknown or ready id → 204 + no line. A hostile value never appears in stderr.
  - **INV-24 parish fields.** Tyler carries `defaultPronoun:"tt"` and `style:"new"`, read from the rubric and the chain, not hard-coded. Falsify with a fixture parish set to `yy`.
- **Lane B** (`features/parish-switcher.md`):
  - **INV-7 rewritten.** Settings → Texts names church, language and calendar, each with its source. Change opens the parish sheet. There is no other chooser, and `#view-service-text` is gone.
  - **INV-20 provenance.** With nothing chosen, service, Panikhida, Baptism, choir-prep and print requests carry **no** `pronoun=` and no `style=`. After an override they do, and Reset removes them. Assert the request URL, not the label.
  - **INV-21 Coming.** Picking a Coming church saves nothing, changes no service request, and fires exactly one `/api/interest` beacon.
  - **INV-22 migration.** A saved `serbian`/`georgian`/`julian` becomes no translation + `style=old`. `antiochian`/`antiochian-aocana`/`hapgood`/`htm-boston` become `oca`. `jordanville` becomes `rocor`. A saved parish id is untouched.
  - **INV-6**: only if decision D2 says so.

## Integration (services lane, main checkout, `staging`)
1. Merge **A first**: `git merge --no-ff --no-commit lane/texts-server && scripts/db-merge.sh && git commit`. It's additive, so the old client keeps working. (Antiochian/Serbian/Georgian pills go empty until B lands, so merge B the same day, or hold A's `listed:false` sweep until B.)
2. Merge **B**. Drop B's test stub of `churches` if the real route now answers.
3. Full gate once: `npm run test:contracts`, `npm run test:e2e`, then `PREPUSH=full git push`. Read CI with `gh run list --branch staging --limit 1`.
4. Check on staging by hand:
   - the sheet shows three sections;
   - with no parish, a Liturgy request carries `translation=oca` and no `pronoun=`;
   - a Coming pick writes one log line;
   - Tyler's text is unchanged byte for byte (`/api/liturgy?date=2026-12-20&translation=st-john-damascus-tyler` before and after).
5. Production only through `scripts/promote.sh`.
6. Close out: remove both worktrees, archive the lane sessions, then update memory (`project_parish_switcher`, `project_translation_cascade`, `feedback_version_picker_axes`).

## Change after ship (2026-12-13)
Ryan: "one category for OCA and then a sub selection option to choose the variant". The `oca-myrrhbearers` church is gone; the `oca` church carries `variantsLabel: "Sunday hymns"` and `variants: [oca, myrrhbearers]`, shown under its one row. Spec: `features/church-list.md` → `variants`.

## Decisions: all four defaults CONFIRMED by Ryan, 2026-12-13
- **D1** No-parish visitors get the curated OCA set (`NO_PARISH_TEXTS='oca'`, client only). **Decided: yes.**
- **D2** Turn the first-visit welcome on now (`WELCOME_MIN_PARISHES=1`, rewrites INV-6). **Decided: no; leave it at 2.**
- **D3** The inbox for Coming requests (`REQUEST_INBOX`). **Decided: empty, so beacon only.**
- **D4** A count-only log line per Coming request is acceptable. **Decided: yes.**

## Out of scope
- Option 3 (a church directory).
- Pick counting beyond Coming (R7's other half).
- Any new texts.
- A "reverent modern" register.
- Changing the server's default translation.
