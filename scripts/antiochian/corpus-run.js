#!/usr/bin/env node
'use strict';

/**
 * corpus-run: run THIS checkout's Antiochian converter over the REAL Guide files.
 *
 *   node scripts/antiochian/corpus-run.js                    # every kind, every year
 *   node scripts/antiochian/corpus-run.js --kind VESP        # READ | VESP | ORTHROS | LITART | LITIA
 *   node scripts/antiochian/corpus-run.js --kind READ --year 2026 --show 5
 *   node scripts/antiochian/corpus-run.js --dir <guide-raw>  # default: see "Where" below
 *
 * WHY. The Vespers and Orthros converters (GL-074, GL-080) passed every
 * synthetic fixture and converted 0 of 97 and 0 of 100 real Saturday and Sunday
 * files at review; GL-060 converted 23 of 57. Each was a send-back and the
 * longest review loops of the week (about 47 h). An agent in a worktree could
 * not see the real files: they are licensed, git-ignored, and live only in the
 * main checkout. This script lets it measure the real corpus before handoff.
 *
 * Where: --dir, else $ANTIOCHIAN_GUIDE_RAW, else the MAIN checkout's
 * local-sources/antiochian/guide-raw (found through git's common dir, so it
 * works from any worktree). The corpus is only READ.
 *
 * NOTHING LICENSED LEAVES THE CORPUS. The converter runs in memory; no output
 * file is written, and this prints only file names, counts, sections covered,
 * and the converter's own error messages (which name a heading or a part,
 * never text). Do not paste converted text anywhere: not in tests, fixtures,
 * commits, handoffs or comments (projects/antiochian-liturgy/CLAUDE.md).
 *
 * Exit: 0 every file converted and passed antiochian-check, 1 some did not,
 * 2 usage error or no corpus.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const KINDS = ['READ', 'VESP', 'ORTHROS', 'LITART', 'LITIA'];

function die(msg, code = 2) { console.error(`corpus-run: ${msg}`); process.exit(code); }

function corpusDir() {
  if (opt('--dir')) return path.resolve(opt('--dir'));
  if (process.env.ANTIOCHIAN_GUIDE_RAW) return path.resolve(process.env.ANTIOCHIAN_GUIDE_RAW);
  const common = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
  return path.join(path.dirname(common), 'local-sources', 'antiochian', 'guide-raw');
}

/** The kind a Guide file name declares, or null (PDFs, music, unknown). */
function kindOf(name) {
  if (!/\.rtf$/i.test(name)) return null;
  const base = name.replace(/\.rtf$/i, '');
  if (/\bORTHROS\b/i.test(base)) return 'ORTHROS';
  if (/\bLITART\b/i.test(base)) return 'LITART';
  if (/\bLITIA\b/i.test(base)) return 'LITIA';
  if (/\bVESP(ERS)?\b/i.test(base)) return 'VESP';
  if (/\bREAD\b/i.test(base)) return 'READ';
  return null;
}

/** A converter error with dates, numbers and file names folded, so like failures group. */
const reasonKey = msg => msg
  .replace(/"[^"]*"/g, '"…"')
  .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '<date>')
  .replace(/\/[^\s;:]+\.(json|rtf)/g, '<file>')
  .replace(/\b\d+\b/g, 'N')
  .slice(0, 160);

function main() {
  const dir = corpusDir();
  if (!fs.existsSync(dir)) die(`no Guide corpus at ${dir} (set --dir or ANTIOCHIAN_GUIDE_RAW). The main checkout holds it in local-sources/antiochian/guide-raw/<year>/.`);
  const want = (opt('--kind', 'all') || 'all').toUpperCase();
  if (want !== 'ALL' && !KINDS.includes(want)) die(`--kind must be one of ${KINDS.join(', ')} or all`);
  const years = opt('--year') ? [opt('--year')] : fs.readdirSync(dir).filter(y => /^\d{4}$/.test(y)).sort();
  const show = Number(opt('--show', 3));

  // THIS checkout's converter (the branch under test), not the main checkout's.
  const { toPropers, provenance } = require(path.join(ROOT, 'scripts', 'antiochian-convert.js'));
  const { checkPropers } = require(path.join(ROOT, 'scripts', 'antiochian-check.js'));

  const tally = new Map(); // `${kind} ${lang}` -> { ok, fail }
  const reasons = new Map(); // `${kind}: ${reasonKey}` -> { first, files }
  const undated = []; // named feast files (no date in the name): need --date, not a converter defect
  let total = 0;
  for (const year of years) {
    const ydir = path.join(dir, year);
    if (!fs.existsSync(ydir)) continue;
    for (const name of fs.readdirSync(ydir).sort()) {
      const kind = kindOf(name);
      if (!kind || (want !== 'ALL' && kind !== want)) continue;
      total++;
      const lang = /\bBilingual\b/i.test(name) ? 'bilingual' : 'english';
      const key = `${kind} ${lang}`;
      if (!tally.has(key)) tally.set(key, { ok: 0, fail: 0 });
      const file = path.join(ydir, name);
      try {
        const record = provenance(file, { noProvenance: !fs.existsSync(`${file}.headers`) && !fs.existsSync(`${file}.meta.json`) });
        const propers = toPropers(fs.readFileSync(file), name, { year: Number(year), input: record });
        const check = checkPropers(propers);
        if (check.errors.length) throw new Error(`antiochian-check: ${check.errors.join('; ')}`);
        tally.get(key).ok++;
      } catch (err) {
        const msg = String(err.message || err);
        if (/carries no date: pass --date/.test(msg)) { undated.push(`${year}/${name}`); total--; continue; }
        tally.get(key).fail++;
        const r = `${kind}: ${reasonKey(msg)}`;
        if (!reasons.has(r)) reasons.set(r, { first: msg, files: [] });
        reasons.get(r).files.push(`${year}/${name}`);
      }
    }
  }
  if (!total) die(`no ${want === 'ALL' ? '' : `${want} `}RTF files under ${dir} for ${years.join(', ') || 'any year'}.`);

  console.log(`corpus: ${dir} (${years.join(', ')})`);
  const byKind = new Map();
  for (const [key, t] of [...tally].sort()) {
    const [kind, lang] = key.split(' ');
    if (!byKind.has(kind)) byKind.set(kind, { ok: 0, n: 0, parts: [] });
    const k = byKind.get(kind);
    k.ok += t.ok; k.n += t.ok + t.fail; k.parts.push(`${lang} ${t.ok}/${t.ok + t.fail}`);
  }
  console.log('\n## corpus-run (paste into the handoff)\n');
  for (const [kind, k] of byKind) console.log(`- ${kind}: ${k.ok}/${k.n} converted and checked (${k.parts.join(', ')})`);
  if (undated.length) console.log(`- not run: ${undated.length} named feast file(s) with no date in the name (the converter needs --date for those)`);
  const failed = [...reasons].sort((a, b) => b[1].files.length - a[1].files.length);
  if (failed.length) {
    console.log('\nFailures, grouped by the converter\'s message (headings and parts only):');
    for (const [r, { first, files }] of failed) {
      console.log(`- ${files.length} x ${r}`);
      console.log(`    e.g. ${first.slice(0, 200)}`);
      for (const f of files.slice(0, show)) console.log(`    ${f}`);
    }
  }
  return failed.length ? 1 : 0;
}

try { process.exitCode = main(); } catch (err) { console.error(`corpus-run: ${err.stack || err}`); process.exitCode = 2; }
