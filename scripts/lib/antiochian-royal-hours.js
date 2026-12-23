'use strict';

// The Antiochian Guide's Royal (Great) Hours of the Nativity and the
// Theophany (GL-087): "1 Nativity Royal Hours BOTH", "1-Theophany-Royal-Hours-
// BOTH", their Bilingual editions, and the dated "Dec 24 / Jan 05 Bilingual
// Royal HOURS". Called by scripts/antiochian-convert.js, which reads the file
// name and the RTF. Great Friday's Royal Hours are Phase 6 (the Guide posts
// them as PDF only): refused.
//
// → `<jurisdiction>/royal-hours/<date>.json`, the file /api/royal-hours reads
// through the propers hook (GL-072). `<date>` is the morning the Hours are
// SERVED: the Eve (12-24, 01-05) on a weekday; the Friday before when the Eve
// falls on a Saturday or Sunday (calendar/holy-week-services.js, the same
// rule the route serves by; research/other-services.md §9: NAT22, NAT23, THEO25).
//
// What the Guide prints that the rules below act on (research §9):
//   - Forefeast vs Eve. The BOTH files print the Forefeast and the Paramon
//     (Eve) apolytikia side by side (or one after the other, each under an
//     "On December 22-23 / On December 24, read the following" rubric). The
//     converter keeps ONE: the Paramon's when the date is the Eve itself, the
//     Forefeast's on the Friday the Hours were moved to. `apolytikion` says
//     which and why.
//   - Consecutive form, one dismissal. The Hours are served together: the
//     First Hour opens with "Blessed is our God"; each Hour's own dismissal is
//     left out, and so is the opening of Hours 3, 6 and 9 up to "Come, let us
//     worship" (NAT26, THEO27: the boxed parts). One dismissal, after the
//     Typika. `omitted` counts what was left out.
//   - Censing. The Guide's own rubrics stay where it prints them, as rubric
//     blocks: none at the First Hour, the great censing at the 3rd, 6th and
//     9th, before the idiomela (the 2023-2027 rule).
//
// `sections` replaces the base render's (assemblers/royal-hours.js) sections
// by name, per Hour `<Hour> — Psalms | Troparia | Stichera | Prokeimenon |
// Readings | Closing | Kontakion`, plus `Opening Prayers`, `Typika` and
// `Dismissal`. The base's "<Hour> — Closing" is split around its Kontakion,
// and a section's new content lands where its FIRST block sat, so Closing
// takes what the Guide prints from the Gospel to the kontakion, and Kontakion
// the kontakion and everything after it in the Hour (the forty "Lord, have
// mercy", the prayers, the prayer of the Hour).
//
// Readings (GL-152: the words are the King James Version's, never the
// Guide's, whose Gospel is the RSV and whose prophecies follow it in places):
//   Epistle, Gospel  the Guide's dialogue and title; the KJV text for the
//                    printed reference (scripts/lib/kjv.js).
//   Prophecy         the BASE's announcement and text, kept (the base reads
//                    orthocal's KJV for the same prophecy: the KJV store has
//                    the New Testament only). The Guide's book must be the
//                    base's book for that Hour, or the run stops; a different
//                    verse numbering (Baruch) is reported in `scripture`.
//
// It refuses rather than guesses: an unknown heading, an Hour out of order, a
// part missing, the wrong feast for the date all stop the run. Errors name a
// heading or a part, never the licensed text.

const path = require('path');
const {
  normHeading, splitTone, lineOf, allCaps, titleCase, NOTICE, NOTICE_TOO, pad, kjvText, kjvTags,
} = require('../antiochian-convert')._guide;
const { _bilingual: { bilingualEnglish } } = require('./antiochian-vespers');
const { getRoyalHoursKind } = require('../../calendar/holy-week-services');


const HOURS = ['FIRST', 'THIRD', 'SIXTH', 'NINTH'];
const HOUR_NAMES = ['First Hour', 'Third Hour', 'Sixth Hour', 'Ninth Hour'];
const PREFIX = ['fi', 'th', 'si', 'ni'];   // the base's block-id prefixes (assemblers/royal-hours.js)
const BASE_FIXED = {
  nativity: path.join(__dirname, '..', '..', 'fixed-texts', 'royal-hours-nativity-fixed.json'),
  theophany: path.join(__dirname, '..', '..', 'fixed-texts', 'royal-hours-theophany-fixed.json'),
};
const EVE = { nativity: { month: 12, day: 24 }, theophany: { month: 1, day: 5 } };
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const block = (id, type, speaker, text, extra = {}) => ({ id, type, speaker, text, ...extra });
/** A heading as a label. normHeading straightened the apostrophe, and titleCase
 *  capitalises the letter after it ("CHRIST'S" would read "Christ'S"). */
const label = (h) => titleCase(h).replace(/'S\b/g, "'s");
const spoken = (s) => (s === 'choir' || s === 'people' ? 'response' : 'prayer');
const need = (ok, what) => { if (!ok) throw new Error(`missing: ${what}`); };
const DOXOLOGY = /^(?:\+\s*)?(?:Glory to the Father|Both now and ever|Now and ever)\b/i;
const COME_LET = /^Come,? let us worship\b/i;
const VARIANT_RUBRIC = /^On (?:December|January) [\d\s,–-]+(?:and \d+\s*)?,?\s*read the following/i;
const SEPARATELY = /^NOTE:.*\bseparately\b/i;

// ── The file name and the date ────────────────────────────────────────────────

/** The feast a Royal Hours file name declares: 'nativity' | 'theophany'. */
function feastOfName(base) {
  if (/\b(?:Holy|Great)[\s_-]+Friday\b/i.test(base)) throw new Error(`"${base}" is the Royal Hours of Great Friday (Phase 6): not built`);
  if (/\bNativity\b|^Dec[\s_-]+24\b/i.test(base)) return 'nativity';
  if (/\bTheophany\b|\bEpiphany\b|^Jan[\s_-]+0?5\b/i.test(base)) return 'theophany';
  throw new Error(`"${base}": a Royal Hours file of no feast the converter knows (Nativity, Theophany)`);
}

const iso = (d) => d.toISOString().slice(0, 10);
const at = (date) => new Date(`${date}T12:00:00Z`);

/** The morning the Hours are served for the feast's Eve in civil year `y`:
 *  the Eve on a weekday, the Friday before a Saturday or Sunday Eve. */
function servedDay(feast, y) {
  const { month, day } = EVE[feast];
  const eve = new Date(Date.UTC(y, month - 1, day, 12));
  const back = { 6: 1, 0: 2 }[eve.getUTCDay()] || 0;
  return iso(new Date(eve.getTime() - back * 86400000));
}

/** { date, eve, variant }: the date the file is keyed under and which
 *  apolytikion it reads. A dated name (`Dec 24`) needs the year; a named one
 *  (`1 Nativity …`) takes --date, or --year for that civil year's Hours. */
function royalHoursDate(info, feast, { date = null, year = null } = {}) {
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('--date must be YYYY-MM-DD');
  let d;
  if (date) d = date;
  else {
    const y = info.year || year;
    if (!y) throw new Error(`"${info.base}" carries no year: pass --year YYYY (that year's Hours) or --date YYYY-MM-DD`);
    d = servedDay(feast, +y);
  }
  if (getRoyalHoursKind(at(d)) !== feast) {
    throw new Error(`${d} is not a day of the Royal Hours of the ${feast === 'nativity' ? 'Nativity' : 'Theophany'} (the Eve, or the Friday before a weekend Eve)`);
  }
  const { month, day } = EVE[feast];
  const isEve = +d.slice(5, 7) === month && +d.slice(8, 10) === day;
  const eveYear = +d.slice(0, 4);
  return { date: d, eve: `${eveYear}-${pad(month)}-${pad(day)}`, variant: isEve ? 'paramon' : 'forefeast' };
}

// ── Headings ──────────────────────────────────────────────────────────────────

const HOUR_HEADING = /^THE (FIRST|THIRD|SIXTH|NINTH) (?:GREAT )?(?:\(ROYAL\) |ROYAL )?HOUR OF (?:THE )?(NATIVITY|THEOPHANY|EPIPHANY)\b/;

/** A Royal Hours heading's kind, or null for one this converter does not know. */
function classifyHours(text) {
  const h = normHeading(text);
  const { title, tone } = splitTone(h);
  let m;
  if ((m = HOUR_HEADING.exec(h))) return { kind: 'hour', hour: HOURS.indexOf(m[1]), feast: m[2] === 'NATIVITY' ? 'nativity' : 'theophany' };
  if (/^(?:THE )?TYPIKA(?: SERVICE)?$/.test(h)) return { kind: 'typika' };
  if ((m = /^(?:THE )?PSALM (\d+)$/.exec(h))) return { kind: 'psalm', n: +m[1], heading: h };
  if (/^(?:THE )?APOLYTIKION OF (?:THE )?FOREFEAST\b/.test(title)) return { kind: 'apolytikion', which: 'forefeast', heading: title, tone };
  if (/^(?:THE )?APOLYTIKION OF (?:THE )?PARAMON\b/.test(title)) return { kind: 'apolytikion', which: 'paramon', heading: title, tone };
  if (/^(?:THE )?THEOTOKION\b/.test(title)) return { kind: 'theotokion', heading: title, tone };
  if (/^(?:THE )?IDIOMEL(?:A|ON)\b/.test(title)) return { kind: 'idiomela', heading: title, tone };
  if (/^(?:THE )?OLD TESTAMENT PROPHECY$|^(?:THE )?PROPHECY$/.test(h)) return { kind: 'prophecy' };
  if (/^(?:THE )?EPISTLE$/.test(h)) return { kind: 'epistle' };
  if (/^(?:THE )?(?:HOLY )?GOSPEL$/.test(h)) return { kind: 'gospel' };
  if (/^(?:THE )?KONTAKION\b/.test(title)) return { kind: 'kontakion', heading: title, tone };
  if (/^(?:THE )?PRAYER OF THE (?:FIRST|THIRD|SIXTH|NINTH) HOUR\b/.test(h)) return { kind: 'hourPrayer', heading: h };
  if (/^(?:THE )?DISMISSAL$/.test(h)) return { kind: 'dismissal' };
  // The Typika's own parts.
  if (/^(?:THE )?HYMN OF JUSTIN\w*$|^ONLY-? ?BEGOTTEN SON\b/.test(h)) return { kind: 'typikaPart', heading: h };
  if (/^(?:THE )?BEATITUDES\b/.test(h)) return { kind: 'typikaPart', heading: h };
  if (/^(?:THE )?TYPIKA STICHOI\b|^(?:THE )?STICHOI\b/.test(h)) return { kind: 'typikaPart', heading: h };
  if (/^(?:THE )?CREED$|^(?:THE )?SYMBOL OF FAITH$/.test(h)) return { kind: 'typikaPart', heading: h };
  if (/^(?:THE )?LORD'S PRAYER$/.test(h)) return { kind: 'typikaPart', heading: h };
  return null;
}

/** A centred line that is a heading: underlined, bold or in capitals (not italic). */
const isHeading = (p) => p.center && !p.italic && /\p{L}/u.test(p.text) && (p.underline || p.bold || allCaps(p.text));
/** "In Tone Eight", centred under the idiomela heading (the English edition). */
const toneLabel = (p) => {
  if (!p.center) return null;
  const { title, tone } = splitTone(normHeading(`X ${p.text}`));
  return title === 'X' && tone ? tone : null;
};

// ── Parse ─────────────────────────────────────────────────────────────────────

/** The text of a line without its speaker, and the speaker. */
const said = (line) => (line.kind === 'speaker' ? { speaker: line.speaker, text: line.text } : { speaker: null, text: line.text });

function parseRoyalHours(paras) {
  const d = { header: [], hours: [], typika: null, dismissal: null, instructions: [], notice: [],
    omitted: { hourDismissals: 0, hourOpenings: 0, variantRubrics: 0 } };
  let hour = null, g = null, where = 'header', ended = false;
  const english = bilingualEnglish(paras);
  const open = (kind, extra = {}) => {
    g = { kind, lines: [], ...extra };
    if (where === 'typika') d.typika.parts.push(g);
    else if (where === 'hour') hour.groups.push(g);
    return g;
  };
  for (const p of english) {
    const t = p.text.trim();
    if (!t || !/\p{L}/u.test(t)) continue;
    // The credits after the last "Amen" of the dismissal, and the copyright notice.
    if (ended || NOTICE.test(t) || (NOTICE_TOO.test(t) && p.size && p.size <= 22)
      || (where === 'dismissal' && d.dismissal.lines.some(l => l.kind === 'speaker' && /^Amen\.?$/i.test(l.text)))) {
      d.notice.push(t); ended = true; continue;
    }
    if (isHeading(p)) {
      const c = classifyHours(t);
      if (!c) {
        if (where === 'header') { d.header.push(t); continue; }
        throw new Error(`unknown heading "${normHeading(t)}"`);
      }
      if (c.kind === 'hour') {
        const n = d.hours.length;
        if (where === 'typika' || c.hour !== n) throw new Error(`"${normHeading(t)}": the Hours out of order (expected the ${HOURS[n] || 'Typika'})`);
        hour = { n, feast: c.feast, groups: [] };
        d.hours.push(hour);
        where = 'hour';
        open('opening');
        continue;
      }
      if (c.kind === 'typika') {
        if (d.hours.length !== 4 || d.typika) throw new Error(`"${normHeading(t)}" before the Ninth Hour`);
        d.typika = { parts: [] };
        where = 'typika';
        g = null;
        continue;
      }
      if (where === 'header') throw new Error(`"${normHeading(t)}" before the First Hour`);
      if (c.kind === 'dismissal') {
        if (where === 'hour') { d.omitted.hourDismissals++; g = { kind: 'hourDismissal', lines: [] }; continue; }
        d.dismissal = g = { kind: 'dismissal', lines: [] };
        where = 'dismissal';
        continue;
      }
      if (where === 'dismissal') throw new Error(`"${normHeading(t)}" after the dismissal`);
      if (where === 'typika') {
        if (!['psalm', 'typikaPart', 'kontakion'].includes(c.kind)) throw new Error(`"${normHeading(t)}" in the Typika: this shape is not built`);
        open(c.kind, { heading: c.heading, n: c.n, tone: c.tone });
        continue;
      }
      if (c.kind === 'typikaPart' || c.kind === 'hourPrayer') {
        if (c.kind === 'typikaPart') throw new Error(`"${normHeading(t)}" inside an Hour`);
        open('hourPrayer', { heading: c.heading });
        continue;
      }
      // The bilingual edition heads each idiomelon: one group per Hour still.
      if (c.kind === 'idiomela' && g && g.kind === 'idiomela') { g.lines.push({ kind: 'tone', tone: c.tone }); continue; }
      open(c.kind, { heading: c.heading, n: c.n, which: c.which, tone: c.tone });
      if (c.kind === 'idiomela' && c.tone) g.lines.push({ kind: 'tone', tone: c.tone });
      continue;
    }
    if (where === 'header') {
      const line = lineOf(p);
      if (line.kind === 'instruction') d.instructions.push({ after: 'title', text: t });
      else d.header.push(t);
      continue;
    }
    const tone = toneLabel(p);
    if (tone) {
      if (!g || g.kind !== 'idiomela') throw new Error(`a tone label outside the idiomela ("${normHeading(t)}")`);
      g.lines.push({ kind: 'tone', tone });
      continue;
    }
    if (p.center && /^In (?:the )?(?:\w+ )*Tone\b|^In Tone\b/i.test(t)) throw new Error(`a tone the converter cannot read ("${normHeading(t)}")`);
    if (!g) throw new Error('text before the first part of the Typika');
    const line = lineOf(p);
    // An Hour's own dismissal is left out (consecutive form): its lines too.
    if (g.kind === 'hourDismissal') continue;
    if (line.kind === 'instruction' && (VARIANT_RUBRIC.test(t) || SEPARATELY.test(t))) {
      if (VARIANT_RUBRIC.test(t)) d.omitted.variantRubrics++;
      d.instructions.push({ after: g.heading || g.kind, text: t });
      continue;
    }
    g.lines.push({ ...line, p });
  }
  need(d.hours.length === 4, 'the four Hours');
  need(d.typika, 'the Typika');
  need(d.dismissal && d.dismissal.lines.length, 'the dismissal after the Typika');
  return d;
}

// ── Blocks ────────────────────────────────────────────────────────────────────

/** A group's lines as blocks: speakers carry to the unlabelled lines after them. */
function lineBlocks(lines, prefix, { speaker: first = 'reader' } = {}) {
  let who = first;
  return lines.map((l, i) => {
    const id = `${prefix}-${i}`;
    if (l.kind === 'instruction') return block(id, 'rubric', null, l.text);
    if (l.kind === 'verse') return block(id, 'verse', 'reader', l.text);
    const { speaker, text } = said(l);
    if (speaker) who = speaker;
    if (DOXOLOGY.test(text)) return block(id, 'doxology', who, text.replace(/^\+\s*/, ''));
    if (/^\+\s/.test(text)) return block(id, 'verse', who, text.replace(/^\+\s*/, ''));
    return block(id, spoken(who), who, text);
  });
}

/** The hymn of a group (apolytikion, theotokion, kontakion): its first text
 *  line; a "Both now" before it and the lines after it are returned apart. */
function hymnOf(g, what) {
  const lines = g.lines.filter(l => l.kind !== 'instruction');
  let i = 0;
  const lead = [];
  while (i < lines.length && DOXOLOGY.test(said(lines[i]).text)) lead.push(lines[i++]);
  need(i < lines.length, `the text of ${what}`);
  return { lead, hymn: said(lines[i]).text, rest: lines.slice(i + 1), rubrics: g.lines.filter(l => l.kind === 'instruction') };
}

/** "(… (ref))" at the end of a title, and the title without it. */
function splitTitle(t, what) {
  // "… of Jeremiah (Baruch 3:36-4:4)." names the book inside the brackets.
  const inner = /^(.*?)[.,]?\s*\(([A-Za-z]+)\s+(\d[^()]*)\)\.?$/.exec(t);
  if (inner) return { title: `${inner[1].trim()} ${inner[2]}`, ref: inner[3].trim() };
  const m = /^(.*?)[.,]?\s*\((\d[^()]*)\)\.?$/.exec(t);
  if (!m) throw new Error(`${what}: no (reference) in its title`);
  return { title: m[1].trim(), ref: m[2].trim() };
}

const TITLE_LINE = /^The reading (?:is )?from /i;
const ANSWER = /^(?:Glory to Thee,? O Lord|And (?:to|with) thy spirit|Amen)\b/i;

/** A reading group: { before, title, answers, text, after }. Lines after the
 *  text that are not its answer (the verses read after the First Hour's
 *  Gospel) are `rest`. */
function readingOf(g, what) {
  const r = { before: [], title: null, titleSpeaker: null, answers: [], text: [], after: [], rest: [] };
  for (const l of g.lines) {
    if (l.kind === 'instruction') { (r.text.length ? r.rest : r.before).push(l); continue; }
    const { speaker, text } = said(l);
    if (!r.title) {
      if (TITLE_LINE.test(text)) { r.title = text; r.titleSpeaker = speaker; continue; }
      r.before.push(l);
      continue;
    }
    if (!r.text.length) {
      if (ANSWER.test(text) || /^Let us attend\b|^Wisdom\b|^Peace be (?:to|unto) all\b/i.test(text)) { r.answers.push(l); continue; }
      r.text.push(l);
      continue;
    }
    if (r.rest.length) { r.rest.push(l); continue; }
    if (ANSWER.test(text)) { r.after.push(l); continue; }
    // A reading in several paragraphs, until its answer; then what follows.
    if (r.after.length) r.rest.push(l); else r.text.push(l);
  }
  need(r.title, `the title of ${what}`);
  need(r.text.length, `the text of ${what}`);
  return r;
}

const prokSplit = (t) => require('../antiochian-convert').splitProkeimenon(t);

/** The Hour's blocks, by base section. */
function hourSections(hour, ctx) {
  const { n } = hour;
  const name = HOUR_NAMES[n], pfx = `j-${PREFIX[n]}`;
  const out = {};
  const groups = (kind) => hour.groups.filter(x => x.kind === kind);
  const one = (kind, what) => { const xs = groups(kind); need(xs.length === 1, `${what} of the ${name}`); return xs[0]; };

  // Opening: the First Hour's is the service's; the others' is left out up to
  // "Come, let us worship" (consecutive form).
  const opening = one('opening', 'the opening').lines;
  const come = opening.findIndex(l => COME_LET.test(said(l).text));
  need(come >= 0, `"Come, let us worship" at the ${name}`);
  if (n === 0) out['Opening Prayers'] = lineBlocks(opening, `${pfx}-open`);
  else if (come > 0) ctx.omitted.hourOpenings++;
  const comeLet = n === 0 ? [] : lineBlocks(opening.slice(come), `${pfx}-come`);

  // Psalms, then the Glory, Alleluia… after the last one (the Troparia's lead).
  const psalms = groups('psalm');
  need(psalms.length === 3, `the three psalms of the ${name}`);
  const psBlocks = [...comeLet], afterPsalms = [];
  psalms.forEach((ps, k) => {
    const lines = ps.lines;
    // The Glory after the psalm's text ends the psalmody; what follows it
    // (rubrics too: "read plainly the apolytikion") leads the Troparia.
    const end = lines.findIndex((l, i) => i > 0 && l.kind !== 'instruction' && DOXOLOGY.test(said(l).text));
    const own = end >= 0 ? lines.slice(0, end) : lines;
    if (end >= 0) {
      if (k !== psalms.length - 1) throw new Error(`a Glory after Psalm ${ps.n}, before the last psalm of the ${name}`);
      afterPsalms.push(...lines.slice(end));
    }
    if (own.some(l => l.kind === 'instruction')) throw new Error(`a rubric inside Psalm ${ps.n} of the ${name}: not built`);
    need(own.length, `the text of Psalm ${ps.n}`);
    psBlocks.push(block(`${pfx}-ps${ps.n}-title`, 'rubric', null, `Psalm ${ps.n}`),
      block(`${pfx}-ps${ps.n}`, 'prayer', 'reader', own.map(l => said(l).text).join('\n')));
  });
  need(afterPsalms.length, `the Glory after the psalms of the ${name}`);
  out[`${name} — Psalms`] = psBlocks;

  // Troparia: the Glory/Alleluia, the day's apolytikion (ONE of the two), the
  // Theotokion. A rubric after the Theotokion belongs to the idiomela.
  const apos = groups('apolytikion');
  const chosen = apos.filter(x => x.which === ctx.variant);
  need(chosen.length === 1, `the apolytikion of the ${ctx.variant === 'paramon' ? 'Paramon' : 'Forefeast'} at the ${name}`);
  need(apos.length === 2, `both apolytikia (Forefeast and Paramon) at the ${name}`);
  const a = hymnOf(chosen[0], `the apolytikion at the ${name}`);
  const theot = one('theotokion', 'the theotokion');
  const th = hymnOf(theot, `the theotokion of the ${name}`);
  out[`${name} — Troparia`] = [
    ...lineBlocks(afterPsalms, `${pfx}-alleluia`),
    // A rubric printed before the apolytikia ("read plainly") stays above them.
    ...lineBlocks(a.rubrics, `${pfx}-apo-rubric`),
    block(`${pfx}-apolytikion`, 'hymn', 'reader', a.hymn, {
      label: label(chosen[0].heading), variant: ctx.variant, read: true,
      ...(chosen[0].tone ? { tone: chosen[0].tone } : {}) }),
    ...lineBlocks(th.lead, `${pfx}-theot-dox`),
    block(`${pfx}-theotokion`, 'hymn', 'reader', th.hymn, { label: 'Theotokion', role: 'theotokion', read: true }),
  ];
  need(!a.rest.length, `nothing after the apolytikion's text at the ${name}`);
  need(!th.rest.length, `nothing after the theotokion's text at the ${name}`);

  // Stichera: the idiomela, each under its tone, with the verse or Glory
  // before it; the censing and "chanted sticharically" rubrics first.
  const idio = one('idiomela', 'the idiomela');
  const carried = th.rubrics;
  let tone = null, fresh = true;
  const sti = lineBlocks(carried, `${pfx}-sti-rubric`);
  for (const l of idio.lines) {
    const id = `${pfx}-sti-${sti.length}`;   // numbered by the blocks made, so a tone line takes no number
    const wasFresh = fresh;
    fresh = true;
    if (l.kind === 'tone') { tone = l.tone; continue; }
    if (l.kind === 'instruction') { sti.push(block(id, 'rubric', null, l.text)); continue; }
    if (l.kind === 'verse') { sti.push(block(id, 'verse', 'reader', l.text)); continue; }
    const { text } = said(l);
    if (DOXOLOGY.test(text)) { sti.push(block(id, 'doxology', null, text)); continue; }
    // A line straight after a hymn's (no verse, Glory, tone or rubric
    // between) is that hymn's: the Ninth Hour's last idiomelon is printed
    // phrase by phrase.
    const prev = sti[sti.length - 1];
    fresh = false;
    if (!wasFresh && prev && prev.type === 'hymn') { prev.text = `${prev.text}\n${text}`; continue; }
    need(tone, `the tone of an idiomelon at the ${name}`);
    sti.push(block(id, 'hymn', 'choir', text, { tone, label: 'Idiomelon' }));
  }
  const hymns = sti.filter(b => b.type === 'hymn');
  need(hymns.length >= 3, `three idiomela at the ${name}`);
  out[`${name} — Stichera`] = sti;

  // Prokeimenon and the prophecy: the prokeimenon is the reader's line before
  // "Wisdom" and the title (unlabelled in the Guide).
  const proph = readingOf(one('prophecy', 'the Old Testament prophecy'), `the prophecy at the ${name}`);
  const pk = proph.before.findIndex(l => l.kind !== 'instruction' && said(l).speaker === 'reader');
  need(pk >= 0, `the prokeimenon at the ${name}`);
  const parts = prokSplit(said(proph.before[pk]).text);
  out[`${name} — Prokeimenon`] = [
    ...lineBlocks(proph.before.slice(0, pk), `${pfx}-prok-lead`),
    block(`${pfx}-prok-refrain`, 'hymn', 'reader', parts ? parts[0] : said(proph.before[pk]).text, { read: true }),
    ...(parts ? [block(`${pfx}-prok-verse`, 'verse', 'reader', parts[1])] : []),
  ];
  const t0 = splitTitle(proph.title, `the prophecy at the ${name}`);
  const base = ctx.base.hours[['first', 'third', 'sixth', 'ninth'][n]].prophecy;
  // "the prophecy of Isaiah", "of Jeremiah Baruch", "of Jeremiah (Baruch …)": the last book named.
  const guideBook = normHeading(t0.title).replace(/^.*\bPROPHECY OF (?:THE )?/, '').split(' ').pop();
  const baseBook = normHeading(base.book).split(' ')[0];
  if (guideBook !== baseBook) {
    throw new Error(`the prophecy at the ${name}: the Guide reads ${guideBook}, the base ${baseBook}: not built`);
  }
  ctx.keptReadings.push({ section: `${name} — Readings`, part: 'prophecy', guideRef: t0.ref, book: base.book, ref: base.pericope,
    ...(t0.ref.replace(/\s/g, '') === base.pericope.replace(/\s/g, '') ? {} : { note: 'the Guide numbers the verses otherwise' }) });

  const said2 = (lines, at) => lineBlocks(lines, `${pfx}-${at}`, { speaker: 'priest' });
  const readings = [
    ...said2(proph.before.slice(pk + 1), 'proph-before'),
    { keep: `${PREFIX[n]}-proph-intro` },
    ...said2(proph.answers, 'proph-answer'),
    { keep: `${PREFIX[n]}-prophecy` },
  ];
  for (const [kind, what, at] of [['epistle', 'the Epistle', 'ep'], ['gospel', 'the Gospel', 'gos']]) {
    const r = readingOf(one(kind, what), `${what} at the ${name}`);
    const { title, ref } = splitTitle(r.title, `${what} at the ${name}`);
    const kjv = kjvText(title, ref, `${what} at the ${name}`, { joiner: '\n\n' });
    ctx.scripture.push({ section: `${name} — Readings`, part: kind, book: kjv.book, ref: kjv.ref, verses: kjv.verses.length });
    readings.push(
      ...said2(r.before, `${at}-before`),
      block(`${pfx}-${at}-ref`, 'rubric', null, ref),
      block(`${pfx}-${at}-title`, 'prayer', r.titleSpeaker || (kind === 'gospel' ? 'priest' : 'reader'), title),
      ...said2(r.answers, `${at}-answer`),
      block(`${pfx}-${at}-text`, 'prayer', kind === 'gospel' ? 'priest' : 'reader', kjv.text, kjvTags(kjv)),
      ...said2(r.after, `${at}-after`),
    );
    if (kind === 'epistle') need(!r.rest.length, `nothing after the Epistle's text at the ${name}`);
    else ctx.afterGospel = r.rest;
  }
  out[`${name} — Readings`] = readings;

  // Closing (before the kontakion) and Kontakion (it and all after it).
  out[`${name} — Closing`] = lineBlocks(ctx.afterGospel, `${pfx}-close`);
  need(out[`${name} — Closing`].length, `the Trisagion prayers after the Gospel at the ${name}`);
  const kon = one('kontakion', 'the kontakion');
  const kh = hymnOf(kon, `the kontakion of the ${name}`);
  const prayers = groups('hourPrayer');
  out[`${name} — Kontakion`] = [
    ...lineBlocks(kh.rubrics, `${pfx}-kon-rubric`),
    block(`${pfx}-kontakion`, 'hymn', 'reader', kh.hymn, { label: label(kon.heading), read: true, ...(kon.tone ? { tone: kon.tone } : {}) }),
    ...lineBlocks(kh.rest, `${pfx}-kon-after`),
    ...prayers.flatMap((x, i) => [block(`${pfx}-prayer-${i}-rubric`, 'rubric', null, label(x.heading)),
      ...lineBlocks(x.lines, `${pfx}-prayer-${i}`, { speaker: 'priest' })]),
  ];
  return out;
}

/** The weekday clause the dismissal reads on `date`: the Guide's line for it. */
function weekdayClause(lines, date) {
  const dow = WEEKDAYS[at(date).getUTCDay()];
  const said = lines.map(l => /^On ([A-Za-z ,]+?), say:\s*(.*)$/.exec(l.text)).filter(Boolean);
  const hit = said.find(m => m[1].toLowerCase().split(/\s*(?:,|\band\b)\s*/).includes(dow));
  return { clause: hit ? hit[2] : null, printed: said.length };
}

/** The patron placeholder: the italic run naming the patron, else the printed
 *  "of Saint N., (…patron…);" clause in plain type. */
function patronSlots(text, p) {
  const slots = [];
  for (const r of (p && p.runs) || []) {
    const w = r.text.replace(/[\s ]+/g, ' ').trim();
    if (r.i && /\bpatron\b/i.test(w) && text.includes(w)) slots.push({ name: 'patron', text: w });
  }
  if (!slots.length) {
    const m = /\bof Saint N\.,?[^;]*\bpatron\b[^;]*;/.exec(text);
    if (m) slots.push({ name: 'patron', text: m[0] });
  }
  return slots;
}

/** The final dismissal: the weekday's clause put into "May Christ our true God". */
function dismissalBlocks(lines, date) {
  const { clause, printed } = weekdayClause(lines.filter(l => l.kind === 'instruction'), date);
  const out = [];
  let mayChrist = null;
  for (const l of lines) {
    if (l.kind === 'instruction' && /^On [A-Za-z ,]+, say:/.test(l.text)) continue;
    if (l.kind === 'instruction') { out.push({ rubric: l.text }); continue; }
    const { speaker, text } = said(l);
    if (speaker) {
      const item = { speaker, text, p: l.p };
      out.push(item);
      if (speaker === 'priest' && /^May Christ\b/i.test(text)) mayChrist = item;
      continue;
    }
    // A continuation of the line above ("…at the supplication of …").
    const last = [...out].reverse().find(x => x.speaker);
    need(last, 'the dismissal\'s first speaker');
    last.text = `${last.text} ${text.replace(/^(?:…|\.\.\.)\s*/, '')}`;
    last.more = (last.more || []).concat(l.p);
  }
  need(mayChrist, 'the dismissal ("May Christ our true God")');
  if (printed) {
    need(clause, `the dismissal's clause for a ${WEEKDAYS[at(date).getUTCDay()]}`);
    // The clause follows "…holy Mother;", before the continuation.
    const [head, ...tail] = mayChrist.text.split(/(?<=;)\s+/);
    mayChrist.text = [head, clause, ...tail].join(' ');
  }
  return out.map((x, i) => {
    if (x.rubric) return block(`j-dis-${i}`, 'rubric', null, x.rubric);
    const slots = [x.p, ...(x.more || [])].flatMap(pp => patronSlots(x.text, pp))
      .filter((s, k, all) => all.findIndex(o => o.text === s.text) === k);
    return block(`j-dis-${i}`, spoken(x.speaker), x.speaker, x.text, slots.length ? { slots } : {});
  });
}

function typikaBlocks(typika) {
  return typika.parts.flatMap((x, i) => {
    const head = block(`j-typ-${i}-rubric`, 'rubric', null, x.kind === 'psalm' ? `Psalm ${x.n}` : label(x.heading));
    if (x.kind === 'kontakion') {
      const kh = hymnOf(x, 'the kontakion of the Typika');
      return [head, block(`j-typ-${i}-kontakion`, 'hymn', 'reader', kh.hymn, { label: label(x.heading), read: true }),
        ...lineBlocks(kh.rest, `j-typ-${i}-after`)];
    }
    if (x.kind === 'psalm') {
      const lead = [];
      let k = 0;
      while (k < x.lines.length && DOXOLOGY.test(said(x.lines[k]).text)) lead.push(x.lines[k++]);
      need(k < x.lines.length, `the text of Psalm ${x.n} at the Typika`);
      return [head, ...lineBlocks(lead, `j-typ-${i}-dox`),
        block(`j-typ-${i}-psalm`, 'prayer', 'reader', x.lines.slice(k).map(l => said(l).text).join('\n'))];
    }
    need(x.lines.length, `the text under "${normHeading(x.heading)}" at the Typika`);
    return [head, ...lineBlocks(x.lines, `j-typ-${i}`)];
  });
}

/** Entry point from scripts/antiochian-convert.js. */
function royalHoursPropers(paras, filename, info, opts = {}) {
  const feast = feastOfName(info.base);
  const { date, eve, variant } = royalHoursDate(info, feast, opts);
  const d = parseRoyalHours(paras);
  for (const h of d.hours) if (h.feast !== feast) throw new Error(`the file is named for the ${feast}, its Hours are of the ${h.feast}`);
  const ctx = { feast, variant, base: require(BASE_FIXED[feast]), scripture: [], keptReadings: [], omitted: d.omitted, afterGospel: [] };
  const sections = {};
  for (const h of d.hours) Object.assign(sections, hourSections(h, ctx));
  const typ = d.typika.parts;
  for (const want of ['PSALM 102', 'PSALM 145', 'BEATITUDES', 'CREED', 'KONTAKION', 'PSALM 33']) {
    need(typ.some(x => (x.kind === 'psalm' ? `PSALM ${x.n}` : `${x.kind === 'kontakion' ? 'KONTAKION ' : ''}${x.heading}`).includes(want)),
      `${titleCase(want)} at the Typika`);
  }
  sections.Typika = typikaBlocks(d.typika);
  sections.Dismissal = dismissalBlocks(d.dismissal.lines, date);
  const variantName = [info.bilingual && 'bilingual'].filter(Boolean).join('.') || null;
  return {
    _source: `Antiochian Online Liturgical Guide, ${path.basename(filename)}`,
    _notice: d.notice.join('\n') || null,
    _input: opts.input || null,
    date, jurisdiction: 'antiochian', service: 'royal-hours',
    variant: variantName,
    file: { type: info.type, family: info.family, bilingual: info.bilingual, duplicate: info.duplicate },
    header: d.header,
    headerDate: null,
    feast, eve,
    // Which apolytikion is read (research §9): the Paramon's on the Eve, the
    // Forefeast's on the Friday the Hours were moved to.
    apolytikion: { read: variant, why: variant === 'paramon' ? `the Hours are served on the Eve (${eve})`
      : `the Eve (${eve}) falls on a ${WEEKDAYS[at(eve).getUTCDay()]}: the Hours move to Friday ${date}` },
    // The consecutive form (one dismissal, after the Typika).
    consecutive: true,
    omitted: d.omitted,
    // `readings` are the KJV's by the printed reference; `keptBase` the
    // prophecies, read from the base render (orthocal's KJV), never the Guide.
    scripture: { translation: 'King James Version', readings: ctx.scripture, keptBase: ctx.keptReadings },
    instructions: d.instructions,
    patron: { troparion: false, dismissal: sections.Dismissal.some(b => b.slots && b.slots.length) },
    sections,
  };
}

module.exports = { royalHoursPropers, classifyHours, feastOfName, royalHoursDate, servedDay, HOUR_NAMES };
