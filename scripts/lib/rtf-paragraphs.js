'use strict';

// A small RTF reader for the Antiochian Guide's Word RTF files: it returns the
// document's paragraphs with the DIRECT formatting the files carry their
// meaning in (centred, underlined, bold, italic, caps, size, list, table cell).
// Styles and colours are ignored: in these files they mean nothing
// (projects/antiochian-liturgy/research/guide-inventory.md, C.1).
//
// Pure JavaScript, so the weekly conversion does not need macOS `textutil`.
//
//   readRtf(bufferOrLatin1String) → [{ text, runs, center, underline, bold,
//                                      italic, size, list, cell, arabic }]
//
// - `text` is whitespace-collapsed, with `\caps` runs upper-cased.
// - `underline` / `bold` / `italic` are true when EVERY letter has the mark.
// - `size` is the largest font size on a letter, in half-points (24 = 12 pt).
// - `cell` is the 0-based cell index inside a table row, else null.
// - `arabic` is true when most letters are Arabic.
// - `runs` are [{ text, b, i, ul }] for marks inside a paragraph (a slot).
//
// `\'hh` bytes decode through the charset of the run's font: cp1256 for
// `\fcharset178` (Arabic), cp1252 otherwise. `\uN` honours `\ucN`.

const DECODERS = {
  1252: new TextDecoder('windows-1252'),
  1256: new TextDecoder('windows-1256'),
};
const codepageOf = (charset) => (charset === 178 ? 1256 : 1252);

// Destinations whose content is never document text.
const SKIP = new Set([
  'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'headerl', 'headerr',
  'headerf', 'footer', 'footerl', 'footerr', 'footerf', 'fldinst', 'themedata',
  'colorschememapping', 'datastore', 'latentstyles', 'listtable', 'listoverridetable',
  'rsidtbl', 'xmlnstbl', 'mmathPr', 'pntext', 'pntxta', 'pntxtb', 'listtext',
  'generator', 'filetbl', 'revtbl', 'footnote', 'annotation', 'bkmkstart', 'bkmkend',
  'xe', 'tc', 'shp', 'shppict', 'nonshppict', 'wgrffmtfilter', 'pgdsctbl', 'docvar',
  'userprops', 'ftnsep', 'ftnsepc', 'aftnsep', 'aftnsepc', 'protusertbl', 'defchp',
  'defpap', 'passwordhash', 'panose', 'falt', 'template', 'atnid', 'atnauthor',
]);

const SYMBOLS = {
  line: ' ', tab: ' ', emdash: '—', endash: '–', lquote: '‘',
  rquote: '’', ldblquote: '“', rdblquote: '”', bullet: '•',
  emspace: ' ', enspace: ' ', qmspace: ' ',
};

const UNDERLINES = new Set(['ul', 'uld', 'uldash', 'uldashd', 'uldashdd', 'uldb', 'ulhwave',
  'ulldash', 'ulth', 'ulthd', 'ulthdash', 'ulthdashd', 'ulthdashdd', 'ulthldash', 'ululdbwave',
  'ulw', 'ulwave']);

const LETTER = /\p{L}/u;
const ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;

function initialState(deff) {
  return {
    // character
    b: false, i: false, ul: false, caps: false, hidden: false, fs: 24,
    f: deff, af: deff, rtl: false, uc: 1,
    // paragraph
    qc: false, intbl: false, ls: false,
    // destination
    skip: false, fonttbl: false,
  };
}

function readRtf(input) {
  const src = Buffer.isBuffer(input) ? input.toString('latin1') : String(input);
  if (!src.startsWith('{\\rtf')) throw new Error('not an RTF file');

  const deffMatch = /\\deff(\d+)/.exec(src.slice(0, 2000));
  const deff = deffMatch ? +deffMatch[1] : 0;
  const charsets = {};
  let fontBeingDefined = null;

  const stack = [];
  let st = initialState(deff);
  let groupStart = false;
  let ucSkip = 0;

  const paragraphs = [];
  let chars = [];          // [{ ch, b, i, ul, caps, fs }]
  let listMark = false;    // a \listtext / \pntext was seen in this paragraph
  let cellIndex = 0;

  const emit = (ch) => {
    if (st.skip || st.fonttbl || st.hidden) return;
    if (ucSkip > 0) { ucSkip--; return; }
    chars.push({ ch, b: st.b, i: st.i, ul: st.ul, caps: st.caps, fs: st.fs });
  };
  const emitByte = (byte) => {
    if (st.skip || st.fonttbl || st.hidden) return;
    if (ucSkip > 0) { ucSkip--; return; }
    const cs = charsets[st.rtl ? st.af : st.f];
    emit(DECODERS[codepageOf(cs)].decode(Buffer.from([byte])));
  };

  const flush = (cell) => {
    const runs = [];
    for (const c of chars) {
      const ch = c.caps ? c.ch.toUpperCase() : c.ch;
      const last = runs[runs.length - 1];
      if (last && last.b === c.b && last.i === c.i && last.ul === c.ul) last.text += ch;
      else runs.push({ text: ch, b: c.b, i: c.i, ul: c.ul, fs: c.fs });
    }
    // Marks are judged on the letters (or, in a line of digits like "(6:13-20)",
    // on whatever is not blank).
    const marked = chars.filter(c => LETTER.test(c.ch));
    const letters = marked.length ? marked : chars.filter(c => c.ch.trim());
    const text = runs.map(r => r.text).join('').replace(/[\s ]+/g, ' ').trim();
    paragraphs.push({
      text,
      runs: runs.map(({ text: t, b, i, ul }) => ({ text: t, b, i, ul })),
      center: st.qc,
      underline: letters.length > 0 && letters.every(c => c.ul),
      bold: letters.length > 0 && letters.every(c => c.b),
      italic: letters.length > 0 && letters.every(c => c.i),
      size: letters.reduce((m, c) => Math.max(m, c.fs), 0),
      list: st.ls || listMark,
      cell: cell == null ? (st.intbl ? cellIndex : null) : cell,
      arabic: marked.length > 0
        && marked.filter(c => ARABIC.test(c.ch)).length * 2 > marked.length,
    });
    chars = [];
    listMark = false;
  };

  const control = (word, param) => {
    const on = param === null || param !== 0;
    if (groupStart) {
      groupStart = false;
      if (word === 'fonttbl') { st.fonttbl = true; return; }
      if (SKIP.has(word)) {
        if (word === 'listtext' || word === 'pntext') listMark = true;
        st.skip = true;
        return;
      }
    }
    if (st.fonttbl) {
      if (word === 'f') fontBeingDefined = param;
      else if (word === 'fcharset' && fontBeingDefined !== null) charsets[fontBeingDefined] = param;
      return;
    }
    if (word in SYMBOLS) { emit(SYMBOLS[word]); return; }
    if (UNDERLINES.has(word)) { st.ul = on; return; }
    switch (word) {
      case 'par': if (!st.skip) flush(); return;
      case 'cell': case 'nestcell': if (!st.skip) { flush(cellIndex); cellIndex++; } return;
      case 'row': case 'nestrow': case 'trowd': cellIndex = 0; return;
      case 'pard': st.qc = false; st.intbl = false; st.ls = false; return;
      case 'plain':
        Object.assign(st, { b: false, i: false, ul: false, caps: false, hidden: false, fs: 24 });
        return;
      case 'qc': st.qc = true; return;
      case 'ql': case 'qr': case 'qj': case 'qd': st.qc = false; return;
      case 'intbl': st.intbl = true; return;
      case 'ls': case 'ilvl': st.ls = true; return;
      case 'b': st.b = on; return;
      case 'i': st.i = on; return;
      case 'ulnone': st.ul = false; return;
      case 'caps': case 'scaps': st.caps = on; return;
      case 'v': st.hidden = on; return;
      case 'fs': st.fs = param ?? 24; return;
      case 'f': st.f = param; return;
      case 'af': st.af = param; return;
      case 'rtlch': st.rtl = true; return;
      case 'ltrch': st.rtl = false; return;
      case 'uc': st.uc = param ?? 1; return;
      case 'u': {
        if (st.skip || st.fonttbl || st.hidden) { ucSkip = st.uc; return; }
        const n = param < 0 ? param + 65536 : param;
        if (ucSkip > 0) ucSkip = 0;
        emit(String.fromCodePoint(n));
        ucSkip = st.uc;
        return;
      }
      default: return;
    }
  };

  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === '{') {
      stack.push(st);
      st = { ...st };
      groupStart = true;
      i++;
      continue;
    }
    if (c === '}') {
      st = stack.pop() || st;
      if (!stack.length) break;
      groupStart = false;
      ucSkip = 0;
      i++;
      continue;
    }
    if (c === '\\') {
      const next = src[i + 1];
      if (next === '*') { if (groupStart) { st.skip = true; groupStart = false; } i += 2; continue; }
      if (next === "'") {
        groupStart = false;
        emitByte(parseInt(src.substr(i + 2, 2), 16));
        i += 4;
        continue;
      }
      if (next === '\\' || next === '{' || next === '}') { groupStart = false; emit(next); i += 2; continue; }
      if (next === '~') { groupStart = false; emit(' '); i += 2; continue; }
      if (next === '_') { groupStart = false; emit('-'); i += 2; continue; }
      if (next === '-') { groupStart = false; i += 2; continue; }      // optional hyphen
      if (next === '\r' || next === '\n') { groupStart = false; control('par', null); i += 2; continue; }
      const m = /^([a-zA-Z]{1,32})(-?\d{1,10})? ?/.exec(src.slice(i + 1, i + 50));
      if (!m) { groupStart = false; i += 2; continue; }
      const word = m[1];
      const param = m[2] === undefined ? null : parseInt(m[2], 10);
      i += 1 + m[0].length;
      if (word === 'bin') { groupStart = false; i += param || 0; continue; }
      control(word, param);
      continue;
    }
    if (c === '\r' || c === '\n') { i++; continue; }
    groupStart = false;
    const code = c.charCodeAt(0);
    if (code > 127) emitByte(code); else emit(c);
    i++;
  }
  if (chars.some(ch => ch.ch.trim())) flush();
  return paragraphs;
}

module.exports = { readRtf };
