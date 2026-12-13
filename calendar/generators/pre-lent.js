/**
 * Pre-Lenten (Triodion) Sunday + Meatfare Saturday Vespers generator.
 *
 *   - Publican & Pharisee Sunday
 *   - Prodigal Son Sunday
 *   - Meatfare Saturday (Soul Saturday structure)
 *   - Meatfare Sunday (Judgment)
 *   - Forgiveness Sunday (Cheesefare)
 *
 * Extracted from calendar-rules.js as Track D Step 8d.
 */

'use strict';

const { nowIso, SATURDAY_GREAT_VESPERS_PROKEIMENON } = require('../vespers-shared');

function generatePreLentenDay(dateStr, dow, tone, litKey) {
  const NAMES = {
    'triodion.publicanPharisee':  'Sunday of the Publican and Pharisee',
    'triodion.prodigalSon':       'Sunday of the Prodigal Son',
    'triodion.meatfareSaturday':  'Meatfare Saturday — Memorial for All the Departed',
    'triodion.meatfareSunday':    'Meatfare Sunday — Judgment Sunday',
    'triodion.forgivenessSunday': 'Forgiveness Sunday (Cheesefare Sunday)',
  };
  const name = NAMES[litKey] || `Pre-Lenten ${dow}`;
  const tk = `tone${tone}`;

  // ── Meatfare Saturday — Soul Saturday structure ─────────────────────────
  if (litKey === 'triodion.meatfareSaturday') {
    return {
      _meta: { generated: true, generatedAt: nowIso(),
               note: `Auto-generated ${name}. Variable texts (source:'db') keyed by '${litKey}'.` },
      date: dateStr, dayOfWeek: 'saturday',
      liturgicalContext: { season: 'preLenten', tone, toneSource: 'octoechosCycle' },
      commemorations: [],
      vespers: {
        serviceType: 'greatVespers',
        rubricNote: `${name} — Great Vespers (sung on Friday evening)`,
        lordICall: {
          tone,
          totalStichera: 6,
          slots: [{ verses: [6, 5, 4, 3, 2, 1], count: 6, source: 'db', key: `${litKey}.vespers.lordICall`, tone, label: 'Stichera' }],
          glory: { source: 'db', key: `${litKey}.vespers.lordICall.glory`, tone },
          now:   { source: 'octoechos', key: `${tk}.saturday.vespers.dogmatikon`, tone, label: 'Dogmatikon' },
        },
        prokeimenon: { pattern: 'soulSaturday' },
        aposticha: {
          slots: [
            { position: 1, source: 'db', key: `${litKey}.vespers.aposticha`, tone, label: 'Sticheron' },
            { position: 2, repeatPrevious: true },
            { position: 3, repeatPrevious: true },
          ],
          glory: { source: 'db', key: `${litKey}.vespers.aposticha.glory`, tone },
          now:   { source: 'db', key: `${litKey}.vespers.aposticha.now`,   tone, label: 'Theotokion' },
        },
        troparia: {
          source: 'db',
          slots: [
            { order: 1,          tone, source: 'db', key: `${litKey}.vespers.troparia` },
            { position: 'glory', tone, source: 'db', key: `${litKey}.vespers.troparia` },
            { position: 'now',   tone, source: 'db', key: `${litKey}.vespers.troparia.now`   },
          ],
        },
      },
    };
  }

  // ── Triodion Sundays — Great Vespers ────────────────────────────────────
  return {
    _meta: { generated: true, generatedAt: nowIso(),
             note: `Auto-generated ${name}. Tone ${tone}. Variable texts (source:'db') keyed by '${litKey}'.` },
    date: dateStr, dayOfWeek: 'sunday',
    liturgicalContext: { season: 'preLenten', tone, toneSource: 'octoechosCycle' },
    commemorations: [],
    vespers: {
      serviceType: 'greatVespers',
      rubricNote: `${name} — Great Vespers (sung on Saturday evening)`,
      lordICall: litKey === 'triodion.meatfareSunday'
        // Meatfare: reference/orders/2026-0215 appoints "6 stichera of the
        // Resurrection / 4 stichera from the Triodion" with no Menaion. The
        // Resurrection six are the Octoechos of THIS year's tone (the DB rows
        // are 2026's tone 3). P&P, Prodigal and Forgiveness keep the DB rows:
        // their 2026 orders split 4 + 3 + 3 around a Menaion (Meeting forefeast,
        // Forerunner) that is not there in other years, and no source here gives
        // the split without it.
        ? {
            tone,
            totalStichera: 10,
            slots: [
              { verses: [10, 9, 8, 7, 6, 5], count: 6, source: 'octoechos', key: `${tk}.saturday.vespers.lordICall.resurrectional`, tone, label: 'for the Resurrection' },
              { verses: [4, 3, 2, 1], count: 4, source: 'db', key: `${litKey}.vespers.lordICall`, category: 'triodionIdiomela', tone, label: 'from the Lenten Triodion' },
            ],
            // Own tone: the order's "Glory… Triodion, Tone 8" is the row's tone (see lent.js).
            glory: { source: 'db', key: `${litKey}.vespers.lordICall.glory`, tone, ownTone: true, label: 'from the Lenten Triodion' },
            now:   { source: 'octoechos', key: `${tk}.saturday.vespers.dogmatikon`, tone, label: 'Dogmatikon' },
          }
        : {
            tone,
            totalStichera: 6,
            slots: [
              { verses: [6, 5, 4, 3, 2, 1], count: 6, source: 'db', key: `${litKey}.vespers.lordICall`, tone, label: 'Stichera' },
            ],
            // Own tone here too. The Triodion doxastikon is the same hymn in
            // every year; only the week's tone moves. 2026-02-01 sang "I know
            // the value of tears" in Tone 1 (the week's) where the row and
            // order 2026-0201 give Tone 8; 02-22 "Adam sat before the gates of
            // Eden" Tone 4 for 6. D24 never saw them: it exempted any Glory
            // LABELLED Triodion (audit D24, 2026-12-13).
            glory: { source: 'db', key: `${litKey}.vespers.lordICall.glory`, tone, ownTone: true },
            now:   { source: 'octoechos', key: `${tk}.saturday.vespers.dogmatikon`, tone, label: 'Dogmatikon' },
          },
      prokeimenon: { ...SATURDAY_GREAT_VESPERS_PROKEIMENON },
      // The four Aposticha stichera are the Octoechos Resurrection stichera of
      // THIS year's tone. The `triodion.*` rows in `blocks` are 2026's OCA
      // texts: four distinct "for the Resurrection" stichera in 2026's tone,
      // matching octoechos.json in that tone up to punctuation. The old spec
      // took the first of them and repeated it three times, so it sang the
      // wrong tone and also dropped three stichera. Glory and Now stay the
      // Triodion's, from the DB.
      aposticha: {
        slots: [0, 1, 2, 3].map(i => ({
          position: i + 1, source: 'octoechos', key: `${tk}.saturday.vespers.aposticha.hymns.${i}`, tone, label: 'Sticheron',
        })),
        glory: { source: 'db', key: `${litKey}.vespers.aposticha.glory`, tone },
        now:   { source: 'db', key: `${litKey}.vespers.aposticha.now`,   tone, label: 'Theotokion' },
      },
      troparia: {
        source: 'db',
        slots: [
          // Resurrection troparion of this year's tone (see the Aposticha note).
          { order: 1,          tone, source: 'octoechos', key: `${tk}.saturday.vespers.troparion`, label: 'Resurrectional Troparion' },
          { position: 'glory', tone, source: 'db', key: `${litKey}.vespers.troparia.glory` },
          { position: 'now',   tone, source: 'octoechos', key: `${tk}.saturday.vespers.dismissalTheotokion`, label: 'Dismissal Theotokion' },
        ],
      },
    },
  };
}

module.exports = { generatePreLentenDay };
