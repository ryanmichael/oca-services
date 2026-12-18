# Feature: Bright Week Vespers, from the Aposticha to the end

**Status:** shipped (this commit)
**Contract test:** `test/contracts/bright-week-vespers-ending.test.js` (port 3171)
**Related:** `features/aposticha-feast-verses.md`, `features/aposticha-glory-before-now.md`

## Purpose

The six Vespers of Bright Week end the way the OCA service texts print them.
The six are Pascha evening through Bright Friday evening: API dates
2027-05-02 … 05-07 and 2028-04-16 … 04-21. The source is
`storage/raw/2026-0413…0418-texts-tt.xml`. Each file's Vespers is "sung on" the
evening before, which matches our date shift.

## What the books print

Every evening:

1. **The day's Resurrection sticheron.** It comes from the Octoechos, in the day's tone: Pascha
   evening Tone 2, then 3, 4, 5, 6, 8. No verse comes before it.
2. "(Then the Paschal Stichera with their verses from Psalm 67)".
3. **Four Paschal stichera**, each after its verse:
   - "Let God arise…" → "Today, a sacred Pascha"
   - "As smoke vanishes…" → "Come from that scene, O women"
   - "So the sinners will perish…" → "The myrrh-bearing women"
   - "This is the day which the Lord has made…" → "Pascha of beauty"
4. "Glory… now and ever…", then "This is the day of resurrection!…" and
   "Christ is risen from the dead… (thrice)".
5. **Nothing else.** There is no "Lord, now lettest Thou", no Trisagion prayers
   and no Troparia.

**Bright Friday (the Life-giving Spring).** The Resurrection sticheron comes
first. Then come three stichera of the Spring. The book prints "(And
immediately, we continue with the hymns for the Theotokos:)", so the first
Spring sticheron has no verse. The other two follow Ps 45:4b and Ps 45:4a.
"Glory" takes the Spring's "Let us sound the trumpet in hymns", and "now and
ever" takes "This is the day".

**The dismissal.** No Vespers file prints one, but the Liturgy section of the
same files gives the Bright Week rubric:

- Instead of "Glory to Thee, O Christ our God…", the priest sings "Christ is
  risen from the dead, trampling down death by death," and the choir concludes
  "and upon those in the tombs bestowing life".
- The priest gives the Dismissal.
- "Christ is risen" is sung thrice.
- The service ends with "And unto us He has given eternal life. Let us worship
  His Resurrection on the third day!"

We follow the Paschal Matins closing we already print
(`assemblers/paschal-matins.js`):

- Wisdom / Father, bless / Blessed be He Who Is / Amen. Confirm (Tyler:
  Establish).
- The "Christ is risen" exchange between priest and choir.
- "May Christ our true God, Who rose from the dead…".
- "Christ is risen! / Indeed He is risen!" three times.
- "Christ is risen" (thrice), then "And unto us…".

"Most holy Theotokos, save us" and "More honorable…" drop out. There is no
weekday patron.

## The defect (found 2026-12-10)

`calendar/generators/bright-week.js` gave the Paschal Aposticha only to the
`sunday` entry. Pascha's own entry is reached only from Holy Saturday's
evening, which serves no Vespers at all. The six real Bright Week evenings:

- sang the Resurrection sticheron **three times** on the weekday Ps 122 verses;
- labelled "This is the day" a "Theotokion";
- then printed the Nunc Dimittis;
- then printed the Liturgy's kontakion "Thou didst descend" and hypakoe
  "Before the dawn" as "Troparia". `db-source.js` merges the Liturgy rows into
  the same section, so the troparia key resolved to them;
- then printed the ordinary dismissal.

**Bright Tuesday** also printed St Tikhon. The OCA moved his repose (April 7)
to Bright Tuesday in **2026 only**, because April 7 fell in Holy Week that year.
The scrape stored his troparion and a Dismissal Theotokion as a second
Glory/Now pair inside the `brightWeek.tuesday` Aposticha rows. So `.now` (the
last Now) became "We praise thee as the mediatrix…", and the Troparia became
his. This is the "movable rows are ONE year" defect class.

## Fix (code only; `storage/oca.db` unchanged)

- **`bright-week.js`.** Every evening gets the book's Aposticha (Friday gets the
  Spring shape). It also gets `paschalEnding: true`, `troparia: null` and
  `dismissal: { opening: 'paschal' }`. The Glory/Now reads `aposticha.nows.0`:
  that is the section's **first** Now, "This is the day", so the 2026 Tikhon
  pair is never reached.
- **`db-source.js`.** Adds a `nows` array (every Now-position hymn in order).
  `now` is unchanged.
- **`aposticha.js`.** Three new slot options: `rubricBefore` (a fixed rubric
  line), `noVerse` and `verseIndex`. The Glory/Now spec gets `appendKey`. The
  stored "This is the day" stops at "and so let us cry:" (the scraper took the
  "Christ is risen" lines for a troparion), so `appendKey` adds
  `paschal.christIsRisenThrice`. It skips a row that already has "Christ is
  risen".
- **`vespers.js`.** `paschalEnding` skips the Nunc Dimittis and the Troparia.
- **`dismissal.js`.** `opening: 'paschal'` builds the Paschal dismissal. Texts
  are in `vespers-fixed.json` `dismissal.paschal`, so overlays can reword them.
- **`vespers-fixed.json`.** Adds `paschal.*` (the two rubrics and the
  "(thrice)" tail), `aposticha.feastVerses.lifeGivingSpring` and
  `dismissal.paschal.*`.

## Holy Saturday evening (API 2027-05-01)

Its Vespers entry is Pascha's own. Nothing called Vespers is served that night:

- Holy Saturday's Vespers is sung in the **morning** with the Liturgy of St
  Basil ("Vespers and the Divine Liturgy of St. Basil the Great (sung on
  Saturday)", `2026-0411-texts-tt.xml`).
- The night belongs to the Midnight Office and Paschal Matins.
- The Vespers of Pascha is sung on Pascha **evening** ("Vespers of Pascha (sung
  on Sunday)", `2026-0413`). That is the Bright Monday entry, API 2027-05-02.

The Pascha entry now carries `eveNotServed`, so `service-catalog.js` no longer
lists Great Vespers on Holy Saturday. A direct `/api/service?date=…-05-01`
still renders the hand-authored `brightWeek.sunday` rows, with the Bright Week
ending.

## Not covered (open)

- ~~**Bright Tuesday Lord I Call still sings 2026's Tikhon split.**~~ Fixed by
  GL-042 (`storage/migrations/2026-12-17-brightweek-tuesday-st-tikhon.sql`). All
  of Tikhon's rows under `brightWeek.tuesday` are gone, Vespers and Liturgy, and
  so is the Aposticha's 2026 troparion/Theotokion pair. Lord I Call takes the
  shape of every other saint-free Bright Week evening: Tone 3 Octoechos
  Resurrection stichera 1–6, the Doxastichon at Glory, and the Dogmatikon.
  Stichera 4–6 and the Doxastichon are copied from the OCA 2026-05-03 texts.
  Contract: `test/contracts/brightweek-tuesday-tikhon.test.js`. Drift guard:
  `audit:movable-projection`, bucket `named-saint-in-movable`.
- **The opening is not the book's.** The books open with "Christ is risen"
  thrice and the Paschal verses; we print "Christ is risen" 2½ times and then
  the ordinary opening. Lord I Call's slot tone is hard-coded at 2. Both are
  before the Aposticha.
- **St Tikhon transferred in other years.** When April 7 falls in Holy Week
  again (e.g. Pascha 2029-04-08), nothing transfers him. Until GL-042, 2029's
  Bright Tuesday sang him by accident, from the 2026 rows. It no longer does.
  His own commemoration (04-07) has no `stichera` rows. His Lord I Call
  stichera and doxastika survive only in
  `audit/brightweek-tuesday-tikhon-removed.json`.
