# Gladsome Light (oca-services) — Claude Code Instructions

## Project Goal

Web application that generates daily Orthodox Christian service texts
(Vespers, Matins, Divine Liturgy, and special services) for any date,
served via an HTTP API with HTML rendering.

Production: `https://gladsomelight.org/` (Railway service `oca-services`; its `oca-services-production.up.railway.app` host 301-redirects there, except `/healthz`)

---

## The Core Data Model

There are three layers:

**1. Service Structure** (`service-structure/great-vespers.json`)
The ordered skeleton of the service. Each block is typed as either:
- `fixed` — points to a key in `fixed-texts/` via `textKey`
- `variable` — describes how to resolve content at runtime via `resolvedBy` + `sources`

**2. Fixed Texts** (`fixed-texts/vespers-fixed.json`)
All invariable content. Accessed via dot-notation keys (e.g. `prayers.ourFather`,
`litanies.great.petitions`).

**3. Variable Sources** (`variable-sources/`)
The "liturgical books." The calendar entry for a given date points into these.

**The Calendar Entry** (`variable-sources/calendar/YYYY-MM-DD.json`) is the
conductor — it specifies:
- The liturgical season and weekly tone
- All commemorations for the day, ranked by priority
- For each service section: which source(s) to draw from, how many stichera,
  in what order, with which tone

**The Assembler** (`assembler.js`) takes `(calendarDay, fixedTexts, sources)` and
returns an ordered array of `ServiceBlock` objects ready for rendering.

---

## ServiceBlock Output Shape

```js
{
  id:       "lic-hymn-v6",           // unique string
  section:  "Lord, I Have Cried",    // display section name
  type:     "hymn",                  // rubric | prayer | hymn | verse | response | doxology
  speaker:  "choir",                 // priest | deacon | reader | choir | all | null
  text:     "The passion-bearers…",  // the rendered text
  tone:     5,                       // optional
  source:   "triodion",              // optional — which book this came from
  label:    "For the Martyrs",       // optional — display label
}
```

---

## Key Commands

```bash
node server.js                    # HTTP server (port 3000)
node test-assembly.js             # assemble Mar 7, 2026 (Soul Saturday II)
node render.js                    # render static HTML files
```

---

## Key Architecture Rules

- **Vespers date-shift:** API date = civil evening; content from next day's
  calendar entry. Matins and Liturgy are unshifted.
- **Translation:** Use OCA (thee/thy) sources for variable texts. Don't mix
  translations within a service. Some Matins content is tagged with non-OCA
  `_source` fields for future replacement.
- **Translation overlays:** `fixed-texts/translations/<id>/` holds sparse
  overlays (manifest.json + liturgy-fixed.json) that cascade onto the base.
  Each overlay declares `extends: []` in its manifest; loader walks the chain
  parent-first. Selected per-request via `?translation=` query param or
  `LITURGY_TRANSLATION` env var. Drift detector warns when an overlay key
  doesn't correspond to any base key. See `memory/project_translation_cascade.md`.
  An overlay's `rubrics` namespaces may live one per file in
  `<id>/rubrics/<namespace>.json` (GL-147; antiochian does): add a rules
  knob THERE, not to the manifest. The loader folds them in; a key declared
  twice refuses the overlay (`test/contracts/rubric-fragments.test.js`).
  Licensed fixed texts (not for redistribution; the repo is public) go in the
  git-ignored `local-sources/fixed-texts/<id>/` instead, deployed under
  `$JURISDICTION_PROPERS_DIR/fixed-texts/<id>/`: same file shape, applied on top
  of the committed overlay of the same id (`server-lib/overlays/private-root.js`).
  `test/contracts/private-fixed-root.test.js` fails if anything under
  `local-sources/` is tracked. Licensed VARIABLE text (Octoechos, Triodion, any
  file the path cascade reads) uses the same root and guards at
  `local-sources/variable-sources/<id>/<relPath>` /
  `$JURISDICTION_PROPERS_DIR/variable-sources/<id>/<relPath>` (GL-119; read by
  `resolveOctoechos`, `resolveTriodion`, `loadVariableSourceJSON`; contract
  `test/contracts/private-variable-root.test.js`). The propers tables
  (great-feast-variants, pentecostarion-sunday-overrides, daily-propers, …)
  are read per request through `propersFor(stack)` (`server-lib/sources/propers.js`;
  its module-level exports are the base files only), and Matins reads
  festal-matins/feast-canons through the cascade (GL-141;
  `test/contracts/propers-overlay-reach.test.js`).
- **Tone calculation:** Saturday Great Vespers uses the tone of the week that
  is ending (the preceding Sunday's tone), NOT the upcoming Sunday's tone.
- **Menaion injection:** `getSticheraDay()` splits Lord I Call stichera between
  Octoechos and Menaion; `getMenaionPrimary()` injects at glory slot in troparia.
- **General Menaion fallback:** when no day-specific stichera exist, falls back
  to generic texts by saint category with `(name)` substitution.

---

## Parallel Work (lanes)

Several Claude sessions often work this repo at once. Sessions sharing one
folder share `storage/oca.db`, :3000 and the test ports; git cannot merge the
binary DB. So work runs in lanes (plan: `projects/parallel-lanes/PLAN.md`):

- **Services lane — one session, main checkout, `staging`.** The ONLY session
  that commits `storage/oca.db`. Owns the coming weekend's services
  (choir-week → packet review → corrections) and integrating other lanes.
  Its DB fixes are migrations too; direct writes (corrections_log stamps,
  parish-admin picks) stay allowed here, and pre-push warns on other tables.
- **Code lanes — at most 2–3, each in its own worktree.** A DB change is a
  `storage/migrations/YYYY-MM-DD-<slug>.sql` file (rules:
  `storage/migrations/README.md`), applied locally with `scripts/db-merge.sh`.
  Commit the `.sql`, **never `oca.db`** — the pre-commit hook refuses it.
  To take staging's latest: `scripts/db-merge.sh --reset && git merge staging
  && scripts/db-merge.sh`.
- **Read-only lanes** (research, attribution, packet reading) may share the
  main checkout. They take NO measurements (scorecard, provenance, packet-diff,
  sweeps) while another lane is running tests or a server.
- **Before a push or a measurement:** no other session in this checkout is
  working, and `pgrep -fl "node .*server.js|--test"` is empty.
- **Closing a lane:** commit on its branch → the services lane merges it
  (`git merge --no-ff --no-commit <branch> && scripts/db-merge.sh && git commit`;
  db-merge applies its migrations, rebuilds the Raphaela layer if stichera
  changed, stages oca.db) → full gate once (`PREPUSH=full git push`) → remove
  the worktree, archive the session. A merged branch with its worktree still on
  disk is not closed.
- **The gate:** a plain `git push` runs the FAST pre-push (~5 s: smoke, drift
  guards, offline audit). CI runs everything else on the staging push
  (contracts, e2e, server audits, ratchets): read it with
  `gh run list --branch staging --limit 1`. Use `PREPUSH=full` for UI or
  risky pushes. **Production only via `scripts/promote.sh`**, which refuses a
  commit whose CI is not green (a push to main always runs the full gate too).

---

## Backlog (DispatchGraph)

The work backlog lives in `.dg/` as `GL-NNN` tickets (rules for agent lanes:
`.dg/docs/agent-rules.md`; refresh it with the `backlog-intake` skill).
`npm run backlog` (= `dg serve`) opens a local web board on :4737.
- Dragging a card or editing a ticket in the board rewrites `.dg/` files, the
  same as the `dg` CLI: commit and push them like any other change.
- A project that takes several tickets is a **milestone** ticket (label
  `milestone`) defined by an exit check; children point to it with `parent:`.
  `node .claude/skills/backlog-intake/milestones.js` shows progress. Template
  and rules: the `backlog-intake` skill.
- **Rounds:** `node scripts/dg-round.js` says which phase is due and runs it.
  **Review first (12-22):** open review work parks the Ready queue (`drain`;
  `resume` releases it), then ACT → RESOLVE → MEASURE → JUDGE, then FILL.
  One round at a time: `begin` claims the board, `end` frees it (`--run <code>`).
  Since 12-21 `act` lands the round's own verdicts: MERGE merges into staging
  and pushes, CHANGES goes back to the agents. BLOCK and production stay with
  Ryan. Antiochian work that cannot reach anyone yet may merge at a LIGHT
  tier (`mark --light`, label `turn-on-review`); GL-070 reviews it in full
  before the church goes live. Doc + scheduled-task prompt: `docs/dg-round.md`.
- The board's **Runs** page can start agent pickup. Don't start it until agent
  permissions are settled (`skip_permissions` is false; headless agents can't
  edit files or run tests).

---

## Reference Documents

- `office-vespers.pdf` — OCA rubrics, primary source for service structure logic
- `vespers-service-sheet.html` — target rendering style for HTML output
- `2026-0307-texts-vespers.pdf` — real service texts for March 7, 2026 (worked example)

---

## Liturgical Glossary

| Term | Meaning |
|------|---------|
| **Sticheron/Stichera** | Hymn(s) sung between psalm verses |
| **Kathisma** | One of 20 sections the Psalter is divided into |
| **Prokeimenon** | Versicle + verse sung before a reading |
| **Aposticha** | Stichera sung at the end of Vespers with specific psalm verses |
| **Troparion** | Short summary hymn for a feast or saint |
| **Theotokion** | Hymn in honor of the Theotokos (Virgin Mary) |
| **Dogmatikon** | Special theotokion for Saturday Vespers from the Octoechos |
| **Octoechos** | The "Eight Tones" book; 8-week cycle of resurrectional hymns |
| **Menaion** | Fixed-calendar saints' book; one volume per month |
| **Triodion** | Lenten/pre-Lenten moveable-feast book |
| **Pentecostarion** | Paschal cycle book (Pascha through All Saints) |
| **Soul Saturday** | Memorial Saturday for all departed; occurs several times/year |
| **Idiomelon** | A sticheron with its own unique melody (not borrowed) |
| **Tone** | One of 8 melodic modes; rotates weekly, governs Octoechos selection |
| **Great Vespers** | Full Vespers with Entrance, sung Kathisma, possibly OT lessons |
| **Daily Vespers** | Shorter Vespers without Entrance or lessons |
