---
name: backlog-intake
description: Refresh the DispatchGraph backlog (.dg/) from live state — run the full-year audit and drift:check, match every finding against existing tickets by their finding:<RULE> label, triage what is new into agent-ok / source-gap / needs-ruling / services-lane, and file or update tickets in backlog after the user approves. Use when the user wants to build, refresh or groom the backlog, asks "what should the agents work on", or after a sweep, a choir packet review or a church-caught defect turned up new work.
---

# Backlog intake

The backlog in `.dg/` is the ONE list of open work. Agents (`dg pickup`) take
only `ready` tickets labelled `agent-ok`; the user moves tickets from `backlog`
to `ready`. This skill keeps that list true: it re-derives findings from the
repo, matches them against what is already ticketed, and proposes the
difference. **It never moves a ticket to `ready` and never closes one.**

Agents work from the ticket alone (they cannot see project memory), so a
ticket's quality decides the quality of the fix. The audit has passed 0/0/0 on
defects later heard in church; a ticket whose only check is "the audit is
green" will be closed while still wrong.

## Default mode: GATHER → MATCH → TRIAGE → SHOW → WRITE

Never write tickets before the user has seen the whole proposed change set.

## Step 1 — Gather (a measurement: the machine must be quiet)

Root `CLAUDE.md`, "Parallel Work": no other session in this checkout is running
tests or a server, and `pgrep -fl "node .*server.js|--test"` is empty. If not,
stop and say so.

```bash
node server.js & SPID=$!          # audit:full needs :3000 — kill THIS pid after, never pkill
npm run audit:full                # 365 dates × all services — NOT the 214-date pre-push sample
npm run drift:check               # DB-layer drift; no rule ids
kill $SPID
```

Also collect what the audit cannot see:

- `gh run list --branch staging --limit 3` — a red CI tip is a ticket
  (`finding:ci`), ahead of everything.
- `npm run report:verification:prompt` — never-checked parts of the coming
  week's services. These are **services-lane** work, not agent tickets.
- `git status --short docs/` — untracked choir-PDF folders are services that
  were never compared (`services-lane`, `finding:packet`).
- Anything the user brings: a church-caught defect, a choir correction that
  turned out to be a code bug, a feature idea. Ask for the date, service and
  translation if they are missing.

## Step 2 — Match against the backlog

```bash
node .claude/skills/backlog-intake/match-findings.js        # or --json
dg search --label finding:drift                              # drift tickets, matched by hand
```

The helper groups the audit's unsuppressed findings by rule and compares each
group with tickets labelled `finding:<RULE>` (open and closed):

| State | Meaning | Action |
|---|---|---|
| `REGRESSION` | only closed tickets carry the label | new ticket, priority ≥ the old one, link the old id, say it came back |
| `NEW` | no ticket carries the rule | triage (Step 3) |
| `NEW-DATES` | the rule is ticketed, but these dates appear in no open ticket | same root cause → `dg issue comment` on the ticket; different cause → new ticket |
| `GONE?` | an open ticket's rule reported nothing | possibly fixed: comment with the run, **ask the user**; never close on this alone. Some open tickets cover findings the audit cannot see at all; check the ticket before suggesting anything |
| `KNOWN` | every date is in an open ticket | nothing to do |

Drift warnings have no rule ids: match them to `finding:drift` tickets by the
row ids (comm/sticheron numbers) in the ticket text.

Date matching is textual (a finding on 2027-02-02 is "covered" when an open
ticket mentions `2027-02-02` or `02-02`). Read the ticket before trusting it.

## Step 3 — Triage each new item into exactly one kind

Reuse `audit-driven-fix`'s buckets, mapped to labels:

| Kind | Signature | Labels |
|---|---|---|
| **structural** or **data-drift** with a check that can fail | wrong shape, order, key or row, and a render or contract test can show it | `agent-ok` |
| **source-incomplete** | the text is in no repo source (`reference/`, scrapes, orders, oca.db) | `source-gap` (never `agent-ok`) |
| **needs a ruling** | which saint, what the parish sings, an undecided rubric | `needs-ruling` |
| **services lane** | the coming weekend, choir packets, a hymn-text fix in oca.db, parish-admin picks | `services-lane` |
| **human action** | secrets, credits, Railway variables, licences | `human-action` |

Every ticket from an audit rule also gets `finding:<RULE>` (e.g. `finding:L40`);
drift `finding:drift`, CI `finding:ci`, packets `finding:packet`. Add one
service label (`vespers`, `matins`, `liturgy`, …). That label is how the next
intake recognises it.

**Warnings, not tasks.** Some findings are DELIBERATE gaps whose easy fix
produces a confidently wrong service. Read `docs/next-round-prompt.md` and the
rule's own comments before ticketing anything as `agent-ok`. Standing examples:

- L39 (October Fathers' Beatitudes): the fallback is required by contract
  INV-2; the fix is a source, not code.
- L40 / L43 (Great Feast Beatitudes): never delete the `!isSunday` guard; the
  renderer right-aligns troparia into 12 slots.
- M30 (02-02 post-Gospel intercession): genuinely undecided.
- D21 dates in `KNOWN_GLORY_GAPS`: a ruling, not a guess.

A finding inside a "sourcing programme" (D23's translation mix, 115 dates in
2026) is ONE ticket labelled `umbrella`, not one per date. The matcher treats an
open `umbrella` ticket as covering every date of its rule.

**Size.** One ticket = one branch the services lane can merge in a sitting.
Two items that touch the same file go in one ticket, or get
`dg issue depend` so they run in order. Declare the files with `--footprint
<path>:write`.

**Priority** follows service-correctness risk and the next date the service is
sung (render the NEXT occurrence), not ease. A date within ~3 weeks is `high`.

## Step 4 — Write each ticket to the template

```markdown
## Problem
<what is wrong, on which date(s), which service, base and/or Tyler
(?translation=st-john-damascus-tyler). Quote the audit message.>

Source: <audit:full run <runAt> rule <RULE> | drift:check | CI run <id> |
church/choir report from <who>, <date>>. Confirm it is still open before
changing anything.

## Done when
- <a render or contract test that FAILS today and passes after the fix>
- <year renders before/after, base and Tyler; only intended dates change>
- <the test is falsified: reintroduce the bug, watch it fail>
- DB change, if any, is a storage/migrations/*.sql file

## Out of scope
<what NOT to touch; the deliberate gaps nearby>
```

Blocked kinds (`source-gap`, `needs-ruling`, `human-action`) replace "Done
when" with **Blocked on** (the exact source or question) and **Action** (who
does what), plus "Once unblocked" if the follow-up is code. Create them with
`--human-review-required`.

Agent tickets also take `--context-doc docs/agent-rules.md` (dg resolves
context paths inside `.dg/` only; name repo files in the body instead).

## Milestones (multi-ticket projects)

A project that takes several tickets gets ONE milestone ticket. A milestone is
defined by a check, not by its children: it is done when its exit check
passes, however many tickets that took. Tickets get added as work goes, so
"all children closed" is a moving target and never the definition of done.

- Label `milestone` (plus a project label, e.g. `antiochian`), type `feature`,
  `--human-review-required`, never `agent-ok`. It stays in `backlog`; the user
  closes it by hand when the exit check passes.
- Children: `dg issue create … --parent <milestone>`; order among them with
  `dg issue depend`. Each child still merges on its own and leaves `staging`
  working. (`dg issue update` has no `--parent`: to adopt an existing ticket,
  add `parent: GL-NNN` to its frontmatter, or set it on the web board, then
  `dg validate`.)
- Design notes live in `projects/<slug>/PLAN.md` (the `new-project` skill);
  the milestone points there.
- A long programme is a CHAIN of milestones, one per phase, not one milestone
  with everything under it. Only the current phase's milestone exists; later
  phases stay as lines in PLAN.md until it closes.
- Keep 2–3 milestones open at most.

Template:

```markdown
## Outcome
<one sentence a parish would recognise: who can do what>

## Exit check
<runnable checks; the milestone is done when ALL pass. Prefer commands and
renders (contract tests, /api/... output, audit rule at 0, packet diff clean)
over judgment; a human confirmation is allowed when nothing else can see it.>

## Needed by
<a date and the service that sets it, or "none" and why>

## Out of scope
<what this milestone deliberately leaves to a later one>

## Plan
<projects/<slug>/PLAN.md, and children planned but not yet created>
```

**Rollup.** Run it in every intake, after the matcher:

```bash
node .claude/skills/backlog-intake/milestones.js            # or --json
```

It lists each open milestone with its children by status, days to "Needed
by", and its exit check, and flags `AT RISK` (needed within 21 days with
children open), `CHECK NOW` (every child closed: run the exit check), and
`NO CHECK` (no exit check written). Run a `CHECK NOW` milestone's exit check
and report the result. Never close the milestone: that is the user's call.

## Step 5 — Show, then write

Show the user one table, before any `dg` write:

| Action | Ticket | Kind / labels | Priority | Dates | Why |
|---|---|---|---|---|---|
| create | (new) | agent-ok, finding:D24 | high | 2027-05-13 | … |
| comment | GL-005 | | | 2027-11-21 new | same root cause |
| ask | GL-019 (GONE?) | | | | rule silent this run |

plus the full body of every new ticket. Write only on the user's go-ahead:

```bash
dg issue create "<title>" --type bug --priority high \
  --label agent-ok,finding:L40,liturgy --body-file <tmp.md> \
  --context-doc docs/agent-rules.md --footprint <path>:write
dg issue comment <id> "Intake <date>: also fires on <dates> (audit:full <runAt>)." --actor claude
dg validate
```

Everything lands in `backlog`. Never `dg issue prepare`, `move` or `complete`
from this skill: promoting to `ready` is the user's review step.

## Step 6 — Commit

Commit only `.dg/` changes, with a message that says what changed in the
backlog (e.g. "backlog intake: +3 agent-ok (D24 x2, L45), 1 regression (M19),
GL-019 possibly fixed"). Push when the user asks (default branch: staging).
Never commit `storage/oca.db` from this skill: it writes no DB rows.

## Anti-patterns

- Filing from memory, a handoff or `docs/next-round-prompt.md` alone instead of
  a fresh full sweep.
- Counts without dates ("L40 x5" alone is unactionable).
- One ticket per date for a single root cause, or one ticket for two causes.
- `agent-ok` on a source gap or a ruling. The agent will invent the text or
  guess the rubric.
- A "Done when" that is only "the audit passes".
- Closing a ticket because the rule went quiet.
- A milestone whose "done" is "all children closed", or one milestone for a
  whole multi-phase programme.
- Moving anything to `ready`.
