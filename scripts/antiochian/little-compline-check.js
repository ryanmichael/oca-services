#!/usr/bin/env node
'use strict';

/**
 * little-compline-check: the Little Compline order files (GL-096) from the
 * REAL Guide files, checked by position and served end to end. Prints names,
 * counts and statuses only, never a text (projects/antiochian-liturgy/CLAUDE.md).
 *
 *   node scripts/antiochian/little-compline-check.js --year 2026 [--bilingual] [--dir <guide-raw>]
 *
 * For each Little Compline file in <guide-raw>/<year>/ (the English ones;
 * --bilingual for the "Bilingual …" editions), for each evening it serves
 * (the Akathist file of Fridays 1-4: four):
 *   1. converts it IN MEMORY (this checkout's converter);
 *   2. reports by position: the shape (each stasis "S<n>" and canon ode
 *      "O<n>" in section order), the stases' stanza counts, the canon
 *      headings, the Life of St Mary's two parts (5th week), the Gospel (its
 *      section and reference) and what the Guide's rubrics chose;
 *   3. writes the file to a TEMPORARY store, boots the server in process and
 *      asks /api/order/littleCompline?translation=antiochian (status,
 *      stillOca) on each evening, oca and Tyler (404 other-jurisdiction), and
 *      the day list from the first evening to the day after the last: offered
 *      on exactly the evenings converted (never on the Saturday after).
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
const SVC = 'littleCompline';

function corpusDir() {
  if (opt('--dir')) return path.resolve(opt('--dir'));
  if (process.env.ANTIOCHIAN_GUIDE_RAW) return path.resolve(process.env.ANTIOCHIAN_GUIDE_RAW);
  const common = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
  return path.join(path.dirname(common), 'local-sources', 'antiochian', 'guide-raw');
}

/** By position: what the order holds where. Names and counts only. */
function positions(order, LC) {
  const secs = order.sections;
  const stanzas = order.stases.map(n => `${n}:${secs.filter(s => s.stasis === n && s.kind === 'stanza').length}`);
  const canonHeads = secs.map((s, i) => (s.kind === 'canonTitle' ? i + 1 : null)).filter(Boolean);
  const life = secs.map((s, i) => (s.life ? `part ${s.life} = section ${i + 1}` : null)).filter(Boolean);
  const gospel = secs.flatMap(s => s.blocks.filter(b => b.label === 'King James Version').map(() => s.name));
  return { shape: LC.shapeOf(order), stanzas, canonHeads, life, gospel,
    reading: order.scripture.readings.map(r => `${r.book} ${r.ref}`), chose: order.choices.map(c => `${c.kept} ("${c.section}")`) };
}

async function main() {
  const year = Number(opt('--year'));
  if (!year) { console.error('little-compline-check: pass --year YYYY'); return 2; }
  const ydir = path.join(corpusDir(), String(year));
  if (!fs.existsSync(ydir)) { console.error(`little-compline-check: no ${ydir}`); return 2; }
  const LC = require(path.join(ROOT, 'scripts', 'lib', 'antiochian-little-compline.js'));
  const { toPropers } = require(path.join(ROOT, 'scripts', 'antiochian-convert.js'));
  const bilingual = argv.includes('--bilingual');
  // corpus-run's own rule for which files are Little Compline (kindOf), and the edition asked for.
  const { kindOf } = require('./corpus-run');
  const files = fs.readdirSync(ydir).filter(n => kindOf(n) === 'LCOMPLINE'
    && /(^|[\s_-])Bilingual([\s_-]|$)/i.test(n) === bilingual).sort();
  if (!files.length) { console.error('little-compline-check: no Little Compline file in that folder'); return 2; }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl096-'));
  const store = path.join(tmp, 'store');
  let bad = 0;
  const fail = (msg) => { bad++; console.log(`  FAIL ${msg}`); };
  try {
    console.log(`## little-compline-check ${year}${bilingual ? ' (bilingual editions)' : ''}\n`);
    const dates = [];
    for (const f of files) {
      for (const run of LC.runsFor(f)) {
        const order = toPropers(fs.readFileSync(path.join(ydir, f)), f, { year, ...run });
        const p = positions(order, LC);
        const e = order.evening;
        console.log(`- ${f}${run.friday ? ` (Friday ${run.friday})` : ''} → ${order.date} (${e.kind}${e.friday ? ` Friday ${e.friday}` : ''}${e.day ? ` ${e.day}` : ''}): `
          + `shape "${p.shape}"; stanzas per stasis ${p.stanzas.join(', ') || 'none'}; canon heading(s) at section ${p.canonHeads.join(', ')}; `
          + `${p.life.length ? `the Life ${p.life.join(', ')}; ` : ''}Gospel x${p.gospel.length}${p.gospel.length ? ` in "${p.gospel.join('", "')}" = ${p.reading.join('; ')}` : ''}; `
          + `chose ${p.chose.join(', ') || 'nothing'}; ${order.sections.length} sections`);
        // The position rules: the converter's own (contract-tested, GL-096 LC-4).
        LC.checkLittleCompline(order).forEach(fail);
        if (dates.includes(order.date)) fail(`${order.date}: two files for one evening`);
        const out = path.join(store, 'antiochian', 'order', SVC, `${order.date}.json`);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, JSON.stringify(order));
        dates.push(order.date);
      }
    }
    // (Every file converted, or the run stopped: there are dates to serve.)
    await served(dates.sort(), store, fail);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(bad ? `\n${bad} check(s) FAILED` : '\nall checks hold');
  return bad ? 1 : 0;
}

/** /api/order/littleCompline on each date, for antiochian, oca and Tyler; the day list over the span. */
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
  console.log(`\nroute /api/order/${SVC}:`);
  for (const d of dates) {
    const r = await get(`/api/order/${SVC}?date=${d}&translation=antiochian`);
    const got = { status: r.status, stillOca: r.json.jurisdictionOrder?.stillOca.length,
      flagged: r.json.blocks?.filter(b => b.stillOca).length, from: r.json.jurisdictionOrder?.status ?? r.json.status };
    console.log(`- ${d} antiochian: ${got.status} (${r.json.blocks?.length ?? 0} blocks, stillOca ${got.stillOca}, blocks flagged ${got.flagged}, ${got.from})`);
    if (JSON.stringify(got) !== JSON.stringify({ status: 200, stillOca: 0, flagged: 0, from: 'store' })) fail(`${d}: not served clean`);
    for (const t of ['oca', 'st-john-damascus-tyler']) {
      const o = await get(`/api/order/${SVC}?date=${d}&translation=${t}`);
      if (`${o.status} ${o.json.status}` !== '404 other-jurisdiction') fail(`${d} ${t}: ${o.status} ${o.json.status}`);
    }
  }
  console.log('- oca, st-john-damascus-tyler: asked on every evening (a FAIL line above if any was not 404 other-jurisdiction)');
  const to = new Date(Date.parse(`${dates[dates.length - 1]}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const days = await get(`/api/days?from=${dates[0]}&to=${to}&translation=antiochian`);
  const offered = days.json.filter(d => d.services[SVC]).map(d => d.date);
  const named = days.json.filter(d => (d.orderServices ?? []).some(x => x.key === SVC)).map(d => d.date);
  console.log(`\nday list (antiochian) ${dates[0]}..${to}: offered on ${offered.join(', ')}`);
  if (offered.join() !== dates.join()) fail('the day list does not offer it on exactly the converted evenings');
  if (named.join() !== dates.join()) fail('orderServices does not name it on exactly the converted evenings');
  const saturdays = days.json.filter(d => new Date(`${d.date}T12:00:00Z`).getUTCDay() === 6).map(d => d.date);
  console.log(`- Saturdays in the span (never offered): ${saturdays.filter(d => !offered.includes(d)).length}/${saturdays.length}`);
}

main().then(c => { process.exitCode = c; }, (err) => { console.error(`little-compline-check: ${err.message}`); process.exitCode = 2; });
