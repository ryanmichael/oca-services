#!/usr/bin/env node
'use strict';

/**
 * corpus-unaddressed-scan: every hymn and verse with no source address in a
 * year of Antiochian renders, and how the corpus gate (GL-131) reads it.
 *
 *   node scripts/antiochian/corpus-unaddressed-scan.js [--year 2027] [--json]
 *
 * Renders Vespers (by its civil eve), Matins and the Liturgy for every date of
 * the year in process (fill-layers' renderer: base text, no store, no server)
 * and groups the hymn and verse blocks that carry no `src` by service,
 * section and id pattern (digits → N). For each group it prints:
 *   gate      'gap' (a variable slot the corpus must fill: jurisdiction-corpus.js
 *             isUnaddressedVariable) or 'invariable' (one of its INVARIABLE texts)
 *   varies    whether one block id sang different words on different dates
 *   n, first  how many blocks, and the first dates
 * It prints ids and counts only, never a text.
 *
 * Why: the gate counts an unaddressed hymn as a gap unless it is listed as
 * invariable. Re-run this after an assembler change: a group that VARIES but
 * reads 'invariable' is a hymn the list excuses wrongly.
 */

const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const args = process.argv.slice(2);
const year = Number(args[args.indexOf('--year') + 1]) || 2027;
const asJson = args.includes('--json');

async function main() {
  const fill = require('./fill-layers');
  const corpus = require(path.join(ROOT, 'server-lib', 'overlays', 'jurisdiction-corpus'));
  const render = fill.makeRenderer({ layer: 'antiochian' });
  const groups = new Map();
  const textsById = new Map();
  try {
    for (let t = Date.UTC(year, 0, 1, 12); new Date(t).getUTCFullYear() === year; t += 86400000) {
      const date = new Date(t).toISOString().slice(0, 10);
      for (const [service, route] of [['vespers', 'service'], ['matins', 'matins'], ['liturgy', 'liturgy']]) {
        const r = await render.get(`/api/${route}?date=${date}&translation=antiochian&format=json`);
        if (r.status !== 200) continue;
        for (const b of JSON.parse(r.body).blocks || []) {
          if (b.src || (b.type !== 'hymn' && b.type !== 'verse')) continue;
          const key = `${service}|${b.section}|${String(b.id).replace(/\d+/g, 'N')}`;
          if (!groups.has(key)) {
            groups.set(key, { service, section: b.section, id: String(b.id).replace(/\d+/g, 'N'),
                              gate: new Set(), n: 0, first: [], ids: new Set() });
          }
          const g = groups.get(key);
          g.gate.add(corpus.isUnaddressedVariable(b) ? 'gap' : 'invariable');
          g.n++;
          if (g.first.length < 4 && !g.first.includes(date)) g.first.push(date);
          g.ids.add(`${service}|${b.id}`);
          const k = `${service}|${b.id}`;
          if (!textsById.has(k)) textsById.set(k, new Set());
          textsById.get(k).add(String(b.text).replace(/\s+/g, ' ').trim());
        }
      }
    }
  } finally { render.dispose(); }
  const rows = [...groups.values()].map(g => ({
    service: g.service, section: g.section, id: g.id, gate: [...g.gate].sort().join('+'),
    varies: [...g.ids].some(k => textsById.get(k).size > 1), n: g.n, first: g.first,
  })).sort((a, b) => a.gate.localeCompare(b.gate) || a.service.localeCompare(b.service)
    || a.section.localeCompare(b.section) || a.id.localeCompare(b.id));
  if (asJson) { console.log(JSON.stringify(rows, null, 1)); return; }
  for (const r of rows) {
    console.log([r.gate.padEnd(10), r.varies ? 'varies' : 'same  ', r.service.padEnd(8), String(r.n).padStart(5),
                 `${r.section} :: ${r.id}`, r.first.join(',')].join('  '));
  }
}

main().catch((e) => { console.error(e); process.exit(2); });
