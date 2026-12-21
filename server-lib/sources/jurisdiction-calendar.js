'use strict';

/**
 * A jurisdiction's own commemorations, layered on the OCA calendar (GL-090).
 *
 * Our saints and their order come from oca.db (orthocal, OCA). An Antiochian
 * parish keeps saints the OCA list lacks (Nicholas and Habib Khasha, 16 Jul),
 * keeps some on other days (St Raphael also on the Saturday before 8 Nov, with
 * a Vigil), moves some (Ignatius of Antioch off the Sunday before the
 * Nativity), and names a Sunday its own (All Saints of Antioch, the 2nd Sunday
 * after Pentecost). The layer file says so, entry by entry, with its source:
 * data/jurisdiction-calendars/<id>.json. Names and ranks only: facts, never
 * hymn text, so the file is committed.
 *
 * Selected by the translation's rubrics, `rubrics.calendarLayer` (the
 * jurisdiction manifest declares it, a parish extending it inherits it). With
 * no layer every function here returns its input unchanged, so the OCA and
 * Tyler calendars do not move.
 *
 * Read by:
 *   - getMenaionDayList (sources/menaion.js): the /api/days feast and list
 *   - layerCommemorations: the service headers (/api/service, /api/vigil,
 *     /api/liturgy)
 *   - getCalendarEntry (sources/calendar.js): the Vigil / Litya predicate
 *   - /api/search: a layer saint's next date
 *
 * Not here: the hymns. A moved or added commemoration does not yet bring its
 * own propers to the day it lands on (St Raphael's November Vigil still sings
 * the 1-7 November Menaion); the propers follow in their own ticket.
 *
 * Test: test/contracts/jurisdiction-calendar.test.js
 */

const fs   = require('fs');
const path = require('path');

const { calculatePascha, fixedFeastDate } = require('../../calendar-rules');

const ROOT   = path.resolve(__dirname, '..', '..');
const DIR    = path.join(ROOT, 'data', 'jurisdiction-calendars');
const DAY_MS = 24 * 60 * 60 * 1000;
const RULE_KINDS = new Set(['fixed', 'saturdayBefore', 'sundayAfterPentecost']);
const RANKS      = new Set(['vigil', 'litya']);

const iso      = (d) => d.toISOString().slice(0, 10);
const plusDays = (d, n) => new Date(d.getTime() + n * DAY_MS);

const cache = new Map();

/** A layer's raw JSON, validated, with each `matches` compiled. */
function parseLayer(id, raw) {
  const entries = (raw.entries || []).map((e) => {
    const where = `${id}.json entry '${e.id}'`;
    if (!e.id || !e.title)                     throw new Error(`${where}: id and title are required`);
    if (!e.cite)                               throw new Error(`${where}: cite its source`);
    if (!RULE_KINDS.has(e.rule?.kind))         throw new Error(`${where}: unknown rule ${JSON.stringify(e.rule)}`);
    if (e.rank != null && !RANKS.has(e.rank))  throw new Error(`${where}: unknown rank '${e.rank}'`);
    if (e.onSunday != null && e.onSunday !== 'previousSaturday') throw new Error(`${where}: unknown onSunday '${e.onSunday}'`);
    return { ...e, re: e.matches ? new RegExp(e.matches, 'i') : null };
  });
  return { id, entries };
}

/** The layer file `id`, validated, with each `matches` compiled; null when absent. */
function loadLayer(id) {
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id)) return null;
  if (cache.has(id)) return cache.get(id);
  const file = path.join(DIR, `${id}.json`);
  const layer = fs.existsSync(file) ? parseLayer(id, JSON.parse(fs.readFileSync(file, 'utf8'))) : null;
  cache.set(id, layer);
  return layer;
}

/**
 * Register a layer under `id` from raw JSON, as if it were a file: for tests
 * that need an entry the committed layers do not hold (a 'litya' saint on a
 * day that is a Vigil on its own rank).
 */
function registerLayer(id, raw) {
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`bad layer id '${id}'`);
  cache.set(id, parseLayer(id, raw));
}

/** The layer the rubrics select, or null. */
function layerFor(rubrics) {
  return rubrics?.calendarLayer ? loadLayer(rubrics.calendarLayer) : null;
}

/** Civil date of the fixed month-day in `year` on the style's reckoning, or null (Feb 29). */
function civilOf(year, month, day, style) {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return plusDays(d, Math.round((d - fixedFeastDate(d, style)) / DAY_MS));
}

/** The date the rule names in `year`, before any onSunday move, or null. */
function ruleDate(rule, year, style) {
  switch (rule.kind) {
    case 'fixed':
      return civilOf(year, rule.month, rule.day, style);
    case 'saturdayBefore': {
      const d = civilOf(year, rule.month, rule.day, style);
      if (!d) return null;
      return plusDays(d, -(((d.getUTCDay() - 6 + 7) % 7) || 7));
    }
    case 'sundayAfterPentecost':
      return plusDays(calculatePascha(year), 49 + 7 * rule.n);
    default:
      return null;
  }
}

/** { natural, kept } for the entry in `year`: the rule's date and the date it is kept. */
function occurrence(entry, year, style) {
  const natural = ruleDate(entry.rule, year, style);
  if (!natural) return null;
  const kept = entry.onSunday === 'previousSaturday' && natural.getUTCDay() === 0
    ? plusDays(natural, -1) : natural;
  return { natural: iso(natural), kept: iso(kept) };
}

/** Occurrences touching `dateStr` (the year before covers an Old Style 7 January). */
function occurrencesNear(entry, dateStr, style) {
  const y = Number(dateStr.slice(0, 4));
  return [y - 1, y, y + 1].map(yr => occurrence(entry, yr, style)).filter(Boolean);
}

/**
 * The layer's entries for the liturgical day `dateStr`:
 *   on    kept on this day
 *   away  whose rule names this day but which are kept on another (the OCA
 *         row for them leaves this day's list)
 */
function entriesOn(layer, dateStr, style = 'new') {
  const on = [], away = [];
  if (!layer) return { on, away };
  for (const e of layer.entries) {
    for (const o of occurrencesNear(e, dateStr, style)) {
      if (o.kept === dateStr) on.push(e);
      else if (o.natural === dateStr) away.push(e);
    }
  }
  return { on, away };
}

/**
 * Apply the layer to a day's rows ({ title, ... }, OCA order). Returns a new
 * array: rows of entries kept elsewhere removed, leading entries first (an
 * existing row moved up, or `make(entry)` added), other entries' rows left in
 * place and the missing ones added last. Unchanged when the layer has nothing
 * on this day.
 */
function applyToRows(rows, layer, dateStr, style, make) {
  const { on, away } = entriesOn(layer, dateStr, style);
  if (on.length === 0 && away.length === 0) return rows;
  let out = rows.filter(r => !away.some(e => e.re && e.re.test(r.title || '')));
  const lead = [], tail = [];
  for (const e of on) {
    const ix = out.findIndex(r => (e.re && e.re.test(r.title || ''))
      || String(r.title || '').toLowerCase() === e.title.toLowerCase());
    if (ix !== -1) {
      if (e.lead) { lead.push(out[ix]); out = out.filter((_, i) => i !== ix); }
      continue;
    }
    (e.lead ? lead : tail).push(make(e));
  }
  return [...lead, ...out, ...tail];
}

/**
 * A day's oca.db rows ({ id, title, ... }) with the layer applied for the
 * liturgical day `dateStr`; an added entry is `{ id: null, title, calendarLayer }`.
 */
function layerRows(rows, rubrics, dateStr, style = 'new') {
  const layer = layerFor(rubrics);
  if (!layer || !dateStr) return rows;
  return applyToRows(rows, layer, dateStr, style,
    e => ({ id: null, title: e.title, calendarLayer: layer.id }));
}

/**
 * A service header's commemorations ({ title, isPrincipal, ... }) with the
 * layer applied for the liturgical day `dateStr`. When the layer changes the
 * list, the first is the principal.
 */
function layerCommemorations(comms, rubrics, dateStr, style = 'new') {
  const layer = layerFor(rubrics);
  if (!layer || !dateStr || !Array.isArray(comms)) return comms;
  const out = applyToRows(comms, layer, dateStr, style,
    e => ({ title: e.title, isPrincipal: false, tone: null, hasStichera: false, calendarLayer: layer.id }));
  if (out === comms) return comms;
  return out.map((c, i) => ({ ...c, isPrincipal: i === 0 }));
}

/**
 * The highest service rank the layer gives the liturgical day `dateStr`
 * ('vigil' over 'litya'), or null.
 */
function layerRankOn(rubrics, dateStr, style = 'new') {
  const layer = layerFor(rubrics);
  if (!layer || !dateStr) return null;
  const ranks = entriesOn(layer, dateStr, style).on.map(e => e.rank).filter(Boolean);
  if (ranks.includes('vigil')) return 'vigil';
  if (ranks.includes('litya')) return 'litya';
  return null;
}

/** First date on or after `from` that the entry is kept on, or null. */
function nextKept(entry, from, style = 'new') {
  const y0 = Number(from.slice(0, 4));
  for (let y = y0 - 1; y <= y0 + 8; y++) {
    const o = occurrence(entry, y, style);
    if (o && o.kept >= from) return o.kept;
  }
  return null;
}

/**
 * For /api/search. `redate(row, date, from)`: the next date on or after `from`
 * an OCA row ({ title, month, day }) is kept on under the layer, when an entry
 * that moves (Ignatius, off a Sunday 20 December) claims that row; else `date`.
 * `added(query, from, found)`: the layer's own titles matching the query, each
 * with its next date ([{ title, feastDate }]), less any whose own OCA row is
 * already among `found` ([{ title, feastDate }]) on that date.
 */
function searchLayer(rubrics, style = 'new') {
  const layer = layerFor(rubrics);
  if (!layer) return null;
  const norm = (s) => String(s).toLowerCase();
  return {
    redate(row, date, from) {
      if (!date) return date;
      for (const e of layer.entries) {
        if (e.rule.kind !== 'fixed' || !e.onSunday || !e.re || !e.re.test(row.title || '')) continue;
        if (row.month !== e.rule.month || row.day !== e.rule.day) continue;
        return nextKept(e, from, style) || date;
      }
      return date;
    },
    added(query, from, found = []) {
      const q = norm(query).trim();
      if (q.length < 2) return [];
      const out = [];
      for (const e of layer.entries) {
        if (!norm(e.title).includes(q)) continue;
        const feastDate = nextKept(e, from, style);
        if (!feastDate) continue;
        if (found.some(f => f.feastDate === feastDate
          && (norm(f.title) === norm(e.title) || (e.re && e.re.test(f.title || ''))))) continue;
        out.push({ title: e.title, feastDate });
      }
      return out;
    },
  };
}

module.exports = {
  loadLayer, registerLayer, layerFor, entriesOn, occurrence, nextKept,
  layerRows, layerCommemorations, layerRankOn, searchLayer,
};
