#!/usr/bin/env node
'use strict';
/**
 * Diff rendered services between two running servers, block by block.
 *
 *   node .claude/skills/agent-review/render-diff.js \
 *     --before http://localhost:5101 --after http://localhost:5102 \
 *     --from 2026-01-01 --to 2027-12-31 \
 *     [--services vespers,vigil] [--translations base,st-john-damascus-tyler] \
 *     [--fields label,text,type,tone,source,speaker] [--concurrency 8] [--json]
 *
 *   --dates 2027-02-03,2027-02-04   render exactly these dates instead of --from..--to
 *
 * For every date × service × translation it fetches both servers' JSON,
 * matches blocks by id (falling back to position for repeated ids), and
 * reports every block whose chosen fields differ, plus blocks only one side
 * has. Use `--fields label` for a headings-only diff.
 *
 * Read-only: it only sends GET requests. Exit 0 always; read the summary.
 * Services map to endpoints: vespers /api/service, vigil /api/vigil,
 * matins /api/matins, liturgy /api/liturgy.
 */
const ENDPOINTS = { vespers: '/api/service', vigil: '/api/vigil', matins: '/api/matins', liturgy: '/api/liturgy' };

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const before = opt('--before');
const after = opt('--after');
const dateList = (opt('--dates', '') || '').split(',').map(s => s.trim()).filter(Boolean);
const from = opt('--from', dateList[0]);
const to = opt('--to', from);
const services = opt('--services', 'vespers').split(',').map(s => s.trim()).filter(Boolean);
const translations = opt('--translations', 'base,st-john-damascus-tyler').split(',').map(s => s.trim()).filter(Boolean);
const fields = opt('--fields', 'label,text,type,tone,source,speaker').split(',').map(s => s.trim()).filter(Boolean);
const concurrency = Number(opt('--concurrency', '8'));
const asJson = args.includes('--json');

if (!before || !after || (!from && !dateList.length)) {
  console.error('usage: render-diff.js --before <url> --after <url> --from YYYY-MM-DD [--to YYYY-MM-DD] ' +
    '[--services vespers,vigil,matins,liturgy] [--translations base,<id>] [--fields label,...] [--json]');
  process.exit(2);
}
for (const s of services) if (!ENDPOINTS[s]) { console.error(`unknown service ${s}`); process.exit(2); }

function dates(a, b) {
  const out = [];
  for (let t = Date.parse(a + 'T00:00:00Z'); t <= Date.parse(b + 'T00:00:00Z'); t += 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

async function fetchBlocks(base, path) {
  try {
    const res = await fetch(base + path, { headers: { accept: 'application/json' } });
    if (!res.ok) return { error: `HTTP ${res.status}` };
    const json = await res.json();
    return { blocks: Array.isArray(json.blocks) ? json.blocks : [] };
  } catch (e) {
    return { error: e.message };
  }
}

const norm = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v ?? null);

function keyed(blocks) {
  const seen = new Map();
  return blocks.map(b => {
    const n = (seen.get(b.id) || 0) + 1;
    seen.set(b.id, n);
    return [`${b.id}#${n}`, b];
  });
}

function diffBlocks(a, b) {
  const A = new Map(keyed(a));
  const B = new Map(keyed(b));
  const changes = [];
  for (const [k, ba] of A) {
    const bb = B.get(k);
    if (!bb) { changes.push({ block: k, kind: 'removed', before: pick(ba) }); continue; }
    const diffs = {};
    for (const f of fields) {
      if (JSON.stringify(norm(ba[f])) !== JSON.stringify(norm(bb[f]))) diffs[f] = [norm(ba[f]), norm(bb[f])];
    }
    if (Object.keys(diffs).length) changes.push({ block: k, kind: 'changed', section: bb.section, diffs });
  }
  for (const [k, bb] of B) if (!A.has(k)) changes.push({ block: k, kind: 'added', after: pick(bb) });
  return changes;
}

function pick(b) {
  const o = { section: b.section };
  for (const f of fields) o[f] = norm(b[f]);
  return o;
}

async function main() {
  const jobs = [];
  for (const d of (dateList.length ? dateList : dates(from, to))) for (const s of services) for (const t of translations) jobs.push({ d, s, t });
  const results = [];
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const job = jobs[next++];
      const q = `?date=${job.d}` + (job.t === 'base' ? '' : `&translation=${encodeURIComponent(job.t)}`);
      const path = ENDPOINTS[job.s] + q;
      const [ra, rb] = await Promise.all([fetchBlocks(before, path), fetchBlocks(after, path)]);
      let changes = [];
      if (ra.error || rb.error) {
        if (ra.error !== rb.error) changes = [{ block: '-', kind: 'error', before: ra.error || 'ok', after: rb.error || 'ok' }];
      } else {
        changes = diffBlocks(ra.blocks, rb.blocks);
      }
      results.push({ ...job, path, changes, errorBoth: !!(ra.error && rb.error && ra.error === rb.error) ? ra.error : null });
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  results.sort((x, y) => (x.d.localeCompare(y.d)) || x.s.localeCompare(y.s) || x.t.localeCompare(y.t));

  const changed = results.filter(r => r.changes.length);
  const blocks = changed.reduce((n, r) => n + r.changes.length, 0);
  const bothErr = results.filter(r => r.errorBoth);
  const summary = {
    before, after, from, to, services, translations, fields,
    renders: results.length, rendersChanged: changed.length, blocksChanged: blocks,
    datesChanged: [...new Set(changed.map(r => r.d))],
    erroredOnBothSides: bothErr.length,
  };
  if (asJson) {
    console.log(JSON.stringify({ summary, changed }, null, 2));
    return;
  }
  console.log(`${summary.renders} renders (${from}..${to} × ${services.join(',')} × ${translations.join(',')}), ` +
    `fields ${fields.join(',')}`);
  console.log(`${summary.rendersChanged} renders changed, ${blocks} blocks, on ${summary.datesChanged.length} date(s): ` +
    (summary.datesChanged.join(', ') || 'none'));
  if (bothErr.length) console.log(`${bothErr.length} render(s) errored identically on both sides (not a change): ` +
    [...new Set(bothErr.map(r => `${r.s} ${r.errorBoth}`))].slice(0, 5).join('; '));
  for (const r of changed) {
    console.log(`\n${r.d} ${r.s} ${r.t}  (${r.changes.length} block(s))  ${r.path}`);
    for (const c of r.changes.slice(0, 12)) {
      if (c.kind === 'changed') {
        const parts = Object.entries(c.diffs).map(([f, [a, b]]) =>
          `${f}: ${JSON.stringify(String(a ?? '').slice(0, 70))} → ${JSON.stringify(String(b ?? '').slice(0, 70))}`);
        console.log(`  ~ ${c.block} [${c.section}] ${parts.join(' | ')}`);
      } else if (c.kind === 'error') {
        console.log(`  ! ${c.before} → ${c.after}`);
      } else {
        const b = c.before || c.after;
        console.log(`  ${c.kind === 'added' ? '+' : '-'} ${c.block} [${b.section}] ${String(b.label ?? b.text ?? '').slice(0, 80)}`);
      }
    }
    if (r.changes.length > 12) console.log(`  … +${r.changes.length - 12} more`);
  }
}

main();
