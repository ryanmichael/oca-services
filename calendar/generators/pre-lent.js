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

// ── Aposticha "Now and ever" of the Publican and Prodigal Sundays ──────────
//
// The `triodion.*` DB rows were scraped in 2026, when the Publican fell on
// 02-01 (Forefeast of the Meeting) and the Prodigal on 02-08 (its Afterfeast).
// Their Now rows are therefore the MEETING's hymns of those two days, and the
// old spec sang them every year: "The holy Virgin brought the Holy One…" on
// every Publican eve (2027-02-20, three weeks after the feast) and "The
// Ancient of Days…" on every Prodigal eve (GL-047).
//
// The Glory is the Triodion's own doxastikon (fixed tone, whatever the week's
// tone). The Now is:
//   - outside the Meeting's days, the Octoechos Aposticha Theotokion in the
//     tone of that Glory, not the week's: Publican Tone 5 "O most precious
//     Virgin" (reference/scrape/2024-02-25.docx, week tone 5); Prodigal Tone 6
//     "My Maker and Redeemer" (2024-03-03.docx, week tone 6; 2025-02-16.docx,
//     week tone 1). The same rule the Menaion injection applies to a Sunday
//     Glory (server-lib/assemble/for-date.js, "tone of the Glory").
//   - inside them, the Meeting's hymn of that day; the Triodion keeps the Glory.
const TRIODION_APOSTICHA_GLORY_TONE = {
  'triodion.publicanPharisee': 5,   // "The weight of my transgressions", rows 5384/5438
  'triodion.prodigalSon':      6,   // "I, a wretched man, hide my face", rows 5494/5553
};

// The Meeting's hymn at that Now, by month-day. Every text is a row of the
// feast's own service (02-02, "The Meeting of our Lord…", source oca-feast),
// word-identical to the row the day's scrape prints (checked 2026-12-18):
//   02-01 litya 5 = "The holy Virgin brought…", Tone 2: Publican on the
//         Forefeast, Now "for the Forefeast" (2026-02-01.docx).
//   02-03 litya 2 = "Today He Who once gave the Law…", Tone 1: the day's
//         "Glory… now and ever… for the Feast" (2024-02-03.docx).
//   02-04 litya 5 = "The holy Virgin brought…", Tone 2: the day's "Glory…
//         now and ever… for the Feast", on a Sunday (2024-02-04.docx).
//   02-08 litya -1 = "The Ancient of Days…", Tone 5: Prodigal in the
//         Afterfeast, Now "for the Feast" (2026-02-08.docx).
//   02-09 aposticha 0 = "He Who is borne on high…", Tone 8: Publican on the
//         Leavetaking, Now "for the Feast" (2025-02-09.docx).
// 02-03 and 02-04 come from evenings with no Triodion: there the day's feast
// hymn takes "Glory… now and ever", and on a Triodion Sunday the Triodion
// takes the Glory and the feast hymn the Now, as on 02-01, 02-08 and 02-09.
// 02-05, 02-06 and 02-07 have no OCA source in the repo for this slot: they
// keep the stored row until ruled (the St Sergius Menaion gives "The Ancient
// of Days" at 02-06's Now but the troparion at 02-05/02-07, and on 02-08 it
// disagrees with the OCA scrape). 02-02 itself never reaches this generator:
// the Great Feast takes the day (calendar/entry.js).
const MEETING_FEAST = { month: 2, day: 2, title: 'The Meeting of our Lord' };
const MEETING_APOSTICHA_NOW = {
  '02-01': { ...MEETING_FEAST, section: 'litya',     order: 5,  tone: 2, label: 'For the Forefeast' },
  '02-03': { ...MEETING_FEAST, section: 'litya',     order: 2,  tone: 1, label: 'For the Feast' },
  '02-04': { ...MEETING_FEAST, section: 'litya',     order: 5,  tone: 2, label: 'For the Feast' },
  '02-08': { ...MEETING_FEAST, section: 'litya',     order: -1, tone: 5, label: 'For the Feast' },
  '02-09': { ...MEETING_FEAST, section: 'aposticha', order: 0,  tone: 8, label: 'For the Feast' },
};
const MEETING_UNRULED = new Set(['02-05', '02-06', '02-07']);

// `menaionMD` is the Menaion's month-day ('MM-DD') for the date: the civil one
// on the New Style, the Julian one on the Old (fixedFeastDate).
function triodionSundayApostichaNow(dateStr, litKey, tone, menaionMD) {
  const stored = { source: 'db', key: `${litKey}.vespers.aposticha.now`, tone, label: 'Theotokion' };
  const gloryTone = TRIODION_APOSTICHA_GLORY_TONE[litKey];
  if (!gloryTone) return stored;
  const md = menaionMD || String(dateStr).slice(5, 10);
  const feast = MEETING_APOSTICHA_NOW[md];
  if (feast) {
    const { tone: feastTone, label, ...ref } = feast;
    // Resolved against the DB by server-lib/assemble/for-date.js
    // (`menaionRef`), which falls back to `fallback` if the row is missing.
    return {
      source: 'menaion', key: `auto.${dateStr}.aposticha.now`, tone: feastTone, label,
      menaionRef: ref, fallback: stored,
    };
  }
  if (MEETING_UNRULED.has(md)) return stored;
  return {
    source: 'octoechos', key: `tone${gloryTone}.saturday.vespers.aposticha.theotokion`,
    tone: gloryTone, label: 'Theotokion',
  };
}

function generatePreLentenDay(dateStr, dow, tone, litKey, { menaionMD } = {}) {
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
      // wrong tone and also dropped three stichera. The Glory stays the
      // Triodion's, from the DB; the Now is the day's (see
      // triodionSundayApostichaNow).
      aposticha: {
        slots: [0, 1, 2, 3].map(i => ({
          position: i + 1, source: 'octoechos', key: `${tk}.saturday.vespers.aposticha.hymns.${i}`, tone, label: 'Sticheron',
        })),
        glory: { source: 'db', key: `${litKey}.vespers.aposticha.glory`, tone },
        now:   triodionSundayApostichaNow(dateStr, litKey, tone, menaionMD),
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

module.exports = { generatePreLentenDay, triodionSundayApostichaNow, MEETING_APOSTICHA_NOW };
