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
// FAILS CLOSED: no server, a failed packet-diff, an empty ledger, a class with
// no rendered dates, or a hand entry whose section no longer renders → exit 1
// and no report. A stale :3000 has fooled this repo before
// (feedback_verification_false_greens), so the serving process is printed.
//
//   node scripts/verification-report.js                       # Tyler, this year
//   node scripts/verification-report.js --as-of 2026-12-11
//   node scripts/verification-report.js --parish <id> --json /tmp/v.json
//
// Report: audit/reports/verification-<parish>.html (gitignored, like every report)
// Read-only. Requires a server (see --http).

const fs   = require('fs');
const os   = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const V = require('./lib/verification');
const { calculatePascha } = require('../calendar/computus');

const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const a = { http: 'http://localhost:3000', parish: 'st-john-damascus-tyler', asOf: null, year: null,
              out: null, json: null, detail: null };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--http') a.http = argv[++i];
    else if (k === '--parish') a.parish = argv[++i];
    else if (k === '--as-of') a.asOf = argv[++i];
    else if (k === '--year') a.year = +argv[++i];
    else if (k === '--out') a.out = argv[++i];
    else if (k === '--json') a.json = argv[++i];
    else if (k === '--detail') a.detail = argv[++i];
    else if (k === '--evidence') a.evidence = argv[++i];   // another evidence file (falsification tests)   // reuse a packet-diff --detail-json (debugging only)
    else if (k === '--help' || k === '-h') {
      console.log(fs.readFileSync(__filename, 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
      process.exit(0);
    } else { console.error(`unknown argument: ${k}`); process.exit(1); }
  }
  a.asOf = a.asOf || new Date().toISOString().slice(0, 10);
  a.year = a.year || +a.asOf.slice(0, 4);
  a.out = a.out || path.join(ROOT, 'audit', 'reports', `verification-${a.parish}.html`);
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

  // ── evidence file ────────────────────────────────────────────────────────
  const evPath = args.evidence ? path.resolve(args.evidence) : path.join(ROOT, 'audit', 'verification', `${args.parish}.json`);
  if (!fs.existsSync(evPath)) die(`no evidence file ${path.relative(ROOT, evPath)} — create one (it may have no entries)`);
  let ev;
  try { ev = JSON.parse(fs.readFileSync(evPath, 'utf8')); } catch (e) { die(`cannot parse ${evPath}: ${e.message}`); }
  const probs = V.validateEvidence(ev);
  if (probs.length) die(`${path.relative(ROOT, evPath)} is malformed:\n  - ${probs.join('\n  - ')}`);
  const translation = ev.translation || args.parish;

  // ── server ───────────────────────────────────────────────────────────────
  try {
    const h = await fetch(`${args.http}/healthz`);
    if (!h.ok) throw new Error(`HTTP ${h.status}`);
  } catch (e) { die(`cannot reach ${args.http} (${e.message}) — start the server (node server.js) first`); }
  console.log(`server ${args.http} · parish ${args.parish} · translation ${translation} · year ${args.year} · as of ${args.asOf}`);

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

  const dates = classDates(args.year);
  const feastSet = new Set(dates['feast-liturgy']);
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
    const fam = V.CLASSES[cls].family;
    const j = await render(fam, sh.renderDate);
    if (!j) continue;
    sheetRenders.set(sh.name, { family: fam, blocks: V.scopedBlocks(j.blocks, { cls, season: j.season }) });
  }
  const ledger = V.buildLedger(detail.sheets, sh => sheetRenders.get(sh.name));
  if (!ledger.size) die('the sheets confirmed nothing — the matcher or the render changed; no report');

  const packetDates = new Map();   // "cls|date" → sheet name
  for (const sh of detail.sheets) {
    const c = classOfSheet(sh);
    if (c) packetDates.set(`${c}|${sh.renderDate}`, sh.name);
  }

  // ── every date of the year, per class ────────────────────────────────────
  const year = {};
  const dropped = {};
  for (const [cls, ds] of Object.entries(dates)) {
    const fam = V.CLASSES[cls].family;
    year[cls] = [];
    dropped[cls] = 0;
    for (const d of ds) {
      const j = await render(fam, d);
      if (!j) { dropped[cls]++; continue; }
      if (ACCEPT[cls] && !ACCEPT[cls].has(j.serviceType)) { dropped[cls]++; continue; }
      const blocks = V.scopedBlocks(j.blocks, { cls, season: j.season })
        .map(b => ({ ...b, state: V.blockState(ledger, fam, b) }));
      year[cls].push({ date: d, tone: j.tone, season: j.season, label: j.liturgicalLabel || '', blocks });
    }
    if (!year[cls].length) die(`class ${cls} rendered no dates`);
  }

  // ── stale hand entries fail the run ──────────────────────────────────────
  const hand = V.handIndex(ev);
  const stale = [];
  for (const e of ev.entries) for (const c of e.services) {
    const found = year[c].some(day => day.blocks.some(b => b.kind === 'fixed' && b.section === e.section));
    if (!found) stale.push(`${c} / "${e.section}"`);
  }
  if (stale.length) die(`hand entries match no fixed section in this year's renders (relabelled?):\n  - ${stale.join('\n  - ')}`);

  // ── rows ─────────────────────────────────────────────────────────────────
  const model = { parish: args.parish, parishName: ev.parishName || args.parish, asOf: args.asOf, year: args.year, classes: {}, upcoming: [],
                  sources: { sheets: detail.sheets.length, packets: new Set(detail.sheets.map(s => s.packet)).size,
                             hand: ev.entries.length }, dropped };
  for (const cls of Object.keys(dates)) {
    const days = year[cls];
    const fixed = new Map(), tone = new Map(), dated = new Map();
    for (const day of days) {
      for (const b of day.blocks) {
        if (b.kind === 'fixed') {
          const r = fixed.get(b.section) || { texts: new Map(), dates: new Set(), pos: b.pos };
          r.texts.set(b.key, b.state); r.dates.add(day.date); r.pos = Math.min(r.pos, b.pos);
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
        const h = hand.get(`${cls}|${section}`);
        const measured = V.aggregate([...r.texts.values()]);
        const state = h ? V.handState(h) : measured;
        return { section, pos: r.pos, state, occasional: r.dates.size < 0.25 * n, dates: r.dates.size,
                 source: h ? h.source : (['ok', 'diff', 'part'].includes(measured) ? 'Weekly sheets' : ''),
                 citation: h ? `${h.citation} (${h.status}, ${h.checkedOn})` : '',
                 pick: h ? h.status === 'pick' : false };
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
      const order = ['none', 'part', 'diff', 'ok'];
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

    // Upcoming: the next two weeks
    for (const day of days) {
      if (day.date < args.asOf || day.date > addDays(args.asOf, 13)) continue;
      const groups = new Map();
      for (const b of day.blocks) {
        if (b.kind === 'fixed') continue;
        const k = `${b.section}|${b.kind}`;
        if (!groups.has(k)) groups.set(k, { section: b.section, kind: b.kind, states: [], pos: b.pos });
        groups.get(k).states.push(b.state);
      }
      const parts = [...groups.values()].map(g => ({ ...g, state: V.aggregate(g.states) }))
        .filter(g => g.state !== 'na').sort((a, b) => a.pos - b.pos);
      model.upcoming.push({ cls, date: day.date, label: day.label, packet: packetDates.has(`${cls}|${day.date}`),
        parts: parts.map(p => ({ section: p.section, kind: p.kind, state: p.state })) });
    }
  }
  model.upcoming.sort((a, b) => a.date.localeCompare(b.date));

  // Progress: distinct texts confirmed, by the date of the sheet that first confirmed them
  const firsts = {};
  for (const v of ledger.values()) firsts[v.first] = (firsts[v.first] || 0) + 1;
  let run = 0;
  model.progress = Object.keys(firsts).sort().map(d => [d, (run += firsts[d])]);

  // ── outputs ──────────────────────────────────────────────────────────────
  printSummary(model);
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, require('./lib/verification-html').renderHtml(model));
  console.log(`\nReport: ${path.relative(ROOT, args.out)}`);
  if (args.json) { fs.writeFileSync(args.json, JSON.stringify(model, null, 2) + '\n'); console.log(`JSON: ${args.json}`); }
})().catch(e => { console.error(e.stack || e); process.exit(1); });

function printSummary(m) {
  // checked / partly / of total — 'seen, wording unconfirmed' is counted apart
  const f = (c) => `${c.ok || 0}+${c.part || 0}${c.diff ? `!${c.diff}` : ''}/${Object.values(c).reduce((a, b) => a + b, 0)}`;
  console.log(`\nsources: ${m.sources.sheets} sheets in ${m.sources.packets} packets · ${m.sources.hand} hand entries`);
  console.log('figures: checked+partly(!wording unconfirmed)/total');
  console.log('class                      services packets  fixed      tones      saint/feast dates');
  for (const c of Object.values(m.classes)) {
    console.log(`${c.label.padEnd(26)} ${String(c.services).padStart(8)} ${String(c.packets).padStart(7)}  ` +
      `${f(c.tiles.fixed).padEnd(10)} ${(c.toneRows.length ? f(c.tiles.tones) : '—').padEnd(10)} ${f(c.tiles.dated)}`);
  }
  const drop = Object.entries(m.dropped).filter(([, n]) => n);
  if (drop.length) console.log(`dates dropped (rendered as another service type): ${drop.map(([c, n]) => `${c} ${n}`).join(', ')}`);
  console.log('\nnext two weeks:');
  for (const u of m.upcoming) {
    const todo = u.parts.filter(p => p.state !== 'ok');
    console.log(`  ${u.date} ${V.CLASSES[u.cls].short.padEnd(15)} ${u.packet ? 'packet ' : 'no pkt '} ` +
      `${u.parts.length - todo.length}/${u.parts.length} checked` +
      (todo.length ? ` · read: ${todo.map(p => `${p.section} (${p.kind})`).join(', ')}` : ''));
  }
}
