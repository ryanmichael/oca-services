/**
 * Bright Week day entry generator.
 *
 * All services during Bright Week use Paschal texts sourced from the DB.
 *
 * Extracted from calendar-rules.js as Track D Step 8b.
 */

'use strict';

const { nowIso } = require('../vespers-shared');

function generateBrightWeekDay(dateStr, dow, litKey) {
  const names = {
    sunday:    'Holy Pascha',
    monday:    'Bright Monday',
    tuesday:   'Bright Tuesday',
    wednesday: 'Bright Wednesday',
    thursday:  'Bright Thursday',
    friday:    'Bright Friday',
    saturday:  'Bright Saturday',
  };
  const name = names[dow] || `Bright Week ${dow}`;

  return {
    _meta: {
      generated:   true,
      generatedAt: nowIso(),
      note:        `Auto-generated ${name}. Variable texts (source:'db') keyed by '${litKey}'.`,
    },
    date:      dateStr,
    dayOfWeek: dow,
    liturgicalContext: { season: 'brightWeek' },
    commemorations: [],
    vespers: {
      serviceType: 'greatVespers',
      paschalOpening: true,
      rubricNote:  `${name} — Paschal Vespers`,
      lordICall: {
        totalStichera: 6,
        slots: [
          { verses: [6, 5, 4, 3, 2, 1], count: 6, source: 'db', tone: 2,
            key: `${litKey}.vespers.lordICall`, label: 'Stichera' },
        ],
        glory: { source: 'db', key: `${litKey}.vespers.lordICall.glory` },
        now:   { source: 'db', key: `${litKey}.vespers.lordICall.now`, label: 'Theotokion' },
      },
      prokeimenon: (() => {
        const BRIGHT_PROK = {
          sunday:    { pattern: 'great',   key: 'whoIsSoGreat' },
          monday:    { pattern: 'great',   key: 'whoIsSoGreat' },
          tuesday:   { pattern: 'great',   key: 'ourGodIsInHeaven' },
          wednesday: { pattern: 'great',   key: 'iCriedAloud' },
          thursday:  { pattern: 'great',   key: 'hearkenUntoMyPrayer' },
          friday:    { pattern: 'great',   key: 'iLoveThee' },
          saturday:  { pattern: 'weekday', weekday: 'saturdayGreatVespers' },
        };
        return BRIGHT_PROK[dow] ?? { pattern: 'weekday', weekday: 'saturdayGreatVespers' };
      })(),
      // ── Aposticha → end of service ─────────────────────────────────────
      // As the OCA service texts print every Bright Week Vespers
      // (storage/raw/2026-0413…0418-texts-tt.xml; spec:
      // features/bright-week-vespers-ending.md):
      //   the day's Resurrection sticheron (Octoechos, the day's tone) →
      //   "(Then the Paschal Stichera with their verses from Psalm 67)" →
      //   four Paschal stichera, each after its Ps 67 / 117 verse →
      //   "Glory… now and ever…" "This is the day of resurrection!… Christ is
      //   risen… (thrice)".
      // Bright Friday (the Life-giving Spring) keeps the Resurrection
      // sticheron and then sings the Spring's stichera on Ps 45 verses, with
      // the Spring's doxastichon at "Glory" and "This is the day" at "Now".
      //
      // The service ends there: no "Lord, now lettest Thou", no Trisagion
      // prayers, no Troparia. The Paschal dismissal follows (paschalEnding).
      //
      // The weekday entries used to repeat the Resurrection sticheron three
      // times on the weekday Ps 122 verses and then print the Liturgy's
      // kontakion and hypakoe as "Troparia" — the troparia key resolved to the
      // Liturgy rows that db-source merges into the same section.
      //
      // Only the 'sunday' entry (Pascha itself, served on Holy Saturday's
      // civil evening) keeps its hand-authored rows.
      // Pascha's own entry is reached only from Holy Saturday's civil evening,
      // and nothing called Vespers is served then: Holy Saturday's Vespers is
      // sung that MORNING with the Liturgy of St Basil ("Vespers and the Divine
      // Liturgy of St. Basil the Great (sung on Saturday)",
      // 2026-0411-texts-tt.xml), and the night belongs to the Midnight Office
      // and Paschal Matins. The Vespers of Pascha itself is sung on Pascha
      // evening, i.e. the Bright Monday entry ("Vespers of Pascha (sung on
      // Sunday)", 2026-0413-texts-tt.xml). The service list stops offering it.
      ...(dow === 'sunday' ? { eveNotServed: true } : {}),
      paschalAposticha: true,
      paschalEnding: true,
      dismissal: { opening: 'paschal' },
      aposticha: brightWeekAposticha(dow, litKey),
      troparia: null,
    },
  };
}

const APOSTICHA = (litKey) => `${litKey}.vespers.aposticha`;

function brightWeekAposticha(dow, litKey) {
  const key = APOSTICHA(litKey);
  // Pascha (vespersDate = Pascha; civil Holy Saturday evening): the
  // hand-authored brightWeek.sunday rows, unchanged.
  if (dow === 'sunday') {
    return {
      slots: [
        { position: 1, source: 'db', key: `${key}.hymns.0`, tone: 2, label: 'for the Resurrection' },
        { position: 2, source: 'db', key: `${key}.hymns.1`, tone: 5, label: 'Paschal Sticheron' },
        { position: 3, source: 'db', key: `${key}.hymns.2`, tone: 5, label: 'Paschal Sticheron' },
        { position: 4, source: 'db', key: `${key}.hymns.3`, tone: 5, label: 'Paschal Sticheron' },
        { position: 5, source: 'db', key: `${key}.hymns.4`, tone: 5, label: 'Paschal Sticheron' },
      ],
      glory: { source: 'db', key: `${key}.now`, combinesGloryNow: true, appendKey: 'paschal.christIsRisenThrice' },
    };
  }

  // "This is the day of resurrection" is the section's FIRST Now. The 2026
  // Bright Tuesday rows carried a second Glory/Now pair after it (St Tikhon's
  // troparion and a Dismissal Theotokion, transferred there that year only),
  // so `.now` — the last — sang the 2026 Theotokion in every year. GL-042
  // deleted that pair; reading the first Now still guards against another.
  const thisIsTheDay = { source: 'db', key: `${key}.nows.0`, tone: 5 };

  if (dow === 'friday') {
    // The Life-giving Spring (2026-0417-texts-tt.xml): the first Spring
    // sticheron follows the Resurrection sticheron with no verse ("And
    // immediately, we continue with the hymns for the Theotokos"); the next two
    // take Ps 45:4b and 45:4a.
    return {
      verseSet: 'lifeGivingSpring',
      slots: [
        { position: 1, source: 'db', key: `${key}.hymns.0`, label: 'for the Resurrection' },
        { position: 2, source: 'db', key: `${key}.hymns.1`, label: 'for the Theotokos', noVerse: true,
          rubricBefore: 'paschal.springRubric' },
        { position: 3, source: 'db', key: `${key}.hymns.2`, label: 'for the Theotokos', verseIndex: 0 },
        { position: 4, source: 'db', key: `${key}.hymns.3`, label: 'for the Theotokos', verseIndex: 1 },
      ],
      glory: { source: 'db', key: `${key}.glory`, label: 'for the Theotokos' },
      now:   { ...thisIsTheDay, appendKey: 'paschal.christIsRisenThrice' },
    };
  }

  return {
    slots: [
      { position: 1, source: 'db', key: `${key}.hymns.0`, label: 'for the Resurrection' },
      { position: 2, source: 'db', key: `${key}.hymns.1`, tone: 5, label: 'Paschal Sticheron',
        rubricBefore: 'paschal.apostichaRubric' },
      { position: 3, source: 'db', key: `${key}.hymns.2`, tone: 5, label: 'Paschal Sticheron' },
      { position: 4, source: 'db', key: `${key}.hymns.3`, tone: 5, label: 'Paschal Sticheron' },
      { position: 5, source: 'db', key: `${key}.hymns.4`, tone: 5, label: 'Paschal Sticheron' },
    ],
    glory: { ...thisIsTheDay, combinesGloryNow: true, appendKey: 'paschal.christIsRisenThrice' },
  };
}

module.exports = { generateBrightWeekDay };
