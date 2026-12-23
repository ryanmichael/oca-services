---
name: agent-review
description: Review a DispatchGraph ticket that an agent handed off to `review` (branch agent/<id>), check its claims independently on a trial merge of staging + the branch (before/after renders, the agent's tests, a falsification), give a verdict, and on the user's go-ahead merge it per the lane rules and close the ticket. With two or more tickets in review, runs scripts/review-train.js to check them all on one trial merge. Use when the user says "review GL-NNN", "review the queue", "check the agent's work", "is GL-NNN ready to merge", or a ticket reaches review.
---

# Agent review

An agent's handoff is a CLAIM. This skill turns it into evidence the user can
act on in one read: a verdict, a table of the ticket's "Done when" items with
how each was checked, and one question (merge, or send back). The user
should not have to read the diff or run anything.

It never merges, pushes or closes a ticket without the user's explicit
go-ahead in chat. Merge and push are separate go-aheads unless the user gives
both at once ("merge and push").

`<ID>` is the ticket id (GL-004); `<id>` is its lowercase form (gl-004), as in
the branch `agent/<id>`.

## Two or more tickets in review: run the train first

(Run unattended, this is the MEASURE + JUDGE half of the dg round:
`node scripts/dg-round.js measure`, then this skill on its report, then
`dg-round.js mark <ID> <VERDICT>`. See `docs/dg-round.md`.)

Review the whole queue in one pass. Don't check one branch at a time. One
command does Steps 2–4 for every ticket on ONE trial merge of staging + all
branches: one year render, then each ticket's tests and the falsification.

```bash
pgrep -fl "claude -p|node .*server.js|--test"     # must be empty (Step 0)
node scripts/review-train.js --all-review          # or: GL-046 GL-047
# Movable feasts: --years 2026,2027,2028.  Faster: --services vespers,vigil
```

It writes `reviews/train-<stamp>/train-report.md`: a table, then a section per
ticket with its Done-when list, red-flag paths, baseline growth, test and
falsification results, and every changed date. A date the ticket doesn't
name is flagged `(not named in the ticket)`. The script merges branches one
by one and re-renders those dates after each merge to pin each change on the
branch that made it. It also prints the merge commands in order.

Then, per ticket, do what the script can't: Step 1's reading (diff, red
flags, new liturgical text, migration guards), the falsification of each
narrowness guard (Step 4), and the verdict (Step 5). Re-run Steps 2–4 by hand
only for a ticket the report shows as `CONFLICT`, `WEAK` falsification,
`FAIL`, or with dates it doesn't name.

Report ONE verdict table for the batch (ticket | verdict | evidence) and ONE
question: which to merge. Merge the approved ones in the report's order,
complete them all, then make one bookkeeping commit and one push (Step 5).

## Step 0 — Preconditions (a measurement: the machine must be quiet)

```bash
dg issue show <ID> | head -3            # status must be review
git rev-parse --verify agent/<id>       # the branch exists
pgrep -fl "claude -p|node .*server.js|--test"   # must be empty
```

- Status `claimed` = the agent is still working: say so and stop. (On
  2026-12-15 GL-004 looked done in the terminal but was still claimed.)
- Anything from `pgrep`: an agent or another lane is running. Ask the user to
  stop pickup (`dg pickup stop`) or wait. Never kill another process.
- dg deletes the agent's worktree at handoff; the branch is what remains.

## Step 1 — Read (no servers yet)

1. The ticket: `cat .dg/issues/<ID>.md`. Note "Done when", "Out of scope", and
   the agent's handoff comment at the bottom.
2. The branch:
   ```bash
   git log --oneline staging..agent/<id>
   git diff --stat staging...agent/<id>
   git diff staging...agent/<id>
   git log --oneline agent/<id>..staging    # staging moved since? the trial merge covers it
   ```
3. Red flags. Any one makes the verdict at least CHANGES, unless the ticket
   asked for it:
   - files outside the ticket's scope or its "Out of scope" list
   - `storage/oca.db`, `.claude/`, `.githooks/`, `.dg/`, `package*.json`,
     `audit/*-baseline.json`, snapshot files, `KNOWN_*` / exemption lists
     (an escape hatch masks a whole class)
   - deleted, skipped (`.skip`, `todo`) or loosened tests
   - new liturgical text (hymns, readings, rubrics) without a cited repo
     source (agent rule 3). Grep the diff for added prose lines.
   - a stichera DB change without the Raphaela rebuild noted
   - a migration that guards nothing (`LIKE 'prefix%'` with no row check)
4. Baseline growth (agent rule 8). Run it on the branch, against the ticket:
   ```bash
   node scripts/baseline-growth.js --head agent/<id> --ticket .dg/issues/<ID>.md
   ```
   Exit 1 = an added entry the handoff never names: verdict CHANGES. Then read
   each `NEW FINDING` line: it is a finding nobody triaged. Render its dates
   in the coming year (Step 3 servers). A live defect hidden by the entry
   needs its own ticket before you merge, and a ticket that already owns it
   must actually cover that key (GL-042: GL-041's Done-when named only the
   older bucket, so it did not cover the hidden Lent 5 Monday key; filed GL-045).

## Step 2 — Trial merge in a throwaway worktree

Check what will LAND: staging with the branch merged, not the branch alone.

```bash
MAIN=$(git rev-parse --show-toplevel)
RW="$MAIN/../.review-worktrees/<ID>"
git worktree add --detach "$RW" staging
ln -s "$MAIN/node_modules" "$RW/node_modules"      # a worktree has none
git -C "$RW" merge --no-edit agent/<id>             # conflict → dg-round.js resolve <ID> (docs/dg-round.md), then review the new sha
( cd "$RW" && scripts/db-merge.sh )                 # only if the branch adds storage/migrations/*.sql
```

The merge commit lives only on the detached worktree; it is thrown away in
Step 6.

## Step 3 — Before/after renders

Two servers, ports clear of the worktree range (3200–4799) and AirPlay (5000).
Start each in the background and keep ITS pid; never `pkill`.

```bash
( cd "$MAIN" && node server.js --port 5101 ) & BEFORE=$!
( cd "$RW"   && node server.js --port 5102 ) & AFTER=$!
until curl -sf localhost:5101/healthz >/dev/null && curl -sf localhost:5102/healthz >/dev/null; do sleep 1; done
```

(The main checkout is the "before" only if its working tree matches staging
for code: check `git status --short` shows no code changes.)

Then diff with `.claude/skills/agent-review/render-diff.js`:

- **The ticket's own dates**, every field, base and Tyler, each service the
  ticket names (vespers, vigil, matins, liturgy). The changes must be exactly
  what the ticket asks for, and must match what the agent's handoff says.
- **The whole year(s)** for any change to `assemblers/`, `calendar/`,
  `server-lib/sources/`, generators or the DB: the ticket's years (movable
  feasts: the NEXT year too), the services it touches, base and Tyler. With
  `--fields label` for a heading change, or every field otherwise. Anything
  outside the ticket's dates is a finding: list each date.

```bash
node .claude/skills/agent-review/render-diff.js --before http://localhost:5101 \
  --after http://localhost:5102 --from 2026-01-01 --to 2027-12-31 \
  --services vespers,vigil --translations base,st-john-damascus-tyler --fields label
```

Also re-render any date the agent named as a risk ("moved under wider rules")
and confirm it did not move.

`/api/vigil` answers 404 on nights with no Vigil; render-diff reports those as
"errored identically on both sides", which is not a change.

## Step 4 — Tests and falsification

In the trial worktree (its test ports are offset automatically):

```bash
cd "$RW"
node --require ./test/_shared/server-stderr-tap.js --test <the agent's new/changed test files>
```

Then falsify it yourself, whatever the handoff says: put the source files (not
the tests) back to staging, run the same tests, and they MUST fail; then
restore.

```bash
git checkout staging -- <changed source files>
node --require ./test/_shared/server-stderr-tap.js --test <test files>   # expect FAIL
git checkout HEAD -- <changed source files>                              # restore the merge
git status --short    # must be clean (apart from the node_modules link)
```

A test that still passes with the fix removed proves nothing: verdict CHANGES.

**Falsify every guard the handoff claims, not only the main test.** For a
narrowness guard ("the rule stays narrow"), widen the rule the way the
handoff says it was tested (drop the condition), run the test, and run the
year diff on the widened rule. If the year diff moves dates but the test
stays green, the guard doesn't guard: verdict CHANGES, naming the dates.
(GL-004, 2026-12-15: dropping `mixedSection` moved 2026-02-27 and
2027-03-19, yet INV-4, which covered other dates, stayed green.)

**Start from the agent's `falsify-guards` table** (agent rule 9; since
2026-12-21). Re-run it on the trial worktree: `node scripts/falsify-guards.js
--base staging` (it mutates each condition the branch adds and runs the
changed tests). Every SURVIVED line needs a test or a convincing reason in the
handoff ("changes no render": check it with the year diff on that mutation).
A survivor with neither is CHANGES, and the To fix names the mutation. Then
spend your own falsification on what the script cannot see: guards in data
(JSON knobs, migration WHERE clauses), ternaries, and the main test.

**Converter tickets** (Antiochian Guide files): re-run
`node scripts/antiochian/corpus-run.js --kind <K>` in the trial worktree and
compare with the handoff's numbers (agent rule 10).

Shell: this machine's shell is zsh, which does not split `$VAR` into words.
Write file lists out, or use an array; `git checkout staging -- $SRC` with
two paths in `$SRC` reverts NOTHING and the "falsification" passes.
Don't run the full `test:contracts` here; CI runs it on the push (Step 5).

Stop both servers by pid: `kill $BEFORE $AFTER`.

## Step 5 — Verdict, then act only on the go-ahead

**Review tier** (Option E, 2026-12-21; `scripts/lib/review-tier.js`). The
train marks each ticket `light` or `full`. LIGHT = Antiochian work that cannot
reach anyone yet (church not turned on; no base/Tyler render change; no red
flag, migration or shared surface such as the UI or the day list; tests pass
and fail with the change removed). For a light ticket the code bar is the
same, but a question of Antiochian *practice* you cannot settle from the repo
may be listed as "Deferred to turn-on: 1. …" instead of forcing BLOCK; merge
it with `node scripts/dg-round.js mark <ID> MERGE --light`, and `act` labels it
`turn-on-review` for the full review GL-070 runs before the church goes live.
A full-tier ticket is judged as below. Once Antiochian is live there is no
light tier.

Report in this shape:

- **Verdict:** MERGE / CHANGES / BLOCK, in one line.
- **Done when** table: each item | met? | evidence | checked by me, or the
  agent's claim only.
- **Outside the ticket:** render changes on other dates, red flags, anything
  the agent "saw along the way" (offer those as new tickets; don't fix them).
- **One question:** "Merge GL-NNN into staging?" (or what must change).

Record the verdict on the ticket either way:
`dg issue comment <ID> "Review <date>: <verdict>; <evidence summary>" --actor claude`

**On "merge"** (lane rules, root CLAUDE.md "Closing a lane"), in the main
checkout:

```bash
git merge --no-ff --no-commit agent/<id> && scripts/db-merge.sh && git commit
```

Commit message: `Merge agent/<id>: <ticket title> (<ID>)` + the attribution
line. Stage the `.dg/` changes for the ticket in the same commit.

**On "push"**: push ONCE per review session, after every approved branch is
merged and every ticket completed. Don't push between merges.

```bash
# for each merged ticket:
dg issue complete <ID> --commit <merge sha> --summary "<one line>" --actor claude
# then one bookkeeping commit for all of them, and one push:
git add .dg && git commit -m "chore(dg): GL-a, GL-b done (merged <sha>, <sha>)"
git push origin staging                      # FAST tier, about 1 min
git ls-remote origin refs/heads/staging      # must equal HEAD; the exit code is not proof
gh run list --branch staging --limit 1       # CI is the full gate for this push
git branch -d agent/<id> ...
```

Plain `git push` runs the FAST pre-push. CI runs the full set on the push
(contracts, e2e, server audits, ratchets) and `scripts/promote.sh` refuses
any commit whose CI is not green, so the local `PREPUSH=full` (about 10 min,
quiet machine) only repeats CI. Use it only when the merge touches UI
(`public/`, booklet or print CSS), as root CLAUDE.md asks. If CI goes red,
fix it on staging before anything else merges.

Never `dg issue merge` (it merges without the lane steps), never move the
ticket to `verification` (that starts a second agent on a branch already
reviewed), never promote.

**On "send it back"**: comment exactly what failed and how to check the fix,
then `dg issue move <ID> ready`. Check that the next run starts from the
existing `agent/<id>` branch.

## Step 6 — Clean up (always, whatever the verdict)

```bash
kill $BEFORE $AFTER 2>/dev/null
git worktree remove --force "$RW"
git worktree prune
```

## Anti-patterns

- Reporting the agent's numbers as yours. Every "met" says who checked it.
- Reviewing the branch alone instead of the trial merge with staging.
- Skipping the falsification because the handoff says it was done.
- A year diff on one translation only, or Vespers only when the ticket also
  changes the Vigil.
- Fixing things during review. Findings go back to the agent or into new
  tickets; the reviewer doesn't patch the branch.
- Measuring while an agent or another lane is running.
