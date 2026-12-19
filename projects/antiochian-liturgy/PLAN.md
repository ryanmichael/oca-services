# Plan: Antiochian parity

## Goal
An Antiochian parish opens Gladsome Light and gets every service it serves, in the texts it sings, as an OCA parish does today. Not needed for any coming service (Ryan, 2026-12-18): parity is the goal, not a date.

## Where it stands (2026-12-18)
- **Research done:** `RESEARCH-parity.md` (verdict, findings, phases) with full notes in `research/`; `RESEARCH-all-services.md` (12-14) for sources and architecture.
- **Permission (12-18):** the Archdiocese AND HTM allow use of the service texts, including storing and converting them, provided we do not monetize (NOTES.md). GL-032 done.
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
- GL-070 turn-on with Ryan: put the first month of files on the volume, set `JURISDICTION_PUBLIC=antiochian`, check the render with the parish's checker, write the weekly runbook.

### Ryan, in one sitting
1. **GL-033:** the parish, who checks each week, and its antiphon practice.
2. **GL-059:** buy the Divine Liturgy pew book (2024) and the Liturgikon. **GL-100:** order the Holy Week and Pascha book now as well; Phase 6 needs it before Lent (starts 15 March 2027).
3. **GL-064:** ask the Archdiocese where parishes get the alleluia verses and whether the grant covers that book.
4. **GL-067:** file the written grants (who signed, date, any attribution wording); the notice uses a placeholder until then.
5. **GL-054:** rule whether HTM's grant covers the HTM texts already committed on the OCA side (committing to a public repo is republishing, not use).
6. Optional now, since replies are slow: **GL-111** (AHOS, Baptism) and **GL-116** (HTM corpus licence, Phase 8).

### Not in this phase
Phases 4–8 (weekday feasts, Lent, Holy Week, dateless, any date): their tickets stay without `agent-ok` until GL-093's design note and this phase's exit.

## Approach
Render the Archdiocese's per-date Online Liturgical Guide files faithfully: 13 of 18 parish sheets sampled are those files verbatim. Fixed texts come from the Archdiocese's books, typed into a git-ignored overlay. Licensed text never enters git; it lives in a private store (ruling under GL-031). An any-date engine is a last, optional phase that needs an HTM corpus licence.

## Phases (one milestone each in `.dg/`, label `antiochian-pN`)
1. **Sunday Divine Liturgy** (GL-031): merge the branch, private store, converter for every Liturgy file shape, structure contracts (no Beatitudes, one kontakion, troparia order with patron, one Epistle), fixed text from the pew book, alleluia source, patron, hierarchs, attribution, all surfaces, CI check, turn the church on.
2. **Great Vespers** on Saturdays and feast eves, Litia and Artoklasia, Wednesday Daily Vespers: the propers hook on every route, Psalter through the cascade, Vespers converter, structure knobs, fixed Vespers text.
3. **Sunday and feast Orthros**: fix the Matins overlay bug, Orthros converter, structure rules, "runs into the Liturgy" knob (shared with Tyler), fixed Orthros text.
4. **The feast cycle on weekdays**: register the 8 fixed files that bypass the cascade, weekday feast Liturgy, Royal Hours and Vesperal Liturgies of Nativity and Theophany, Kneeling Vespers, the Antiochian calendar layer, day list and search per jurisdiction.
5. **Great Lent**: whole-order jurisdiction files (services we don't build, reorders), Presanctified, Great Compline with St Andrew's Canon, Little Compline with the Akathist, Soul Saturdays, Forgiveness Vespers.
6. **Holy Week and Pascha**: after the 2027 Holy Week book; every service, including the Lamentations reorder, Holy Unction and Agape Vespers.
7. **Dateless services**: Trisagion for the departed, Baptism and Chrismation (AHOS permission), reader services.
8. **Any date**: HTM corpus licence, then a go/no-go ruling, lectionary, private corpus store, engine. May never open.

## Gates that hold everything
- Production store: Railway volume at `/data` (GL-056 ruled 12-18), **set up 12-19 (GL-121)** on oca-services, staging (`oca-services-volume`) and production (`oca-services-volume-DgkR`), 5 GB each, `JURISDICTION_PROPERS_DIR=/data/jurisdiction-propers` on both; `JURISDICTION_PUBLIC` unset (GL-070). Every deploy now has a few seconds of downtime (a service with a volume cannot overlap deploys). Staging holds ONE synthetic file (`antiochian/liturgy/2026-12-20.json`, placeholder text) that answers `not-public`; production's store is empty.
- How files reach the volume: the server fetches each week's Guide file from the Archdiocese's public file store and converts it in place (storing permitted since 12-18), so nobody uploads by hand; the fetch is GL-069/GL-070's work. Until then, by hand: `railway ssh -s oca-services -e <env> "<cmd>"` (a single quoted command; pipe a file in as base64, since the CLI joins arguments).
- GL-033: which parish, who checks each week, which antiphons.
- The HTM-labelled texts already in the repo (OCA side): its own ruling ticket.

## Verification (every phase)
- `npm run test:contracts`, with position assertions falsified once.
- Render the dates with and without the source files: with no file, nothing changes (whole-year diff for any shared-code change).
- `git ls-files local-sources` empty.
