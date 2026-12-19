# Plan: Antiochian parity

## Goal
An Antiochian parish opens Gladsome Light and gets every service it serves, in the texts it sings, as an OCA parish does today. Not needed for any coming service (Ryan, 2026-12-18): parity is the goal, not a date.

## Where it stands (2026-12-19)
- **Research done:** `RESEARCH-parity.md` (verdict, findings, phases) with full notes in `research/`; `RESEARCH-all-services.md` (12-14) for sources and architecture.
- **Permission (12-19):** full permission from the Archdiocese AND HTM: HTM's whole library and the Archdiocese's texts, any date, stored and converted, for free ministry, with one rights footnote at the end of each booklet: "All rights and permissions owned by Antiochian Orthodox Christian Archdiocese of North America and of Holy Transfiguration Monastery." We keep our offered terms: non-commercial, private store, never in git (NOTES.md 12-19). GL-032, GL-116, GL-117 done.
- **Code (12-19):** on production: the converter, check script and private store (GL-055), the deletion/missing-keep tests (GL-061), the Psalter and Matins overlays and the 8 bypassing fixed-text files in the cascade (GL-073, GL-079, GL-085). Building: GL-057, GL-058, GL-060, GL-067, GL-072.
- The 12-13 demo is no longer served anywhere (GL-023 done 12-18).

## Next phase (from 2026-12-19): Sunday Liturgy live; Vespers and Orthros groundwork
**Exit:** one Antiochian parish's Sunday Liturgy is served from the private store on production every week (GL-031's exit check, GL-070), and the code for Phase 2 (Vespers) and Phase 3 (Orthros) is merged, so those phases need only fixed text and a turn-on.

**Critical path:** GL-033 (parish) and GL-059 (books) → GL-062/065/066 and GL-063 → GL-070. Code is not the bottleneck: agents finish Rounds 1–2 within days; the books' delivery and the parish answer set the date of the first Antiochian Sunday (earliest: mid-January 2027).

### Round 1: in flight (agents)
GL-057 store code, GL-058 private fixed-text root, GL-060 Liturgy converter (all shapes), GL-067 attribution, GL-072 propers on every route. Then **GL-121 (Claude)**: the Railway volume on staging and production (done 12-19).

### Round 2: code, no input needed (agent-ok now; each starts when its dependency merges)
| Ticket | What | Waits for |
|---|---|---|
| GL-068 | Same text on /api/liturgy, booklet and Parish Book | GL-057 |
| GL-069 | Propers check for the next 4 Sundays (names, never text) | GL-057 |
| GL-074 | Vespers and Litia converter | GL-060 |
| GL-075 | Vespers structure knobs | GL-072 |
| GL-076 | Litia and Artoklasia block | GL-075 (same files) |
| GL-080 | Orthros converter | GL-060, GL-072 |
| GL-081 | Orthros structure knobs | GL-072 |
| GL-082 | Orthros runs into the Liturgy (knob; Tyler unchanged) | GL-081 (same files) |
| GL-090 | Antiochian calendar layer | GL-072 |
Converters are built from the inventory with synthetic fixtures; at review Claude runs them over the real Guide files locally.

### Round 3: needs Ryan's input first
| Ticket | What | Needs |
|---|---|---|
| GL-062 | Sunday Liturgy structure contracts | GL-033 (which antiphons) |
| GL-065 | Parish patron in troparia and dismissal | GL-033 (the patron) |
| GL-066 | Metropolitan and diocesan bishop | GL-033 (the diocese) |
| GL-063 | Fixed Liturgy text in the private overlay | GL-059 (pew book, Liturgikon) |
| GL-064 | Alleluia verses | the Archdiocese's answer on their source |
| GL-077, GL-083 | Fixed Vespers and Orthros text | GL-058 merged; typed from the Guide's Reader's files |
Fixed text is licensed: Claude types it from photos or the books into the git-ignored overlay, never into git.

### Claude (services lane)
- ~~GL-121 volume~~ (done 12-19); review and merge each round's train; GL-093 design note (whole-order jurisdiction files) before any agent builds it, since Lent and Holy Week rest on it.
- ~~GL-127 design note~~ (done 12-19); GL-126 harvest of the Guide archive once GL-125 merges.
- GL-070 turn-on with Ryan: put the first month of files on the volume, set `JURISDICTION_PUBLIC=antiochian`, check the render with the parish's checker, write the weekly runbook.

### Ryan, in one sitting
1. **GL-033:** the parish, who checks each week, and its antiphon practice.
2. **GL-059:** buy the Divine Liturgy pew book (2024) and the Liturgikon. **GL-100:** order the Holy Week and Pascha book now as well; Phase 6 needs it before Lent (starts 15 March 2027).
3. **GL-064:** ask the Archdiocese where parishes get the alleluia verses and whether the grant covers that book.
4. File who signed the 12-19 replies and the date in NOTES.md (keep the replies outside the repo). The wording is set: GL-122.
5. ~~GL-054~~ ruled KEEP 12-19 under the full grant, with the notice (GL-123). Say if the grant does not extend to text already in the public repo.
6. **GL-124:** ask HTM which books it can send as files (decides how fast the corpus fills). Optional: **GL-111** (AHOS, Baptism).
7. Later: **GL-132**, how to fill each book's gaps, once GL-129 counts them.

### Not in this phase
Phases 4–7 (weekday feasts, Lent, Holy Week, dateless): their tickets stay without `agent-ok` until GL-093's design note and this phase's exit. Phase 8 no longer waits: its corpus track (below) runs alongside.

## Corpus and any date (from 2026-12-19)
The 12-19 grant makes Phase 8 the main road, not a last option. **Exit (GL-115):** an Antiochian parish opens any date in 2028 and gets Antiochian Vespers and Liturgy with no section left OCA, and on every archived Guide date the engine matches the Guide section by section.

**Approach** (design note `design/any-date.md`, GL-127 done 12-19): no second engine and no second database. The shared assembler takes Antiochian rules as manifest rubric knobs, fixed text from GL-058's private root, Octoechos/Triodion/Pentecostarion text as private variable-source overlays (GL-119), and Menaion text as a private Raphaela-shaped layer (GL-133). Layers are filled by aligning each archived Guide file with our render of the same date (GL-134 gives every block its source address). Text comes from a private corpus filled first from the Archdiocese's own archive (about 8,570 Guide files, continuous since 2018-02-17: Sundays, Saturday and Wednesday Vespers, Presanctified, feasts, movable sets), then from HTM's books for what the Guide never publishes. The archive is also the test: each archived date is a published right answer. A current Guide file always wins over the engine for its date.

| Step | Ticket | Who | Waits for |
|---|---|---|---|
| Rights footnote, once at the end of each booklet | GL-122 | agent | — |
| Footnote also for the 5 HTM texts on the OCA side (closes GL-054) | GL-123 | agent | GL-122 |
| Ask HTM for digital files | GL-124 | Ryan | — |
| Archive fetcher (mocked HTTP) | GL-125 | agent | — |
| Harvest the archive locally | GL-126 | Claude | GL-125 |
| ~~Design note~~ (done 12-19) | GL-127 | Claude | — |
| Private root for variable-source overlays | GL-119 | agent | GL-058 |
| Menaion layers by name, private, `add` entries | GL-133 | agent | — |
| Source address `src` on every variable block | GL-134 | agent | — |
| Fill the layers by aligning Guide files with renders | GL-128 | agent | GL-119, GL-133, GL-134, converters GL-060/074/080 |
| Coverage report (keys only) | GL-129 | agent | GL-128 |
| Oracle scorecard, leave-one-out | GL-130 | agent | GL-128, GL-134 |
| Rule knobs, one per oracle finding (umbrella); lectionary GL-118 | GL-120 | agents | GL-130 |
| Serve from the corpus: complete and over threshold only | GL-131 | agent | GL-130 |
| How to fill the gaps, per book | GL-132 | Ryan | GL-129, GL-124 |

**Critical path:** GL-133 + GL-134 + GL-119 (after GL-058) → GL-128 → GL-130 → GL-131. The converters (Phases 1–3) feed the corpus, so they stay first. First payoff: GL-131, so a late Guide week no longer means OCA text. Then Phases 4–5 (weekday feasts, Lent) render from the corpus instead of waiting for files.

**What the archive will not give (a sourcing question, not permission: all of HTM's and the Archdiocese's texts are licensed for free ministry):** ordinary weekdays outside Lent (the Guide posts nothing on 144 days a year), most weekday saints, and English Holy Week (bilingual PDF only). GL-129 counts it; GL-132 decides HTM files, keying from print, or Guide-only, per book. Only one text in the plan is another publisher's: AHOS's Baptism book (GL-111). The engine uses our own calendar, not the Guide's GOARCH-supplied saints header.

**Rules that hold:** licensed text never in git; tests and CI use synthetic fixtures; agents never fetch real files; the oracle and coverage outputs carry keys and counts, never text; each booklet or service page with these texts ends with one rights footnote (never per section).

## Approach
Render the Archdiocese's per-date Online Liturgical Guide files faithfully: 13 of 18 parish sheets sampled are those files verbatim. Fixed texts come from the Archdiocese's books, typed into a git-ignored overlay. Licensed text never enters git; it lives in a private store (ruling under GL-031). Since 12-19 the whole HTM library is licensed: an any-date engine on the shared assembler, fed by a private corpus, is the road past the Guide's coverage (see "Corpus and any date").

## Phases (one milestone each in `.dg/`, label `antiochian-pN`)
1. **Sunday Divine Liturgy** (GL-031): merge the branch, private store, converter for every Liturgy file shape, structure contracts (no Beatitudes, one kontakion, troparia order with patron, one Epistle), fixed text from the pew book, alleluia source, patron, hierarchs, attribution, all surfaces, CI check, turn the church on.
2. **Great Vespers** on Saturdays and feast eves, Litia and Artoklasia, Wednesday Daily Vespers: the propers hook on every route, Psalter through the cascade, Vespers converter, structure knobs, fixed Vespers text.
3. **Sunday and feast Orthros**: fix the Matins overlay bug, Orthros converter, structure rules, "runs into the Liturgy" knob (shared with Tyler), fixed Orthros text.
4. **The feast cycle on weekdays**: register the 8 fixed files that bypass the cascade, weekday feast Liturgy, Royal Hours and Vesperal Liturgies of Nativity and Theophany, Kneeling Vespers, the Antiochian calendar layer, day list and search per jurisdiction.
5. **Great Lent**: whole-order jurisdiction files (services we don't build, reorders), Presanctified, Great Compline with St Andrew's Canon, Little Compline with the Akathist, Soul Saturdays, Forgiveness Vespers.
6. **Holy Week and Pascha**: after the 2027 Holy Week book; every service, including the Lamentations reorder, Holy Unction and Agape Vespers.
7. **Dateless services**: Trisagion for the departed, Baptism and Chrismation (AHOS permission), reader services.
8. **Any date**: licensed 12-19, GO (GL-117). Corpus from the Guide archive then HTM's books, shared assembler with Antiochian knobs, lectionary, oracle against the archive. Runs alongside Phases 2–5.

## Gates that hold everything
- Production store: Railway volume at `/data` (GL-056 ruled 12-18), **set up 12-19 (GL-121)** on oca-services, staging (`oca-services-volume`) and production (`oca-services-volume-DgkR`), 5 GB each, `JURISDICTION_PROPERS_DIR=/data/jurisdiction-propers` on both; `JURISDICTION_PUBLIC` unset (GL-070). Every deploy now has a few seconds of downtime (a service with a volume cannot overlap deploys). Staging holds ONE synthetic file (`antiochian/liturgy/2026-12-20.json`, placeholder text) that answers `not-public`; production's store is empty.
- How files reach the volume: the server fetches each week's Guide file from the Archdiocese's public file store and converts it in place (storing permitted since 12-18), so nobody uploads by hand; the fetch is GL-069/GL-070's work. Until then, by hand: `railway ssh -s oca-services -e <env> "<cmd>"` (a single quoted command; pipe a file in as base64, since the CLI joins arguments).
- GL-033: which parish, who checks each week, which antiphons.
- The HTM-labelled texts already in the repo (OCA side): its own ruling ticket.

## Verification (every phase)
- `npm run test:contracts`, with position assertions falsified once.
- Render the dates with and without the source files: with no file, nothing changes (whole-year diff for any shared-code change).
- `git ls-files local-sources` empty.
