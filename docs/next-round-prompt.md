# Next-round planning prompt

Paste the block below into a fresh Claude session to have it review open items
and propose the next round of updates. The lane list after it is for starting
the week's parallel sessions directly.

**Regenerate with the `next-round-prompt` skill** rather than hand-editing. It
re-derives state from a full 365-date sweep, not from this file or a handoff, and
carries forward the framing that keeps the "do not fix" items from being read as
tasks.

**This is the project's plan.** `ROADMAP.md` was retired on 2026-12-13 (it had
not moved since 2026-06-06); its items still worth deciding are under "Longer
horizon" below.

**Keep it current.** The state snapshot, open items and lane list below were
true at `c6b3062` (2026-12-13) and amended by hand the same evening through
`d6ee932`: code-1 (2027 Triodion), D24, Liturgy provenance and Tyler's 10-11
Holy Fathers Raphaela stichera are LIVE; L39 is a source gap; Theophany Eve is
not a build; issues #3, #6 and #7 are closed.
The year sweep was NOT re-run after those changes, so the next regeneration
should run it. When items are closed or the SHA moves, update this file in the
same commit. A stale planning prompt is worse than none, because it reads
authoritative.

---

```
Review the open items on this project and propose a plan for the next round of
updates. Do NOT make code changes yet. Produce a triaged plan and ask me which
parts to take.

## Orient first (do not trust memory alone)

1. Read MEMORY.md, then project_session_handoff_2026_12_12_lanes.md (how work
   flows now) and project_session_handoff_2026_12_13_evening.md (the last
   work merged and promoted).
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

As of 2026-12-13 (late): production = d6ee932 (Tyler 10-11 Fathers), CI green, tree
clean apart from untracked choir-PDF folders. Year sweep (run at c6b3062,
before D24 closed 5 of its 6): 1 high, 14 medium, 149 low.
drift:check FAILS on 4 pre-existing warnings (listed below), unchanged by the
12-13 merges.

## The one HIGH: a SOURCE GAP, not a bug. Do not "fix" the code.

- L39 2026-10-11 Liturgy. On the October Holy Fathers Sunday (7th Council) the
  Beatitudes sing only the 8 Octoechos troparia; the 4 Fathers troparia (Ode 3
  of the Seventh Council Fathers' canon, Tone 8) are missing. Same in
  2027-10-17. The JULY Sunday (Six Councils, Tone 6, 2026-07-19) is correct.
  This fallback is DELIBERATE: until 90501fa (2026-10-12) the July canon was
  applied to both Sundays, and a reader at Tyler caught July's hymns being read
  aloud on 10-11. liturgy-from-orthocal.js now passes a canon only on the Six
  Councils Sunday, contract INV-2 in beatitudes-fathers-canon.test.js REQUIRES
  the October fallback, and features/beatitudes-fathers-canon.md records the
  gap. A missing commemoration is a smaller fault than four wrong hymns.
  Do NOT re-route the July canon, and do not silence L39 with an audit
  exception: it is the only thing keeping the gap visible.
  The text is in NO repo source (checked 12-13 by the code-2 lane: OCA scrapes
  for 2024-2026, orders that name the hymns without printing them, the Raphaela
  October 11-17 file, the 10-11 choir packet, feast-canons/, oca.db); the
  saintjonah pages 404. Once the text exists in reference/: add a Tone 8 canon
  file, pass it on the October Sunday, and change INV-2 to assert places 7-10.
  The 12-slot RIGHT-ALIGNMENT hazard below applies: replace, never append.
  2026-10-11 is outside the 214-date pre-push/CI sample, so no push or CI run
  shows this finding. Next occurrence: 2027-10-17.

## Known open items, by severity

Medium:
- D24: FIXED and LIVE (65f36f1, 12-13), 6 -> 1. The pentecostarion and
  pre-Lent generators stamped the week's tone over the Glory's own (ownTone);
  a leavetaking with no rows now sings its feast's; 09-26 is a cited order
  erratum (ORDER_ERRATA). 18 Saturday evenings changed across 2026-27.
  STILL OPEN: 06-06 All Saints has no stichera in any repo source (a source
  gap; then raise D24 to high). Also found, not fixed: 08-22 sings 7+3 where
  the order wants 4+6; leavetakings split Glory/Now where the order joins
  them; 2027-05-13 sings a St George Glory stored with 2026's Paschal
  Thursday; 2027-03-25 prints rubric text as stichera. See
  project_d24_lic_glory_tone.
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

- 2027 TRIODION: the fixed-date leak is FIXED and LIVE (377e14e, 12-13). 40
  movable commemorations are keyed by `commemorations.pascha_offset`;
  production verified 2027-03-21 Orthodoxy, 04-11 Climacus, 04-24 Lazarus.
  Detector: audit:paschal-commemorations + paschal-commemorations.test.js.
  STILL OPEN before ~2027-02-14: P&P / Prodigal / Forgiveness LIC still carry
  2026's tone (no source gives the split for a year without the forefeast);
  the Councils Sundays (comms 1450/2095) are Sunday-window rows in the
  services-lane registry; the Lazarus Liturgy prokeimenon, alleluia and
  koinonikon have no source. Render the NEXT year, not the scrape year.
- THEOPHANY EVE (2027-01-05): NOT A BUILD. Tyler serves neither the Royal
  Hours nor the Vesperal Liturgy (Ryan, 12-13). The OCA texts for both exist
  (2026-0105 royalhours/vesplit .docx, found 12-13, not filed in reference/);
  only the Great Blessing of Water's own text is missing. D19 01-05 stays open
  until someone authors vespers.otReadings for 01-06 or exempts the date in
  the rule: a services-lane call.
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
- Tyler's 10-11 Holy Fathers stichera: FIXED and LIVE (d6ee932). A curated
  day in reference/raphaela/parish-pairs.json may now name range-filed corpus
  files ("October 11-17"); Tyler sings the packet's 6 LIC + Glory + Aposticha
  Glory in its order, and the 10-08 slot-2 pick is deleted. STILL OPEN: the
  Fathers are keyed to fixed 10-11, so 2027-10-10 gets them a week early and
  2027-10-16 not at all (Vespers isn't movable:
  project_holy_fathers_miskey_2026_10_08). Due before 2027-10-16.
- Base rows authored from a Tyler packet can be parish wording under an OCA
  label: 10-25 Marcian & Martyrius was (fixed 7c478b6, issue #7). The
  provenance ratchet counts such rows as OCA; only the nightly rescrape check
  sees them. Before authoring base text from a packet, find OCA's own file for
  that saint (try the year the saint fell on a Sunday).
- Antiochian Liturgy demo: PARKED for a future sprint
  (projects/antiochian-liturgy/). Its licensed HTM texts are still served on
  production at ?preview=demo until Ryan deletes the two JURISDICTION_* Railway
  variables on production and staging.
- Liturgy provenance: LIVE (65f36f1, 12-13). The ratchet now measures
  Liturgy: 463/1753 named, M2 285 pass / 45 fail / 0 no-content. 1290 blocks
  are `defaulted` (OCA assumed, not matched): the next provenance work.
- CI and nightly jobs:
  - claude-code-review fails on every PR since 08-14 (expired
    CLAUDE_CODE_OAUTH_TOKEN secret).
  - Weekly LLM judge fails: the Anthropic API account's credit balance is too
    low.
  - Issues #3, #6 and #7 were closed 12-13 (order fetch green 5 weeks running;
    parish baseline green on 2b8b046; rescrape drift fixed in 7c478b6 with
    the baseline refreshed). Open: #1 (the LLM judge, blocked on credits).

## Longer horizon (carried from the retired ROADMAP.md)

These need a decision from me (keep, reframe or drop), not a lane:
- Recruit founding choir directors in other jurisdictions (ROADMAP said 5
  across 5). Not started. The Antiochian demo is the only outside-parish test.
- Distribution: a bishop letter and private demo, seminary outreach (St
  Tikhon's / SVS / Holy Cross), an Ancient Faith Radio inquiry, a post about
  the open schema. None started.
- LLM-assisted Menaion authoring (ROADMAP weeks 6-8). Superseded in practice
  by menaion-ingest, the Raphaela layer and the rescrape harness; the judge
  only judges. Drop, or reframe as filling the 63%-non-OCA Menaion
  (project_translation_source_mix)?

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

1. A triaged plan: each item bucketed (data-drift / structural /
   source-incomplete / needs-my-decision), with blast radius, what it is
   blocked on, and the fix path. Order by service-correctness risk and by
   DEADLINE (the 2027 Triodion 02-14), not by ease. Call out anything that
   needs a source or a ruling from me; those are questions, not lanes.
2. That plan as LANES I can run in parallel (root CLAUDE.md, "Parallel Work"):
   one services lane plus at most three code lanes, as a table
   (Lane | Where | Goal / done when | Owns (files) | DB | Model) and, for each
   lane, a paste-ready brief: the task, the files, what done looks like, how
   it is verified and falsified, and "DB changes as storage/migrations/*.sql
   only". Rules:
   - No two lanes own the same file; items that share one go in one lane, or
     one after the other.
   - Only the services lane writes oca.db directly (migrations, parish-admin
     picks, corrections_log). A code lane that needs a parish-admin change
     reports the exact row for the services lane to apply at merge.
   - The coming weekend's packet work is always the services lane's.
   - Read-only research is a cheaper session in the main checkout, listed
     under the table, not a lane.
   - Items blocked on a source or a ruling are not lanes.
   - Fewer lanes is fine; don't pad to three.
   Start from the lane list below this prompt and scripts/lanes-status.sh:
   carry forward lanes still valid, and close merged-but-open ones first.
3. Then ask which lanes to start, and start each one I pick as its own session
   (a worktree for code lanes) with its brief.
```

---

## Lanes this week (true at `c6b3062`, 2026-12-13; status at `d6ee932`)

Status 12-13 late: every lane is closed. code-1 DONE (merged, promoted). code-2
STOPPED on a source gap, correctly (see L39 above). `wonderful-chaum-91b02a`,
`antiochian-demo`, `zen-khayyam-197e99` and `raphaela-fathers-1011` closed.
Branches are kept.

Optional: delete merged lane branches (`claude/feast-glory-labels-662d88`,
`claude/label-display-649007` and the 12-13 lane branches).

| Lane | Where | Goal / done when | Owns (files) | DB | Model |
|---|---|---|---|---|---|
| services | main checkout, `staging` | 12-19/20 Holy Fathers weekend, then Nativity 12-24/25: choir-week, packet review, corrections, all live by Thursday 12-17 and 12-22; merges the code lanes | `storage/oca.db`, `docs/choir-packets/`, parish overlays, `scripts/verification-report.js` | direct (the only lane that commits oca.db) | Opus |
| code-1 (DONE) | worktree | 2027 Triodion: no 2026 movable commemoration renders on a 2027 fixed date; 2027-03-21, 04-11, 04-24 Liturgies correct; a detector for the `commemorations` table that can fail | `storage/migrations/*-triodion-*.sql`, `scripts/movable-projection-scan.js` (or a sibling), new contract test | `.sql` migrations only | Opus |
| code-2 (BLOCKED: source) | worktree | L39: only once the Seventh Council Fathers' Ode 3 text (Tone 8) is in reference/: the October Holy Fathers Beatitudes carry it in places 7-10 on 2026-10-11 and 2027-10-17; INV-2 updated; L39 = 0 in the full sweep | `server-lib/sources/liturgy-from-orthocal.js`, a new Tone 8 canon file, `beatitudes-fathers-canon.test.js` | none expected | Opus |

**services**: This week is Holy Fathers (Sat 12-19 Great Vespers, Sun 12-20
Liturgy), then Nativity (12-24 Royal Hours + Vesperal Liturgy, 12-25 Liturgy).
First fix `report:verification:prompt`, which fails with sqlite error 14 (open
the DB via node:sqlite readOnly instead of the `sqlite3 -readonly` CLI). Then
run choir-week, choir-packet-review, and corrections. Merge any code lane
when it reports done, with `git merge --no-ff --no-commit <b> &&
scripts/db-merge.sh && git commit`, then `PREPUSH=full` once. Prod only via
`scripts/promote.sh`. (code-1 is already merged and live at 377e14e.)

**code-1**: ~40 movable 2026 commemorations sit on FIXED dates in
`commemorations` and leak into 2027 (03-21 Orthodoxy gets 4th-Saturday propers,
04-11 Climacus gets Holy Saturday's, 04-24 Lazarus Saturday prints St Savva).
Read project_triodion_year_specific_rows first. List them with evidence, move
or delete each as a guarded storage/migrations/*.sql (never oca.db), and add a
detector that fails on a movable commemoration keyed to a fixed date. Render
every 2027 Triodion Sunday and Saturday before and after. Done by 2027-02-01,
ahead of the Triodion. The P&P/Prodigal/Forgiveness LIC tone split has NO
source: report it, don't invent it.

**code-2**: BLOCKED until someone puts Ode 3 of the Seventh Council Fathers'
canon (Tone 8: 3 troparia plus the Theotokion, thee/thy) into reference/.
Candidate sources: the Lambertsen October Menaion, St John of Kronstadt Press,
or Connie's book. Then: add a Tone 8 canon file that replaces the Octoechos
Glory and Theotokion (as July's does), pass it only on the October Sunday in
liturgy-from-orthocal.js, and change INV-2 in beatitudes-fathers-canon.test.js
to assert places 7-10 are the Tone 8 Fathers troparia. Falsify it. The
renderer right-aligns into 12 slots: replace, never append. Full source search:
code-2-L39-source-gap.md in the shared side-session notes folder.

Done 12-13 late (merged, promoted at 65f36f1, worktrees removed, sessions
archived, branches kept): D24 (`claude/d24-lic-glory-tone-7e3f8e`), Liturgy
provenance (`claude/liturgy-provenance-tags-7fef1a`), and the read-only
Theophany Eve source hunt (no build: see above). Then, in the services lane:
issue #7's OCA-text migration (7c478b6, promoted), and the Raphaela lane for
Tyler's 10-11 Holy Fathers (d6ee932, promoted).

Next code lanes, when free: the Holy Fathers' Vespers made movable (2027-10-16),
or the 1290 `defaulted` Liturgy provenance blocks.

Questions for Ryan (not lanes):
- L39: can you get Ode 3 of the Seventh Council Fathers' canon (Tone 8),
  e.g. from the Lambertsen October Menaion or Connie's book? Needed by
  2027-10-17.
- 7-22 Phocas/Magdalene: what does Tyler sing at Lord, I Have Cried?
- Refresh the CLAUDE_CODE_OAUTH_TOKEN repo secret; top up API credits for the
  weekly LLM judge (or turn it off).
- Delete JURISDICTION_PROPERS_GZ_B64 and JURISDICTION_PREVIEW_TOKEN on
  Railway, production and staging (the Antiochian demo's licensed texts).
- Keep, reframe or drop each "Longer horizon" item.
- M30 needs an OCA Matins order for 02-02.

---

## Why this prompt is shaped the way it is

**The only high is a source gap, and the prompt says so before anyone touches
code.** The first version of this file sent a lane to fix L39 in beatitudes.js;
that lane found the October fallback is deliberate (a reader caught the
borrowed July hymns in church) and that the needed text exists nowhere in the
repo. Framed as a bug, the easy fix is to re-route July's canon, which is the
exact defect 90501fa removed. It is also outside the 214-date sample that
pre-push and CI audit, which is why the orient step insists on the 365-date
sweep.

**Deadlines order the work, not ease.** Theophany Eve (01-05) and the 2027
Triodion (02-14) are not audit findings at all, so a plan sorted by severity
would put them last. Both are listed with their dates so they cannot be.

**The "do not fix" items are framed as warnings, not tasks.** L40, L43 and M30
all look like quick wins and all produce a confidently wrong *service* if taken
at face value: the first two by sliding every troparion late through the
renderer's 12-slot right-alignment, the third by asserting a rubric no
available source settles. L39 carries the same alignment warning, because
it is the same renderer.

**Deliberate exclusions say why.** D19 records why three feasts were left out on
09-19, and now that the Nativity Eve Vesperal Liturgy exists, the prompt says
to re-check rather than re-apply the old reasoning. The 7-22 Phocas question is
parked for a ruling, so it is written as a question, not a task.

**The prompt asks for lanes, not just a plan.** Until 12-13 it asked for a
triaged plan and stopped, so a pasted prompt returned one list, and the only
lanes were the ones written below the block when the file was regenerated,
stale by mid-week. Asking for the plan as lanes, under the same no-overlap
rules, makes the planning session end with parallel sessions ready to start.

**Blocked items are questions, not lanes.** Theophany Eve has no texts in the
repo; the lane list gives it a read-only source hunt and puts the build behind
Ryan's answer.

**It asks for a plan, not edits.** Several items are blocked on a source or a
ruling from the parish rather than on engineering, and those need to surface
as questions before anyone starts work that cannot finish.
