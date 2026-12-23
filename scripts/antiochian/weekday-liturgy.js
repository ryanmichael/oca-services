#!/usr/bin/env node
'use strict';

/**
 * weekday-liturgy: the Antiochian weekday Liturgy's daily antiphons and
 * weekday eisodikon, taken from the Guide archive into a PRIVATE template the
 * converter fills a weekday's file from (GL-086).
 *
 *   node scripts/antiochian/weekday-liturgy.js [--dir <guide-raw>] [--out <local-sources>] [--dry-run]
 *
 * WHY. On a weekday or Saturday with no feast antiphons the parish sings the
 * daily antiphons, psalm verses with refrains, and no Beatitudes
 * (projects/antiochian-liturgy/RESEARCH-all-services.md §3). A weekday saint's
 * Guide file prints only the Second Antiphon refrain, and names the weekday
 * eisodikon in a rubric without printing it in the newer files. The words are
 * printed in other files of the archive: the daily antiphons in full (Psalms
 * 91, 92 and 94: the Thanksgiving files), the eisodikon under "THE EISODIKON
 * (ENTRANCE HYMN) OF ORDINARY WEEKDAYS". This collects them once.
 *
 * WHAT. Read through the converter's own parser (scripts/antiochian-convert.js
 * `parseRead`), so a verse, refrain and doxology are what the converter makes
 * of them:
 *   antiphons   a file whose First, Second and Third Antiphons open with the
 *               daily psalms (91, 92, 94), all three; their items in order
 *   eisodikon   an entrance heading "… OF ORDINARY WEEKDAYS"; its items
 * The newest file that prints a part wins (its upload time, from the sidecar,
 * else the date in its name: scripts/antiochian/sunday-fixed-texts.js
 * `fileTime`). Every variant is reported by file name and count, never words.
 *
 * Where: --dir, else $ANTIOCHIAN_GUIDE_RAW, else the MAIN checkout's
 * local-sources/antiochian/guide-raw. --out, else THIS checkout's
 * local-sources/; the file is <out>/antiochian/templates/weekday-liturgy.json
 * (git-ignored; test/contracts/private-fixed-root.test.js fails if anything
 * under local-sources/ is tracked). The converter reads it from this checkout,
 * else the main checkout (antiochian-convert.js `weekdayTemplatePath`). The
 * server never reads it: what it serves is the day files the converter writes.
 *
 * NOTHING LICENSED IS PRINTED. Exit: 0 written (or --dry-run), 1 a part
 * printed in no file, 2 usage / no corpus.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { parseRead, WEEKDAY_TEMPLATE } = require(path.join(ROOT, 'scripts', 'antiochian-convert'));
const { fileTime, difference } = require('./sunday-fixed-texts');

// The daily antiphons' opening words, one per antiphon: Psalm 91:1, 92:1 and
// 94:1 (the Guide's words are "It is good to give praise unto the Lord", "The
// Lord is King", "Come, let us rejoice in the Lord"). All three must open
// their antiphon in the same file: Psalm 92 alone is a feast's antiphon too
// (the First Antiphon of 2026-03-01, the Third of Pentecost).
const DAILY = {
  1: /^It is good to give (?:praise|thanks)\b/i,
  2: /^The Lord (?:is King|reigneth)\b/i,
  3: /^(?:O )?Come,? let us rejoice\b/i,
};
const WEEKDAY_EISODIKON = /\bORDINARY WEEKDAYS?\b/;

/** A READ file of the Guide (English or bilingual). */
const isReadFile = (name) => /\.rtf$/i.test(name) && /(^|[\s_-])(READ|Variables)([\s_-]|$)/i.test(name.replace(/\.rtf$/i, ''));

/** An item as the template keeps it: the converter's fields, not its parse state. */
const keepItem = (it) => {
  const out = { type: it.type, text: it.text };
  for (const k of ['n', 'variable', 'repeat', 'label', 'speaker']) if (it[k] != null) out[k] = it[k];
  return out;
};

/** What one file prints: { antiphons?: {1,2,3}, eisodikon?: {heading, tone, items, …} }. */
function partsOf(buf) {
  const d = parseRead(buf);
  const out = {};
  const ant = [1, 2, 3].map(n => d.groups.find(g => g.kind === 'antiphon' && g.n === n));
  const opens = (g, n) => g && g.items[0]?.type === 'verse' && DAILY[n].test(g.items[0].text);
  if (ant.every((g, i) => opens(g, i + 1))) {
    out.antiphons = { 1: ant[0].items.map(keepItem), 2: ant[1].items.map(keepItem), 3: ant[2].items.map(keepItem) };
  }
  const e = d.groups.find(g => g.kind === 'entrance' && WEEKDAY_EISODIKON.test(g.heading));
  if (e && e.items.some(it => it.type === 'hymn')) {
    out.eisodikon = { heading: e.heading, tone: e.tone, ...(e.label ? { label: e.label } : {}),
      ...(e.melody ? { melody: e.melody } : {}), items: e.items.map(keepItem) };
  }
  return out;
}

const PARTS = [
  { id: 'antiphons', label: 'Daily antiphons (Psalms 91, 92, 94)' },
  { id: 'eisodikon', label: 'Weekday eisodikon ("of ordinary weekdays")' },
];

/** The text of a part, for comparing editions (never printed). */
const textOf = (part) => JSON.stringify(part.items || [part[1], part[2], part[3]]);

/** `found`: [{ rel, time, parts }] → { [id]: { chosen: { rel, part } | null, files, variants } }. */
function choose(found) {
  const result = {};
  for (const p of PARTS) {
    const printed = found.filter(f => f.parts[p.id]).sort((a, b) => (a.time - b.time) || a.rel.localeCompare(b.rel));
    if (!printed.length) { result[p.id] = { part: p, chosen: null, files: 0, variants: [] }; continue; }
    const newest = printed[printed.length - 1];
    const byText = new Map();
    for (const f of printed) {
      const t = textOf(f.parts[p.id]);
      if (!byText.has(t)) byText.set(t, []);
      byText.get(t).push(f.rel);
    }
    const chosenText = textOf(newest.parts[p.id]);
    const variants = [...byText].map(([t, files]) => ({ count: files.length, oldest: files[0], newest: files[files.length - 1],
      vsChosen: difference(chosenText, t) })).sort((a, b) => b.count - a.count);
    result[p.id] = { part: p, chosen: { rel: newest.rel, part: newest.parts[p.id] }, files: printed.length, variants };
  }
  return result;
}

/** The report, by file name and count only. */
function report(result) {
  const out = [];
  for (const { part, chosen, files, variants } of Object.values(result)) {
    if (!chosen) { out.push(`- ${part.label}: printed in NO file`); continue; }
    out.push(`- ${part.label}: ${files} files, ${variants.length} wording(s); newest ${chosen.rel}`);
    variants.forEach((v, i) => out.push(`    V${i + 1} ${v.count} files, ${v.vsChosen === 'identical' ? 'CHOSEN' : `vs chosen: ${v.vsChosen}`}; `
      + `oldest ${v.oldest}, newest ${v.newest}`));
  }
  return out.join('\n');
}

/** The template file's content. */
function templateOf(result) {
  const t = {
    _note: 'PRIVATE: licensed text from the Antiochian Online Liturgical Guide, never in git. '
      + 'Written by scripts/antiochian/weekday-liturgy.js (GL-086); read by scripts/antiochian-convert.js.',
    _guide: {},
  };
  for (const { part, chosen } of Object.values(result)) {
    if (!chosen) continue;
    t._guide[part.id] = `${chosen.rel} (${part.label})`;
    t[part.id] = { from: chosen.rel, ...chosen.part };
  }
  return t;
}

function mainCheckout() {
  const common = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
  return path.dirname(common);
}

function scan(dir) {
  const found = [];
  let scanned = 0, skipped = 0;
  for (const year of fs.readdirSync(dir).filter(y => /^\d{4}$/.test(y)).sort()) {
    for (const name of fs.readdirSync(path.join(dir, year)).sort()) {
      if (!isReadFile(name)) continue;
      const abs = path.join(dir, year, name), rel = `${year}/${name}`;
      scanned++;
      let parts;
      try { parts = partsOf(fs.readFileSync(abs)); } catch (_) { skipped++; continue; }   // a shape the parser refuses
      found.push({ rel, time: fileTime(abs, rel), parts });
    }
  }
  return { found, scanned, skipped };
}

function main(argv) {
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const dir = path.resolve(opt('--dir') || process.env.ANTIOCHIAN_GUIDE_RAW
    || path.join(mainCheckout(), 'local-sources', 'antiochian', 'guide-raw'));
  const out = path.resolve(opt('--out') || path.join(ROOT, 'local-sources'));
  const dry = argv.includes('--dry-run');

  const { found, scanned, skipped } = scan(dir);
  const result = choose(found);
  console.log(`corpus: ${dir}: ${scanned} READ files read (${skipped} the parser refuses)\n`);
  console.log(report(result));
  const file = path.join(out, path.relative('local-sources', WEEKDAY_TEMPLATE));
  const missing = Object.values(result).filter(r => !r.chosen);
  if (missing.length === PARTS.length) { console.log('\nnothing to write'); return 1; }
  if (dry) console.log(`\nwould write ${file}`);
  else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(templateOf(result), null, 2)}\n`);
    console.log(`\nwrote ${file}`);
  }
  return missing.length ? 1 : 0;
}

module.exports = { DAILY, partsOf, choose, report, templateOf, isReadFile };

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (err) { console.error(`weekday-liturgy: ${err.message}`); process.exitCode = 2; }
}
