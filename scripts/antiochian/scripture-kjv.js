#!/usr/bin/env node
'use strict';

/**
 * scripture-kjv: put the King James Version into propers files converted
 * before GL-152 (2026-12-22), whose readings still hold the Guide's own words
 * (the Gospel is the RSV, which we may not publish).
 *
 *   node scripts/antiochian/scripture-kjv.js <root> [...]           # dry run
 *   node scripts/antiochian/scripture-kjv.js <root> [...] --write   # rewrite
 *
 * <root> is a propers store: local-sources/ in a checkout, or the deployed
 * $JURISDICTION_PROPERS_DIR. Every `<root>/<jurisdiction>/{liturgy,matins}/
 * *.json` is read; in each reading section (Epistle Reading, Gospel Reading,
 * Matins Gospel) the block holding the words gets the KJV's words for the
 * section's own reference and title (scripts/lib/kjv.js rewriteReadings).
 * Only that block changes: hand-added antiphons and the rest stay as they are,
 * which re-running the converter (--force) would not promise.
 *
 * A reading that cannot be resolved leaves its file UNWRITTEN and exits 1:
 * fix the reference by hand, or delete the file. It never keeps the Guide's
 * words as a fallback.
 *
 * Prints file names, sections, references and verse counts: never text.
 */

const fs = require('node:fs');
const path = require('node:path');
const { rewriteReadings } = require('../lib/kjv');

const SERVICES = ['liturgy', 'matins'];

function filesUnder(root) {
  const out = [];
  if (!fs.existsSync(root)) throw new Error(`no such directory: ${root}`);
  for (const jur of fs.readdirSync(root)) {
    for (const service of SERVICES) {
      const dir = path.join(root, jur, service);
      if (!fs.existsSync(dir)) continue;
      for (const name of fs.readdirSync(dir).filter(n => /^\d{4}-\d{2}-\d{2}(\.[\w.-]+)?\.json$/.test(n)).sort()) {
        out.push(path.join(dir, name));
      }
    }
  }
  return out;
}

function main(argv) {
  const write = argv.includes('--write');
  const roots = argv.filter(a => !a.startsWith('--'));
  if (!roots.length) {
    console.error('usage: node scripts/antiochian/scripture-kjv.js <propers root> [...] [--write]');
    return 2;
  }
  let failed = 0, changed = 0, seen = 0;
  for (const root of roots) {
    for (const file of filesUnder(path.resolve(root))) {
      seen++;
      const rel = path.relative(path.resolve(root), file);
      let propers;
      try { propers = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {
        console.log(`FAIL ${rel}: not JSON`); failed++; continue;
      }
      const { readings, errors } = rewriteReadings(propers);
      if (errors.length) {
        failed++;
        console.log(`FAIL ${rel}: ${errors.join('; ')} (not written)`);
        continue;
      }
      if (!readings.length) { console.log(`  -- ${rel}: no reading text of its own`); continue; }
      const what = readings.map(r => `${r.section} ${r.book} ${r.ref} (${r.verses} v.)`).join(', ');
      if (write) {
        fs.writeFileSync(file, JSON.stringify(propers, null, 2) + '\n');
        changed++;
        console.log(`  KJV ${rel}: ${what}`);
      } else {
        console.log(`  would ${rel}: ${what}`);
      }
    }
  }
  console.log(`${seen} file(s); ${write ? `${changed} rewritten` : 'dry run (--write to rewrite)'}; ${failed} failed`);
  return failed ? 1 : 0;
}

try { process.exitCode = main(process.argv.slice(2)); }
catch (err) { console.error(`scripture-kjv: ${err.message}`); process.exitCode = 2; }
