#!/usr/bin/env node
'use strict';
/**
 * Source-address coverage (GL-134): for each date × service, every variable
 * block (test/_shared/src-resolve.js isVariableBlock) must carry `src`, and
 * `src` must resolve back to the block's text.
 *
 *   node scripts/src-coverage.js [--base <url>, default devBaseUrl()] \
 *     --dates 2026-12-20,2026-12-25 [--services vespers,matins,vigil,liturgy]
 *     [--translation <id>] [--verbose]
 *
 * Prints, per service, the variable blocks with no `src` (MISSING) and those
 * whose `src` names another text (MISMATCH), grouped by section. Exit 1 if any.
 */
const path = require('path');
const { devBaseUrl } = require('../test/_shared/port-offset.js'); // :3000 + this checkout's port offset
const { resolveSrc, matchesSource, isVariableBlock, norm } = require(path.join(__dirname, '..', 'test', '_shared', 'src-resolve.js'));

const ENDPOINTS = { vespers: '/api/service', vigil: '/api/vigil', matins: '/api/matins', liturgy: '/api/liturgy' };
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const base = opt('--base', devBaseUrl());
const dates = opt('--dates', '').split(',').filter(Boolean);
const services = opt('--services', 'vespers,matins,vigil,liturgy').split(',');
const translation = opt('--translation', null);
const verbose = args.includes('--verbose');

(async () => {
  let bad = 0, total = 0;
  const groups = new Map();
  for (const d of dates) for (const s of services) {
    const res = await fetch(`${base}${ENDPOINTS[s]}?date=${d}${translation ? `&translation=${translation}` : ''}`);
    if (!res.ok) continue;
    const j = await res.json();
    for (const b of j.blocks || []) {
      // Every variable block needs a src; every block that has one (variable
      // or not, e.g. a canon's psalm verse) must resolve to its text.
      if (!isVariableBlock(b) && !b.src) continue;
      total++;
      let kind = null;
      if (!b.src) kind = 'MISSING';
      else {
        const t = resolveSrc(b.src);
        if (t === undefined) kind = 'UNRESOLVED';
        else if (!matchesSource(b.text, t)) kind = 'MISMATCH';
      }
      if (!kind) continue;
      bad++;
      const k = `${kind} ${s} | ${b.section} | ${b.id.replace(/\d+/g, 'N')} | source=${b.source || '-'}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(`${d} ${b.id}: ${norm(b.text).slice(0, 70)}${b.src ? ' ' + JSON.stringify(b.src) : ''}`);
    }
  }
  for (const [k, v] of [...groups].sort()) {
    console.log(`${v.length}\t${k}`);
    for (const x of v.slice(0, verbose ? 50 : 2)) console.log(`\t\t${x}`);
  }
  console.log(`${bad}/${total} blocks (variable, or carrying src) without a resolving src`);
  process.exit(bad ? 1 : 0);
})();
