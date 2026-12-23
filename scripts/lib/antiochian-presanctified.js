'use strict';

// The Antiochian Guide's Presanctified files (GL-094): the weekly PRESAN
// variables ("<Mon> <DD> <YYYY> PRESAN.rtf", English or Bilingual), with the
// Guide's 31-page template ("Presanctified Liturgy.rtf") read by
// scripts/antiochian/presanctified-template.js. Called by
// scripts/antiochian-convert.js, which reads the file name and the RTF.
//
// A weekly file is Lenten Vespers with its two readings, then "The
// Presanctified Divine Liturgy continues as usual", then the Dismissal
// (projects/antiochian-liturgy/research/other-services.md §6). It reads
// through the Vespers parser (antiochian-vespers.js parseVespers) with its own
// heading map, title check and Lenten readings. It refuses rather than
// guesses: an unknown heading, or verses that do not count, stop the run.
// Errors name a heading or a part, never the licensed text.
//
// PRESAN → `<jurisdiction>/presanctified/<date>.json`, the file
// /api/presanctified reads (GL-072). Its `sections`, by the base's
// (assemblers/presanctified.js) section names:
//   Lord, I Have Cried   the heading's tone; the base's refrain and Psalms
//                        140/141 kept; then Verse 10…1 (Verse 30…1 when the
//                        file prints the 24 penitential stichera) and the
//                        stichera, the doxastikon and theotokion
//   Evening Prokeimenon  each reading: its prokeimenon and announcements as
//                        printed, the Guide's title and reference, and a
//                        "[Book ref]" placeholder for the lesson (as the base
//                        prints). The lesson's own words are NEVER kept: the
//                        Guide prints a modern version. (Our KJV store,
//                        scripts/lib/kjv.js, reads the Old Testament too
//                        since GL-153; reading these lessons from it is not
//                        done here yet.)
//   Let My Prayer Arise  from the template, when one is found: the priest's
//                        verses and the choir's refrain, as the Archdiocese
//                        sings it (the base gives the choir both)
//   Epistle Reading,     a saint's day only (St Mark, the Forty Martyrs, the
//   Gospel Reading       Forerunner's Head; GL-156): the printed announcements,
//                        the reference and title, and the KING JAMES VERSION's
//                        words for the reference (scripts/lib/kjv.js, GL-152),
//                        never the Guide's. The base has no such sections, so
//                        the file's `placement` (GL-149) puts them after "Let
//                        My Prayer Arise", where the template prints them.
//   Communion Hymn       a saint's day only: the saint's Koinonikon, then the
//                        base's "O taste and see" (`keep: 'ch-text'`): the
//                        saint's is sung at the clergy's communion, "O taste
//                        and see" at the faithful's (the saints' files)
//   Dismissal            the printed exchange, whole (and its patron slot)
//   and, from the template (GL-157), the parts of the Antiochian order the
//   base's render places from the jurisdiction's rubrics: the Litany of
//   Fervent Supplication; the Litany for those preparing for Illumination
//   (from the fourth Wednesday); Psalm 50 and the Prayer of St Ephrem after
//   "Now the Powers"; the Lenten post-communion hymn; Psalms 33 and 144 after
//   the Dismissal (templateSections; the file's `order` says which were placed)
// The ORDER is not the file's: the Prayer of St Ephrem after "Let my prayer
// arise", the read "O Gladsome Light" and the fifth week's Kathisma are the
// jurisdiction's rubrics (fixed-texts/translations/antiochian/rubrics/
// presanctified.json). The file records what it printed so a contract can
// hold the rubric to the Guide: `kathisma.printed` must be the Kathisma the
// rule gives (calendar/liturgy-day.js presanctifiedKathisma), or the run
// stops, and `gladsomeLight.read` says the heading reads "(Plain Reading)".
// Fixed parts it also prints (Psalm 103, the litanies, the Kathisma's psalms,
// the Entrance, "O Gladsome Light") go to `fixed`, placed in no section, as
// the Vespers converter does. The first Wednesday's Compline Gospel goes to
// `unplaced` with its title and reference only (the template reads it here
// only when the parish serves no Great Compline that evening), and so does a
// printed "O taste and see" (the base's Communion Hymn is that hymn).

const fs = require('fs');
const path = require('path');
const { normHeading, splitTone, titleCase, MONTHS, pad, kjvText, kjvTags } = require('../antiochian-convert')._guide;
const { classifyVespers, checkStichera, parseVespers, _parts } = require('./antiochian-vespers');
const { LABEL: KJV_LABEL } = require('./kjv');
const { itemBlocks, headed, label, spoken, block, need, ROLE, instruction, serviceLine } = _parts;
const { presanctifiedKathisma, isIlluminationLitanyDay } = require('../../calendar/liturgy-day');
const { getWeekOfLent } = require('../../calendar/seasons');

const ROOT = path.resolve(__dirname, '..', '..');

// ── Headings ──────────────────────────────────────────────────────────────────

const KATHISMA_ORDINALS = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH',
  'NINTH', 'TENTH', 'ELEVENTH', 'TWELFTH', 'THIRTEENTH', 'FOURTEENTH', 'FIFTEENTH', 'SIXTEENTH',
  'SEVENTEENTH', 'EIGHTEENTH', 'NINETEENTH', 'TWENTIETH'];

const KATHISMA_NAME = new RegExp(`\\b(${KATHISMA_ORDINALS.join('|')}) KATHISMA\\b`);

/** "TWELFTH KATHISMA, FIRST STASIS" → 12 (the Guide names them so); null when it names none. */
const kathismaNumber = (bare) => KATHISMA_ORDINALS.indexOf((KATHISMA_NAME.exec(bare) || [])[1]) + 1 || null;

/** A Presanctified heading's kind; the Vespers map for the rest. */
function classifyPresanctified(text) {
  const printed = splitTone(normHeading(text));
  const bare = printed.title.replace(/"/g, '').replace(/\s*\(\s*\*\*.*$/, '').trim();
  const k = (kind, extra = {}) => ({ kind, heading: printed.title, tone: printed.tone, ...extra });
  if (/^(?:THE )?(?:HOLY |LITTLE )?ENTRANCE$/.test(bare)) return k('fixed', { key: 'entrance' });
  if (/\bKATHISMA\b/.test(bare)) return k('fixed', { key: 'kathisma', kathisma: kathismaNumber(bare) });
  // The Kathisma's psalms, each under its own heading.
  if (/^PSALM \d+(?: \(CONTINUED\))?$/.test(bare)) return k('fixed', { key: 'kathisma' });
  if (/^(?:THE )?OLD TESTAMENT (?:READINGS?|PASSAGES?)$/.test(bare)) return k('readings');
  if (/\bLAMP ?-?LIGHTING PRAYERS?\b/.test(bare)) return k('fixed', { key: 'lampLightingPrayers' });
  if (/^(?:THE )?(?:\w+ )*(?:EPISTLE|GOSPEL)\b/.test(bare)) return k('scripture', { reading: /\bGOSPEL\b/.test(bare) ? 'gospel' : 'epistle' });
  if (/\bKOINONIKON\b|\bCOMMUNION HYMN\b/.test(bare)) return k('koinonikon');
  if (/^ENDNOTES?$/.test(bare)) return k('note');
  return classifyVespers(text);
}

// ── Title block ───────────────────────────────────────────────────────────────

/** The title block: "Presanctified Divine Liturgy [Variables] on <date>", the tone, the day. */
function presanctifiedHeader(lines) {
  const clean = lines.map(l => l.replace(/\*\*/g, '').trim()).filter(Boolean);
  if (!clean.length) throw new Error('no title block');
  if (!/\bPresanctified\b/i.test(clean[0])) throw new Error('no "Presanctified" title: is this a PRESAN file?');
  const info = { headerDate: null, tone: null, title: null, commemorations: [] };
  const dated = clean.slice(0, 2).map(l => /\b([A-Za-z]+) (\d{1,2}),? (\d{4})/.exec(l)).find(Boolean);
  if (dated && MONTHS[dated[1].toLowerCase()]) info.headerDate = `${dated[3]}-${pad(MONTHS[dated[1].toLowerCase()])}-${pad(+dated[2])}`;
  let rest = clean.slice(1).filter(l => !/^(?:Variables (?:for|on) )?[A-Za-z]+ \d{1,2},? \d{4}$/.test(l));
  const toneAt = rest.findIndex(l => /\bTone (\d)\b/i.test(l));
  if (toneAt >= 0) info.tone = +/\bTone (\d)\b/i.exec(rest[toneAt])[1];
  info.title = rest[0] || null;
  info.commemorations = rest.slice(1);
  return info;
}

// ── The Lenten readings ───────────────────────────────────────────────────────

const ORDINAL = '(?:First|Second|Third|Fourth|Fifth|Sixth|\\d+(?:st|nd|rd|th))';
const READING_LABEL = new RegExp(`^(?:The )?${ORDINAL} (?:Readings?|Lesson|Prophecy|Passage)\\s*[.:]?$`, 'i');
const READING_TITLE = /^((?:The )?Reading (?:is )?from .+?)\.?\s*\(([^)]*)\)\.?\s*$/i;

/** An unlabelled line this long among a reading's announcements is a rubric ("Command!" is one word). */
const UPRIGHT_RUBRIC_WORDS = 6;

/**
 * Each reading: its label ("The First Reading"), then what is said before
 * the title (the prokeimenon, "Wisdom!", "Command!", "The Light of Christ"),
 * "Reader: The Reading from <Book>. (ref)", what is said after it ("Let us
 * attend!"), and the lesson. The lesson's paragraphs are COUNTED, never
 * kept. Every PRESAN file labels its readings; a line before the first label,
 * a second title, or a line said by another than the reader after the lesson
 * (the next reading's, printed before its label) stops the run.
 */
function lentenReadingsLine(g, p, line, d, ctx) {
  const t = p.text;
  if (READING_LABEL.test(t)) {
    g.readings.push({ label: t, before: [], title: null, ref: null, after: [], body: 0 });
    return;
  }
  if (line.kind === 'instruction') { instruction(g, line, d, ctx); return; }
  const r = g.readings[g.readings.length - 1];
  if (!r) throw new Error('the Old Testament readings: a line before "The First Reading"');
  const said = line.kind === 'speaker' ? line.text : t;
  if (/^(?:The )?Reading (?:is )?from /i.test(said)) {
    const m = READING_TITLE.exec(said);
    if (!m) throw new Error(`the Old Testament readings: a reading title with no reference in ${r.label}`);
    if (r.title) throw new Error(`the Old Testament readings: two titles in ${r.label}`);
    Object.assign(r, { title: m[1], ref: m[2].trim(), titleSpeaker: line.kind === 'speaker' ? line.speaker : 'reader' });
    return;
  }
  const speaker = line.kind === 'speaker' ? line.speaker : null;
  if (!r.title) {
    // Before the title: the announcements and the prokeimenon. An unlabelled
    // line ("Command!") is said by whoever spoke last; an unlabelled SENTENCE
    // is a rubric set upright ("The people remain standing. The priest …",
    // 2026-03-26/27): an instruction, never speech.
    if (line.kind === 'text' && t.split(/\s+/).length >= UPRIGHT_RUBRIC_WORDS) {
      instruction(g, { kind: 'instruction', text: t }, d, ctx);
      return;
    }
    const last = r.before[r.before.length - 1];
    r.before.push({ speaker: speaker || (last && last.speaker) || 'reader', text: line.text,
      ...(line.kind === 'verse' ? { verse: true } : {}) });
    return;
  }
  // After the title: the deacon's "Let us attend!", then the lesson.
  if (speaker && speaker !== 'reader') {
    if (r.body) throw new Error(`the Old Testament readings: the ${speaker}'s line after the lesson of ${r.label}: this shape is not built`);
    r.after.push({ speaker, text: line.text });
    return;
  }
  r.body++;
}

/**
 * An Epistle or Gospel (a saint's day, the first Wednesday's Compline Gospel):
 * its lines in order, the title ("The reading from …" (ref)) and its speaker.
 * Each line records whether it came after the title; the lesson among those
 * is found when the section is built (scriptureSection), and only COUNTED:
 * its words are never kept.
 */
function scriptureLine(g, p, line, d, ctx) {
  if (line.kind === 'instruction') { instruction(g, line, d, ctx); return; }
  g.lines = g.lines || [];
  const said = line.kind === 'speaker' ? line.text : p.text;
  const m = READING_TITLE.exec(said);
  if (m) {
    if (g.title) throw new Error(`two titles under "${normHeading(g.at)}"`);
    Object.assign(g, { title: m[1], ref: m[2].trim(), titleSpeaker: line.kind === 'speaker' ? line.speaker : null });
    return;
  }
  g.lines.push({ afterTitle: !!g.title, speaker: line.kind === 'speaker' ? line.speaker : null,
    text: line.text, ...(line.kind === 'verse' ? { verse: true } : {}) });
}

// The section a saint's reading is placed in, its block ids, and who reads it
// (the template's EPISTLE and GOSPEL parts: the reader the Epistle, the priest
// the Gospel).
const READING_PLACE = {
  epistle: { section: 'Epistle Reading', prefix: 'j-ep', reads: 'reader', what: 'the Epistle' },
  gospel: { section: 'Gospel Reading', prefix: 'j-gos', reads: 'priest', what: 'the Gospel' },
};

/** The first Wednesday's Compline Gospel, printed under its own heading. */
const isCompline = (x) => /\bCOMPLINE\b/.test(normHeading(x.heading));

/**
 * A saint's Epistle or Gospel as its section: the heading, what is said
 * before the title (the prokeimenon, "Wisdom!"), the reference and the title,
 * what is said before the lesson ("Let us attend!"), the KING JAMES VERSION's
 * words for the reference (GL-152: never the Guide's), and what is said after
 * it (the priest's peace to the reader, the Alleluia, the "Glory to Thee"). The lesson is the
 * run of lines after the title said by the one who reads it, or by no one;
 * none, or a second run, stops the run. Returns { blocks, kjv }.
 */
function scriptureSection(x) {
  const { prefix, reads, what } = READING_PLACE[x.reading];
  // The title and its reference are read together (READING_TITLE), and a
  // title means a line was read, so `lines` is there.
  need(x.title, `the title and reference of ${what}`);
  const before = x.lines.filter(l => !l.afterTitle);
  const after = x.lines.filter(l => l.afterTitle);
  const isLesson = (l) => !l.speaker || l.speaker === reads;
  const from = after.findIndex(isLesson);
  need(from >= 0, `the lesson of ${what}`);
  let to = from;
  while (to < after.length && isLesson(after[to])) to++;
  if (after.slice(to).some(isLesson)) throw new Error(`${what}: a second lesson after the first: this shape is not built`);
  const kjv = kjvText(x.title, x.ref, what);
  let last = null;
  const said = (ls, at) => ls.map((l, k) => {
    // An unlabelled line before the title is said by whoever spoke last.
    const speaker = l.speaker || (last && last.speaker) || 'reader';
    last = { speaker };
    return block(`${prefix}-${at}-${k}`, l.verse ? 'verse' : spoken(speaker), speaker, l.text);
  });
  return {
    kjv,
    blocks: [
      block(`${prefix}-label`, 'rubric', null, label(x)),
      ...said(before, 'before'),
      block(`${prefix}-ref`, 'rubric', null, x.ref),
      block(`${prefix}-title`, 'prayer', x.titleSpeaker || reads, `${x.title}.`),
      ...said(after.slice(0, from), 'attend'),
      block(`${prefix}-text`, 'prayer', reads, kjv.text, kjvTags(kjv)),
      ...said(after.slice(to), 'after'),
    ],
  };
}

/** A koinonikon heading that names whose it is ("… FOR ST. MARK", "… FOR THE SAINT"): the saint's. */
const isSaintsKoinonikon = (x) => /\bFOR\b/.test(normHeading(x.heading));

// ── The template ──────────────────────────────────────────────────────────────

// The Presanctified template, as scripts/antiochian/presanctified-template.js
// writes it. LICENSED text: it lives in local-sources/ (git-ignored), this
// checkout's or the main checkout's.
const TEMPLATE = path.join('local-sources', 'antiochian', 'templates', 'presanctified.json');

function templateRoots() {
  const roots = [ROOT];
  try {
    const common = require('child_process').execFileSync('git', ['rev-parse', '--git-common-dir'],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    roots.push(path.dirname(path.resolve(ROOT, common)));
  } catch { /* not a git checkout */ }
  return roots;
}

/** The template's path: `given`, else the first root that has one; null when none does. */
function presanctifiedTemplatePath(given, roots = templateRoots()) {
  if (given) return path.resolve(given);
  return roots.map(r => path.join(r, TEMPLATE)).find(f => fs.existsSync(f)) || null;
}

/** The template, or null when there is none. A given file that cannot be read throws. */
function loadPresanctifiedTemplate(given, roots) {
  const file = presanctifiedTemplatePath(given, roots);
  if (!file) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch {
    throw new Error(`the Presanctified template ${given ? path.basename(file) : TEMPLATE} cannot be read`);
  }
}

/**
 * "Let my prayer arise" from the template: the priest sings the refrain and
 * each verse, the choir the refrain after each, and the last verse is sung
 * in halves (template "LET MY PRAYER ARISE"). Instructions are left out; an
 * unspoken line (the people's metanoia) is a rubric. Null when the template
 * prints no such part; throws when its shape is not that.
 */
function letMyPrayerFromTemplate(template) {
  const part = template && Array.isArray(template.parts)
    ? template.parts.find(x => x.key === 'letMyPrayerArise') : null;
  if (!part) return null;
  const said = part.lines.filter(l => l.speaker);
  const choir = said.filter(l => l.speaker === 'choir' || l.speaker === 'people');
  const priest = said.filter(l => l.speaker === 'priest');
  if (choir.length < 5 || priest.length < 6) {
    throw new Error(`the template's "Let my prayer arise": ${priest.length} priest's and ${choir.length} choir's lines, not the verses and refrains`);
  }
  let firstPriest = true;
  return part.lines.map((l, i) => {
    const id = `j-lmp-${i}`;
    if (!l.speaker) return block(id, 'rubric', null, l.text);
    if (l.speaker === 'priest') {
      const type = firstPriest ? 'hymn' : 'verse';
      firstPriest = false;
      return block(id, type, 'priest', l.text);
    }
    return block(id, l.speaker === 'choir' || l.speaker === 'people' ? 'hymn' : spoken(l.speaker), l.speaker, l.text);
  });
}

// ── The rest of the template's order (GL-157) ─────────────────────────────────

/**
 * The parts of the Antiochian order the base's render places from the
 * jurisdiction's rubrics (assemblers/presanctified.js, GL-157), each found in
 * the template by its heading and, where the template prints a heading twice,
 * by the part it follows. `after`: the first such part after that one.
 * `litany`: the template's response markers give the choir's answers.
 * `drop`: speakers not placed (the choir's conclusion of "Now the Powers",
 * which the template prints inside Psalm 50, is the base's own block).
 * `inherit`: a line with no speaker continues the last speaker's.
 */
const TEMPLATE_SECTIONS = [
  { section: 'Litany of Fervent Supplication', key: 'litanyOfFerventSupplication', id: 'j-fervent',
    litany: true, inherit: true },
  { section: 'Litany for Those Preparing for Illumination', key: 'litanyForThosePreparingForIllumination',
    id: 'j-illumination', litany: true, inherit: true, when: isIlluminationLitanyDay },
  { section: 'Psalm 50 at the Transfer of the Gifts', key: 'psalm50', id: 'j-ps50',
    drop: ['choir', 'people'], inherit: true },
  { section: 'Prayer of St. Ephrem', key: 'prayerOfStEphraimTheSyrian', after: 'psalm50', id: 'j-ephrem-np', inherit: true },
  { section: 'Lenten Post-Communion Hymn', key: 'lentenPostCommunionHymn', id: 'j-lenten-pc', hymn: true },
  { section: 'Psalm 33', key: 'psalm33', after: 'dismissal', id: 'j-ps33-end' },
  { section: 'Psalm 144', key: 'psalm144', id: 'j-ps144' },
];

/** A part by key (a repeated heading's "-2" ignored), the first after `after` when given; undefined when none. */
function templatePart(parts, key, after) {
  const same = (x, k) => x.key === k || x.key.startsWith(`${k}-`);
  const from = after ? parts.findIndex(x => same(x, after)) : -1;
  if (after && from < 0) return undefined;
  return parts.slice(from + 1).find(x => same(x, key));
}

/** "Lord, have mercy" (thrice) → the answer as sung. */
function responseText(r) {
  const once = /[.!?]$/.test(r.text) ? r.text : `${r.text}.`;
  return r.thrice ? [once, once, once].join(' ') : once;
}

/**
 * A litany's choir answers, by the template's markers: a marker answers the
 * line it follows and every petition after it, until the choir's own printed
 * line ("To Thee, O Lord", "Amen": "until noted"). A petition the choir
 * answers in print takes no marker's answer.
 */
function litanyResponses(lines, markers) {
  const out = new Array(lines.length).fill(null);
  const choirNext = (i) => i + 1 < lines.length && ['choir', 'people'].includes(lines[i + 1].speaker);
  let cur = null;
  lines.forEach((l, i) => {
    if (['choir', 'people'].includes(l.speaker)) cur = null;
    else if (l.speaker === 'deacon' && !choirNext(i)) out[i] = cur;
    for (const m of markers.filter(x => x.after === i)) {
      cur = m;
      if (l.speaker === 'deacon' && !choirNext(i)) out[i] = m;
    }
  });
  return out;
}

/** One template part → the section's blocks. */
function partBlocks(part, spec) {
  let last = null;
  const lines = part.lines.map(l => {
    const speaker = l.speaker || (spec.inherit ? last : null);
    if (l.speaker) last = l.speaker;
    return { speaker, text: l.text };
  });
  if (spec.litany && !Array.isArray(part.responses)) {
    throw new Error(`the template's "${part.heading}" has no response markers: re-run scripts/antiochian/presanctified-template.js`);
  }
  const answers = spec.litany ? litanyResponses(lines, part.responses) : [];
  const out = [];
  lines.forEach((l, i) => {
    if ((spec.drop || []).includes(l.speaker)) return;
    const type = !l.speaker ? 'prayer'
      : spec.hymn && ['choir', 'people'].includes(l.speaker) ? 'hymn' : spoken(l.speaker);
    out.push(block(`${spec.id}-${i}`, type, l.speaker, l.text));
    if (answers[i]) out.push(block(`${spec.id}-${i}-resp`, 'response', 'choir', responseText(answers[i])));
  });
  return out;
}

/**
 * The template's words for the parts of the Antiochian order (GL-157), by
 * the base's section names: { sections, placed, skipped }. A part the
 * template does not print, or one its day does not take (the Illumination
 * litany before the fourth Wednesday), is skipped with the reason: the base's
 * text (or its placeholder) stays.
 */
function templateSections(template, day) {
  const parts = Array.isArray(template?.parts) ? template.parts : null;
  const sections = {}, placed = [], skipped = [];
  for (const spec of TEMPLATE_SECTIONS) {
    if (!parts) { skipped.push({ section: spec.section, why: `no template (${TEMPLATE})` }); continue; }
    if (spec.when && !spec.when(day)) { skipped.push({ section: spec.section, why: 'not said on this day' }); continue; }
    const part = templatePart(parts, spec.key, spec.after);
    if (!part) { skipped.push({ section: spec.section, why: 'the template prints no such part' }); continue; }
    const blocks = partBlocks(part, spec);
    if (!blocks.length) { skipped.push({ section: spec.section, why: 'the template\'s part has no lines' }); continue; }
    sections[spec.section] = blocks;
    placed.push(spec.section);
  }
  return { sections, placed, skipped };
}

// ── Output ────────────────────────────────────────────────────────────────────

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** The first verse a sticheron is sung to (Lord I have cried counts down from it). */
function firstSungVerse(items) {
  const verses = items.map((it, i) => (it.type === 'verse' ? i : -1)).filter(i => i >= 0);
  const at = verses.find((v, k) => items.slice(v + 1, k + 1 < verses.length ? verses[k + 1] : items.length)
    .some(i => i.type === 'hymn'));
  return at === undefined ? null : items[at].n;
}

/**
 * Lord, I have cried counts as the Presanctified's (PRES pp.11-12, measured on
 * every English PRESAN file 2018-2026): TEN stichera from Verse 10 down to
 * Verse 1 on every day; THIRTY on the Wednesday of the fifth week, when the 24
 * penitential stichera are sung, the first ten before Verse 10 (on the psalm
 * verses "after 'Let the wicked'"), and every numbered verse still has one.
 * The Guide's 2018-2020 editions alone print 6 (the eve of the Akathist
 * Saturday) or 8 (the eve of Lazarus Saturday) on the Fridays of the fifth and
 * sixth weeks; its 2021-2026 editions print ten there too. Anything else
 * stops the run. Returns { count, firstVerse, penitential }.
 */
function licCount(items, day) {
  const what = 'Lord, I have cried';
  const week = getWeekOfLent(day), weekday = WEEKDAYS[day.getUTCDay()];
  const verses = items.map((it, i) => (it.type === 'verse' ? i : -1)).filter(i => i >= 0);
  const hymns = items.filter(i => i.type === 'hymn').length;
  const before = items.slice(0, verses.length ? verses[0] : items.length).filter(i => i.type === 'hymn').length;
  if (before) {
    if (!(week === 5 && weekday === 'wednesday')) throw new Error(`${what}: stichera before Verse 10 outside the fifth Wednesday`);
    const ns = verses.map(i => items[i].n);
    if (ns.join() !== '10,9,8,7,6,5,4,3,2,1') throw new Error(`${what}: the penitential stichera's verses are not Verse 10…1`);
    verses.forEach((at, k) => {
      const next = k + 1 < verses.length ? verses[k + 1] : items.length;
      if (!items.slice(at + 1, next).some(i => i.type === 'hymn')) throw new Error(`${what}: verse ${items[at].n} has no sticheron after it`);
    });
    if (hymns !== 30) throw new Error(`${what}: ${hymns} stichera on the fifth Wednesday, not 30`);
    return { count: 30, firstVerse: 10, penitential: true };
  }
  checkStichera(items, what, true);
  const first = firstSungVerse(items);
  const short = weekday === 'friday' && (week === 5 || week === 6) && day.getUTCFullYear() <= 2020
    && first === (week === 5 ? 6 : 8);
  if (first !== 10 && !short) throw new Error(`${what}: the stichera start at Verse ${first}, not 10`);
  return { count: first, firstVerse: first, penitential: false };
}

/** The file's groups, through the Vespers parser with the Presanctified's own map. */
function parsePresanctified(paras) {
  return parseVespers(paras, {
    bilingual: false, classify: classifyPresanctified, header: presanctifiedHeader,
    lines: { readings: lentenReadingsLine, scripture: scriptureLine, koinonikon: serviceLine },
  });
}

/** A PRESAN file → a presanctified propers file. */
function presanctifiedPropers(paras, filename, info, date, opts = {}) {
  // The Guide posts every bilingual Presanctified file beside an English one
  // of the same date (all 88, 2019-2026), and the route reads `<date>.json`:
  // the English file's. The bilingual files' shapes vary (headings set plain,
  // the penitential stichera split across columns), so they are refused
  // rather than half read.
  if (info.bilingual) throw new Error('a bilingual Presanctified file: not built (convert the English file of the same date)');
  const d = parsePresanctified(paras);
  const head = presanctifiedHeader(d.header);
  const groups = (kind) => d.groups.filter(x => x.kind === kind);
  const inPart = (part) => d.groups.filter(x => x.part === part);
  const day = new Date(`${date}T12:00:00Z`);
  const weekday = WEEKDAYS[day.getUTCDay()];

  if (groups('apolytikion').length || groups('aposticha').length || groups('prokeimenon').length) {
    throw new Error('Aposticha, troparia or a prokeimenon heading in a Presanctified file: this shape is not built');
  }

  const lic = groups('lordICall')[0] || null;
  need(lic, 'Lord, I have cried');
  const stichera = licCount(lic.items, day);
  for (const x of d.groups.filter(y => ['lordICall', 'doxastikon', 'theotokion'].includes(y.kind))) {
    need(x.items.some(i => i.type === 'hymn'), `the text under "${normHeading(x.at)}"`);
  }

  const readings = groups('readings')[0] || null;
  need(readings && readings.readings.length, 'the Old Testament readings');
  readings.readings.forEach((r, i) => {
    need(r.ref, `the title and reference of Old Testament reading ${i + 1}`);
    need(r.body, `Old Testament reading ${i + 1}`);
  });

  const dismissal = groups('dismissal')[0] || null;
  need(dismissal && dismissal.items.length, 'the dismissal');

  // What the file prints that the jurisdiction's rubrics decide.
  const kathismata = [...new Set(groups('fixed').filter(x => x.kathisma).map(x => x.kathisma))];
  if (kathismata.length > 1) throw new Error(`two Kathismata printed (${kathismata.join(', ')}): this shape is not built`);
  const rule = presanctifiedKathisma(day, { fifthWeek: true });
  if (kathismata.length && kathismata[0] !== rule) {
    throw new Error(`the file reads Kathisma ${kathismata[0]}; the rule gives ${rule} for this ${weekday}`);
  }
  const phos = groups('fixed').find(x => x.key === 'phosHilaron') || null;

  const sections = {};

  sections['Lord, I Have Cried'] = [
    block('j-lic-rubric', 'rubric', null, label(lic)),
    { keep: 'lic-refrain' }, { keep: 'ps140' }, { keep: 'ps141' },
    ...itemBlocks(lic, 'j-lic'),
    // The clergy's lines printed after the theotokion ("Wisdom! Stand
    // upright!") are the Entrance's, which the base prints in its own section.
    ...inPart('lic').filter(x => x !== lic).flatMap((x, i) => headed(
      { ...x, items: x.items.filter(it => !['deacon', 'priest'].includes(it.speaker)) },
      'j-lic-dox', i, { role: ROLE[x.kind] })),
  ];

  sections['Evening Prokeimenon'] = readings.readings.flatMap((r, i) => {
    const n = i + 1;
    const said = (items, at) => items.map((it, k) => block(`j-ot-${n}-${at}-${k}`,
      it.verse ? 'verse' : spoken(it.speaker), it.speaker, it.text));
    const book = r.title.replace(/^(?:The )?Reading (?:is )?from (?:the )?/i, '');
    return [
      ...(r.label ? [block(`j-ot-${n}-label`, 'rubric', null, r.label)] : []),
      ...said(r.before, 'before'),
      block(`j-ot-${n}-title`, 'prayer', r.titleSpeaker, `${r.title}.`),
      ...said(r.after, 'after'),
      block(`j-ot-${n}-ref`, 'rubric', null, r.ref),
      // The base's own form for a lesson it holds no text for.
      block(`j-ot-${n}-text`, 'prayer', 'reader', `[${book} ${r.ref}]`, { placeholder: true }),
    ];
  });

  const template = opts.presanctifiedTemplate !== undefined ? opts.presanctifiedTemplate : loadPresanctifiedTemplate();
  const lmp = letMyPrayerFromTemplate(template);
  if (lmp) sections['Let My Prayer Arise'] = lmp;
  // The rest of the template's order (GL-157): the parts the jurisdiction's
  // rubrics place, in the template's words.
  const order = templateSections(template, day);
  Object.assign(sections, order.sections);

  // A saint's day (St Mark, the Forty Martyrs, the Forerunner's Head): the
  // Epistle and Gospel after "Let my prayer arise", where the template prints
  // them, with a rubric naming those saints' nights; the base has no such
  // section, so the file places them (GL-149).
  // The first Wednesday's Compline Gospel stays unplaced: the template reads
  // it here only when the parish serves no Great Compline that evening.
  const scripture = groups('scripture');
  const saintReadings = scripture.filter(x => !isCompline(x));
  const placement = [];
  const kjvReadings = [];
  for (const kind of ['epistle', 'gospel']) {
    const xs = saintReadings.filter(x => x.reading === kind);
    if (!xs.length) continue;
    if (xs.length > 1) throw new Error(`two ${READING_PLACE[kind].what.slice(4)}s for the day: this shape is not built`);
    const { section } = READING_PLACE[kind];
    const { blocks, kjv } = scriptureSection(xs[0]);
    sections[section] = blocks;
    placement.push({ section, after: placement.length ? placement[placement.length - 1].section : 'Let My Prayer Arise' });
    kjvReadings.push({ section, book: kjv.book, ref: kjv.ref, verses: kjv.verses.length });
  }

  // The saint's Koinonikon is sung at the clergy's communion, "O taste and
  // see" at the faithful's: the rubrics of the saints' PRESAN files say so
  // (2018 and 2024 name both; 2026 names the clergy's), and the template
  // prints "O taste and see" at both communions. So the base's Communion
  // Hymn stays, after the saint's. A koinonikon heading naming no one is that
  // usual hymn, printed: the base's stands for it.
  const koinonika = groups('koinonikon');
  const saintsKoin = koinonika.filter(isSaintsKoinonikon);
  if (saintsKoin.length > 1) throw new Error('two saints\' Koinonika: this shape is not built');
  if (saintsKoin.length) {
    sections['Communion Hymn'] = [
      // "Choir: …" reads as the choir's response: it is the hymn.
      ...headed(saintsKoin[0], 'j-koin', 0).map(b => (b.type === 'response' ? { ...b, type: 'hymn' } : b)),
      { keep: 'ch-text' },
    ];
  }

  sections.Dismissal = dismissal.items.map((l, i) => block(`j-dis-${i}`, spoken(l.speaker), l.speaker, l.text,
    l.slots.length ? { slots: l.slots } : {}));

  const fixed = {};
  for (const x of groups('fixed')) {
    const had = fixed[x.key];
    const blocks = itemBlocks(x, `j-fixed-${x.key}-${had ? had.blocks.length : 0}`);
    if (had) had.blocks.push(...blocks);
    else fixed[x.key] = { heading: titleCase(x.heading), placed: false, blocks };
  }

  // A transferred day's file (`… PRESAN Tr`) waits to be renamed, as a READ one does.
  const variant = info.transfer ? 'transfer' : null;
  return {
    _source: `Antiochian Online Liturgical Guide, ${path.basename(filename)}`,
    _notice: d.notice.join('\n') || null,
    _input: opts.input || null,
    date, jurisdiction: 'antiochian', service: 'presanctified', variant,
    file: { type: info.type, family: info.family, bilingual: info.bilingual, duplicate: info.duplicate },
    header: d.header,
    headerDate: head.headerDate,
    tone: head.tone, title: head.title, commemorations: head.commemorations,
    stichera,
    kathisma: { printed: kathismata[0] || null, rule },
    gladsomeLight: phos ? { read: /\bPLAIN READING\b/.test(normHeading(phos.at)) } : null,
    readings: readings.readings.map(r => ({ label: r.label, title: r.title, ref: r.ref, paragraphs: r.body })),
    letMyPrayer: lmp ? { from: 'the Presanctified template' }
      : { from: null, why: template ? 'the template prints no "Let my prayer arise"' : `no template (${TEMPLATE}): the base's stays` },
    order: { placed: order.placed, skipped: order.skipped },
    patron: { troparion: null, dismissal: dismissal.items.some(l => l.slots.length > 0) },
    instructions: d.instructions,
    notes: d.groups.filter(x => x.kind === 'note').map(x => ({ heading: titleCase(x.heading), lines: x.items.map(it => it.text) })),
    fixed,
    // The Compline Gospel: its title kept, never its words. The usual
    // Koinonikon, printed: the base's Communion Hymn is that hymn.
    unplaced: [
      ...scripture.filter(isCompline).map(x => ({ heading: titleCase(x.heading), reading: x.reading, placed: false,
        why: 'the Compline Gospel: read here only when the parish serves no Great Compline that evening (the template)',
        title: x.title || null, ref: x.ref || null })),
      ...koinonika.filter(x => !isSaintsKoinonikon(x)).map((x, i) => ({ heading: titleCase(x.heading), placed: false,
        why: 'the usual Koinonikon: the base\'s Communion Hymn', blocks: itemBlocks(x, `j-koin-usual-${i}`) })),
    ],
    ...(kjvReadings.length ? { scripture: { translation: KJV_LABEL, readings: kjvReadings } } : {}),
    ...(placement.length ? { placement } : {}),
    sections,
  };
}

module.exports = { presanctifiedPropers, parsePresanctified, classifyPresanctified, presanctifiedHeader, kathismaNumber,
  letMyPrayerFromTemplate, loadPresanctifiedTemplate, presanctifiedTemplatePath, TEMPLATE,
  templateSections, litanyResponses, TEMPLATE_SECTIONS };
