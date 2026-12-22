#!/usr/bin/env node
'use strict';

/**
 * sunday-fixed-texts: the Antiochian wording of an ordinary Sunday's fixed
 * Liturgy sections, taken from the Guide archive into the PRIVATE roots
 * (GL-151).
 *
 *   node scripts/antiochian/sunday-fixed-texts.js [--dir <guide-raw>] [--out <local-sources>] [--dry-run]
 *
 * WHAT. Five sections the Guide prints, in Liturgy files (READ, "Variables",
 * Vesperal LIT), each under its own heading:
 *
 *   First Antiphon refrain     "FIRST ANTIPHON", the "Refrain:" line
 *     -> fixed-texts/antiochian/liturgy-fixed.json  typical-antiphon-1.refrain
 *                                                   typical-antiphon-1.gloryRefrain
 *        (the Guide sings the same refrain after "Glory… Both now…")
 *   Second Antiphon refrain    "SECOND ANTIPHON", a "Refrain:" line of the
 *                              ordinary Sunday form ("…risen from the dead…"),
 *                              never a feast's
 *     -> fixed-texts/antiochian/liturgy-fixed.json  typical-antiphon-2.refrain
 *   "O only-begotten Son"      only when a file prints it in full; a cue
 *                              (its first words, trailing off) is counted
 *                              and left
 *     -> fixed-texts/antiochian/liturgy-fixed.json  only-begotten-son
 *   Entrance hymn              "EISODIKON … OF ORDINARY SUNDAY(S)", first line
 *     -> variable-sources/antiochian/liturgy-defaults.json  entranceHymn.resurrection
 *   Sunday communion hymn      a Psalm 148:1 line under a "KOINONIKON" /
 *                              "COMMUNION HYMN" heading (the Guide prints it
 *                              for Jan 1 and the Nativity and Theophany eve
 *                              Vesperal Liturgies). The words only: the
 *                              heading's tone is not carried.
 *     -> variable-sources/antiochian/daily-propers.json  communionHymns.sunday
 *
 * The entrance and communion hymns are not fixed-text keys (the Liturgy spec
 * builder reads them from variable-sources/liturgy-defaults.json and
 * daily-propers.json), so they go to the private VARIABLE-source root
 * (GL-119), which liturgy-from-orthocal.js reads through the stack's cascade.
 * The Third Antiphon (the resurrectional apolytikion of the tone) is NOT
 * written: the Guide converter already carries it (antiochian-convert.js).
 *
 * Where files differ, the NEWEST file that prints the section wins: its
 * upload time (Last-Modified, from the `.headers` / `.meta.json` sidecar),
 * else the date in its name, else its year directory. Every variant is
 * reported by file name and count.
 *
 * Each file's `_guide` map cites the source file of every key written (keys
 * that begin `_` are stripped on merge and skipped by the drift check). A key
 * this script does not own is left as it is in an existing file (GL-063 adds
 * the pew book's keys to the same file), and so is a key whose section no
 * file prints.
 *
 * Where: --dir, else $ANTIOCHIAN_GUIDE_RAW, else the MAIN checkout's
 * local-sources/antiochian/guide-raw. --out, else the MAIN checkout's
 * local-sources/ (git-ignored; test/contracts/private-fixed-root.test.js fails
 * if anything under it is tracked). The server reads the private roots once:
 * restart it after a run. Deployed: copy the written files under
 * $JURISDICTION_PROPERS_DIR/ with the same relative paths (GL-070).
 *
 * NOTHING LICENSED IS PRINTED. Output is file names, counts and how variants
 * differ (punctuation, words), never the words.
 *
 * Exit: 0 written (or --dry-run), 1 a section printed nowhere, 2 usage / no corpus.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { readRtf } = require(path.join(ROOT, 'scripts', 'lib', 'rtf-paragraphs'));

const OVERLAY = 'antiochian';

// ── Which files, which sections ───────────────────────────────────────────────

/** A Divine Liturgy file of the Guide: READ, the 2018 "Variables", a Vesperal
 *  LIT (not Orthros, Vespers, LITIA / LITART, Presanctified: their names carry
 *  none of these words). */
function isLiturgyFile(name) {
  if (!/\.rtf$/i.test(name)) return false;
  return /\bREAD\b|\bVariables\b|\bLIT\b|Vesperal[- ]Lit/i.test(name.replace(/\.rtf$/i, ''));
}

/** A heading line: centred, upper case, with a word in it (every heading
 *  of these sections in the archive is centred; a centred "12." is not one). */
const isHeading = (p, t) => p.center && t === t.toUpperCase() && /[A-Z]{4}/.test(t);

const REFRAIN = /^Refrain\s*[:.]?\s*(.+)$/i;
const SPEAKER = /^(?:Choir|Chanter|Reader|People|All)\s*:\s*/i;

/**
 * Each section: which heading holds it, which line of that heading's body is
 * its text, and where the text goes. `pick(lines)` returns the text or null;
 * `cue(lines)` (optional) says the section is printed only as a cue.
 */
const SECTIONS = [
  {
    id: 'antiphon1-refrain',
    label: 'First Antiphon refrain',
    heading: /^(?:THE )?FIRST ANTIPHON$/,
    pick: (lines) => firstMatch(lines, l => REFRAIN.exec(l.t)?.[1]),
    targets: [
      { file: 'fixed', path: ['typical-antiphon-1', 'refrain'] },
      { file: 'fixed', path: ['typical-antiphon-1', 'gloryRefrain'] },
    ],
  },
  {
    id: 'antiphon2-refrain-sunday',
    label: 'Second Antiphon refrain (ordinary Sunday)',
    heading: /^(?:THE )?SE(?:C)?OND ANTIPHON$/,
    pick: (lines) => firstMatch(lines, l => {
      const m = REFRAIN.exec(l.t);
      return m && /\brisen from the dead\b/i.test(m[1]) ? m[1] : null;
    }),
    targets: [{ file: 'fixed', path: ['typical-antiphon-2', 'refrain'] }],
  },
  {
    id: 'only-begotten-son',
    label: '"O only-begotten Son"',
    heading: /^(?:THE )?SE(?:C)?OND ANTIPHON$/,
    // In full, not the cue (under ten words): the hymn runs to about 50.
    pick: (lines) => firstMatch(lines, l => {
      const t = stripDoxologyCue(l.t);
      return /^O,? only[- ]begotten\b/i.test(t) && t.split(/\s+/).length >= 25 ? t : null;
    }),
    cue: (lines) => lines.some(l => /only[- ]begotten/i.test(l.t)),
    targets: [{ file: 'fixed', path: ['only-begotten-son'] }],
  },
  {
    id: 'eisodikon-sunday',
    label: 'Entrance hymn (ordinary Sunday)',
    heading: /\bEISODIKON\b.*\bORDINARY SUNDAYS?\b/,
    pick: (lines) => firstMatch(lines, l => (l.i ? null : l.t.replace(SPEAKER, '') || null)),
    targets: [{ file: 'liturgy-defaults', path: ['entranceHymn', 'resurrection'] }],
  },
  {
    id: 'koinonikon-sunday',
    label: 'Sunday communion hymn (Psalm 148:1)',
    heading: /\bKOINONIKON\b|\bCOMMUNION HYMN\b/,
    pick: (lines) => firstMatch(lines, l => {
      const t = l.t.replace(SPEAKER, '');
      return /^Praise the Lord from the heavens\b/i.test(t) ? t : null;
    }),
    targets: [{ file: 'daily-propers', path: ['communionHymns', 'sunday'] }],
  },
];

const OUT_FILES = {
  fixed: path.join('fixed-texts', OVERLAY, 'liturgy-fixed.json'),
  'liturgy-defaults': path.join('variable-sources', OVERLAY, 'liturgy-defaults.json'),
  'daily-propers': path.join('variable-sources', OVERLAY, 'daily-propers.json'),
};

function firstMatch(lines, f) {
  for (const l of lines) { const v = f(l); if (v) return v.trim(); }
  return null;
}
function stripDoxologyCue(t) {
  return t.replace(/^Glory[^A-Za-z]*(?:to the Father[^A-Za-z]*)?Both now[^A-Za-z]*(?:and ever[^A-Za-z]*)?/i, '').trim();
}

// ── Reading one file ──────────────────────────────────────────────────────────

/** Heading groups of a Guide RTF, English column only: [{ head, lines: [{ t, i }] }]. */
function headingGroups(buf) {
  const groups = [];
  let g = null;
  for (const p of readRtf(buf)) {
    if (p.arabic || p.cell > 0) continue;   // bilingual: the English column only
    const t = p.text.trim();
    if (isHeading(p, t)) { g = { head: t, lines: [] }; groups.push(g); continue; }
    if (g) g.lines.push({ t, i: !!p.italic });   // before the first heading: the title block
  }
  return groups;
}

/** What one file prints: { [sectionId]: { text } | { cue: true } }. */
function sectionsOf(buf) {
  const out = {};
  for (const g of headingGroups(buf)) {
    for (const s of SECTIONS) {
      if (out[s.id]?.text) continue;        // the first printing in a file
      if (!s.heading.test(g.head)) continue;
      const text = s.pick(g.lines);
      if (text) out[s.id] = { text };
      else if (s.cue && s.cue(g.lines)) out[s.id] = { cue: true };
    }
  }
  return out;
}

// ── Which file is newest ──────────────────────────────────────────────────────

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** Upload time in ms: the sidecar's Last-Modified, else the name's date, else the year directory. */
function fileTime(abs, rel) {
  try {
    const h = fs.readFileSync(`${abs}.headers`, 'utf8');
    const m = /^last-modified:\s*(.+)$/im.exec(h);
    if (m && !Number.isNaN(Date.parse(m[1]))) return Date.parse(m[1]);
  } catch (_) { /* no sidecar */ }
  try {
    const meta = JSON.parse(fs.readFileSync(`${abs}.meta.json`, 'utf8'));
    if (!Number.isNaN(Date.parse(meta.lastModified))) return Date.parse(meta.lastModified);
  } catch (_) { /* no sidecar */ }
  return nameTime(rel);
}

function nameTime(rel) {
  const [yearDir, name] = rel.split('/');
  let m = /^(\d{2})-(\d{2})-(\d{4})\b/.exec(name);
  if (m) return Date.UTC(+m[3], +m[1] - 1, +m[2]);
  m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2})(?: (\d{4}))?\b/.exec(name);
  if (m && MONTHS[m[1].toLowerCase()]) return Date.UTC(m[3] ? +m[3] : +yearDir, MONTHS[m[1].toLowerCase()] - 1, +m[2]);
  return /^\d{4}$/.test(yearDir) ? Date.UTC(+yearDir, 0, 1) : 0;
}

// ── Choosing and reporting ────────────────────────────────────────────────────

const words = (t) => t.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean).join(' ');
/** How text `b` differs from `a`, without quoting either. */
function difference(a, b) {
  if (a === b) return 'identical';
  if (words(a) === words(b)) return 'punctuation or case only';
  return 'words differ';
}

/**
 * Pick each section's text from the files that print it.
 * `found`: [{ rel, time, sections: sectionsOf() }]. `base`: { [sectionId]: base text }.
 */
function choose(found, base = {}) {
  const result = {};
  for (const s of SECTIONS) {
    const printed = found.filter(f => f.sections[s.id] && f.sections[s.id].text)
      .sort((a, b) => (a.time - b.time) || a.rel.localeCompare(b.rel));
    const cues = found.filter(f => f.sections[s.id] && f.sections[s.id].cue).length;
    if (!printed.length) { result[s.id] = { section: s, chosen: null, cues, variants: [] }; continue; }
    const newest = printed[printed.length - 1];
    const byText = new Map();
    for (const f of printed) {
      const t = f.sections[s.id].text;
      if (!byText.has(t)) byText.set(t, []);
      byText.get(t).push(f.rel);
    }
    const variants = [...byText].map(([t, files]) => ({
      text: t, count: files.length, newest: files[files.length - 1], oldest: files[0],
      vsChosen: difference(newest.sections[s.id].text, t),
    })).sort((a, b) => b.count - a.count);
    const chosen = { text: newest.sections[s.id].text, file: newest.rel };
    result[s.id] = { section: s, chosen, cues, variants, files: printed.length,
      vsBase: base[s.id] != null ? difference(base[s.id], chosen.text) : null };
  }
  return result;
}

/** The report, by file name and count only. */
function report(result) {
  const out = [];
  for (const { section: s, chosen, cues, variants, files, vsBase } of Object.values(result)) {
    if (!chosen) {
      out.push(`- ${s.label}: printed in full in NO file${cues ? ` (a cue only, in ${cues} files): left on the base` : ''}`);
      continue;
    }
    out.push(`- ${s.label}: ${files} files, ${variants.length} wording(s); newest ${chosen.file}`
      + `${vsBase ? ` (vs the OCA base: ${vsBase})` : ''}${cues ? `; ${cues} more print a cue only` : ''}`);
    variants.forEach((v, i) => out.push(`    V${i + 1} ${v.count} files, ${v.vsChosen === 'identical' ? 'CHOSEN' : `vs chosen: ${v.vsChosen}`}; `
      + `oldest ${v.oldest}, newest ${v.newest}`));
  }
  return out.join('\n');
}

// ── Writing ───────────────────────────────────────────────────────────────────

function setPath(obj, keys, value) {
  let cur = obj;
  for (const k of keys.slice(0, -1)) {
    if (typeof cur[k] !== 'object' || cur[k] === null) cur[k] = {};
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = value;
}

/**
 * The three private files' new content: `existing` (relPath -> object or
 * null) with this script's keys set from `result`, each cited in the file's
 * `_guide` map (key path -> source file). Keys it does not own are kept, and
 * so is a key whose section no file prints (the base, or what was there).
 */
function layerFiles(result, existing = {}) {
  const files = {};
  for (const [kind, rel] of Object.entries(OUT_FILES)) {
    files[kind] = existing[rel] ? JSON.parse(JSON.stringify(existing[rel])) : {};
    files[kind]._guide = files[kind]._guide || {};
  }
  for (const { section: s, chosen } of Object.values(result)) {
    if (!chosen) continue;
    for (const t of s.targets) {
      setPath(files[t.file], t.path, chosen.text);
      files[t.file]._guide[t.path.join('.')] = `${chosen.file} (${s.label}; GL-151)`;
    }
  }
  for (const f of Object.values(files)) {
    f._note = 'PRIVATE: licensed text from the Antiochian Online Liturgical Guide, never in git. '
      + 'Keys cited in `_guide` are written by scripts/antiochian/sunday-fixed-texts.js (GL-151); '
      + 'other keys are kept as they were.';
  }
  return files;
}

// ── CLI ───────────────────────────────────────────────────────────────────────

function mainCheckout() {
  const common = path.resolve(ROOT, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
  return path.dirname(common);
}

function scan(dir) {
  const found = [];
  let scanned = 0;
  for (const year of fs.readdirSync(dir).filter(y => /^\d{4}$/.test(y)).sort()) {
    for (const name of fs.readdirSync(path.join(dir, year)).sort()) {
      if (!isLiturgyFile(name)) continue;
      const abs = path.join(dir, year, name);
      const rel = `${year}/${name}`;
      scanned++;
      let sections;
      try { sections = sectionsOf(fs.readFileSync(abs)); } catch (err) {
        console.error(`  skipped ${rel}: ${err.message}`);   // the reader's message names no text
        continue;
      }
      found.push({ rel, time: fileTime(abs, rel), sections });
    }
  }
  return { found, scanned };
}

function baseTexts() {
  const lf = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixed-texts', 'liturgy-fixed.json'), 'utf8'));
  const ld = JSON.parse(fs.readFileSync(path.join(ROOT, 'variable-sources', 'liturgy-defaults.json'), 'utf8'));
  const dp = JSON.parse(fs.readFileSync(path.join(ROOT, 'variable-sources', 'daily-propers.json'), 'utf8'));
  return {
    'antiphon1-refrain': lf['typical-antiphon-1'].refrain,
    'antiphon2-refrain-sunday': lf['typical-antiphon-2'].refrain,
    'only-begotten-son': lf['only-begotten-son'],
    'eisodikon-sunday': ld.entranceHymn.resurrection,
    'koinonikon-sunday': dp.communionHymns.sunday,
  };
}

function main(argv) {
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const dir = path.resolve(opt('--dir') || process.env.ANTIOCHIAN_GUIDE_RAW
    || path.join(mainCheckout(), 'local-sources', 'antiochian', 'guide-raw'));
  const out = path.resolve(opt('--out') || path.join(mainCheckout(), 'local-sources'));
  const dry = argv.includes('--dry-run');

  const { found, scanned } = scan(dir);
  const result = choose(found, baseTexts());
  console.log(`corpus: ${dir}: ${scanned} Liturgy files read\n`);
  console.log(report(result));

  const existing = {};
  for (const rel of Object.values(OUT_FILES)) {
    try { existing[rel] = JSON.parse(fs.readFileSync(path.join(out, rel), 'utf8')); } catch (_) { existing[rel] = null; }
  }
  const files = layerFiles(result, existing);
  console.log('');
  for (const [kind, rel] of Object.entries(OUT_FILES)) {
    const keys = Object.keys(files[kind]).filter(k => !k.startsWith('_'));
    if (!keys.length) { console.log(`${dry ? 'would skip' : 'skip'} ${rel}: nothing to write`); continue; }
    if (dry) { console.log(`would write ${path.join(out, rel)} (keys: ${keys.join(', ')})`); continue; }
    fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true });
    fs.writeFileSync(path.join(out, rel), `${JSON.stringify(files[kind], null, 2)}\n`);
    console.log(`wrote ${path.join(out, rel)} (keys: ${keys.join(', ')})`);
  }
  console.log('\nThe server reads the private roots once: restart it after a run that wrote.');
  const missing = Object.values(result).filter(r => !r.chosen && r.section.id !== 'only-begotten-son');
  return missing.length ? 1 : 0;
}

module.exports = { SECTIONS, OUT_FILES, isLiturgyFile, headingGroups, sectionsOf, nameTime, fileTime, choose, report, layerFiles, difference };

if (require.main === module) {
  // A missing corpus (ENOENT from the scan) lands here too: exit 2.
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (err) { console.error(`sunday-fixed-texts: ${err.message}`); process.exitCode = 2; }
}
