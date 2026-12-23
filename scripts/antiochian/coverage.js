#!/usr/bin/env node
'use strict';

// Antiochian corpus coverage (GL-129): per book and key family, how many of the
// keys the OCA base has also have Antiochian text, and which do not.
//
//   npm run antiochian:coverage -- [--layers <dir>] [--layer <id>] [--db <file>]
//        [--families [<book>]]   one line per key family (of one book)
//        [--missing [<book>]]    every missing key (of one book)
//        [--json <file>]         the full report as JSON
//
// KEYS AND COUNTS ONLY, NEVER TEXT. The layers hold licensed text; this script
// reads them to see which keys they set and prints addresses, saints' titles
// (oca.db facts) and counts. A layer file that does not parse is named, never
// quoted (V8's JSON.parse error quotes the text).
//
// The OCA side ("the OCA build serves this"):
//   node  every sung-text leaf of a base book under variable-sources/ (BOOKS):
//         a string, or an object's `text` and the sung text beside it
//         (fill-layers.js SUNG_BESIDE_TEXT), skipping `_` keys, metadata keys
//         (fill-layers.js META_KEYS + COVERAGE_META) and strings with no space
//         (pointers, dates, ids: nothing a translation replaces). Files the
//         render does not serve as text are EXCLUDED and listed with why.
//   row   every Menaion stichera row of oca.db, by (month, day, title, section,
//         order), and every troparia (month, day, title, type), as the Menaion
//         layer (GL-133, menaion-overrides.js) addresses them.
//
// The Antiochian side ("Antiochian has nothing"), for layer <id> (default
// antiochian) and its overlay chain (fixed-texts/translations/<id>/manifest.json
// `extends`, parent first):
//   node  a string at the same path in <layers>/<chain id>/<relPath> (private,
//         GL-119) or variable-sources/translations/<chain id>/<relPath>
//         (committed). A leaf waiting in fill-layers' `_fill.pending` is not
//         served: it is missing, counted as pending.
//   row   a replacement entry of <layers>/menaion-layers/<id>.json (private)
//         or variable-sources/parish-texts/<id>-menaion.json (committed) at
//         that address whose `expect` holds the sha256 of the base row (of any
//         pronoun, for troparia). An entry whose sha256 no longer matches is
//         DETACHED: menaion-overrides.js serves the base there, so it is
//         missing, counted as detached. `add` entries are counted apart: they
//         are hymns the OCA base has no row for.
//
// Layer keys with no base key are reported as Antiochian-only (drift, or a
// commemoration our calendar lacks).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { META_KEYS, SUNG_BESIDE_TEXT } = require('./fill-layers');

const ROOT = path.resolve(__dirname, '..', '..');

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const isObj = (v) => v !== null && typeof v === 'object';
const pad = (n) => String(n).padStart(2, '0');

// Strings under these keys describe a hymn or a day; they are not sung text.
// Surveyed over variable-sources/ 2026-12-22: keys whose values are mostly
// under four words, and descriptions (reading summaries, incipits).
const COVERAGE_META = new Set([
  'book', 'pericope', 'date', 'reading', 'era', 'afterfeastOf', 'id', 'placementBefore', 'popular', 'type',
  'reference', 'key', 'usedOn', 'category', 'feastType', 'feastRank', 'author', 'citation', 'url', 'number',
  'serviceType', 'from', 'to', 'fullTitle', 'refrainRef', 'melodyNote', 'name', 'dayPatrons', 'section',
  'otReadings', 'summary', 'attribution', 'incipit',
]);
// Our own rubrics (`closingRubric`, `processionRubric` …) are not the corpus.
const isMeta = (k) => (k.startsWith('_') || META_KEYS.has(k) || COVERAGE_META.has(k) || /Rubric$|^rubric/.test(k));

// Base files by book. `family` = how many object keys (array indices skipped)
// after the file name make a key family; `single` books are one file, so the
// file name is left out of the family.
const BOOKS = [
  { test: /^octoechos\.json$/, book: 'Octoechos', family: 3, single: true },           // tone3/tuesday/vespers
  { test: /^eothinon\.json$/, book: 'Eothina', family: 1, single: true },
  { test: /^prokeimena\.json$/, book: 'Prokeimena', family: 2, single: true },
  { test: /^daily-propers\.json$/, book: 'Daily propers', family: 1, single: true },
  { test: /^triodion\//, book: 'Triodion', family: 1 },
  { test: /^pentecostarion-sunday-overrides\.json$/, book: 'Pentecostarion', family: 1, single: true },
  { test: /^(great-feast-variants\.json|festal-matins\/|feast-canons\/)/, book: 'Feasts', family: 1 },
  { test: /^(menaion\/|menaion-aposticha-verses\.json|menaion-service-sets\.json|cocelebrated-overlays\.json)/, book: 'Menaion files', family: 1 },
  { test: /^general-menaion-propers\.json$/, book: 'General Menaion', family: 1, single: true },
  { test: /^(liturgy-defaults|seasonal-communion-hymns)\.json$/, book: 'Liturgy defaults', family: 1 },
  { test: /^great-compline\//, book: 'Great Compline', family: 1 },
];

// Files under variable-sources/ that are not base text the render serves.
const EXCLUDED = [
  { test: /^calendar\//, why: 'calendar entries (structure, not hymns)' },
  { test: /^translations\//, why: 'committed overlays, read as layers' },
  { test: /^parish-texts\//, why: 'parish layers, read as layers' },
  { test: /^education-modules(-vespers)?\.json$/, why: 'education mode prose' },
  { test: /^liturgical-day-labels\.json$/, why: 'display labels' },
  { test: /^lic-repeat-patterns\.json$/, why: 'repeat patterns' },
  { test: /^beatitudes-raw\.json$/, why: 'scrape input, not read by the render' },
  { test: /^great-feasts-liturgy\.json$/, why: 'not read by the render (provenance only)' },
  { test: /^octoechos-(myrrhbearers|st-john-damascus-tyler)\.json$/, why: 'a translation or parish octoechos overlay' },
];

const ROW_BOOK = 'Menaion rows';
const MOVABLE_BOOK = 'Movable rows';

// ── Reading ──────────────────────────────────────────────────────────────────

/** Parse a JSON file; null when absent. Never quotes the content. */
function readJSON(file, label, problems) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') problems.push(`${label}: unreadable (${err.code})`);
    return null;
  }
  try { return JSON.parse(raw); } catch (_) {
    problems.push(`${label}: not valid JSON, skipped`);
    return null;
  }
}

/** Every .json file under dir, as `/`-separated paths relative to it. */
function jsonFiles(dir) {
  const out = [];
  const walk = (abs) => {
    let ents = [];
    try { ents = fs.readdirSync(abs, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(abs, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.json')) out.push(path.relative(dir, p).split(path.sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** A string a translation would replace: it has a space. A pointer
 *  (`tone3.saturday`), a date, an id or a single word does not. */
const isSung = (s) => typeof s === 'string' && /\S\s+\S/.test(s);

/** The sung-text leaves under a node, as paths (array indices are numbers). */
function sungLeaves(node, at = []) {
  if (typeof node === 'string') return isSung(node) ? [at] : [];
  if (!isObj(node)) return [];
  if (typeof node.text === 'string') {
    return [
      ...(isSung(node.text) ? [[...at, 'text']] : []),
      ...SUNG_BESIDE_TEXT.filter(k => k in node).flatMap(k => sungLeaves(node[k], [...at, k])),
    ];
  }
  const kids = Array.isArray(node) ? node.map((v, i) => [i, v]) : Object.entries(node).filter(([k]) => !isMeta(k));
  return kids.flatMap(([k, v]) => sungLeaves(v, [...at, k]));
}

const getIn = (root, p) => p.reduce((v, k) => (isObj(v) ? v[k] : undefined), root);
const pathStr = (p) => p.join('/');

function bookOf(rel) {
  if (EXCLUDED.some(x => x.test.test(rel))) return null;
  return BOOKS.find(b => b.test.test(rel)) || { book: 'Other', family: 1 };
}

function familyOf(rule, rel, p) {
  const keys = p.filter(k => typeof k === 'string').slice(0, rule.family);
  const stem = rel.replace(/\.json$/, '');
  return rule.single ? keys.join('/') : [stem, keys.join('/')].filter(Boolean).join(' ');
}

/** The overlay chain of an id, parent first: manifest `extends`, recursively. */
function chainOf(id, fixedRoot) {
  const out = [];
  const visit = (x, seen) => {
    if (seen.has(x) || out.includes(x)) return;
    let m = null;
    try { m = JSON.parse(fs.readFileSync(path.join(fixedRoot, x, 'manifest.json'), 'utf8')); } catch (_) {}
    for (const p of (m && Array.isArray(m.extends) ? m.extends : [])) visit(p, new Set([...seen, x]));
    out.push(x);
  };
  visit(id, new Set());
  return out;
}

// ── The report ───────────────────────────────────────────────────────────────

function newFamily(book, family) {
  return { book, family, oca: 0, antiochian: 0, missing: [], pending: 0, detached: 0, added: 0, antiochianOnly: [] };
}

/**
 * Coverage of one layer.
 *   baseDir    the base variable-sources/ (its translations/ and parish-texts/
 *              hold the committed layers)
 *   layersDir  the private root: <id>/<relPath> overlays, menaion-layers/<id>.json
 *   db         an open node:sqlite database with commemorations, stichera,
 *              troparia (general_menaion and blocks counted when present)
 *   layer      the layer id; chain its overlay ids, parent first
 */
function coverage({ baseDir, layersDir, db, layer = 'antiochian', chain = [layer] }) {
  const problems = [];
  const families = new Map();
  const fam = (book, family) => {
    const k = `${book}\u0000${family}`;
    if (!families.has(k)) families.set(k, newFamily(book, family));
    return families.get(k);
  };
  const excluded = [];

  // Node layers: every chain id, committed then private.
  const layerRoots = chain.flatMap(id => [
    { dir: path.join(baseDir, 'translations', id), label: `variable-sources/translations/${id}` },
    { dir: path.join(layersDir, id), label: `<layers>/${id}` },
  ]);
  const layerTrees = new Map(); // rel → [{ tree, pending:Set }]
  for (const { dir, label } of layerRoots) {
    for (const rel of jsonFiles(dir)) {
      const tree = readJSON(path.join(dir, rel), `${label}/${rel}`, problems);
      if (!isObj(tree)) continue;
      const pending = new Set(Object.keys(isObj(tree._fill?.pending) ? tree._fill.pending : {}));
      if (!layerTrees.has(rel)) layerTrees.set(rel, []);
      layerTrees.get(rel).push({ tree, pending });
    }
  }

  for (const rel of jsonFiles(baseDir)) {
    const rule = bookOf(rel);
    if (!rule) {
      const x = EXCLUDED.find(e => e.test.test(rel));
      if (!/^(translations|parish-texts|calendar)\//.test(rel)) excluded.push({ file: rel, why: x.why });
      continue;
    }
    const tree = readJSON(path.join(baseDir, rel), rel, problems);
    const layers = layerTrees.get(rel) || [];
    const baseKeys = new Set();
    for (const p of sungLeaves(tree)) {
      const ps = pathStr(p);
      baseKeys.add(ps);
      const f = fam(rule.book, familyOf(rule, rel, p));
      f.oca++;
      if (layers.some(l => isSung(getIn(l.tree, p)))) { f.antiochian++; continue; }
      f.missing.push(`${rel} ${ps}`);
      if (layers.some(l => l.pending.has(ps))) f.pending++;
    }
    for (const l of layers) {
      for (const p of sungLeaves(l.tree)) {
        if (!baseKeys.has(pathStr(p))) fam(rule.book, familyOf(rule, rel, p)).antiochianOnly.push(`${rel} ${pathStr(p)}`);
      }
    }
  }
  // A layer file with no base file at all.
  for (const [rel, layers] of layerTrees) {
    if (fs.existsSync(path.join(baseDir, rel))) continue;
    const rule = bookOf(rel) || { book: 'Other', family: 1 };
    for (const l of layers) for (const p of sungLeaves(l.tree)) fam(rule.book, familyOf(rule, rel, p)).antiochianOnly.push(`${rel} ${pathStr(p)}`);
  }

  // Menaion rows and the Menaion layer.
  const entries = [];
  for (const [file, label] of [
    [path.join(baseDir, 'parish-texts', `${layer}-menaion.json`), `variable-sources/parish-texts/${layer}-menaion.json`],
    [path.join(layersDir, 'menaion-layers', `${layer}.json`), `<layers>/menaion-layers/${layer}.json`],
  ]) {
    const data = readJSON(file, label, problems);
    if (Array.isArray(data?.entries)) entries.push(...data.entries.filter(e => e?.target?.kind === 'menaion'));
  }
  const rowKey = (month, day, title, h) => (h.table === 'stichera'
    ? `stichera\u0000${month}\u0000${day}\u0000${title}\u0000${h.section}\u0000${h.order}`
    : `troparia\u0000${month}\u0000${day}\u0000${title}\u0000${h.type}`);
  const replacements = new Map(); // rowKey → [expect sets]
  const addsAt = new Map();       // `${month}-${day}` → count
  const unmatched = [];           // entries with no base row
  for (const e of entries) {
    const c = e.target.commemoration;
    const h = e.target.hymn || {};
    if (!isObj(c) || (h.table !== 'stichera' && h.table !== 'troparia')) continue;
    if (e.kind === 'add') { addsAt.set(`${c.month}-${c.day}`, (addsAt.get(`${c.month}-${c.day}`) || 0) + 1); continue; }
    const k = rowKey(c.month, c.day, c.title, h);
    if (!replacements.has(k)) replacements.set(k, []);
    replacements.get(k).push(new Set(Array.isArray(e.target.expect) ? e.target.expect : []));
  }

  const seen = new Set();
  const famOfRow = (r, label) => {
    const book = r.pascha_offset == null ? ROW_BOOK : MOVABLE_BOOK;
    return fam(book, `${pad(r.month)}-${pad(r.day)} ${label}`);
  };
  const keyText = (r, rest) => `${pad(r.month)}-${pad(r.day)} "${r.title}" ${rest}`;
  const stichera = db.prepare(`SELECT c.month, c.day, c.title, c.pascha_offset, s.section, s."order" AS ord, s.text
    FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id ORDER BY c.month, c.day, c.title, s.section, s."order"`).all();
  for (const r of stichera) {
    const k = rowKey(r.month, r.day, r.title, { table: 'stichera', section: r.section, order: r.ord });
    seen.add(k);
    const f = famOfRow(r, r.section);
    f.oca++;
    const reps = replacements.get(k) || [];
    const sha = sha256(r.text);
    if (reps.some(x => x.has(sha))) { f.antiochian++; continue; }
    f.missing.push(keyText(r, `${r.section} ${r.ord}`));
    if (reps.length) f.detached++;
  }
  const troparia = new Map(); // key → { row, shas }
  for (const r of db.prepare(`SELECT c.month, c.day, c.title, c.pascha_offset, t.type, t.text
    FROM troparia t JOIN commemorations c ON c.id = t.commemoration_id ORDER BY c.month, c.day, c.title, t.type, t.pronoun`).all()) {
    const k = rowKey(r.month, r.day, r.title, { table: 'troparia', type: r.type });
    if (!troparia.has(k)) troparia.set(k, { row: r, shas: new Set() });
    troparia.get(k).shas.add(sha256(r.text));
  }
  for (const [k, { row: r, shas }] of troparia) {
    seen.add(k);
    const f = famOfRow(r, 'troparia');
    f.oca++;
    const reps = replacements.get(k) || [];
    if (reps.some(x => [...shas].some(s => x.has(s)))) { f.antiochian++; continue; }
    f.missing.push(keyText(r, r.type));
    if (reps.length) f.detached++;
  }
  for (const k of replacements.keys()) {
    if (seen.has(k)) continue;
    const [table, month, day, title, a, b] = k.split('\u0000');
    unmatched.push(`${table} ${pad(month)}-${pad(day)} "${title}" ${[a, b].filter(x => x !== undefined).join(' ')}`);
  }
  for (const [md, n] of addsAt) {
    const [month, day] = md.split('-');
    fam(ROW_BOOK, `${pad(month)}-${pad(day)} added`).added += n;
  }
  if (unmatched.length) fam(ROW_BOOK, '(no base row)').antiochianOnly.push(...unmatched);

  // Base rows no layer can hold yet (fill-layers: unlayerable).
  const notLayerable = {};
  for (const t of ['general_menaion', 'blocks']) {
    try { notLayerable[t] = db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n; } catch (_) {}
  }

  // Roll up by book.
  const byBook = new Map();
  const famList = [...families.values()].sort((a, b) => a.book.localeCompare(b.book) || a.family.localeCompare(b.family, 'en', { numeric: true }));
  for (const f of famList) {
    f.missing.sort();
    f.antiochianOnly.sort();
    if (!byBook.has(f.book)) {
      byBook.set(f.book, { book: f.book, oca: 0, antiochian: 0, missing: 0, pending: 0, detached: 0, added: 0, antiochianOnly: 0,
        families: { total: 0, full: 0, partial: 0, none: 0 } });
    }
    const b = byBook.get(f.book);
    b.oca += f.oca; b.antiochian += f.antiochian; b.missing += f.missing.length; b.pending += f.pending;
    b.detached += f.detached; b.added += f.added; b.antiochianOnly += f.antiochianOnly.length;
    if (f.oca) {
      b.families.total++;
      b.families[f.antiochian === f.oca ? 'full' : f.antiochian ? 'partial' : 'none']++;
    }
  }
  const order = [...BOOKS.map(b => b.book), 'Other', ROW_BOOK, MOVABLE_BOOK];
  const books = [...byBook.values()].sort((a, b) => order.indexOf(a.book) - order.indexOf(b.book));
  const totals = books.reduce((t, b) => {
    for (const k of ['oca', 'antiochian', 'missing', 'pending', 'detached', 'added', 'antiochianOnly']) t[k] += b[k];
    return t;
  }, { oca: 0, antiochian: 0, missing: 0, pending: 0, detached: 0, added: 0, antiochianOnly: 0 });

  return { layer, chain, totals, books, families: famList, notLayerable, excluded, problems };
}

// ── Printing (keys and counts only) ──────────────────────────────────────────

const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '-');

function familyLine(f) {
  const note = f.oca && !f.antiochian ? '  the OCA build serves this; Antiochian has nothing'
    : !f.oca ? '  Antiochian only' : '';
  const extra = [f.pending && `${f.pending} pending`, f.detached && `${f.detached} detached`, f.added && `${f.added} added`,
    f.antiochianOnly.length && `${f.antiochianOnly.length} Antiochian-only`].filter(Boolean).join(', ');
  return `${f.book} | ${f.family}: ${f.antiochian}/${f.oca}${extra ? ` (${extra})` : ''}${note}`;
}

function summary(report) {
  const lines = [`Antiochian coverage, layer ${report.layer} (chain ${report.chain.join(' → ')}): keys the OCA base has, and how many have Antiochian text`];
  const row = (cols) => cols.map((c, i) => (i ? String(c).padStart(11) : String(c).padEnd(18))).join('');
  lines.push(row(['book', 'OCA keys', 'Antiochian', 'covered', 'missing', 'pending', 'detached', 'fam full', 'fam part', 'fam none', 'added', 'Ant.-only']));
  for (const b of report.books) {
    lines.push(row([b.book, b.oca, b.antiochian, pct(b.antiochian, b.oca), b.missing, b.pending, b.detached,
      b.families.full, b.families.partial, b.families.none, b.added, b.antiochianOnly]));
  }
  const t = report.totals;
  lines.push(row(['TOTAL', t.oca, t.antiochian, pct(t.antiochian, t.oca), t.missing, t.pending, t.detached, '', '', '', t.added, t.antiochianOnly]));
  const nl = Object.entries(report.notLayerable).filter(([, n]) => n);
  if (nl.length) lines.push(`not layerable yet (the OCA build serves these; no Antiochian layer can hold them): ${nl.map(([k, n]) => `${k} ${n} rows`).join(', ')}`);
  if (report.excluded.length) lines.push(`excluded base files: ${report.excluded.length} (see --json)`);
  for (const p of report.problems) lines.push(`problem: ${p}`);
  return lines.join('\n');
}

// ── CLI ──────────────────────────────────────────────────────────────────────

const USAGE = 'usage: npm run antiochian:coverage -- [--layers <dir>] [--layer <id>] [--db <file>] [--families [<book>]] [--missing [<book>]] [--json <file>]';
const VALUED = new Set(['--layers', '--layer', '--db', '--json']);
const OPTIONAL_VALUE = new Set(['--families', '--missing']);

/** argv → { flag: value } (null: an optional value left out), or null on a
 *  bad command line. */
function parseArgs(args) {
  const o = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const v = args[i + 1];
    const isValue = typeof v === 'string' && !v.startsWith('--');
    if (VALUED.has(a)) {
      if (!isValue) return null;
      o[a] = v; i++;
    } else if (OPTIONAL_VALUE.has(a)) {
      o[a] = isValue ? v : null;
      if (isValue) i++;
    } else return null;
  }
  return o;
}

function main(argv) {
  const o = parseArgs(argv.slice(2));
  if (!o) { console.error(USAGE); return 2; }
  const layer = o['--layer'] || 'antiochian';
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(layer)) { console.error(`bad --layer ${layer}`); return 2; }
  const layersDir = path.resolve(o['--layers'] || path.join(ROOT, 'local-sources', 'variable-sources'));
  const dbFile = path.resolve(o['--db'] || path.join(ROOT, 'storage', 'oca.db'));
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(dbFile, { readOnly: true });
  let report;
  try {
    report = coverage({
      baseDir: path.join(ROOT, 'variable-sources'), layersDir, db, layer,
      chain: chainOf(layer, path.join(ROOT, 'fixed-texts', 'translations')),
    });
  } finally { db.close(); }

  console.log(summary(report));
  const famBook = o['--families'];
  if (famBook !== undefined) {
    console.log('');
    for (const f of report.families) if (!famBook || f.book === famBook) console.log(familyLine(f));
  }
  const missBook = o['--missing'];
  if (missBook !== undefined) {
    console.log('');
    for (const f of report.families) if (!missBook || f.book === missBook) for (const k of f.missing) console.log(`missing ${f.book} | ${k}`);
  }
  const json = o['--json'];
  if (json) {
    fs.mkdirSync(path.dirname(path.resolve(json)), { recursive: true });
    fs.writeFileSync(json, JSON.stringify(report, null, 1) + '\n');
    console.log(`report: ${json}`);
  }
  return 0;
}

if (require.main === module) {
  // exitCode, not exit(): exit() can cut a long listing piped to another
  // program before it is flushed.
  try { process.exitCode = main(process.argv); } catch (err) {
    console.error(`antiochian-coverage: ${err.message}`);
    process.exitCode = 1;
  }
}

module.exports = { coverage, summary, familyLine, parseArgs, sungLeaves, isSung, bookOf, familyOf, chainOf, BOOKS, EXCLUDED, COVERAGE_META };
