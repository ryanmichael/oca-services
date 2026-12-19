# Plan: Antiochian parity

## Goal
An Antiochian parish opens Gladsome Light and gets every service it serves, in the texts it sings, as an OCA parish does today. Not needed for any coming service (Ryan, 2026-12-18): parity is the goal, not a date.

## Where it stands (2026-12-18)
- **Research done:** `RESEARCH-parity.md` (verdict, findings, phases) with full notes in `research/`; `RESEARCH-all-services.md` (12-14) for sources and architecture.
- **Permission (12-18):** the Archdiocese AND HTM allow use of the service texts, including storing and converting them, provided we do not monetize (NOTES.md). GL-032 done.
- **Code:** `jurisdiction-propers.js` (on staging) swaps Liturgy sections from a per-date file. The converter, check script and private store from `claude/antiochian-liturgy-p1` were merged 12-18 (GL-055, `dcea8bd`).
- The 12-13 demo is no longer served anywhere (GL-023 done 12-18).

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
- Production store: Railway volume at `/data` (GL-056 ruled 12-18); set up in GL-121 after GL-057.
- GL-033: which parish, who checks each week, which antiphons.
- The HTM-labelled texts already in the repo (OCA side): its own ruling ticket.

## Verification (every phase)
- `npm run test:contracts`, with position assertions falsified once.
- Render the dates with and without the source files: with no file, nothing changes (whole-year diff for any shared-code change).
- `git ls-files local-sources` empty.
