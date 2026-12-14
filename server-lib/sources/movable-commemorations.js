'use strict';

// Movable commemorations that are stored on a FIXED month-day in
// `commemorations`, because that is the only key the table has.
//
// The Sunday of the Forefathers is "the Sunday between December 11 and 17"
// (2025 → 12-14, 2026 → 12-13, 2027 → 12-12). Its row sits on 12-13, so every
// fixed-date reader served it on Dec 13 in any year and on no other date: the
// real 2027 Forefathers Sunday (12-12) got none of its propers, and Monday
// 2027-12-13 got all of them. The Liturgy already resolved the Sunday movably
// through orthocal; Vespers and Matins read the fixed row. Found 2026-12-10
// reviewing the choir packet for 2026-12-12/13 (docs/choir-packets/2026-12-10).
//
// The rule needs only the weekday, not the year: "this day is a Sunday and its
// month-day lies in the window". A caller that does not pass `weekday` keeps
// the plain fixed-date behaviour, so the read-only routes and audits that look
// a month-day up are unchanged.
//
// `saintTakesGlory`: when a saint whose own stichera are sung shares the
// Sunday, the saint takes every "Glory…" and the commemoration's doxastikon
// steps down to "Now and ever…". The 2026-12-13 OCA order states it outright:
//   Lord I Call   Glory… St. Herman, Tone 5 / Now… Dogmatic Theotokion
//   Litya         Glory… St. Herman, Tone 5 / Now… Forefathers, Tone 1 (from the "Glory" of Litya)
//   Aposticha     Glory… St. Herman, Tone 1 / Now… Forefathers, Tone 3 (from the "Glory" of the Aposticha)
//   Troparia      Resurrection / Glory… St. Herman / Now… Forefathers
// and every Forefathers order alone (2022-2025) prints "Glory… now and ever…
// Troparion of the Forefathers" and "Glory… now and ever… Kontakion of the
// Forefathers": its troparion and kontakion always hold "Now and ever…".
const MOVABLE_COMMEMORATIONS = [
  // The Holy Fathers of the Seventh Ecumenical Council: "the Sunday between
  // October 11 and 17" (2025 → 10-12, 2026 → 10-11, 2027 → 10-17, 2028 →
  // 10-15). Orthocal (data/orthocal) and the OCA's own calendar
  // (oca.org/saints/lives 2023-10-15, 2027-10-17, 2028-10-15; read
  // 2026-12-13) both keep that window. Its row sits on 10-11, so before
  // 2026-12-13 the Saturday-evening Great Vespers sang the Fathers only when
  // the Sunday WAS 10-11: in 2027 the eve of the real Sunday (10-16) had none,
  // and Sunday evening 10-10 (Daily Vespers for Monday 10-11) had all of them.
  // The Liturgy already found the Sunday's propers through orthocal.
  //
  // No `displacesSaints` and no Glory flags: every order in hand
  // (2022-1016, 2024-1013, 2025-1012, 2026-1011) prints "4 Resurrection +
  // 6 Fathers, Glory… Fathers / Aposticha Glory… Fathers", the shape the
  // fixed-date service already took on 2026-10-11 with Philip and Theophanes
  // beside it. The odd one out, 2023-1008 (headed "First Six Councils" with
  // the Seventh's texts, on a Sunday before the window), contradicts the
  // OCA's own 2023 calendar, which lists the Fathers on 10-15.
  {
    title: 'Commemoration of the Holy Fathers of the Seventh Ecumenical Council',
    fixed: [10, 11],
    window: { month: 10, from: 11, to: 17 },
    weekday: 'sunday',
    // Great Vespers' three Old Testament lessons, printed by every order in
    // hand (2022-1016, 2024-1013, 2025-1012, 2026-1011) — the same three as
    // the Sunday before the Nativity. They never rendered: there is no
    // menaion/october-11.json for attachPolyeleosParemias to read, and a
    // fixed-date file could not have followed the Sunday anyway.
    otReadings: [
      { order: 1, book: 'Genesis',     pericope: '14:14-20' },
      { order: 2, book: 'Deuteronomy', pericope: '1:8-11, 15-17' },
      { order: 3, book: 'Deuteronomy', pericope: '10:14-21' },
    ],
  },
  {
    title: 'Sunday of the Forefathers',
    fixed: [12, 13],
    window: { month: 12, from: 11, to: 17 },
    weekday: 'sunday',
    saintTakesGlory: true,
    claimsNowAndEver: true,
  },
  // The Sunday before the Nativity, the Sunday of the Holy Fathers: "the
  // Sunday between December 18 and 24" (2025 → 12-21, 2026 → 12-20, 2027 →
  // 12-19). Its row sits on 12-20. Its stichera came from the 2024-12-22 OCA
  // text, so they were keyed onto the Forefeast of 12-22: a weekday 12-22 sang
  // "Daniel, the man of desires" at the Glory and the Fathers' troparion at the
  // Aposticha. The row on 12-20 meanwhile held the 2024-12-20 WEEKDAY set
  // (Ignatius + Forefeast): the real Sunday sang St Ignatius under the Fathers'
  // name, and in 2027 the Fathers had no Sunday at all. Found 2026-12-10, a
  // side session of the Forefathers fix.
  //
  // `displacesSaints`: on its Sunday only this row's stichera are sung. Every
  // order in reference/orders/ leaves the day's saint out or brackets him —
  // 2022-1218 (Sebastian), 2024-1222 "[Anastasia] (sung whenever the Superior
  // wishes)", 2025-1221 "[Juliana]", 2026-1220 (Ignatius not named) — and
  // prints the Forefeast stichera in Tone 6 even on 12-20 and 12-21, whose own
  // forefeast stichera are in Tones 1 and 4. The Sunday carries its own Tone 6
  // set, so the day's Forefeast row is displaced too.
  //
  // `forefeastFrom`: rows tagged group_role 'forefeast' are sung only from
  // that day of the window on. Dec 18-19 fall before the Forefeast opens:
  // 2022-1218 prints "6 Resurrection + 4 Fathers … Now and ever… Dogmatic
  // Theotokion" and the Resurrectional Aposticha Theotokion; 2024-1222 and
  // 2026-1220 print "3 Forefeast + 3 Fathers … Now and ever… Forefeast, Tone 6"
  // and "Now and ever… Forefeast, Tone 2" at the Aposticha.
  //
  // `licNowFromOwnRow`: Saturday Great Vespers sings this row's own Lord-I-Call
  // "Now and ever…" (when the gate above leaves one) instead of stepping the
  // Dogmatikon down.
  //
  // The window stops at 12-23. On a Sunday 12-24 the Eve of the Nativity
  // shapes the day (2023-1224: no Resurrection stichera, "6 Fathers + 4
  // Forefeast of the Eve"), which this registry does not model; that Sunday
  // keeps its fixed-date rows. Next one: 2028.
  {
    title: 'Sunday before the Nativity',
    fixed: [12, 20],
    window: { month: 12, from: 18, to: 23 },
    weekday: 'sunday',
    displacesSaints: true,
    forefeastFrom: 20,
    licNowFromOwnRow: true,
    // Great Vespers' three Old Testament lessons, the same in every order in
    // hand (2022-1218 … 2026-1220) and in orthocal for 2025-2027. Before
    // 2026-12-11 the Sunday sang none: the lessons are attached by FIXED
    // date (calendar/entry.js attachPolyeleosParemias) and december-20.json is
    // St Ignatius, a doxology-rank saint with no lessons.
    otReadings: [
      { order: 1, book: 'Genesis',     pericope: '14:14-20' },
      { order: 2, book: 'Deuteronomy', pericope: '1:8-11, 15-17' },
      { order: 3, book: 'Deuteronomy', pericope: '10:14-21' },
    ],
  },
];

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function normWeekday(w) {
  if (typeof w === 'number') return WEEKDAYS[w] ?? null;
  return typeof w === 'string' ? w.toLowerCase() : null;
}

function entryFor(title) {
  return MOVABLE_COMMEMORATIONS.find(e => e.title === title) || null;
}

/** True when `title` is a registered movable commemoration. */
function isMovableCommemoration(title) {
  return !!entryFor(title);
}

/** The registry entry for a commemoration title, or null. */
function movableEntry(title) {
  return entryFor(title);
}

/** Does entry `e` fall on month `mo`, day `dy`, weekday `wd`? */
function fallsOn(e, mo, dy, wd) {
  return wd === e.weekday && mo === e.window.month && dy >= e.window.from && dy <= e.window.to;
}

/**
 * Which registered commemorations to REMOVE from, and ADD to, the fixed-date
 * rows for (mo, dy). Returns null when `weekday` is not supplied — the caller
 * then keeps the fixed-date rows as they are.
 *   drop: titles stored on (mo, dy) that do not fall on this day
 *   add:  [{ title, fixed:[m,d] }] that fall on this day but are stored elsewhere
 */
function relocationFor(mo, dy, weekday) {
  const wd = normWeekday(weekday);
  if (!wd) return null;
  const drop = [];
  const add  = [];
  for (const e of MOVABLE_COMMEMORATIONS) {
    const storedHere = e.fixed[0] === mo && e.fixed[1] === dy;
    const fallsHere  = fallsOn(e, mo, dy, wd);
    if (storedHere && !fallsHere) drop.push(e.title);
    if (!storedHere && fallsHere) add.push({ title: e.title, fixed: e.fixed });
  }
  return { drop, add };
}

/**
 * Apply the relocation to a list of commemoration rows ({id,title,...}) read
 * for (mo, dy). `fetchByTitle(title, [m,d])` loads a stored row from its fixed
 * date. Added rows lead the list: the movable Sunday is the day's principal
 * commemoration and its stichera precede the saint's (OCA order 2026-1213:
 * "4 stichera of the Forefathers … 3 stichera of St. Herman").
 */
function relocateCommemorations(rows, mo, dy, weekday, fetchByTitle) {
  const r = relocationFor(mo, dy, weekday);
  if (!r) return rows;
  let out = rows.filter(c => !r.drop.includes(c.title));
  const added = [];
  for (const a of r.add) {
    if (out.some(c => c.title === a.title)) continue;
    const row = fetchByTitle(a.title, a.fixed);
    // `storedOn`: the month-day the row lives on. A parish override (a
    // variant pick, the Raphaela layer) names its commemoration by that
    // month-day, so it follows the row only if the reader looks it up there.
    if (row) added.push({ ...row, storedOn: [...a.fixed] });
  }
  return [...added, ...out];
}

/**
 * The registered commemoration that falls on (mo, dy, weekday) and displaces
 * the day's other stichera, or null. Null too when `weekday` is not supplied:
 * the read-only callers keep the fixed-date rows.
 */
function displacingEntryOn(mo, dy, weekday) {
  const wd = normWeekday(weekday);
  if (!wd) return null;
  return MOVABLE_COMMEMORATIONS.find(e => e.displacesSaints && fallsOn(e, mo, dy, wd)) || null;
}

/**
 * Should a stichera row of registered commemoration `title` be sung on day
 * (mo, dy)? Only rows tagged group_role 'forefeast' are gated, by the entry's
 * `forefeastFrom` day.
 */
function rowSungOn(title, row, mo, dy) {
  const e = entryFor(title);
  if (!e?.forefeastFrom || row?.groupRole !== 'forefeast') return true;
  return !(mo === e.window.month && dy < e.forefeastFrom);
}

/** Registered commemorations that fall on (mo, dy, weekday). */
function entriesFallingOn(mo, dy, weekday) {
  const wd = normWeekday(weekday);
  if (!wd) return [];
  return MOVABLE_COMMEMORATIONS.filter(e => fallsOn(e, mo, dy, wd));
}

module.exports = {
  MOVABLE_COMMEMORATIONS,
  entriesFallingOn,
  displacingEntryOn,
  rowSungOn,
  isMovableCommemoration,
  movableEntry,
  relocationFor,
  relocateCommemorations,
};
