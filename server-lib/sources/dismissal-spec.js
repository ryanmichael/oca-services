'use strict';

// Composes the per-day dismissal spec — the festal introit, the weekday patron
// and the day's saints that assemblers/common-parts/dismissal.js turns into the
// priest's "May Christ our true God…".
//
// This logic lived inline in server-lib/assemble/for-date.js on the VESPERS
// path only. assembleMatins therefore called assembleDismissal() with no spec
// at all, and every Matins in the system printed the literal placeholder
// "[Proper Dismissal for the day]" where the dismissal belongs — 352 dates in
// 2026. It went unnoticed because nothing asserted on the Matins dismissal's
// content, and because on a vigil date the festal dismissal was still reachable
// on the Vespers half. Removing the Vespers dismissal at a vigil (correct — a
// vigil has ONE dismissal, at the end) is what exposed it. Extracted here
// 2026-09-13 so both services compose the same spec from the same rules.
//
// See audit rule M31-matins-dismissal-proper.

const { propersFor } = require('./propers');

/**
 * @param {Object} calendarEntry  the entry for the LITURGICAL day being dismissed
 * @param {Object} opts
 * @param {boolean} opts.isGreatVespers  true when composing for Great Vespers —
 *        a Saturday Great Vespers begins the Sunday celebration and so takes the
 *        resurrectional opening. Matins of a Saturday does not.
 * @param {string|null} opts.stack  active translation / parish overlay id:
 *        the festal introit and the weekday patron are read through its
 *        overlays (propers.js propersFor, GL-141).
 * @returns {Object|null}
 */
function buildDismissalSpec(calendarEntry, opts = {}) {
  if (!calendarEntry) return null;
  const { DAY_PATRONS, GREAT_FEAST_VARIANTS } = propersFor(opts.stack);

  const dow      = calendarEntry.dayOfWeek;
  const feastKey = calendarEntry.liturgicalContext?.greatFeast;

  // Saturday Great Vespers begins the Sunday celebration → resurrectional
  // dismissal. That shift belongs to the evening service only: Saturday MATINS
  // is still Saturday, so the caller says which it is building.
  const isSundayService = dow === 'sunday'
    || (opts.isGreatVespers && dow === 'saturday' && !feastKey);

  const introit = (feastKey && GREAT_FEAST_VARIANTS[feastKey]?.dismissalIntroit) || null;
  // The Nativity's printed dismissal names no saint of the day.
  const daySaintsOmitted = !!(feastKey && GREAT_FEAST_VARIANTS[feastKey]?.dismissalOmitsDaySaints);

  return {
    opening:    feastKey ? 'feast' : (isSundayService ? 'sunday' : 'weekday'),
    feastLabel: feastKey || null,
    // A Great Feast suppresses the daily cycle — the weekday patron does not
    // belong in its dismissal (same defect fixed on the Liturgy path in
    // liturgy-from-orthocal.js).
    dayPatron:  feastKey ? null : (DAY_PATRONS[dow] || null),
    dismissalIntroit: introit,
    // When a festal introit names the feast, drop the feast from the saints
    // list — otherwise it is announced twice. Mirrors the Liturgy dismissal,
    // which skips feasts[0] for the same reason.
    //
    saints: daySaintsOmitted ? [] : saintNames(
      dismissalSaints(calendarEntry.commemorations || [], introit).map(c => c.title)),
  };
}

// The first three commemorations, in calendar order — but never without the
// principal. DB order is not rank: 9-24 lists the Synaxis of Alaska and two of
// its saints before Protomartyr Thecla, whose Vespers it is, and the cap of 3
// cut her from her own dismissal. She leads only when the cap would have cut
// her; a principal already inside the cap keeps its place, so a moveable feast
// listed first (5-6 Midfeast before Righteous Job) still leads. Found
// 2026-09-23.
function dismissalSaints(comms, introit) {
  const list = comms.slice(introit ? 1 : 0);
  const top  = list.slice(0, 3);
  const principal = list.find(c => c.isPrincipal);
  if (!principal || top.includes(principal)) return top;
  return [principal, ...top.slice(0, 2)];
}

// Titles that name a feast, a day or an event, not a person. The formula reads
// "through the prayers of … ; of N.", so a title here asks a feast to pray for
// us: "of Eve of the Nativity of our Lord" (heard 2026-12-23), "of The Nativity
// of our Lord God and Savior Jesus Christ", "of Sunday after Nativity". Both
// title families are read: oca.db's (Vespers, Matins) and orthocal's (Liturgy).
// A feast OF a saint stays: the Nativity of the Forerunner, the Dormition of
// St Anna, the Conception by St Anna.
const NOT_A_SAINT = [
  // The feast windows and the days around them.
  /^(the )?(forefeast|afterfeast|postfeast|leavetaking|mid-?feast|eve) of\b/i,
  /^(second|third|\d(nd|rd|th)) day of (the )?(nativity|trinity)/i,
  // Days and seasons of the calendar.
  /\b(sunday|saturday)\b/i,
  /^(begin|beginning)\b/i,
  /^(church new year|day of rejoicing|day of the holy spirit)\b/i,
  // Feasts of the Lord, the Theotokos and the Cross.
  /^(the )?(feast of the )?(holy )?(circumcision|theophany|meeting|nativity|transfiguration|ascension|annunciation|dormition(?!.*\banna\b)|entry|protection)\b.*\b(our lord|most[ -]holy (lady|theotokos|mother of god))/i,
  /^(the )?(universal )?(exaltation|elevation|procession|veneration) of the (honorable|precious|holy|life)/i,
  /^(holy )?pentecost$/i,
  /^the veneration of the magi$/i,
  // Her Synaxis (12-26): the sentence has just named "His most pure Mother".
  /^the most[ -]holy (theotokos|mother of god)$/i,
  // Icons, relics of the Lord and the Theotokos, and events.
  /\bicons? of (the|our)\b|^(tikhvin|vladimir|kazan) icon/i,
  /^(the )?placing of the\b/i,
  /^translation of the image\b/i,
  /^(commemoration of (the )?)?(founding|great earthquake|apparition of the sign|(first|second|third|fourth|fifth|sixth|seventh) ecumenical council)\b/i,
];
// Chains, robes and the like belong to a person; the Cross does not.
const PRECIOUS_CHAINS = /\bchains\b/i;

/** The dismissal's names from a list of commemoration titles, feasts left out. */
function saintNames(titles) {
  // One title can hold a feast and a saint: "Church New Year; Ven. Simeon the
  // Stylite", "2nd Sunday of Great Lent: St Gregory Palamas".
  return titles.filter(Boolean)
    .flatMap(t => String(t).split(/;\s+|(?<=Sunday of Great Lent):\s+(?=St )/))
    .map(dismissalName)
    .filter(t => PRECIOUS_CHAINS.test(t) || !NOT_A_SAINT.some(re => re.test(t)));
}

// "…of Synaxis of All Saints of Alaska" is not English; the formula already
// supplies the "of". Drop the "Synaxis of" head: "of All Saints of Alaska".
function dismissalName(title) {
  return String(title || '')
    .replace(/^Synaxis of\s+/i, '')
    // A day named for people keeps the people: "Sunday of the Forefathers",
    // "Saturday of Cheesefare Commemoration of all our God-bearing Fathers…".
    .replace(/^(Sunday|Saturday) of (?=the (Holy )?(Forefathers|Fathers|Myrrh))/i, '')
    .replace(/^(Saturday of Cheesefare )?Commemoration of (?=(all our |the holy |departed righteous ))/i, '');
}

module.exports = { buildDismissalSpec, saintNames };
