'use strict';

// The Antiochian Little Compline of the Lenten evenings (GL-096): one ORDER
// FILE per evening, read by GET /api/order/littleCompline (GL-148,
// assemblers/order.js; design: projects/antiochian-liturgy/design/
// whole-order-services.md). Built on Great Compline's readers (GL-095,
// scripts/lib/antiochian-compline.js `_parts`).
//
// The Guide prints each service whole, in order, in one file:
//   "Little-Compline-AKATHIST-1-4"  the first four Fridays of Great Lent: the
//                                   Akathist canon, then the four stases of the
//                                   Akathist Hymn, each headed with its Friday,
//                                   and one Compline Gospel, the first Friday's;
//   "Little-Compline-AKATHIST-5"    the fifth Friday: the whole hymn, its stases
//                                   and the canon's odes ALTERNATING as printed;
//   "Little Compline Fifth MON|WED|THUR"
//                                   the 5th week: the whole Great Canon of St
//                                   Andrew with the Life of St Mary of Egypt
//                                   (WED and THUR are one service, "Wednesday
//                                   (or Thursday)");
//   "1-Laz-Sat-COMPLINE"            the Friday evening before Lazarus Saturday,
//                                   with the canon of the Raising of Lazarus.
// (A "Bilingual …" edition is read by its English column.)
//
// → `<jurisdiction>/order/littleCompline/<date>.json`, `date` the civil
// evening, computed from Pascha (calendar/computus.js), never a table:
//   Friday N of Great Lent  Pascha − 44 + 7(N − 1)   (Clean Monday + 4 + 7(N − 1))
//   5th Monday / Wednesday / Thursday  Pascha − 20 / − 18 / − 17
//   the eve of Lazarus Saturday        Pascha − 9
// The year as for the other NAMED kinds: --year, or --date (which must be the
// file's evening). The 1-4 file serves four evenings: --friday N or --date
// picks one (the CLI and corpus-run, given neither, convert all four).
//
// THE GUIDE'S RUBRICS DECIDE (each is found by its words; missing → refused):
//   the stases    Fridays 1-4 keep THEIR stasis (its heading names the
//                 Friday) and drop the other three; the "This concludes the …
//                 stasis. Go to Page …" cross-reference goes (the kontakion it
//                 sends to now follows the stasis).
//   the Gospel    printed once, under "THE COMPLINE GOSPEL (FIRST FRIDAY …)":
//                 kept on the first Friday only, its words the KJV's for the
//                 reference its announcement prints (GL-152), never the
//                 Guide's. The Prayer to our Guardian Angel is "read when no
//                 gospel lection is read": dropped on the first Friday, kept on
//                 the others, which drop the Gospel and its first-week rubrics.
//   the kontakion after the Trisagion: St Theodore's on the first Friday, the
//                 Martyrs' on the 2nd-4th, the Forefeast of the Annunciation's
//                 when the evening is March 23 (the 5th Friday: the Forefeast's
//                 on March 23, "otherwise" the printed alternative). The other
//                 options and the choice rubrics go.
//   the theotokion at the end of the 5th week: the Wednesday's (or Monday's)
//                 or the Thursday's, by the evening.
// Everything else is the Guide's, inline, in print order: no block is a shared
// part or a psalm reference, so nothing is `stillOca`. The position rules
// (checkLittleCompline) are run by antiochian-check on every file the CLI
// writes and corpus-run converts.
//
// It refuses rather than guesses: an unknown heading, a missing anchor, a
// stasis out of place, a Gospel that is not its reference. Errors name a
// heading, an anchor or a count, never the text.

const path = require('path');
const { normHeading, splitTone, titleCase, kjvText, kjvTags } = require('../antiochian-convert')._guide;
const { MIN_OVERLAP, _parts: { englishOf, classifyComplineHeading, blockOf, sectionize, overlap, headingCandidate } } = require('./antiochian-compline');
const { LABEL: KJV_LABEL } = require('./kjv');
const { calculatePascha } = require('../../calendar/computus');

const SERVICE = 'littleCompline';
const JURISDICTION = 'antiochian';
const DAY_MS = 86400000;
const ORDINALS = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH'];
const NUMBERS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
/** "THIRD", "THREE", "SIX" (the Guide's "HEIRMOS OF THE SIX ODE") → 3, 3, 6. */
const numberOf = (w) => (ORDINALS.indexOf(w) + 1) || (NUMBERS.indexOf(w) + 1);
/** "Six" → 6 (the Guide spells its tones); 0 for anything else. */
const toneOf = (w) => NUMBERS.slice(0, 8).indexOf(String(w).toUpperCase()) + 1;
const iso = (d) => d.toISOString().slice(0, 10);
const cap = (w) => w[0].toUpperCase() + w.slice(1);
const DAYS = { MON: 'monday', WED: 'wednesday', THUR: 'thursday' };

/** Section names this converter gives where the Guide prints no heading. */
const OPENING = 'Opening';
const AFTER_KONTAKION = 'The Prayer of the Hours';
const GOSPEL_SECTION = 'The Compline Gospel';

// ── File names and the date ───────────────────────────────────────────────────

/**
 * The evening(s) a file name declares, or null when it is no Little Compline
 * file: { kind: 'akathist', fridays: [1,2,3,4] | [5] } | { kind: 'greatCanon',
 * day } | { kind: 'lazarus' }.
 */
function variantOf(base) {
  const b = base.replace(/\.rtf$/i, '');
  let m;
  if ((m = /(?:^|[\s_-])Little[\s_-]+Compline[\s_-]+AKATHIST[\s_-]+(1[\s_-]*4|5)$/i.exec(b))) {
    return { kind: 'akathist', fridays: m[1] === '5' ? [5] : [1, 2, 3, 4] };
  }
  if ((m = /(?:^|[\s_-])Little[\s_-]+Compline[\s_-]+Fifth[\s_-]+(MON|WED|THUR)$/i.exec(b))) {
    return { kind: 'greatCanon', day: DAYS[m[1].toUpperCase()] };
  }
  if (/(?:^|[\s_-])Laz(?:arus)?[\s_-]+Sat(?:urday)?[\s_-]+COMPLINE$/i.test(b)) return { kind: 'lazarus' };
  return null;
}
const isLittleComplineName = (base) => !!variantOf(base);

const paschaDay = (year) => { const p = calculatePascha(year); return Date.UTC(p.getUTCFullYear(), p.getUTCMonth(), p.getUTCDate()); };
const fromPascha = (year, days) => iso(new Date(paschaDay(year) + days * DAY_MS));
/** Friday N (1-5) of Great Lent: Clean Monday (Pascha − 48) + 4 + 7(N − 1). */
const lentFriday = (n, year) => fromPascha(year, -44 + 7 * (n - 1));
const FIFTH_WEEK = { monday: -20, wednesday: -18, thursday: -17 };
const fifthWeekDay = (day, year) => fromPascha(year, FIFTH_WEEK[day]);
/** The Friday evening before Lazarus Saturday: Pascha − 9. */
const lazarusEve = (year) => fromPascha(year, -9);

/** The evenings a variant serves in a year: [{ kind, date, friday? , day? }]. */
function eveningsOf(v, year) {
  if (v.kind === 'akathist') return v.fridays.map(n => ({ kind: 'akathist', friday: n, date: lentFriday(n, year) }));
  if (v.kind === 'greatCanon') return [{ kind: 'greatCanon', day: v.day, date: fifthWeekDay(v.day, year) }];
  return [{ kind: 'lazarus', date: lazarusEve(year) }];
}

const describeEvening = (e) => (e.kind === 'akathist' ? `Friday ${e.friday} of Great Lent`
  : e.kind === 'greatCanon' ? `the ${cap(e.day)} of the fifth week of Great Lent` : 'the Friday evening before Lazarus Saturday');

/**
 * The one evening this conversion is for. --date must be one of the file's
 * evenings; --friday picks one of the 1-4 file's; --year alone serves a
 * one-evening file.
 */
function littleComplineEvening(v, { date = null, year = null, friday = null } = {}) {
  const y = year || (date && +date.slice(0, 4));
  if (!y) throw new Error('a Little Compline file carries no year: pass --year YYYY or --date YYYY-MM-DD');
  let evs = eveningsOf(v, +y);
  if (friday != null) {
    evs = evs.filter(e => e.friday === +friday);
    if (!evs.length) throw new Error(`--friday ${friday}: this file serves ${v.fridays ? `Friday ${v.fridays.join(', ')}` : 'no Friday of the Akathist'}`);
  }
  if (date) {
    const hit = evs.find(e => e.date === date);
    if (!hit) throw new Error(`${date} is not ${evs.map(describeEvening).join(' or ')} (${evs.map(e => e.date).join(', ')})`);
    return hit;
  }
  if (evs.length > 1) throw new Error(`this file serves ${evs.length} evenings (Fridays ${evs.map(e => e.friday).join(', ')}): pass --friday N or --date`);
  return evs[0];
}

/** The conversions a file makes for the CLI and corpus-run: the 1-4 file once per Friday, unless one is named. */
function runsFor(base, { friday = null, date = null } = {}) {
  const v = variantOf(path.basename(base));
  if (!v) return [];
  if (v.fridays?.length > 1 && friday == null && !date) return v.fridays.map(n => ({ friday: n }));
  return [{}];
}

// ── Headings ──────────────────────────────────────────────────────────────────

/** An underlined line set flush left (the 5th Friday's first apolytikion): a heading when it names a part. */
const leftHeading = (p) => p.underline && !p.italic;
/** A centred "**…**" line: an emphasised rubric ("**TO BE READ FROM THE HOLY DOORS**"), no heading. */
const emphasised = (p) => /^\*\*[^*]+\*\*$/.test(p.text.trim());
/** The kinds Great Compline's classifier adds to ours. */
const FROM_GREAT_COMPLINE = new Set(['psalm', 'creed', 'prayer', 'littleDoxology']);

/**
 * A Little Compline heading → { kind, name, tone, melody, plain, … }, or null.
 * "(Plain Reading)" after a heading marks a part that is read, not sung.
 */
function classifyLittleHeading(text) {
  const PLAIN = /\s*\(\s*Plain Reading\s*\)\s*$/i;
  const plain = PLAIN.test(text);
  const bare = text.replace(PLAIN, '');
  const melodyM = /\(\s*\*\*(.+?)\*\*\s*\)\s*$/.exec(bare);
  const melody = melodyM ? melodyM[1].trim() : null;
  const printed = splitTone(normHeading(melodyM ? bare.slice(0, melodyM.index) : bare));
  const t = printed.title;
  const k = (kind, name, extra = {}) => ({ kind, name, tone: printed.tone, melody, plain, ...extra });
  let m;
  if (/^BY ST\b/.test(t)) return k('byline', null);
  if ((m = /^(FIRST|SECOND|THIRD|FOURTH) STASIS(?:: (FIRST|SECOND|THIRD|FOURTH|FIFTH) FRIDAY OF GREAT LENT| OF THE AKATHIST(?: HYMN)?)$/.exec(t))) {
    return k('stasis', `${titleCase(m[1])} Stasis`, { stasis: numberOf(m[1]), friday: m[2] ? numberOf(m[2]) : null });
  }
  if ((m = /^(?:(\d+)\. (OIKOS|KONTAKION)|(OIKOS|KONTAKION) (\d+))$/.exec(t))) {
    return k('stanza', `${titleCase(m[2] ?? m[3])} ${+(m[1] ?? m[4])}`, { stanza: +(m[1] ?? m[4]) });
  }
  if ((m = /^ODE (ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE)(?:,? PART (II?|ONE|TWO))?$/.exec(t))) {
    const part = m[2] ? (numberOf(m[2]) || m[2].length) : null;
    return k('ode', `Ode ${titleCase(m[1])}${part ? `, Part ${'I'.repeat(part)}` : ''}`, { ode: numberOf(m[1]), part });
  }
  if ((m = /^HEIRMOS OF THE (FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SIX|SEVENTH|EIGHTH|NINTH) ODE$/.exec(t))) {
    return k('heirmos', `Heirmos of the ${titleCase(ORDINALS[numberOf(m[1]) - 1])} Ode`, { ode: numberOf(m[1]) });
  }
  if (/^FOR SS?\. /.test(t)) return k('canonSaints', titleCase(t));
  if (/^KONTAKION\b/.test(t)) return k('kontakion', titleCase(t));
  if (/^APOLYTIKION\b/.test(t)) return k('apolytikion', titleCase(t));
  if (/\bCANON\b/.test(t)) return k('canonTitle', titleCase(t.replace(/,? CHANTED$/, '')));
  if (/^THE LIFE OF\b/.test(t)) return k('life', titleCase(t));
  if ((m = /^(STAVRO-)?THEOTOKION$/.exec(t))) {
    return k('theotokion', `${m[1] ? 'Stavro-Theotokion' : 'Theotokion'}${printed.tone ? `, Tone ${printed.tone}` : ''}`);
  }
  if (/^(?:THE )?TRISAGION PRAYERS$/.test(t)) return k('trisagion', 'The Trisagion Prayers');
  if (/^THE COMPLINE GOSPEL\b/.test(t)) return k('gospel', GOSPEL_SECTION);
  if (/^PRAYER TO .+$/.test(t)) return k('prayer', titleCase(t));
  if (/^THE DISMISSAL$/.test(t)) return k('dismissal', 'The Dismissal');
  if (/^THE SYNAXARION$/.test(t)) return k('synaxarion', 'The Synaxarion');
  // Great Compline's: a psalm, the Creed, the Little Doxology, a prayer.
  const c = classifyComplineHeading(bare);
  return FROM_GREAT_COMPLINE.has(c?.kind) ? { ...c, plain } : null;
}

/**
 * Marks each paragraph `heading` (its classification) or not; an unknown
 * heading stops the run. Before the first heading, a bold line that names no
 * part (or names the canon: "… with the Akathist Canon …") is the file's title
 * (`title: true`, dropped: the order has its own).
 */
function withHeadings(paras) {
  let seen = false;
  return paras.map(p => {
    if (!headingCandidate(p)) {
      const c = leftHeading(p) ? classifyLittleHeading(p.text) : null;
      return { ...p, heading: c };
    }
    if (emphasised(p) && seen) return { ...p, heading: null };
    const c = classifyLittleHeading(p.text);
    if (!seen && !p.underline && (!c || c.kind === 'canonTitle')) return { ...p, heading: null, title: true };
    if (c) { seen = true; return { ...p, heading: c }; }
    // A centred bold ITALIC line that names no part is a rubric.
    if (p.italic) return { ...p, heading: null };
    throw new Error(`unknown heading "${normHeading(p.text).slice(0, 60)}"`);
  });
}

// ── Blocks in a canon, a stasis, the Life ─────────────────────────────────────

const DOXOLOGY = /^(Glory to the Father|Both now|Now and ever)\b/i;
const SPEAKER_LINE = /^[A-Z][a-z]+\s*:/;

/** A canon's line: an italic refrain is the verse (or the Glory / Both now), a plain line a troparion. */
function canonBlock(p, tone) {
  if (p.list || p.center || /^\(.*\)$/.test(p.text)) return { type: 'rubric', speaker: null, text: p.text };
  if (p.italic) return DOXOLOGY.test(p.text) ? { type: 'doxology', speaker: null, text: p.text } : { type: 'verse', speaker: 'choir', text: p.text };
  return { type: 'hymn', speaker: 'choir', text: p.text, tone };
}

/** The Life of St Mary of Egypt: read by the reader(s), its quoted speech set in italic; a list or centred line is a rubric. */
function lifeBlock(p) {
  if (p.list || p.center) return { type: 'rubric', speaker: null, text: p.text };
  return { type: 'prayer', speaker: 'reader', text: p.text };
}

/** A stanza of the Akathist: the priest's (its "Hail" lines are printed without a speaker), the choir's refrain. */
const stanzaBlock = (p) => blockOf(p, { reader: 'priest' });

// ── The service ───────────────────────────────────────────────────────────────

/** The Guide's rubrics the order turns on, by their words. */
const ANCHORS = {
  concludes: /^This concludes the \w+ stasis\b/i,
  firstWeek: /^In the first week\b.*\bGospel\b/i,
  guardian: /\bGuardian Angel\b.*\bno gospel\b/i,
  // The kontakion after the Trisagion Prayers.
  friday1: /^On the First Friday of Great Lent\b.*\bKontakion\b/i,
  fridays24: /^On the Second, Third and Fourth Fridays\b.*\bKontakion\b/i,
  march23: /\bon the night of March 23\b/i,
  otherwise: /^Otherwise\b/i,
  // The theotokion at the end of the 5th week.
  monWed: /^(?:On Mondays and Wednesdays|If this service is sung on the fifth Wednesday)\b/i,
  tueThu: /^(?:On Tuesdays and Thursdays|If this service is sung on the fifth Thursday)\b/i,
  secondLife: /\bsecond (?:half|reader)\b.*\bLife\b/i,
  footnote: /^\*(?!\*)/,
};

/** A rubric: italic or a list line (every use stops at a heading first, and no anchor is a heading's words). */
const isRubric = (p) => p.italic || p.list;
const hits = (marked, name) => marked.map((p, i) => (isRubric(p) && ANCHORS[name].test(p.text) ? i : -1)).filter(i => i >= 0);
function anchorOnce(marked, name) {
  const h = hits(marked, name);
  if (h.length !== 1) throw new Error(`the rubric "${name}" is printed ${h.length} times (once expected)`);
  return h[0];
}
/** The first index after `from` that `stop` accepts, else the end. */
const nextWhere = (marked, from, stop) => { const k = marked.slice(from + 1).findIndex(stop); return k < 0 ? marked.length : from + 1 + k; };
const nextHeading = (marked, from) => nextWhere(marked, from, p => p.heading);

/**
 * One option of a choice: its rubric, the heading right under it and that
 * heading's text, up to the next rubric, heading or speaker's line.
 */
function optionRange(marked, at, name) {
  const h = marked[at + 1];
  if (!h?.heading) throw new Error(`the rubric "${name}" has no heading under it`);
  const end = nextWhere(marked, at + 1, p => p.heading || isRubric(p) || SPEAKER_LINE.test(p.text));
  if (end === at + 2) throw new Error(`"${h.heading.name}" under the rubric "${name}" has no text`);
  return [at, end];
}

/**
 * A choice among printed options: keep `keep` (its heading and text), drop the
 * others and every option's rubric. `required` false: a file that prints none
 * of the options makes no choice; one that prints some but not all is refused.
 * `then` names a section for what follows the last option.
 */
function choose(marked, names, keep, ctx, { required = true, then = null } = {}) {
  const at = names.map(n => hits(marked, n));
  if (at.every(h => !h.length) && !required) return;
  at.forEach((h, k) => { if (h.length !== 1) throw new Error(`the rubric "${names[k]}" is printed ${h.length} times (once expected)`); });
  const ranges = at.map(([i], k) => optionRange(marked, i, names[k]));
  ranges.forEach(([a, b], k) => {
    if (names[k] === keep) { ctx.drop(a, a + 1, `the choice rubric "${keep}" (kept: "${marked[a + 1].heading.name}")`); return; }
    ctx.drop(a, b, `the option "${names[k]}" ("${marked[a + 1].heading.name}")`);
  });
  ctx.choices.push({ among: names, kept: keep, section: marked[ranges[names.indexOf(keep)][0] + 1].heading.name });
  if (then) ctx.put(Math.max(...ranges.map(r => r[1])), { section: then, kind: 'part' });
}

/**
 * The canon segments: each runs from a canon title through its odes (an ode's
 * parts, the troparia "For Ss. …", a heirmos, the Life, and any heading
 * printed BETWEEN two odes: the Great Canon's kontakion after Ode Six), up to
 * the first heading of anything else. Returns [{ from, to, tone }], `to`
 * exclusive. The tone is the title's, else the rubric's under it ("chanted in
 * Tone Six").
 */
function canonSegments(marked) {
  const IN = new Set(['ode', 'canonSaints', 'heirmos', 'byline', 'life']);
  const segs = [];
  marked.forEach((p, i) => {
    if (p.heading?.kind !== 'canonTitle') return;
    let j = i + 1;
    for (; j < marked.length; j++) {
      const h = marked[j].heading;
      if (!h || IN.has(h.kind)) continue;
      if (marked[nextHeading(marked, j)]?.heading.kind === 'ode') continue;
      break;
    }
    const said = marked.slice(i + 1, j).map(x => /\bchanted in Tone (\w+)/i.exec(x.text)).find(Boolean);
    const tone = p.heading.tone || (said ? toneOf(said[1]) : null);
    if (!tone) throw new Error(`"${p.heading.name}": no tone in its title or rubric`);
    segs.push({ from: i, to: j, tone });
  });
  return segs;
}

/** The stases: [{ at, to, n, friday }], `to` the first heading after it that is no stanza (the next stasis, a canon, the kontakion). */
function stasesOf(marked) {
  return marked.map((p, i) => (p.heading?.kind === 'stasis' ? i : -1)).filter(i => i >= 0).map(i => ({
    at: i, to: nextWhere(marked, i, q => (q.heading?.kind ?? 'stanza') !== 'stanza'),
    n: marked[i].heading.stasis, friday: marked[i].heading.friday,
  }));
}

/**
 * The Gospel of the first Friday: the reference its announcement prints, the
 * Guide's paragraph(s) checked against it and replaced by the KJV's words.
 * `end` is the Guardian Angel rubric that follows it.
 */
function compline1Gospel(marked, g, end) {
  const ann = nextWhere(marked, g, p => /\bGospel according to\b/i.test(p.text));
  if (ann >= end) throw new Error('the Compline Gospel: no announcement ("… Gospel according to …")');
  const m = /according to (?:Saint|St\.?)\s+(Matthew|Mark|Luke|John)\b[^(]*\(\s*(\d+:\d+(?:\s*-\s*\d+)?)\s*\)/i.exec(marked[ann].text);
  if (!m) throw new Error('the Compline Gospel: its announcement prints no evangelist and (chapter:verse)');
  const book = cap(m[1].toLowerCase());
  const ref = m[2].replace(/\s+/g, '');
  // The text: the long paragraphs after the announcement (its answers and rubrics are a few words).
  const text = [];
  for (let i = ann + 1; i < end; i++) if (marked[i].text.split(/\s+/).length >= 20) text.push(i);
  if (!text.length) throw new Error('the Compline Gospel: no text after its announcement');
  const kjv = kjvText(`The reading from the Holy Gospel according to St. ${book}`, ref, 'the Compline Gospel', { joiner: ' ' });
  const share = overlap(text.map(i => marked[i].text).join(' '), kjv.text);
  if (share < MIN_OVERLAP) {
    throw new Error(`the Compline Gospel: the printed text is not ${book} ${ref} (${Math.round(share * 100)}% of its 3-word runs are the KJV's)`);
  }
  return { text, block: { type: 'prayer', speaker: 'priest', text: kjv.text, ...kjvTags(kjv) },
    reading: { section: GOSPEL_SECTION, book: kjv.book, ref: kjv.ref, verses: kjv.verses.length } };
}

/** Fridays 1-4: THIS Friday's stasis, the Gospel (Friday 1) or the Guardian Angel prayer, the kontakion after the Trisagion. */
function fridays14(marked, ev, stases, ctx) {
  for (const s of stases) {
    if (s.friday !== s.n) throw new Error(`the ${ORDINALS[s.n - 1].toLowerCase()} stasis is headed for Friday ${s.friday ?? 'none'}`);
    if (s.n !== ev.friday) { ctx.drop(s.at, s.to, `the ${ORDINALS[s.n - 1].toLowerCase()} stasis (Friday ${s.n})`); continue; }
    // Its last line, before the next stasis: "This concludes the … stasis. Go to Page …".
    if (ANCHORS.concludes.test(marked[s.to - 1].text)) ctx.drop(s.to - 1, s.to, 'the stasis\'s cross-reference to the kontakion (it follows here)');
  }
  // The Gospel: the first Friday's.
  const g = marked.findIndex(p => p.heading?.kind === 'gospel');
  const guard = anchorOnce(marked, 'guardian');
  if (g < 0 || g > guard) throw new Error('no "THE COMPLINE GOSPEL" before the Guardian Angel rubric');
  const fw = hits(marked, 'firstWeek');
  if (!fw.length) throw new Error('the rubric "firstWeek" is not printed');
  if (!/Guardian Angel/i.test(marked[guard + 1].heading?.name)) throw new Error('the Guardian Angel rubric has no "PRAYER TO OUR GUARDIAN ANGEL" under it');
  if (ev.friday === 1) {
    const gospel = compline1Gospel(marked, g, guard);
    gospel.text.forEach((i) => ctx.drop(i, i + 1, 'the Guide\'s Gospel text (the KJV is read in its place)'));
    ctx.put(gospel.text[0], { text: '', block: gospel.block });
    // The rubric, the prayer's heading and its lines, to the next rubric or heading.
    ctx.drop(guard, nextWhere(marked, guard + 1, p => p.heading || isRubric(p)), 'the Prayer to our Guardian Angel (read when no Gospel is)');
    ctx.reading = gospel.reading;
  } else {
    fw.forEach(i => ctx.drop(i, i + 1, 'a first-week rubric on the Gospel'));
    ctx.drop(g, guard, 'the Compline Gospel (the first Friday\'s)');
  }
  choose(marked, ['friday1', 'fridays24', 'march23'],
    ev.date.endsWith('-03-23') ? 'march23' : ev.friday === 1 ? 'friday1' : 'fridays24', ctx, { then: AFTER_KONTAKION });
}

/**
 * The paragraphs for an evening → items for sectionize, with what was dropped
 * and chosen. Every heading becomes an explicit section break carrying its
 * place (`canon`, `stasis`, `life`); canon, stanza and Life lines are read
 * here, the rest by blockOf.
 */
function eveningItems(marked, ev) {
  const drop = new Set(), dropped = [], choices = [];
  const before = new Map();
  const ctx = {
    drop: (a, b, why) => { for (let i = a; i < b; i++) drop.add(i); dropped.push({ why, paragraphs: b - a }); },
    put: (i, ...xs) => before.set(i, [...(before.get(i) ?? []), ...xs]),
    choices, reading: null,
  };
  const titles = marked.map((p, i) => (p.title ? i : -1)).filter(i => i >= 0);
  titles.forEach(i => drop.add(i));
  dropped.push({ why: 'the file\'s title lines (the order has its own title)', paragraphs: titles.length });
  // A footnote ("*This service …", the year it was moved): a note on the Guide's year, not the service.
  marked.forEach((p, i) => { if (ANCHORS.footnote.test(p.text)) ctx.drop(i, i + 1, 'a footnote on the Guide\'s own year'); });

  const stases = stasesOf(marked);
  if (ev.kind === 'akathist') {
    if (stases.map(s => s.n).join() !== '1,2,3,4') throw new Error(`the stases are ${stases.map(s => s.n).join(', ') || 'none'} (1 to 4 expected)`);
    if (marked[stases[3].to]?.heading?.kind !== 'kontakion') throw new Error('the fourth stasis is not followed by the kontakion');
    if (ev.friday <= 4) fridays14(marked, ev, stases, ctx);
    else choose(marked, ['march23', 'otherwise'], ev.date.endsWith('-03-23') ? 'march23' : 'otherwise', ctx, { then: AFTER_KONTAKION });
  }
  if (ev.kind === 'greatCanon') choose(marked, ['monWed', 'tueThu'], ev.day === 'thursday' ? 'tueThu' : 'monWed', ctx, { required: false });

  // The canon, segment by segment; the stases and their stanzas.
  const segs = canonSegments(marked);
  const segOf = (i) => segs.find(s => i >= s.from && i < s.to);
  const place = new Map();      // heading index → its place
  segs.forEach((s, k) => {
    let ode = null, life = 0;
    for (let i = s.from; i < s.to; i++) {
      const h = marked[i].heading;
      if (h?.ode) ode = h.ode;
      if (h?.kind === 'life') life++;
      if (h) place.set(i, { canon: { segment: k + 1, ...(ode ? { ode } : {}), ...(h.part ? { part: h.part } : {}) }, ...(h.kind === 'life' ? { life } : {}) });
    }
  });
  for (const s of stases) for (let i = s.at; i < s.to; i++) place.set(i, { stasis: s.n });

  // The second half of the Life begins at its rubric, inside an ode.
  const lifeAt = new Set(hits(marked, 'secondLife'));
  const lifeName = marked.find(p => p.heading?.kind === 'life')?.heading.name;

  const items = [];
  let lines = null, tone = null;   // how the lines under the current heading are read
  marked.forEach((p, i) => {
    items.push(...(before.get(i) ?? []));
    if (lifeAt.has(i)) {
      items.push({ section: `${lifeName}, Part II`, kind: 'life', extra: { canon: { segment: segs.indexOf(segOf(i)) + 1 }, life: 2 } });
      lines = 'life';
    }
    if (drop.has(i)) return;
    const h = p.heading;
    if (h?.kind === 'byline') { items.push({ ...p, heading: null, block: { type: 'rubric', speaker: null, text: p.text } }); return; }
    if (h) {
      if (h.kind === 'canonTitle') tone = segOf(i).tone;
      lines = segOf(i) ? (h.kind === 'life' ? 'life' : 'canon') : place.get(i)?.stasis ? 'stanza' : null;
      const sung = !h.plain && ['kontakion', 'apolytikion', 'theotokion'].includes(h.kind);
      items.push({ section: h.name, kind: h.kind, extra: { ...(place.get(i) ?? {}), ...(h.melody ? { melody: h.melody } : {}) },
        mode: sung ? { hymn: true, tone: h.tone } : {} });
      // A canon's title and a stasis head a group of sections, often with
      // nothing under them: the printed heading is their first line.
      if (h.kind === 'canonTitle' || h.kind === 'stasis') items.push({ ...p, heading: null, block: { type: 'rubric', speaker: null, text: p.text } });
      return;
    }
    if (lines === 'canon') items.push({ ...p, block: canonBlock(p, tone) });
    else if (lines === 'life') items.push({ ...p, block: lifeBlock(p) });
    else if (lines === 'stanza') items.push({ ...p, block: stanzaBlock(p) });
    else if (emphasised(p)) items.push({ ...p, block: { type: 'rubric', speaker: null, text: p.text.replace(/\*\*/g, '').trim() } });
    else items.push(p);
  });
  items.push(...(before.get(marked.length) ?? []));
  return { items, dropped, choices, reading: ctx.reading, segs };
}

/**
 * The order file for one evening. opts: { date, year, friday, input }.
 */
function littleComplineOrder(paras, filename, opts = {}) {
  const base = path.basename(filename).replace(/\.rtf$/i, '');
  const v = variantOf(base);
  const ev = littleComplineEvening(v, opts);
  const { paras: eng, notice } = englishOf(paras);
  const marked = withHeadings(eng);
  const { items, dropped, choices, reading, segs } = eveningItems(marked, ev);
  const sections = sectionize(items, { first: OPENING, idPrefix: 'lc' });
  // A heading's melody goes to its first hymn.
  for (const s of sections) {
    if (!s.melody) continue;
    (s.blocks.find(b => b.type === 'hymn') ?? {}).melody = s.melody;
  }
  const source = `Antiochian Online Liturgical Guide, ${path.basename(filename)}`;
  const order = {
    _source: source,
    _notice: notice.length ? notice.join('\n') : null,
    _input: opts.input ?? null,
    jurisdiction: JURISDICTION, service: SERVICE, order: true,
    date: ev.date,
    evening: { kind: ev.kind, ...(ev.friday ? { friday: ev.friday } : {}), ...(ev.day ? { day: ev.day } : {}) },
    title: ev.kind === 'akathist' ? 'Little Compline with the Akathist'
      : ev.kind === 'greatCanon' ? 'Little Compline with the Great Canon' : 'Little Compline with the Canon of Lazarus',
    file: { type: 'littleCompline', family: 'named', bilingual: /(^|[\s_-])Bilingual([\s_-]|$)/i.test(base) },
    canon: { segments: segs.length, tones: segs.map(s => s.tone) },
    stases: [...new Set(sections.map(s => s.stasis).filter(Boolean))],
    scripture: { translation: KJV_LABEL, readings: reading ? [reading] : [] },
    choices, dropped,
    sections: sections.map(s => ({ name: s.name, kind: s.kind,
      ...(s.canon ? { canon: s.canon } : {}), ...(s.stasis ? { stasis: s.stasis } : {}), ...(s.life ? { life: s.life } : {}),
      blocks: s.blocks.map(b => ({ _source: source, ...b })) })),
  };
  const empty = order.sections.find(s => !s.blocks.length);
  if (empty) throw new Error(`"${empty.name}" is empty`);
  return order;
}

// ── The position rules ────────────────────────────────────────────────────────

/** The order's shape by position: a stasis "S<n>", a canon ode "O<n>", each run once. */
function shapeOf(order) {
  const out = [];
  for (const s of order.sections) {
    const tok = s.stasis ? `S${s.stasis}` : s.canon && s.kind === 'ode' ? `O${s.canon.ode}` : null;
    if (tok && out[out.length - 1] !== tok) out.push(tok);
  }
  return out.join(' ');
}

/** The printed shape of each evening (the 5th Friday: the stases and the canon's odes alternating). */
function expectedShape(ev) {
  if (ev.kind === 'akathist') return ev.friday <= 4 ? `O1 O3 O4 O5 O6 O7 O8 O9 S${ev.friday}` : 'S1 O1 O3 S2 O4 O5 O6 S3 O7 O8 O9 S4';
  return 'O1 O2 O3 O4 O5 O6 O7 O8 O9';
}

/** The order's evening, as a file variant (null when it names none). */
function variantOfEvening(ev) {
  if (ev.kind === 'akathist') return [1, 2, 3, 4, 5].includes(ev.friday) ? { kind: 'akathist', fridays: [ev.friday] } : null;
  if (ev.kind === 'greatCanon') return FIFTH_WEEK[ev.day] ? { kind: 'greatCanon', day: ev.day } : null;
  return ev.kind === 'lazarus' ? { kind: 'lazarus' } : null;
}

/**
 * Checks an order file's position rules for its evening (GL-096), by
 * POSITION: the date is the evening's; the stases and the canon's odes stand
 * in the printed order (Friday N of 1-4: the canon, then stasis N alone; the
 * 5th Friday: stasis, odes, stasis …); a stasis has its six stanzas; three
 * canon headings on Friday 5, one elsewhere, each canon's sections in one run
 * from its title; the Life of St Mary (5th week only) in two parts, after Odes
 * Three and Six; Lazarus eve's canon is Lazarus's; the Gospel on Friday 1
 * only, in its section, with its recorded reading; no shared part or psalm.
 * Returns error strings (names and counts only).
 */
function checkLittleCompline(order) {
  const ev = order.evening ?? {};
  const v = variantOfEvening(ev);
  if (!v) return ['no evening (akathist Friday 1-5, greatCanon monday | wednesday | thursday, lazarus)'];
  const errors = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(order.date) || eveningsOf(v, +order.date.slice(0, 4))[0].date !== order.date) {
    errors.push(`${order.date} is not ${describeEvening(ev)}`);
  }
  const secs = order.sections;
  const shape = shapeOf(order);
  const want = expectedShape(ev);
  if (shape !== want) errors.push(`the stases and odes are "${shape}" ("${want}" expected)`);
  // The stases: each heading once, each with its stanzas.
  const heads = secs.filter(s => s.kind === 'stasis').map(s => s.stasis);
  const wantStases = ev.kind !== 'akathist' ? [] : ev.friday <= 4 ? [ev.friday] : [1, 2, 3, 4];
  if (heads.join() !== wantStases.join()) errors.push(`stasis headings ${heads.join(', ') || 'none'} (${wantStases.join(', ') || 'none'} expected)`);
  for (const n of wantStases) {
    const stanzas = secs.filter(s => s.stasis === n && s.kind === 'stanza').length;
    if (stanzas < 6) errors.push(`stasis ${n}: ${stanzas} stanzas (six expected)`);
  }
  // The canon: one run of sections per heading, from its title.
  const canonIdx = secs.map((s, i) => (s.canon ? i : -1)).filter(i => i >= 0);
  const segments = [...new Set(canonIdx.map(i => secs[i].canon.segment))];
  const wantSegments = ev.friday === 5 ? 3 : 1;
  if (segments.length !== wantSegments) errors.push(`${segments.length} canon headings (${wantSegments} expected)`);
  for (const k of segments) {
    const at = canonIdx.filter(i => secs[i].canon.segment === k);
    if (at.some((x, j) => x !== at[0] + j)) errors.push(`canon ${k} is split`);
    if (secs[at[0]].kind !== 'canonTitle') errors.push(`canon ${k} does not begin with its title`);
  }
  const strayOdes = secs.filter(s => !s.canon && s.kind === 'ode').length;
  if (strayOdes) errors.push(`${strayOdes} ode sections outside the canon`);
  const lives = secs.map((s, i) => [s.life, i]).filter(([l]) => l);
  if (ev.kind === 'greatCanon') {
    // (An ode's own heading is the first section of the canon to carry its number.)
    const odeAt = (n) => secs.findIndex(s => s.canon?.ode === n);
    const part = (n) => lives.find(([l]) => l === n)?.[1] ?? -1;
    if (lives.map(([l]) => l).sort().join() !== '1,2') errors.push(`the Life of St Mary: parts ${lives.map(([l]) => l).join(', ') || 'none'} (1, 2 expected)`);
    else {
      if (!(part(1) > odeAt(3) && part(1) < odeAt(4))) errors.push('the Life, Part I, is not between Odes Three and Four');
      if (!(part(2) > odeAt(6) && part(2) < odeAt(7))) errors.push('the Life, Part II, is not between Odes Six and Seven');
    }
  } else if (lives.length) errors.push('the Life of St Mary outside the fifth week');
  if (ev.kind === 'lazarus' && !/\bLazarus\b/i.test(secs[canonIdx[0]]?.name)) errors.push('the canon is not the canon of Lazarus');
  // The Gospel: the first Friday only.
  const kjv = secs.flatMap(s => s.blocks.map(b => ({ s, b }))).filter(({ b }) => b.label === KJV_LABEL);
  const gospelDay = ev.friday === 1;
  const readings = order.scripture?.readings ?? [];
  if (kjv.length !== (gospelDay ? 1 : 0)) errors.push(`${kjv.length} Gospel texts (${gospelDay ? 'one' : 'none'} expected)`);
  else if (gospelDay && kjv[0].s.name !== GOSPEL_SECTION) errors.push('the Gospel text is not in the Compline Gospel section');
  if (readings.length !== (gospelDay ? 1 : 0)) errors.push(`${readings.length} readings recorded (${gospelDay ? 'one' : 'none'} expected)`);
  if (!gospelDay && secs.some(s => s.kind === 'gospel')) errors.push('a Compline Gospel section on an evening with no Gospel');
  if (secs.some(s => s.blocks.some(b => 'part' in b || 'psalm' in b))) errors.push('a shared part or psalm (every block is inline: the Guide prints them)');
  return errors;
}

module.exports = {
  littleComplineOrder, checkLittleCompline, littleComplineEvening, eveningsOf, variantOf, isLittleComplineName, runsFor,
  lentFriday, fifthWeekDay, lazarusEve, shapeOf, expectedShape, classifyLittleHeading, ANCHORS,
  GOSPEL_SECTION, AFTER_KONTAKION, SERVICE,
};
