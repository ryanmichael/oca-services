/**
 * Holy Week special-service predicates.
 *
 * Each predicate is a thin wrapper over (season === 'holyWeek' && dow === X).
 * Kept as named functions because callers branch on them by name.
 *
 * Extracted from calendar-rules.js as Track D Step 6.
 */

'use strict';

const { getDayOfWeek, getLiturgicalSeason } = require('./seasons');
const { fixedFeastDate }                    = require('./fixed-feasts');

// ── Nativity Eve ────────────────────────────────────────────────────────────
// The same two services are served on the Eve of the Nativity (12-24): the
// Royal Hours in the morning, then Vespers with the Liturgy of St Basil. When
// 12-24 falls on a Saturday or Sunday the Royal Hours move to the preceding
// Friday and there is no Vesperal Liturgy (Vespers alone; St Basil's Liturgy
// on the feast) — that weekend form is not built, so those years get the
// Royal Hours only. Theophany Eve (01-05) has the same shape and the same
// rules, with the Great Blessing of Waters after the prayer before the ambo
// (built 2026-12-22, OCA 2026-0105 texts). See features/nativity-eve-services.md.
function nativityEveParts(date, style) {
  const adj = fixedFeastDate(date, style);
  return { month: adj.getUTCMonth() + 1, day: adj.getUTCDate(), dow: getDayOfWeek(date) };
}
function isNativityRoyalHoursDay(date, style = 'new') {
  const { month, day, dow } = nativityEveParts(date, style);
  if (month !== 12) return false;
  if (day === 24) return !['saturday', 'sunday'].includes(dow);
  // Eve on Saturday → Friday the 23rd; Eve on Sunday → Friday the 22nd.
  return dow === 'friday' && (day === 23 || day === 22);
}
function isNativityVesperalLiturgyDay(date, style = 'new') {
  const { month, day, dow } = nativityEveParts(date, style);
  return month === 12 && day === 24 && !['saturday', 'sunday'].includes(dow);
}
// Theophany Eve: the same rules on 01-05 (Friday the 4th or 3rd when the 5th
// is a Saturday or Sunday).
function isTheophanyRoyalHoursDay(date, style = 'new') {
  const { month, day, dow } = nativityEveParts(date, style);
  if (month !== 1) return false;
  if (day === 5) return !['saturday', 'sunday'].includes(dow);
  return dow === 'friday' && (day === 4 || day === 3);
}
function isTheophanyVesperalLiturgyDay(date, style = 'new') {
  const { month, day, dow } = nativityEveParts(date, style);
  return month === 1 && day === 5 && !['saturday', 'sunday'].includes(dow);
}

/**
 * Which feast's All-Night Vigil opens with Great Compline on this evening:
 * 'nativity' | 'theophany' | null. `date` is the civil EVENING (the vigil's
 * API date). On the eves of the Nativity and Theophany, Vespers has already
 * been served that day with the Liturgy of St. Basil, so the Vigil is Great
 * Compline + Matins (OCA, fixed-texts/great-compline-fixed.json _meta). When
 * the feast falls on a Sunday or Monday the eve is a Saturday or Sunday,
 * there is no Vesperal Liturgy, and the Vigil begins with Great Vespers.
 */
function getGreatComplineFeast(date, style = 'new') {
  const { month, day, dow } = nativityEveParts(date, style);
  if (['saturday', 'sunday'].includes(dow)) return null;
  if (month === 12 && day === 24) return 'nativity';
  if (month === 1 && day === 5) return 'theophany';
  return null;
}

/**
 * Which Royal Hours are served on this date:
 * 'greatFriday' | 'nativity' | 'theophany' | null.
 */
function getRoyalHoursKind(date, style = 'new') {
  if (getLiturgicalSeason(date) === 'holyWeek' && getDayOfWeek(date) === 'friday') return 'greatFriday';
  if (isNativityRoyalHoursDay(date, style)) return 'nativity';
  if (isTheophanyRoyalHoursDay(date, style)) return 'theophany';
  return null;
}

/**
 * Which Vesperal Liturgy of St Basil is served on this date:
 * 'holySaturday' | 'nativity' | 'theophany' | null.
 */
function getVesperalLiturgyKind(date, style = 'new') {
  if (getLiturgicalSeason(date) === 'holyWeek' && getDayOfWeek(date) === 'saturday') return 'holySaturday';
  if (isNativityVesperalLiturgyDay(date, style)) return 'nativity';
  if (isTheophanyVesperalLiturgyDay(date, style)) return 'theophany';
  return null;
}

/**
 * Returns true if Bridegroom Matins is served on this date.
 * Served on the EVENING of Sun/Mon/Tue/Wed of Holy Week.
 * API date = civil evening (the date the person attends).
 * Content is from the NEXT liturgical day (Mon/Tue/Wed/Thu).
 */
function isBridegroomMatins(date) {
  const season = getLiturgicalSeason(date);
  const dow    = getDayOfWeek(date);
  return season === 'holyWeek' && ['sunday', 'monday', 'tuesday', 'wednesday'].includes(dow);
}

/**
 * Returns true if the Service of the Twelve Passion Gospels is served on this date.
 * Served on the evening of Great Thursday (Matins of Great Friday).
 */
function isPassionGospelsDay(date) {
  const season = getLiturgicalSeason(date);
  const dow    = getDayOfWeek(date);
  return season === 'holyWeek' && dow === 'thursday';
}

/**
 * Returns true if the Lamentations service is served on this date.
 * Served on the evening of Great Friday (Matins of Great Saturday).
 */
function isLamentationsDay(date) {
  const season = getLiturgicalSeason(date);
  const dow    = getDayOfWeek(date);
  return season === 'holyWeek' && dow === 'friday';
}

/**
 * Returns true if the Vesperal Liturgy of St. Basil is served on this date:
 * Great Saturday morning, and the Eves of the Nativity and Theophany (Mon–Fri).
 */
function isVesperalLiturgyDay(date, style = 'new') {
  return getVesperalLiturgyKind(date, style) !== null;
}

/**
 * Returns true if the Royal Hours are served on this date: the morning of
 * Great Friday, and the Eves of the Nativity and Theophany (or the Friday
 * before them).
 */
function isRoyalHoursDay(date, style = 'new') {
  return getRoyalHoursKind(date, style) !== null;
}

/**
 * Returns true if Burial Vespers is served on this date.
 * Served on Great Friday afternoon (not Thursday evening).
 */
function isBurialVespersDay(date) {
  const season = getLiturgicalSeason(date);
  const dow    = getDayOfWeek(date);
  return season === 'holyWeek' && dow === 'friday';
}

module.exports = {
  isBridegroomMatins,
  isPassionGospelsDay,
  isLamentationsDay,
  isVesperalLiturgyDay,
  isRoyalHoursDay,
  isBurialVespersDay,
  getRoyalHoursKind,
  getVesperalLiturgyKind,
  getGreatComplineFeast,
};
