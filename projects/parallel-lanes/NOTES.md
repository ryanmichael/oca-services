# Notes — Parallel lanes

Running log, newest first. Record decisions **with rationale** and dead-ends (so they aren't re-tried).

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
