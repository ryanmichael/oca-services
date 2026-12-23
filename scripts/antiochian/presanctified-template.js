#!/usr/bin/env node
'use strict';

/**
 * presanctified-template: the Antiochian Presanctified Liturgy's template
 * (the Guide's 31-page "Presanctified Liturgy.rtf"), split into its parts and
 * written to a PRIVATE template the Presanctified converter reads (GL-094).
 *
 *   node scripts/antiochian/presanctified-template.js [--dir <guide-raw>] [--out <local-sources>] [--dry-run]
 *
 * WHY. A weekly PRESAN file prints the variables only (Lord, I have cried, the
 * readings, the Dismissal) and says "The Presanctified Divine Liturgy
 * continues as usual": the rest is the template's. The template prints the
 * whole service in order, each part under its heading. The converter
 * (scripts/lib/antiochian-presanctified.js) takes "Let my prayer arise" from
 * it, the priest's verses and the choir's refrain, as the Archdiocese sings it.
 * GL-157 places the parts of the Antiochian order the base lacks
 * (templateSections there).
 *
 * WHAT. Every heading of the template (centred, underlined or in capitals)
 * opens a part: { key, heading, lines: [{ speaker, text }] }. A line
 * "Priest: …" / "Choir: …" carries its speaker; an unspoken line (a psalm
 * verse, the people's metanoia) has speaker null. Instructions (italic,
 * list items) are counted, not kept: the template's rubrics for the clergy.
 * One kind is kept as a marker: "The choir responds “…” [(thrice)]", the
 * answer to a litany's petitions, as { after: <line index>, text, thrice } in
 * the part's `responses` (GL-157; the converter's litanies read them).
 * `key` is the part's name in camelCase ("letMyPrayerArise"); a heading the
 * template prints twice (Psalm 33, the Koinonikon) gets "-2" for the second.
 *
 * Which file: every `Presanctified Liturgy.rtf` (not the Bilingual one) under
 * the corpus's year directories; the newest by upload time (Last-Modified,
 * from the `.headers` / `.meta.json` sidecar), else by its year directory.
 *
 * Where: --dir, else $ANTIOCHIAN_GUIDE_RAW, else the MAIN checkout's
 * local-sources/antiochian/guide-raw. --out, else THIS checkout's
 * local-sources/; the file is <out>/antiochian/templates/presanctified.json
 * (git-ignored; test/contracts/private-fixed-root.test.js fails if anything
 * under local-sources/ is tracked). The converter reads it from this checkout,
 * else the main checkout. The server never reads it.
 *
 * NOTHING LICENSED IS PRINTED: part headings' count, lines and instructions
 * per part, never words. Exit: 0 written (or --dry-run), 1 no "Let my prayer
 * arise" part, 2 usage / no corpus.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { readRtf } = require(path.join(ROOT, 'scripts', 'lib', 'rtf-paragraphs'));
const { provenance, _guide } = require(path.join(ROOT, 'scripts', 'antiochian-convert'));
const { englishParagraphs, lineOf, normHeading, NOTICE, NOTICE_TOO } = _guide;
const { TEMPLATE, letMyPrayerFromTemplate } = require(path.join(ROOT, 'scripts', 'lib', 'antiochian-presanctified'));
const { fileTime } = require('./sunday-fixed-texts');

const NAME = /^Presanctified Liturgy\.rtf$/i;

/** "The choir responds “X” (thrice) …" → X, thrice. */
const RESPONDS = /\bchoir responds\s+[“"]([^”"]+)[”"]\s*(\(thrice\))?/i;

/** "LET MY PRAYER ARISE" → "letMyPrayerArise"; "THE PRAYER OF ST. EPHRAIM …" → "prayerOfStEphraim…". */
function keyOf(heading) {
  const words = normHeading(heading).replace(/^THE /, '').replace(/[^A-Z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  return words.map((w, i) => (i ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase())).join('');
}

/** The template's parts, in printed order. */
function templateParts(buf) {
  const paras = englishParagraphs(readRtf(buf), () => ({ kind: 'part' }));
  const parts = [], seen = new Map();
  let part = null, instructions = 0, inNotice = false;
  for (const p of paras) {
    if (p.heading) {
      // Arabic letters set as headings ("I Ó", the Lamb's seal) are no part.
      if (!/[A-Z]{3}/.test(normHeading(p.text))) continue;
      let key = keyOf(p.text);
      const n = (seen.get(key) || 0) + 1;
      seen.set(key, n);
      if (n > 1) key = `${key}-${n}`;
      part = { key, heading: normHeading(p.text), lines: [], responses: [], instructions: 0 };
      parts.push(part);
      inNotice = false;
      continue;
    }
    if (NOTICE.test(p.text) && NOTICE_TOO.test(p.text)) inNotice = true;
    if (inNotice || !part) continue;
    const line = lineOf(p);
    if (line.kind === 'instruction') {
      part.instructions++; instructions++;
      // The choir's answer to a litany's petitions is an instruction, not a
      // line ("The choir responds “…” (thrice) to this and the remaining
      // petitions"): kept as a marker after the line it follows (GL-157).
      const r = RESPONDS.exec(p.text);
      if (r) part.responses.push({ after: part.lines.length - 1, text: r[1].trim(), thrice: !!r[2] });
      continue;
    }
    part.lines.push(line.kind === 'speaker' ? { speaker: line.speaker, text: line.text } : { speaker: null, text: p.text });
  }
  return { parts, instructions };
}

function mainCheckout() {
  const common = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
  return path.dirname(common);
}

/** The newest template file in the corpus, or null. */
function findTemplate(dir) {
  const found = [];
  for (const year of fs.readdirSync(dir).filter(y => /^\d{4}$/.test(y))) {
    for (const name of fs.readdirSync(path.join(dir, year))) {
      if (NAME.test(name)) found.push({ abs: path.join(dir, year, name), rel: `${year}/${name}` });
    }
  }
  found.sort((a, b) => fileTime(b.abs, b.rel) - fileTime(a.abs, a.rel));
  return { chosen: found.length ? found[0] : null, all: found };
}

function main(argv) {
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const dir = path.resolve(opt('--dir') || process.env.ANTIOCHIAN_GUIDE_RAW
    || path.join(mainCheckout(), 'local-sources', 'antiochian', 'guide-raw'));
  const out = path.resolve(opt('--out') || path.join(ROOT, 'local-sources'));
  if (!fs.existsSync(dir)) { console.error(`presanctified-template: no corpus at ${dir}`); return 2; }
  const { chosen, all } = findTemplate(dir);
  if (!chosen) { console.error(`presanctified-template: no "Presanctified Liturgy.rtf" under ${dir}`); return 2; }
  const buf = fs.readFileSync(chosen.abs);
  const { parts, instructions } = templateParts(buf);
  const template = {
    _source: `Antiochian Online Liturgical Guide, ${chosen.rel}`,
    _input: provenance(chosen.abs, { noProvenance: true }),
    jurisdiction: 'antiochian', service: 'presanctified',
    parts: parts.map(({ key, heading, lines, responses }) => ({ key, heading, lines, responses })),
  };
  console.log(`template: ${chosen.rel} (newest of ${all.length})`);
  console.log(`parts: ${parts.length}; lines kept: ${parts.reduce((a, x) => a + x.lines.length, 0)}; instructions left out: ${instructions}`);
  for (const x of parts) {
    console.log(`  ${x.key}: ${x.lines.length} lines, ${x.instructions} instructions`
      + (x.responses.length ? `, ${x.responses.length} response markers` : ''));
  }
  const lmp = letMyPrayerFromTemplate(template);   // throws on a shape it cannot read
  if (!lmp) { console.log('\nno "Let my prayer arise" part: nothing written'); return 1; }
  console.log(`\nLet my prayer arise: ${lmp.length} blocks (${lmp.filter(b => b.speaker === 'priest').length} priest's, `
    + `${lmp.filter(b => b.speaker === 'choir').length} choir's, ${lmp.filter(b => !b.speaker).length} rubrics)`);
  const file = path.join(out, path.relative('local-sources', TEMPLATE));
  if (argv.includes('--dry-run')) console.log(`would write ${file}`);
  else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(template, null, 2)}\n`);
    console.log(`wrote ${file}`);
  }
  return 0;
}

module.exports = { templateParts, keyOf, findTemplate };

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (err) { console.error(`presanctified-template: ${err.message}`); process.exitCode = 1; }
}
