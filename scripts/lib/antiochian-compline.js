'use strict';

// The Antiochian Great Compline with the Great Canon of St Andrew (GL-095):
// one ORDER FILE per night of the first week of Great Lent, read by
// GET /api/order/greatCompline (GL-148, assemblers/order.js; design:
// projects/antiochian-liturgy/design/whole-order-services.md).
//
// Two of the Guide's files make one night:
//   the SERVICE   "Bilingual Great Compline" (English column only), the whole
//                 office as printed for every Lenten weeknight;
//   the QUARTER   "1-Repentance-Canon-MONDAY" … "4-…-THURSDAY", or the
//                 bilingual "Bilingual_Canon_Part_1_Monday" …: that night's
//                 quarter of the Great Canon and nothing else.
// The converter is run on the QUARTER (one input, one output file); it reads
// the service file beside it (--service <file> to name another).
//
// → `<jurisdiction>/order/greatCompline/<date>.json`, `date` the civil
// evening the service is served: Clean Monday to Thursday, from Pascha
// (calendar/computus.js), never a table. The year comes as for the other
// NAMED kinds: --year, or --date (which must be that night).
//
// THE GUIDE'S RUBRICS DECIDE (each is found by its words; missing → refused):
//   the canon     the first-week rubric naming the Great Canon (it "is now
//                 chanted") stands right after the Little Doxology. That rubric is replaced by the quarter (its own
//                 title and rubric, then Ode One … Ode Nine, the kontakion
//                 after Ode Six, as the quarter prints them). What follows
//                 it in the service file starts the next section.
//   the Gospel    "If it is not the first week … no Gospel …" (dropped:
//                 this is the first week) up to "In the first week … the
//                 priest reads the Gospel", whose lines are kept. The four
//                 nights' Gospels are printed after them under "MONDAY NIGHT
//                 – <ref>" … : THIS night's goes where "Priest reads the
//                 Gospel" stands, the others are dropped. Its words are the
//                 KJV's for the printed reference (GL-152), never the Guide's,
//                 and the reference must match what the Guide prints under it
//                 (a 3-word-run overlap with the KJV; counts only). A
//                 reference the Guide misprints is in ERRATA, with its evidence.
//   the troparia  "On Mondays and Wednesdays … in Tone 2" / "On Tuesdays and
//                 Thursdays … in Tone 8": this night's set is kept (its tone
//                 on the hymns), the other dropped.
// Everything else is the Guide's, inline, in print order: no block is a
// shared part or a psalm reference, so nothing is `stillOca`.
//
// FOR LITTLE COMPLINE (GL-096): the paragraph reader (englishOf), the heading
// classifier (classifyComplineHeading), the block reader (blockOf) and the
// sectioner (sectionize) know nothing of Great Compline; the Great-Compline
// parts are the anchors (ANCHORS), the night's choices and the canon.
//
// It refuses rather than guesses: an unknown heading, a missing anchor, a
// quarter without all nine odes or of another night, a Gospel that is not
// its reference. Errors name a heading, an anchor or a count, never the text.

const path = require('path');
const { normHeading, splitTone, titleCase, kjvText, kjvTags, NOTICE, NOTICE_TOO } = require('../antiochian-convert')._guide;
const { _bilingual: { bilingualEnglish } } = require('./antiochian-vespers');
const { LABEL: KJV_LABEL } = require('./kjv');
const { calculatePascha } = require('../../calendar/computus');

const SERVICE = 'greatCompline';
const JURISDICTION = 'antiochian';
const NIGHTS = ['monday', 'tuesday', 'wednesday', 'thursday'];
const ODES = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
const TONE_WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'];
const DAY_MS = 86400000;
/** The section the canon follows, and the one that follows the canon. */
const LITTLE_DOXOLOGY = 'The Little Doxology';
const AFTER_CANON = 'Trisagion Prayers';
const GOSPEL_SECTION = 'Gospel';
const CANON_SECTION = 'The Great Canon';

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.toISOString().slice(0, 10);
const cap = (w) => w[0].toUpperCase() + w.slice(1);
/** "SIX" or "6" → 6; falsy (0 or NaN) for anything else: every caller tests it. */
const toneOf = (w) => TONE_WORDS.indexOf(String(w).toUpperCase()) + 1 || +w;

// ── File names and the date ───────────────────────────────────────────────────

/** Is this the name of a quarter of the Great Canon (the kind's input)? */
const isQuarterName = (base) => /(^|[\s_-])Repentance[\s_-]+Canon([\s_-]|$)|(^|[\s_-])Canon[\s_-]+Part[\s_-]+[1-4]([\s_-]|$)/i.test(base);
/** Is this the Great Compline service file (read beside a quarter)? */
const isServiceName = (base) => /(^|[\s_-])Great[\s_-]+Compline$/i.test(base.replace(/\.rtf$/i, ''));

/** The Great Compline service file in the quarter's folder, or null (the converter then refuses). */
function serviceFileBeside(quarterFile) {
  const fs = require('fs');
  const dir = path.dirname(quarterFile);
  const hits = fs.readdirSync(dir).filter(isServiceName).sort();   // "….rtf" only: the name must end there
  if (hits.length > 1) throw new Error(`${hits.length} Great Compline service files beside the quarter: pass --service <file>`);
  return hits.length ? path.join(dir, hits[0]) : null;
}

/** The night a quarter's file name declares: 'monday' … 'thursday'. */
function nightOfName(base) {
  const days = NIGHTS.filter(n => new RegExp(`(^|[\\s_-])${n}([\\s_.-]|$)`, 'i').test(base));
  if (days.length !== 1) throw new Error(`"${base}": a quarter of the Great Canon names one night, Monday to Thursday`);
  // "1-…-MONDAY", "Bilingual_Canon_Part_1_Monday": the number is the night's.
  const m = /^(\d)[\s_-]|Part[\s_-]+(\d)(?=[\s_-]|$)/i.exec(base);
  if (m && +(m[1] || m[2]) !== NIGHTS.indexOf(days[0]) + 1) {
    throw new Error(`"${base}": quarter ${m[1] || m[2]} is not the ${cap(days[0])} quarter`);
  }
  return days[0];
}

/** Clean Monday of a year: Pascha less 48 days (the evening Great Lent begins). */
function cleanMonday(year) {
  const p = calculatePascha(year);
  return new Date(Date.UTC(p.getUTCFullYear(), p.getUTCMonth(), p.getUTCDate()) - 48 * DAY_MS);
}

/** The first-week evening a night is served in a year: Clean Monday … Thursday. */
const nightDate = (night, year) => iso(new Date(cleanMonday(year).getTime() + NIGHTS.indexOf(night) * DAY_MS));

/**
 * The date the file is keyed under. --date must be the night's own evening
 * in the first week (Great Compline on other Lenten weeknights is not built:
 * the parish picks that night); --year gives it.
 */
function complineDate(night, { date = null, year = null } = {}) {
  // A malformed --date, or one outside --year, is not the night's evening either.
  const y = year || (date && +date.slice(0, 4));
  if (!y) throw new Error(`a quarter of the Great Canon carries no year: pass --year YYYY or --date YYYY-MM-DD`);
  const d = nightDate(night, +y);
  if (date && date !== d) {
    throw new Error(`${date} is not the ${cap(night)} of the first week of Great Lent (${d}): `
      + 'the Great Canon is read in quarters on Clean Monday to Thursday only');
  }
  return d;
}

// ── Paragraphs, headings, blocks (shared with Little Compline, GL-096) ─────────

/** The English paragraphs, in order, the notice dropped (returned apart). */
function englishOf(paras) {
  const out = [], notice = [];
  for (const p of bilingualEnglish(paras)) {
    const text = p.text.trim();
    if (NOTICE.test(text) || NOTICE_TOO.test(text)) { notice.push(text); continue; }
    out.push({ ...p, text });
  }
  return { paras: out, notice };
}

const letters = (t) => t.match(/\p{L}/gu)?.length ?? 0;
/** A heading candidate: centred, bold or underlined, lettered, not a parenthesis. */
const headingCandidate = (p) => p.center && (p.bold || p.underline) && letters(p.text) >= 3 && !/^\(/.test(p.text);

/**
 * A Compline heading → { kind, name, tone?, … }, or null. `name` is the
 * section's display name. The melody a heading carries in parentheses
 * ("THEOTOKION IN TONE TWO (**melody**)") is returned apart.
 */
function classifyComplineHeading(text) {
  const melodyM = /\(\s*\*\*(.+?)\*\*\s*\)\s*$/.exec(text);
  const melody = melodyM ? melodyM[1].trim() : null;
  const printed = splitTone(normHeading(melodyM ? text.slice(0, melodyM.index) : text));
  const t = printed.title;
  const k = (kind, name, extra = {}) => ({ kind, name, tone: printed.tone ?? null, melody, ...extra });
  let m;
  if ((m = /^PSALM (\d+)$/.exec(t))) return k('psalm', `Psalm ${+m[1]}`, { psalm: +m[1] });
  if ((m = /^TONE (\w+)$/.exec(t)) && toneOf(m[1])) return k('tone', null, { tone: toneOf(m[1]) });
  if (/^GOD IS WITH US$/.test(t)) return k('godIsWithUs', 'God Is with Us');
  if (/^THE (?:NICENE(?:-CONSTANTINOPOLITAN)? )?CREED$/.test(t)) return k('creed', 'The Creed');
  if (/^(?:THE )?PRAYER OF .+$/.test(t)) return k('prayer', titleCase(t.replace(/^THE /, '')));
  if (/^THE LITTLE DOXOLOGY$/.test(t)) return k('littleDoxology', LITTLE_DOXOLOGY);
  if (/^O LORD OF HOSTS$/.test(t)) return k('lordOfHosts', 'O Lord of Hosts');
  if (/^THEOTOKION$/.test(t)) return k('theotokion', `Theotokion${printed.tone ? `, Tone ${printed.tone}` : ''}`);
  if ((m = /^(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY) NIGHT ?- ?(.+)$/.exec(t))) {
    return k('nightGospel', null, { night: m[1].toLowerCase(), ref: m[2].trim() });
  }
  // A quarter of the Great Canon.
  if ((m = /^ODE (ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE)(?:,? PART (I{1,2}))?$/.exec(t))) {
    const ode = ODES.indexOf(m[1]) + 1;
    return k('ode', `Ode ${titleCase(m[1])}${m[2] ? `, Part ${m[2]}` : ''}`, { ode, part: m[2] ? m[2].length : null });
  }
  if (/^KONTAKION OF THE GREAT CANON$/.test(t)) return k('canonKontakion', 'Kontakion of the Great Canon');
  if (/^HEIRMOS OF THE NINTH ODE$/.test(t)) return k('heirmos', 'Heirmos of the Ninth Ode', { ode: 9 });
  return null;
}

/**
 * Marks each paragraph `heading` (its classification) or not; an unknown
 * heading stops the run. Before the first heading, a bold line that names no
 * part is the file's title (`title: true`).
 */
function withHeadings(paras) {
  let seen = false;
  return paras.map(p => {
    if (!headingCandidate(p)) return { ...p, heading: null };
    const c = classifyComplineHeading(p.text);
    if (c) { seen = true; return { ...p, heading: c }; }
    // A centred bold ITALIC line that names no part is a rubric (one that
    // says what is chanted next); a plain bold or underlined one is a
    // heading we do not know.
    if (p.italic) return { ...p, heading: null };
    if (!seen && !p.underline) return { ...p, heading: null, title: true };
    throw new Error(`unknown heading "${normHeading(p.text).slice(0, 60)}"`);
  });
}

const SPEAKER = /^(Priest|Deacon|People|Reader|Choir|Clergy)\s*:\s*(.*)$/;
// "1. Right: …", "Right: …", "Verse 2: Left: …", "3. R, L: …", "1. L, R, L: …"
const SIDE = /^(?:(\d+)\.\s*)?(?:Verse\s*(\d+)\s*[:.]\s*)?(Right|Left|Both|[LR](?:\s*,\s*[LR])+|[LR])\s*:\s*(.+)$/;
const SIDE_NAME = { right: 'Right', left: 'Left', both: 'Both', r: 'Right', l: 'Left' };
const sideLabel = (s) => s.split(/\s*,\s*/).map(x => SIDE_NAME[x.toLowerCase()]).join(', ');
const DOXOLOGY = /^(Glory to the Father|Both now|Now and ever)\b/i;
/** The Glory / Both now: italic, or a paragraph that is nothing else (a plain "Glory to the Father …"). */
const isDoxology = (p) => DOXOLOGY.test(p.text) && (p.italic || p.text.split(/\s+/).length <= 30);
const spokenType = (speaker) => (speaker === 'people' || speaker === 'choir' ? 'response' : 'prayer');

/**
 * One paragraph → one inline block. `mode` is the current hymn context
 * ({ hymn: true, tone } after a rubric that says the choir chants), and
 * `reader` says who reads a plain paragraph (a psalm's: the reader).
 * Speakers as printed: priest, deacon, reader, people, choir.
 */
function blockOf(p, { mode = {}, reader = null } = {}) {
  const t = p.text;
  let m;
  if (isDoxology(p)) return { type: 'doxology', speaker: null, text: t };
  // Troparia printed with a verse between them: the verse is italic.
  if (mode.italicVerses && p.italic && !p.center && !p.list) return { type: 'verse', speaker: 'choir', text: t };
  if (p.italic || p.center || /^\(.*\)$/.test(t)) return { type: 'rubric', speaker: null, text: t };
  if ((m = SPEAKER.exec(t))) {
    const speaker = m[1].toLowerCase() === 'clergy' ? 'priest' : m[1].toLowerCase();
    return { type: spokenType(speaker), speaker, text: m[2] };
  }
  if ((m = SIDE.exec(t))) {
    const n = m[1] || m[2];
    if (DOXOLOGY.test(m[4])) return { type: 'doxology', speaker: 'choir', text: m[4], label: sideLabel(m[3]) };
    return { type: n ? 'verse' : (mode.hymn ? 'hymn' : 'response'), speaker: 'choir', text: m[4],
      label: sideLabel(m[3]), ...(n ? { n: +n } : {}), ...(mode.tone ? { tone: mode.tone } : {}) };
  }
  if (mode.hymn) return { type: 'hymn', speaker: 'choir', text: t, ...(mode.tone ? { tone: mode.tone } : {}) };
  return { type: 'prayer', speaker: reader, text: t };
}

/** The headings whose part is sung: what follows them is a hymn. */
const HYMN_HEADINGS = new Set(['lordOfHosts', 'theotokion']);

/** A rubric that says what follows is chanted → the hymn mode, with its tone. */
function modeOf(rubric) {
  if (!/\b(chant|chanted|chants|sing|sung|sings)\b/i.test(rubric)) return null;
  const m = /\bin Tone (\w+)/i.exec(rubric);
  return { hymn: true, tone: m ? toneOf(m[1]) : null };
}

/**
 * Items (paragraphs, and `{ section: name }` breaks) → ordered sections
 * [{ name, kind, blocks }]. A heading starts a section; a `tone` heading or a
 * melody only sets the tone or label of what follows. Ids: the section's
 * slug and the block's place, so they are stable and unique.
 */
function sectionize(items, { first = 'Opening', idPrefix = 'gc' } = {}) {
  const sections = [];
  let cur = null, mode = {}, melody = null;
  const start = (name, kind, extra = {}) => {
    cur = { name, kind, blocks: [], ...extra };
    sections.push(cur);
    mode = {};
  };
  for (const it of items) {
    if (it.section) { start(it.section, it.kind ?? 'part', it.extra ?? {}); if (it.mode) mode = it.mode; continue; }
    if (it.resetMode) { mode = {}; continue; }
    const h = it.heading;
    if (h && h.kind === 'tone') { if (!cur) start(first, 'opening'); mode = { ...mode, tone: h.tone }; continue; }
    if (h) {
      start(h.name, h.kind, h.psalm ? { psalm: h.psalm } : {});
      // A heading of a hymn ("O LORD OF HOSTS IN TONE 6", a Theotokion) sets the chant and its tone.
      mode = { hymn: HYMN_HEADINGS.has(h.kind), tone: h.tone };
      melody = h.melody;
      continue;
    }
    if (!cur) start(first, 'opening');
    if (/^\(\s*\*\*.+\*\*\s*\)$/.test(it.text)) { melody = it.text.replace(/^\(\s*\*\*\s*|\s*\*\*\s*\)$/g, ''); continue; }
    const b = it.block || blockOf(it, { mode, reader: cur.kind === 'psalm' ? 'reader' : null });
    if (b.type === 'rubric') {
      const next = modeOf(b.text);
      if (next) mode = { ...next, tone: next.tone || mode.tone };
    }
    if (melody && b.type === 'hymn') { b.melody = melody; melody = null; }
    // The priest's, deacon's or reader's line ends the chanting.
    if (['priest', 'deacon', 'reader'].includes(b.speaker)) mode = { tone: mode.tone };
    cur.blocks.push(b);
  }
  // Unique names (a second "Theotokion, Tone 2" would be "… (2)") and ids.
  const seen = new Map();
  for (const s of sections) {
    const n = (seen.get(s.name) ?? 0) + 1;
    seen.set(s.name, n);
    if (n > 1) s.name = `${s.name} (${n})`;
    const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    s.blocks.forEach((b, i) => { b.id = `${idPrefix}-${slug}-${i + 1}`; });
  }
  return sections;
}

// ── The quarter ───────────────────────────────────────────────────────────────

/**
 * A quarter's file → { night, tone, sections } : its title block (the canon's
 * own heading and rubric) and Ode One … Ode Nine with what it prints between
 * (the kontakion after Ode Six, an ode's Part II, the heirmos of Ode Nine).
 * Every canon section carries `canon: { quarter, ode? }`. Throws unless the
 * title names the night and the odes are one to nine, each once, in order.
 */
function readQuarter(paras, night, source) {
  const { paras: eng } = englishOf(paras);
  const marked = withHeadings(eng);
  const firstOde = marked.findIndex(p => p.heading && p.heading.kind === 'ode');
  if (firstOde < 0) throw new Error('the quarter: no "ODE ONE"');
  const header = marked.slice(0, firstOde);
  if (header.some(p => p.heading)) throw new Error(`the quarter: "${header.find(p => p.heading).heading.name}" before Ode One`);
  const titled = header.find(p => /^(Monday|Tuesday|Wednesday|Thursday) in the First Week of Great Lent$/i.test(p.text));
  if (!titled) throw new Error('the quarter: no "<night> in the First Week of Great Lent" title');
  const titleNight = titled.text.split(/\s/)[0].toLowerCase();
  if (titleNight !== night) throw new Error(`the quarter's title is ${cap(titleNight)}'s, its file name ${cap(night)}'s`);
  const canonTitle = header.find(p => /\bGreat Canon\b/i.test(p.text));
  if (!canonTitle) throw new Error('the quarter: no title naming the Great Canon');
  const tm = /\bin Tone (\w+)\s*\.?$/i.exec(canonTitle.text);
  const tone = tm ? toneOf(tm[1]) : null;
  if (!tone) throw new Error('the quarter: its title names no tone');

  const quarter = NIGHTS.indexOf(night) + 1;
  const items = [
    { section: CANON_SECTION, kind: 'canon', extra: { canon: { quarter } } },
    // The title (not the date line: the order's own title says the night) and the rubric.
    ...header.filter(p => p !== titled).map(p => ({ ...p, block: { type: 'rubric', speaker: null, text: p.text } })),
  ];
  for (const p of marked.slice(firstOde)) {
    if (p.heading) {
      if (!['ode', 'canonKontakion', 'heirmos'].includes(p.heading.kind)) {
        throw new Error(`the quarter: "${p.heading.name || normHeading(p.text)}" is not a part of a canon`);
      }
      items.push({ section: p.heading.name, kind: p.heading.kind,
        extra: { canon: { quarter, ...(p.heading.ode ? { ode: p.heading.ode } : {}), ...(p.heading.part ? { part: p.heading.part } : {}) } },
        mode: { hymn: true, tone: p.heading.tone || tone } });
      continue;
    }
    // In a canon, an italic line is the refrain sung after each troparion,
    // or the Glory / Both now; the rest are troparia.
    const block = p.italic
      ? (DOXOLOGY.test(p.text) ? { type: 'doxology', speaker: null, text: p.text } : { type: 'verse', speaker: 'choir', text: p.text })
      : null;
    items.push(block ? { ...p, block } : p);
  }
  const sections = sectionize(items, { idPrefix: `canon${quarter}` });
  for (const s of sections) s.blocks.forEach(b => { b._source = source; });
  // The odes, in order, each once (an ode in parts counts once).
  const odes = sections.filter(s => s.kind === 'ode').map(s => s.canon.ode).filter((o, i, a) => a.indexOf(o) === i);
  const want = ODES.map((_, i) => i + 1);
  if (odes.join() !== want.join()) {
    const missing = want.filter(o => !odes.includes(o));
    throw new Error(`the quarter: the odes are ${odes.join(', ') || 'none'}`
      + `${missing.length ? ` (missing ${missing.join(', ')})` : ' (out of order or repeated)'}: a quarter is Odes 1 to 9`);
  }
  if (sections.some(s => s.kind === 'ode' && !s.blocks.some(b => b.type === 'hymn'))) {
    throw new Error(`the quarter: "${sections.find(s => s.kind === 'ode' && !s.blocks.some(b => b.type === 'hymn')).name}" has no troparia`);
  }
  return { night, quarter, tone, sections };
}

// ── The Gospel ────────────────────────────────────────────────────────────────

/**
 * References the Guide misprints, by night and printed heading, with the
 * reference its own text is. Each is checked like any other (the Guide's
 * words must overlap the KJV's for the corrected reference), so an erratum
 * that stops being one stops the run.
 */
const ERRATA = {
  // The text printed under it is Luke 21:8-36 (it begins with 21:8, "Take
  // heed …"; 0.42 of its 3-word runs are the KJV's 21:8-36, none 8:21-36's,
  // measured 2026-12-23 on the 2026 file). Chapter and verse swapped.
  'monday|LUKE 8:21-36': 'LUKE 21:8-36',
};

const GOSPEL_BOOKS = { MATTHEW: 'Matthew', MARK: 'Mark', LUKE: 'Luke', JOHN: 'John' };

/** "MARK 11:22-26 (AND MATTHEW 7:7-8)" → { book: 'Mark', ref: '11:22-26, Matthew 7:7-8' }. */
function gospelRef(printed) {
  const flat = printed.replace(/\(\s*(?:AND\s+)?/g, ', ').replace(/\)/g, '').replace(/\s+/g, ' ').trim();
  const m = /^(MATTHEW|MARK|LUKE|JOHN) (\d.*)$/.exec(flat);
  if (!m) throw new Error(`the Gospel "${printed}": no Gospel book and reference`);
  const ref = m[2].replace(/\b(MATTHEW|MARK|LUKE|JOHN)\b/g, (b) => GOSPEL_BOOKS[b]).replace(/\s*,\s*/g, ', ');
  return { book: GOSPEL_BOOKS[m[1]], ref };
}

const words = (t) => String(t).toLowerCase().replace(/[’‘]/g, "'").match(/[a-z']+/g) ?? [];
/** The share of the Guide's 3-word runs the KJV text also has: a check that a reference is the text's. */
function overlap(guide, kjv) {
  const runs = (t) => { const w = words(t), s = new Set(); for (let i = 0; i + 3 <= w.length; i++) s.add(w.slice(i, i + 3).join(' ')); return s; };
  const g = runs(guide), k = runs(kjv);
  let n = 0;
  for (const x of g) if (k.has(x)) n++;
  return g.size ? n / g.size : 0;
}
/** Below this, a reference is not the printed text's (measured: 0.24-0.42 for the four real ones, 0.00-0.01 for a wrong one). */
const MIN_OVERLAP = 0.15;

/** The night's Gospel: { heading block, text block, reading }. The Guide's words are only compared, never kept. */
function nightGospel(g, night) {
  const key = `${night}|${g.ref}`;
  const printed = gospelRef(g.ref);
  const read = ERRATA[key] ? gospelRef(ERRATA[key]) : printed;
  const title = `The reading from the Holy Gospel according to St. ${read.book}`;
  const kjv = kjvText(title, read.ref, `the Gospel of ${cap(night)} night`, { joiner: ' ' });
  const share = overlap(g.text, kjv.text);
  if (share < MIN_OVERLAP) {
    throw new Error(`the Gospel of ${cap(night)} night: the printed text is not ${read.book} ${read.ref} `
      + `(${Math.round(share * 100)}% of its 3-word runs are the KJV's)`);
  }
  const shown = `${read.book} ${read.ref}`;
  return {
    book: read.book,
    heading: { id: 'gospel-title', type: 'rubric', speaker: null, text: `${cap(night)} Night – ${shown}` },
    text: { id: 'gospel-text', type: 'prayer', speaker: 'priest', text: kjv.text, ...kjvTags(kjv) },
    reading: { section: GOSPEL_SECTION, book: kjv.book, ref: kjv.ref, verses: kjv.verses.length,
      ...(ERRATA[key] ? { printedRef: `${printed.book} ${printed.ref}`, erratum: 'the Guide misprints the reference (ERRATA)' } : {}) },
  };
}

// ── The service, for a night ──────────────────────────────────────────────────

/** The Guide's rubrics the order turns on, by their words. */
const ANCHORS = {
  canon: /\bfirst week\b.*\bGreat Canon\b.*\bnow chanted\b/i,
  noGospel: /^If it is not the first week\b.*\bno Gospel\b/i,
  gospel: /^In the first week\b.*\bpriest reads the Gospel\b/i,
  readsGospel: /^Priest reads the Gospel\.?$/i,
  monWed: /^On Mondays and Wednesdays\b/i,
  tueThu: /^On Tuesdays and Thursdays\b/i,
};

/** The one paragraph a rubric anchor matches; throws when it is not there or not once. */
function anchorAt(paras, name, from = 0) {
  // (A heading never matches: each anchor is a sentence, and a heading is a part's name.)
  const hits = paras.map((p, i) => (i >= from && ANCHORS[name].test(p.text) ? i : -1)).filter(i => i >= 0);
  if (hits.length !== 1) throw new Error(`the service: the rubric "${name}" is printed ${hits.length} times (once expected)`);
  return hits[0];
}

/**
 * The service's paragraphs for a night → items for sectionize, with the
 * dropped paragraphs counted. `canonAt` and `gospelAt` are the items where
 * the quarter and the Gospel go.
 */
function serviceItems(marked, night) {
  const drop = new Set(), dropped = [];
  const dropRange = (a, b, why) => { for (let i = a; i < b; i++) drop.add(i); dropped.push({ why, paragraphs: b - a }); };
  const before = new Map();           // index → items to put before that paragraph
  const put = (i, ...xs) => before.set(i, [...(before.get(i) ?? []), ...xs]);

  // The weekday troparia: this night's set, the other dropped. A set runs to
  // the hymn after its "Both now".
  const mw = anchorAt(marked, 'monWed'), tt = anchorAt(marked, 'tueThu');
  if (tt < mw) throw new Error('the service: the Tuesday and Thursday troparia before the Monday and Wednesday ones');
  const bothNow = marked.findIndex((p, i) => i > tt && /^Both now\b/i.test(p.text));
  if (bothNow < 0 || marked[bothNow + 1]?.heading) throw new Error('the service: the Tuesday and Thursday troparia have no "Both now" and theotokion');
  const setEnd = bothNow + 2;
  const keepMw = night === 'monday' || night === 'wednesday';
  const [keepA, keepB, rubric] = keepMw ? [mw + 1, tt, marked[mw].text] : [tt + 1, setEnd, marked[tt].text];
  // The set is sung whatever the rubric's verb ("these Troparia in Tone 8"), in its tone.
  const tm = /\bin Tone (\w+)/i.exec(rubric);
  const mode = { hymn: true, tone: tm ? toneOf(tm[1]) : null, italicVerses: true };
  if (!mode.tone) throw new Error('the service: the weekday troparia rubric names no tone');
  dropRange(mw, mw + 1, 'the weekday troparia rubric (Monday and Wednesday)');
  dropRange(tt, tt + 1, 'the weekday troparia rubric (Tuesday and Thursday)');
  if (keepMw) dropRange(tt + 1, setEnd, 'the Tuesday and Thursday troparia');
  else dropRange(mw + 1, tt, 'the Monday and Wednesday troparia');
  if (keepA >= keepB) throw new Error('the service: this night\'s troparia are empty');
  put(keepA, { section: 'Troparia', kind: 'troparia', mode });
  put(setEnd, { resetMode: true });

  // The canon, where the Guide's rubric says; what follows starts a section.
  const canon = anchorAt(marked, 'canon');
  const ld = marked.findIndex(p => p.heading && p.heading.kind === 'littleDoxology');
  if (ld < 0) throw new Error('the service: no "THE LITTLE DOXOLOGY"');
  if (marked.slice(ld + 1, canon).some(p => p.heading)) throw new Error('the service: the Great Canon rubric is not in the Little Doxology');
  dropRange(canon, canon + 1, 'the Great Canon rubric (replaced by the quarter)');
  put(canon + 1, { canonAt: true }, { section: AFTER_CANON, kind: 'part' });

  // The Gospel: the other week's branch dropped, this night's text placed.
  const noGospel = anchorAt(marked, 'noGospel'), gospel = anchorAt(marked, 'gospel', noGospel);
  dropRange(noGospel, gospel, 'the order for the other weeks of Lent (no Gospel)');
  put(gospel, { section: GOSPEL_SECTION, kind: 'gospel' });
  const reads = anchorAt(marked, 'readsGospel', gospel);
  const nightsAt = marked.map((p, i) => (p.heading?.kind === 'nightGospel' ? i : -1)).filter(i => i >= 0);
  const printedNights = nightsAt.map(i => marked[i].heading.night);
  if (printedNights.join() !== NIGHTS.join()) {
    throw new Error(`the service: the Gospels are printed for ${printedNights.join(', ') || 'no night'} (Monday to Thursday expected)`);
  }
  if (nightsAt[0] < reads) throw new Error('the service: a night\'s Gospel before "Priest reads the Gospel"');
  let gospelOf = null, afterGospels = null;
  nightsAt.forEach((at, k) => {
    // The night's text: the paragraphs after its heading, to the next heading or rubric.
    let end = at + 1;
    // (A heading is centred.)
    while (end < marked.length && !marked[end].italic && !marked[end].center) end++;
    if (end === at + 1) throw new Error(`the service: no Gospel text under ${cap(printedNights[k])} night`);
    if (k < nightsAt.length - 1 && end !== nightsAt[k + 1]) throw new Error(`the service: something between the Gospels of ${cap(printedNights[k])} and ${cap(printedNights[k + 1])}`);
    if (printedNights[k] === night) {
      gospelOf = { ref: marked[at].heading.ref, text: marked.slice(at + 1, end).map(p => p.text.replace(SPEAKER, '$2')).join(' ') };
    }
    dropRange(at, end, `the Gospel of ${cap(printedNights[k])} night${printedNights[k] === night ? ' (the KJV is read in its place)' : ''}`);
    afterGospels = end;
  });
  put(reads + 1, { gospelAt: true });
  if (afterGospels < marked.length && !marked[afterGospels].heading) put(afterGospels, { section: 'The Blessing', kind: 'part' });

  const items = [];
  marked.forEach((p, i) => {
    items.push(...(before.get(i) ?? []));
    if (!drop.has(i)) items.push(p);
  });
  items.push(...(before.get(marked.length) ?? []));
  return { items, dropped, gospelOf };
}

/**
 * Checks an order file's position rules for a night (GL-095), by POSITION:
 * the quarter's sections stand directly after the Little Doxology and before
 * the section that follows it in the service; Ode One … Ode Nine in order,
 * all of THIS night's quarter; exactly one Gospel, this night's, inside the
 * Gospel section; no other night's canon or Gospel. Returns error strings
 * (names and counts only).
 */
function checkGreatCompline(order) {
  const errors = [];
  const secs = order.sections;
  const night = order.night;
  if (!NIGHTS.includes(night)) return ['no night (monday … thursday)'];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(order.date ?? '') || nightDate(night, +order.date.slice(0, 4)) !== order.date) errors.push(`${order.date} is not ${cap(night)} of the first week of Great Lent`);
  const quarter = NIGHTS.indexOf(night) + 1;
  const isCanon = (s) => !!s.canon;
  const ld = secs.findIndex(s => s.name === LITTLE_DOXOLOGY);
  const canonIdx = secs.map((s, i) => (isCanon(s) ? i : -1)).filter(i => i >= 0);
  if (ld < 0) errors.push('no Little Doxology');
  if (!canonIdx.length) errors.push('no canon');
  else {
    if (canonIdx[0] !== ld + 1) errors.push('the canon is not directly after the Little Doxology');
    if (canonIdx.some((x, k) => x !== canonIdx[0] + k)) errors.push('the canon is split');
    const next = secs[canonIdx[canonIdx.length - 1] + 1];
    if (!next || next.name !== AFTER_CANON) errors.push(`the canon is not followed by "${AFTER_CANON}"`);
    const wrong = canonIdx.filter(i => secs[i].canon.quarter !== quarter);
    if (wrong.length) errors.push(`${wrong.length} canon sections are not the ${cap(night)} quarter`);
    const odes = canonIdx.map(i => secs[i]).filter(s => s.kind === 'ode').map(s => s.canon.ode)
      .filter((o, i, a) => a.indexOf(o) === i);
    if (odes.join() !== '1,2,3,4,5,6,7,8,9') errors.push(`the odes are ${odes.join(', ') || 'none'} (1 to 9 in order expected)`);
  }
  const strayOdes = secs.filter((s, i) => !canonIdx.includes(i) && /^Ode /.test(s.name));
  if (strayOdes.length) errors.push(`${strayOdes.length} ode sections outside the canon`);
  const texts = secs.flatMap(s => s.blocks.map(b => ({ s, b }))).filter(({ b }) => b.label === KJV_LABEL);
  if (texts.length !== 1) errors.push(`${texts.length} Gospel texts (one expected)`);
  else if (texts[0].s.name !== GOSPEL_SECTION) errors.push('the Gospel text is not in the Gospel section');
  const readings = order.scripture?.readings ?? [];
  if (readings.length !== 1) errors.push(`${readings.length} readings recorded (one expected)`);
  const titles = secs.flatMap(s => s.blocks).filter(b => b.id === 'gospel-title');
  if (titles.length !== 1 || !titles[0].text.toLowerCase().startsWith(`${night} night`)) errors.push(`the Gospel is not ${cap(night)} night's`);
  const otherNights = secs.flatMap(s => s.blocks).filter(b => NIGHTS.some(n => n !== night && new RegExp(`^${n} night\\b`, 'i').test(b.text)));
  if (otherNights.length) errors.push(`${otherNights.length} other nights' Gospels`);
  if (secs.some(s => s.blocks.some(b => 'part' in b || 'psalm' in b))) errors.push('a shared part or psalm (every block is inline: the Guide prints them)');
  return errors;
}

/**
 * The order file for a night. `service` is { paras, name, input }, the
 * service file's paragraphs (readRtf), name and provenance; `quarterParas`
 * the quarter's. opts: { date, year, input }.
 */
function greatComplineOrder(quarterParas, filename, service, opts = {}) {
  if (!service) throw new Error('no Great Compline service file: pass --service <file> (or put it beside the quarter)');
  const base = path.basename(filename).replace(/\.rtf$/i, '');
  const night = nightOfName(base);
  const date = complineDate(night, opts);
  const source = `Antiochian Online Liturgical Guide, ${path.basename(filename)}`;
  const q = readQuarter(quarterParas, night, source);

  const { paras: eng, notice } = englishOf(service.paras);
  const marked = withHeadings(eng);
  const { items, dropped, gospelOf } = serviceItems(marked, night);
  const g = nightGospel(gospelOf, night);

  // The quarter goes in at its marker (an empty stand-in section), the
  // Gospel at its own (a stand-in block).
  const CANON_MARK = '\u0000canon';
  const sections = sectionize(items.map(x => (x.canonAt ? { section: CANON_MARK }
    : x.gospelAt ? { block: { gospelMark: true, type: 'mark', text: '' } } : x)))
    .flatMap(s => (s.name === CANON_MARK ? q.sections : [s]));
  // The Gospel: its heading and the KJV text, where "Priest reads the Gospel"
  // stands (serviceItems put both the section and the mark, or threw).
  const gs = sections.find(s => s.name === GOSPEL_SECTION);
  gs.blocks.splice(gs.blocks.findIndex(b => b.gospelMark), 1, g.heading, g.text);
  // The reading's announcement names the evangelist the Guide leaves as "(N.)".
  for (const b of gs.blocks) if (/\bgospel according to\b/i.test(b.text)) b.text = b.text.replace(/\(N\.?\)/, `St. ${g.book}`);

  const order = {
    _source: `Antiochian Online Liturgical Guide, ${service.name} + ${path.basename(filename)}`,
    _notice: notice.length ? notice.join('\n') : null,
    _input: opts.input ?? null,
    _service: service.input ?? null,
    jurisdiction: JURISDICTION, service: SERVICE, order: true,
    date, night, title: 'Great Compline',
    file: { type: 'greatCompline', family: 'named', bilingual: /(^|[\s_-])Bilingual([\s_-]|$)/i.test(base) },
    canon: { quarter: q.quarter, tone: q.tone, after: LITTLE_DOXOLOGY, before: AFTER_CANON,
      sections: q.sections.map(s => s.name) },
    scripture: { translation: KJV_LABEL, readings: [g.reading] },
    dropped,
    sections: sections.map(s => ({ name: s.name, kind: s.kind, ...(s.canon ? { canon: s.canon } : {}),
      blocks: s.blocks.map(b => { const { gospelMark, ...rest } = b; return rest; }) })),
  };
  // A heading with nothing under it (empty paragraphs never reach a section: englishOf).
  const empty = order.sections.find(s => !s.blocks.length);
  if (empty) throw new Error(`the service: "${empty.name}" is empty`);
  // The position rules (checkGreatCompline) are run by antiochian-check on
  // every file the CLI writes and corpus-run converts.
  return order;
}

module.exports = {
  greatComplineOrder, checkGreatCompline, complineDate, nightDate, cleanMonday, nightOfName,
  isQuarterName, isServiceName, serviceFileBeside, readQuarter, gospelRef, ERRATA, NIGHTS, ANCHORS,
  LITTLE_DOXOLOGY, AFTER_CANON, GOSPEL_SECTION, CANON_SECTION, MIN_OVERLAP,
  // Shared with Little Compline (GL-096).
  _parts: { englishOf, withHeadings, classifyComplineHeading, blockOf, sectionize, modeOf, overlap, headingCandidate },
};
