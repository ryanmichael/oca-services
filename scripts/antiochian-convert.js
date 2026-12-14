#!/usr/bin/env node
'use strict';

// Turns one "Divine Liturgy Variables" file from the Antiochian Online
// Liturgical Guide into a day's propers file (see
// server-lib/overlays/jurisdiction-propers.js for the shape).
//
//   node scripts/antiochian-convert.js <file.rtf> [--out <dir>]
//
// The input and the output are LICENSED TEXT. The output goes to
// local-sources/ (git-ignored) or to a directory outside the checkout, and
// nothing printed here carries the text: errors name a heading or a part.
//
// It refuses rather than guesses: an unknown heading or a missing part stops
// the run, so a new shape in the Guide cannot silently drop a hymn.
//
// Not in the Guide's daily file, so left as the base text: the antiphons,
// entrance hymn, alleluia verses and communion hymn.
// RTF is read through macOS `textutil`.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { checkPropers } = require('./antiochian-check');

const ROOT = path.resolve(__dirname, '..');
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july',
  'august', 'september', 'october', 'november', 'december'];
const TONES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const SMALL_WORDS = new Set(['of', 'the', 'in', 'and', 'for', 'to', 'on', 'a']);

function decode(s) {
  return s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

const plain = (html) => decode(html.replace(/<br[^>]*>/g, ' ').replace(/<[^>]+>/g, ''))
  .replace(/\s+/g, ' ').trim();

/** The non-empty paragraphs, with the only two marks the layout relies on. */
function paragraphs(html) {
  const body = html.split(/<body[^>]*>/)[1] || html;
  const out = [];
  for (const m of body.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const text = plain(m[2]);
    if (!text) continue;
    const outsideItalic = plain(m[2].replace(/<i>[\s\S]*?<\/i>/g, ''));
    out.push({ text, listItem: m[1] === 'li', italic: !outsideItalic.replace(/[()*\s]/g, '') });
  }
  return out;
}

const isHeading = (t) => /[A-Z]/.test(t) && !/[a-z]/.test(t);

const titleCase = (t) => t.toLowerCase().split(' ')
  .map((w, i) => (i && SMALL_WORDS.has(w)) ? w : w.replace(/^\p{L}/u, c => c.toUpperCase()))
  .join(' ');

/** "… IN TONE FOUR" → { title: '…', tone: 4 }. */
function hymnHeading(t) {
  const m = /^(.*?) IN TONE (\w+)$/.exec(t);
  if (!m) return { title: titleCase(t), tone: null };
  const tone = TONES.indexOf(m[2].toLowerCase()) + 1;
  return { title: titleCase(m[1]), tone: tone || null };
}

function dateOf(title) {
  const m = /Liturgy Variables .*?(\w+) (\d{1,2}), (\d{4})/.exec(title);
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : 0;
  if (!month) throw new Error('no date in the title: is this a Liturgy Variables file?');
  return `${m[3]}-${String(month).padStart(2, '0')}-${String(+m[2]).padStart(2, '0')}`;
}

/** Splits the paragraphs into header, hymns, epistle, gospel and dismissal. */
function parse(html) {
  const out = { header: [], hymns: [], epistle: null, gospel: null, dismissal: [], notice: null };
  let at = null;
  for (const p of paragraphs(html)) {
    const t = p.text;
    if (/^Portions of the .*Copyright/.test(t)) { out.notice = t; at = null; continue; }
    if (p.listItem) { at = at && at.hymn ? null : at; continue; }   // an instruction to the chanters
    if (isHeading(t)) {
      if (/\b(APOLYTIKION|KONTAKION)\b/.test(t)) {
        at = { hymn: { kind: /KONTAKION/.test(t) ? 'kontakion' : 'apolytikion', ...hymnHeading(t), lines: [] } };
        out.hymns.push(at.hymn);
      } else if (t === 'THE EPISTLE') {
        at = { reading: out.epistle = { verses: [], title: null, lines: [] } };
      } else if (t === 'THE GOSPEL') {
        at = { reading: out.gospel = { verses: [], title: null, lines: [] } };
      } else if (t === 'THE DISMISSAL') {
        at = { dismissal: true };
      } else {
        throw new Error(`unknown heading "${t}"`);
      }
      continue;
    }
    if (!at) { if (!out.hymns.length) out.header.push(t); continue; }
    if (at.hymn) {
      if (!/^\(.*\)$/.test(t)) at.hymn.lines.push(t);                // (melody name)
    } else if (at.reading) {
      const r = at.reading;
      if (!r.title && /^The reading from /.test(t)) r.title = t;
      else if (!r.title) { if (p.italic) r.verses.push(t); }        // prokeimenon, then its verse
      else r.lines.push(t);
    } else if (at.dismissal) {
      const m = /^(Priest|Choir):\s*(.+)$/.exec(t);
      if (m) out.dismissal.push({ speaker: m[1].toLowerCase(), text: m[2] });
      else if (out.dismissal.length) out.dismissal[out.dismissal.length - 1].text += ' ' + t;
      else throw new Error('dismissal does not start with a speaker');
    }
  }
  return out;
}

function toPropers(html, filename) {
  const d = parse(html);
  const date = dateOf(d.header[0] || '');
  const need = (ok, what) => { if (!ok) throw new Error(`missing: ${what}`); };
  need(d.hymns.some(h => h.kind === 'apolytikion'), 'apolytikia');
  need(d.hymns.some(h => h.kind === 'kontakion'), 'kontakion');
  need(d.hymns.every(h => h.lines.length), 'the text under a hymn heading');
  need(d.epistle && d.epistle.title && d.epistle.lines.length, 'the Epistle');
  need(d.epistle.verses.length === 2, 'two prokeimenon lines');
  need(d.gospel && d.gospel.title && d.gospel.lines.length, 'the Gospel');
  need(d.dismissal.length && d.dismissal[0].speaker === 'priest', 'the dismissal');

  const block = (id, type, speaker, text, extra = {}) => ({ id, type, speaker, text, ...extra });
  const hymnBlocks = (kind, prefix) => d.hymns.filter(h => h.kind === kind).flatMap((h, i) => [
    block(`j-${prefix}-rubric-${i}`, 'rubric', null, `${h.title}${h.tone ? `, Tone ${h.tone}` : ''}:`),
    block(`j-${prefix}-${i}`, 'hymn', 'choir', h.lines.join('\n'), h.tone ? { tone: h.tone } : {}),
  ]);
  const reading = (prefix, r, before, after) => {
    const m = /^(.*?)\s*\(([^)]*)\)$/.exec(r.title);
    return [
      ...before,
      ...(m ? [block(`j-${prefix}-ref`, 'rubric', null, m[2])] : []),
      block(`j-${prefix}-title`, 'prayer', prefix === 'ep' ? 'reader' : 'priest', m ? m[1] : r.title),
      ...(prefix === 'ep' ? [{ keep: 'ep-attend' }] : [{ keep: 'gos-attend' }]),
      block(`j-${prefix}-text`, 'prayer', 'reader', r.lines.join('\n')),
      ...after,
    ];
  };
  const [refrain, verse] = d.epistle.verses;

  const sections = {
    Troparia: hymnBlocks('apolytikion', 'trop'),
    Kontakia: [...hymnBlocks('kontakion', 'kont'), { keepPrefix: 'pre-tris-' }],
    Prokeimenon: [
      block('j-prok-refrain', 'hymn', 'choir', refrain),
      block('j-prok-verse', 'verse', 'reader', verse),
      block('j-prok-refrain2', 'hymn', 'choir', refrain),
    ],
    'Epistle Reading': reading('ep', d.epistle,
      [{ keep: 'ep-wisdom' }], [{ keep: 'ep-peace' }, { keep: 'ep-peace-r' }]),
    'Gospel Reading': reading('gos', d.gospel,
      [{ keep: 'gos-deacon' }, { keep: 'gos-peace' }, { keep: 'gos-peace-r' }], [{ keep: 'gos-end' }]),
    // The base lists ITS troparia and kontakia under the communion hymn, which
    // would name hymns this service no longer has. Keep the hymns themselves.
    'Communion Hymn': [{ keep: 'ch-text' }, { keepPrefix: 'ch-2-' }],
    Dismissal: d.dismissal.map((l, i) =>
      block(`j-dis-${i}`, l.speaker === 'choir' ? 'response' : 'prayer', l.speaker, l.text)),
  };
  // The Guide prints the Amen only after the closing prayer; the first one is ours.
  sections.Dismissal.splice(1, 0, { keep: 'dis-amen' });

  return {
    _source: `Antiochian Online Liturgical Guide, ${filename}`,
    _notice: d.notice,
    date, jurisdiction: 'antiochian', service: 'liturgy',
    header: d.header,
    sections,
  };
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

function main(args) {
  const outAt = args.indexOf('--out');
  const input = args.find((a, i) => !a.startsWith('--') && !(outAt >= 0 && i === outAt + 1));
  if (!input) {
    console.error('usage: node scripts/antiochian-convert.js <file.rtf> [--out <dir>]');
    return 2;
  }
  const dir = outputDir(outAt >= 0 ? args[outAt + 1] : null);
  const html = /\.html?$/i.test(input)
    ? fs.readFileSync(input, 'utf8')
    : execFileSync('textutil', ['-convert', 'html', '-stdout', path.resolve(input)],
        { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const propers = toPropers(html, path.basename(input));
  const file = path.join(dir, propers.jurisdiction, propers.service, `${propers.date}.json`);
  const check = checkPropers(propers);
  if (check.errors.length) throw new Error(check.errors.join('; '));
  // A day's file may hold antiphons added by hand: do not overwrite it.
  if (fs.existsSync(file) && !args.includes('--force')) {
    throw new Error(`${file} exists; pass --force to replace it`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(propers, null, 2) + '\n');
  console.log(file);
  console.log(`  covered: ${check.covered.join(', ')}`);
  console.log(`  still OCA text: ${check.uncovered.join(', ')}`);
  return 0;
}

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (err) { console.error(`antiochian-convert: ${err.message}`); process.exitCode = 1; }
}

module.exports = { toPropers, paragraphs, outputDir };
