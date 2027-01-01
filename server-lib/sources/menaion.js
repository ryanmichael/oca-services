'use strict';

const { openDb, surfaceDbError } = require('../cache/sqlite');
const { fixedFeastDate }      = require('../../calendar-rules');
const { withSrc, withSrcOf, rowSrc } = require('./src-address');

// Source addresses (GL-134): a stichera row by (commemoration, section,
// order), a troparia row by (commemoration, type, pronoun). Metadata under a
// Symbol key; every spread below (splitPodoben, applyToStichera, the
// multi-saint renumbering in for-date.js) carries it. See src-address.js.
const sticheronSrc = (commId, s) => rowSrc('stichera', { commemoration: commId, section: s.section, order: s.order });
const troparionSrc = (commId, t) => rowSrc('troparia', { commemoration: commId, type: t.type, pronoun: t.pronoun || 'tt' });
const { deduplicateBySource } = require('../../oca-psalter');
const {
  applyToStichera, applyToTroparia, overridesFrom,
} = require('./menaion-overrides');
const { relocateCommemorations, displacingEntryOn, rowSungOn } = require('./movable-commemorations');
const { paschaDistance, paschaOffsetSelect, relocatePaschal } = require('./paschal-commemorations');
// A feast window (Midfeast, the Postfeast of Pentecost…) keyed by Pascha keeps
// its own window handling — it is sung beside the day's saint, not over him.
const { FEAST_CYCLE_TITLE } = require('./menaion-principal');

/**
 * Returns the primary commemoration for a day — the first one that has a
 * troparion, which corresponds to the highest-ranking saint on the OCA page
 * (they are listed in descending rank order).
 */

// Some troparia/kontakia open with their melody — `(Podoben: "Today Thou hast
// shown forth...") Like stars thou hast shone…` (770 rows). It is a rubric for
// the choir, not a sung line, but every service printed it as the first words
// of the hymn (9-27 Liturgy, Callistratus kontakion; Tyler packet 09.27.26
// sings "Like stars…"). Split it off here, the one place troparia are read, and
// carry it as `podoben` so a renderer can show it as a heading. Found 2026-09-24.
const PODOBEN_LEAD = /^\s*\((?:Podoben|Special Melody|Prosomoion):?\s*"?(.*?)"?\s*\)\s*/s;
// The same oca.org pages mark an idiomelon "(Original Melody)" / "(The
// Original Melody)", and print an appointment condition ahead of a hymn that
// has an alternative: "(For when the Sunday before the Nativity falls on
// December 20-24) Be glad, O Bethlehem…". Neither is sung, and PODOBEN_LEAD
// let both through: the Forefathers' kontakion opened "(The Original
// Melody)" and the Holy Fathers' "(For when …)" at every Liturgy that sang
// them (~45 renders a year, base and Tyler). Found 2026-12-11.
const ORIGINAL_MELODY_LEAD = /^\s*\((?:The\s+)?Original\s+Melody\)\s*/i;
const CONDITION_LEAD       = /^\s*\((For when [^)]*)\)\s*/i;
function splitPodoben(row) {
  if (typeof row.text !== 'string') return row;
  let out = row;
  const c = out.text.match(CONDITION_LEAD);
  if (c) out = { ...out, text: out.text.slice(c[0].length), condition: c[1].trim() };
  const o = out.text.match(ORIGINAL_MELODY_LEAD);
  if (o) out = { ...out, text: out.text.slice(o[0].length), originalMelody: true };
  const m = out.text.match(PODOBEN_LEAD);
  if (m) out = { ...out, text: out.text.slice(m[0].length), podoben: m[1].trim() };
  return out;
}

function getMenaionPrimary(month, day) {
  const comms = getMenaionDay(month, day);
  if (!comms) return null;
  return comms.find(c => c.troparia.some(t => t.type === 'troparion')) ?? null;
}

/**
 * A fixed day whose Sunday sings another Lord I Call set than its weekday keeps
 * both on one commemoration, the Sunday's tagged group_role 'sunday-set'
 * (1-3: the Sunday before the Theophany sings 3 Forefeast + 3 Malachi and sets
 * St Gordius aside — reference/orders/2027-0103; a weekday sings Malachi and
 * Gordius). On a Sunday that set is the day's whole Lord I Call, beside its own
 * commemoration's Glory; on any other day, or when the caller names no weekday,
 * it is left out. Edits `map` (commemoration id → rows) in place.
 */
const isSundaySet = (s) => s.groupRole === 'sunday-set';
function pickSundaySet(map, weekday) {
  const hosts = Object.keys(map).filter(id => map[id].some(isSundaySet));
  if (!hosts.length) return map;
  const sunday = weekday === 0 || /^sunday$/i.test(String(weekday)); // callers pass a number or a name
  for (const id of Object.keys(map)) {
    map[id] = map[id].filter(s => (!sunday
      ? !isSundaySet(s)
      : s.section !== 'lordICall' || (hosts.includes(id) && (isSundaySet(s) || s.order <= 0))));
    if (!map[id].length) delete map[id];
  }
  return map;
}

/**
 * Returns all Lord I Call stichera for a given month/day from oca.db.
 * Shape: [{ commemoration, stichera: [{ order, tone, label, text }] }]
 */
function getSticheraDay(month, day, opts = {}) {
  let db;
  try {
    db = openDb();
    if (!db) return null;
    const rows = db.prepare(`
      SELECT c.id, c.title, c.rank,
             s."order", s.section, s.tone, s.label, s.text, s.group_role
      FROM stichera s
      JOIN commemorations c ON c.id = s.commemoration_id
      WHERE c.month = ? AND c.day = ? AND COALESCE(s.group_role, '') <> 'sunday-set'
      ORDER BY c.id, s.section, s."order"
    `).all(month, day);
    if (rows.length === 0) return null;
    const byComm = {};
    for (const row of rows) {
      if (!byComm[row.id]) {
        byComm[row.id] = { id: row.id, title: row.title, rank: row.rank, stichera: [] };
      }
      byComm[row.id].stichera.push(withSrc({
        section:   row.section,
        order:     row.order,
        tone:      row.tone,
        label:     row.label,
        text:      row.text,
        groupRole: row.group_role,
      }, sticheronSrc(row.id, row)));
    }
    const ovr = overridesFrom(opts, month, day);
    return Object.values(byComm).map(c => ({
      ...c, stichera: applyToStichera(ovr, month, day, c, c.stichera),
    }));
  } catch (err) {
    surfaceDbError(err, 'getSticheraDay');
    console.error('getSticheraDay error:', err.message);
    return null;
  } finally {
    db?.close();
  }
}

/**
 * Returns ranked Menaion data for service assembly.
 * Single DB call combining commemorations + troparia + stichera.
 *
 * Returns:
 *   {
 *     principal:    { id, title, tone, rank, troparia, stichera, hasTroparion, hasStichera }
 *     sticheraComm: same shape | null   — the commemoration that owns stichera
 *     notable:      [...same shape]     — all comms with troparia, sorted by id (= OCA priority)
 *     all:          [...same shape]     — all comms for the day
 *   }
 *
 * principal = stichera-saint (if any, and it has a troparion), else first notable by id.
 * This ensures the saint OCA published stichera for is treated as the primary, even
 * when a moveable feast (Triodion/Pentecostarion) sits at a lower id.
 */
// `opts.rubrics.menaionOverrides` lets a parish stand its own sticheron or
// kontakion in place of a Menaion row — the cascade cannot reach oca.db, so
// this is the one seam where that happens. Optional third argument: every
// caller that does not pass it (the ~20 read-only routes) keeps base behaviour.
// See server-lib/sources/menaion-overrides.js.
function getMenaionRanked(month, day, opts = {}) {
  let db;
  try {
    db = openDb();
    if (!db) return null;

    const offCol = paschaOffsetSelect(db);
    const rawComms = db.prepare(`
      SELECT id, title, rank, tone, saint_type${offCol} FROM commemorations
      WHERE month = ? AND day = ? ORDER BY id
    `).all(month, day);
    // A movable commemoration stored on a fixed month-day (the Sunday of the
    // Forefathers on 12-13) is moved onto the day it actually falls on, when
    // the caller says which weekday this is. See movable-commemorations.js.
    const byTitle = db.prepare(`
      SELECT id, title, rank, tone, saint_type${offCol} FROM commemorations
      WHERE title = ? AND month = ? AND day = ?
    `);
    // A Triodion / Pentecostarion commemoration (pascha_offset) is served on
    // its own day in the year of `opts.date`, and dropped from the month-day
    // it was scraped on. See paschal-commemorations.js.
    const dist = paschaDistance(opts.date);
    const dayComms = relocatePaschal(
      relocateCommemorations(rawComms, month, day, opts.weekday,
        (title, [m, d]) => byTitle.get(title, m, d) || null),
      dist,
      d => db.prepare(`
        SELECT id, title, rank, tone, saint_type${offCol} FROM commemorations
        WHERE pascha_offset = ? ORDER BY id
      `).all(d), `${month}-${day}`);
    if (dayComms.length === 0) return null;

    const ids          = dayComms.map(c => c.id);
    const placeholders = ids.map(() => '?').join(',');

    const tropRows = db.prepare(
      `SELECT commemoration_id, type, tone, text, pronoun
       FROM troparia WHERE commemoration_id IN (${placeholders})
         AND pronoun = 'tt'`
    ).all(...ids);

    const stRows = db.prepare(
      `SELECT commemoration_id, "order", section, tone, label, text, group_role, source AS dbSource
       FROM stichera WHERE commemoration_id IN (${placeholders})
       ORDER BY commemoration_id, section, "order"`
    ).all(...ids);

    const tropariaMap  = {};
    const sticheraMap  = {};
    for (const t of tropRows) {
      (tropariaMap[t.commemoration_id] ??= []).push(splitPodoben(withSrc(t, troparionSrc(t.commemoration_id, t))));
    }
    for (const s of stRows) {
      (sticheraMap[s.commemoration_id] ??= []).push(withSrc({
        order: s.order, section: s.section, tone: s.tone, label: s.label, text: s.text,
        groupRole: s.group_role, dbSource: s.dbSource,
      }, sticheronSrc(s.commemoration_id, s)));
    }
    // A registered movable Sunday sings some rows only on part of its window
    // (the Holy Fathers' Forefeast stichera from 12-20), and one that
    // displaces the day's saints leaves only its own stichera — the troparia
    // stay, so the Forefeast's troparion still closes the Vespers troparia.
    // See movable-commemorations.js.
    const displacer = displacingEntryOn(month, day, opts.weekday);
    for (const c of dayComms) {
      if (!sticheraMap[c.id]) continue;
      if (displacer && c.title !== displacer.title) { delete sticheraMap[c.id]; continue; }
      sticheraMap[c.id] = sticheraMap[c.id].filter(s => rowSungOn(c.title, s, month, day));
      if (!sticheraMap[c.id].length) delete sticheraMap[c.id];
    }
    pickSundaySet(sticheraMap, opts.weekday);
    // opts.paschalTroparionSung: the caller's service already sings the
    // movable day's own troparion from the Triodion. A pascha-keyed row that
    // brings nothing else — no stichera, as Lazarus Saturday's — would only
    // sing it a second time and stand in the dismissal as a saint, so it
    // steps out. One with stichera of its own (the Lenten Saturdays) stays.
    const comms = opts.paschalTroparionSung
      ? dayComms.filter(c => c.pascha_offset == null || sticheraMap[c.id])
      : dayComms;
    if (comms.length === 0) return null;
    // Prefer OCA source when multiple translations exist for the same slot
    for (const [commId, stichera] of Object.entries(sticheraMap)) {
      sticheraMap[commId] = deduplicateBySource(
        stichera,
        s => `${s.section}:${s.order}`,
        'dbSource'
      );
    }

    // Parish picks and the Raphaela layer substitute in place — they never
    // add or remove a hymn, so hasTroparion/hasStichera and every ranking
    // decision below are unaffected by them. A layer's `add` entries (GL-133:
    // an Antiochian hymn the base has no row for) do add one, and count as
    // the commemoration's own: the flags are read AFTER the overrides apply.
    const ovr = overridesFrom(opts, month, day);
    // A movable commemoration moved here from the month-day it is stored on
    // (`storedOn`, movable-commemorations.js) takes the overrides addressed
    // to that month-day: Tyler's Raphaela text and kontakion pick for the
    // Holy Fathers name 10-11, and must reach them on Sunday 2027-10-17.
    // Only the weekday registry's rows: a pascha_offset row is NOT given its
    // scrape date's overrides (paschal-commemorations.js; its Raphaela
    // entries were paired against one year's text).
    const enriched = comms.map((c) => {
      const [om, od] = c.storedOn || [month, day];
      const ov = c.storedOn ? overridesFrom(opts, om, od, `${month}-${day}`) : ovr;
      const troparia = applyToTroparia(ov, om, od, c, tropariaMap[c.id] ?? []);
      const stichera = applyToStichera(ov, om, od, c, sticheraMap[c.id] ?? []);
      return {
        id:           c.id,
        title:        c.title,
        rank:         c.rank,
        tone:         c.tone,
        saint_type:   c.saint_type,
        paschaOffset: c.pascha_offset ?? null,
        troparia,
        stichera,
        hasTroparion: troparia.some(t => t.type === 'troparion'),
        hasStichera:  stichera.length > 0,
      };
    });

    const sticheraSaint = enriched.find(c => c.hasStichera && c.hasTroparion)
                       ?? enriched.find(c => c.hasStichera);
    const firstNotable  = enriched.find(c => c.hasTroparion);
    // The Triodion / Pentecostarion day itself outranks the fixed saints it
    // falls among, stichera or not: Lazarus Saturday has none of its own here
    // (its Vespers are Triodion texts), and Martyr Savva's would otherwise
    // make him the principal of 2027-04-24. A feast window is the exception.
    const paschalDay    = dist == null ? null : enriched.find(c =>
      c.paschaOffset === dist && c.hasTroparion && !FEAST_CYCLE_TITLE.test(c.title || ''));
    const principal     = paschalDay ?? sticheraSaint ?? firstNotable ?? enriched[0] ?? null;
    const sticheraComm  = enriched.find(c => c.hasStichera) ?? null;
    const notable       = enriched.filter(c => c.hasTroparion);

    return { principal, sticheraComm, notable, all: enriched };
  } catch (err) {
    surfaceDbError(err, 'getMenaionRanked');
    console.error('getMenaionRanked error:', err.message);
    return null;
  } finally {
    db?.close();
  }
}

/**
 * Lightweight version for the /api/days list — returns only titles.
 * Avoids loading full troparia/stichera text for every day in the view.
 *
 * Returns: { principal: string, commemorations: string[] } | null
 *
 * opts.temple (a parish's rubrics.temple): on the temple patron's own day the
 * patron heads the list, by the same rule the services use
 * (applyTemplePrincipal). Without it the day list headed Tyler's 12-04 with
 * "Glorification of … Hotovitzky" — the DB's first row — while every service
 * for that parish already led with St John of Damascus. Found 2026-12-03.
 */
//
// opts.weekday: move the weekday-registered Sundays (the Forefathers, the
// Fathers) onto their own day, as getMenaionRanked does.
// `month`/`day` are the Menaion's own. From a civil date, call
// getMenaionDayListOn, which knows the calendar style.
function getMenaionDayList(month, day, opts = {}) {
  let db;
  try {
    db = openDb();
    if (!db) return null;
    const offCol = paschaOffsetSelect(db, 'c');
    const withTroparion = `
      SELECT c.id, c.title${offCol}
      FROM commemorations c
      JOIN troparia t ON t.commemoration_id = c.id
      WHERE %WHERE% AND t.type = 'troparion'
        AND t.pronoun = 'tt'
      GROUP BY c.id
      ORDER BY c.id`;
    // opts.date: serve the day's Triodion / Pentecostarion rows, not the ones
    // scraped onto this month-day (paschal-commemorations.js).
    let rows = relocatePaschal(
      relocateCommemorations(
        db.prepare(withTroparion.replace('%WHERE%', 'c.month = ? AND c.day = ?')).all(month, day),
        month, day, opts.weekday,
        (title, [m, d]) => db.prepare(withTroparion.replace('%WHERE%',
          'c.title = ? AND c.month = ? AND c.day = ?')).get(title, m, d) || null),
      paschaDistance(opts.date),
      d => db.prepare(withTroparion.replace('%WHERE%', 'c.pascha_offset = ?')).all(d),
      `${month}-${day}`);
    // opts.rubrics.calendarLayer: a jurisdiction's own saints, moves and
    // leading commemorations for opts.date (jurisdiction-calendar.js, GL-090).
    // Before the temple patron: on his own day the patron still heads the list.
    if (opts.rubrics?.calendarLayer && opts.date) {
      const { layerRows } = require('./jurisdiction-calendar');
      rows = layerRows(rows, opts.rubrics, opts.date, opts.style || 'new');
    }
    if (rows.length === 0) return null;
    if (opts.temple) {
      const { applyTemplePrincipal } = require('./menaion-principal');
      const head = applyTemplePrincipal(month, day, rows, rows[0], opts.temple);
      if (head && head !== rows[0]) {
        rows.splice(rows.indexOf(head), 1);
        rows.unshift(head);
      }
    }
    return { principal: rows[0].title, commemorations: rows.map(r => r.title) };
  } catch (err) { surfaceDbError(err, 'getMenaionDayList'); return null; }
  finally { db?.close(); }
}

/**
 * getMenaionDayList for the civil date `dateStr` ('YYYY-MM-DD') in calendar
 * `style`. The fixed saints are read on the Menaion month-day (13 days back on
 * the Old Style); Pascha distance and weekday stay on the civil date. Every
 * route that lists a day's commemorations goes through here: five of them read
 * the civil month-day instead, so Old Calendar visitors saw the New Calendar's
 * feasts (Theophany on their Christmas Eve). Found 2026-12-19.
 *
 * The weekday puts the registered Sundays (movable-commemorations.js) on their
 * own Sunday, as the services do. The New Style list left it out until
 * 2026-12-19 and named the Forefathers on Monday 2027-12-13.
 */
//
// rubrics: the overlay's rubrics; its calendarLayer (GL-090) adds a
// jurisdiction's own saints, moves and leading commemorations.
function getMenaionDayListOn(dateStr, { style = 'new', temple, rubrics } = {}) {
  const civil = new Date(`${dateStr}T00:00:00Z`);
  const adj   = fixedFeastDate(civil, style);
  return getMenaionDayList(adj.getUTCMonth() + 1, adj.getUTCDate(), {
    temple, date: dateStr, weekday: civil.getUTCDay(), rubrics, style,
  });
}

/**
 * Returns all commemorations + troparia for a given month/day from oca.db.
 * Shape: [{ id, title, rank, tone, troparia: [{ type, tone, text }] }, …]
 */
function getMenaionDay(month, day, opts = {}) {
  let db;
  try {
    db = openDb();
    if (!db) return null;
    const offCol = paschaOffsetSelect(db);
    const comms = relocatePaschal(db.prepare(`
      SELECT id, title, rank, tone${offCol} FROM commemorations
      WHERE month = ? AND day = ? ORDER BY id
    `).all(month, day), paschaDistance(opts.date), d => db.prepare(`
      SELECT id, title, rank, tone${offCol} FROM commemorations
      WHERE pascha_offset = ? ORDER BY id
    `).all(d), `${month}-${day}`);
    if (comms.length === 0) return null;
    const getTroparia = db.prepare(`
      SELECT type, tone, text, pronoun FROM troparia
      WHERE commemoration_id = ? AND pronoun = 'tt' ORDER BY type
    `);
    const ovr = overridesFrom(opts, month, day);
    return comms.map(c => ({
      id:       c.id,
      title:    c.title,
      rank:     c.rank,
      tone:     c.tone,
      troparia: applyToTroparia(ovr, month, day, c,
        getTroparia.all(c.id).map(t => splitPodoben(withSrc(t, troparionSrc(c.id, t))))),
    }));
  } catch (err) {
    surfaceDbError(err, 'getMenaionDay');
    console.error('getMenaionDay error:', err.message);
    return null;
  } finally {
    db?.close();
  }
}

/**
 * Returns the patron-of-temple troparion + kontakion by commemoration_id.
 * Used by api-liturgy.js to inject the parish patron's hymns at the end of
 * the troparia list (and before the principal-feast kontakion).
 *
 * Returns: { troparion: {tone, text} | null, kontakion: {tone, text} | null } | null
 */
function getMenaionPatron(commemorationId) {
  let db;
  try {
    db = openDb();
    if (!db) return null;
    const rows = db.prepare(`
      SELECT type, tone, text FROM troparia
      WHERE commemoration_id = ? AND type IN ('troparion', 'kontakion')
        AND pronoun = 'tt'
    `).all(commemorationId);
    if (rows.length === 0) return null;
    const out = { troparion: null, kontakion: null };
    for (const r of rows.map(splitPodoben)) {
      out[r.type] = withSrc({ tone: r.tone, text: r.text, ...(r.podoben ? { podoben: r.podoben } : {}) },
        troparionSrc(commemorationId, { type: r.type, pronoun: 'tt' }));
    }
    return out;
  } catch (err) {
    surfaceDbError(err, 'getMenaionPatron');
    console.error('getMenaionPatron error:', err.message);
    return null;
  } finally {
    db?.close();
  }
}

// ── A leavetaking sings its feast's stichera ────────────────────────────────
//
// The leavetaking of a Great Feast repeats the feast's own service, but four of
// the fixed leavetakings (8-23, 9-12, 12-31, 3-26) hold no stichera rows of
// their own. With nothing to find, Lord I Call fell through to the General
// Menaion's generic `theotokos` set — "In a divine manner thou dost
// preserve…", a Tone-6 Glory written for "(name of the event/Icon)" — where
// OCA order 2026-0823 appoints "6 stichera of the Feast, Tone 1 / Glory…
// Feast, Tone 1": the Dormition's own rows, on 8-15. Orders 2023-0326 and
// 2023-1231 print the same shape ("N stichera of the Feast", "Glory… Feast").
// Audit D24 caught the Glory tone (6 for 1) on 2026-08-22; backlog item P0-1
// ("a leavetaking inherits NOTHING from its feast", 2026-08-22).
//
// Keyed by the leavetaking's month-day, so the lookup never parses a title.
const LEAVETAKING_FEAST = {
  '1-14':  [1, 6],   '2-9':   [2, 2],   '3-26':  [3, 25],
  '8-13':  [8, 6],   '8-23':  [8, 15],  '9-12':  [9, 8],
  '9-21':  [9, 14],  '11-25': [11, 21], '12-31': [12, 25],
};
const LEAVETAKING_TITLE = /^Leavetaking of /i;

/**
 * The feast's own stichera rows for a leavetaking principal that has none.
 * Returns `{ id, title, stichera }` (the FEAST's commemoration and rows, with
 * `dbSource` and the parish overrides of the feast's own month-day applied —
 * the hymns are the same hymns), or null when `comm` is not a mapped
 * leavetaking or the feast has no Lord-I-Call rows either.
 */
function getLeavetakingFeastStichera(month, day, comm, opts = {}) {
  if (!comm || !LEAVETAKING_TITLE.test(comm.title || '')) return null;
  const feast = LEAVETAKING_FEAST[`${month}-${day}`];
  if (!feast) return null;
  const [fm, fd] = feast;
  let db;
  try {
    db = openDb();
    if (!db) return null;
    // The feast is the first commemoration of its day (lowest id = OCA's
    // order) that has Lord-I-Call rows: 8-15 the Dormition (1642), 9-8 the
    // Nativity of the Theotokos (1843, ahead of the Kursk-Root Icon, 1844).
    const host = db.prepare(`
      SELECT c.id, c.title FROM commemorations c
      WHERE c.month = ? AND c.day = ?
        AND EXISTS (SELECT 1 FROM stichera s
                    WHERE s.commemoration_id = c.id AND s.section = 'lordICall')
      ORDER BY c.id LIMIT 1
    `).get(fm, fd);
    if (!host) return null;
    const rows = db.prepare(`
      SELECT "order", section, tone, label, text, group_role, source AS dbSource
      FROM stichera WHERE commemoration_id = ? ORDER BY section, "order"
    `).all(host.id).map(s => withSrc({
      order: s.order, section: s.section, tone: s.tone, label: s.label, text: s.text,
      groupRole: s.group_role, dbSource: s.dbSource,
    }, sticheronSrc(host.id, s)));
    const deduped = deduplicateBySource(rows, s => `${s.section}:${s.order}`, 'dbSource');
    const ovr = overridesFrom(opts, fm, fd);
    return { id: host.id, title: host.title, stichera: applyToStichera(ovr, fm, fd, host, deduped) };
  } catch (err) {
    surfaceDbError(err, 'getLeavetakingFeastStichera');
    console.error('getLeavetakingFeastStichera error:', err.message);
    return null;
  } finally {
    db?.close();
  }
}

/**
 * One stored hymn, named by what it is: the fixed commemoration on
 * `month`-`day` whose title starts with `title`, its `section` row at `order`.
 * A generated spec uses it to sing a feast's hymn on a day whose service does
 * not inject the Menaion (the Triodion Sundays in the Meeting's days, GL-047).
 * Returns { text, tone, label, dbSource } with the parish overrides of that
 * month-day applied, or null unless exactly one row matches.
 */
function getMenaionHymn({ month, day, title, section, order } = {}, opts = {}) {
  if (!month || !day || !title || !section || order == null) return null;
  let db;
  try {
    db = openDb();
    if (!db) return null;
    const rows = db.prepare(`
      SELECT c.id AS commId, c.title, s."order", s.section, s.tone, s.label, s.text,
             s.group_role, s.source AS dbSource
      FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
      WHERE c.month = ? AND c.day = ? AND c.pascha_offset IS NULL AND c.title LIKE ?
        AND s.section = ? AND s."order" = ?
    `).all(month, day, `${title}%`, section, order);
    if (rows.length !== 1) return null;
    const r = rows[0];
    const row = withSrc({ order: r.order, section: r.section, tone: r.tone, label: r.label, text: r.text,
                  groupRole: r.group_role, dbSource: r.dbSource }, sticheronSrc(r.commId, r));
    // `adds: false`: this reads ONE named row; a layer's added hymn is not it.
    const [out] = applyToStichera(overridesFrom(opts, month, day), month, day,
      { id: r.commId, title: r.title }, [row], { adds: false });
    return withSrcOf({ text: out.text, tone: out.tone, label: out.label, dbSource: out.dbSource }, out);
  } catch (err) {
    surfaceDbError(err, 'getMenaionHymn');
    console.error('getMenaionHymn error:', err.message);
    return null;
  } finally {
    db?.close();
  }
}

/** True when `comm` is the leavetaking of a fixed Great Feast kept on month-day. */
function isGreatFeastLeavetaking(month, day, comm) {
  return !!comm && LEAVETAKING_TITLE.test(comm.title || '')
    && !!LEAVETAKING_FEAST[`${month}-${day}`];
}

// ── On a leavetaking the feast's doxastikon takes "now and ever" too ────────
//
// The leavetaking repeats the feast's service, and the feast's Glory runs
// straight on into "now and ever": no Theotokion follows it. Every OCA source
// in the repo that prints a leavetaking with no saint at the Glory says so:
//   - weekday, Lord I Call AND Aposticha: reference/scrape/2024-11-25.docx
//     (Leavetaking of the Entry) "Glory… now and ever… Tone 8 (for the Feast)"
//     and "Glory… now and ever… Tone 6 (for the Feast, by Sergius)"
//   - Saturday evening, Aposticha: orders 2024-0114, 2025-0921, 2026-0823
//     "Glory… now and ever… Feast"; and reference/scrape/2024-01-14.docx,
//     2025-09-21.docx
// One exception, also in those three orders: Saturday-evening Lord I Call
// keeps "Glory… Feast / Now and ever… Dogmatic Theotokion". And when a SAINT
// holds the Glory the feast steps down to "Now and ever…" (order 2023-0813,
// reference/scrape/2024-08-13.docx: "Glory… St. Tikhon / Now and ever…
// Feast"): that hymn is not the feast's, so this returns false for it.
//
// `row` is the Glory row; `primaryId` the leavetaking's commemoration id. A row
// belongs to the feast unless it is another commemoration's, or its label
// names another subject in the explicit "(for X)" form — 8-13 stores St
// Tikhon's Glory on the leavetaking itself, labelled "(for St. Tikhon)".
function leavetakingFeastGlory(month, day, comm, row) {
  if (!row || !isGreatFeastLeavetaking(month, day, comm)) return false;
  if (row.commemorationId != null && row.commemorationId !== comm.id) return false;
  const m = /(?:^|\()\s*for\s+(.+?)\s*(?:,|\)|$)/i.exec(String(row.label || ''));
  return !m || /\bfeast\b/i.test(m[1]);
}

module.exports = {
  getMenaionPrimary,
  getMenaionHymn,
  getLeavetakingFeastStichera,
  isGreatFeastLeavetaking,
  leavetakingFeastGlory,
  LEAVETAKING_FEAST,
  getSticheraDay,
  getMenaionRanked,
  getMenaionDayList,
  getMenaionDayListOn,
  getMenaionDay,
  getMenaionPatron,
  splitPodoben,
};
