'use strict';

/**
 * The verification report's MODEL — the one implementation of its figures.
 *
 * scripts/verification-report.js (the CLI: report, ledger, pre-service prompt,
 * scorecard) calls buildModel(); with --record it also writes the model as
 * audit/verification/<parish>.snapshot.json, which the parish-admin
 * Verification page reads (server-lib/verification/page.js). The page never
 * recomputes: production cannot — the model needs a full-year render of four
 * service classes over HTTP plus a choir-packet-diff run (~10 s, ~1,500
 * renders), far too much for a request. So the page shows the last recorded
 * model, and test/contracts/parish-verification-page.test.js asserts, by value,
 * that the committed snapshot's figures equal a fresh CLI run's for the same
 * commit.
 *
 * The rules themselves (what counts as checked, how a check carries, when a
 * hand entry resets) live in ./verification.js; this file only gathers the
 * evidence, renders, and tallies.
 */

const fs   = require('fs');
const os   = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const V = require('./verification');
const { calculatePascha } = require('../../calendar/computus');

const ROOT = path.resolve(__dirname, '..', '..');
const EVIDENCE_DIR = path.join(ROOT, 'audit', 'verification');
const PARISH_ID = /^[a-z0-9][a-z0-9-]{2,49}$/;

/** A run that must stop with no report (the CLI prints it as FATAL, exit 1). */
class VerificationError extends Error {}
const fail = (msg) => { throw new VerificationError(msg); };

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const weekday = (s) => new Date(`${s}T12:00:00Z`).getUTCDay();

const evidencePath = (parish) => path.join(EVIDENCE_DIR, `${parish}.json`);
const ledgerPathOf = (evPath) => evPath.replace(/\.json$/, '.ledger.json');
const snapshotPathOf = (evPath) => evPath.replace(/\.json$/, '.snapshot.json');

/** The twelve Great Feasts and Pascha for a year. */
function greatFeasts(year) {
  const pz = iso(calculatePascha(year));                 // a UTC-midnight Date: read it in UTC
  const fixed = ['01-06', '02-02', '03-25', '08-06', '08-15', '09-08', '09-14', '11-21', '12-25'].map(md => `${year}-${md}`);
  return [...fixed, addDays(pz, -7), pz, addDays(pz, 39), addDays(pz, 49)].sort();
}

function classDates(year) {
  const all = [];
  for (let d = `${year}-01-01`; d.startsWith(String(year)); d = addDays(d, 1)) all.push(d);
  const feasts = new Set(greatFeasts(year));
  return {
    'sat-great-vespers': all.filter(d => weekday(d) === 6),
    'wed-daily-vespers': all.filter(d => weekday(d) === 3),
    'sun-liturgy': all.filter(d => weekday(d) === 0 && !feasts.has(d)),
    'feast-liturgy': [...feasts],
  };
}

// Which service types a class accepts; a date that renders as something else
// (a vigil on a Wednesday) is dropped and COUNTED, never silently mixed in.
const ACCEPT = {
  'sat-great-vespers': new Set(['greatVespers', 'all-night-vigil']),
  'wed-daily-vespers': new Set(['dailyVespers']),
  'sun-liturgy': null, 'feast-liturgy': null,
};

/**
 * The parish's variant picks (a pick change resets the hand entry tied to it).
 * node:sqlite, not the sqlite3 CLI: `sqlite3 -readonly` fails with error 14
 * ("unable to open database file") on the WAL-mode oca.db — with no -wal/-shm
 * sidecars, and while a server holds the DB (2026-12-13).
 */
function readPicks(parishId, dbPath = path.join(ROOT, 'storage', 'oca.db')) {
  if (!PARISH_ID.test(parishId)) fail(`bad parish id "${parishId}"`);
  try {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      return Object.fromEntries(db.prepare('SELECT variant_key, variant_id FROM parish_variant_picks WHERE parish_id = ?')
        .all(parishId).map(r => [r.variant_key, r.variant_id]));
    } finally { db.close(); }
  } catch (e) { fail(`cannot read parish_variant_picks (${e.message.split('\n')[0]}) — entries name variants, so the run stops`); }
}

/** The evidence file, validated, with each entry's transcription attached as `_src`. */
function loadEvidence(evPath) {
  if (!fs.existsSync(evPath)) fail(`no evidence file ${path.relative(ROOT, evPath)} — create one (it may have no entries)`);
  let ev;
  try { ev = JSON.parse(fs.readFileSync(evPath, 'utf8')); } catch (e) { fail(`cannot parse ${evPath}: ${e.message}`); }
  const probs = V.validateEvidence(ev);
  if (probs.length) fail(`${path.relative(ROOT, evPath)} is malformed:\n  - ${probs.join('\n  - ')}`);

  // Each entry's source, as transcribed in the repo: its `transcript`
  // ("<path>.json#<key>") or else its variant's library value. A hand entry
  // then covers only the rendered texts that appear in that transcription.
  const strings = (o) => (typeof o === 'string' ? [o] : Array.isArray(o) ? o.flatMap(strings)
    : o && typeof o === 'object' ? Object.entries(o).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => strings(v)) : []);
  const readJson = (rel) => {
    const abs = path.resolve(ROOT, rel);
    if (!abs.startsWith(ROOT + path.sep) || !fs.existsSync(abs)) fail(`transcript file not found: ${rel}`);
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  };
  for (const e of ev.entries) {
    let parts = null;
    if (e.transcript) {
      parts = (Array.isArray(e.transcript) ? e.transcript : [e.transcript]).flatMap(ref => {
        const [file, key] = ref.split('#');
        const v = key.split('.').reduce((o, k) => (o == null ? o : o[k]), readJson(file));
        if (v == null) fail(`transcript ${ref}: no such key`);
        return strings(v);
      });
    } else if (e.variant) {
      const [k, id] = e.variant.split('/');
      const lib = readJson(`fixed-texts/variant-library/${k}.json`);
      const v = (Array.isArray(lib.variants) ? lib.variants : Object.values(lib.variants)).find(x => x.id === id);
      if (!v) fail(`variant ${e.variant} is not in the library`);
      parts = strings(v.value);
    }
    if (parts) Object.defineProperty(e, '_src', { value: V.letters(parts.join(' ')), enumerable: false });
  }
  return ev;
}

/** Run choir-packet-diff (the only matcher) and return its --detail-json. */
function packetDetail(translation, http) {
  const tmp = path.join(os.tmpdir(), `verification-detail-${process.pid}-${Date.now()}.json`);
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'choir-packet-diff.js'), '--translation', translation,
      '--http', http, '--detail-json', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
  } catch (e) { fail(`choir-packet-diff failed (exit ${e.status}) — no report`); }
  try { return JSON.parse(fs.readFileSync(tmp, 'utf8')); } finally { fs.rmSync(tmp, { force: true }); }
}

/**
 * Build the report model.
 *
 *   o.http        server base URL (required: every figure is a render)
 *   o.parish      parish id (default evidence file audit/verification/<parish>.json)
 *   o.asOf        YYYY-MM-DD; o.year defaults to its year
 *   o.days        the pre-service prompt's window (default 7)
 *   o.evidence    another evidence file (falsification tests)
 *   o.ledgerPath  another ledger (default: beside the evidence file)
 *   o.detail      a packet-diff --detail-json object to reuse (else it is run)
 *   o.picks       variant picks to use instead of the DB's
 *   o.renderCache a Map shared across calls (a --record re-run reuses renders)
 *   o.log, o.warn console-like sinks
 *
 * Returns { model, detail, ledgerOut, evPath, ledgerPath }: ledgerOut is what
 * --record writes as the ledger. Throws VerificationError where the CLI used to
 * exit 1 (it FAILS CLOSED: no server, a failed packet-diff, an empty ledger, a
 * class with no rendered dates, a hand entry whose section no longer renders).
 */
async function buildModel(o) {
  const log = o.log || (() => {});
  const warn = o.warn || (() => {});
  const asOf = o.asOf;
  const yr = o.year || +asOf.slice(0, 4);
  const evPath = o.evidence ? path.resolve(o.evidence) : evidencePath(o.parish);
  const ev = loadEvidence(evPath);
  const translation = ev.translation || o.parish;
  const parishId = ev.parish || o.parish;

  const ledgerPath = o.ledgerPath || ledgerPathOf(evPath);
  let book = { slots: [], hand: {} };
  if (fs.existsSync(ledgerPath)) {
    try { book = JSON.parse(fs.readFileSync(ledgerPath, 'utf8')); } catch (e) { fail(`cannot parse ${ledgerPath}: ${e.message}`); }
    if (!Array.isArray(book.slots) || typeof book.hand !== 'object') fail(`${ledgerPath}: expected { slots: [], hand: {} }`);
  } else if (!o.record) {
    warn(`note: no ${path.relative(ROOT, ledgerPath)} yet — nothing can show as changed since checked (run with --record)`);
  }

  let picks = o.picks || null;
  if (!picks && ev.entries.some(e => e.variant)) picks = readPicks(parishId);

  // ── server ───────────────────────────────────────────────────────────────
  try {
    const h = await fetch(`${o.http}/healthz`);
    if (!h.ok) throw new Error(`HTTP ${h.status}`);
  } catch (e) { fail(`cannot reach ${o.http} (${e.message}) — start the server (node server.js) first`); }
  log(`server ${o.http} · parish ${parishId} · translation ${translation} · year ${yr} · as of ${asOf}`);

  const cache = o.renderCache || new Map();
  async function render(family, date) {
    const k = `${translation}|${family}|${date}`;
    if (cache.has(k)) return cache.get(k);
    const u = new URL(`${o.http}/api/${family === 'liturgy' ? 'liturgy' : 'service'}`);
    u.searchParams.set('date', date);
    if (family === 'vespers') u.searchParams.set('service', 'vespers');
    u.searchParams.set('translation', translation);
    const r = await fetch(u);
    const j = r.ok ? await r.json() : null;
    cache.set(k, j);
    return j;
  }
  const scoped = async (cls, date) => {
    const j = await render(V.CLASSES[cls].family, date);
    return j ? V.scopedBlocks(j.blocks, { cls, season: j.season }) : null;
  };

  // ── what the sheets confirmed (choir-packet-diff is the only matcher) ────
  const detail = o.detail || packetDetail(translation, o.http);
  if (detail.translation !== translation) fail(`packet detail is for "${detail.translation}", not "${translation}"`);
  const noHunks = detail.sheets.flatMap(s => s.detail).filter(d => d.verdict === 'verbatim' && !Array.isArray(d.hunks)).length;
  if (noHunks) warn(`WARNING: ${noHunks} verbatim matches carry no word hunks (older packet-diff) — counted as unconfirmed`);

  const dates = classDates(yr);
  const feastSet = new Set(dates['feast-liturgy']);
  // The upcoming window may run into next year: render those dates too, for
  // the upcoming list and the prompt only (outOfYear — never in the figures).
  const windowEnd = addDays(asOf, 13);
  const nextYear = windowEnd.slice(0, 4) !== String(yr) ? classDates(yr + 1) : null;
  if (nextYear) for (const d of nextYear['feast-liturgy']) feastSet.add(d);
  const classOfSheet = (sh) => {
    const d = sh.renderDate;
    if (sh.service === 'great-vespers') return weekday(d) === 6 ? 'sat-great-vespers' : null;
    if (sh.service === 'daily-vespers') return weekday(d) === 3 ? 'wed-daily-vespers' : null;
    if (sh.service === 'liturgy') return feastSet.has(d) ? 'feast-liturgy' : weekday(d) === 0 ? 'sun-liturgy' : null;
    return null;
  };
  // A sheet outside the four classes (a Friday feast vigil, the patron's
  // Liturgy) still confirms texts; it is read in its family's context.
  const ctxClassOf = (sh) => classOfSheet(sh) ||
    (sh.service === 'liturgy' ? 'sun-liturgy' : sh.service === 'daily-vespers' ? 'wed-daily-vespers' : 'sat-great-vespers');

  const sheetRenders = new Map();
  for (const sh of detail.sheets) {
    const cls = ctxClassOf(sh);
    const blocks = await scoped(cls, sh.renderDate);
    if (blocks) sheetRenders.set(sh.name, { cls, family: V.CLASSES[cls].family, date: sh.renderDate, blocks });
  }
  const renderOf = (sh) => sheetRenders.get(sh.name);
  const ledger = V.buildLedger(detail.sheets, renderOf);
  if (![...ledger.values()].some(v => v.state === 'ok')) fail('the sheets confirmed nothing word for word — the matcher or the render changed; no report');

  const packetDates = new Map();   // "cls|date" → sheet name
  for (const sh of detail.sheets) {
    const c = classOfSheet(sh);
    if (c) packetDates.set(`${c}|${sh.renderDate}`, sh.name);
  }

  // ── recorded slots whose text changed since they were confirmed ──────────
  const slotRenders = new Map();
  for (const s of book.slots) {
    const k = `${s.cls}|${s.date}`;
    if (!slotRenders.has(k)) slotRenders.set(k, await scoped(s.cls, s.date));
  }
  const slotCls = new Map(book.slots.map(s => [`${s.family}|${s.date}`, s.cls]));
  const changed = V.changedSlots(book.slots, (fam, date) => slotRenders.get(`${slotCls.get(`${fam}|${date}`)}|${date}`));
  const recheckKeys = new Set(changed.filter(c => c.now).map(c => V.ledgerKey(c.slot.family, c.now)));

  // ── every date of the year, per class ────────────────────────────────────
  const blockNote = (fam, b, state) => {
    if (state === 'diff') {
      const l = ledger.get(V.ledgerKey(fam, b));
      return l?.hunks?.length ? `sheet ${l.sheet}: ${V.hunkText(l.hunks)}` : `found on ${l?.sheet}, wording not confirmed`;
    }
    if (state === 'recheck') {
      const c = changed.find(x => x.now && V.ledgerKey(x.slot.family, x.now) === V.ledgerKey(fam, b));
      return c ? `checked against ${c.slot.sheet} (${c.slot.checkedOn}); the text has changed since` : '';
    }
    return '';
  };
  const year = {};
  const dropped = {};
  for (const [cls, ds] of Object.entries(dates)) {
    const fam = V.CLASSES[cls].family;
    year[cls] = [];
    dropped[cls] = 0;
    const spill = nextYear ? nextYear[cls].filter(d => d <= windowEnd) : [];
    for (const d of [...ds, ...spill]) {
      const outOfYear = !d.startsWith(String(yr));
      const j = await render(fam, d);
      if (!j) { if (!outOfYear) dropped[cls]++; continue; }
      if (ACCEPT[cls] && !ACCEPT[cls].has(j.serviceType)) { if (!outOfYear) dropped[cls]++; continue; }
      const blocks = V.scopedBlocks(j.blocks, { cls, season: j.season }).map(b => {
        const state = V.blockState(ledger, fam, b, recheckKeys);
        return { ...b, state, note: blockNote(fam, b, state) };
      });
      year[cls].push({ date: d, tone: j.tone, season: j.season, label: j.liturgicalLabel || '', blocks, outOfYear });
    }
    if (!year[cls].length) fail(`class ${cls} rendered no dates`);
  }

  // ── hand entries: coverage, recheck, reset ───────────────────────────────
  const handSeen = new Map();             // handId → { texts:Set, ids:Map(id → [first,last]) } of covered-ok blocks
  const handNotes = [];                   // for the "changed since checked" list
  for (const e of ev.entries) {
    const id = V.handId(e);
    const seen = { texts: new Set(), ids: new Map() };
    let note = null, covers = 0;
    for (const c of e.services) for (const day of year[c]) for (const b of day.blocks) {
      const h = V.handCoverage(e, c, b, day.date, book.hand[id], picks);
      if (!h) continue;
      covers++;
      if (h.state === 'ok') {
        seen.texts.add(b.key);
        const sk = `${c}|${b.id}`;
        const sp = seen.ids.get(sk) || [day.date, day.date];
        seen.ids.set(sk, [sp[0] < day.date ? sp[0] : day.date, sp[1] > day.date ? sp[1] : day.date]);
      }
      if (h.state === 'recheck' || h.note.startsWith('reset')) note = note || h.note;
      if (V.RANK[h.state] < V.RANK[b.state]) { b.state = h.state; b.note = h.note; }
      else if (h.state !== 'ok' && b.state !== 'ok' && h.note && !b.note) b.note = h.note;
      (b.hands = b.hands || []).push(e);
    }
    handSeen.set(id, { ...seen, covers });
    if (note) handNotes.push({ section: e.section, services: e.services, note, checkedOn: e.checkedOn, source: e.source });
  }
  const stale = ev.entries.filter(e => !handSeen.get(V.handId(e)).covers)
    .map(e => `${e.services.join(',')} / "${e.section}"${e.incipit ? ` / "${e.incipit}…"` : ''}`);
  if (stale.length) fail(`hand entries cover no fixed text in this year's renders (relabelled?):\n  - ${stale.join('\n  - ')}`);

  // ── rows ─────────────────────────────────────────────────────────────────
  const model = { parish: parishId, parishName: ev.parishName || parishId, asOf, year: yr, classes: {}, upcoming: [],
                  sources: { sheets: detail.sheets.length, packets: new Set(detail.sheets.map(s => s.packet)).size,
                             hand: ev.entries.length }, dropped };
  for (const cls of Object.keys(dates)) {
    const days = year[cls].filter(d => !d.outOfYear);
    const fixed = new Map(), tone = new Map(), dated = new Map();
    for (const day of days) {
      for (const b of day.blocks) {
        if (b.kind === 'fixed') {
          const r = fixed.get(b.section) || { texts: new Map(), dates: new Set(), pos: b.pos, hands: new Set(), notes: new Set(), sheet: false };
          r.texts.set(b.key, b.state); r.dates.add(day.date); r.pos = Math.min(r.pos, b.pos);
          for (const h of b.hands || []) r.hands.add(h);
          if (b.note && b.state !== 'ok') r.notes.add(b.note);
          if (ledger.has(V.ledgerKey(V.CLASSES[cls].family, b))) r.sheet = true;
          fixed.set(b.section, r);
        } else if (b.kind === 'tone') {
          const r = tone.get(b.section) || { byTone: new Map(), pos: b.pos };
          const t = day.tone || 0;
          if (!r.byTone.has(t)) r.byTone.set(t, []);
          r.byTone.get(t).push(b.state); r.pos = Math.min(r.pos, b.pos);
          tone.set(b.section, r);
        } else {
          const k = `${b.section}|${b.kind}`;
          const r = dated.get(k) || { section: b.section, kind: b.kind, byDate: new Map(), pos: b.pos };
          if (!r.byDate.has(day.date)) r.byDate.set(day.date, []);
          r.byDate.get(day.date).push(b.state); r.pos = Math.min(r.pos, b.pos);
          dated.set(k, r);
        }
      }
    }
    const n = days.length;
    const fixedRows = [...fixed.entries()]
      .map(([section, r]) => {
        const hands = [...r.hands];
        const state = V.aggregate([...r.texts.values()]);
        const src = [...new Set(hands.map(h => h.source))];
        if (r.sheet) src.push('Weekly sheets');
        return { section, pos: r.pos, state, occasional: r.dates.size < 0.25 * n, dates: r.dates.size,
                 texts: r.texts.size,
                 source: src.join(' + '),
                 citation: [...hands.map(h => `${h.citation} (${h.status}, ${h.checkedOn})`), ...r.notes].join(' · '),
                 pick: hands.length > 0 && hands.every(h => h.status === 'pick') };
      })
      .sort((a, b) => a.pos - b.pos);
    const toneRows = [...tone.entries()]
      .map(([section, r]) => ({ section, pos: r.pos,
        cells: [1, 2, 3, 4, 5, 6, 7, 8].map(t => V.aggregate(r.byTone.get(t) || [])) }))
      .filter(r => r.cells.some(c => c !== 'na'))
      .sort((a, b) => a.pos - b.pos);
    const datedRows = [...dated.values()]
      .map(r => {
        const per = [...r.byDate.entries()].map(([d, s]) => [d, V.aggregate(s)]).filter(([, s]) => s !== 'na');
        const counts = {};
        per.forEach(([, s]) => { counts[s] = (counts[s] || 0) + 1; });
        return { section: r.section, kind: r.kind, pos: r.pos, counts, total: per.length };
      })
      .filter(r => r.total >= 3)
      .sort((a, b) => (a.kind === b.kind ? a.pos - b.pos : V.KINDS.indexOf(a.kind) - V.KINDS.indexOf(b.kind)));

    // Tile figures
    const count = (arr) => arr.reduce((m, s) => { m[s] = (m[s] || 0) + 1; return m; }, {});
    const fixedCount = count(fixedRows.filter(r => !r.occasional && r.state !== 'na').map(r => r.state));
    const worst = (states) => {
      const order = ['none', 'part', 'recheck', 'diff', 'ok'];
      const m = states.filter(s => s !== 'na');
      return m.length ? m.reduce((a, b) => (order.indexOf(a) < order.indexOf(b) ? a : b)) : 'na';
    };
    const tonesCount = toneRows.length
      ? count([0, 1, 2, 3, 4, 5, 6, 7].map(i => worst(toneRows.map(r => r.cells[i]))).map(s => (s === 'na' ? 'none' : s)))
      : {};
    const perDate = new Map();
    for (const day of days) {
      const st = day.blocks.filter(b => !['fixed', 'tone'].includes(b.kind)).map(b => b.state);
      const a = V.aggregate(st);
      if (a !== 'na') perDate.set(day.date, a);
    }
    // Text-level progress. The tiles above are all-or-nothing (a tone is its
    // weakest section, a date its weakest part), so a tone with most of its
    // texts confirmed still reads 0. `texts` counts each distinct text once
    // (by folded-text key, within fixed / tone / saint-feast); `sung` counts
    // every time a text is sung over the year, so a part sung every week
    // outweighs one sung once.
    const textStates = { fixed: new Map(), tones: new Map(), dated: new Map() };
    const sungStates = [];
    for (const day of days) {
      for (const b of day.blocks) {
        if (b.state === 'na') continue;
        const g = b.kind === 'fixed' ? 'fixed' : b.kind === 'tone' ? 'tones' : 'dated';
        if (!textStates[g].has(b.key)) textStates[g].set(b.key, []);
        textStates[g].get(b.key).push(b.state);
        sungStates.push(b.state);
      }
    }
    const texts = Object.fromEntries(Object.entries(textStates)
      .map(([g, m]) => [g, count([...m.values()].map(V.aggregate).filter(s => s !== 'na'))]));
    model.classes[cls] = { ...V.CLASSES[cls], id: cls, services: n, packets: [...packetDates.keys()].filter(k => k.startsWith(cls + '|')).length,
      fixedRows, toneRows, datedRows, tiles: { fixed: fixedCount, tones: tonesCount, dated: count([...perDate.values()]) },
      texts, sung: count(sungStates) };

    // Upcoming: the next two weeks (the year's end does not cut it short)
    for (const day of year[cls]) {
      if (day.date < asOf || day.date > windowEnd) continue;
      const groups = new Map();
      const fixedStates = new Map();        // fixed section → its texts' states, for the prompt
      for (const b of day.blocks) {
        if (b.kind === 'fixed') {
          if (!fixedStates.has(b.section)) fixedStates.set(b.section, { states: [], incipit: '' });
          const f = fixedStates.get(b.section);
          f.states.push(b.state);
          if (!f.incipit && b.state !== 'ok') f.incipit = V.incipit(b.text, 5);
          continue;
        }
        const k = `${b.section}|${b.kind}`;
        if (!groups.has(k)) groups.set(k, { section: b.section, kind: b.kind, states: [], notes: new Set(), pos: b.pos, incipit: '' });
        const g = groups.get(k);
        g.states.push(b.state);
        if (b.note) g.notes.add(b.note);
        if (!g.incipit && b.state !== 'ok') g.incipit = V.incipit(b.text);
      }
      const parts = [...groups.values()].map(g => ({ ...g, state: V.aggregate(g.states) }))
        .filter(g => g.state !== 'na').sort((a, b) => a.pos - b.pos);
      model.upcoming.push({ cls, date: day.date, label: day.label, packet: packetDates.has(`${cls}|${day.date}`),
        parts: parts.map(p => ({ section: p.section, kind: p.kind, state: p.state, note: [...p.notes].join(' · '), incipit: p.incipit })),
        fixedTodo: [...fixedStates.entries()].map(([section, f]) => ({ section, state: V.aggregate(f.states), incipit: f.incipit }))
          .filter(f => f.state !== 'ok' && f.state !== 'na') });
    }
  }
  model.upcoming.sort((a, b) => a.date.localeCompare(b.date));
  model.prompt = V.preServicePrompt(model.upcoming, asOf, o.days || 7);

  // ── changed since checked; word differences the sheets show ──────────────
  const freshState = (fam, b) => ledger.get(V.ledgerKey(fam, b))?.state;
  model.changes = [
    ...changed.map(c => ({
      date: c.slot.date, cls: c.slot.cls, section: c.slot.section, id: c.slot.id,
      sheet: c.slot.sheet, checkedOn: c.slot.checkedOn,
      now: !c.now ? 'gone from the render'
        : freshState(c.slot.family, c.now) === 'ok' ? 'the new text is confirmed on a sheet'
        : freshState(c.slot.family, c.now) === 'diff' ? 'the sheet shows different words'
        : 'no sheet confirms the new text',
      incipit: c.now ? String(c.now.text).slice(0, 70) : '',
    })),
    ...handNotes.map(h => ({ date: h.checkedOn, cls: h.services[0], section: h.section, id: '', sheet: h.source,
                             checkedOn: h.checkedOn, now: h.note, incipit: '' })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  model.wording = [...ledger.values()]
    .filter(l => l.state === 'diff' && l.hunks?.length && l.vscore >= 0.92)
    .map(l => ({ sheet: l.sheet, section: l.section, kind: l.kind, hunks: l.hunks, incipit: String(l.text).slice(0, 70) }))
    .sort((a, b) => a.sheet.localeCompare(b.sheet));

  // Progress: distinct texts confirmed word for word, by the sheet that first did
  const firsts = {};
  for (const v of ledger.values()) if (v.state === 'ok') firsts[v.first] = (firsts[v.first] || 0) + 1;
  let run = 0;
  model.progress = Object.keys(firsts).sort().map(d => [d, (run += firsts[d])]);

  // ── what --record would write as the ledger ──────────────────────────────
  const fresh = V.confirmedSlots(detail.sheets, renderOf, ledger);
  const slots = V.mergeSlots(book.slots, fresh);
  const hand = {};
  for (const e of ev.entries) {
    const id = V.handId(e);
    if (book.hand[id]) { hand[id] = book.hand[id]; continue; }          // never re-attest silently
    if (!V.COUNTS_AS_CHECKED.has(e.status)) continue;
    if (V.variantReset(e, picks)) continue;
    const seen = handSeen.get(id);
    hand[id] = { recordedOn: asOf, texts: [...seen.texts].sort(),
                 ids: Object.fromEntries([...seen.ids.entries()].sort()) };
  }
  const ledgerOut = {
    _meta: { description: `Written by scripts/verification-report.js --record. Do not edit. Text hashes (sha256 of the folded letters, 16 hex) of every slot a weekly sheet confirmed word for word, and of every text each hand entry in ${path.basename(evPath)} covered when it was recorded. A slot is (family, render date, block id).` },
    parish: parishId,
    slots,
    hand,
  };

  return { model, detail, ledgerOut, recordedSlots: book.slots.length, evPath, ledgerPath, translation };
}

/** The snapshot the parish-admin page reads: the model, and when it was taken. */
function snapshotOf(model) {
  return {
    _meta: { description: 'Written by scripts/verification-report.js --record. Do not edit. The verification report model as of `asOf`, read by the parish-admin Verification page (server-lib/verification/page.js), which cannot recompute it at request time. test/contracts/parish-verification-page.test.js fails if the page does not print these figures exactly, and WARNS (never fails) when they no longer equal a fresh run: to clear the warning, re-run `npm run report:verification:record` with a server up and commit it.' },
    model,
  };
}

module.exports = {
  ROOT, EVIDENCE_DIR, PARISH_ID, VerificationError,
  evidencePath, ledgerPathOf, snapshotPathOf,
  greatFeasts, classDates, readPicks, loadEvidence, buildModel, snapshotOf,
};
