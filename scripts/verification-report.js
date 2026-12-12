#!/usr/bin/env node
'use strict';

// Verification completeness report — how much of what the choir sings at the
// major services a director's source has confirmed, per parish.
//
// Classes: Saturday Great Vespers, Wednesday Daily Vespers, Sunday Divine
// Liturgy, Great-feast Liturgy — every date of the year, rendered.
//
// EVIDENCE (two kinds, nothing inferred — see scripts/lib/verification.js):
//   1. what scripts/choir-packet-diff.js matched on the weekly sheets (it is
//      RUN from here with --detail-json, so its calibrated matcher and its
//      falsification check are the only ones);
//   2. audit/verification/<parish>.json — hand entries for sources the packets
//      never carry (the parish choir book), each with a citation.
//
// MEMORY: audit/verification/<parish>.ledger.json (written only by --record)
// holds the text hash of every slot a sheet confirmed and of every text a hand
// entry covered. A recorded text that has since changed is flagged "changed
// since checked" — a warning, never a gate. A hand entry tied to a variant
// pick is reset when the parish's pick changes (read from storage/oca.db).
//
// FAILS CLOSED: no server, a failed packet-diff, an empty ledger, a class with
// no rendered dates, or a hand entry whose section no longer renders → exit 1
// and no report. A stale :3000 has fooled this repo before
// (feedback_verification_false_greens), so the serving process is printed.
//
//   node scripts/verification-report.js                       # Tyler, this year
//   node scripts/verification-report.js --as-of 2026-12-11
//   node scripts/verification-report.js --parish <id> --json /tmp/v.json
//   node scripts/verification-report.js --record     # also write the ledger
//   node scripts/verification-report.js --prompt     # + the pre-service prompt
//
// PRE-SERVICE PROMPT (--prompt, window --days N, default 7): for each service
// of the next N days, what no director's source has confirmed — changed since
// checked, a sheet showing different words, never checked — with an incipit to
// find it by. Printed, and written beside the report as
// audit/reports/verification-<parish>-next.md. The choir-week skill runs it.
// A window past 31 Dec renders the new year's dates for the prompt only; the
// year's figures stay the year's.
//
// Report: audit/reports/verification-<parish>.html (gitignored, like every report)
// Read-only unless --record. Requires a server (see --http).

const fs   = require('fs');
const os   = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const V = require('./lib/verification');
const { calculatePascha } = require('../calendar/computus');
const { devBaseUrl } = require('../test/_shared/port-offset.js'); // OCA_BASE_URL, else :3000 + this checkout's port offset

const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const a = { http: devBaseUrl(), parish: 'st-john-damascus-tyler', asOf: null, year: null,
              out: null, json: null, detail: null, evidence: null, record: false,
              prompt: false, days: 7 };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--http') a.http = argv[++i];
    else if (k === '--parish') a.parish = argv[++i];
    else if (k === '--as-of') a.asOf = argv[++i];
    else if (k === '--year') a.year = +argv[++i];
    else if (k === '--out') a.out = argv[++i];
    else if (k === '--json') a.json = argv[++i];
    else if (k === '--detail') a.detail = argv[++i];       // reuse a packet-diff --detail-json (debugging only)
    else if (k === '--evidence') a.evidence = argv[++i];   // another evidence file (falsification tests)
    else if (k === '--record') a.record = true;
    else if (k === '--prompt') a.prompt = true;
    else if (k === '--days') a.days = +argv[++i];
    else if (k === '--picks-json') a.picksJson = argv[++i];  // override the DB picks (falsification tests)
    else if (k === '--help' || k === '-h') {
      console.log(fs.readFileSync(__filename, 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
      process.exit(0);
    } else { console.error(`unknown argument: ${k}`); process.exit(1); }
  }
  a.asOf = a.asOf || new Date().toISOString().slice(0, 10);
  a.year = a.year || +a.asOf.slice(0, 4);
  a.out = a.out || path.join(ROOT, 'audit', 'reports', `verification-${a.parish}.html`);
  if (!Number.isInteger(a.days) || a.days < 1 || a.days > 14) { console.error('--days must be 1–14'); process.exit(1); }
  return a;
}

const die = (msg) => { console.error(`FATAL: ${msg}`); process.exit(1); };
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const weekday = (s) => new Date(`${s}T12:00:00Z`).getUTCDay();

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

(async () => {
  const args = parseArgs(process.argv);
  if (args.record && (args.detail || args.picksJson)) die('--record needs a fresh packet-diff run and the real picks');

  // ── evidence file + its ledger ───────────────────────────────────────────
  const evPath = args.evidence ? path.resolve(args.evidence) : path.join(ROOT, 'audit', 'verification', `${args.parish}.json`);
  if (!fs.existsSync(evPath)) die(`no evidence file ${path.relative(ROOT, evPath)} — create one (it may have no entries)`);
  let ev;
  try { ev = JSON.parse(fs.readFileSync(evPath, 'utf8')); } catch (e) { die(`cannot parse ${evPath}: ${e.message}`); }
  const probs = V.validateEvidence(ev);
  if (probs.length) die(`${path.relative(ROOT, evPath)} is malformed:\n  - ${probs.join('\n  - ')}`);
  const translation = ev.translation || args.parish;
  const parishId = ev.parish || args.parish;

  // Each entry's source, as transcribed in the repo: its `transcript`
  // ("<path>.json#<key>") or else its variant's library value. A hand entry
  // then covers only the rendered texts that appear in that transcription.
  const strings = (o) => (typeof o === 'string' ? [o] : Array.isArray(o) ? o.flatMap(strings)
    : o && typeof o === 'object' ? Object.entries(o).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => strings(v)) : []);
  const readJson = (rel) => {
    const abs = path.resolve(ROOT, rel);
    if (!abs.startsWith(ROOT + path.sep) || !fs.existsSync(abs)) die(`transcript file not found: ${rel}`);
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  };
  for (const e of ev.entries) {
    let parts = null;
    if (e.transcript) {
      parts = (Array.isArray(e.transcript) ? e.transcript : [e.transcript]).flatMap(ref => {
        const [file, key] = ref.split('#');
        const v = key.split('.').reduce((o, k) => (o == null ? o : o[k]), readJson(file));
        if (v == null) die(`transcript ${ref}: no such key`);
        return strings(v);
      });
    } else if (e.variant) {
      const [k, id] = e.variant.split('/');
      const lib = readJson(`fixed-texts/variant-library/${k}.json`);
      const v = (Array.isArray(lib.variants) ? lib.variants : Object.values(lib.variants)).find(x => x.id === id);
      if (!v) die(`variant ${e.variant} is not in the library`);
      parts = strings(v.value);
    }
    if (parts) Object.defineProperty(e, '_src', { value: V.letters(parts.join(' ')), enumerable: false });
  }

  const ledgerPath = evPath.replace(/\.json$/, '.ledger.json');
  let book = { slots: [], hand: {} };
  if (fs.existsSync(ledgerPath)) {
    try { book = JSON.parse(fs.readFileSync(ledgerPath, 'utf8')); } catch (e) { die(`cannot parse ${ledgerPath}: ${e.message}`); }
    if (!Array.isArray(book.slots) || typeof book.hand !== 'object') die(`${ledgerPath}: expected { slots: [], hand: {} }`);
  } else if (!args.record) {
    console.warn(`note: no ${path.relative(ROOT, ledgerPath)} yet — nothing can show as changed since checked (run with --record)`);
  }

  // ── the parish's variant picks (a pick change resets its hand entry) ─────
  let picks = null;
  if (args.picksJson) picks = JSON.parse(args.picksJson);
  else if (ev.entries.some(e => e.variant)) {
    if (!/^[a-z0-9-]+$/.test(parishId)) die(`bad parish id "${parishId}"`);
    try {
      const out = execFileSync('sqlite3', ['-readonly', '-json', path.join(ROOT, 'storage', 'oca.db'),
        `SELECT variant_key, variant_id FROM parish_variant_picks WHERE parish_id = '${parishId}';`], { encoding: 'utf8' });
      picks = Object.fromEntries((out.trim() ? JSON.parse(out) : []).map(r => [r.variant_key, r.variant_id]));
    } catch (e) { die(`cannot read parish_variant_picks (${e.message.split('\n')[0]}) — entries name variants, so the run stops`); }
  }

  // ── server ───────────────────────────────────────────────────────────────
  try {
    const h = await fetch(`${args.http}/healthz`);
    if (!h.ok) throw new Error(`HTTP ${h.status}`);
  } catch (e) { die(`cannot reach ${args.http} (${e.message}) — start the server (node server.js) first`); }
  console.log(`server ${args.http} · parish ${parishId} · translation ${translation} · year ${args.year} · as of ${args.asOf}`);

  const cache = new Map();
  async function render(family, date) {
    const k = `${family}|${date}`;
    if (cache.has(k)) return cache.get(k);
    const u = new URL(`${args.http}/api/${family === 'liturgy' ? 'liturgy' : 'service'}`);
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
  let detail;
  if (args.detail) {
    console.warn(`WARNING: reusing ${args.detail} — the ledger may not match the current render`);
    detail = JSON.parse(fs.readFileSync(args.detail, 'utf8'));
  } else {
    const tmp = path.join(os.tmpdir(), `verification-detail-${process.pid}.json`);
    try {
      execFileSync('node', [path.join(ROOT, 'scripts', 'choir-packet-diff.js'), '--translation', translation,
        '--http', args.http, '--detail-json', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
    } catch (e) { die(`choir-packet-diff failed (exit ${e.status}) — no report`); }
    detail = JSON.parse(fs.readFileSync(tmp, 'utf8'));
    fs.unlinkSync(tmp);
  }
  if (detail.translation !== translation) die(`packet detail is for "${detail.translation}", not "${translation}"`);
  const noHunks = detail.sheets.flatMap(s => s.detail).filter(d => d.verdict === 'verbatim' && !Array.isArray(d.hunks)).length;
  if (noHunks) console.warn(`WARNING: ${noHunks} verbatim matches carry no word hunks (older packet-diff) — counted as unconfirmed`);

  const dates = classDates(args.year);
  const feastSet = new Set(dates['feast-liturgy']);
  // The upcoming window may run into next year: render those dates too, for
  // the upcoming list and the prompt only (outOfYear — never in the figures).
  const windowEnd = addDays(args.asOf, 13);
  const nextYear = windowEnd.slice(0, 4) !== String(args.year) ? classDates(args.year + 1) : null;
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
  if (![...ledger.values()].some(v => v.state === 'ok')) die('the sheets confirmed nothing word for word — the matcher or the render changed; no report');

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
      const outOfYear = !d.startsWith(String(args.year));
      const j = await render(fam, d);
      if (!j) { if (!outOfYear) dropped[cls]++; continue; }
      if (ACCEPT[cls] && !ACCEPT[cls].has(j.serviceType)) { if (!outOfYear) dropped[cls]++; continue; }
      const blocks = V.scopedBlocks(j.blocks, { cls, season: j.season }).map(b => {
        const state = V.blockState(ledger, fam, b, recheckKeys);
        return { ...b, state, note: blockNote(fam, b, state) };
      });
      year[cls].push({ date: d, tone: j.tone, season: j.season, label: j.liturgicalLabel || '', blocks, outOfYear });
    }
    if (!year[cls].length) die(`class ${cls} rendered no dates`);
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
  if (stale.length) die(`hand entries cover no fixed text in this year's renders (relabelled?):\n  - ${stale.join('\n  - ')}`);

  // ── rows ─────────────────────────────────────────────────────────────────
  const model = { parish: parishId, parishName: ev.parishName || parishId, asOf: args.asOf, year: args.year, classes: {}, upcoming: [],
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
    model.classes[cls] = { ...V.CLASSES[cls], id: cls, services: n, packets: [...packetDates.keys()].filter(k => k.startsWith(cls + '|')).length,
      fixedRows, toneRows, datedRows, tiles: { fixed: fixedCount, tones: tonesCount, dated: count([...perDate.values()]) } };

    // Upcoming: the next two weeks (the year's end does not cut it short)
    for (const day of year[cls]) {
      if (day.date < args.asOf || day.date > windowEnd) continue;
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
  model.prompt = V.preServicePrompt(model.upcoming, args.asOf, args.days);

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

  // ── record ───────────────────────────────────────────────────────────────
  if (args.record) {
    const fresh = V.confirmedSlots(detail.sheets, renderOf, ledger);
    const slots = V.mergeSlots(book.slots, fresh);
    const hand = {};
    for (const e of ev.entries) {
      const id = V.handId(e);
      if (book.hand[id]) { hand[id] = book.hand[id]; continue; }          // never re-attest silently
      if (!V.COUNTS_AS_CHECKED.has(e.status)) continue;
      if (V.variantReset(e, picks)) continue;
      const seen = handSeen.get(id);
      hand[id] = { recordedOn: args.asOf, texts: [...seen.texts].sort(),
                   ids: Object.fromEntries([...seen.ids.entries()].sort()) };
    }
    const out = {
      _meta: { description: `Written by scripts/verification-report.js --record. Do not edit. Text hashes (sha256 of the folded letters, 16 hex) of every slot a weekly sheet confirmed word for word, and of every text each hand entry in ${path.basename(evPath)} covered when it was recorded. A slot is (family, render date, block id).` },
      parish: parishId,
      slots,
      hand,
    };
    fs.writeFileSync(ledgerPath, JSON.stringify(out, null, 1) + '\n');
    const added = slots.length - book.slots.length;
    console.log(`Recorded: ${path.relative(ROOT, ledgerPath)} — ${slots.length} slots (${added >= 0 ? '+' : ''}${added}), ${Object.keys(hand).length} hand entries`);
  }

  // ── outputs ──────────────────────────────────────────────────────────────
  printSummary(model);
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, require('./lib/verification-html').renderHtml(model));
  console.log(`\nReport: ${path.relative(ROOT, args.out)}`);
  if (args.prompt) {
    const text = V.promptText(model.prompt, { parish: model.parishName, asOf: args.asOf,
      report: path.relative(ROOT, args.out) });
    const mdPath = args.out.replace(/\.html$/, '') + '-next.md';
    fs.writeFileSync(mdPath, text);
    console.log(`\n${text}`);
    console.log(`Prompt: ${path.relative(ROOT, mdPath)}`);
  }
  if (args.json) { fs.writeFileSync(args.json, JSON.stringify(model, null, 2) + '\n'); console.log(`JSON: ${args.json}`); }
})().catch(e => { console.error(e.stack || e); process.exit(1); });

function printSummary(m) {
  // checked + partly (! wording unconfirmed, ~ changed since checked) / total
  const f = (c) => `${c.ok || 0}+${c.part || 0}${c.diff ? `!${c.diff}` : ''}${c.recheck ? `~${c.recheck}` : ''}/${Object.values(c).reduce((a, b) => a + b, 0)}`;
  console.log(`\nsources: ${m.sources.sheets} sheets in ${m.sources.packets} packets · ${m.sources.hand} hand entries`);
  console.log('figures: checked+partly(!wording unconfirmed ~changed since checked)/total');
  console.log('class                      services packets  fixed        tones        saint/feast dates');
  for (const c of Object.values(m.classes)) {
    console.log(`${c.label.padEnd(26)} ${String(c.services).padStart(8)} ${String(c.packets).padStart(7)}  ` +
      `${f(c.tiles.fixed).padEnd(12)} ${(c.toneRows.length ? f(c.tiles.tones) : '—').padEnd(12)} ${f(c.tiles.dated)}`);
  }
  const drop = Object.entries(m.dropped).filter(([, n]) => n);
  if (drop.length) console.log(`dates dropped (rendered as another service type): ${drop.map(([c, n]) => `${c} ${n}`).join(', ')}`);
  if (m.changes.length) console.log(`\nWARNING (not a gate): ${m.changes.length} checked texts changed since they were checked — see the report`);
  if (m.wording.length) console.log(`${m.wording.length} texts where a sheet shows different words — listed in the report`);
  console.log('\nnext two weeks:');
  for (const u of m.upcoming) {
    const todo = u.parts.filter(p => p.state !== 'ok');
    console.log(`  ${u.date} ${V.CLASSES[u.cls].short.padEnd(15)} ${u.packet ? 'packet ' : 'no pkt '} ` +
      `${u.parts.length - todo.length}/${u.parts.length} checked` +
      (todo.length ? ` · read: ${todo.map(p => `${p.section} (${p.kind})`).join(', ')}` : ''));
  }
}
