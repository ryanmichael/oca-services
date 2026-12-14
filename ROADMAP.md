# Roadmap — DEPRECATED (2026-12-13)

This tracker stopped moving on 2026-06-06 and no longer says where the project
is. Don't plan from it.

**Where to look instead**

| For | Read |
|---|---|
| What's open, by severity and deadline, and this week's lanes | [`docs/next-round-prompt.md`](./docs/next-round-prompt.md), regenerated with the `next-round-prompt` skill |
| Strategy and posture | [`ASSESSMENT.md`](./ASSESSMENT.md) |
| How parallel work runs | root [`CLAUDE.md`](./CLAUDE.md), "Parallel Work" |
| Per-feature workspaces | [`projects/README.md`](./projects/README.md) |
| Tracked defects | GitHub issues |

**History.** The full tracker, including the Phase 2/3 modularize arc that
`docs/refactor-assembler.md` and `docs/refactor-server.md` refer to, is in git:

```bash
git show 2068d7d:ROADMAP.md
```

**What became of the unchecked items** (as of 2026-12-13). Those still worth
deciding moved to "Longer horizon" in `docs/next-round-prompt.md`.

- *Per-jurisdiction route prefixes* (the old "Next"): built.
  `/oca/…`, `/rocor/…`, `/antiochian/…` in `server-lib/routes/index.js`.
- *Weeks 6–8, LLM-assisted Menaion authoring*: not built as planned. Menaion
  coverage went through the `menaion-ingest` skill, the Raphaela parish layer
  and the rescrape harness instead; `audit/llm-judge.js` only judges.
- *Weeks 8–12, the choir feature*: built in other forms (Choir Mode, booklets
  and density tiers, the parish switcher and overlays, the choir-week →
  packet-review pipeline). Recruiting five founding choir directors across
  five jurisdictions was not started.
- *Distribution* (bishop letter, seminary outreach, podcast, Reddit post): not
  started.
