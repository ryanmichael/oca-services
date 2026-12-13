# Plan — Parallel lanes

## Goal
Ryan can run a "this week's services" session plus 2–3 other sessions at once. They don't break each other's tests or measurements, don't fight over `oca.db`, and don't wait 10 minutes for each other's pushes.

## Why (measured 2026-12-12)
- ~30 of the last 40 top-level sessions ran in the main checkout on `staging`. That is what shares `oca.db`, :3000 and the test ports. Worktrees each have their own `oca.db` copy, so between worktrees only the **ports** collide.
- `oca.db` is in 50 of the last 189 commits (26%) and cannot merge. No migration has been added in 60 days; DB fixes are written directly.
- The pre-push hook takes ~10 minutes and repeats most of CI. CI already runs validate, smoke, contracts, audit:offline, contract-check (non-blocking) and the strict audit. It does **not** run e2e, packet-diff, provenance, or the three drift guards.
- Every worktree branch has merged (10/10), but 8 worktrees (2.7 GB) and 5 "unread" sessions were never closed out.

## Before starting (when the Holy Fathers session is idle)
- [ ] `list_sessions`: no session is working in this checkout; `pgrep -fl "node .*server.js|--test"` is empty.
- [ ] `git status` clean apart from the known untracked `docs/` folders; staging == origin/staging.
- [x] Commit this `projects/parallel-lanes/` folder (it is untracked right now).
- [ ] Ask Ryan: remove the 8 merged worktrees (`.claude/worktrees/*`) and archive their sessions?

## Phases

Phases 1, 2 and 4 touch different files and can run **in parallel** (use this project to try the lanes out). Phase 3 needs CI to be trustworthy first. Phase 5 needs Phase 4.

| # | Phase | Size | Where it runs | Depends on |
|---|---|---|---|---|
| 1 | Write the lane rules | S | main checkout | — |
| 2 | Per-worktree ports | M | worktree | — |
| 3 | Fast pre-push, full CI | S–M | worktree | CI green check (3a) |
| 4 | Fix the migration runner | M | **main checkout = DB owner** | — |
| 5 | DB changes travel as `.sql` | M | main checkout | 4 |
| 6 | Session open/close glue | S | main checkout | 1 |

### Phase 1 — Lane rules (docs only)
- [x] Add a short "Parallel work" section to the root `CLAUDE.md`:
  - **Services lane:** one session in the main checkout on `staging`. It is the only one that writes or commits `oca.db`. It owns the coming weekend's work: choir-week → packet review → corrections.
  - **Code lanes (max 2–3):** each in its own worktree. Code only; no DB writes until Phase 5 lands, then DB changes only as migration files.
  - **Read-only lanes:** may share the main checkout on a cheaper model. No measurement (scorecard, provenance, packet-diff, sweeps) while another lane is running tests.
  - **Closing:** commit on the branch → the services lane merges into staging → one full gate → push → remove the worktree, archive the session.
- [x] Feedback memory + MEMORY.md line for the lane rules.

### Phase 2 — Per-worktree ports
- [x] `test/_shared/port-offset.js`:
  - `offsetPort(base)` returns `base + OFFSET`.
  - OFFSET is 0 in the main checkout. In a worktree it is a stable hash of the worktree path → one of ~8 slots, spaced 200 apart and kept clear of the 3000–3199 base range.
  - `OCA_PORT_OFFSET` overrides it.
  - The offset is printed once per run.
- [x] Codemod the 90 contract files: `const PORT = 3177;` → `const PORT = offsetPort(3177);` plus the require. Use a python/node script, **not** a zsh one-liner with template literals (see the concurrent-server memory: zsh ate `${}` and broke 58 files once).
- [x] Update `port-ledger.test.js` to parse `offsetPort\((\d+)\)`. Keep INV-3 (the detector fails on an empty set). Add 3000 and the new e2e port to its reserved list.
- [x] `test/smoke.test.js` 3099 → `offsetPort(3099)`.
- [x] `playwright.config.js`:
  - Move the default off 3098, which is patron-of-temple's contract port (e.g. 3090), and wrap it in the offset.
  - `reuseExistingServer: false`, so e2e never borrows another session's server.
- [x] Dev/audit server: `.githooks/pre-push`, `scripts/choir-packet-diff.js`, `scripts/provenance-sweep.js` and `audit/endpoint-audit.js` read `OCA_BASE_URL`, falling back to `http://localhost:${3000+OFFSET}`. There are 14 hard-coded `:3000` refs in `scripts/` + `package.json`; grep all callers.
- [x] **Verify:**
  - Run `test:contracts` + `test:e2e` in the main checkout and in a worktree **at the same time**: both green.
  - Falsify: force both to `OCA_PORT_OFFSET=0`; one must fail.
  - Record both results in NOTES.md.

### Phase 3 — Fast pre-push, full CI
- [x] **3a. Is CI trustworthy?** No: red since 10-08 on setup alone; fixed `d0a020c`/`2d457fb`, see NOTES.
  - `gh run list --branch staging --limit 20`: is it green, and has anyone been reading it?
  - Do the ratchets work from a clean clone? `audit:packet-diff:check` may need packet files under the untracked `docs/` folders. If it can't run in CI, it stays in pre-push.
- [x] Add to `ci.yml`:
  - `test` job: `audit:plural-address`, `audit:glory-theotokion`, `audit:movable-projection` (check whether these need a server).
  - `audit-sweep` job (has a server): `audit:endpoints`, `audit:packet-diff:check`, `audit:provenance:check`.
  - New `e2e` job: Playwright with browsers installed.
  - Raise `timeout-minutes` where needed.
- [x] `.githooks/pre-push`:
  - Default **fast** tier: validate + `npm test` + `audit:offline` + the three drift guards. Target ~1 min.
  - `PREPUSH=full` runs today's whole hook.
  - Pushes to `main` always run full until CI has a track record.
- [x] `scripts/promote.sh <sha>`:
  - Refuses unless CI on that staging SHA is green (`gh run list --commit`).
  - Pushes with `"${C}:refs/heads/main"` (braced; zsh trap).
  - Verifies the remote with `git ls-remote`, not the exit code.
- [x] **Verify:** (see NOTES: promote refusals all verified; CI red-on-failure shown by the e2e job itself)
  - A deliberately failing contract test on a scratch branch fails CI and is blocked by `promote.sh`.
  - A clean push to staging finishes locally in ~1 min.

### Phase 4 — Migration runner (DB owner lane; not during a packet crunch)
- [x] Verify each of the 11 unrecorded migrations against the data. Two are already verified (2640 commemoration exists; 09-13 rows). Record a migration only when its effect is confirmed present. Anything not present is a finding: tell Ryan, don't apply it blind.
- [x] `runMigrations`:
  - Wrap each file so a failure names the file.
  - Stop loudly instead of silently skipping the rest.
  - Return `{applied, failed}`.
- [x] `/healthz` (or `/healthz?detail=1`) reports migration state; `load-fixed.js` stops claiming it does when it doesn't.
- [x] Contract test: a deliberately broken migration in a temp dir surfaces in the result and the health output (prove it can fail).
- [x] Checkpoint the WAL before committing the DB.

### Phase 5 — DB changes travel as `.sql`
- [x] Rule: every DB change is a new `storage/migrations/YYYY-MM-DD-<slug>.sql`, applied with `npm run migrate`. No more direct `sqlite3` writes for committed fixes.
- [x] `scripts/db-merge.sh`: on an `oca.db` merge conflict, take staging's DB (`--ours` while on staging), run `npm run migrate`, checkpoint, `git add`. Document it in the lane rules.
- [x] pre-push warning when `storage/oca.db` changed in the pushed range but no file under `storage/migrations/` did.
- [x] Check the corrections_log stamp step (`af99c5e`: the stamp dirties the DB): make it a migration too, or keep it as the one services-lane-only exception.
- [x] Check the Tyler Raphaela rebuild (`raphaela-parish-build.js`) still runs after a stichera migration.
- [x] **Verify:** a worktree branch adds one harmless `.sql`; merging it into staging needs no binary conflict, and the change is present after `migrate`.

### Phase 6 — Session open/close glue
- [x] `session-handoff` skill: add a closing checklist (merged? worktree removed? session archived?).
- [x] `next-round-prompt` skill: output a **lane list** for the week (services lane + up to 3 code lanes, each with its files), so Monday planning starts the parallel sessions directly.
- [x] `choir-packet-review` skill: fan out one subagent per service in the packet. This is read-only; one server, nothing else running.
- [ ] (Not done; needs Ryan's OK to create a recurring task) Optional: a Monday-morning scheduled task that runs `report:verification:prompt` and drafts the lane list.

## Open questions
- ~~Remove the merged worktrees?~~ Done 12-12: 7 removed on Ryan's OK (branches kept). Their 7 sessions archived 12-12.
- Does the packet-diff ratchet need untracked packet files, and should those be committed or the ratchet stay local? (Phase 3a finding → Ryan)
- Any of the 11 migrations whose effect is NOT in the data: apply, rewrite, or drop? (Phase 4 finding → Ryan, Connie if it's a text)
- Timing: avoid Phases 3–5 during the Holy Fathers (12-19/20) and Nativity (12-24/25) crunch? Phases 1–2 are safe any time.

## Verification (whole project)
- `npm test && npm run test:contracts && npm run test:e2e` in two checkouts at once
- CI green on the staging SHA, `promote.sh` refuses a red one
- `sqlite3 -readonly storage/oca.db "select count(*) from _schema_migrations"` == `ls storage/migrations | wc -l`
- `npm run scorecard` unchanged before/after (machine quiet, run twice)
