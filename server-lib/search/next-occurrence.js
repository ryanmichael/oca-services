'use strict';

/**
 * The next civil date a `commemorations` row falls on, for /api/search.
 *
 * Until 2026-12-19 the route dated every row `2026-MM-DD`, so in December most
 * saints came back with a date already past, and a movable row (the Sunday of
 * Orthodoxy, the Forefathers) would have kept its 2026 date in every year.
 *
 * A row is one of three kinds, the same three the services read:
 *   - `pascha_offset` set: that many days from Pascha (civil, in either style).
 *     Its month-day is only the date it was scraped on. See
 *     sources/paschal-commemorations.js.
 *   - registered in sources/movable-commemorations.js: the weekday inside its
 *     month-day window; its stored month-day is likewise just one year's.
 *   - otherwise: its month-day, thirteen days later on the civil calendar for
 *     the Old Style (the inverse of fixedFeastDate).
 * A February 29 waits for the next leap year: that is the only day the
 * services sing it.
 */

const { calculatePascha, fixedFeastDate } = require('../../calendar-rules');
const { movableEntry } = require('../sources/movable-commemorations');

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
// A Feb 29 can be eight years off across a century that is not a leap year.
const YEARS_AHEAD = 8;

const iso = (d) => d.toISOString().slice(0, 10);
const plusDays = (d, n) => new Date(d.getTime() + n * DAY_MS);

/** Civil date of the fixed month-day in `year`, or null when that year has no such day. */
function civilOf(year, month, day, style) {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  const shift = Math.round((d - fixedFeastDate(d, style)) / DAY_MS);
  return plusDays(d, shift);
}

/** Every civil date `row` falls on when its month-day is read in `year`, in order. */
function datesIn(row, year, style) {
  if (row.pascha_offset != null) return [plusDays(calculatePascha(year), row.pascha_offset)];
  const movable = movableEntry(row.title);
  if (!movable) return [civilOf(year, row.month, row.day, style)].filter(Boolean);
  const { month, from, to } = movable.window;
  const out = [];
  for (let day = from; day <= to; day++) {
    const d = civilOf(year, month, day, style);
    if (d && WEEKDAYS[d.getUTCDay()] === movable.weekday) out.push(d);
  }
  return out;
}

/**
 * First date on or after `from` ('YYYY-MM-DD') that `row`
 * ({ month, day, title, pascha_offset }) falls on, or null.
 */
function nextOccurrence(row, from, style = 'new') {
  const y0 = Number(from.slice(0, 4));
  // One year back: an Old Style December 25 is the next civil January 7.
  for (let y = y0 - 1; y <= y0 + YEARS_AHEAD; y++) {
    const hit = datesIn(row, y, style).map(iso).find(d => d >= from);
    if (hit) return hit;
  }
  return null;
}

module.exports = { nextOccurrence };
