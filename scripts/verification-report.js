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
// THE PAGE: --record also writes audit/verification/<parish>.snapshot.json —
// the model, recomputed against the ledger it just wrote — which the
// parish-admin Verification page reads (/parish-admin/<parish>/verification).
// The computation is scripts/lib/verification-model.js, shared by both; the
// page cannot recompute on production (~1,500 renders + a packet-diff run).
// Commit the snapshot with the ledger (choir-week step 6).
//
// FAILS CLOSED: no server, a failed packet-diff, an empty ledger, a class with
// no rendered dates, or a hand entry whose section no longer renders → exit 1
// and no report. A stale :3000 has fooled this repo before
// (feedback_verification_false_greens), so the serving process is printed.
//
//   node scripts/verification-report.js                       # Tyler, this year
//   node scripts/verification-report.js --as-of 2026-12-11
//   node scripts/verification-report.js --parish <id> --json /tmp/v.json
//   node scripts/verification-report.js --record     # also write the ledger + page snapshot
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
const path = require('path');
const V = require('./lib/verification');
const M = require('./lib/verification-model');
const { devBaseUrl } = require('../test/_shared/port-offset.js'); // OCA_BASE_URL, else :3000 + this checkout's port offset

const ROOT = M.ROOT;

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
  // The machine's LOCAL date: toISOString() is UTC, which after 6 pm Central
  // started the prompt's window — and the page's "Recorded" date — tomorrow.
  a.asOf = a.asOf || new Date().toLocaleDateString('en-CA');
  a.year = a.year || +a.asOf.slice(0, 4);
  a.out = a.out || path.join(ROOT, 'audit', 'reports', `verification-${a.parish}.html`);
  if (!Number.isInteger(a.days) || a.days < 1 || a.days > 14) { console.error('--days must be 1–14'); process.exit(1); }
  return a;
}

const die = (msg) => { console.error(`FATAL: ${msg}`); process.exit(1); };

(async () => {
  const args = parseArgs(process.argv);
  if (args.record && (args.detail || args.picksJson)) die('--record needs a fresh packet-diff run and the real picks');
  if (args.detail) console.warn(`WARNING: reusing ${args.detail} — the ledger may not match the current render`);

  const opts = {
    http: args.http, parish: args.parish, asOf: args.asOf, year: args.year, days: args.days, record: args.record,
    evidence: args.evidence, picks: args.picksJson ? JSON.parse(args.picksJson) : null,
    detail: args.detail ? JSON.parse(fs.readFileSync(args.detail, 'utf8')) : null,
    renderCache: new Map(), log: console.log, warn: console.warn,
  };
  let built = await M.buildModel(opts);

  // ── record: the ledger, then the page's snapshot ─────────────────────────
  if (args.record) {
    const before = built.recordedSlots;
    fs.writeFileSync(built.ledgerPath, JSON.stringify(built.ledgerOut, null, 1) + '\n');
    const added = built.ledgerOut.slots.length - before;
    console.log(`Recorded: ${path.relative(ROOT, built.ledgerPath)} — ${built.ledgerOut.slots.length} slots (${added >= 0 ? '+' : ''}${added}), ${Object.keys(built.ledgerOut.hand).length} hand entries`);
    // Recompute against the ledger just written (same sheets, same renders),
    // so the snapshot equals what any later run of this commit computes.
    built = await M.buildModel({ ...opts, detail: built.detail, log: () => {}, warn: () => {} });
    const snapPath = M.snapshotPathOf(built.evPath);
    fs.writeFileSync(snapPath, JSON.stringify(M.snapshotOf(built.model), null, 1) + '\n');
    console.log(`Snapshot: ${path.relative(ROOT, snapPath)} — the parish-admin Verification page reads it; commit it with the ledger`);
  }
  const model = built.model;

  // ── outputs ──────────────────────────────────────────────────────────────
  printSummary(model);
  const propers = await propersCheck(args.http);
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, require('./lib/verification-html').renderHtml(model)
    .replace('</main>', `${propersHtml(propers)}</main>`));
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
})().catch(e => {
  if (e instanceof M.VerificationError) die(e.message);
  console.error(e.stack || e); process.exit(1);
});

// ── jurisdiction propers, next 4 Sundays (GL-069) ─────────────────────────
// The server's own check (/healthz/propers, scripts/antiochian-check.js):
// a Sunday with no file, a section that did not apply, what is still OCA.
// Names only. Not a gate and not in the model or the page's snapshot: a
// server without the route or the store just says so.
async function propersCheck(http) {
  const C = require('./antiochian-check');
  let lines;
  try {
    const r = await fetch(`${http.replace(/\/$/, '')}/healthz/propers`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    lines = C.formatUpcoming(await r.json());
  } catch (e) {
    lines = [`unavailable (${e.message})`];
  }
  console.log('\njurisdiction propers, next Sundays:');
  lines.forEach(l => console.log(`  ${l}`));
  return lines;
}

function propersHtml(lines) {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<h2>Jurisdiction propers, next Sundays</h2><pre class="propers-check">${lines.map(esc).join('\n')}</pre>`;
}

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
