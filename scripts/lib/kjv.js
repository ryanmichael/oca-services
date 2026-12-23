'use strict';

// The King James Version, by reference (GL-152).
//
// The Antiochian Guide prints its Gospel in the RSV, whose rights belong to
// the National Council of the Churches of Christ (a 500-verse, no-changes
// free-use rule; the 2026 Liturgy Gospels alone are about 1,200 verses). So
// the converters keep the Guide's TITLE and REFERENCE and take the words from
// the KJV (public domain in the US), never from the Guide. Ruling: Ryan,
// 2026-12-22, GL-152.
//
// Where the verses come from:
//   data/orthocal/YYYY-MM-DD.json   the OCA New Testament readings already
//                                   served (orthocal's KJV): every passage of
//                                   a Gospel or Apostol reading, by verse.
//   data/kjv-supplement.json        the few KJV verses no orthocal reading
//                                   carries, plus the KJV chapter lengths (a
//                                   range that crosses a chapter needs the
//                                   first chapter's last verse).
// A verse in both must agree, or the index refuses to load.
//
// The Old Testament (GL-153: the Vespers lessons of a weekend Eve of the
// Nativity or Theophany). data/orthocal's Old Testament lessons ARE the KJV:
// they match a public-domain KJV dataset on all 2,085 of their verses that
// dataset has (6 apparent differences are footnote words the dataset leaves
// in the verse; measured 2026-12-23, see data/kjv-supplement.json _otSource).
// So the canonical books are read, and Baruch (KJV Apocrypha; its 7 verses
// checked against eBible's "King James Version + Apocrypha", 2026-12-23).
// Wisdom and the Song of the Three Youths are not: unchecked, so a lesson
// from them stops the conversion.
//
// VERSIFICATION. A reference is the KJV's. Where the Guide numbers a lesson
// by another versification, `versification` in data/kjv-supplement.json maps
// the printed reference to the KJV's, with its evidence (Baruch 3:36-4:4 is
// the KJV's 3:35-4:4: the lesson begins "This is our God", KJV 3:35, and the
// OCA's own lection for that reading is 3:35-4:4).
//
// A reference that cannot be read or a verse that is not found THROWS: the
// conversion stops. It never falls back to the Guide's own text.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const ORTHOCAL = path.join(ROOT, 'data', 'orthocal');
const SUPPLEMENT = path.join(ROOT, 'data', 'kjv-supplement.json');

const LABEL = 'King James Version';

// The New Testament, in orthocal's book codes. `names` are matched against a
// normalized title or an inline book name ("+ Luke 8:8").
const BOOKS = [
  ['MAT', 'matthew'], ['MRK', 'mark'], ['LUK', 'luke'], ['JHN', 'john'], ['ACT', 'acts'],
  ['ROM', 'romans'], ['1CO', 'corinthians', 1], ['2CO', 'corinthians', 2], ['GAL', 'galatians'],
  ['EPH', 'ephesians'], ['PHP', 'philippians'], ['COL', 'colossians'],
  ['1TH', 'thessalonians', 1], ['2TH', 'thessalonians', 2], ['1TI', 'timothy', 1], ['2TI', 'timothy', 2],
  ['TIT', 'titus'], ['PHM', 'philemon'], ['HEB', 'hebrews'], ['JAS', 'james'],
  ['1PE', 'peter', 1], ['2PE', 'peter', 2], ['1JN', 'john', 1], ['2JN', 'john', 2], ['3JN', 'john', 3],
  ['JUD', 'jude'],
];
// The Old Testament (GL-153), KJV names. Kings by the KJV ("I Kings" = 1KI);
// the Septuagint's "Third/Fourth Book of Kings" is read in bookOfTitle.
const OT_BOOKS = [
  ['GEN', 'genesis'], ['EXO', 'exodus'], ['LEV', 'leviticus'], ['NUM', 'numbers'], ['DEU', 'deuteronomy'],
  ['JOS', 'joshua'], ['JDG', 'judges'], ['RUT', 'ruth'], ['1SA', 'samuel', 1], ['2SA', 'samuel', 2],
  ['1KI', 'kings', 1], ['2KI', 'kings', 2], ['JOB', 'job'], ['PRO', 'proverbs'],
  ['ISA', 'isaiah'], ['JER', 'jeremiah'], ['EZK', 'ezekiel'], ['DAN', 'daniel'], ['JOL', 'joel'],
  ['AMO', 'amos'], ['JON', 'jonah'], ['MIC', 'micah'], ['ZEP', 'zephaniah'], ['ZEC', 'zechariah'],
  ['MAL', 'malachi'], ['BAR', 'baruch'],
];
const NT_CODES = new Set(BOOKS.map(([c]) => c));
BOOKS.push(...OT_BOOKS);
// The Septuagint's four Books of Kings: 1-2 Samuel and 1-2 Kings of the KJV.
const LXX_KINGS = { first: '1SA', second: '2SA', third: '1KI', fourth: '2KI' };
const ORDINAL = { first: 1, second: 2, third: 3, '1': 1, '2': 2, '3': 3, i: 1, ii: 2, iii: 3 };
// Inline "III Kings" / "4 Kings" (the Septuagint's numbering) are 1-2 Kings.
const LXX_KINGS_NUM = { '3': '1KI', iii: '1KI', '4': '2KI', iv: '2KI' };
// A wrong ordinal ("Second Epistle to the Romans", "Epistle of St. Peter") matches no row: null.
const code = (name, n = null) => {
  const hit = BOOKS.find(([, nm, k]) => nm === name && (k || null) === n);
  return hit ? hit[0] : null;
};

const norm = (t) => String(t).toLowerCase()
  .replace(/[‘’‚‛']/g, "'").replace(/\bst\.?(?=\s)|\bsaint\b|\bholy\b|\bsaintly and pure\b/g, ' ')
  .replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * The book a reading's title names: "The reading from the Holy Gospel
 * according to St. Luke", "… the First Epistle of St. Paul to the
 * Corinthians", "St. Paul's Second Epistle to Timothy", "… the Acts of the
 * Apostles", "… the First Epistle of St. John". Null when it names none.
 */
function bookOfTitle(title) {
  const t = norm(title);
  let m;
  if ((m = /\bgospel according to (matthew|mark|luke|john)\b/.exec(t))) return code(m[1]);
  if (/\bacts\b/.test(t)) return code('acts');
  const ord = /\b(first|second|third)\b[^.]*?\bepistle\b/.exec(t);
  const n = ord ? ORDINAL[ord[1]] : null;
  // Paul's letters: "epistle … to (the) X".
  if ((m = /\bepistle\b.*?\bto (?:the )?(romans|corinthians|galatians|ephesians|philippians|colossians|thessalonians|timothy|titus|philemon|hebrews)\b/.exec(t))) {
    return code(m[1], n);
  }
  // The catholic letters: "epistle of (St.) James / Peter / John / Jude".
  if ((m = /\bepistle of (james|peter|john|jude)\b/.exec(t))) return code(m[1], n);
  // The Old Testament (GL-153): "… from Genesis", "… the Prophecy of Isaiah",
  // "… the book of Judges", "… Joshua the Son of Nun", "… the Fourth Book of
  // Kings" (the Septuagint's: 2 Kings of the KJV).
  if ((m = /\b(first|second|third|fourth) book of (?:the )?kings\b/.exec(t))) return LXX_KINGS[m[1]];
  if ((m = /\breading (?:is )?from (?:the )?(?:(?:prophecy|book) of (?:the )?(?:prophet )?)?([a-z]+)\b/.exec(t))) {
    const hit = OT_BOOKS.find(([, nm, k]) => nm === m[1] && !k);
    if (hit) return hit[0];
  }
  return null;
}

/** An inline book name in a reference ("Luke", "1 Cor", "II Timothy"), or null. */
function bookOfName(name) {
  // A digit may touch the name ("1Cor"); a Roman or word ordinal needs a space
  // ("Isaiah" is no "I saiah").
  const m = /^(?:([1-4])\s*|(iv|i{1,3}|first|second|third)\s+)?([a-z]+)\.?$/i.exec(String(name).trim());
  if (!m) return null;
  const num = (m[1] || m[2] || '').toLowerCase() || null;
  const word = m[3].toLowerCase();
  if (word === 'kings' && LXX_KINGS_NUM[num]) return LXX_KINGS_NUM[num];
  // ("4 Luke": no such number, so no book.)
  const n = num ? ORDINAL[num] : null;
  // A name or its first three letters or more ("Gal", "Cor"), when only one
  // book starts so; a numbered book needs its number.
  const hits = BOOKS.filter(([, nm, k]) => word.length >= 3 && nm.startsWith(word) && (k || null) === n);
  return hits.length === 1 ? hits[0][0] : null;
}

// ── The verse index ───────────────────────────────────────────────────────────

let INDEX = null;

/**
 * { verses: Map("MAT 5:3" → text), lengths: { MAT: [25, 23, …] } } from an
 * orthocal directory and a supplement file. A verse two sources give
 * differently refuses to load: the KJV has one text per verse.
 */
function buildIndex(orthocalDir, supplementFile) {
  const verses = new Map();
  const codes = new Set(BOOKS.map(([c]) => c));
  for (const f of fs.readdirSync(orthocalDir).filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort()) {
    const day = JSON.parse(fs.readFileSync(path.join(orthocalDir, f), 'utf8'));
    for (const r of day.readings) {
      for (const v of r.passage) {
        // The books above only (GL-153: the Old Testament ones checked to be
        // the KJV); Wisdom, the Song of the Three Youths and composite lessons
        // are left out.
        if (!codes.has(v.book)) continue;
        const k = `${v.book} ${v.chapter}:${v.verse}`;
        const text = v.content.trim();
        if (verses.has(k) && verses.get(k) !== text) throw new Error(`KJV index: ${k} differs between orthocal files`);
        verses.set(k, text);
      }
    }
  }
  const sup = JSON.parse(fs.readFileSync(supplementFile, 'utf8'));
  for (const [k, text] of Object.entries(sup.verses)) {
    if (!/^[1-3]?[A-Z]{2,3} \d+:\d+$/.test(k) || !codes.has(k.split(' ')[0])) throw new Error(`KJV supplement: bad key ${k}`);
    if (verses.has(k) && verses.get(k) !== text) throw new Error(`KJV supplement: ${k} disagrees with data/orthocal`);
    verses.set(k, text);
  }
  return { verses, lengths: sup.chapterLengths, versification: sup.versification || {} };
}

/** The repo's index, built once a process. */
const index = () => (INDEX = INDEX || buildIndex(ORTHOCAL, SUPPLEMENT));

// ── References ────────────────────────────────────────────────────────────────

/**
 * A reference → spans [{ book, from: { c, v }, to: { c, v } }]. The book is
 * the title's, unless a part names its own ("25:14-30, + Luke 8:8").
 *   "14:16-24"   "11:21-12:9"   "1:24-25, 57-68, 76, 80"
 *   "10:32-33, 37-38; 19:27-30"   "10:1, 5-8"   "24: 36-53"
 * Throws on anything else.
 */
function parseRef(ref, book) {
  const src = String(ref || '').trim().replace(/\.$/, '');
  if (!src) throw new Error('a reading with no reference');
  const spans = [];
  let chapter = null;
  for (const raw of src.split(/[;,]/)) {
    let part = raw.trim().replace(/^(?:\+|and\b)\s*/i, '');
    if (!part) throw new Error(`reference "${src}": an empty part`);
    const named = /^((?:[1-4]|iv|i{1,3})?\s*[a-z]+\.?)\s+(?=\d)/i.exec(part);
    if (named) {
      const b = bookOfName(named[1]);
      if (!b) throw new Error(`reference "${src}": no book "${named[1].trim()}"`);
      book = b;
      chapter = null;
      part = part.slice(named[0].length);
    }
    let m;
    if ((m = /^(\d+)\s*:\s*(\d+)(?:\s*[-–—]\s*(?:(\d+)\s*:\s*)?(\d+))?$/.exec(part))) {
      chapter = +m[1];
      const to = m[4] ? { c: m[3] ? +m[3] : chapter, v: +m[4] } : { c: chapter, v: +m[2] };
      spans.push({ book, from: { c: chapter, v: +m[2] }, to });
      chapter = to.c;
    } else if ((m = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec(part)) && chapter !== null) {
      spans.push({ book, from: { c: chapter, v: +m[1] }, to: { c: chapter, v: m[2] ? +m[2] : +m[1] } });
    } else {
      throw new Error(`reference "${src}": cannot read "${part}"`);
    }
  }
  for (const s of spans) {
    if (!s.book) throw new Error(`reference "${src}": no book (its title names no book the KJV store reads)`);
    if (s.to.c < s.from.c || (s.to.c === s.from.c && s.to.v < s.from.v)) throw new Error(`reference "${src}": a range that runs backwards`);
  }
  return spans;
}

/** The spans' verses, in order: [{ book, c, v, text }]. Throws naming every verse not found. */
function versesOf(spans) {
  const { verses, lengths } = index();
  const out = [], missing = [];
  for (const s of spans) {
    for (let c = s.from.c; c <= s.to.c; c++) {
      const first = c === s.from.c ? s.from.v : 1;
      let last = c === s.to.c ? s.to.v : null;
      if (last === null) {
        const len = lengths[s.book][c - 1];
        if (!len) throw new Error(`no KJV chapter length for ${s.book} ${c} (data/kjv-supplement.json)`);
        last = len;
      }
      for (let v = first; v <= last; v++) {
        const k = `${s.book} ${c}:${v}`;
        if (verses.has(k)) out.push({ book: s.book, c, v, text: verses.get(k) });
        else missing.push(k);
      }
    }
  }
  if (missing.length) {
    throw new Error(`no KJV text for ${missing.join(', ')} (add it to data/kjv-supplement.json)`);
  }
  return out;
}

/**
 * The KJV words for a reading the Guide prints as `title` + `ref`.
 *   joiner: between verses (' ' as the OCA Liturgy reading, '\n\n' as its Matins Gospel).
 * Returns { book, ref, text, verses, label }. Throws when it cannot resolve.
 */
function kjvReading(title, ref, { joiner = ' ' } = {}) {
  const titled = bookOfTitle(title);
  let spans = parseRef(ref, titled);
  // A reference that names its own book ("Colossians 3:4-11") must name the
  // title's. Baruch is read as "the Prophecy of Jeremiah" (Baruch was his
  // scribe; the OCA's lection is titled so too).
  const sameBook = (a, b) => a === b || (a === 'JER' && b === 'BAR');
  if (titled && !sameBook(titled, spans[0].book)) throw new Error(`reference "${String(ref).trim()}" names another book than its title`);
  // Another versification's reference → the KJV's (data/kjv-supplement.json).
  const printed = spanKey(spans);
  const mapped = index().versification[printed];
  if (mapped) spans = parseRef(mapped, null);
  const vs = versesOf(spans);
  const book = spans[0].book;
  return { book, ref: mapped || String(ref).trim(), ...(mapped ? { printedRef: String(ref).trim() } : {}),
    verses: vs, text: vs.map(v => v.text).join(joiner), label: LABEL };
}

/** Spans as one key: "BAR 3:36-4:4", "MAT 10:32-33; MAT 10:37-38". */
function spanKey(spans) {
  return spans.map(s => `${s.book} ${s.from.c}:${s.from.v}${
    s.to.c === s.from.c && s.to.v === s.from.v ? '' : `-${s.to.c === s.from.c ? '' : `${s.to.c}:`}${s.to.v}`}`).join('; ');
}

/** What a KJV reading block carries: its label, and its own _source (it wins over the Guide file's). */
const tags = (kjv) => ({ label: LABEL, translation: LABEL,
  _source: `${LABEL} (public domain), ${kjv.book} ${kjv.ref}: data/orthocal, data/kjv-supplement.json` });

// The reading sections a propers file may carry, and how the base joins verses there.
const READING_SECTIONS = { 'Epistle Reading': ' ', 'Gospel Reading': ' ', 'Matins Gospel': '\n\n' };
const REF_RE = /^\(?\s*(?:(?:[1-3]|i{1,3})?\s*[A-Za-z]+\.?\s+)?\d+\s*:\s*\d+[\d\s:,;+\-–—A-Za-z.]*\)?\.?$/;

/**
 * Re-reads the readings of a propers file written before GL-152 (or by hand):
 * in each reading section, the block that holds the reading's words (id
 * ending "-text") gets the KJV's words for the section's reference rubric and
 * title ("The reading from …"). Found by SHAPE, not id, so the 12-13 demo
 * file's `aoc-*` blocks are read too. Mutates `propers`.
 * Returns { readings: [{ section, book, ref, verses }], errors: [string] }:
 * a section whose reading cannot be resolved is an error, and the caller must
 * not write the file (the Guide's words would stay).
 */
function rewriteReadings(propers) {
  const readings = [], errors = [];
  for (const [section, joiner] of Object.entries(READING_SECTIONS)) {
    const blocks = propers.sections[section];
    if (!blocks) continue;
    const real = blocks.filter(b => typeof b.text === 'string');
    const text = real.filter(b => /-text$/.test(b.id));
    if (!text.length) continue;   // only keeps: the base's (OCA, KJV) reading
    try {
      if (text.length > 1) throw new Error('more than one reading text block');
      const ref = real.find(b => REF_RE.test(b.text.trim()));
      const title = real.find(b => /^The reading (?:is )?from /i.test(b.text.trim()));
      if (!ref) throw new Error('no reference rubric');
      const kjv = kjvReading(title ? title.text : '', ref.text.trim().replace(/^\(|\)\.?$/g, ''), { joiner });
      Object.assign(text[0], { text: kjv.text }, tags(kjv));
      readings.push({ section, book: kjv.book, ref: kjv.ref, verses: kjv.verses.length });
    } catch (err) {
      errors.push(`${section}: ${err.message}`);
    }
  }
  if (!errors.length && readings.length) propers.scripture = { translation: LABEL, readings };
  return { readings, errors };
}

module.exports = { kjvReading, rewriteReadings, bookOfTitle, bookOfName, parseRef, versesOf, tags, LABEL,
  READING_SECTIONS, buildIndex, spanKey, NT_CODES, _index: index };
