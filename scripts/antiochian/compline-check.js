#!/usr/bin/env node
'use strict';

/**
 * compline-check: the Great Compline order files (GL-095) from the REAL Guide
 * files, checked by position and served end to end. Prints names, counts and
 * statuses only, never a text (projects/antiochian-liturgy/CLAUDE.md).
 *
 *   node scripts/antiochian/compline-check.js --year 2026 [--dir <guide-raw>]
 *
 * For each night's quarter of the Great Canon in <guide-raw>/<year>/ (the
 * English "N-Repentance-Canon-<DAY>" files; --bilingual for the
 * "Bilingual_Canon_Part_N" ones), with the folder's Great Compline service file:
 *   1. converts it IN MEMORY (this checkout's converter);
 *   2. reports by position: the section index of the Little Doxology, the
 *      canon's sections (its quarter, Ode One … Ode Nine), the section after
 *      it, the Gospel (its section, reference, count) and any other night's;
 *   3. writes the file to a TEMPORARY store, boots the server in process and
 *      asks /api/order/greatCompline?translation=antiochian (status,
 *      stillOca), the day list for the week (the four nights, the Friday and
 *      the Monday after), and the route for oca and Tyler.
 * The temporary store is removed at the end. Exit 0 when every check holds.
 *
 * Where: --dir, else $ANTIOCHIAN_GUIDE_RAW, else the main checkout's
 * local-sources/antiochian/guide-raw (as corpus-run.js finds it).
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };

function corpusDir() {
  if (opt('--dir')) return path.resolve(opt('--dir'));
  if (process.env.ANTIOCHIAN_GUIDE_RAW) return path.resolve(process.env.ANTIOCHIAN_GUIDE_RAW);
  const common = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
  return path.join(path.dirname(common), 'local-sources', 'antiochian', 'guide-raw');
}

/** By position: what the order holds where. Names and counts only. */
function positions(order) {
  const names = order.sections.map(s => s.name);
  const ld = names.indexOf('The Little Doxology');
  const canon = order.sections.map((s, i) => (s.canon ? i : -1)).filter(i => i >= 0);
  const odes = order.sections.filter(s => s.kind === 'ode').map(s => s.name);
  const quarters = [...new Set(canon.map(i => order.sections[i].canon.quarter))];
  const gospel = order.sections.flatMap(s => s.blocks.filter(b => b.id === 'gospel-text').map(() => s.name));
  const nightTitles = order.sections.flatMap(s => s.blocks).filter(b => /^(monday|tuesday|wednesday|thursday) night\b/i.test(b.text))
    .map(b => b.text.split(' ')[0].toLowerCase());
  return { ld, canonFrom: canon[0], canonTo: canon[canon.length - 1], after: names[canon[canon.length - 1] + 1],
    odes, quarters, gospel, nightTitles, reading: order.scripture.readings.map(r => `${r.book} ${r.ref}`) };
}

async function main() {
  const year = Number(opt('--year'));
  if (!year) { console.error('compline-check: pass --year YYYY'); return 2; }
  const ydir = path.join(corpusDir(), String(year));
  if (!fs.existsSync(ydir)) { console.error(`compline-check: no ${ydir}`); return 2; }
  const C = require(path.join(ROOT, 'scripts', 'lib', 'antiochian-compline.js'));
  const { toPropers } = require(path.join(ROOT, 'scripts', 'antiochian-convert.js'));
  const bilingual = argv.includes('--bilingual');
  // corpus-run's own rule for which files are quarters (kindOf), and the edition asked for.
  const { kindOf } = require('./corpus-run');
  const quarters = fs.readdirSync(ydir).filter(n => kindOf(n) === 'COMPLINE'
    && /(^|[\s_-])Bilingual([\s_-]|$)/i.test(n) === bilingual).sort();
  if (!quarters.length) { console.error('compline-check: no quarter of the Great Canon in that folder'); return 2; }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl095-'));
  const store = path.join(tmp, 'store');
  let bad = 0;
  const fail = (msg) => { bad++; console.log(`  FAIL ${msg}`); };
  try {
    console.log(`## compline-check ${year}${bilingual ? ' (bilingual quarters)' : ''}\n`);
    const dates = [];
    for (const q of quarters) {
      const file = path.join(ydir, q);
      const svc = C.serviceFileBeside(file);
      if (!svc) { fail(`${q}: no service file beside it`); continue; }
      const order = toPropers(fs.readFileSync(file), q, { year, service: { rtf: fs.readFileSync(svc), name: path.basename(svc) } });
      const p = positions(order);
      console.log(`- ${q} → ${order.date} (${order.night}): Little Doxology = section ${p.ld + 1}; canon = sections ${p.canonFrom + 1}-${p.canonTo + 1}, quarter ${p.quarters.join(',')}; ode sections ${p.odes.length} (${p.odes.join(', ')}); then "${p.after}"; Gospel x${p.gospel.length} in "${p.gospel.join('", "')}" = ${p.reading.join('; ')}; night headings: ${p.nightTitles.join(', ')}`);
      // The position rules: the converter's own (contract-tested, GL-095 GC-4).
      C.checkGreatCompline(order).forEach(fail);
      const out = path.join(store, 'antiochian', 'order', 'greatCompline', `${order.date}.json`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(order));
      dates.push(order.date);
    }

    // The route and the day list, in process, against the temporary store
    // (nothing to serve when no night converted: the FAIL lines say why).
    if (dates.length) await served(dates, store, fail);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(bad ? `\n${bad} check(s) FAILED` : '\nall checks hold');
  return bad ? 1 : 0;
}

/** /api/order/greatCompline on each date, for antiochian, oca and Tyler; the week's day list. */
async function served(dates, store, fail) {
  Object.assign(process.env, { JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: 'antiochian' });
  const lib = require(path.join(ROOT, 'server-lib'));
  const ctx = lib.boot();
  const get = (url) => new Promise((resolve, reject) => {
    let status = 0; const chunks = [];
    const res = { setHeader() {}, getHeader() {}, writeHead(s) { status = s; }, write(c) { chunks.push(String(c)); }, on() {}, once() {},
      end(b = '') { chunks.push(String(b)); let json = null; try { json = JSON.parse(chunks.join('')); } catch (_) {} resolve({ status, json }); } };
    try { lib.dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
  });
  console.log('\nroute /api/order/greatCompline:');
  for (const d of dates) {
    const r = await get(`/api/order/greatCompline?date=${d}&translation=antiochian`);
    const got = { status: r.status, stillOca: r.json.jurisdictionOrder?.stillOca.length,
      flagged: r.json.blocks?.filter(b => b.stillOca).length, from: r.json.jurisdictionOrder?.status ?? r.json.status };
    console.log(`- ${d} antiochian: ${got.status} (${r.json.blocks?.length ?? 0} blocks, stillOca ${got.stillOca}, blocks flagged ${got.flagged}, ${got.from})`);
    const want = { status: 200, stillOca: 0, flagged: 0, from: 'store' };
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${d}: not served clean`);
    for (const t of ['oca', 'st-john-damascus-tyler']) {
      const o = await get(`/api/order/greatCompline?date=${d}&translation=${t}`);
      const other = `${o.status} ${o.json.status}`;
      if (other !== '404 other-jurisdiction') fail(`${d} ${t}: ${other}`);
    }
  }
  console.log('- oca, st-john-damascus-tyler: asked on every night (a FAIL line above if any was not 404 other-jurisdiction)');
  const from = dates[0];
  const to = new Date(Date.parse(`${from}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
  const days = await get(`/api/days?from=${from}&to=${to}&translation=antiochian`);
  console.log('\nday list (antiochian), Great Compline offered:');
  for (const d of days.json) {
    const offered = `${d.services.greatCompline} ${(d.orderServices ?? []).some(x => x.key === 'greatCompline')}`;
    const want = dates.includes(d.date) ? 'true true' : 'false false';
    console.log(`- ${d.date}: ${offered === 'true true' ? 'yes' : 'no'}`);
    if (offered !== want) fail(`${d.date}: listed / offered ${offered}`);
  }
}

main().then(c => { process.exitCode = c; }, (err) => { console.error(`compline-check: ${err.message}`); process.exitCode = 2; });
