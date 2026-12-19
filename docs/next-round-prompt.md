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
true at `e3d552e` (2026-12-14), re-derived from a full 365-date sweep run twice
(identical findings). When items are closed or the SHA moves, update this file
in the same commit. A stale planning prompt is worse than none, because it reads
authoritative.

---

```
Review the open items on this project and propose a plan for the next round of
updates. Do NOT make code changes yet. Produce a triaged plan and ask me which
parts to take.

## Orient first (do not trust memory alone)

1. Read MEMORY.md, then project_session_handoff_2026_12_12_lanes.md (how work
   flows now), project_session_handoff_2026_12_13_evening.md, and the 12-13
   texts-picker and 12-14 parish-sheet handoffs (the last work promoted).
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

As of 2026-12-14: production = main = staging = e3d552e, CI green, tree clean
apart from untracked choir-PDF folders and a stray `undefined/preview.png`
(some script wrote to a path named "undefined"; find it before deleting).
Year sweep (2026, run twice at e3d552e, identical): 1 high, 9 medium, 148 low
(was 1/14/149 at c6b3062: D24 closed 5, D23 one fewer). The new-year-lane
merge then closed D20 12-31 and L40 01-01: 1/9/146 per the lane's own sweep. The sweep covers 2026
only; 2027 dates are not audited. drift:check FAILS on the same 4 pre-existing
warnings (listed below).
Shipped since 12-13 evening, by other sessions: the texts picker (46fc2a6),
the Sunday after the Nativity follows its Sunday (fc4c238), the Nativity
troparion in OCA's text (85a3048), thee/thy grammar left by the yy->tt
conversion (e83d786, 712 rows), the -est/-dst pronoun converters (97e6071,
e3d552e), the Verification page's topline (9768693), parish-sheet copy
(5bc501b, dc1333f).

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
- D24 x1: 06-06 only. FIXED and LIVE (65f36f1, 12-13), 6 -> 1. The pentecostarion and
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
- L40 x5: Great Feast Beatitudes render a placeholder:
  02-02, 03-25, 08-15, 09-08, 11-21. Open since before 09-19. (01-01 wired
  2026-12-14 as a `weekday` blend in FEAST_BEATITUDES_BLENDS, with 2 reserved
  Circumcision slots — its canon has 2 troparia per ode, the order asks 4.)
  DO NOT simply delete the `if (!isSunday) return []` guard in beatitudes.js.
  The renderer RIGHT-ALIGNS troparia into 12 slots
  (`startSlot = totalSlots - tropList.length`), so a short list slides every
  troparion later. That is the 2026-08-16 failure caught from the kliros
  mid-Liturgy. 9-08 needs Canon II (Andrew of Crete, Tone 8), absent from the
  corpus. The 9-20 blend (7b07e9e) is the worked example of doing this
  correctly: reserve unsourced slots with `missing:`, placed FIRST in their
  group so the Glory and Now-and-ever keep real text.
  01-01 OPEN RULINGS (the parish's packet settles them): a weekday 01-01 sings
  8 troparia, not 12 (no source gives a weekday 01-01); Ode 3 of the
  Circumcision canon holds 2 troparia where the order asks 4, so 2 slots are
  reserved and silent.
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
- D20: 12-31 FIXED (new-year-lane, merged 12-14). The cause was a mis-key, not
  the pattern design: the Now-and-ever was stored as sticheron 6 and the Glory
  was missing (migration 2026-12-14-jan01-lic-glory-now.sql). 01-01 is out of
  D20's known gaps, so a recurrence reports high. The 12-31 APOSTICHA is
  FIXED too (5789898, merged 12-14): feast stichoi, Glory and Now apart, the
  Now re-keyed, troparia/kontakia strays 6809-6812 deleted. STILL OPEN: St
  Basil's Aposticha hymns print under the Circumcision's heading (a general
  label rule moved ~40 Triodion/Pentecostarion services, so it was reverted;
  needs a narrower rule); the 01-01 troparia-table wording differs from the
  2024 docx (e.g. the end of Basil's kontakion).
- D23 x128: translation mix within a service. The known 63%-non-OCA Menaion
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
- Six untracked raw choir-PDF folders under docs/ ("9-12 and 9-13 and 9-14",
  "9-19 and 9-20", "9-26 and 9-27 and 10.1", "11-7 Great Vespers",
  "11-8 Hierarchical liturgy", "11-12 Daily Vespers"). Filed packets under
  docs/choir-packets/ start at 2026-09-24, so the Exaltation weekend
  (9-12/13/14) has never been compared against our output. Check
  docs/choir-packets/index.json bindings before assuming the others are done.
- Tyler's 10-11 Holy Fathers stichera: FIXED and LIVE (d6ee932). A curated
  day in reference/raphaela/parish-pairs.json may now name range-filed corpus
  files ("October 11-17"); Tyler sings the packet's 6 LIC + Glory + Aposticha
  Glory in its order, and the 10-08 slot-2 pick is deleted. The Fathers'
  Vespers AND Liturgy now follow their Sunday (0df2e89, LIVE: 2027-10-16 has
  them, 2027-10-10 does not). STILL OPEN: the First Six Councils Sunday
  (comm 1450, stored 07-19) is not movable: one registry entry in
  movable-commemorations.js, but 07-19 shares Seraphim, only 4 LIC + 1
  Aposticha are held, and Tyler's "July 12-19" corpus file isn't curated.
- Base rows authored from a Tyler packet can be parish wording under an OCA
  label: 10-25 Marcian & Martyrius was (fixed 7c478b6, issue #7). The
  provenance ratchet counts such rows as OCA; only the nightly rescrape check
  sees them. Before authoring base text from a packet, find OCA's own file for
  that saint (try the year the saint fell on a Sunday).
- Antiochian Liturgy demo: PARKED (projects/antiochian-liturgy/). A read-only
  research session (12-14, `antiochian-research`) is scoping an Antiochian
  version of ALL services: sources, licence, structural differences,
  architecture; its output is projects/antiochian-liturgy/RESEARCH-all-services.md.
  Read that before planning Antiochian work. Since GL-057 the code no longer
  reads the 12-12 demo's env bundle or preview token (?preview=demo opens
  nothing); the two leftover Railway variables can simply be deleted.
- Myrrh-bearers credit: "used with their permission" was dropped from the
  parish sheet (5bc501b). If the permission requires a visible credit, restore
  it (churches.js `myrrhbearers`) or add a credits line. Ryan's call.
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

## Lanes this week (true at `e3d552e`, 2026-12-14)

Close first: `reverent-ardinghelli-f56373` [`claude/brave-booth-5b7d19`] is
merged (6c4eeef), clean and idle. It belongs to another session: confirm that
session is archived, then `git worktree remove`.

| Lane | Where | Goal / done when | Owns (files) | DB | Model |
|---|---|---|---|---|---|
| services | main checkout, `staging` | Sat 12-19 Great Vespers + Sun 12-20 Liturgy (Sunday before the Nativity), then Nativity 12-24/25, then 12-27 and New Year: choir-week, packet review, corrections, live by Thu 12-17 and Tue 12-22; merges the code lane | `storage/oca.db`, `docs/choir-packets/`, parish overlays | direct (the only lane that commits oca.db) | Opus |
| code-1 `new-year-lane` (MERGED 12-14) | worktree `claude/new-year-d20-l40-*` | D20: 12-31 evening LIC repeats match reference/scrape/2024-01-01.docx (per-group patterns in lic-repeat-patterns.json). L40: 2027-01-01 Beatitudes show 12 correctly placed troparia, asserted by position and falsified. Year diff explained. Merged by ~12-29 | `variable-sources/lic-repeat-patterns.json` and its readers, `server-lib/sources/beatitudes.js`, `variable-sources/feast-canons/`, Beatitudes contract tests | `.sql` migrations only | Opus |

Read-only, main checkout (not a lane): `antiochian-research` (Sonnet), writing
projects/antiochian-liturgy/RESEARCH-all-services.md. It takes no measurements;
the services lane reviews and commits its document.

**services**: No choir blast had arrived by Mon 12-14 midday
(`from:cjruss63@gmail.com`). `npm run report:verification:prompt` works again:
for 12-19/20 it lists 13 never-checked parts (the Fathers' LIC and Aposticha,
both troparia, both kontakia, the prokeimenon, the communion hymn). When the
blast comes: choir-week, choir-packet-review, corrections. Merge code-1 when it
reports done (`git merge --no-ff --no-commit <b> && scripts/db-merge.sh && git
commit`, then `PREPUSH=full` once). Render 12-31 Vespers and 01-01 Liturgy for
base AND Tyler after the merge. Prod only via `scripts/promote.sh`.

**code-1**: merged into staging 12-14 (D20 12-31 LIC, L40 01-01). Its
worktree is closable once its session is archived. The 12-31 Aposticha merged
too. Left: St Basil's Aposticha heading and the 01-01 troparia wording (see
D20 above), and Tyler's 12-31
Circumcision stichera, which render in OCA text because the Raphaela layer
pairs none of them.

Next code lanes, when free (each needs its own brief):
- The 2027 Triodion leftovers, before ~02-14: the First Six Councils Sunday
  (comm 1450) movable (render the whole year before and after); the
  P&P/Prodigal/Forgiveness LIC tones and the Lazarus Liturgy propers have NO
  source: report them, don't invent them.
- The 1290 `defaulted` Liturgy provenance blocks.

Questions for Ryan (not lanes):
- L39: can you get Ode 3 of the Seventh Council Fathers' canon (Tone 8),
  e.g. from the Lambertsen October Menaion or Connie's book? Needed by
  2027-10-17.
- 7-22 Phocas/Magdalene: what does Tyler sing at Lord, I Have Cried?
- D19 01-05: author vespers.otReadings for 01-06, or exempt the date?
- Myrrh-bearers: does their permission require a visible credit?
- Refresh the CLAUDE_CODE_OAUTH_TOKEN repo secret; top up API credits for the
  weekly LLM judge (or turn it off).
- Delete the Antiochian demo's two leftover Railway variables (the gzip env
  bundle and JURISDICTION_PREVIEW_TOKEN), production and staging: unread
  since GL-057, but the bundle still holds licensed text.
- Keep, reframe or drop each "Longer horizon" item; the Antiochian research
  feeds the first two.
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

**Deadlines order the work, not ease.** D20 and L40 are LOW findings, yet they
were the first code lane on 12-14 because the New Year's services are two weeks
out. The 2027 Triodion (02-14) is not an audit finding at all, so a plan sorted
by severity would put it last. Both are listed with their dates so they
cannot be.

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
