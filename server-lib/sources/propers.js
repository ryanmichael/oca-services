'use strict';

const path = require('path');
const { loadJSON } = require('../_shared/load-json');
const { registerCache } = require('../_shared/cache-registry');
const { loadVariableSourceJSON, stackTouches, onVariableSourceInvalidate } = require('./variable-source-overlay');

const ROOT = path.resolve(__dirname, '..', '..');

// The tables below are the BOOT copies: the base files, read once. A request
// for a translation / parish stack reads them through propersFor(stack)
// instead (bottom of this file), which applies the stack's overlays.

/** `obj` without its `_meta` key. A shallow copy, so a cached merge
 *  (variable-source-overlay.js) is never mutated; spread keeps the
 *  enumerable Symbol-keyed source address (src-address.js). */
function withoutMeta(obj) {
  const { _meta, ...rest } = obj;
  return rest;
}

/** general-menaion-propers.json: string values are aliases, resolved
 *  transitively so consumers always get the resolved block. */
function resolveGmpAliases(raw) {
  const out = {};
  for (const key of Object.keys(raw)) {
    if (key.startsWith('_')) continue;
    let resolved = raw[key];
    const seen = new Set([key]);
    while (typeof resolved === 'string') {
      if (seen.has(resolved)) {
        throw new Error(`general-menaion-propers.json: alias cycle at ${key}`);
      }
      seen.add(resolved);
      resolved = raw[resolved];
    }
    if (!resolved) throw new Error(`general-menaion-propers.json: ${key} resolves to nothing`);
    out[key] = resolved;
  }
  return out;
}

// ─── Great Feast Variants ─────────────────────────────────────────────────────
// Liturgy variants for each Great Feast — antiphons, troparia/kontakia,
// prokeimenon, alleluia, entrance hymn, megalynarion, communion hymn.
// Data lives in variable-sources/great-feast-variants.json; keys match
// calendar-rules.getGreatFeastKey().
const GREAT_FEAST_VARIANTS = loadJSON('variable-sources/great-feast-variants.json');
const MENAION_APOSTICHA_VERSES = loadJSON('variable-sources/menaion-aposticha-verses.json');

// ─── Pentecostarion Sunday Overrides ──────────────────────────────────────────
// Per-week overrides for the Pentecost-to-All-Saints window (Sundays only).
const PENTECOSTARION_SUNDAY_OVERRIDES = loadJSON('variable-sources/pentecostarion-sunday-overrides.json');

// ─── Co-celebrated Saints Overlay ─────────────────────────────────────────────
// Date-keyed overlay mechanism used for Pascha+39..+47 substitutions etc.
const COCELEBRATED_OVERLAYS = loadJSON('variable-sources/cocelebrated-overlays.json');

// ─── Daily Liturgy Propers ────────────────────────────────────────────────────
// Day-of-week patrons, communion hymns, prokeimena, alleluia verses.
const DAILY_PROPERS = loadJSON('variable-sources/daily-propers.json');

// ─── Liturgical Day Display Labels ────────────────────────────────────────────
const LITURGICAL_DAY_LABELS = withoutMeta(loadJSON('variable-sources/liturgical-day-labels.json'));

// ─── Liturgy Defaults ─────────────────────────────────────────────────────────
// Default entrance hymns / paschal megalynarion / We-Have-Seen substitutions
// used when no feast or Pentecostarion override applies.
const LITURGY_DEFAULTS = withoutMeta(loadJSON('variable-sources/liturgy-defaults.json'));

// ─── General Menaion Propers ──────────────────────────────────────────────────
// Prokeimenon, alleluia, koinonikon by saint category. Attached as
// .secondary on the prokeimenon/alleluia/communionHymn when a polyeleos+ saint
// of that category is the principal commemoration. String values are aliases:
// resolved transitively below so consumers always get the resolved block.
const GENERAL_MENAION_PROPERS = resolveGmpAliases(loadJSON('variable-sources/general-menaion-propers.json'));

/** The named tables inside daily-propers.json. */
function dailyTables(dp) {
  return {
    DAY_PATRONS:                    dp.dayPatrons,
    COMMUNION_HYMNS:                dp.communionHymns,
    SUNDAY_PROKEIMENA:              dp.sundayProkeimena,
    SUNDAY_ALLELUIA:                dp.sundayAlleluia,
    WEEKDAY_PROKEIMENA:             dp.weekdayProkeimena,
    WEEKDAY_ALLELUIA:               dp.weekdayAlleluia,
    LENTEN_SUNDAY_PROKEIMENA:       dp.lentenSundayProkeimena,
    LENTEN_SUNDAY_ALLELUIA:         dp.lentenSundayAlleluia,
    LENTEN_SUNDAY_COMMUNION:        dp.lentenSundayCommunion,
    HOLY_FATHERS_PROPER:            dp.holyFathersProper,
    SUNDAY_BEFORE_ELEVATION_PROPER: dp.sundayBeforeElevationProper,
    SUNDAY_AFTER_ELEVATION_PROPER:  dp.sundayAfterElevationProper,
    FOUNDING_CHURCH_PROPER:         dp.foundingChurchResurrectionProper,
    FOREFATHERS_SUNDAY_PROPER:      dp.forefathersSundayProper,
    SUNDAY_BEFORE_NATIVITY_PROPER:  dp.sundayBeforeNativityProper,
    SUNDAY_BEFORE_THEOPHANY_PROPER: dp.sundayBeforeTheophanyProper,
    SUNDAY_AFTER_NATIVITY_PROPER:   dp.sundayAfterNativityProper,
  };
}

// ─── Data file validation ─────────────────────────────────────────────────────
// Light schema checks on the JSON data files. Throws on missing/mistyped fields
// so drift fails loud rather than producing silently broken services. Runs at
// module-load time (= server boot). See data-validators.js for the rules.
require(path.join(ROOT, 'data-validators')).validateAll({
  greatFeastVariants:      GREAT_FEAST_VARIANTS,
  pentecostarionOverrides: PENTECOSTARION_SUNDAY_OVERRIDES,
  cocelebratedOverlays:    COCELEBRATED_OVERLAYS,
  dailyPropers:            DAILY_PROPERS,
  liturgicalDayLabels:     LITURGICAL_DAY_LABELS,
  liturgyDefaults:         LITURGY_DEFAULTS,
  menaionDir:              path.join(ROOT, 'variable-sources', 'menaion'),
});

// ─── Per-stack propers (GL-141) ───────────────────────────────────────────────
// The tables above are read once, from the base files, so no overlay could
// reach them: a committed one (variable-sources/translations/<id>/<file>) or
// a private one (local-sources/variable-sources/<id>/<file>, or the store;
// private-root.js). propersFor(stack) rebuilds the same tables from the path
// cascade (variable-source-overlay.js loadVariableSourceJSON), file by file:
// a file no id in the stack's chain carries an overlay for keeps its boot
// copy, so the base and every stack without one render exactly as before.
//
// A rebuilt table set is validated as the boot copy is (data-validators.js);
// one that fails is reported (by file, never the text) and the stack falls
// back to the boot tables for that request rather than rendering half a
// broken overlay or answering 500.
const FILES = {   // table group → file under variable-sources/
  greatFeastVariants:      'great-feast-variants.json',
  menaionApostichaVerses:  'menaion-aposticha-verses.json',
  pentecostarionOverrides: 'pentecostarion-sunday-overrides.json',
  cocelebratedOverlays:    'cocelebrated-overlays.json',
  dailyPropers:            'daily-propers.json',
  liturgicalDayLabels:     'liturgical-day-labels.json',
  liturgyDefaults:         'liturgy-defaults.json',
  generalMenaionPropers:   'general-menaion-propers.json',
};

const BASE = {
  GREAT_FEAST_VARIANTS,
  MENAION_APOSTICHA_VERSES,
  PENTECOSTARION_SUNDAY_OVERRIDES,
  COCELEBRATED_OVERLAYS,
  DAILY_PROPERS,
  LITURGICAL_DAY_LABELS,
  LITURGY_DEFAULTS,
  ...dailyTables(DAILY_PROPERS),
  GENERAL_MENAION_PROPERS,
};

const stackCache = registerCache('sources/propers', new Map());   // stack id → tables
onVariableSourceInvalidate(() => stackCache.clear());

function buildForStack(stack) {
  // group → the stack's merged file, or null when nothing in its chain has one
  const raw = {};
  for (const [key, file] of Object.entries(FILES)) {
    raw[key] = stackTouches(file, stack) ? loadVariableSourceJSON(file, stack) : null;
  }
  const touched = Object.keys(FILES).filter(k => raw[k]);
  if (!touched.length) return BASE;

  const dp = raw.dailyPropers || DAILY_PROPERS;
  const out = {
    GREAT_FEAST_VARIANTS:            raw.greatFeastVariants      || GREAT_FEAST_VARIANTS,
    MENAION_APOSTICHA_VERSES:        raw.menaionApostichaVerses  || MENAION_APOSTICHA_VERSES,
    PENTECOSTARION_SUNDAY_OVERRIDES: raw.pentecostarionOverrides || PENTECOSTARION_SUNDAY_OVERRIDES,
    COCELEBRATED_OVERLAYS:           raw.cocelebratedOverlays    || COCELEBRATED_OVERLAYS,
    DAILY_PROPERS:                   dp,
    LITURGICAL_DAY_LABELS:           raw.liturgicalDayLabels ? withoutMeta(raw.liturgicalDayLabels) : LITURGICAL_DAY_LABELS,
    LITURGY_DEFAULTS:                raw.liturgyDefaults     ? withoutMeta(raw.liturgyDefaults)     : LITURGY_DEFAULTS,
    ...dailyTables(dp),
    GENERAL_MENAION_PROPERS:         GENERAL_MENAION_PROPERS,
  };
  try {
    if (raw.generalMenaionPropers) out.GENERAL_MENAION_PROPERS = resolveGmpAliases(raw.generalMenaionPropers);
    // The whole set, as at boot: the boot copies in it pass already.
    require(path.join(ROOT, 'data-validators')).validateAll({
      greatFeastVariants:      out.GREAT_FEAST_VARIANTS,
      pentecostarionOverrides: out.PENTECOSTARION_SUNDAY_OVERRIDES,
      cocelebratedOverlays:    out.COCELEBRATED_OVERLAYS,
      dailyPropers:            out.DAILY_PROPERS,
      liturgicalDayLabels:     out.LITURGICAL_DAY_LABELS,
      liturgyDefaults:         out.LITURGY_DEFAULTS,
    });
  } catch (err) {
    console.warn(`propers: the overlays for stack '${stack}' (${touched.map(k => FILES[k]).join(', ')}) `
      + `fail validation; using the base propers. ${String(err.message).split('\n').slice(0, 2).join(' ').trim()}`);
    return BASE;
  }
  return out;
}

/**
 * The propers tables for a translation / parish stack: the module's exports,
 * with each file read through the stack's overlays. No stack → the boot
 * tables. Cached per stack until invalidateVariableSourceOverlay().
 */
function propersFor(stack) {
  if (!stack) return BASE;
  if (stackCache.has(stack)) return stackCache.get(stack);
  const out = buildForStack(stack);
  stackCache.set(stack, out);
  return out;
}

module.exports = {
  ...BASE,
  propersFor,
  PROPERS_FILES: FILES,
};
