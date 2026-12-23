'use strict';

// The Antiochian Guide's Vesperal Liturgy files for the Eves of the Nativity
// and the Theophany (GL-154): "2 Nativity Vesp LIT", "2-Theophany-Vesperal-
// LIT" and the dated bilingual editions "Dec 24 / Jan 05 Bilingual Vesp LIT".
// Called by scripts/antiochian-convert.js, which reads the file name and the
// RTF. Holy Saturday's Vesperal Liturgy is GL-106 and the Annunciation's
// waits on a ruling (GL-155): both refused, by name.
//
// On a weekday Eve the Antiochian evening is the Vesperal Liturgy of St Basil
// (calendar/liturgy-day.js getLordsFeastEveForm → vesperalLiturgy, GL-088);
// on a Saturday or Sunday Eve it is Great Vespers with the readings (GL-153),
// and no Vesperal Liturgy is served, so such a date is refused.
//
// → `<jurisdiction>/vesperal-liturgy/<Eve>.json`, the file
// /api/vesperal-liturgy reads through the propers hook (GL-072). `sections`
// replaces the base render's (assemblers/vesperal-liturgy.js) by name:
//   Lord, I Have Cried     the heading's tone; the base's refrain and Psalms
//                          140/141 kept (fixed text, GL-077), then Verse 10…1
//                          and the stichera, the doxastikon, as printed
//   Prokeimenon            the Guide's rubric that NO daily prokeimenon is
//                          sung (the base sings the weekday's)
//   First … Nth Reading    the Guide's announcements and title around the
//                          BASE's reference and lesson, kept: the base reads
//                          orthocal's King James text, and our KJV store has
//                          the New Testament only (GL-152). The Guide's book
//                          and chapter must be the base's for that reading,
//                          and as many readings, or the run stops; a different
//                          verse numbering (Baruch) is recorded.
//   Troparion with Verses #1, #2
//                          the troparion, its refrain, the psalm's stichoi
//                          each with the refrain, Glory… Both now, the
//                          troparion whole. The base prints this section
//                          twice (after the 3rd and the 6th reading), so each
//                          run is keyed on its own (jurisdiction-propers.js
//                          RUN_KEY); the k-th set must follow the k-th group
//                          of readings.
//   Epistle                the said lines, the prokeimenon (one paragraph,
//                          split at its first sentence), the title, the KJV
//                          text for the printed reference, "Peace be to thee"
//   Gospel                 the said lines, the title, the KJV text, the answer
//   Hymn to the Theotokos  St Basil's megalynarion as printed
//   Communion Hymn         the koinonikon as printed
//   Dismissal              from the priest's "May …" (the lines before it are
//                          the base's Closing Doxology: kept unplaced, as the
//                          READ converter does), the base's first Amen kept
//   Troparion and Kontakion of the Feast
//                          the Guide's rubric and the feast's apolytikion
//                          after the dismissal (no kontakion is printed).
//                          The Theophany base has no such section: the file's
//                          `placement` puts it after the Dismissal.
// The Alleluia stays the base's: the Guide prints the triple Alleluia only,
// no verses (`alleluia` says so). Theophany's Great Blessing of Waters stays
// the base's: the file prints none (`notPrinted`). Fixed parts the file also
// prints (Psalm 103, the Great Litany, the Entrance, Gladsome Light, the
// Trisagion and its prayer) go to `fixed`, placed in no section (GL-077).
//
// It refuses rather than guesses: an unknown heading, verses that do not
// count, readings that are not the base's, a part missing all stop the run.
// Errors name a heading or a part, never the licensed text.

const path = require('path');
const { normHeading, splitTone, titleCase, pad, kjvText, kjvTags } = require('../antiochian-convert')._guide;
const { classifyVespers, checkStichera, parseVespers, _parts } = require('./antiochian-vespers');
const { itemBlocks, headed, label, spoken, block, need, ROLE, instruction, serviceLine } = _parts;
const { getVesperalLiturgyKind } = require('../../calendar/holy-week-services');
const { LABEL: KJV_LABEL } = require('./kjv');

const ROOT = path.resolve(__dirname, '..', '..');
const BASE_FIXED = {
  nativity: path.join(ROOT, 'fixed-texts', 'vesperal-liturgy-nativity-fixed.json'),
  theophany: path.join(ROOT, 'fixed-texts', 'vesperal-liturgy-theophany-fixed.json'),
};
const EVE = { nativity: { month: 12, day: 24 }, theophany: { month: 1, day: 5 } };
const FEAST_NAME = { nativity: 'Nativity', theophany: 'Theophany' };
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** The base's section for the feast's hymns after the dismissal (assemblers/vesperal-liturgy.js). */
const FEAST_SECTION = 'Troparion and Kontakion of the Feast';
const TROPARION_SECTION = 'Troparion with Verses';
/** The heading kinds this converter places (an apolytikion only after the dismissal). */
const PLACED = new Set(['fixed', 'lordICall', 'doxastikon', 'theotokion', 'otReadings', 'readingTroparion', 'readingStichoi',
  'epistle', 'gospel', 'megalynarion', 'koinonikon', 'dismissal', 'note']);

const at = (date) => new Date(`${date}T12:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);

// ── The file name and the date ────────────────────────────────────────────────

/** The feast a Vesp LIT file name declares: 'nativity' | 'theophany'. Others are refused by name. */
function feastOfName(base) {
  if (/\bHoly[\s_-]+Sat(?:urday)?\b|\bGreat[\s_-]+Saturday\b/i.test(base)) {
    throw new Error(`"${base}" is the Vesperal Liturgy of Holy Saturday (GL-106): not built`);
  }
  if (/^Mar[\s_-]+25\b|\bAnnunciation\b/i.test(base)) {
    throw new Error(`"${base}" is the Vesperal Liturgy of the Annunciation (waits on the ruling, GL-155): not built`);
  }
  if (/\bNativity\b|\bChristmas\b|^Dec[\s_-]+24\b/i.test(base)) return 'nativity';
  if (/\bTheophany\b|\bEpiphany\b|^Jan[\s_-]+0?5\b/i.test(base)) return 'theophany';
  throw new Error(`"${base}": a Vesperal Liturgy file of no feast the converter knows (Nativity, Theophany)`);
}

/**
 * The Eve the file is keyed under. A dated name ("Dec 24 …") takes its year
 * from the name or --year; a named one ("2 Nativity Vesp LIT") takes --date,
 * or --year for that civil year's Eve. The Eve must be a weekday: on a
 * Saturday or Sunday Eve the Antiochian evening is Great Vespers with the
 * readings (GL-153), and no Vesperal Liturgy is served.
 */
function vesperalLiturgyDate(info, feast, { date = null, year = null } = {}, dateFor) {
  const { month, day } = EVE[feast];
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('--date must be YYYY-MM-DD');
  let d;
  if (info.family === 'named') {
    if (date) d = date;
    else if (year) d = `${year}-${pad(month)}-${pad(day)}`;
    else throw new Error(`"${info.base}" carries no date: pass --date YYYY-MM-DD or --year YYYY`);
  } else d = dateFor(info, { date, year });
  if (+d.slice(5, 7) !== month || +d.slice(8, 10) !== day) {
    throw new Error(`${d} is not the Eve of the ${FEAST_NAME[feast]} (${pad(month)}-${pad(day)})`);
  }
  if (getVesperalLiturgyKind(at(d)) !== feast) {
    throw new Error(`${d}: the Eve falls on a ${WEEKDAYS[at(d).getUTCDay()]}, when the Antiochian evening is Great Vespers with the readings (GL-153), not the Vesperal Liturgy`);
  }
  return d;
}

// ── Headings ──────────────────────────────────────────────────────────────────

/** A Vesp LIT heading's kind; the Vespers map for the rest. */
function classifyVesperalLiturgy(text) {
  const printed = splitTone(normHeading(text));
  const bare = printed.title.replace(/"/g, '').trim();
  const k = (kind, extra = {}) => ({ kind, heading: printed.title, tone: printed.tone, ...extra });
  let m;
  // Printed once per group of readings: three times on the Nativity Eve.
  if (/^(?:THE )?OLD TESTAMENT (?:READINGS?|LESSONS?)$/.test(bare)) return k('otReadings');
  // The troparion sung with the psalm's verses after a group of readings.
  if (/^(?:THE )?TROPARION$/.test(bare)) return k('readingTroparion');
  if ((m = /^(?:THE )?STICHOI (?:FROM|OF) PSALM (\d+)$/.exec(bare))) return k('readingStichoi', { psalm: +m[1] });
  if (/\bTRISAGION\b/.test(bare)) return k('fixed', { key: /\bPRAYER\b/.test(bare) ? 'trisagionPrayer' : 'trisagion' });
  if (/^(?:THE )?(?:HOLY |LITTLE )?ENTRANCE$/.test(bare)) return k('fixed', { key: 'entrance' });
  if (/^(?:THE )?EPISTLE$/.test(bare)) return k('epistle');
  if (/^(?:THE )?(?:HOLY )?GOSPEL$/.test(bare)) return k('gospel');
  if (/\bMEGALYNARION\b/.test(bare)) return k('megalynarion');
  if (/\bKOINONIKON\b|\bCOMMUNION HYMN\b/.test(bare)) return k('koinonikon');
  return classifyVespers(text);
}

/** The title block: "Vesperal Divine Liturgy of St. Basil … of <Month DD>", the feast. */
function vesperalLiturgyHeader(lines) {
  const clean = lines.map(l => l.replace(/\*\*/g, '').trim()).filter(Boolean);
  if (!clean.length) throw new Error('no title block');
  if (!/\bVesperal\b.*\bLiturgy\b/i.test(clean[0])) throw new Error('no "Vesperal … Liturgy" title: is this a Vesp LIT file?');
}

// ── Lines ─────────────────────────────────────────────────────────────────────

const ORDINALS = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH',
  'TENTH', 'ELEVENTH', 'TWELFTH', 'THIRTEENTH', 'FOURTEENTH', 'FIFTEENTH'];
const READING_LABEL = new RegExp(`^(?:The )?(${ORDINALS.join('|')}) (?:Reading|Lesson|Prophecy)\\s*[.:]?$`, 'i');
const READING_TITLE = /^((?:The )?Reading (?:is )?from .+?)\.?\s*\(([^)]*)\)\.?\s*$/i;
const TITLE_START = /^(?:The )?Reading (?:is )?from /i;
/** What is said around a reading's title and after it (not the reading). */
const ANSWER = /^(?:Glory to Thee,? O Lord|And (?:to|with) thy spirit|Amen|Let us attend|Wisdom|Peace be (?:to|unto) (?:all|thee)|Alleluia)\b/i;

/** "The First Reading", the title "(ref)", the said lines; the lesson's paragraphs are COUNTED, never kept. */
function otReadingsLine(g, p, line, d, ctx) {
  g.readings ||= [];
  const t = p.text.trim();
  const lm = READING_LABEL.exec(t);
  if (lm) {
    g.readings.push({ label: t, n: ORDINALS.indexOf(lm[1].toUpperCase()) + 1, before: [], title: null, ref: null, after: [], body: 0 });
    return;
  }
  if (line.kind === 'instruction') { instruction(g, line, d, ctx); return; }
  const r = g.readings[g.readings.length - 1];
  if (!r) throw new Error('the Old Testament readings: a line before "The First Reading"');
  const said = line.kind === 'speaker' ? line.text : t;
  const speaker = line.kind === 'speaker' ? line.speaker : null;
  if (TITLE_START.test(said)) {
    const m = READING_TITLE.exec(said);
    if (!m) throw new Error(`the Old Testament readings: a reading title with no reference in ${r.label}`);
    if (r.title) throw new Error(`the Old Testament readings: two titles in ${r.label}`);
    Object.assign(r, { title: m[1], ref: m[2].trim(), titleSpeaker: speaker || 'reader' });
    return;
  }
  if (!r.title) { r.before.push({ speaker: speaker || 'reader', text: said }); return; }
  if (!r.body && ANSWER.test(said)) { r.after.push({ speaker: speaker || 'deacon', text: said }); return; }
  if (r.body && speaker && speaker !== 'reader') {
    throw new Error(`the Old Testament readings: the ${speaker}'s line after the lesson of ${r.label}: this shape is not built`);
  }
  r.body++;
}

/** The troparion after a group of readings: the troparion, its refrain; or Glory… and the troparion whole. */
function troparionLine(g, p, line, d, ctx) {
  const t = p.text.trim();
  if (line.kind === 'instruction' && !/^\(\s*Refrain\s*\)/i.test(t)) { instruction(g, line, d, ctx); return; }
  if (line.kind === 'doxology') { g.items.push({ type: 'doxology', text: line.text }); return; }
  if (line.kind === 'refrain') { g.items.push({ type: 'refrain', text: line.text }); return; }
  const rm = /^\(\s*Refrain\s*\)\s*(.+)$/i.exec(t);
  if (rm) { g.items.push({ type: 'refrain', text: rm[1].trim() }); return; }
  if (line.kind === 'speaker' && !['choir', 'people'].includes(line.speaker)) {
    throw new Error(`the ${line.speaker}'s line under "${normHeading(g.at)}": this shape is not built`);
  }
  if (line.kind === 'speaker' || line.kind === 'text') { g.items.push({ type: 'hymn', text: line.text }); return; }
  throw new Error(`no reader for a ${line.kind} line under "${normHeading(g.at)}"`);
}

/** "+ verse (Refrain)": each psalm verse, and whether the refrain follows it. */
function stichoiLine(g, p, line, d, ctx) {
  if (line.kind === 'instruction') { instruction(g, line, d, ctx); return; }
  if (!['text', 'verse'].includes(line.kind)) throw new Error(`no reader for a ${line.kind} line under "${normHeading(g.at)}"`);
  const m = /^\+?\s*(.*?)\s*(\(\s*Refrain\s*\)\.?)?$/i.exec(line.text.trim());
  g.items.push({ type: 'verse', text: m[1], refrain: !!m[2] });
}

/** The Epistle or the Gospel: said lines, the title "(ref)", the said lines, the reading (counted), the answers. */
function scriptureLine(g, p, line, d, ctx) {
  g.r ||= { before: [], title: null, ref: null, titleSpeaker: null, after: [], body: 0, bodySpeaker: null, end: [] };
  const r = g.r;
  if (line.kind === 'instruction') { instruction(g, line, d, ctx); return; }
  const said = line.kind === 'speaker' ? line.text : p.text.trim();
  const speaker = line.kind === 'speaker' ? line.speaker : null;
  if (TITLE_START.test(said)) {
    const m = READING_TITLE.exec(said);
    if (!m) throw new Error(`"${normHeading(g.at)}": a title with no (reference)`);
    if (r.title) throw new Error(`"${normHeading(g.at)}": two titles`);
    Object.assign(r, { title: m[1], ref: m[2].trim(), titleSpeaker: speaker });
    return;
  }
  if (!r.title) { r.before.push({ speaker: speaker || (r.before.length ? r.before[r.before.length - 1].speaker : 'reader'), text: said }); return; }
  if (!r.body) {
    if (ANSWER.test(said)) { r.after.push({ speaker: speaker || 'deacon', text: said }); return; }
    r.body = 1;
    r.bodySpeaker = speaker;
    return;
  }
  if (ANSWER.test(said)) { r.end.push({ speaker: speaker || 'choir', text: said }); return; }
  if (r.end.length) throw new Error(`"${normHeading(g.at)}": a line after the answer to the reading: this shape is not built`);
  r.body++;
}

// ── Blocks ────────────────────────────────────────────────────────────────────

const saidBlocks = (lines, prefix) => lines.map((l, i) => block(`${prefix}-${i}`, spoken(l.speaker), l.speaker, l.text));

/** The book a base reading names: its last word ("4[2] Kings" → KINGS). */
const baseBook = (book) => normHeading(book).split(' ').pop();
/** The chapter a reference starts in ("II Kings 2:6-14" → 2, "3:36-4:4" → 3). */
const chapterOf = (ref) => { const m = /(\d+)\s*:/.exec(ref); return m ? +m[1] : null; };
/** Two references to the same verses, whatever the book named before them or the separators. */
const verseSpan = (ref) => ref.replace(/^.*?(?=\b\d+\s*:)/, '').replace(/[\s;,]/g, '');
const sameRef = (a, b) => verseSpan(a) === verseSpan(b);

/** The base's readings, in order. Both Eves' bases group them, each group
 *  closed by its troparion (Holy Saturday's flat list is GL-106's). */
const baseReadings = (vf) => vf.readingGroups.flatMap(grp => grp.readings);

/** Each Guide reading as its base section: the said lines and title around the base's reference and lesson. */
function readingSections(guide, vf, ctx) {
  const base = baseReadings(vf);
  if (guide.length !== base.length) {
    throw new Error(`the Old Testament readings: the Guide prints ${guide.length}, the base reads ${base.length}: not built`);
  }
  const sections = {};
  guide.forEach((r, i) => {
    const b = base[i];
    need(r.ref, `the title and reference of ${r.label}`);
    need(r.body, `the lesson of ${r.label}`);
    if (r.n !== i + 1) throw new Error(`the Old Testament readings: ${r.label} where reading ${i + 1} belongs`);
    const words = normHeading(`${r.title} ${r.ref}`);
    const book = baseBook(b.book);
    if (!new RegExp(`\\b${book}S?\\b`).test(words)) {
      throw new Error(`${r.label}: the Guide reads another book than the base's ${book}: not built`);
    }
    if (chapterOf(r.ref) !== chapterOf(b.pericope)) {
      throw new Error(`${r.label}: the Guide reads chapter ${chapterOf(r.ref)}, the base chapter ${chapterOf(b.pericope)}: not built`);
    }
    ctx.keptReadings.push({ section: b.label, guideRef: r.ref, book: b.book, ref: b.pericope,
      ...(sameRef(r.ref, b.pericope) ? {} : { note: 'the Guide numbers the verses otherwise' }) });
    const pfx = `j-ot-${i + 1}`;
    sections[b.label] = [
      { keep: `reading-${b.order}-label` },
      ...saidBlocks(r.before, `${pfx}-before`),
      block(`${pfx}-title`, 'prayer', r.titleSpeaker, `${r.title}.`),
      ...saidBlocks(r.after, `${pfx}-after`),
      { keep: `reading-${b.order}-text` },
    ];
  });
  return sections;
}

/**
 * The troparia sung with verses, one set per base group that has one: the
 * opening troparion and refrain, the stichoi, then Glory… and the troparion
 * whole. Each set must stand where the base sings it: after the readings of
 * its group.
 */
function troparionSections(d, vf) {
  const groups = vf.readingGroups;
  const want = groups.filter(x => x.troparion).length;
  const sets = [];
  let readingsSoFar = 0, cur = null;
  for (const x of d.groups) {
    if (x.kind === 'otReadings') { readingsSoFar += (x.readings ?? []).length; continue; }
    if (x.kind === 'readingStichoi') {
      // (`whole` is set only after the stichoi, so a set with stichoi is closed to more.)
      if (!cur || cur.stichoi) throw new Error(`"${normHeading(x.at)}" not after a troparion`);
      cur.stichoi = x;
      continue;
    }
    if (x.kind !== 'readingTroparion') continue;
    if (cur && cur.stichoi && !cur.whole) { cur.whole = x; continue; }
    cur = { opening: x, stichoi: null, whole: null, after: readingsSoFar };
    sets.push(cur);
  }
  if (sets.length !== want) throw new Error(`the troparia with verses: the Guide prints ${sets.length} sets, the base sings ${want}: not built`);
  const sections = {};
  let k = 0, cumulative = 0;
  groups.forEach((grp) => {
    cumulative += grp.readings.length;
    if (!grp.troparion) return;
    const s = sets[k++];
    const name = `${TROPARION_SECTION} #${k}`;
    if (s.after !== cumulative) {
      throw new Error(`the troparion with verses ${k}: after reading ${s.after}, where the base sings it after reading ${cumulative}`);
    }
    // `whole` is taken only after the stichoi (above).
    need(s.whole, `the stichoi and the troparion after them (set ${k})`);
    const op = s.opening.items;
    const hymn = op.filter(i => i.type === 'hymn');
    const refrain = op.filter(i => i.type === 'refrain');
    need(hymn.length === 1 && refrain.length === 1, `the troparion and its refrain (set ${k})`);
    const verses = s.stichoi.items.filter(i => i.type === 'verse');
    need(verses.length, `the stichoi (set ${k})`);
    const wh = s.whole.items;
    const dox = wh.filter(i => i.type === 'doxology');
    const whole = wh.filter(i => i.type === 'hymn');
    need(dox.length === 1 && whole.length === 1 && wh.indexOf(dox[0]) < wh.indexOf(whole[0]), `Glory… and the troparion whole (set ${k})`);
    // The tone the opening heading names ("TROPARION IN TONE SIX").
    const t = s.opening.tone ? { tone: s.opening.tone } : {};
    const pfx = `j-rg${k}`;
    sections[name] = [
      block(`${pfx}-trop`, 'hymn', 'choir', hymn[0].text, { ...t, label: titleCase(s.opening.heading) }),
      block(`${pfx}-refrain`, 'hymn', 'choir', refrain[0].text, { ...t, label: 'Refrain', role: 'refrain' }),
      block(`${pfx}-stichoi`, 'rubric', null, titleCase(s.stichoi.heading)),
      ...verses.flatMap((v, i) => [
        block(`${pfx}-v${i}`, 'verse', 'reader', v.text),
        ...(v.refrain ? [block(`${pfx}-r${i}`, 'hymn', 'choir', refrain[0].text, { ...t, role: 'refrain' })] : []),
      ]),
      block(`${pfx}-glory`, 'doxology', 'choir', dox[0].text),
      block(`${pfx}-final`, 'hymn', 'choir', whole[0].text, t),
    ];
  });
  return sections;
}

/** The Epistle or the Gospel: the Guide's dialogue and title, the KJV words for its reference. */
function scriptureSection(g, kind, ctx) {
  const what = kind === 'epistle' ? 'the Epistle' : 'the Gospel';
  const r = g.r;
  need(r?.ref, `${what}: its title and (reference)`);
  need(r.body, `${what}: its reading`);
  const pfx = kind === 'epistle' ? 'j-ep' : 'j-gos';
  const kjv = kjvText(r.title, r.ref, what);
  ctx.scripture.push({ section: kind === 'epistle' ? 'Epistle' : 'Gospel', part: kind, book: kjv.book, ref: kjv.ref, verses: kjv.verses.length });
  let before = saidBlocks(r.before, `${pfx}-before`);
  if (kind === 'epistle') {
    // The prokeimenon: the reader's line before "Wisdom" and the title
    // (unlabelled), one paragraph split at its first sentence.
    const pk = r.before.findIndex(l => l.speaker === 'reader');
    need(pk >= 0, 'the prokeimenon before the Epistle');
    const parts = require('../antiochian-convert').splitProkeimenon(r.before[pk].text);
    need(parts, 'the prokeimenon\'s refrain and verse');
    before = [
      ...saidBlocks(r.before.slice(0, pk), `${pfx}-before`),
      block('j-ep-prok-refrain', 'hymn', 'reader', parts[0], { label: 'Prokeimenon', read: true }),
      block('j-ep-prok-verse', 'verse', 'reader', parts[1]),
      ...saidBlocks(r.before.slice(pk + 1), `${pfx}-after-prok`),
    ];
  }
  // The triple Alleluia printed after the Epistle opens the base's Alleluia, which stays.
  const end = r.end.filter(l => !/^Alleluia\b/i.test(l.text));
  ctx.alleluiaPrinted ||= r.end.some(l => /^Alleluia\b/i.test(l.text));
  return [
    ...before,
    block(`${pfx}-ref`, 'rubric', null, r.ref),
    block(`${pfx}-title`, 'prayer', r.titleSpeaker || (kind === 'epistle' ? 'reader' : 'priest'), r.title),
    ...saidBlocks(r.after, `${pfx}-answer`),
    block(`${pfx}-text`, 'prayer', r.bodySpeaker || (kind === 'epistle' ? 'reader' : 'priest'), kjv.text, kjvTags(kjv)),
    ...saidBlocks(end, `${pfx}-end`),
  ];
}

/** The header's feast day ("… of December 25") in the Eve's civil year. */
function headerDateOf(header, eve) {
  const m = /\bof (December|January)\s+(\d{1,2})\b/i.exec(header.join(' '));
  if (!m) return null;
  return `${eve.slice(0, 4)}-${/^Dec/i.test(m[1]) ? '12' : '01'}-${pad(+m[2])}`;
}

// ── Entry point ───────────────────────────────────────────────────────────────

/** Entry point from scripts/antiochian-convert.js. */
function vesperalLiturgyPropers(paras, filename, info, opts = {}, dateFor) {
  const feast = feastOfName(info.base);
  const date = vesperalLiturgyDate(info, feast, opts, dateFor);
  const d = parseVespers(paras, {
    bilingual: info.bilingual, classify: classifyVesperalLiturgy, header: vesperalLiturgyHeader,
    lines: { otReadings: otReadingsLine, readingTroparion: troparionLine, readingStichoi: stichoiLine,
      epistle: scriptureLine, gospel: scriptureLine, megalynarion: serviceLine, koinonikon: serviceLine },
  });
  const named = normHeading(d.header.join(' '));
  if (!new RegExp(`\\b${FEAST_NAME[feast].toUpperCase()}\\b`).test(named)) {
    throw new Error(`the file is named for the ${FEAST_NAME[feast]}; its title names another feast`);
  }
  const groups = (kind) => d.groups.filter(x => x.kind === kind);
  const one = (kind, what) => { const xs = groups(kind); need(xs.length === 1, what); return xs[0]; };
  // Every heading is placed below, or the run stops: a part this converter
  // does not place (a prokeimenon, the Aposticha, a kontakion, an apolytikion
  // before the dismissal) would otherwise be dropped unseen.
  const disAt = d.groups.findIndex(x => x.kind === 'dismissal');
  // (No dismissal: disAt is -1, and one('dismissal') below stops the run.)
  const placed = (x, i) => PLACED.has(x.kind) || (x.kind === 'apolytikion' && i > disAt);
  const stray = d.groups.find((x, i) => !placed(x, i));
  if (stray) throw new Error(`"${normHeading(stray.at)}" (${stray.kind}) in a Vesperal Liturgy file: this shape is not built`);
  const vf = require(BASE_FIXED[feast]);
  const ctx = { scripture: [], keptReadings: [], alleluiaPrinted: false };
  const sections = {};

  // Lord, I have cried: the Vespers converter's form (PRESAN's too).
  const lic = one('lordICall', 'Lord, I have cried');
  checkStichera(lic.items, 'Lord, I have cried', true);
  const licParts = d.groups.filter(x => x.part === 'lic' && x !== lic);
  need(licParts.some(x => x.kind === 'doxastikon' && x.items.some(i => i.type === 'hymn')), 'the doxastikon of Lord, I have cried');
  sections['Lord, I Have Cried'] = [
    block('j-lic-rubric', 'rubric', null, label(lic)),
    { keep: 'lic-refrain' }, { keep: 'ps140' }, { keep: 'ps141' },
    ...itemBlocks(lic, 'j-lic'),
    ...licParts.flatMap((x, i) => headed(x, 'j-lic-dox', i, { role: ROLE[x.kind] })),
  ];

  // No daily prokeimenon: the Guide's own rubric, where the base sings one.
  const noProk = d.instructions.find(i => /\bno (?:daily |evening )?prokeimenon\b/i.test(i.text));
  need(noProk, 'the rubric that no daily prokeimenon is sung');
  sections.Prokeimenon = [block('j-prok-none', 'rubric', null, noProk.text, { role: 'noProkeimenon' })];

  // The readings and the troparia with verses, each where the base has them.
  const guideReadings = groups('otReadings').flatMap(x => x.readings ?? []);
  need(guideReadings.length, 'the Old Testament readings');
  Object.assign(sections, readingSections(guideReadings, vf, ctx));
  Object.assign(sections, troparionSections(d, vf));

  sections.Epistle = scriptureSection(one('epistle', 'the Epistle'), 'epistle', ctx);
  sections.Gospel = scriptureSection(one('gospel', 'the Gospel'), 'gospel', ctx);

  const meg = one('megalynarion', 'St Basil\'s megalynarion');
  need(meg.items.some(i => i.type === 'hymn'), 'the text of the megalynarion');
  sections['Hymn to the Theotokos'] = headed(meg, 'j-meg', 0);
  const koin = one('koinonikon', 'the koinonikon');
  need(koin.items.some(i => i.type === 'hymn'), 'the text of the koinonikon');
  sections['Communion Hymn'] = headed(koin, 'j-ch', 0);

  // The dismissal from the priest's "May …"; the lines before it (the
  // blessing, "Glory to Thee, O Christ …") are the base's Closing Doxology.
  const dis = one('dismissal', 'the dismissal');
  const proper = dis.items.findIndex(l => l.speaker === 'priest' && /^May\b/i.test(l.text));
  need(proper >= 0, 'the dismissal ("May …")');
  const dismissalLead = dis.items.slice(0, proper);
  const disItems = dis.items.slice(proper);
  sections.Dismissal = disItems.map((l, i) => block(`j-dis-${i}`, spoken(l.speaker), l.speaker, l.text,
    l.slots.length ? { slots: l.slots } : {}));
  // The Guide prints the Amen only after the closing prayer; the first one is the base's.
  sections.Dismissal.splice(1, 0, { keep: 'dis-amen' });

  // After the dismissal: the Guide's rubric and the feast's apolytikion.
  // Every apolytikion follows the dismissal (the stray check above).
  const apos = groups('apolytikion');
  const others = d.groups.filter((x, i) => i > disAt && !['apolytikion', 'note'].includes(x.kind));
  if (others.length) throw new Error(`"${normHeading(others[0].at)}" after the dismissal: this shape is not built`);
  if (apos.length) {
    const rubrics = d.instructions.filter(i => i.after === dis.at);
    sections[FEAST_SECTION] = [
      ...rubrics.map((r, i) => block(`j-feast-note-${i}`, 'rubric', null, r.text)),
      ...apos.flatMap((x, i) => headed(x, 'j-feast', i)),
    ];
  }

  // Recorded, placed in no section; a key printed twice keeps both, in order.
  const fixed = {};
  groups('fixed').forEach((x, i) => {
    fixed[x.key] ??= { heading: titleCase(x.heading), placed: false, blocks: [] };
    fixed[x.key].blocks.push(...itemBlocks(x, `j-fixed-${x.key}-${i}`));
  });

  const feastDay = iso(new Date(at(date).getTime() + 86400000));
  return {
    _source: `Antiochian Online Liturgical Guide, ${path.basename(filename)}`,
    _notice: d.notice.join('\n') || null,
    _input: opts.input || null,
    date, servedFor: feastDay, jurisdiction: 'antiochian', service: 'vesperal-liturgy',
    variant: info.bilingual ? 'bilingual' : null,
    file: { type: info.type, family: info.family, bilingual: info.bilingual, duplicate: info.duplicate },
    header: d.header,
    headerDate: headerDateOf(d.header, date),
    feast, eve: date, liturgy: 'basil',
    // The Epistle and Gospel are the KJV's for the printed reference (GL-152);
    // the Old Testament lessons are the base's (orthocal's KJV), kept.
    scripture: { translation: KJV_LABEL, readings: ctx.scripture, keptBase: ctx.keptReadings },
    alleluia: { printed: ctx.alleluiaPrinted ? 'the triple Alleluia only, no verses' : 'none', kept: 'the base\'s Alleluia with its verses' },
    // What the base sings that the file does not print: the base's stays.
    // (A heading of the Blessing would stop the run: no kind places it.)
    notPrinted: feast === 'theophany' ? ['The Great Blessing of Waters'] : [],
    instructions: d.instructions,
    notes: groups('note').map(x => ({ heading: titleCase(x.heading), lines: x.items.map(it => it.text) })),
    fixed,
    dismissalLead: dismissalLead.length ? {
      placed: false, why: 'the base sings these in its Closing Doxology',
      blocks: dismissalLead.map((l, i) => block(`j-dis-lead-${i}`, spoken(l.speaker), l.speaker, l.text)),
    } : null,
    patron: { troparion: null, dismissal: disItems.some(l => l.slots.length > 0) },
    // The feast's hymns after the dismissal: in place on the Nativity Eve
    // (the base has the section), after the Dismissal on the Theophany Eve.
    ...(apos.length ? { placement: { section: FEAST_SECTION, after: 'Dismissal' } } : {}),
    sections,
  };
}

module.exports = { vesperalLiturgyPropers, classifyVesperalLiturgy, feastOfName, vesperalLiturgyDate,
  FEAST_SECTION, TROPARION_SECTION };
