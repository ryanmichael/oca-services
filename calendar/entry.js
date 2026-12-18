/**
 * Top-level calendar entry fan-out.
 *
 * Single entry point that switches on (date, style) and dispatches to the
 * appropriate season/feast generator. This is the only module that knows
 * about *all* generators; each generator module is independent.
 *
 * Extracted from calendar-rules.js as Track D Step 9 (final step).
 */

'use strict';

const {
  getDayOfWeek,
  getLiturgicalSeason,
  getWeekOfLent,
  getLentenSaturdayNumber,
  isSoulSaturday,
  getLiturgicalKey,
} = require('./seasons');
const { getTone } = require('./cycle');
const { getGreatFeastKey, getFeastRank, fixedFeastDate } = require('./fixed-feasts');
const { calculatePascha } = require('./computus');
const { entriesFallingOn } = require('../server-lib/sources/movable-commemorations');

const DAY_MS = 24 * 60 * 60 * 1000;

const fs   = require('fs');
const path = require('path');

const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

// Vigil- and Polyeleos-rank saints are appointed three Old Testament paremias at
// Great Vespers. The renderer (assemblers/vespers-parts/ot-readings.js) and the
// orthocal text-enrichment (server-lib/routes/api-service.js) both already
// existed, but nothing ever put `otReadings` on a fixed-date entry — only the
// pentecostarion generator set it, so every polyeleos saint's paremias were
// silently absent. The season generators are deliberately menaion-free, so the
// attachment happens here, after dispatch.
//
// Enrichment in api-service.js runs before assembly and only fills in scripture
// TEXT for readings already declared, so the references have to be on the entry
// by the time it returns — which is why this can't live in for-date.js with the
// rest of the menaion injection.
//
// Surfaced 2026-08-07 auditing 8-09 (St. Herman of Alaska): the three Wisdom
// readings the OCA order appoints were missing from the Vespers render entirely.
function attachPolyeleosParemias(entry, date, style) {
  if (!entry?.vespers || entry.vespers.otReadings) return entry;
  // A movable Sunday stored on a fixed month-day carries its own lessons in
  // the registry, and they take the day: the Sunday before the Nativity
  // displaces whichever saint holds that date (2025-12-21 would otherwise
  // reach St Peter of Kiev's file). Weekday from the civil date, month-day
  // from the menaion date, as getMenaionRanked takes them.
  {
    const adj = fixedFeastDate(date, style);
    const movable = entriesFallingOn(adj.getUTCMonth() + 1, adj.getUTCDate(), date.getUTCDay())
      .find(e => Array.isArray(e.otReadings) && e.otReadings.length);
    if (movable) {
      return { ...entry, vespers: { ...entry.vespers, otReadings: movable.otReadings.map(r => ({ ...r })) } };
    }
  }
  // 'greatFeast' was missing from this gate until 2026-09-07, so the Twelve
  // Great Feasts — the dates most certain to have paremias — were the one rank
  // that could never render them. The 8-09 Herman fix below covered polyeleos
  // and vigil saints only, and no Great Feast menaion file had been given
  // `vespers.otReadings` either, so the gap stayed invisible from both ends.
  // Found reviewing the 9-08 Nativity of the Theotokos vigil, whose three
  // lessons (Gen. 28:10-17, Ez. 43:2-44:4, Prov. 9:1-11) rendered nowhere.
  // The rank gate used to be the only signal, and it excluded every
  // doxology-rank day — 9-13 (Founding of the Church of the Resurrection)
  // appoints three lessons (3 Kings 8, Prov. 3, Prov. 9) that never rendered.
  // A WELL-FORMED `vespers.otReadings` declaration in the menaion file (book
  // and pericope both present) is now accepted alongside the rank. Dropping
  // the rank outright unmasked seven files/year whose `_meta.rank` says
  // polyeleos but whose calendar rank does not, four of them malformed (bare
  // strings, empty pericopes: 7-08, 7-23, 8-16, 12-21) — those stay silent
  // until authored properly. Found 2026-09-13.
  const rank = getFeastRank(date, style);
  const rankAllows = rank === 'polyeleos' || rank === 'vigil' || rank === 'greatFeast';

  const adj  = fixedFeastDate(date, style);
  const file = `${MONTH_NAMES[adj.getUTCMonth()]}-${String(adj.getUTCDate()).padStart(2, '0')}.json`;
  const p    = path.resolve(__dirname, '..', 'variable-sources', 'menaion', file);
  if (!fs.existsSync(p)) return entry;

  try {
    const readings = JSON.parse(fs.readFileSync(p, 'utf8'))?.vespers?.otReadings;
    const wellFormed = Array.isArray(readings) && readings.length > 0
      && readings.every(r => r && typeof r.book === 'string' && r.book
        && typeof (r.pericope ?? r.reference) === 'string' && (r.pericope ?? r.reference));
    // The rank-allows branch exists so a polyeleos saint whose file predates the
    // well-formed convention still gets its lessons. It must STILL require a
    // book on every reading: january-11, april-30, june-11 and june-19 declare
    // `{ label, reference }` with no `book`, and attaching those printed "The
    // reading from undefined." and a citation line "undefined Wis. 5:15-6:3"
    // on all four dates, live, at 0 high. Measured 2026-11-07.
    const everyHasBook = Array.isArray(readings)
      && readings.every(r => r && typeof r.book === 'string' && r.book.trim());
    if (wellFormed || (rankAllows && everyHasBook && readings.length)) {
      // Menaion files carry { book, reference: "Wisdom of Solomon 3:1-9" }; the
      // renderer and the pentecostarion generator use { order, book, pericope }.
      // Normalize here so neither the renderer nor the five menaion files that
      // declare readings have to change. Without `order` the three readings
      // would also collide on identical block ids.
      entry.vespers = {
        ...entry.vespers,
        otReadings: readings.map((r, i) => ({
          order:    r.order ?? i + 1,
          book:     r.book,
          pericope: r.pericope
            ?? String(r.reference || '').replace(r.book, '').trim()
            ?? '',
          // `_composite` is the strongest key for pairing a conflated reading
          // to orthocal's text — both sides name the same composite number.
          // This normalization dropped it, so the matcher never saw it and
          // fell back to weaker book/pericope comparison; on 2026-07-20 that
          // mis-paired a lesson. Keep it.
          ...(r._composite ? { _composite: r._composite } : {}),
        })),
      };
    }
  } catch { /* malformed menaion file — leave the entry alone */ }
  return entry;
}

// Great evening prokeimena (variable-sources/prokeimena.json → `great`) are
// sung on the EVENING of the feast — Vespers served on the feast day itself,
// which opens the next liturgical day. After the Vespers date-shift that is the
// calendar entry of the day AFTER the feast; the feast's own entry is its eve's
// vigil, which keeps its ordinary prokeimenon.
//
// Nothing routed these to the feast evening until 2026-11-29: 1-06, 8-06, 9-14
// and 12-25 evenings rendered the plain daily prokeimenon, and the two that
// were wired (Thomas Sunday, Ascension) sat on the feast's own entry, so they
// sounded at the eve's vigil instead.
//
// Exceptions, from the entries' own `_note`s:
//   - "Our God is in heaven": if the feast falls on Saturday, the Saturday
//     evening keeps "The Lord is King" and this is sung the PREVIOUS evening
//     (the feast's own entry, Friday evening).
//   - "Who is so great a God": if Christmas falls on Saturday the usual
//     Saturday prokeimenon is used — it simply drops.
// Bright Week's daily great prokeimena are set in bright-week.js (keyed by
// liturgical day, i.e. already on the evening that opens it).
const GREAT_EVENING_PROKEIMENA = {
  nativity:        'whoIsSoGreat',
  thomasSunday:    'whoIsSoGreat',
  pentecost:       'whoIsSoGreat',   // Kneeling Vespers, Sunday evening
  theophany:       'ourGodIsInHeaven',
  transfiguration: 'ourGodIsInHeaven',
  elevation:       'ourGodIsInHeaven',
  ascension:       'ourGodIsInHeaven',
};
const SATURDAY_FEAST_MOVES_TO_EVE = new Set(['ourGodIsInHeaven']);

function greatEveningFeastKey(date, style) {
  const key = getGreatFeastKey(date, style);
  if (key) return key;
  const pascha = calculatePascha(date.getUTCFullYear());
  if (Math.floor((date - pascha) / DAY_MS) === 7) return 'thomasSunday';
  return null;
}

function attachGreatEveningProkeimenon(entry, date, style) {
  if (!entry?.vespers) return entry;
  const dow = getDayOfWeek(date);

  // The feast was yesterday: this entry is the feast's own evening — unless
  // that evening is Saturday's, which belongs to the Sunday.
  const prevKey = GREAT_EVENING_PROKEIMENA[greatEveningFeastKey(new Date(date.getTime() - DAY_MS), style)];
  let key = dow !== 'sunday' ? prevKey : null;

  // The feast is today and falls on Saturday: sung the previous evening.
  const todayKey = GREAT_EVENING_PROKEIMENA[greatEveningFeastKey(date, style)];
  if (!key && dow === 'saturday' && SATURDAY_FEAST_MOVES_TO_EVE.has(todayKey)) key = todayKey;

  if (!key) return entry;
  entry.vespers = { ...entry.vespers, prokeimenon: { pattern: 'great', key } };
  return entry;
}

const {
  generateOrdinaryTimeWeekday,
  generateOrdinaryTimeSaturday,
} = require('./generators/ordinary-time');
const {
  generateGreatFeastVespers,
  generateVigilFeastVespers,
} = require('./generators/great-feast');
const {
  generateSoulSaturday,
  generateLentenSaturday,
  generateLentenSunday,
  generateLentenWeekday,
} = require('./generators/lent');
const { generateHolyWeekDay } = require('./generators/holy-week');
const { generatePreLentenDay } = require('./generators/pre-lent');
const { generateBrightWeekDay } = require('./generators/bright-week');
const { generatePentecostarionDay } = require('./generators/pentecostarion');

/**
 * Generates a calendar entry object for a given date, or returns null
 * if the date/season is not yet supported.
 *
 * @param {string} dateStr  "YYYY-MM-DD"
 * @returns {Object|null}
 */
// opts.skipVigil: build the ordinary day's entry even on a vigil-rank saint's
// day — a parish that serves that feast as Daily Vespers (see
// server-lib/sources/calendar.js applyServiceSet). The saint's rank itself is
// untouched; this only chooses which service is generated.
function generateCalendarEntry(dateStr, style = 'new', opts = {}) {
  const [y0, m0, d0] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y0, m0 - 1, d0));
  // A Daily Vespers has no Old Testament lessons, whatever the saint's rank.
  if (opts.skipVigil) {
    return attachGreatEveningProkeimenon(dispatchCalendarEntry(dateStr, style, opts), date, style);
  }
  return attachGreatEveningProkeimenon(
    attachPolyeleosParemias(dispatchCalendarEntry(dateStr, style, opts), date, style),
    date,
    style,
  );
}

function dispatchCalendarEntry(dateStr, style = 'new', opts = {}) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date   = new Date(Date.UTC(year, month - 1, day));
  const dow    = getDayOfWeek(date);
  const season = getLiturgicalSeason(date);
  const tone   = getTone(date);
  const litKey = getLiturgicalKey(date);

  // ── Fixed-calendar Great Feasts override season logic ────────────────────
  // These feasts always get an All-Night Vigil regardless of what day they fall on.
  // Moveable feasts (Palm Sunday, Ascension, Pentecost) are handled by their
  // own season generators below.
  const feastKey = getGreatFeastKey(date, style);
  if (feastKey && !['palmSunday', 'ascension', 'pentecost', 'pascha'].includes(feastKey)) {
    return generateGreatFeastVespers(dateStr, dow, tone, feastKey, season);
  }

  // ── Vigil-rank saints override ordinary day logic ──────────────────────────
  // These feasts get an All-Night Vigil with Litya and Blessing of Bread.
  //
  // NOT ON A SUNDAY. The vigil generator ships `slots: []` with no Octoechos
  // slot at all, so on a Sunday it erased the Resurrection outright: 2026-11-08
  // (Synaxis of the Archangels) and 2026-12-06 (St Nicholas) both rendered NINE
  // Lord-I-Call hymns, every one of them the saint's, and no resurrectional
  // stichera whatever. A vigil-rank saint never displaces the Resurrection on a
  // Sunday; he shares the day with it.
  //
  // Three OCA order documents, three different saints, all agree on the shape:
  //   2025-0629 Peter and Paul   4 stichera of the Resurrection + 6 of the Apostles
  //   2022-1009 St Tikhon        4 of the Resurrection + 6 of St Tikhon
  //   2023-1001 the Protection   4 of the Resurrection + 6 of the Protection
  // with "Glory… <saint>" and "Now and ever… Dogmatic Theotokion" of the tone.
  //
  // Falling through to the Sunday generator produces exactly that with no
  // further arithmetic: it sets totalStichera 10, and `isSundayGreatVespers`
  // already caps the Menaion at 6, which leaves 4 for the Resurrection.
  //
  // What is lost is the Litya, which the Sunday generator has no block for. Both
  // saint's-day orders print it as "[Litya]" — bracketed, meaning "commonly
  // omitted in parish practice" — so omitting it is defensible; a parish that
  // serves one needs the Litya-policy work that this rank/practice coupling is
  // still waiting on.
  // opts.elevateVigil: this date is the PATRON of the parish's temple. A temple
  // keeps its patron at vigil rank even when the general calendar ranks him
  // lower — St John of Damascus (12-04) is six-stichera everywhere else, and
  // St John of Damascus, Tyler serves "GV w/Litya for Patronal Feast" (choir
  // blast 2026-11-11). Parish-scoped: the flag is only ever set from
  // rubrics.temple, so no other parish's 12-04 moves.
  //
  // The mirror of opts.skipVigil, which already lets a parish render a
  // vigil-rank feast as Daily Vespers. Before this there was only a downgrade
  // path, so a patronal feast rendered as an ordinary weekday Daily Vespers
  // with no Litya, no Kathisma and no Entrance.
  const feastRank = getFeastRank(date, style);
  if ((feastRank === 'vigil' || opts.elevateVigil) && dow !== 'sunday' && !opts.skipVigil) {
    return generateVigilFeastVespers(dateStr, dow, tone);
  }

  // ── Ordinary time ──────────────────────────────────────────────────────────
  if (season === 'ordinaryTime') {
    // Liturgical Saturday = Friday-evening Vespers: a weekday Daily Vespers on
    // the `friday` Octoechos keys (martyrs/departed stichera, the Dogmatikon
    // of the tone at "Now and ever", "Thou, O God, art my helper" Tone 7).
    // It used to go through the Sunday Great Vespers generator — a leftover
    // from before the Vespers date-shift, when the 'saturday' entry WAS the
    // Saturday-evening service — so every ordinary Friday evening rendered as
    // Sunday Great Vespers. Found 2026-11-29. A Saturday saint of vigil rank
    // is caught above by generateVigilFeastVespers and never reaches here.
    if (dow === 'sunday') return generateOrdinaryTimeSaturday(dateStr, tone);
    return generateOrdinaryTimeWeekday(dateStr, dow, tone);
  }

  // ── Great Lent ─────────────────────────────────────────────────────────────
  if (season === 'greatLent') {
    const weekOfLent = getWeekOfLent(date);

    if (dow === 'saturday') {
      const satNum = getLentenSaturdayNumber(date);
      if (isSoulSaturday(date)) {
        return generateSoulSaturday(dateStr, satNum, tone, litKey);
      }
      return generateLentenSaturday(dateStr, satNum, weekOfLent, tone, litKey);
    }

    if (dow === 'sunday') {
      return generateLentenSunday(dateStr, weekOfLent, tone, litKey);
    }

    // Monday–Friday: Lenten Daily Vespers
    return generateLentenWeekday(dateStr, dow, weekOfLent, tone, litKey);
  }

  // ── Pre-Lenten (Triodion: Publican & Pharisee through Forgiveness Sunday) ─
  if (season === 'preLenten') {
    // Named Triodion days have liturgical keys and full DB texts
    // The Menaion month-day (Julian on the Old Style) places the Meeting's
    // days for the Publican/Prodigal Aposticha Now (GL-047).
    if (litKey) {
      const adj = fixedFeastDate(date, style);
      const menaionMD = `${String(adj.getUTCMonth() + 1).padStart(2, '0')}-${String(adj.getUTCDate()).padStart(2, '0')}`;
      return generatePreLentenDay(dateStr, dow, tone, litKey, { menaionMD });
    }

    // Weekdays — Saturday included (Friday-evening Vespers; see ordinary time
    // above): same structure as ordinary-time Daily Vespers
    const entry = generateOrdinaryTimeWeekday(dateStr, dow, tone);
    entry.liturgicalContext.season = 'preLenten';
    return entry;
  }

  // ── Holy Week ──────────────────────────────────────────────────────────────
  if (season === 'holyWeek') {
    return generateHolyWeekDay(dateStr, dow, litKey);
  }

  // ── Bright Week (Pascha through the following Saturday) ───────────────────
  if (season === 'brightWeek') {
    return generateBrightWeekDay(dateStr, dow, litKey);
  }

  // ── Pentecostarion (Thomas Sunday through eve of All Saints) ──────────────
  if (season === 'pentecostarion') {
    return generatePentecostarionDay(dateStr, dow, tone, litKey);
  }

  // ── Fallback ───────────────────────────────────────────────────────────────
  return null;
}

module.exports = { generateCalendarEntry };
