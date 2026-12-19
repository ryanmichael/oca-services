'use strict';

/**
 * Resolve a block's source address (`src`, GL-134) back to the text it names,
 * WITHOUT using any of the code that assigned it: the JSON file is read from
 * disk and walked by `path`; a row is fetched from storage/oca.db by its
 * positional key. Used by test/contracts/block-src-address.test.js and
 * scripts/src-coverage.js.
 *
 * Also defines what a VARIABLE block is, independently of `src`: a block
 * whose text is not one of the fixed texts. See isVariableBlock.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const VS = path.join(ROOT, 'variable-sources');

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const fileCache = new Map();
function readVs(file) {
  if (!fileCache.has(file)) {
    let data = null;
    try { data = JSON.parse(fs.readFileSync(path.join(VS, file), 'utf8')); } catch (_) {}
    fileCache.set(file, data);
  }
  return fileCache.get(file);
}

let db = null;
function openDb() {
  if (!db) {
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'), { readOnly: true });
  }
  return db;
}

/** The text an address names, or undefined when it names nothing. */
function resolveSrc(src) {
  if (!src || typeof src !== 'object') return undefined;
  if (src.kind === 'node') {
    let v = readVs(src.file);
    for (const k of src.path || []) { if (v == null) return undefined; v = v[k]; }
    if (typeof v === 'string') return v;
    if (v && typeof v.text === 'string') return v.text;
    // A node holding several hymns (the Sunday Antiphons of Degrees, printed
    // as one block): every string beneath it.
    if (v && typeof v === 'object') {
      const parts = [];
      const collect = (x) => {
        if (typeof x === 'string') parts.push(x);
        else if (Array.isArray(x)) x.forEach(collect);
        else if (x && typeof x === 'object') Object.entries(x).forEach(([k, y]) => { if (!k.startsWith('_')) collect(y); });
      };
      collect(v);
      return parts.length ? { parts } : undefined;
    }
    return undefined;
  }
  if (src.kind === 'row') {
    const d = openDb();
    let row;
    if (src.table === 'stichera') {
      row = d.prepare('SELECT text FROM stichera WHERE commemoration_id = ? AND section = ? AND "order" = ?')
        .get(src.commemoration, src.section, src.order);
    } else if (src.table === 'troparia') {
      row = d.prepare('SELECT text FROM troparia WHERE commemoration_id = ? AND type = ? AND pronoun = ?')
        .get(src.commemoration, src.type, src.pronoun);
    } else if (src.table === 'general_menaion') {
      // `field: 'verse'` names the row's own Aposticha verse, not its hymn.
      row = d.prepare('SELECT text, verse FROM general_menaion WHERE saint_type = ? AND section = ? AND "order" = ?')
        .get(src.saintType, src.section, src.order);
      if (row) {
        const raw = src.field === 'verse' ? row.verse : row.text;
        row = raw == null ? null
          : { text: src.name ? raw.replace(/\(name(?:\s+of\s+the\s+event\/Icon)?\)/gi, src.name) : raw };
      }
    } else if (src.table === 'blocks') {
      row = d.prepare(`SELECT b.text FROM blocks b LEFT JOIN source_files sf ON sf.id = b.source_file_id
                       WHERE (b.liturgical_key = ? OR b.date = ?) AND b.pronoun IS ? AND b.service = ?
                         AND b.section = ? AND b.block_order = ? AND sf.filename IS ?`)
        .get(src.key, src.key, src.pronoun, src.service, src.section, src.order, src.file);
    }
    return row ? row.text : undefined;
  }
  if (src.kind === 'code') {
    // A hymn whose text is written into a module (not a variable source a
    // translation layer can replace). Resolves to the file's source text; the
    // comparison below then asks whether the block's text is IN it.
    try { return { inFile: fs.readFileSync(path.join(ROOT, src.file), 'utf8') }; } catch (_) { return undefined; }
  }
  return undefined;
}

/**
 * Does the text an address resolved to produce the block's text? Equal after
 * whitespace normalisation, or one of the stated derivations:
 *   - a melody / condition note in front of a troparion is printed apart from
 *     it (menaion.js splitPodoben): the source ENDS with the block's text;
 *   - a cue ("Christ is born, glorify Him!…"): the block, less its trailing
 *     ellipsis, BEGINS the source;
 *   - kind 'code': the block's text is written in that file.
 */
const VERSE_MARK = /^V\.\s*(\(\d+\)\s*)?/;
const TRAILING_ALLELUIA = /[\s,;:]*Alleluia(?:[\s,]+Alleluia)*[.!]?\s*$/;
function matchesSource(blockText, resolved) {
  if (resolved === undefined || resolved === null) return false;
  // A psalm verse printed with its marker: "V. (8) <verse>".
  const b = norm(blockText).replace(VERSE_MARK, '');
  if (typeof resolved === 'object' && typeof resolved.inFile === 'string') {
    return norm(resolved.inFile.replace(/\\(.)/g, '$1')).includes(b);
  }
  if (typeof resolved === 'object' && Array.isArray(resolved.parts)) {
    // Several hymns printed as one block: each is in it, and nothing else is
    // but their "Antiphon N" headings.
    let rest = b;
    for (const p of resolved.parts) {
      const n = norm(p);
      if (!rest.includes(n)) return false;
      rest = rest.replace(n, ' ');
    }
    return norm(rest.replace(/Antiphon \d+/g, ' ')) === '';
  }
  const t = norm(resolved);
  if (t === b) return true;
  // A melody / condition note printed apart (menaion.js splitPodoben).
  if (b.length >= 20 && t.endsWith(b)) return true;
  // A cue: the hymn's opening words and an ellipsis.
  const cue = b.replace(/\s*(…|\.\.\.)$/, '');
  if (cue !== b && cue.length >= 4 && t.startsWith(cue)) return true;
  // The first of two koinonika sung as one: its own Alleluia refrain is sung
  // once, after the second (liturgy-parts/communion.js).
  if (TRAILING_ALLELUIA.test(t)) {
    const strip = (x) => x.replace(TRAILING_ALLELUIA, '').replace(/[.!?]$/, '');
    if (strip(t) === b.replace(/[.!?]$/, '')) return true;
  }
  // A fixed text sung after the hymn ("Christ is risen…" in Bright Week,
  // aposticha.js withAppended): the hymn, then only fixed text.
  if (b.startsWith(t) && b.length > t.length) {
    const tail = b.slice(t.length);
    const lines = String(blockText).split(/\n+/).map(norm).filter(Boolean);
    const fixed = fixedTexts();
    if (fixed.has(norm(tail)) || (lines.length > 1 && norm(lines.slice(1).join(' ')) === norm(tail)
        && lines.slice(1).every(l => fixed.has(l)))) return true;
  }
  return false;
}

// ── What a variable block is ────────────────────────────────────────────────
// Every string in the fixed texts (base and every committed overlay), and the
// Psalter. A block whose text is one of them, or a fixed text with a verse
// number / refrain around it, is fixed.
let fixedSet = null;
function fixedTexts() {
  if (fixedSet) return fixedSet;
  fixedSet = new Set();
  const add = (v) => {
    if (typeof v === 'string') { fixedSet.add(norm(v)); return; }
    if (Array.isArray(v)) { v.forEach(add); return; }
    if (v && typeof v === 'object') Object.values(v).forEach(add);
  };
  // Only the fixed texts Vespers, the Vigil, Matins and the Liturgy read. A
  // special service's own file repeats variable hymns (the Nativity Eve
  // Vesperal Liturgy holds the Nativity's Lord-I-Call stichera), and the
  // variant library holds parish wordings OF variable hymns: counting either
  // as fixed would excuse those hymns from carrying a src.
  const FOUR_SERVICES = /^(vespers|matins|liturgy|paschal-matins|paschal-hours)-fixed\.json$|^(psalter|kathismata)\.json$/;
  const walk = (dir, top) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'variant-library') walk(p, false); continue; }
      if (!e.name.endsWith('.json')) continue;
      if (!FOUR_SERVICES.test(e.name) && (top || /-fixed\.json$/.test(e.name))) continue;
      try { add(JSON.parse(fs.readFileSync(p, 'utf8'))); } catch (_) {}
    }
  };
  walk(path.join(ROOT, 'fixed-texts'), true);
  return fixedSet;
}

// The hymn classes GL-134 names: stichera, troparia, kontakia, prokeimena,
// canons, Beatitudes, apolytikia. Readings (orthocal; GL-118) and the Matins
// Gospel are not hymns and are not in scope.
const NOT_IN_SCOPE_SOURCES = new Set(['orthocal', 'gospel', 'eothinon-gospel']);
const BOOKS = new Set(['octoechos', 'menaion', 'triodion', 'pentecostarion', 'feast', 'general-menaion',
  'daily-propers', 'liturgy-defaults', 'seasonal-communion-hymns', 'parish', 'unknown']);

/** A block that sings a variable hymn. */
function isVariableBlock(b) {
  if (!b || typeof b.text !== 'string' || !b.text.trim()) return false;
  if (b.source && NOT_IN_SCOPE_SOURCES.has(b.source)) return false;
  // Hymns and psalm verses; and a choir response a book supplies (a feast
  // antiphon's refrain, the festal megalynarion at the dismissal).
  const bookResponse = b.type === 'response' && b.source && BOOKS.has(b.source);
  if (b.type !== 'hymn' && b.type !== 'verse' && !bookResponse) return false;
  if (b.missing || b.reserved) return false;
  // A fixed text sung several times, printed once with its count.
  const t = norm(b.text).replace(/\s*\((?:×\s*\d+|\d+\s*[x×]|thrice|twice)\)\s*$/i, '');
  if (fixedTexts().has(t)) return false;
  // The bare refrain, typed into the prokeimenon parts ("Alleluia, alleluia, alleluia!").
  if (/^(?:alleluia[\s,.!;]*)+$/i.test(t)) return false;
  // A fixed text with its verse number in front: "V. (8) Bring my soul…"
  const bare = t.replace(/^V\.\s*(\(\d+\)\s*)?/, '').replace(/^\(\d+\)\s*/, '');
  if (fixedTexts().has(bare)) return false;
  return true;
}

module.exports = { resolveSrc, matchesSource, isVariableBlock, norm, fixedTexts };
