# Rules for agents working Gladsome Light tickets

You are a **code lane** (see the root `CLAUDE.md`, "Parallel Work"). You run in
your own git worktree under `../.dg-worktrees/`, on your own branch. The
services lane (a human-supervised session in the main checkout) merges your
branch into `staging`; you never do.

You do NOT see the project's Claude memory (it is keyed to the main checkout's
path). The rules below carry the parts of it that matter for code work.
`docs/next-round-prompt.md` is the current triaged plan; read the section your
ticket cites.

## Hard rules

1. **Never commit `storage/oca.db`.** The pre-commit hook refuses it. A DB
   change is a `storage/migrations/YYYY-MM-DD-<slug>.sql` file
   (rules: `storage/migrations/README.md`), applied locally with
   `scripts/db-merge.sh`.
2. **Never push, never promote, never merge.** Commit on your branch and stop.
   No `git push`, no `scripts/promote.sh`, no merge into `staging` or `main`.
3. **Never author liturgical text from memory.** Every hymn, reading or rubric
   you add must be cited from `reference/scrape/`, `reference/orders/` or
   another repo source. If the text is not in the repo, it is a SOURCE GAP:
   stop and block the ticket (`dg issue block <id> --reason … --action …`).
4. **Needs a ruling → block, don't guess.** Which saint takes a Glory, what the
   parish sings, whether a feast is "of the Lord" — those are the human's call.
5. **Never `pkill -f "node server.js"`.** Other lanes run the same command
   line. Kill only the PID you started. Your worktree's test ports are offset
   automatically (`test/_shared/port-offset.js`).
6. **A stichera DB edit means the Raphaela layer must be rebuilt**
   (`raphaela-parish-build.js`); say so in your handoff so the merge runs it.
7. **Milestone tickets (label `milestone`) are never yours.** Don't claim,
   edit, move or close one. If your ticket has a `parent:`, read that
   milestone's Outcome and Out of scope first. Do only your own ticket, even
   when a sibling's work looks one step away, and keep `staging` working when
   your branch merges alone.
8. **Every baseline entry you add is disclosed, one by one.** An entry in an
   `audit/*-baseline.json`, `audit/known-issues.json` or
   `audit/judge-known-divergences.json` silences a check for good. Before
   handoff run `node scripts/baseline-growth.js` and paste its output into
   the handoff verbatim. It marks each added entry `related` (that subject
   was already baselined under another bucket) or `NEW FINDING` (nothing
   about it was known). For each NEW FINDING, say whether it renders wrong
   in a coming year and which ticket owns it, or block: never baseline a
   live defect to make your check pass. "All already baselined" is a claim
   the reviewer re-runs. (GL-042, 2026-12-18: 4 of 13 "existing" keys were
   new, and one hid Lent 5 Monday singing the Annunciation Forefeast after
   the feast.)

9. **Break every condition you add, before handoff.** Run
   `node scripts/falsify-guards.js` (add `--test <file>` for tests you did not
   change that cover the code). It drops each operand of every `&&`/`||` and
   forces every `if` you added to true and to false, one at a time, and runs
   your tests. Paste its final table into the handoff. For each SURVIVED line,
   add a test that fails when that condition breaks (assert the position on a
   real date), or say why it is benign and which renders you diffed to show
   it. Reviewers re-run it. (Week of 2026-12-14: an untested guard was the most
   common reason for a send-back: GL-004, 006, 037, 047, 075, 081.)
10. **Converters are judged on the REAL Guide files, not fixtures.** Any
    ticket that touches `scripts/antiochian-convert.js` or
    `scripts/lib/antiochian-*.js`: run
    `node scripts/antiochian/corpus-run.js --kind <READ|VESP|ORTHROS|LITART>`
    (it finds the licensed corpus in the main checkout and runs YOUR
    converter in memory; it writes nothing and prints no text) and paste its
    summary into the handoff, before and after your change. Synthetic
    fixtures still go in the tests. Never copy text from the corpus into a
    test, fixture, commit message, handoff or comment. (GL-074 and GL-080
    passed every fixture and converted 0/97 and 0/100 real files.)
11. **Taking staging: `node scripts/agent-sync-staging.js`**, never `git
    rebase staging`, `git merge staging`, or merge-tree by hand. Your `.dg` is
    a symlink, so plain rebase and merge abort. The script rebases in a
    temporary worktree, stops on a conflict there (resolve, `git -C <tmp> add`,
    `--continue`), and only then moves your branch. Resolve a conflict with a
    sibling ticket as the UNION of both sides (both features stay), and re-run
    both tickets' tests.

12. **Project notes go in your ticket's own file**, `projects/<project>/notes/
    <ID>.md` (create it), never at the top of a shared `NOTES.md`. Sibling
    tickets run at the same time, and a shared log made them conflict. A ticket
    that says "record it in NOTES.md" means this file. (2026-12-21/22: 6 of 9
    send-backs were conflicts between siblings.)

## How to verify (the audit is not enough)

- The audit has passed 0/0/0 on defects that were then heard in church. A
  green audit is not proof.
- **Render the whole year before and after** any generator, calendar or
  assembler change, and diff. Movable feasts: render the NEXT year (2027), not
  the scrape year.
- **Render the parish config too**: `?translation=st-john-damascus-tyler`.
- **Assert the position, not the label.** A contract test must check where a
  hymn lands (slot, order), not only that a label exists.
- **Falsify every rule or test you add**: reintroduce the bug, watch it fail,
  restore. Say in the handoff that you did.
- `npm test` does NOT run `test/contracts/`. Run `npm run test:contracts` too.
- Changes to `calendar/entry.js` need a snapshot rebaseline
  (`node scripts/snapshot-calendar-rules.js`, run twice, then `--check`).
- A migration's `text LIKE 'prefix%'` can match 0 rows and still commit:
  guard every UPDATE with a one-row check and apply it twice.
- Never run `snapshot:capture` to make `snapshot:verify` green (it is known
  rotted).

## Known hazards

- **Beatitudes right-alignment:** the renderer right-aligns troparia into 12
  slots, so a short list slides every troparion later (caught from the kliros
  mid-Liturgy, 2026-08-16). Replace, never append; reserve unsourced slots with
  `missing:` placed FIRST in their group. Worked example: commit `7b07e9e`.
- **Movable commemorations keyed to a fixed date** pass every label check.
  Instances and the detector: `audit:movable-projection`,
  `audit:paschal-commemorations`.
- **Translation:** variable texts are OCA (thee/thy). Don't mix translations
  within a service.
- **Read YOUR worktree's database, not the main checkout's.** The
  `sqlite-oca` MCP tools are wired to the main checkout's `oca.db` by absolute
  path, so they never show your migrations. Query your own copy with:
  `sqlite3 -cmd "PRAGMA query_only=1" storage/oca.db "<SQL>"`
  (`query_only` refuses writes). Don't use `sqlite3 -readonly`: a fresh
  worktree's `oca.db` has no `-wal`/`-shm` files yet, and that open fails with
  "unable to open database file (14)".

## Handoff

End at `review` with: what changed, the before/after render diff summary,
tests run (including the falsification), any migration file and whether the
Raphaela layer needs a rebuild at merge, the output of
`node scripts/baseline-growth.js` (rule 8) with a line on each NEW FINDING,
the `falsify-guards` table (rule 9) with a line on each SURVIVED, and for a
converter the `corpus-run` summary (rule 10).
