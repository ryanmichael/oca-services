# Prompt: a "factory floor" view for the DispatchGraph board

Paste everything below the line into a new Claude Code session. Start it in
`/Users/ryanmurphy/claude-code/DispatchGraph` (where the board's code lives);
it will also read `/Users/ryanmurphy/claude-code/oca-services`.

---

I run a small "software factory": AI agents build tickets from a backlog, an automated review train checks them, and I (or Claude, under a standing go-ahead) merge what passes. The board shows tickets, but I can't see at a glance **what the factory is doing**: what's in flight, what's stuck and on whom, how fast work moves, and what's waiting for me. I want a lightweight, high-level view for that.

Your job: **research how "Dark Factory" (lights-out, agent-run) software development is tracked, then propose how to add a lightweight version of that view to our board.** Research and design only. Stop for my pick before building anything.

## The two repos

1. **DispatchGraph** (`~/claude-code/DispatchGraph`, my own tool). A ticket tracker for agent work: `packages/cli` (`dg`), `packages/core`, `packages/filesystem-store`, `packages/runtime` (agent pickup), `packages/web` (`dg serve`, a local board on :4737 with Board, Plans, Runs, Metrics and Settings pages). It has its own backlog (DG-NNN tickets). Read its README/CLAUDE.md/AGENTS.md first, and **look at what the Runs and Metrics pages and `dg metrics` already show** before proposing anything new.
2. **oca-services** (`~/claude-code/oca-services`, Gladsome Light, the project the factory works on). Its backlog is `.dg/` (GL-NNN tickets). The factory's loop is defined here:
   - `docs/dg-round.md` and `scripts/dg-round.js`: the round's phases FILL → BUILDING → MEASURE → JUDGE → WAITING (run `node scripts/dg-round.js` for a live read; it is read-only without arguments). A scheduled task runs a round every 3 hours.
   - `dg pickup --labels agent-ok`: two agents at a time, each on its own branch `agent/<id>`.
   - `scripts/review-train.js` → `reviews/train-<stamp>/train-report.md`: trial merge, year renders, tests, falsification, a verdict per ticket (MERGE / CHANGES).
   - `.claude/skills/agent-review/SKILL.md`: how a verdict becomes a merge, or a send-back with a comment.
   - `.claude/skills/backlog-intake/milestones.js`: milestone progress (a milestone = an exit check; children point to it with `parent:`).
   - Lane rules: root `CLAUDE.md` ("Parallel Work"). Merges land on `staging`; CI runs the full gate (`gh run list --branch staging`); production only via `scripts/promote.sh` with my OK.
   - Batching rule: **one agent per code area** (assembler/calendar · overlays and attribution · converters and scripts · routes and pages), enforced with ticket dependencies.
   - Human gates: tickets labelled `human-action`, `needs-ruling` or `services-lane`, and dg's "Human blocked" state.
   - Where state lives: `.dg/issues/*.md` (frontmatter: status, labels, depends_on, parent), `.dg/.project/events.jsonl` (every claim, move, comment, completion, with times), git branches `agent/*`, the train reports, CI runs, and `git log staging` vs `main` (unpromoted work).

## Research (cite every source with a link and date; mark anything you could not confirm)

1. What people mean by "Dark Factory" / "lights-out" software development in 2025–26: the levels of autonomy, who uses the term, and what the human's role becomes.
2. How such factories are **tracked and observed**: the metrics and views practitioners actually use for agent fleets, and the manufacturing ideas they borrow:
   - flow: WIP, queue age, cycle time per stage, throughput;
   - first-pass yield (here: tickets merged without a send-back), rework rate;
   - human touch points and the time work waits on a human;
   - andon-style "stop the line" signals, value-stream maps, takt.

   Name the tools and open-source projects doing this, and what their screens show.
3. Which of those carry over to a two-agent factory with one human, and which are overkill.

## Design (map the research onto our data)

- For each proposed signal, say which existing source computes it (frontmatter, events.jsonl, train reports, git, `gh`), or that it is missing and what would have to record it.
- Propose ONE screen I can read in ten seconds. For example:
  - the stations left to right (Backlog → Ready → Building → Review → Merge → CI → Staging → Production) with counts and the age of the oldest item;
  - an andon strip: what is stuck, on whom (agent, review, me), and why;
  - this week's throughput and first-pass yield;
  - progress per milestone;
  - the code areas with which agent is in each.
- Where to build it: a new page in DispatchGraph's web package (generic, for any project), a project-specific page or script in oca-services, or both (a generic page plus a project hook for things like the round phase). Give the trade-offs and a recommendation.
- Keep it lightweight: read-only, no new services, no database, computed from files that already exist where possible.
- A wireframe (an ASCII sketch or a small static HTML mockup with fake data).

## Constraints

- **Read-only toward both backlogs.** Never move cards, edit `.dg/` files, or stash or revert `.dg/` (a pickup worker may be running and would re-claim a reverted ticket). Run `dg` commands only if they are read-only.
- Don't start servers on :3000, :4737 (already running), 5101/5102 or 3200–4799, and run no tests or measurements in oca-services: agents may be using the machine.
- oca-services is a public repo with licensed liturgical texts kept out of it; the view must show ticket titles and metadata only, never any ticket's licensed content. (Titles are fine.)
- If you write files, write them in DispatchGraph on a new branch, or in oca-services under `docs/` only. Commit nothing to oca-services' `staging`.
- Follow each repo's CLAUDE.md.

## Deliverables

1. A research memo with sources (DispatchGraph `docs/` on a branch, or a Claude doc).
2. The design: signals → data sources → the screen, with the wireframe and where it lives.
3. A ticket breakdown, smallest useful slice first, written as DG-NNN tickets (draft them; create them only if I say so).
4. Stop and ask me which slice to build.
