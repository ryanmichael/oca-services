'use strict';

// Commemorations keyed by their distance from Pascha (`commemorations.pascha_offset`).
//
// `commemorations` is keyed by month-day, and a Triodion or Pentecostarion day
// scraped in the year it fell on some date was stored on THAT date. Every later
// year served it there: in 2027 the Sunday of Orthodoxy (03-21) sang the 4th
// Saturday of Lent's troparion, St John Climacus (04-11) Holy Saturday's, and
// Monday 03-01 the Sunday of Orthodoxy's. Each row is right for its own day —
// 2026 sang it there — so the fix is a key that moves with Pascha, not a
// delete: the Liturgy takes a day's troparia from this table alone, and the
// 12-03 delete of Lazarus Saturday left 2027-04-24 singing Martyr Savva.
// Migrations 2026-12-13-triodion-commemorations-pascha-offset-{column,keys}.sql.
//
// A row with a pascha_offset is served on the day that many days from that
// year's Pascha, and on no other day. A caller that passes no date keeps the
// plain month-day rows, as the weekday relocation in movable-commemorations.js
// does: the month-day explorers and audits are unchanged.
//
// Rows that fall on the day LEAD the list. Each is the lowest id on its own
// 2026 date (checked when it was keyed), so 2026 keeps its order exactly; a
// row relocated into another date would otherwise sort after that date's
// saints by id.

const { calculatePascha } = require('../../calendar/computus');
const { FIXED_GREAT_FEASTS } = require('../../calendar/fixed-feasts');

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Days from Pascha of the civil date `dateStr` ('YYYY-MM-DD'), or null when it
 * is not one. The civil date, not an Old-Style adjusted month-day: Pascha is
 * computed on the civil calendar.
 */
function paschaDistance(dateStr) {
  const m = typeof dateStr === 'string' && dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return Math.round((Date.UTC(y, mo - 1, d) - calculatePascha(y).getTime()) / DAY_MS);
}

// Does this DB carry the column yet? A copy that predates the migration (a
// fixture, an unmigrated checkout) keeps working on month-day alone. Only a
// `true` is cached: the boot migration may add the column after a first check.
let columnSeen = false;
function hasPaschaOffset(db) {
  if (columnSeen) return true;
  try {
    columnSeen = db.prepare('PRAGMA table_info(commemorations)').all()
      .some(c => c.name === 'pascha_offset');
  } catch { columnSeen = false; }
  return columnSeen;
}

/** `, pascha_offset` for a SELECT list when the column exists, else `, NULL AS pascha_offset`. */
function paschaOffsetSelect(db, alias = '') {
  const col = alias ? `${alias}.pascha_offset` : 'pascha_offset';
  return hasPaschaOffset(db) ? `, ${col} AS pascha_offset` : ', NULL AS pascha_offset';
}

/**
 * Relocate month-day rows by Pascha distance `dist`.
 *   - drop a row whose pascha_offset is set and is not `dist`
 *   - add the rows `fetchByOffset(dist)` returns that are not already here
 *   - rows whose pascha_offset is `dist` lead, in id order
 * `dist` null (no date) returns `rows` unchanged.
 *
 * On a fixed Great Feast (month-day `md`, e.g. '3-25') no movable row enters.
 * None of the keyed rows was ever scraped onto one, so the feast keeps the
 * service it had; the Annunciation on the 4th Saturday of Lent (2028) or on
 * the Sunday of St Mary of Egypt (2029) would otherwise make the Lenten day
 * its principal. How the two combine is the Typikon's, and no order in
 * reference/orders/ shows it: this keeps the feast, and adds nothing.
 */
function relocatePaschal(rows, dist, fetchByOffset, md = null) {
  if (dist == null) return rows;
  const kept = rows.filter(r => r.pascha_offset == null || r.pascha_offset === dist);
  if (md && FIXED_GREAT_FEASTS[md]) return kept.filter(r => r.pascha_offset == null);
  const ids = new Set(kept.map(r => r.id));
  const added = (fetchByOffset(dist) || []).filter(r => !ids.has(r.id));
  const falling = [...kept, ...added]
    .filter(r => r.pascha_offset === dist)
    .sort((a, b) => a.id - b.id);
  return [...falling, ...kept.filter(r => r.pascha_offset !== dist)];
}

module.exports = {
  paschaDistance,
  hasPaschaOffset,
  paschaOffsetSelect,
  relocatePaschal,
};
