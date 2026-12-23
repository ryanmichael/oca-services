'use strict';

/**
 * The service of a saint or feast, as a row of the week list: what a search
 * result (/api/search) and a named day on the calendar page (/api/days) open.
 *
 * Returns the pair the client looks a row up by (`.svc-row[data-date][data-svc]`),
 * so it must name a service `/api/days` lists on that date, under the CLIENT's
 * key: the catalog's `allNightVigil` is the row `vigil`.
 *
 * The liturgical day begins at evening: a feast on the 6th is sung first at
 * Vespers on the evening of the 5th. Vespers on the 6th belongs to the 7th, so
 * it is never offered for this feast. Until 2026-12-19 search opened exactly
 * that, or a service type no row carries ('all-night-vigil'): 19 of 316 results
 * reached their own feast.
 *
 * Test: test/contracts/search-feast-service.test.js
 */

const { SERVICE_CATALOG, dayContext } = require('./service-catalog');

const DAY_MS = 24 * 60 * 60 * 1000;

// Where a feast's services stand, best first: on the EVE or on its own DAY.
// A day's own special service outranks plain Daily Vespers the night before:
// "Eve of the Nativity" is its Vesperal Liturgy, Holy Monday its Bridegroom
// Matins. The Passion Gospels, the Lamentations and Bridegroom Matins are the
// next day's Matins; Kneeling Vespers is the Vespers of the Day of the Spirit.
// The DAY never offers Vespers: that evening is the next day's. (Burial Vespers
// is Great Friday's own.)
const RANKED = [
  ['eve', 'passionGospels'], ['eve', 'lamentations'], ['eve', 'bridegroomMatins'], ['eve', 'kneelingVespers'],
  ['eve', 'allNightVigil'], ['eve', 'greatVespers'],
  ['day', 'paschaCollection'], ['day', 'vesperalLiturgy'],
  ['eve', 'dailyVespers'],
  ['day', 'liturgy'], ['day', 'presanctified'], ['day', 'burialVespers'], ['day', 'royalHours'], ['day', 'matins'],
];

const ROW_KEY = { allNightVigil: 'vigil' };
const BY_KEY = new Map(SERVICE_CATALOG.map(s => [s.key, s]));

const noon = (dateStr) => new Date(`${dateStr}T12:00:00Z`);
const dayBefore = (dateStr) => new Date(noon(dateStr).getTime() - DAY_MS).toISOString().slice(0, 10);

/**
 * { dateStr, svcType } for a feast on `feastDate`, or null when nothing of its
 * own is served. On the feast itself (`today`) last night's services are over,
 * so it opens on today's. A feast wholly past opens as it was kept, eve first.
 */
function feastService(feastDate, today, ctx, { style = 'new', sources = null, rubrics = null,
                                               translation = null } = {}) {
  // The translation gives each day its jurisdiction, as /api/days builds it,
  // so a row named here is one the list shows (GL-091).
  const at = (dateStr) => ({ dateStr, day: dayContext(ctx, noon(dateStr), style, sources, rubrics, translation) });
  const on = { day: at(feastDate), eve: feastDate === today ? null : at(dayBefore(feastDate)) };
  for (const [when, key] of RANKED) {
    if (on[when] && BY_KEY.get(key).isServed(on[when].day)) {
      return { dateStr: on[when].dateStr, svcType: ROW_KEY[key] || key };
    }
  }
  return null;
}

module.exports = { feastService };
