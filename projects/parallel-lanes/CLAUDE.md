# Project: Parallel lanes

**Goal:** Let 3–4 Claude sessions work this repo at the same time without colliding on `storage/oca.db`, ports, or the push gate.
**Status:** active · started 2026-12-12 · branch: staging (no feature branch; see PLAN.md for which phases run in worktrees)

## Context boundary
In scope: test port assignment, `playwright.config.js`, `.githooks/pre-push`, `.github/workflows/ci.yml`, the migration runner and `/healthz`, how DB changes travel between branches, the lane rules, and the skills that open/close a session.
Out of scope: liturgical content, the assembler, rendering, any calendar or Menaion data. If a phase seems to need a content change, stop and say so.

## Key files
- `test/_shared/port-offset.js` — `offsetPort(base)`, `devBaseUrl()`; 0 in the main checkout/CI, 200×slot (1..8) in a worktree; `OCA_PORT_OFFSET` overrides
- `test/contracts/*.test.js` — 90 files, each `const PORT = offsetPort(NNNN);` (the ledger parses the base)
- `test/contracts/port-ledger.test.js` — asserts base-port uniqueness; regex `^const PORT = offsetPort\((\d+)\);`; INV-4 rejects bare literals
- `test/smoke.test.js` — `offsetPort(3099)`
- `test/_shared/server-stderr-tap.js` — wraps `child_process.spawn` for every test server
- `playwright.config.js` — e2e on `E2E_PORT || offsetPort(3080)`, `reuseExistingServer: false` (was 3098, which collided with patron-of-temple)
- `.githooks/pre-push` — the ~10-minute local gate (active hook; `.git/hooks/pre-push` is a dead copy)
- `.github/workflows/ci.yml` — `test` job + `audit-sweep` job; pinned to ubuntu-24.04 + Playwright Chromium install (green again 12-12)
- `scripts/*`, `audit/*`, `.githooks/pre-push` — dev/audit server = `OCA_BASE_URL`, else `devBaseUrl()` (:3000 + offset)
- `server-lib/storage/migrations.js` — `runMigrations` stops at the first failure and reports `{failed, pending}`; `getMigrationStatus()` feeds `/healthz` (fixed 12-12)
- `server-lib/boot/load-fixed.js` — logs a failed migration by file name at boot
- `storage/migrations/` — 22 files, all recorded; `test/contracts/migrations.test.js` INV-1 gates new ones

## Related memory / docs
- [[project_two_terminal_coordination_2026_07_07]] — the original "one terminal owns the DB" protocol
- [[project-concurrent-server-migration-contention]] — same-port servers hang; e2e :3098 collision 11-29
- [[feedback-measure-with-the-machine-quiet]] — "database is locked" made sweeps look nondeterministic
- [[project-migrations-abort-silently]] — 11 of 22 migrations never ran; a NEW one won't run either
- [[project-db-wal-commits-as-noop]] — checkpoint the WAL before committing the DB
- [[dev-workflow-staging-environment-and-smoke-tests]] — staging→main promotion, zsh refspec trap
- [[feedback-push-ssh-idle-timeout]] — verify the REMOTE after a push
- [[feedback-verification-false-greens]] — prove a probe CAN fail
- [[project-endpoint-snapshot-baseline-rotted]] — never re-baseline to go green

## Done when
- Two sessions (main checkout + one worktree) can run `npm run test:contracts` and `npm run test:e2e` at the same moment and both pass; forcing them onto the same ports makes one fail (falsified).
- `git push origin staging` takes about a minute locally; CI runs every check the old hook ran; main is promoted only from a staging SHA with green CI.
- `_schema_migrations` matches `storage/migrations/` (each of the 11 verified against data, not just recorded); a failing migration fails loudly and shows in `/healthz`.
- A DB change made on a worktree branch reaches staging as a `.sql` file, not a binary conflict.
- Lane rules written down and loaded where sessions will see them.

## Notes
Running log lives in NOTES.md. Plan + open questions in PLAN.md — read both first.
