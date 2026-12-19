'use strict';

/**
 * The service a saint or feast result opens in the week list, for /api/search.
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

// Services of the feast that stand on the evening before it, best first. The
// Passion Gospels and the Lamentations are the next day's Matins, and are what
// is served on those two evenings whatever Vespers the day also lists.
const ON_THE_EVE = ['passionGospels', 'lamentations', 'allNightVigil', 'greatVespers', 'dailyVespers'];
// Services of the feast on its own date, best first. No Vespers here: that
// evening is the next day's. (Burial Vespers is Great Friday's own.)
const ON_THE_DAY = ['paschaCollection', 'vesperalLiturgy', 'liturgy', 'presanctified',
  'burialVespers', 'bridegroomMatins', 'royalHours', 'matins'];

const ROW_KEY = { allNightVigil: 'vigil' };
const BY_KEY = new Map(SERVICE_CATALOG.map(s => [s.key, s]));

const noon = (dateStr) => new Date(`${dateStr}T12:00:00Z`);
const dayBefore = (dateStr) => new Date(noon(dateStr).getTime() - DAY_MS).toISOString().slice(0, 10);

function firstServed(keys, dateStr, ctx, { style, sources, rubrics }) {
  const day = dayContext(ctx, noon(dateStr), style, sources, rubrics);
  const key = keys.find(k => BY_KEY.get(k).isServed(day));
  return key ? { dateStr, svcType: ROW_KEY[key] || key } : null;
}

/**
 * { dateStr, svcType } for a feast on `feastDate`, or null when nothing of its
 * own is served. An eve already past (before `today`) is skipped, so a feast
 * kept today opens on today's Liturgy or Matins.
 */
function feastService(feastDate, today, ctx, { style = 'new', sources = null, rubrics = null } = {}) {
  const opts = { style, sources, rubrics };
  const eve = dayBefore(feastDate);
  return (eve >= today && firstServed(ON_THE_EVE, eve, ctx, opts))
    || firstServed(ON_THE_DAY, feastDate, ctx, opts);
}

module.exports = { feastService };
