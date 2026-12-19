#!/usr/bin/env node
'use strict';
/**
 * Whole-year render snapshot with block source addresses (`src`) stripped
 * (GL-134). `src` is metadata only: a render with it removed must be
 * byte-identical to the render before `src` existed.
 *
 *   node scripts/src-strip-snapshot.js --base http://localhost:3800 \
 *     --from 2026-01-01 --to 2027-12-31 --out /tmp/snap-after
 *   node scripts/src-strip-snapshot.js --compare /tmp/snap-before /tmp/snap-after
 *
 * Renders every date × service (vespers /api/service, matins, vigil, liturgy)
 * × translation (base, st-john-damascus-tyler), deletes every `src` key at any
 * depth, and writes the exact response body (status + JSON) per render to
 * <out>/<translation>/<service>/<date>.json. `--compare` reports every render
 * whose bytes differ or that only one side has. Exit 1 on any difference.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ENDPOINTS = { vespers: '/api/service', vigil: '/api/vigil', matins: '/api/matins', liturgy: '/api/liturgy' };
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };

function stripSrc(v) {
  if (Array.isArray(v)) return v.map(stripSrc);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) if (k !== 'src') o[k] = stripSrc(x);
    return o;
  }
  return v;
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

if (args[0] === '--compare') {
  const [a, b] = [args[1], args[2]];
  const rel = (root) => new Set(walk(root).map(p => path.relative(root, p)));
  const A = rel(a), B = rel(b);
  let diff = 0;
  for (const f of new Set([...A, ...B])) {
    if (!A.has(f) || !B.has(f)) { console.log(`ONLY ${A.has(f) ? 'before' : 'after'}: ${f}`); diff++; continue; }
    const x = fs.readFileSync(path.join(a, f)), y = fs.readFileSync(path.join(b, f));
    if (!x.equals(y)) { console.log(`DIFFERS: ${f}`); diff++; }
  }
  console.log(`${A.size} before, ${B.size} after, ${diff} differ`);
  process.exit(diff ? 1 : 0);
}

const base = opt('--base');
const from = opt('--from');
const to = opt('--to', from);
const out = opt('--out');
const services = opt('--services', 'vespers,matins,vigil,liturgy').split(',');
const translations = opt('--translations', 'base,st-john-damascus-tyler').split(',');
const concurrency = Number(opt('--concurrency', '6'));
if (!base || !from || !out) { console.error('usage: --base <url> --from YYYY-MM-DD [--to ...] --out <dir>'); process.exit(2); }

const dates = [];
for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += 86400000) {
  dates.push(new Date(t).toISOString().slice(0, 10));
}
const jobs = [];
for (const d of dates) for (const s of services) for (const t of translations) jobs.push({ d, s, t });

async function run({ d, s, t }) {
  const url = `${base}${ENDPOINTS[s]}?date=${d}${t === 'base' ? '' : `&translation=${t}`}`;
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  const body = await res.text();
  let payload;
  try { payload = JSON.stringify(stripSrc(JSON.parse(body))); } catch (_) { payload = body; }
  const file = path.join(out, t, s, `${d}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${res.status}\n${payload}`);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

(async () => {
  let i = 0, done = 0;
  const started = Date.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (i < jobs.length) {
      const j = jobs[i++];
      try { await run(j); } catch (e) { console.error(`${j.d} ${j.s} ${j.t}: ${e.message}`); process.exitCode = 1; }
      if (++done % 500 === 0) console.error(`${done}/${jobs.length} (${Math.round((Date.now() - started) / 1000)}s)`);
    }
  }));
  console.log(`${jobs.length} renders written to ${out}`);
})();
