# Notes — Parallel lanes

Running log, newest first. Record decisions **with rationale** and dead-ends (so they aren't re-tried).

## 2026-12-12 (later) — Phase 1 + Phase 4 done
- Phase 1: lane rules added to the root `CLAUDE.md` ("Parallel Work (lanes)") + memory `feedback_parallel_lanes`.
- Phase 4, verification of the 11 unrecorded migrations. Each was applied to a scratch copy and every table diffed:
  - 10 change nothing on re-apply. Their UPDATE/DELETEs are already in effect and their INSERTs hit occupied slots.
  - All 37 deleted ids are gone. The Beheading afterfeast (comm 2640) has its 4 troparia. The 9-13 Lord I Call copies are present.
  - Five inserted texts "missing" by prefix were re-translated, not missing. The rows these migrations inserted (ids 10799–10813) now hold the same hymns from the later Raphaela rollout.
  - `n1-0718-0903-1011` adds one row on re-apply: Philip's Theotokion on comm 2095. It WAS applied (row 10807 exists at `f8993ab`). The 10-08 Holy Fathers fix (`29f834b`) then deliberately moved Philip/Theophanes off 2095. Re-running it would put Philip's Theotokion back on the Fathers, so it must never run.
  - Decision: record all 11 as applied, and only those. Table-by-table diff vs the pre-change copy: only `_schema_migrations` changed.
- Runner: stops at the first failure and reports `{failed: {file, error}, pending}`. It rolls back a half-open transaction. `getMigrationStatus()` feeds `/healthz` (`migrations: {ok, failed, pending}`; still HTTP 200, `ok` = alive). `npm run migrate` exits 1 on failure.
- `/healthz` stays 200 on a failed migration, so Railway deploys aren't blocked by it. The gate is the contract test (`test/contracts/migrations.test.js` INV-1), which fails before push/CI. Making healthz 503 would turn a bad migration into a failed deploy; Ryan's call.
- Falsified:
  - INV-1 failed on the pre-fix DB, naming `afterfeast-beheading`.
  - A probe `zzzz-probe-broken.sql` made `/healthz` report `ok:false` with the file name, and the boot log printed it.
  - Probe removed; DB byte-identical afterwards.

## 2026-12-12
- Scaffolded while the "Holy Fathers Sunday" session was working in the main checkout. Nothing committed, no branch cut, so that session isn't disturbed.
- Measured starting point:
  - 30 of the last 40 top-level sessions ran in the main checkout.
  - `oca.db` is in 50/189 commits over 60 days.
  - 0 migrations added in 60 days; `_schema_migrations` = 11 of 22 files.
  - 90 contract files with literal `const PORT = NNNN`.
  - e2e default 3098 collides with patron-of-temple's contract port.
- Worktrees already isolate the DB: each one has its own git-tracked `oca.db`. Only ports collide between worktrees. Collisions *inside* the main checkout (locks, WAL, :3000) are solved by the lane rule, not by tooling.
- Decided against swarms, a hosted merge queue, and per-agent containers. For one person with a weekly service deadline, these three are enough: lanes, port offsets, a CI-heavy gate.
