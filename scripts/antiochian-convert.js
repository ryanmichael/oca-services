#!/usr/bin/env node
'use strict';

// Turns one "Divine Liturgy Variables" (READ) file from the Antiochian Online
// Liturgical Guide into a day's propers file (see
// server-lib/overlays/jurisdiction-propers.js for the shape). A Vespers (VESP)
// or Litia/Artoklasia (LITART, LITIA) file goes through
// scripts/lib/antiochian-vespers.js (GL-074) and is written under `vespers/`
// or `litia/` instead of `liturgy/`. An Orthros (ORTHROS) file goes through
// scripts/lib/antiochian-orthros.js (GL-080) and is written under `matins/`.
// A Royal Hours file of the Nativity or the Theophany goes through
// scripts/lib/antiochian-royal-hours.js (GL-087) and is written under
// `royal-hours/`, keyed by the morning the Hours are served (a named file
// takes --date, or --year for that civil year's Hours).
// A Vesperal Liturgy file of the Nativity or Theophany Eve ("Vesp LIT") goes
// through scripts/lib/antiochian-vesperal-liturgy.js (GL-154) and is written
// under `vesperal-liturgy/`, keyed by the Eve (a weekday).
//
//   node scripts/antiochian-convert.js <file.rtf> [--out <dir>] [--force]
//        [--date YYYY-MM-DD | --year YYYY]
//        [--etag <etag> --last-modified <http-date>] [--url <url>]
//
// The input and the output are LICENSED TEXT. The output goes to
// local-sources/ (git-ignored) or to a directory outside the checkout, and
// nothing printed here carries the text: errors name a heading or a part.
//
// It refuses rather than guesses: an unknown heading or a missing part stops
// the run, so a new shape in the Guide cannot silently drop a hymn.
//
// The heading map, markup and edge cases follow
// projects/antiochian-liturgy/research/guide-inventory.md (C.2-C.5):
//   antiphons (feasts, afterfeasts, Pentecostarion), the eisodikon, apolytikia
//   (with the patron rubric as a SLOT), kontakia, the anti-trisagion, the
//   Epistle with its unlabelled prokeimenon, the Gospel (both read in the
//   King James Version by their printed reference, never in the Guide's own
//   words: GL-152, scripts/lib/kjv.js), the megalynarion
//   ("instead of It is truly meet"), koinonikon, the post-communion hymn, the
//   dismissal (with the patron placeholder as a SLOT), notes.
// Bilingual files: the English column only.
//
// Weekdays (GL-086): antiphons printed as plain paragraphs (each psalm verse,
// the refrain once, "(Refrain)", a "Glory… Both now…" cue) are read verse by
// verse; a weekday file that prints no First and no Third Antiphon takes the
// daily antiphons, and one that names the weekday eisodikon without printing
// it takes that, from the weekday template (licensed; written by
// scripts/antiochian/weekday-liturgy.js into local-sources/; --template
// <file> or --no-template override where it is looked for).
//
// THE DATE COMES FROM THE FILE NAME, never the header (headers can be wrong).
// An undated feast file (`Aug 15 READ.rtf`) needs --year; a named one
// (`9-Paschal-READ.rtf`) needs --date. Same-name feast files are re-uploaded
// every year with changed text, so every output records the input's ETag,
// Last-Modified (upload time) and sha256: from a `<file>.headers` sidecar
// (`curl -D <file>.headers -o <file> <url>`), a `<file>.meta.json`
// ({ etag, lastModified, url, retrieved }), or --etag / --last-modified.
// Without them the run stops (--no-provenance overrides, and says so).
//
// RTF is read directly (scripts/lib/rtf-paragraphs.js): no macOS `textutil`.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readRtf } = require('./lib/rtf-paragraphs');
const { checkPropers } = require('./antiochian-check');
const { kjvReading, tags: kjvBlockTags, LABEL: KJV_LABEL } = require('./lib/kjv');

const ROOT = path.resolve(__dirname, '..');
const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const TONE_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const TONE_ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const PLAGAL = { first: 5, second: 6, fourth: 8 };
const SMALL_WORDS = new Set(['of', 'the', 'in', 'and', 'for', 'to', 'on', 'a', 'at', 'from']);
const SPEAKERS = 'Priest|Deacon|Choir|People|Reader|Clergy';

const pad = (n) => String(n).padStart(2, '0');

// ── The file name ─────────────────────────────────────────────────────────────

/**
 * The TYPE suffix (inventory A.3): READ (Liturgy Variables), VESP (Great,
 * Daily, Lenten Sunday or Sunday-evening Vespers), LITART / LITIA (the
 * Litia and Artoklasia insert), and the kinds named below. Anything else is
 * refused, including the 2020 reader's services (`Readers VESP`).
 */
function fileType(base) {
  // Little Compline of the Lenten evenings (GL-096): the Akathist Fridays, the
  // 5th week's Great Canon, the eve of Lazarus Saturday
  // (scripts/lib/antiochian-little-compline.js).
  if (require('./lib/antiochian-little-compline').isLittleComplineName(base)) return 'littleCompline';
  // Great Compline with the Great Canon (GL-095): a night's quarter of the
  // canon is the input; it reads the service file beside it
  // (scripts/lib/antiochian-compline.js). The service file alone is no night.
  const C = require('./lib/antiochian-compline');
  if (C.isQuarterName(base)) return 'greatCompline';
  if (C.isServiceName(base)) {
    throw new Error(`"${base}" is the Great Compline service: convert a night's quarter of the Great Canon (it reads this file)`);
  }
  // The Royal (Great) Hours (GL-087): scripts/lib/antiochian-royal-hours.js.
  if (/(^|[\s_-])Royal[\s_-]+Hours([\s_-]|$)/i.test(base)) return 'royalHours';
  // The weekly Presanctified variables (GL-094): scripts/lib/antiochian-presanctified.js.
  if (/(^|[\s_-])PRESAN([\s_-]|$)/i.test(base)) return 'presanctified';
  // The Vesperal Liturgy ("Vesp LIT", "Vesperal-LIT", GL-154):
  // scripts/lib/antiochian-vesperal-liturgy.js (the Nativity and Theophany Eves).
  if (/(^|[\s_-])Vesp(?:eral)?[\s_-]+LIT(?:urgy)?([\s_-]|$)/i.test(base)) return 'vesperalLiturgy';
  if (/(^|[\s_-])(READ|Variables)([\s_-]|$)/i.test(base)) return 'read';
  if (/(^|[\s_-])(LITART|LITIA)([\s_-]|$)/i.test(base)) return 'litia';
  if (/(^|[\s_-])VESP([\s_-]|$)/i.test(base) && !/VESP[\s_-]+LIT/i.test(base)) {
    if (/\bReaders?\b/i.test(base)) throw new Error(`"${base}" is a reader's service: not built`);
    return 'vespers';
  }
  // "2-Theophany Great VESPERS": the weekend Eve's Great Vespers with the
  // readings (GL-153), the Guide's second edition of the VESP file. Only a
  // name that declares a Lord's-feast Eve: other "Vespers" names are not built.
  if (/(^|[\s_-])Great[\s_-]+VESPERS([\s_-]|$)/i.test(base) && require('./lib/antiochian-vespers').lordsFeastOfName(base)) {
    return 'vespers';
  }
  // Orthros (GL-080): Sunday, Festal, Saturday and Daily Orthros. Holy Week
  // Matins prints the full canon and is Phase 6; the 2020 reader's Orthros is
  // another service. `ORTHROS1` is a duplicate upload (C.5, 12).
  if (/(^|[\s_-])ORTHROS1?([\s_-]|$)/i.test(base)) {
    if (/\bReaders?\b/i.test(base)) throw new Error(`"${base}" is a reader's service: not built`);
    if (/\bHoly[\s_-]+(?:Mon|Tues|Wednes|Thurs|Fri|Satur)day\b|\bBridegroom\b/i.test(base)) {
      throw new Error(`"${base}" is Holy Week Matins (the full canon): not built`);
    }
    return 'orthros';
  }
  throw new Error(`"${base}" is not a Divine Liturgy Variables (READ), Vespers (VESP), Litia (LITART), Orthros (ORTHROS), Presanctified (PRESAN) or Vesperal Liturgy (Vesp LIT) file name, nor a Royal Hours one, a quarter of the Great Canon or a Little Compline one`);
}

/**
 * What the Guide's file name says (inventory A.2): the type, the family, the
 * date it carries, and the variant modifiers. Throws on a type not built.
 * VESP and LITART files are filed under the CIVIL EVENING (A.4): that is the
 * date the Vespers route asks for, so it is the output's date too.
 */
function nameInfo(filename) {
  const base = path.basename(filename).replace(/\.(rtf|pdf|docx?)$/i, '').trim();
  const type = fileType(base);
  const info = {
    base, type, family: 'named', month: null, day: null, year: null,
    bilingual: /\bBilingual\b/i.test(base),
    transfer: /\s(Tr|TR)(\s|$)/.test(base),
    liturgyVariant: /READ[\s_-]+BASIL/i.test(base) ? 'basil' : /READ[\s_-]+JOHN/i.test(base) ? 'john' : null,
    duplicate: /\(\d\)|\bTEST\b|[-_]Test\b|_CK\b|\bREAD ?1\b|\bORTHROS ?1\b/i.test(base),
  };
  let m;
  if ((m = /^(\d{2})-(\d{2})-(\d{4})\s/.exec(base))) {
    Object.assign(info, { family: 'legacy', month: +m[1], day: +m[2], year: +m[3] });
  } else if ((m = /^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})\s/.exec(base)) && MONTHS[m[1].toLowerCase()]) {
    Object.assign(info, { family: 'dated', month: MONTHS[m[1].toLowerCase()], day: +m[2], year: +m[3] });
  } else if ((m = /^([A-Za-z]+)\s+(\d{1,2})\s/.exec(base)) && MONTHS[m[1].toLowerCase()]) {
    Object.assign(info, { family: 'mmdd', month: MONTHS[m[1].toLowerCase()], day: +m[2] });
  }
  if (info.month && (info.month < 1 || info.month > 12 || info.day < 1 || info.day > 31)) {
    throw new Error(`"${base}": no such month and day`);
  }
  return info;
}

/** The service date: from the name, completed or checked by --year / --date. */
function dateFor(info, { date = null, year = null } = {}) {
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('--date must be YYYY-MM-DD');
  if (info.family === 'named') {
    if (!date) throw new Error(`"${info.base}" carries no date: pass --date YYYY-MM-DD`);
    return date;
  }
  const y = info.year || year || (date && +date.slice(0, 4));
  if (!y) throw new Error(`"${info.base}" carries no year (same-name feast files change yearly): pass --year`);
  const fromName = `${y}-${pad(info.month)}-${pad(info.day)}`;
  if (date && date !== fromName) throw new Error(`--date ${date} disagrees with the file name (${fromName})`);
  if (year && info.year && +year !== info.year) throw new Error(`--year ${year} disagrees with the file name`);
  return fromName;
}

// ── Headings ──────────────────────────────────────────────────────────────────

const normHeading = (t) => t.toUpperCase()
  .replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"')
  .replace(/[‐-―]/g, '-').replace(/&/g, ' AND ').replace(/\*/g, '')
  .replace(/\s+/g, ' ').replace(/[\s:.]+$/, '').trim();

const KEYWORDS = ['APOLYTIKION', 'KONTAKION', 'KOINONIKON', 'MEGALYNARION', 'EISODIKON',
  'ANTIPHON', 'DISMISSAL', 'RESURRECTIONAL', 'TRISAGION', 'PROCESSION', 'PRONUNCIATION'];

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length][b.length];
}

/** Misspelt keywords (edge case 2) are read as the keyword. */
const fuzz = (h, keywords = KEYWORDS) => h.split(' ').map(w => {
  if (w.length < 7 || keywords.includes(w)) return w;
  const k = keywords.find(K => Math.abs(K.length - w.length) <= 2 && lev(w, K) <= (K.length >= 9 ? 2 : 1));
  return k || w;
}).join(' ');

/** "… IN TONE FOUR" / "… IN THE PLAGAL OF THE FIRST TONE" → { title, tone }. */
function splitTone(h) {
  const pats = [
    [/\s*\bIN (?:THE )?TONE (\w+)$/, (w) => TONE_WORDS.indexOf(w) + 1 || +w || null],
    [/\s*\bIN THE (\w+) TONE$/, (w) => TONE_ORDINALS.indexOf(w) + 1 || null],
    [/\s*\bIN THE PLAGAL (?:OF THE )?(\w+) TONE$/, (w) => PLAGAL[w] || null],
    [/\s*\bIN THE GRAVE TONE$/, () => 7],
  ];
  for (const [re, f] of pats) {
    const m = re.exec(h);
    if (m) {
      const tone = f((m[1] || '').toLowerCase());
      if (tone >= 1 && tone <= 8) return { title: h.slice(0, m.index).trim(), tone };
    }
  }
  return { title: h, tone: null };
}

/** The heading's kind, or null for a heading this converter does not know. */
function classify(text) {
  // A melody printed after the heading: "APOLYTIKION OF X IN TONE THREE (**melody**)".
  const mel = /\s*\(\s*\*\*\s*(.+?)\s*\*\*\s*\)\s*$/.exec(text);
  const raw = mel ? text.slice(0, mel.index) : text;
  // "THE EPISTLE (For St. George)": the reading's attribution, printed in the heading.
  const fr = /\s*\(\s*(For\b[^)]*?)\s*\)\s*$/i.exec(raw);
  const h = fuzz(normHeading(raw));
  const { title, tone } = splitTone(h);
  const k = (kind, extra = {}) => ({ kind, heading: title, tone, ...(mel ? { melody: mel[1] } : {}), ...extra });
  let m;
  // Notes and sermons, printed for the clergy: never sung.
  if (/^(?:A )?(?:SPECIAL )?NOTES? (?:ON|FOR|ABOUT|REGARDING)\b/.test(title)) return k('note');
  if (/\b(?:SERMON|HOMILY)\b/.test(title)) return k('note');
  // A sub-title or byline under a note heading ("As done on …", "By Fr. …"):
  // the parser accepts it only under a note.
  if (/^AS (?:IS )?DONE\b|^BY (?:FR|FATHER|ST|SAINT|METROPOLITAN|ARCHBISHOP|BISHOP)\b/.test(title)) return k('subtitle');
  // The memorial Trisagion that follows the Liturgy on Soul Saturdays
  // (after "Blessed be the Name of the Lord"): its own service, not the
  // Little Entrance troparia or the Liturgy's Trisagion hymn.
  if (/\bTRISAGION\b/.test(title) && !/\bANTI-? ?TRISAGION\b/.test(title)
    && /\b(?:SOULS?|DEPARTED|MEMORIAL)\b/.test(title)) return k('memorial', { part: 'opening' });
  if ((m = /^(?:THE )?(TROPARIA|LITANY|PRAYERS?) FOR THE DEPARTED$/.exec(title))) {
    return k('memorial', { part: m[1].toLowerCase() });
  }
  if (/^VARIOUS ARRANGEMENTS OF\b/.test(title)) return k('paschalOpening');
  if ((m = /^(?:THE )?(FIRST|SECOND|THIRD) ANTIPHON\b/.exec(title))) {
    return k('antiphon', { n: ['FIRST', 'SECOND', 'THIRD'].indexOf(m[1]) + 1 });
  }
  if (/\bEISODIKON\b|\bENTRANCE HYMN\b/.test(title)) return k('entrance');
  if (/\bPOST-? ?COMMUNION\b|\bWE HAVE SEEN\b/.test(title)) return k('postCommunion');
  if (/\bKOINONIKON\b|\bCOMMUNION HYMN\b/.test(title)) return k('koinonikon');
  if (/\bMEGALYNARION\b|\bTRULY MEET\b|\bHIRMOS\b/.test(title)) {
    return k('megalynarion', { basil: /\bBASIL\b/.test(title) });
  }
  if (/\bANTI-? ?TRISAGION\b|\bINSTEAD OF THE TRISAGION\b/.test(title)) return k('trisagion');
  if (/\b(APOLYTIKION|APOLYTIKIA|TROPARION)\b/.test(title)) {
    return k('apolytikion', { role: /\bRESURRECTIONAL\b/.test(title) ? 'resurrection' : 'proper' });
  }
  if (/\bKONTAKION\b/.test(title)) return k('kontakion');
  const reading = fr ? title.replace(/\s*\(FOR\b[^)]*\)$/, '') : title;
  const forLine = fr ? { for: fr[1] } : {};
  if (/^(?:THE )?EPISTLE(?: READING)?$/.test(reading)) return k('epistle', forLine);
  if (/^(?:THE )?(?:HOLY )?GOSPEL(?: READING)?$/.test(reading)) return k('gospel', forLine);
  if (/^(?:THE )?(?:GREAT )?DISMISSAL$/.test(title)) return k('dismissal');
  if (/^(?:THE )?PROCESSION OF THE (?:HOLY |PRECIOUS )?CROSS\b/.test(title)) return k('note');
  if (/^NOTES?$|^PRONUNCIATION GUIDE$/.test(title)) return k('note');
  return null;
}

// ── Paragraphs ────────────────────────────────────────────────────────────────

const allCaps = (t) => (t.match(/\p{L}/gu) || []).length >= 3 && !/\p{Ll}/u.test(t);

/**
 * The English paragraphs, with headings found (inventory C.2) and wrapped
 * headings merged (edge case 1). In the title block a heading must be
 * centred and underlined; after the first heading a centred ALL-CAPS line, or
 * a centred bold 14 pt line ("Procession of the Holy Cross"), is one too.
 * `isHeading(p, seenHeading)` replaces that rule (the bilingual Vespers files
 * set their headings in centred bold, not underlined).
 */
function englishParagraphs(paras, classifyHeading = classify, isHeading = null) {
  const out = [];
  let seenHeading = false;
  for (const p of paras) {
    if (!p.text || p.arabic || (p.cell !== null && p.cell > 0)) continue;   // bilingual: English column
    const heading = isHeading ? isHeading(p, seenHeading) : p.center && (
      (p.underline && /\p{L}/u.test(p.text))
      || (seenHeading && !p.italic && allCaps(p.text))
      || (seenHeading && p.bold && p.size >= 28));
    if (heading) {
      const prev = out[out.length - 1];
      if (prev && prev.heading && !prev.hasBody
        && (/^IN (THE )?(\w+ )*TONE\b/i.test(p.text.trim())
          || (!classifyHeading(prev.text) && classifyHeading(`${prev.text} ${p.text}`)))) {
        prev.text = `${prev.text} ${p.text}`;
        continue;
      }
      seenHeading = true;
    }
    if (out.length && !heading) out[out.length - 1].hasBody = true;
    out.push({ ...p, heading: !!heading });
  }
  return out;
}

const NOTICE = /(Copyright|©)/i;
const NOTICE_TOO = /(Holy Transfiguration|All rights reserved|used with permission|^Portions of)/i;

/** What a body line is. */
function lineOf(p) {
  const t = p.text;
  let m;
  if ((m = new RegExp(`^(${SPEAKERS})\\s*:\\s*(.*)$`).exec(t))) {
    return { kind: 'speaker', speaker: m[1].toLowerCase(), text: m[2] };
  }
  if (p.italic && /^(Glory|Both now|Now and ever)\b/i.test(t)) return { kind: 'doxology', text: t };
  if ((m = /^(?:Verse|Stichos)\s*(\d*)\s*[.:]\s*(.*)$/i.exec(t))) return { kind: 'verse', n: m[1] ? +m[1] : null, text: m[2] };
  if ((m = /^Refrain\s*[:.]?\s*(.*)$/i.exec(t))) return { kind: 'refrain', text: m[1] };
  if (/^\(\s*Refrain\s*\)\.?$/i.test(t)) return { kind: 'refrain', text: '' };
  if ((m = /^\(\s*(thrice|twice|three times|forty times|\w+ times)\s*\)\.?$/i.exec(t))) return { kind: 'repeat', text: m[1].toLowerCase() };
  if (/^\(\s*\*\*.*\*\*\s*\)$/.test(t)) return { kind: 'melody', text: t.replace(/^\(\s*\*\*\s*|\s*\*\*\s*\)$/g, '') };
  if (/^(For|From) .+\bTone \w+\.?$/i.test(t) && !p.italic) return { kind: 'label', text: t };
  if (p.list || p.italic || /^\(.*\)$/.test(t)) {
    return { kind: 'instruction', text: t, patron: /\bpatron\b/i.test(t), doNot: /\bdo not\b/i.test(t),
      postCommunion: /post-?\s?communion|we have seen/i.test(t) };
  }
  return { kind: 'text', text: t };
}

// ── Parse ─────────────────────────────────────────────────────────────────────

const HYMN_KINDS = new Set(['apolytikion', 'kontakion', 'entrance', 'trisagion', 'megalynarion',
  'koinonikon', 'postCommunion', 'paschalOpening', 'note', 'antiphon']);
const ONCE = new Set(['epistle', 'gospel', 'dismissal', 'antiphon', 'entrance', 'trisagion']);

/** Splits the paragraphs into header, groups (one per heading), notice and instructions. */
function parse(paras) {
  const d = {
    header: [], groups: [], instructions: [], notice: [],
    patronTroparion: null, troparia: [],
  };
  let g = null;           // the current group
  let inNotice = false;
  const seen = new Set();

  for (const p of englishParagraphs(paras)) {
    const t = p.text;
    if (p.heading) {
      const c = classify(t);
      if (!c) throw new Error(`unknown heading "${normHeading(t)}"`);
      if (c.kind === 'subtitle') {
        // "As done on …" / "By Fr. …" under a note's heading: a line of the note.
        if (!g || g.kind !== 'note') throw new Error(`unknown heading "${normHeading(t)}"`);
        g.items.push({ type: 'hymn', text: t, closed: true });
        continue;
      }
      if (c.kind === 'memorial' && !seen.has('gospel')) {
        throw new Error(`"${normHeading(t)}" before the readings: this shape is not built`);
      }
      const key = c.kind === 'antiphon' ? `antiphon${c.n}` : c.kind;
      if (ONCE.has(c.kind) && seen.has(key)) {
        throw new Error(`a second ${c.kind === 'antiphon' ? `antiphon ${c.n}` : c.kind}: this shape is not built`);
      }
      seen.add(key);
      inNotice = false;
      g = { ...c, items: [], melody: c.melody || null, label: null, at: t };
      if (c.kind === 'epistle' || c.kind === 'gospel') Object.assign(g, { verses: [], title: null, lines: [], for: c.for || null });
      d.groups.push(g);
      if (c.kind === 'apolytikion') d.troparia.push(g);
      continue;
    }
    if ((NOTICE.test(t) && NOTICE_TOO.test(t)) || /^Portions of the .*Copyright/.test(t)) inNotice = true;
    if (inNotice) { d.notice.push(t); continue; }

    const line = lineOf(p);
    const beforeReadings = !g || ['apolytikion', 'kontakion', 'entrance', 'antiphon', 'paschalOpening'].includes(g.kind);
    if (line.kind === 'instruction' && line.patron && beforeReadings) {
      // The Guide's standing rubric: sing the patron's apolytikion here (a
      // SLOT the parish fills), or, on great feasts, do NOT.
      if (line.doNot) d.patronTroparion = false;
      else { d.patronTroparion = true; d.troparia.push({ kind: 'patron', text: t }); }
      continue;
    }
    if (!g) {
      // The title block is centred; anything else before the first heading
      // (the little-entrance rubric of an ordinary Sunday) is an instruction.
      if (line.kind === 'instruction' || !p.center) d.instructions.push({ before: 'first heading', text: t });
      else d.header.push(t);
      continue;
    }
    if (g.kind === 'epistle' || g.kind === 'gospel') readingLine(g, p, line, d);
    else if (g.kind === 'dismissal') dismissalLine(g, p, line, d);
    else if (g.kind === 'memorial') memorialLine(g, p, line, d);
    else if (HYMN_KINDS.has(g.kind)) {
      const moved = hymnLine(g, p, line, d);
      if (moved) g = moved;
    } else throw new Error(`no reader for "${g.kind}"`);
  }
  return d;
}

// The antiphons as the feast and weekday files print them (GL-086): each psalm
// verse its own plain paragraph with no "Verse N." label, the refrain once
// ("Refrain: …") after the first verse and "(Refrain)" after the later ones,
// and the doxology as a cue paragraph, "Glory… Both now…", followed on the
// same line by "(Refrain)" or by the opening words of "O only-begotten Son"
// (226 + 226 files of the archive, the only two forms). A weekday file prints
// the Second Antiphon refrain alone, centred, and no verses. "Glory and riches
// …" (a psalm verse, 12 files) is not the cue: the cue has its ellipses.
const DOXOLOGY_CUE = /^(Glory\s*(?:…|\.{3})\s*Both now\s*(?:…|\.{3}))\s*(.*)$/i;
const REFRAIN_AFTER = /\s*\(\s*Refrain\s*\)\.?$/i;
const ONLY_BEGOTTEN = /^O,?\s+only[- ]begotten\b/i;

/** A line under an antiphon heading in the unlabelled shape; false when the
 *  general reader (hymnLine) should read it. */
function antiphonLine(g, p, line) {
  if (line.kind !== 'text' && line.kind !== 'doxology') return false;
  const cue = DOXOLOGY_CUE.exec(line.text);
  if (cue) {
    g.items.push({ type: 'doxology', text: cue[1] });
    const rest = cue[2].trim();
    if (/^\(\s*Refrain\s*\)\.?$/i.test(rest)) pushRefrain(g, '', p);
    else if (rest) g.items.push({ type: 'hymn', text: rest, closed: true });
    return true;
  }
  if (line.kind === 'doxology') return false;            // a doxology written out: as before
  if (ONLY_BEGOTTEN.test(line.text)) {
    g.items.push({ type: 'hymn', text: line.text, closed: true });
    return true;
  }
  if (p.center) { pushRefrain(g, line.text, p); return true; }   // the weekday refrain, alone
  g.items.push({ type: 'verse', n: null, text: line.text.replace(REFRAIN_AFTER, '') });
  if (REFRAIN_AFTER.test(line.text)) pushRefrain(g, '', p);
  return true;
}

function hymnLine(g, p, line, d) {
  const items = g.items;
  const last = items[items.length - 1];
  if (g.kind === 'antiphon' && antiphonLine(g, p, line)) return null;
  switch (line.kind) {
    case 'text':
      if (last && last.type === 'hymn' && !last.closed) last.text += '\n' + line.text;
      else items.push({ type: 'hymn', text: line.text, ...(g.pendingLabel ? { label: g.pendingLabel } : {}) });
      g.pendingLabel = null;
      return null;
    case 'speaker': items.push({ type: 'speaker', speaker: line.speaker, text: line.text }); return null;
    case 'doxology': items.push({ type: 'doxology', text: line.text }); return null;
    case 'verse': {
      const refrainAfter = /\s*\(\s*Refrain\s*\)\.?$/i;
      items.push({ type: 'verse', n: line.n, text: line.text.replace(refrainAfter, '') });
      if (refrainAfter.test(line.text)) pushRefrain(g, '', p);
      return null;
    }
    case 'refrain': pushRefrain(g, line.text, p); return null;
    case 'repeat':
      if (last) last.repeat = line.text;
      else d.instructions.push({ after: g.at, text: p.text });
      return null;
    case 'melody': g.melody = line.text; return null;
    case 'label':
      if (items.length) g.pendingLabel = line.text; else g.label = line.text;
      return null;
    case 'instruction':
      if (last) last.closed = true;
      if (line.postCommunion && g.kind === 'koinonikon') {
        // "Post-Communion Hymn": what follows is sung instead of "We have seen".
        const pc = { kind: 'postCommunion', heading: null, tone: null, items: [], melody: null, label: null,
          at: g.at, rubric: line.text };
        d.groups.push(pc);
        return pc;
      }
      // Under an antiphon: "During the Little Entrance, after the verses of the
      // Third Antiphon, chant the apolytikion of …" (feast files), or "During
      // the Little Entrance, sing the apolytikion of St. … Then, the
      // following:" (a weekday saint's file, after its Second Antiphon). What
      // is sung at the entrance, so it closes the Third Antiphon (GL-086).
      if (g.kind === 'antiphon' && /^During the little entrance\b/i.test(line.text) && !d.entranceRubric) {
        d.entranceRubric = line.text;
        return null;
      }
      d.instructions.push({ after: g.at, text: line.text });
      return null;
    default: throw new Error(`no reader for a ${line.kind} line under "${g.at}"`);
  }
}

/** The refrain words, or (bare "Refrain" / "(Refrain)") the last refrain again. */
function pushRefrain(g, text, p) {
  let words = text.trim();
  if (!words) {
    if (!g.refrain) throw new Error(`a bare refrain with no refrain before it under "${g.at}"`);
    words = g.refrain;
  } else g.refrain = words;
  const variable = (p.runs || []).filter(r => r.ul && r.text.trim()).map(r => r.text.trim()).join(' ');
  g.items.push({ type: 'refrain', text: words, ...(variable && text.trim() ? { variable } : {}) });
}

/**
 * The memorial Trisagion after a Soul Saturday Liturgy: troparia, litany,
 * prayer. One item per paragraph; a petition printed without its speaker
 * ("Again we pray …" after "Deacon: …") keeps the speaker before it.
 */
function memorialLine(g, p, line, d) {
  const items = g.items;
  const last = items[items.length - 1];
  switch (line.kind) {
    case 'speaker': items.push({ type: 'speaker', speaker: line.speaker, text: line.text }); return;
    case 'doxology': items.push({ type: 'doxology', text: line.text }); return;
    case 'repeat':
      if (last) last.repeat = line.text; else d.instructions.push({ after: g.at, text: p.text });
      return;
    case 'instruction': d.instructions.push({ after: g.at, text: line.text }); return;
    default:
      if (last && last.type === 'speaker' && g.part === 'litany') {
        items.push({ type: 'speaker', speaker: last.speaker, text: line.text });
      } else if (last && last.type === 'speaker' && last.speaker === 'choir') {
        items.push({ type: 'speaker', speaker: 'choir', text: line.text });
      } else items.push({ type: 'hymn', text: line.text });
  }
}

function readingLine(r, p, line, d) {
  const t = p.text;
  if (!r.title) {
    if (/^The reading from /i.test(t)) { r.title = t; return; }
    if (/^\(For .*\)$/i.test(t) && !p.italic) { r.for = t.slice(1, -1); return; }
    if (p.italic && !p.list) { r.verses.push(t); return; }      // the unlabelled prokeimenon (edge case 6)
    if (line.kind === 'instruction') { d.instructions.push({ after: r.at, text: t }); return; }
    throw new Error(`${r.kind === 'epistle' ? 'the Epistle' : 'the Gospel'}: a line before "The reading from" that is neither its (For …) line nor a prokeimenon`);
  }
  // A title split over two bold lines: "The reading from …" / "(ref)".
  if (!r.lines.length && p.bold && !/\)\s*\.?$/.test(r.title)) { r.title += ' ' + t; return; }
  if (line.kind === 'instruction') { d.instructions.push({ after: r.at, text: t }); return; }
  r.lines.push(t);
}

function dismissalLine(g, p, line, d) {
  const items = g.items;
  if (line.kind === 'speaker') {
    const item = { speaker: line.speaker, text: line.text, slots: [] };
    addPatronSlots(item, p);
    items.push(item);
    return;
  }
  const placeholder = line.kind === 'instruction' && line.patron && items.length;
  if (line.kind === 'instruction' && !placeholder) { d.instructions.push({ after: g.at, text: p.text }); return; }
  if (!items.length) throw new Error('dismissal does not start with a speaker');
  const last = items[items.length - 1];
  last.text += ' ' + line.text;
  addPatronSlots(last, p);
}

/** An italic "patron saint of the church" inside a dismissal line is a SLOT. */
function addPatronSlots(item, p) {
  for (const r of p.runs || []) {
    const words = r.text.replace(/[\s ]+/g, ' ').trim();
    if (r.i && /\bpatron\b/i.test(words)) {
      if (!item.text.includes(words)) throw new Error('the dismissal patron placeholder could not be located');
      item.slots.push({ name: 'patron', text: words });
    }
  }
}

/**
 * One paragraph → [refrain, verse], split at the end of its first sentence:
 * a full stop (a refrain may carry a "!" inside it: "Alpha, O beta! Gamma."),
 * else "!" or "?", followed by a capital. Null when there is no such end.
 */
function splitProkeimenon(t) {
  const ends = [];
  const re = /([.!?])["”’']?\s+(?=["“‘']?\p{Lu})/gu;
  let m;
  while ((m = re.exec(t))) {
    if (m[1] === '.' && /\b(?:St|Ss|Sts|Mt|Ps|cf)$/.test(t.slice(0, m.index))) continue;   // "St. Paul"
    ends.push({ at: m.index + m[0].length, stop: m[1] === '.' });
  }
  const cut = ends.find(e => e.stop) || ends[0];
  if (!cut) return null;
  const parts = [t.slice(0, cut.at).trim(), t.slice(cut.at).trim()];
  return parts.every(Boolean) ? parts : null;
}

// ── Header ────────────────────────────────────────────────────────────────────

function headerInfo(lines) {
  const clean = lines.map(l => l.replace(/\*\*/g, '').trim()).filter(Boolean);
  if (!clean.length || !/Liturgy Variables/i.test(clean[0])) {
    throw new Error('no "Divine Liturgy Variables" title: is this a Liturgy READ file?');
  }
  if (/Presanctified/i.test(clean[0])) throw new Error('a Presanctified Liturgy file: not a READ file');
  const info = { headerDate: null, tone: null, eothinon: null, title: null, commemorations: [], liturgy: 'chrysostom' };
  const m = /Liturgy Variables .*?\b([A-Za-z]+) (\d{1,2}),? (\d{4})/.exec(clean[0]);
  if (m && MONTHS[m[1].toLowerCase()]) info.headerDate = `${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(+m[2])}`;
  let rest = clean.slice(1);
  const toneAt = rest.findIndex(l => /^Tone \d\b/i.test(l));
  if (toneAt >= 0) {
    const tm = /^Tone (\d)\s*(?:\/\s*Eothinon (\d+))?/i.exec(rest[toneAt]);
    info.tone = +tm[1];
    info.eothinon = tm[2] ? +tm[2] : null;
    rest = rest.filter((_, i) => i !== toneAt);
  }
  const basilAt = rest.findIndex(l => /Liturgy of St\.? Basil/i.test(l));
  if (basilAt >= 0) { info.liturgy = 'basil'; rest = rest.filter((_, i) => i !== basilAt); }
  info.title = rest[0] || null;
  info.commemorations = rest.slice(1);
  return info;
}

// ── Output ────────────────────────────────────────────────────────────────────

const titleCase = (t) => t.toLowerCase().split(' ')
  .map((w, i) => (i && SMALL_WORDS.has(w)) ? w : w.replace(/(^|[-"'(])(\p{L})/gu, (_, pre, c) => pre + c.toUpperCase()))
  .join(' ');

/**
 * Converts a READ file's RTF (Buffer or string) into a propers file.
 *   opts: { date, year } as for the command line; { input } provenance.
 */
function toPropers(rtf, filename, opts = {}) {
  const info = nameInfo(filename);
  if (info.type === 'littleCompline') {
    // Little Compline (GL-096): an ORDER file for one evening, from Pascha
    // (--year, --date; the 1-4 Akathist file serves four: --friday N).
    return require('./lib/antiochian-little-compline').littleComplineOrder(readRtf(rtf), filename, opts);
  }
  if (info.type === 'royalHours') {
    // The Royal Hours (GL-087) key the file by the morning they are served,
    // which a weekend Eve moves to the Friday before: their own date rule.
    return require('./lib/antiochian-royal-hours').royalHoursPropers(readRtf(rtf), filename, info, opts);
  }
  if (info.type === 'greatCompline') {
    // Great Compline (GL-095): an ORDER file for the night, keyed by its
    // first-week evening (--year or --date). opts.service: { rtf, name, input }.
    const svc = opts.service;
    return require('./lib/antiochian-compline').greatComplineOrder(readRtf(rtf), filename,
      svc && { paras: readRtf(svc.rtf), name: svc.name, input: svc.input ?? null }, opts);
  }
  if (info.type === 'vesperalLiturgy') {
    // The Vesperal Liturgy of the Nativity and Theophany Eves (GL-154): keyed
    // by the Eve, a weekday (a named file takes --date or --year).
    return require('./lib/antiochian-vesperal-liturgy').vesperalLiturgyPropers(readRtf(rtf), filename, info, opts, dateFor);
  }
  // A named Vespers file of a Lord's-feast Eve (GL-153, "2 Nativity VESP")
  // takes --year for that civil year's Eve; the file is then refused unless
  // the Eve falls on a Saturday or Sunday (its only evening).
  if (info.type === 'vespers' && info.family === 'named' && !opts.date && opts.year) {
    const V = require('./lib/antiochian-vespers');
    const feast = V.lordsFeastOfName(info.base);
    if (feast) opts = { ...opts, date: V.eveOf(feast, opts.year) };
  }
  const date = dateFor(info, opts);
  if (info.type === 'presanctified') {
    // The Presanctified (GL-094): scripts/lib/antiochian-presanctified.js.
    return require('./lib/antiochian-presanctified').presanctifiedPropers(readRtf(rtf), filename, info, date, opts);
  }
  if (info.type === 'orthros') {
    // Orthros (GL-080): scripts/lib/antiochian-orthros.js.
    return require('./lib/antiochian-orthros').orthrosPropers(readRtf(rtf), filename, info, date, opts);
  }
  if (info.type !== 'read') {
    // Vespers and the Litia insert (GL-074): scripts/lib/antiochian-vespers.js.
    return require('./lib/antiochian-vespers').vespersPropers(readRtf(rtf), filename, info, date, opts);
  }
  const d = parse(readRtf(rtf));
  const head = headerInfo(d.header);
  const groups = (kind) => d.groups.filter(x => x.kind === kind);
  const one = (kind) => groups(kind)[0] || null;
  const epistle = one('epistle'), gospel = one('gospel'), dismissal = one('dismissal');

  const need = (ok, what) => { if (!ok) throw new Error(`missing: ${what}`); };
  need(groups('apolytikion').length, 'apolytikia');
  need(groups('kontakion').length, 'kontakion');
  for (const kind of ['apolytikion', 'kontakion', 'entrance', 'trisagion', 'megalynarion', 'koinonikon', 'antiphon']) {
    for (const x of groups(kind)) {
      // An antiphon may print its psalm verses only (a feast's Third Antiphon, GL-086).
      need(x.items.some(i => i.type === 'hymn' || i.type === 'refrain' || i.type === 'speaker'
        || (kind === 'antiphon' && i.type === 'verse')),
        `the text under "${normHeading(x.at)}"`);
    }
  }
  need(epistle && epistle.title && epistle.lines.length, 'the Epistle');
  // Half the Guide's files print the prokeimenon as ONE italic paragraph:
  // refrain and verse as two sentences.
  const prokSplit = epistle.verses.length === 1 ? splitProkeimenon(epistle.verses[0]) : null;
  const prok = prokSplit || epistle.verses;
  need(prok.length === 2, 'two prokeimenon lines');
  need(gospel && gospel.title && gospel.lines.length, 'the Gospel');
  need(dismissal && dismissal.items.length, 'the dismissal');
  // Some files print the whole ending under "THE GREAT DISMISSAL": "Let us
  // pray to the Lord", the blessing, "Glory to Thee, O Christ …". The base
  // sings those in its own Closing Doxology, so the Dismissal starts at the
  // priest's "May … Christ our true God"; the lines before it are kept, unplaced.
  const proper = dismissal.items.findIndex(l => l.speaker === 'priest' && /^May\b/i.test(l.text));
  const dismissalLead = proper > 0 ? dismissal.items.splice(0, proper) : [];
  need(dismissal.items[0].speaker === 'priest', 'the dismissal');

  const block = (id, type, speaker, text, extra = {}) => ({ id, type, speaker, text, ...extra });
  const label = (x) => `${titleCase(x.heading)}${x.tone ? `, Tone ${x.tone}` : ''}:`;
  const tone = (x) => (x.tone ? { tone: x.tone } : {});
  const melody = (x) => (x.melody ? { melody: x.melody } : {});

  /** One heading's items as blocks. */
  const itemBlocks = (x, prefix, { verseSpeaker = 'choir' } = {}) => x.items.map((it, i) => {
    const id = `${prefix}-${i}`;
    const extra = {
      ...(it.repeat ? { repeat: it.repeat } : {}),
      ...(it.label ? { label: it.label } : {}),
      ...(it.variable ? { variable: it.variable } : {}),
    };
    switch (it.type) {
      case 'hymn': return block(id, 'hymn', 'choir', it.text, { ...tone(x), ...melody(x), ...extra });
      case 'refrain': return block(id, 'response', 'choir', it.text, extra);
      case 'verse': return block(id, 'verse', verseSpeaker, it.text, { ...(it.n ? { n: it.n } : {}), ...extra });
      case 'doxology': return block(id, 'doxology', 'choir', it.text, extra);
      case 'speaker': return block(id, it.speaker === 'choir' || it.speaker === 'people' ? 'response' : 'prayer',
        it.speaker, it.text, extra);
      default: throw new Error(`no block for a ${it.type}`);
    }
  });
  const headed = (x, prefix, i, opts2) => [
    block(`${prefix}-rubric-${i}`, 'rubric', null, label(x), x.label ? { label: x.label } : {}),
    ...itemBlocks(x, `${prefix}-${i}`, opts2),
  ];

  const sections = {};

  const ANTIPHON = ['First Antiphon', 'Second Antiphon', 'Third Antiphon'];
  const printedAntiphon = (n) => groups('antiphon').find(x => x.n === n) || null;
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();

  /** An antiphon's blocks. `source` (optional, per item) tags the items taken
   *  from the weekday template with that file. The base's "Only-begotten Son"
   *  closes the Second Antiphon unless the hymn is printed; the Guide prints
   *  only its opening words ("O, only begotten Son and Word…", every file of
   *  the archive), and that cue stands for the base's hymn, in its place. */
  const antiphonBlocks = (items, n, source = () => null) => {
    const out = itemBlocks({ items }, `j-a${n}`).map((b, i) => (source(items[i]) ? { ...b, _source: source(items[i]) } : b));
    if (n !== 2) return out;
    const cue = out.findIndex(b => b.type === 'hymn' && /only[- ]begotten/i.test(b.text) && /(?:…|\.{3})\s*$/.test(b.text));
    if (cue >= 0) out.splice(cue, 1, { keep: 'only-begotten-son' });
    else if (!items.some(it => /only[- ]begotten/i.test(it.text))) out.push({ keep: 'only-begotten-son' });
    return out;
  };

  // Antiphons as printed (feasts, afterfeasts, the Pentecostarion; a weekday
  // saint's file prints the Second Antiphon refrain alone).
  for (const n of [1, 2, 3]) {
    const a = printedAntiphon(n);
    if (a) sections[ANTIPHON[n - 1]] = antiphonBlocks(a.items, n);
  }

  // The daily antiphons of a weekday (GL-086). On a weekday or Saturday with
  // no feast antiphons the parish sings psalm verses with refrains and no
  // Beatitudes (RESEARCH-all-services.md §3). The Guide prints the daily
  // antiphons in full only in a few files (Psalms 91, 92 and 94); a weekday
  // saint's file prints the Second Antiphon refrain alone and nothing else.
  // So a file printing no First and no Third Antiphon, and no Second Antiphon
  // verses, takes the three from the weekday template
  // (scripts/antiochian/weekday-liturgy.js: the newest archive file printing
  // all three), with the day's own Second Antiphon refrain when it prints one.
  // Carried in the day's file, so a feast that prints its own antiphons, or
  // a Sunday, is never touched; with no template the file stays as printed
  // and says so (`dailyAntiphons.from: null`).
  const a2 = printedAntiphon(2);
  let dailyAntiphons = null;
  if (dow !== 0 && !printedAntiphon(1) && !printedAntiphon(3)
    && !(a2 && a2.items.some(it => it.type === 'verse'))) {
    const t = opts.weekdayTemplate && opts.weekdayTemplate.antiphons;
    if (!t) {
      dailyAntiphons = { from: null, why: 'no weekday template (node scripts/antiochian/weekday-liturgy.js)' };
    } else {
      const src = `Antiochian Online Liturgical Guide, ${path.basename(t.from)} (the daily antiphons)`;
      const dayRefrain = a2 ? a2.items.find(it => it.type === 'refrain') || null : null;
      const fromTemplate = (it) => (it.day ? null : src);
      for (const n of [1, 2, 3]) {
        const items = n === 2 && dayRefrain
          ? t[2].map(it => (it.type === 'refrain' ? { ...dayRefrain, day: true } : it))
          : t[n];
        sections[ANTIPHON[n - 1]] = antiphonBlocks(items, n, fromTemplate);
      }
      dailyAntiphons = { from: t.from, secondRefrain: dayRefrain ? 'printed' : 'the template\'s' };
    }
  }

  // An ordinary Sunday's Third Antiphon (GL-062; ruling GL-033, 2026-12-21):
  // the Guide prints no antiphons, and the parish sings the resurrectional
  // apolytikion of the tone as the Third Antiphon, with no Beatitudes
  // (RESEARCH-parity.md). The file prints that apolytikion under the
  // apolytikia: written here too, in the file's own words, so the section is
  // neither the OCA Beatitudes nor the OCA wording of the troparion. Only
  // when the file prints NO antiphon: a file that prints some of them is a
  // feast or Paschal shape, whose Third Antiphon is not the troparion (in the
  // real corpus a Sunday file prints all three or none).
  let thirdAntiphon = dailyAntiphons && dailyAntiphons.from ? 'the daily antiphons'
    : sections['Third Antiphon'] ? 'printed' : null;
  if (!groups('antiphon').length && dow === 0) {
    const res = d.troparia.find(x => x.role === 'resurrection');
    if (res) {
      sections['Third Antiphon'] = headed(res, 'j-a3', 0);
      thirdAntiphon = 'the resurrectional apolytikion';
    }
  }
  // What is sung at the Little Entrance, printed under an antiphon: it closes
  // the Third Antiphon, before the base's entrance. With no Third Antiphon in
  // the file it stays an instruction, as before.
  if (d.entranceRubric) {
    if (sections['Third Antiphon']) sections['Third Antiphon'].push(block('j-a3-entrance', 'rubric', null, d.entranceRubric));
    else d.instructions.push({ after: 'the antiphons', text: d.entranceRubric });
  }

  // The eisodikon: as printed; else, on a weekday whose rubric names the
  // weekday eisodikon ("… wondrous in the saints …", "as on ordinary
  // weekdays") without printing it, the weekday template's (GL-086), which
  // the Guide prints under "THE EISODIKON (ENTRANCE HYMN) OF ORDINARY
  // WEEKDAYS". Otherwise the base's stays.
  const entrance = one('entrance');
  let entranceFrom = entrance ? 'printed' : null;
  if (entrance) sections['Entrance Hymn'] = headed(entrance, 'j-ent', 0, { verseSpeaker: 'priest' });
  else if (dow !== 0) {
    const named = [d.entranceRubric, ...d.instructions.map(i => i.text)].filter(Boolean).some(t =>
      /\beisodikon\b|\bentrance hymn\b/i.test(t) && /\bwondrous in (?:the|thy|his) saints\b|\bordinary weekdays?\b/i.test(t));
    const te = opts.weekdayTemplate && opts.weekdayTemplate.eisodikon;
    if (named && te) {
      const src = `Antiochian Online Liturgical Guide, ${path.basename(te.from)} (the weekday eisodikon)`;
      sections['Entrance Hymn'] = headed(te, 'j-ent', 0, { verseSpeaker: 'priest' }).map(b => ({ ...b, _source: src }));
      entranceFrom = 'the weekday template';
    }
  }

  // Troparia in the order printed, with the patron rubric as a slot.
  sections.Troparia = [];
  let ti = 0;
  for (const x of d.troparia) {
    if (x.kind === 'patron') {
      sections.Troparia.push(block('j-trop-patron', 'rubric', null, x.text, { slot: 'patron' }));
      continue;
    }
    sections.Troparia.push(
      block(`j-trop-rubric-${ti}`, 'rubric', null, label(x), x.label ? { label: x.label } : {}),
      ...itemBlocks(x, `j-trop-${ti}`).map(b => (b.type === 'hymn' ? { ...b, role: x.role } : b)));
    ti++;
  }

  sections.Kontakia = [...groups('kontakion').flatMap((x, i) => headed(x, 'j-kont', i)), { keepPrefix: 'pre-tris-' }];

  const anti = one('trisagion');
  if (anti) {
    sections.Trisagion = [...headed(anti, 'j-tris', 0), { keep: 'tris-peace' }, { keep: 'tris-peace-resp' }];
  }

  // The readings (GL-152): the Guide's title and reference, the KING JAMES
  // VERSION's words for that reference. The Guide's own text (the Gospel is
  // the RSV) never enters the file; a reference the KJV cannot resolve stops
  // the conversion.
  const scripture = [];
  const reading = (prefix, r, before, after) => {
    const what = prefix === 'ep' ? 'the Epistle' : 'the Gospel';
    const m = /^(.*?)\s*\(([^)]*)\)\.?$/.exec(r.title);
    if (!m) throw new Error(`${what}: no (reference) in its title, so no King James text`);
    const kjv = kjvText(m[1], m[2], what);
    scripture.push({ section: prefix === 'ep' ? 'Epistle Reading' : 'Gospel Reading', book: kjv.book, ref: kjv.ref, verses: kjv.verses.length });
    return [
      ...before,
      block(`j-${prefix}-ref`, 'rubric', null, m[2]),
      block(`j-${prefix}-title`, 'prayer', prefix === 'ep' ? 'reader' : 'priest', m[1],
        r.for ? { for: r.for } : {}),
      ...(prefix === 'ep' ? [{ keep: 'ep-attend' }] : [{ keep: 'gos-attend' }]),
      block(`j-${prefix}-text`, 'prayer', 'reader', kjv.text, kjvTags(kjv)),
      ...after,
    ];
  };
  const [refrain, verse] = prok;
  sections.Prokeimenon = [
    block('j-prok-refrain', 'hymn', 'choir', refrain),
    block('j-prok-verse', 'verse', 'reader', verse),
    block('j-prok-refrain2', 'hymn', 'choir', refrain),
  ];
  sections['Epistle Reading'] = reading('ep', epistle,
    [{ keep: 'ep-wisdom' }], [{ keep: 'ep-peace' }, { keep: 'ep-peace-r' }]);
  sections['Gospel Reading'] = reading('gos', gospel,
    [{ keep: 'gos-deacon' }, { keep: 'gos-peace' }, { keep: 'gos-peace-r' }], [{ keep: 'gos-end' }]);

  // "Instead of It is truly meet": the feast's megalynarion, or St Basil's.
  const megs = groups('megalynarion');
  if (megs.length) sections['Hymn to the Theotokos'] = megs.flatMap((x, i) => headed(x, 'j-meg', i));

  // The base lists ITS troparia and kontakia under the communion hymn, which
  // would name hymns this service no longer has. Keep the hymns themselves,
  // unless the Guide prints the day's own koinonikon.
  const koin = groups('koinonikon');
  sections['Communion Hymn'] = koin.length
    ? koin.flatMap((x, i) => headed(x, 'j-ch', i))
    : [{ keep: 'ch-text' }, { keepPrefix: 'ch-2-', optional: true }];   // only some dates have a second

  const pcs = groups('postCommunion');
  if (pcs.length) {
    sections['Post-Communion Blessing'] = [{ keep: 'pcb-priest' }, ...pcs.flatMap((x, i) => [
      block(`j-pc-rubric-${i}`, 'rubric', null, x.rubric || label(x)),
      ...itemBlocks(x, `j-pc-${i}`),
    ])];
    // A rubric with no hymn under it names the usual hymn: keep the base's.
    if (!pcs.some(x => x.items.some(it => it.type === 'hymn'))) sections['Post-Communion Blessing'].push({ keep: 'we-have-seen' });
  }

  sections.Dismissal = dismissal.items.map((l, i) =>
    block(`j-dis-${i}`, l.speaker === 'choir' || l.speaker === 'people' ? 'response' : 'prayer', l.speaker, l.text,
      l.slots.length ? { slots: l.slots } : {}));
  // The Guide prints the Amen only after the closing prayer; the first one is ours.
  sections.Dismissal.splice(1, 0, { keep: 'dis-amen' });

  // The memorial Trisagion is a service of its own after the Liturgy: kept
  // whole, in order, but placed in no Liturgy section.
  const mems = groups('memorial');
  const memorial = mems.length ? {
    after: 'Blessed be the Name of the Lord',
    placed: false,
    blocks: mems.flatMap((x, i) => [
      block(`j-mem-rubric-${i}`, 'rubric', null, label(x)),
      ...itemBlocks(x, `j-mem-${i}`),
    ]),
  } : null;

  const notes = [...groups('note'), ...groups('paschalOpening')].map(x => ({
    heading: titleCase(x.heading), lines: x.items.map(it => it.text),
  }));
  const variant = [info.transfer && 'transfer', info.liturgyVariant, info.bilingual && 'bilingual']
    .filter(Boolean).join('.') || null;

  return {
    _source: `Antiochian Online Liturgical Guide, ${path.basename(filename)}`,
    _notice: d.notice.join('\n') || null,
    _input: opts.input || null,
    date, jurisdiction: 'antiochian', service: 'liturgy',
    variant,
    file: { family: info.family, bilingual: info.bilingual, duplicate: info.duplicate },
    header: d.header,
    headerDate: head.headerDate,
    tone: head.tone, eothinon: head.eothinon, title: head.title,
    commemorations: head.commemorations,
    liturgy: info.liturgyVariant === 'basil' || head.liturgy === 'basil'
      || megs.some(x => x.basil) ? 'basil' : 'chrysostom',
    patron: {
      troparion: d.patronTroparion,
      dismissal: dismissal.items.some(l => l.slots.length > 0),
    },
    prokeimenon: { from: prokSplit ? 'one paragraph, split at its first sentence' : 'two paragraphs' },
    // The readings' words are the KJV's, by reference (GL-152), not the Guide's.
    scripture: { translation: KJV_LABEL, readings: scripture },
    // Where the Third Antiphon came from: 'printed', 'the resurrectional
    // apolytikion' (an ordinary Sunday), or null (the base's stays).
    thirdAntiphon: { from: thirdAntiphon },
    // A weekday's daily antiphons (GL-086): the template file they came from
    // and whose Second Antiphon refrain; null when none were due (a Sunday,
    // or the file prints its own antiphons); `from: null` when due but there
    // was no template.
    dailyAntiphons,
    // Where the Entrance Hymn came from: 'printed', 'the weekday template',
    // or null (the base's stays).
    entrance: { from: entranceFrom },
    instructions: d.instructions,
    notes,
    memorial,
    dismissalLead: dismissalLead.length ? {
      placed: false, why: 'the base sings these in its Closing Doxology',
      blocks: dismissalLead.map((l, i) => block(`j-dis-lead-${i}`,
        l.speaker === 'choir' || l.speaker === 'people' ? 'response' : 'prayer', l.speaker, l.text)),
    } : null,
    sections,
  };
}

// ── Provenance ────────────────────────────────────────────────────────────────

/** ETag and Last-Modified of the input, from a sidecar or the flags. */
function provenance(input, flags) {
  const buf = fs.readFileSync(input);
  const rec = { file: path.basename(input), sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    etag: null, lastModified: null, url: null, retrieved: null };
  const headers = `${input}.headers`, meta = `${input}.meta.json`;
  if (fs.existsSync(headers)) {
    // `curl -D`: after redirects the last response's headers win.
    for (const line of fs.readFileSync(headers, 'utf8').split(/\r?\n/)) {
      const m = /^([\w-]+):\s*(.*)$/.exec(line);
      if (!m) continue;
      const k = m[1].toLowerCase();
      if (k === 'etag') rec.etag = m[2].trim();
      if (k === 'last-modified') rec.lastModified = m[2].trim();
      if (k === 'date') rec.retrieved = m[2].trim();
    }
  } else if (fs.existsSync(meta)) {
    const j = JSON.parse(fs.readFileSync(meta, 'utf8'));
    Object.assign(rec, { etag: j.etag || null, lastModified: j.lastModified || null,
      url: j.url || null, retrieved: j.retrieved || null });
  }
  if (flags.etag) rec.etag = flags.etag;
  if (flags.lastModified) rec.lastModified = flags.lastModified;
  if (flags.url) rec.url = flags.url;
  if (!rec.retrieved) rec.retrieved = fs.statSync(input).mtime.toISOString();
  if (!rec.etag || !rec.lastModified) {
    if (!flags.noProvenance) {
      throw new Error('no ETag / Last-Modified for the input: download with `curl -D <file>.headers`, '
        + 'or pass --etag and --last-modified (--no-provenance to go on without)');
    }
    rec.unrecorded = true;
  }
  return rec;
}

/** Where the output may go: local-sources/, or anywhere outside the checkout. */
function outputDir(given) {
  const local = path.join(ROOT, 'local-sources');
  const dir = path.resolve(given || local);
  const inside = (parent) => dir === parent || dir.startsWith(parent + path.sep);
  if (inside(ROOT) && !inside(local)) {
    throw new Error('refusing to write licensed text into the checkout outside local-sources/');
  }
  return dir;
}

// ── Scripture (GL-152) ────────────────────────────────────────────────────────

/** The KJV words for a reading the Guide titles `title` (ref): throws, naming the reading, when it cannot. */
function kjvText(title, ref, what, opts = {}) {
  try {
    return kjvReading(title, ref, opts);
  } catch (err) {
    throw new Error(`${what}: ${err.message}`);
  }
}

/** What a KJV reading block carries (scripts/lib/kjv.js). */
const kjvTags = kjvBlockTags;

// ── The weekday template (GL-086) ─────────────────────────────────────────────

// The daily antiphons and the weekday eisodikon, as the Guide prints them,
// written by scripts/antiochian/weekday-liturgy.js. LICENSED text: it lives in
// local-sources/ (git-ignored), this checkout's or the main checkout's.
const WEEKDAY_TEMPLATE = path.join('local-sources', 'antiochian', 'templates', 'weekday-liturgy.json');

/** Where the template is looked for: this checkout, then the main checkout. */
function templateRoots() {
  const roots = [ROOT];
  try {
    const common = require('child_process').execFileSync('git', ['rev-parse', '--git-common-dir'],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    roots.push(path.dirname(path.resolve(ROOT, common)));
  } catch { /* not a git checkout */ }
  return roots;
}

/** The template's path: `given`, else the first of `roots` that has one; null when none does. */
function weekdayTemplatePath(given, roots = templateRoots()) {
  if (given) return path.resolve(given);
  return roots.map(r => path.join(r, WEEKDAY_TEMPLATE)).find(f => fs.existsSync(f)) || null;
}

/** The template (toPropers' `weekdayTemplate`), or null when there is none.
 *  A given file that is missing or unreadable throws. */
function loadWeekdayTemplate(given, roots) {
  const file = weekdayTemplatePath(given, roots);
  if (!file) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) {
    throw new Error(`the weekday template ${given ? path.basename(file) : WEEKDAY_TEMPLATE} cannot be read`);
  }
}

const wasSplit = (propers) => /one paragraph/.test((propers.prokeimenon && propers.prokeimenon.from) || '');

function main(args) {
  const VALUED = ['--out', '--date', '--year', '--etag', '--last-modified', '--url', '--template', '--service', '--friday'];
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const input = args.find((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
  if (!input) {
    console.error('usage: node scripts/antiochian-convert.js <file.rtf> [--out <dir>] [--force] '
      + '[--date YYYY-MM-DD | --year YYYY] [--etag … --last-modified …] [--url …] [--no-provenance] '
      + '[--template <weekday-liturgy.json> | --no-template] [--service <Great Compline.rtf>] [--friday N]');
    return 2;
  }
  if (!/\.rtf$/i.test(input)) throw new Error('give the RTF: the PDF carries only the music links');
  // Little Compline (GL-096): the Akathist file of Fridays 1-4, given no
  // --friday or --date, writes the four evenings, one run each.
  const LC = require('./lib/antiochian-little-compline');
  const lcRuns = LC.runsFor(path.basename(input), { friday: flag('--friday'), date: flag('--date') });
  if (lcRuns.length > 1) return Math.max(...lcRuns.map(r => main([...args, '--friday', String(r.friday)])));
  const dir = outputDir(flag('--out'));
  const record = provenance(input, {
    etag: flag('--etag'), lastModified: flag('--last-modified'), url: flag('--url'),
    noProvenance: args.includes('--no-provenance'),
  });
  // A quarter of the Great Canon (GL-095) reads the Great Compline service
  // file: --service, else the one beside it.
  const C = require('./lib/antiochian-compline');
  const serviceFile = C.isQuarterName(path.basename(input).replace(/\.rtf$/i, ''))
    ? (flag('--service') || C.serviceFileBeside(input)) : null;
  const service = serviceFile ? {
    rtf: fs.readFileSync(serviceFile), name: path.basename(serviceFile),
    input: provenance(serviceFile, { noProvenance: args.includes('--no-provenance') }),
  } : null;
  const propers = toPropers(fs.readFileSync(input), path.basename(input), {
    service,
    date: flag('--date'), year: flag('--year') ? +flag('--year') : null, input: record,
    ...(flag('--friday') ? { friday: +flag('--friday') } : {}),
    weekdayTemplate: args.includes('--no-template') ? null : loadWeekdayTemplate(flag('--template')),
    // The Presanctified template (GL-094): looked for as the weekday one is.
    ...(args.includes('--no-template') ? { presanctifiedTemplate: null } : {}),
  });
  const name = `${propers.date}${propers.variant ? `.${propers.variant}` : ''}.json`;
  // An ORDER file (GL-148) lives under <jurisdiction>/order/<service>/.
  const file = propers.order === true
    ? path.join(dir, propers.jurisdiction, 'order', propers.service, name)
    : path.join(dir, propers.jurisdiction, propers.service, name);
  const check = checkPropers(propers);
  if (check.errors.length) throw new Error(check.errors.join('; '));
  // A day's file may hold antiphons added by hand: do not overwrite it.
  if (fs.existsSync(file) && !args.includes('--force')) {
    let was = null;
    try { was = JSON.parse(fs.readFileSync(file, 'utf8'))._input; } catch { /* unreadable: say only that it exists */ }
    const changed = was && was.sha256 && was.sha256 !== record.sha256
      ? ` (the Guide's file changed: ETag ${was.etag} → ${record.etag})` : '';
    throw new Error(`${file} exists${changed}; pass --force to replace it`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(propers, null, 2) + '\n');
  console.log(file);
  // A Vespers or Litia header names the NEXT day (served on the evening prior).
  const headed = ['liturgy', 'presanctified'].includes(propers.service) ? propers.date : propers.servedFor;
  if (propers.headerDate && propers.headerDate !== headed) {
    console.log(`  note: the header says ${propers.headerDate}; keyed on the file name (${propers.date})`);
  }
  // A Liturgy file for one Liturgy (`… Read BASIL` / `… Read JOHN`) is read
  // on its date when the day serves that Liturgy (GL-088, jurisdiction-
  // propers.js readPropers); every other variant waits to be renamed.
  // (Only a READ file carries `basil` / `john`: nameInfo's liturgyVariant.)
  if (['basil', 'john'].includes(propers.variant)) {
    console.log(`  variant "${propers.variant}": read for ${propers.date} when that day serves the Liturgy of St ${propers.variant === 'basil' ? 'Basil' : 'John Chrysostom'}`);
  } else if (propers.variant) console.log(`  variant "${propers.variant}": not read for ${propers.date} until renamed`);
  if (propers.service === 'presanctified') {
    // GL-094: what the jurisdiction's rubrics decide, as the file printed it.
    console.log(`  Lord, I have cried: ${propers.stichera.count} stichera${propers.stichera.penitential ? ' (the penitential stichera)' : ''}`);
    console.log(`  Kathisma: ${propers.kathisma.printed ? `printed ${propers.kathisma.printed}` : 'not printed'}; the rule gives ${propers.kathisma.rule}`);
    console.log(`  Let my prayer arise: ${propers.letMyPrayer.from || `the base's (${propers.letMyPrayer.why})`}`);
    // GL-157: the rest of the Antiochian order, from the template.
    const { placed, skipped } = propers.order;
    console.log(`  from the template: ${placed.length ? placed.join(', ') : 'nothing'}`
      + (skipped.length ? `; the base's: ${skipped.map(x => `${x.section} (${x.why})`).join(', ')}` : ''));
    if (propers.unplaced.length) console.log(`  kept unplaced: ${propers.unplaced.map(u => u.heading).join(', ')}`);
  }
  if (propers.apolytikion) console.log(`  apolytikion of the ${propers.apolytikion.read}: ${propers.apolytikion.why}`);
  if (propers.service === 'greatCompline') {
    // GL-095: what the Guide's rubrics decided, by name and count.
    console.log(`  ${propers.night} of the first week: quarter ${propers.canon.quarter} of the Great Canon after '${propers.canon.after}', before '${propers.canon.before}' (${propers.canon.sections.length} sections)`);
    const r = propers.scripture.readings[0];
    console.log(`  Gospel: ${r.book} ${r.ref} (${r.verses} KJV verses)${r.printedRef ? `; printed "${r.printedRef}" (erratum)` : ''}`);
    console.log(`  dropped: ${propers.dropped.map(d => `${d.why} (${d.paragraphs})`).join('; ')}`);
  }
  if (propers.service === 'littleCompline') {
    // GL-096: what the Guide's rubrics decided, by name and count.
    const e = propers.evening;
    console.log(`  ${e.kind}${e.friday ? ` Friday ${e.friday}` : ''}${e.day ? ` ${e.day}` : ''}: ${LC.shapeOf(propers)}; `
      + `${propers.canon.segments} canon heading(s), tone ${propers.canon.tones.join(', ')}; stases ${propers.stases.join(', ') || 'none'}`);
    const r = propers.scripture.readings[0];
    console.log(`  Gospel: ${r ? `${r.book} ${r.ref} (${r.verses} KJV verses)` : 'none'}`);
    for (const c of propers.choices) console.log(`  chose "${c.kept}" ("${c.section}") among ${c.among.join(', ')}`);
    console.log(`  dropped: ${propers.dropped.map(d => `${d.why} (${d.paragraphs})`).join('; ')}`);
  }
  if (propers.service === 'vesperal-liturgy') {
    // GL-154: what stays the base's, by name.
    console.log(`  Old Testament readings: the base's text kept for ${propers.scripture.keptBase.length}`
      + `${propers.scripture.keptBase.some(r => r.note) ? ` (verse numbering differs: ${propers.scripture.keptBase.filter(r => r.note).map(r => r.section).join(', ')})` : ''}`);
    console.log(`  Alleluia: the Guide prints ${propers.alleluia.printed}; ${propers.alleluia.kept} stays`);
    if (propers.notPrinted.length) console.log(`  not printed, the base's stays: ${propers.notPrinted.join(', ')}`);
  }
  if (propers.omitted) {
    const o = propers.omitted;
    console.log(`  consecutive form: left out ${o.hourDismissals} Hours' dismissals, ${o.hourOpenings} Hours' openings`);
  }
  if (propers.file.duplicate) console.log('  note: the name marks a duplicate or draft upload');
  if (record.unrecorded) console.log('  WARNING: no ETag / Last-Modified recorded for this input');
  console.log(`  covered: ${check.covered.join(', ')}`);
  console.log(`  still OCA text: ${check.uncovered.join(', ')}`);
  if (propers.patron) console.log(`  patron slot: troparia ${propers.patron.troparion}, dismissal ${propers.patron.dismissal}`);
  if (propers.thirdAntiphon) console.log(`  Third Antiphon: ${propers.thirdAntiphon.from || 'not in the file (the base\'s stays)'}`);
  if (propers.dailyAntiphons) {
    console.log(propers.dailyAntiphons.from
      ? `  daily antiphons: from ${propers.dailyAntiphons.from}; Second Antiphon refrain ${propers.dailyAntiphons.secondRefrain}`
      : `  daily antiphons DUE but not written: ${propers.dailyAntiphons.why}`);
  }
  if (propers.entrance && propers.entrance.from === 'the weekday template') console.log('  Entrance Hymn: the weekday template (the file names it, does not print it)');
  if (propers.fixed && Object.keys(propers.fixed).length) {
    console.log(`  fixed parts printed, kept but placed in no section: ${Object.keys(propers.fixed).join(', ')}`);
  }
  if (propers.litiaPointer) console.log(`  litia pointer: ${propers.litiaPointer.before ? `before ${propers.litiaPointer.before}` : 'printed'}`);
  if (propers.placement && propers.placement.placed === false) {
    console.log(`  NOT READ BY ANY ROUTE YET: ${propers.placement.why}`);
  }
  // A section the file adds, and where the route puts it (GL-149, GL-097).
  for (const pl of [].concat(propers.placement || []).filter(x => x.placed !== false)) {
    console.log(`  placed: '${pl.section}' ${pl.before ? `before '${pl.before}'` : `after '${pl.after}'`}`);
  }
  if (propers.unplaced && propers.unplaced.length) {
    // Orthros (GL-080) names each part; Vespers counts them.
    const parts = propers.unplaced.map(u => u.part).filter(Boolean);
    console.log(parts.length
      ? `  printed parts a whole-section swap cannot place, kept unplaced: ${parts.join(', ')}`
      : `  printed parts with no base section, kept unplaced: ${propers.unplaced.length}`);
  }
  if (wasSplit(propers)) console.log('  note: the prokeimenon was one paragraph, split at its first sentence');
  if (propers.memorial) console.log(`  memorial Trisagion after the Liturgy: ${propers.memorial.blocks.length} blocks, kept but placed in no section`);
  if (propers.instructions && propers.instructions.length) console.log(`  instructions kept out of the text: ${propers.instructions.length}`);
  return 0;
}

// Exported before main runs: scripts/lib/antiochian-vespers.js reads `_guide`
// from this module while a Vespers file converts.
module.exports = { toPropers, nameInfo, dateFor, classify, outputDir, provenance, splitProkeimenon,
  // GL-153: the weekend Eve a Lord's-feast Vespers file (no year in its name) is run for (corpus-run).
  weekendEveDate: (name, year) => require('./lib/antiochian-vespers').weekendEveDate(name, year),
  parseRead: (rtf) => parse(readRtf(rtf)), loadWeekdayTemplate, weekdayTemplatePath, WEEKDAY_TEMPLATE,
  // Shared with scripts/lib/antiochian-vespers.js (the Vespers and Litia files).
  _guide: { MONTHS, KEYWORDS, normHeading, fuzz, splitTone, englishParagraphs, lineOf, allCaps,
    dismissalLine, titleCase, NOTICE, NOTICE_TOO, pad, kjvText, kjvTags } };

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (err) { console.error(`antiochian-convert: ${err.message}`); process.exitCode = 1; }
}
