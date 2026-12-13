# Next-round planning prompt

Paste the block below into a fresh Claude session to have it review open items
and propose the next round of updates. The lane list after it is for starting
the week's parallel sessions directly.

**Regenerate with the `next-round-prompt` skill** rather than hand-editing. It
re-derives state from a full 365-date sweep, not from this file or a handoff, and
carries forward the framing that keeps the "do not fix" items from being read as
tasks.

**Keep it current.** The state snapshot, open items and lane list below were
true at `c6b3062` (2026-12-13). When items are closed or the SHA moves, update
this file in the same commit. A stale planning prompt is worse than none,
because it reads authoritative.

---

```
Review the open items on this project and propose a plan for the next round of
updates. Do NOT make code changes yet. Produce a triaged plan and ask me which
parts to take.

## Orient first (do not trust memory alone)

1. Read MEMORY.md, then project_session_handoff_2026_12_12_lanes.md (how work
   flows now) and project_session_handoff_2026_12_13_label_bleed.md (the last
   work merged).
2. Establish real state before planning. Memory reflects when it was written:
     git log --oneline -15 ; git status --short
     git rev-parse origin/main origin/staging HEAD
     scripts/lanes-status.sh            # open / merged-not-closed worktrees
     gh run list --branch staging --limit 1
     npm run drift:check
     node server.js &                   # then:
     npm run audit:full                 # 365 dates; the pre-push sample is only 214
3. Reconcile what you find against the list below. If they disagree, the repo
   wins. Say so explicitly rather than planning against a stale list.

As of 2026-12-13: main = staging = c6b3062, CI green, tree clean apart from
untracked choir-PDF folders. Year sweep: 1 high, 14 medium, 149 low.
drift:check FAILS on 4 pre-existing warnings (listed below), unchanged by the
12-13 merges.

## The one HIGH, and it is invisible to every gate

- L39 2026-10-11 Liturgy. On the October Holy Fathers Sunday (7th Council) the
  Beatitudes sing only the 8 Octoechos troparia. The 4 Fathers troparia (Ode 3
  of the 1st Canon) are missing. Same in 2027-10-17. The JULY Holy Fathers
  Sunday (2026-07-19) renders them correctly, so this is the October path only.
  2026-10-11 is not in the 214-date pre-push/CI sample, so every push and every
  CI run has been green while it stood. Next occurrence: 2027-10-17.
  Look at buildBeatitudesTroparia's feastCanonOverride and
  beatitudesReplaceGloryNow in server-lib/sources/beatitudes.js. The
  12-slot RIGHT-ALIGNMENT hazard below applies: four troparia must replace four,
  not be appended.

## Known open items, by severity

Medium:
- D24 x6: Sunday Lord-I-Call Glory tone differs from the OCA order:
  2026-04-25, 05-02, 05-09, 06-06, 08-22, 09-26 (Saturday-evening dates).
  The hint names two causes: the principal commemoration has no own
  lordICall order-0 row, so the multi-commemoration merge in for-date.js
  borrows a co-commemoration's doxastikon; or the row is a movable Saturday's
  memorial text. Same family as the 12-13 label-bleed work. All past dates for
  2026, so check the 2027 equivalents render before calling them fixed.
- L45 x8: Third Antiphon mixes two translations: 05-24, 06-14, 07-19, 08-16,
  09-20, 11-01, 11-08, 11-22. Source-incomplete, not a bug: no OCA
  Beatitudes exist (project_antiphon_translation_family). A parish can be
  pointed at one family via variable-sources/translations/<stack>/.

Low:
- L40 x6: Great Feast Beatitudes render a placeholder:
  01-01, 02-02, 03-25, 08-15, 09-08, 11-21. Open since before 09-19.
  DO NOT simply delete the `if (!isSunday) return []` guard in beatitudes.js.
  The renderer RIGHT-ALIGNS troparia into 12 slots
  (`startSlot = totalSlots - tropList.length`), so a short list slides every
  troparion later. That is the 2026-08-16 failure caught from the kliros
  mid-Liturgy. 9-08 needs Canon II (Andrew of Crete, Tone 8), absent from the
  corpus. The 9-20 blend (7b07e9e) is the worked example of doing this
  correctly: reserve unsourced slots with `missing:`, placed FIRST in their
  group so the Glory and Now-and-ever keep real text.
- L43 x1: 09-13 Founding of the Church Beatitudes. The Dedication canon (John
  the Monk, Tone 4) is not in the corpus. Same right-alignment hazard; do not
  wire a partial set.
- D19 x3: Theophany eve (01-05), Annunciation eve (03-24), Nativity eve
  (12-24) have no Great-Feast paremias at Vespers. DELIBERATELY excluded when
  six other feasts were authored on 09-19: Theophany and the Nativity go
  through the Vesperal Liturgy path and appoint far more than three paremias;
  the Annunciation's vary with the Lenten day. Since 12-11 the Nativity Eve
  Vesperal Liturgy EXISTS (features/nativity-eve-services.md), so check whether
  12-24's finding is now only the unbuilt weekend form (Vespers alone) before
  touching it. Do not copy the 09-19 pattern.
- D21 x2: 01-03, 08-15. Which saint takes the Glory is not derivable from the
  orders; those dates sit in KNOWN_GLORY_GAPS rather than being guessed.
- D25 x6: paremia placeholders, no scripture text: 06-10 (Gen 28, Ezek 43-44,
  Prov 9) and 06-18 (composite Proverbs ranges). The orthocal mirror has no
  matching citation. Composite "(adapted)" ranges never match by citation.
- M30 x1: 02-02 Meeting post-Gospel intercession. GENUINELY UNDECIDED; do not
  "fix" it. Our data types the feast "theotokos", but it is a feast of the Lord
  by title and the OCA daily text omits the post-Gospel block entirely. Needs
  an OCA Matins order to settle.
- D20 x1: 12-31 Circumcision + St Basil LIC repeat. Correct order verified in
  reference/scrape/2024-01-01.docx. Blocked on design: lic-repeat-patterns.json
  indexes ONE commemoration and needs per-GROUP patterns.
- D23 x129: translation mix within a service. The known 63%-non-OCA Menaion
  (project_translation_source_mix). A sourcing programme, not a bug list.

drift:check's 4 warnings (pre-existing):
- comm 1823 (9-06 Archangel Michael at Colossae) mixes General-Menaion and
  day-specific stichera sources.
- comms 253+302 (Meeting / Leavetaking of the Meeting) share a byte-identical
  set of 4 lordICall stichera. Likely a movable keyed onto its scrape-year
  date, or a legitimate leavetaking share. Decide; do not just allow-list.
- stichera 8566, 8567 (Simon the Zealot): a repeat-count rubric bleeds into
  sung text.

## Not audit-visible, and time-boxed

- 2027 TRIODION, DEADLINE ~2027-02-14 (Publican & Pharisee). ~40 movable 2026
  commemorations sit on FIXED dates in `commemorations`, so the 2027 Liturgy
  sings them: 03-21 (Orthodoxy) gets 4th-Saturday propers, 04-11 (Climacus)
  gets Holy Saturday's, 2027-04-24 Lazarus Saturday prints St Savva. P&P /
  Prodigal / Forgiveness LIC still carry 2026's tone (no source gives the split
  for a year without the forefeast). Render the NEXT year, not the scrape year
  (project_triodion_year_specific_rows). `audit:movable-projection` covers the
  stichera table, NOT `commemorations`.
- THEOPHANY EVE (2027-01-05), three weeks out: Royal Hours and the Vesperal
  Liturgy are built for Holy Week and Nativity Eve only
  (server-lib/search/service-catalog.js). Theophany has the same shape but NO
  texts in the repo, plus the Great Blessing of Water. Blocked on a source.
- 7-22: Phocas' 3 stichera sit on Mary Magdalene's row (comm 1469 orders 2-4;
  should be comm 1470), and we sing 3 Octoechos + 3 Menaion where the ocanwa
  parish sings 6. PARKED for a ruling: what does Tyler sing? Not a code task
  until answered.
- `npm run report:verification:prompt` is BROKEN in the main checkout: it
  shells out to `sqlite3 -readonly`, which fails with error 14 ("unable to open
  database file") on the WAL-mode oca.db, both when the -wal/-shm sidecars are
  absent (after db-merge's TRUNCATE checkpoint) and while a server holds the
  DB, which is exactly when the report needs it. node:sqlite readOnly opens
  the same file fine. choir-week step 4b depends on this report.
- Six untracked raw choir-PDF folders under docs/ ("9-12 and 9-13 and 9-14",
  "9-19 and 9-20", "9-26 and 9-27 and 10.1", "11-7 Great Vespers",
  "11-8 Hierarchical liturgy", "11-12 Daily Vespers"). Filed packets under
  docs/choir-packets/ start at 2026-09-24, so the Exaltation weekend
  (9-12/13/14) has never been compared against our output. Check
  docs/choir-packets/index.json bindings before assuming the others are done.
- The provenance ratchet has NEVER measured Liturgy: its baseline is liturgy
  0 named / 330 no-content, because liturgy blocks carry no provenance tags.
  "Provenance OK" means Vespers only.
- CI and nightly jobs:
  - claude-code-review fails on every PR since 08-14 (expired
    CLAUDE_CODE_OAUTH_TOKEN secret).
  - Weekly LLM judge fails: the Anthropic API account's credit balance is too
    low.
  - Issue #3 (weekly OCA order fetch failing) is still OPEN, but the job has
    succeeded on 12-04 and 12-12.
  - Issue #6 (parish-baseline drift) should clear on the next nightly now that
    c6b3062 is on main. Close it if the run is green.

## Non-negotiables

- FALSIFY every rule you add or change: reintroduce the bug, watch it fire,
  then restore. A green rule proves nothing. Two rules once shipped unable to
  fire at all, each reading a field its audit context never carries.
- Assert the POSITION, not the label (feedback_assert_structure_not_labels):
  the 12-13 label-bleed class passed every label-based check.
- `npm test` does NOT run test/contracts/. Use `npm run test:contracts`.
- Check ALL rule families before assigning a number; D18 already existed in
  B-availability while D-structure looked free.
- Never author liturgical text from memory. Cite reference/scrape/ or
  reference/orders/, or record a source gap.
- Orthocal text enrichment fills BY INDEX, not by citation. Verify the returned
  readings match the printed references before authoring any.
- Changes to calendar/entry.js require a snapshot rebaseline
  (node scripts/snapshot-calendar-rules.js, run twice, plus --check).
- Audit the parish overlay too: ?translation=st-john-damascus-tyler.
- Production deploys take 45-60s. Poll for the new CONTENT; a check that merely
  parses a response reads the stale build.
- Lanes: `git push` runs the FAST pre-push; CI is the gate (read it with
  `gh run list --branch staging --limit 1`). Production goes ONLY through
  `scripts/promote.sh`. DB changes travel as storage/migrations/*.sql, applied
  with scripts/db-merge.sh; a code lane never commits oca.db.
- A migration's `text LIKE 'prefix%'` can match 0 rows and still COMMIT.
  Guard every UPDATE with a one-row check, and falsify it by applying twice.
- Never `pkill -f "node server.js"`: another lane's server has the same
  command line. Kill the PID you started.

## What I want back

A triaged plan: each item bucketed (data-drift / structural / source-incomplete /
needs-my-decision), with blast radius, what it is blocked on, and the fix path.
Order by service-correctness risk and by DEADLINE (Theophany 01-05, Triodion
02-14), not by ease. Call out anything that needs a source or a ruling from me;
those I have to unblock. Then ask before starting.
```

---

## Lanes this week (true at `c6b3062`, 2026-12-13)

Close first:
- `wonderful-chaum-91b02a` (label-bleed lane): merged into `c6b3062`, live.
  Remove the worktree, archive its session, delete the merged lane A/B branches
  (`claude/feast-glory-labels-662d88`, `claude/label-display-649007`).
- `antiochian-demo`: merged, clean, nothing running. Also delete the licensed
  texts from the Railway env vars once the demo test is over (Ryan only).
- `zen-khayyam-197e99`: merged; Ryan's dev server still runs in it. Close when
  he stops it.

| Lane | Where | Goal / done when | Owns (files) | DB | Model |
|---|---|---|---|---|---|
| services | main checkout, `staging` | 12-19/20 Holy Fathers weekend, then Nativity 12-24/25: choir-week, packet review, corrections, all live by Thursday 12-17 and 12-22; merges the code lanes | `storage/oca.db`, `docs/choir-packets/`, parish overlays, `scripts/verification-report.js` | direct (the only lane that commits oca.db) | Opus |
| code-1 | worktree | 2027 Triodion: no 2026 movable commemoration renders on a 2027 fixed date; 2027-03-21, 04-11, 04-24 Liturgies correct; a detector for the `commemorations` table that can fail | `storage/migrations/*-triodion-*.sql`, `scripts/movable-projection-scan.js` (or a sibling), new contract test | `.sql` migrations only | Opus |
| code-2 | worktree | L39: the October Holy Fathers Beatitudes carry the 4 Fathers troparia on 2026-10-11 and 2027-10-17 without shifting the 12-slot alignment; L39 = 0 in the full sweep | `server-lib/sources/beatitudes.js`, its feast-canon data, a contract test | none expected | Opus |

**services**: This week is Holy Fathers (Sat 12-19 Great Vespers, Sun 12-20
Liturgy), then Nativity (12-24 Royal Hours + Vesperal Liturgy, 12-25 Liturgy).
First fix `report:verification:prompt`, which fails with sqlite error 14 (open
the DB via node:sqlite readOnly instead of the `sqlite3 -readonly` CLI). Then
run choir-week, choir-packet-review, and corrections. Merge code-1 and code-2
when they report done, with `git merge --no-ff --no-commit <b> &&
scripts/db-merge.sh && git commit`, then `PREPUSH=full` once. Prod only via
`scripts/promote.sh`.

**code-1**: ~40 movable 2026 commemorations sit on FIXED dates in
`commemorations` and leak into 2027 (03-21 Orthodoxy gets 4th-Saturday propers,
04-11 Climacus gets Holy Saturday's, 04-24 Lazarus Saturday prints St Savva).
Read project_triodion_year_specific_rows first. List them with evidence, move
or delete each as a guarded storage/migrations/*.sql (never oca.db), and add a
detector that fails on a movable commemoration keyed to a fixed date. Render
every 2027 Triodion Sunday and Saturday before and after. Done by 2027-02-01,
ahead of the Triodion. The P&P/Prodigal/Forgiveness LIC tone split has NO
source: report it, don't invent it.

**code-2**: The full sweep's only high, L39: 2026-10-11 (and 2027-10-17)
Liturgy Beatitudes have 0 of the 4 Fathers troparia (Ode 3, 1st Canon); the
July Holy Fathers Sunday (2026-07-19) has them, so compare the two paths in
server-lib/sources/beatitudes.js (feastCanonOverride, beatitudesReplaceGloryNow).
The renderer right-aligns troparia into 12 slots: replace four, never append.
Cite the canon text from reference/, never memory. Contract test that asserts
the position, falsified. DB changes, if any, only as storage/migrations/*.sql.

Read-only (main checkout, cheaper model, no measurements while tests run):
- Theophany Eve source hunt: what in reference/ (scrape, orders, PDFs) covers
  the Royal Hours of Theophany, its Vesperal Liturgy paremias and the Great
  Blessing of Water? Report what exists and what is missing. Building it is a
  lane only once Ryan confirms Tyler serves it and a source exists.

Next after code-2 merges (it would overlap code-2's files): Liturgy provenance
tags, so the provenance ratchet measures Liturgy at all.

Questions for Ryan (not lanes):
- Theophany Eve 01-05: does Tyler serve the Royal Hours and the Vesperal
  Liturgy, and where would the texts come from?
- 7-22 Phocas/Magdalene: what does Tyler sing at Lord, I Have Cried?
- Refresh the CLAUDE_CODE_OAUTH_TOKEN repo secret; top up API credits for the
  weekly LLM judge (or turn it off).
- Close issue #3 (the weekly order fetch has been green since 12-04)?
- M30 needs an OCA Matins order for 02-02.

---

## Why this prompt is shaped the way it is

**The only high is invisible to every gate, and the prompt leads with it.**
2026-10-11 is outside the 214-date sample that pre-push and CI audit, so it
never blocked a push. This is the same lesson M19 taught in September, now with
a live instance. That is why the orient step insists on the 365-date sweep.

**Deadlines order the work, not ease.** Theophany Eve (01-05) and the 2027
Triodion (02-14) are not audit findings at all, so a plan sorted by severity
would put them last. Both are listed with their dates so they cannot be.

**The "do not fix" items are framed as warnings, not tasks.** L40, L43 and M30
all look like quick wins and all produce a confidently wrong *service* if taken
at face value: the first two by sliding every troparion late through the
renderer's 12-slot right-alignment, the third by asserting a rubric no
available source settles. The L39 fix carries the same alignment warning,
because it is the same renderer.

**Deliberate exclusions say why.** D19 records why three feasts were left out on
09-19, and now that the Nativity Eve Vesperal Liturgy exists, the prompt says
to re-check rather than re-apply the old reasoning. The 7-22 Phocas question is
parked for a ruling, so it is written as a question, not a task.

**Blocked items are questions, not lanes.** Theophany Eve has no texts in the
repo; the lane list gives it a read-only source hunt and puts the build behind
Ryan's answer.

**It asks for a plan, not edits.** Several items are blocked on a source or a
ruling from the parish rather than on engineering, and those need to surface
as questions before anyone starts work that cannot finish.
