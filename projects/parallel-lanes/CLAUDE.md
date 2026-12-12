# Project: Parallel lanes

**Goal:** Let 3–4 Claude sessions work this repo at the same time without colliding on `storage/oca.db`, ports, or the push gate.
**Status:** active · started 2026-12-12 · branch: staging (no feature branch; see PLAN.md for which phases run in worktrees)

## Context boundary
In scope: test port assignment, `playwright.config.js`, `.githooks/pre-push`, `.github/workflows/ci.yml`, the migration runner and `/healthz`, how DB changes travel between branches, the lane rules, and the skills that open/close a session.
Out of scope: liturgical content, the assembler, rendering, any calendar or Menaion data. If a phase seems to need a content change, stop and say so.

## Key files
- `test/contracts/*.test.js` — 90 files, each `const PORT = NNNN;` (literal; the ledger parses it)
- `test/contracts/port-ledger.test.js` — asserts port uniqueness; regex `^const PORT = (\d+)` must keep matching
- `test/smoke.test.js` — port 3099
- `test/_shared/server-stderr-tap.js` — wraps `child_process.spawn` for every test server
- `playwright.config.js` — e2e on `E2E_PORT || 3098`, `reuseExistingServer: !CI` (3098 is also patron-of-temple's contract port)
- `.githooks/pre-push` — the ~10-minute local gate (active hook; `.git/hooks/pre-push` is a dead copy)
- `.github/workflows/ci.yml` — `test` job + `audit-sweep` job
- `scripts/choir-packet-diff.js`, `scripts/provenance-sweep.js`, `audit/endpoint-audit.js` — hard-code `http://localhost:3000`
- `server-lib/storage/migrations.js` — `runMigrations` loop, no try/catch
- `server-lib/boot/load-fixed.js:226` — swallows the migration failure
- `storage/migrations/` — 22 files, 11 recorded in `_schema_migrations`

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
