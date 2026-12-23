'use strict';

// The Antiochian Guide's Vespers files (GL-074): VESP (Great Vespers, Daily
// Vespers, Lenten Sunday Vespers, Great Vespers on a Sunday evening) and the
// Litia/Artoklasia insert (LITART, LITIA). Called by
// scripts/antiochian-convert.js, which reads the file name and the RTF.
//
// The heading map follows projects/antiochian-liturgy/research/
// guide-inventory.md (C.2, C.4 "VESP" and "LITART", C.5) and research/
// other-services.md (sections 1-2). It refuses rather than guesses: an
// unknown heading, or verses that do not count as the inventory says, stop
// the run. Errors name a heading or a part, never the licensed text.
//
// VESP → `<jurisdiction>/vespers/<civil evening>.json`, the file every
// Vespers route reads (GL-072). Its `sections`, by the base's section names:
//   Lord, I Have Cried     the heading's tone; the base's refrain and Psalms
//                          140/141 kept (fixed text: GL-077); then the printed
//                          source labels, Verse N…1 and stichera, the
//                          doxastikon and theotokion
//   Evening Prokeimenon    the prokeimenon and its verses ("(Refrain)")
//   Old Testament Readings only when printed (feast eves)
//   Aposticha              the first sticheron, Verse 1…k and stichera, the
//                          doxastikon and theotokion
//   Troparia               apolytikia and theotokion, in printed order
//   Dismissal              the base's opening exchange kept; the printed
//                          "May …" dismissal (and its patron slot)
// Lenten Sunday Vespers (`vespers: 'lenten'`, GL-098) also places, through
// the file's `placement` (GL-149; the base's Lenten Sunday evening lacks
// them): the Troparia after 'Nunc Dimittis', then
//   Prayer of St. Ephrem   as printed, after the Troparia
// and deletes 'Litany of Fervent Supplication' (an empty list) when the Guide
// printed none. Forgiveness Sunday evening adds, after the Dismissal,
//   Ceremony of Mutual Forgiveness  the rite whole, in printed order: its
//                          rubrics (the rite is done, not sung, so they are
//                          kept as rubric blocks), the theotokion sung
//                          during the exchange, the priest's blessing
// Fixed parts the file also prints (Psalm 103, the litanies, Gladsome Light,
// the Song of Simeon, the Trisagion prayers, the psalms of Lord I have cried)
// go to `fixed`, placed in no section: fixed text is GL-077's, through the
// overlay cascade. The "If your parish will offer the Litia…" rubric becomes
// `litiaPointer`. The departed heirmoi of a Soul Saturday eve go to `unplaced`
// (they sit between the Song of Simeon and the Trisagion prayers, which share
// the base's 'Nunc Dimittis' section, so no section placement reaches them).
//   Trisagion for the Departed  a Soul Saturday eve's memorial at the kollyva
//                          (GL-097): troparia, litany and prayer for the
//                          departed and the dismissal, in printed order. The
//                          base has no such section, so the file's
//                          `placement` (GL-149) puts it where the Guide prints
//                          it: last. Its dismissal is the evening's only one,
//                          so it goes `before` the base Dismissal, and
//                          `Dismissal`, an empty list keyed AFTER it, then
//                          deletes the base's. A file that also prints the
//                          Vespers dismissal before it places it `after` that.
//
// A weekend Eve of the Nativity or Theophany (GL-153: "2 Nativity VESP",
// "2-Theophany VESP" / "… Great VESPERS", "Dec 24 / Jan 05 Bilingual VESP")
// is Great Vespers WITH THE READINGS: no prokeimenon, three series of
// Old Testament lessons (a troparion, its psalm stichoi and Glory … the
// troparion after the first two), then the Epistle and the Gospel. Read only
// for the civil evening of an Eve that falls on a Saturday or Sunday (a
// weekday Eve's evening is the Vesperal Liturgy: calendar/liturgy-day.js
// getLordsFeastEveForm); any other date stops the run. A named file takes
// --date, or --year for that year's Eve. The file then has
//   Evening Prokeimenon    an empty list (deleted: the Guide prints none)
//   Old Testament Readings each lesson (Wisdom, title, Let us attend, the
//                          reference, the KJV's words), the troparion, its
//                          refrain, each stichos then the refrain, Glory and
//                          the troparion whole, in printed order
//   Epistle, Gospel        the lines before, the title, the lines between,
//                          the reference, the KJV's words, the lines after
// placed (GL-149: the base's evening has none of them) after 'Gladsome
// Light', each after the one before, and the Aposticha before 'Nunc
// Dimittis' (the base's Nativity and Theophany Eves render none). Every
// lesson's WORDS are the King James Version's for the printed reference
// (scripts/lib/kjv.js, GL-152), never the Guide's; `scripture` records them.
//
// LITART / LITIA → `<jurisdiction>/litia/<civil evening>.json`. The file holds
// the whole insert in printed order under `sections['Litia and Artoklasia']`;
// its Great Dismissal is kept unplaced. `placement.placed: false` says only
// that the converter places nothing: the Vespers hook does (GL-076,
// server-lib/overlays/jurisdiction-propers.js applyLitiaPropers), replacing
// the render's own 'Litia and Artoklasia' block or inserting it before
// `placement.before` (the Aposticha).
//
// Headers name the NEXT day ("… (served on the evening prior)"), and the
// LITART header's date can be wrong (C.5, 9): the date is the file name's.
//
// Shapes measured on the real 2026 files (GL-074 review, 2026-12-21; see
// projects/antiochian-liturgy/NOTES.md): bilingual files keep English by
// LANGUAGE per table cell (either column; Arabic set in a Latin font is
// recognised) and head their parts in centred bold; an undated feast file
// prints every weekday's prokeimenon and the civil evening's is sung; a
// weekday LIC may print Verse 10 and 9 unsung before its first source label;
// the Paschal stichera follow their verses.

const path = require('path');
const {
  KEYWORDS, normHeading, fuzz, splitTone, englishParagraphs, lineOf, dismissalLine, titleCase,
  NOTICE, NOTICE_TOO, MONTHS, pad, allCaps, kjvText, kjvTags,
} = require('../antiochian-convert')._guide;
const { getLordsFeastEveForm } = require('../../calendar/liturgy-day');
const { LABEL: KJV_LABEL } = require('./kjv');

// THEOTOKOS is listed so that it is never "corrected" to THEOTOKION (two
// edits apart): "APOSTICHA FOR THE NATIVITY OF THE THEOTOKOS" is the Aposticha.
const VESPERS_KEYWORDS = [...KEYWORDS, 'APOSTICHA', 'DOXASTICON', 'THEOTOKION', 'PROKEIMENON',
  'ARTOKLASIA', 'INTERCESSION', 'SUPPLICATION', 'INTRODUCTION', 'APOLYTIKIA', 'THEOTOKOS'];

// ── Headings ──────────────────────────────────────────────────────────────────

/** Fixed parts a Vespers file prints: recorded, never placed (GL-077 owns them). */
const FIXED = [
  [/\bPSALM OF INTRODUCTION\b|^(?:THE )?INTRODUCTORY PSALM\b|^(?:THE )?PSALM 103$/, 'psalm103'],
  [/^(?:THE )?(?:GREAT|PEACE) LITANY$/, 'greatLitany'],
  [/^(?:THE )?LITTLE LITANY$/, 'littleLitany'],
  [/\bBLESSED IS THE MAN\b|\bKATHISMA\b/, 'kathisma'],
  [/^(?:THE )?(?:LITTLE |EVENING |HOLY )?ENTRANCE$/, 'entrance'],
  [/\bGLADSOME LIGHT\b|\bJOYFUL LIGHT\b|\bPHOS HILARON\b/, 'phosHilaron'],
  [/\bFERVENT SUPPLICATION\b|\bAUGMENTED LITANY\b/, 'ferventLitany'],
  [/^(?:THE )?EVENING PRAYER$|\bVOUCHSAFE\b/, 'eveningPrayer'],
  [/^(?:THE )?(?:EVENING )?LITANY OF SUPPLICATION$|^(?:THE )?EVENING LITANY$/, 'supplicationLitany'],
  [/^(?:THE )?PEACE$|\bHEAD-? ?BOWING\b|\bBOWING OF (?:THE )?HEADS\b/, 'peace'],
  [/\bST\.? SIMEON\b|\bNUNC DIMITTIS\b/, 'nuncDimittis'],
  [/^(?:THE )?TRISAGION PRAYERS$/, 'trisagionPrayers'],
  [/\bPRAYER OF ST\.? EPHR(?:E|AI)M\b/, 'ephrem'],
];

/** A Vespers or Litia heading's kind, or null for one this converter does not know. */
function classifyVespers(text) {
  const mel = /\s*\(\s*\*\*\s*(.+?)\s*\*\*\s*\)\s*$/.exec(text);
  const raw = mel ? text.slice(0, mel.index) : text;
  // Misspelt keywords (C.5, 2) are matched fuzzily; the label keeps the
  // heading's own words ("RESURRECTION" is not "RESURRECTIONAL").
  const printed = splitTone(normHeading(raw));
  const { title, tone } = splitTone(fuzz(normHeading(raw), VESPERS_KEYWORDS));
  const bare = title.replace(/"/g, '').trim();
  const k = (kind, extra = {}) => ({ kind, heading: printed.title, tone: tone || printed.tone,
    ...(mel ? { melody: mel[1] } : {}), ...extra });
  let m;
  // Notes for the clergy, never sung; a byline or sub-title only under one.
  if (/^(?:A )?(?:SPECIAL )?NOTES? (?:ON|FOR|ABOUT|REGARDING)\b/.test(bare)) return k('note');
  if (/\b(?:SERMON|HOMILY)\b/.test(bare) || /^NOTES?$|^PRONUNCIATION GUIDE$/.test(bare)) return k('note');
  if (/^AS (?:IS )?DONE\b|^BY (?:FR|FATHER|ST|SAINT|METROPOLITAN|ARCHBISHOP|BISHOP)\b/.test(bare)) return k('subtitle');
  // A Soul Saturday eve: the memorial Trisagion at the kollyva after Vespers,
  // and the departed heirmoi "from the Pannychis" before the Trisagion prayers.
  if (/\bTRISAGION\b/.test(bare) && /\b(?:SOULS?|DEPARTED|MEMORIAL)\b/.test(bare)) return k('memorial', { part: 'opening' });
  if ((m = /^(?:THE )?(TROPARIA|LITANY|PRAYERS?) FOR THE DEPARTED$/.exec(bare))) return k('memorial', { part: m[1].toLowerCase() });
  if (/\b(?:HEIRMOI|IRMOI|CANON)\b/.test(bare) && /\b(?:DEPARTED|SOULS?|PANNYCHIS)\b/.test(bare)) return k('unplaced');
  // Forgiveness Sunday evening: the rite after the dismissal, with the
  // theotokion sung during it (bilingual: one heading for both). GL-098
  // places it after the Dismissal (FORGIVENESS_SECTION).
  if (/\bMUTUAL FORGIVENESS\b/.test(bare)) return k('forgiveness');
  // The Litia and Artoklasia insert.
  if (/\bLITIA PROCESSION\b|\bAT THE LITIA\b/.test(bare)) return k('litiaStichera');
  if (/^(?:THE )?(?:SERVICE OF THE )?LITIA$/.test(bare)) return k('litia');
  if (/^(?:THE )?(?:GREAT )?INTERCESSION$/.test(bare)) return k('intercession');
  if (/\bARTOKLASIA\b|\bBLESSING OF (?:THE )?(?:FIVE )?LOAVES\b/.test(bare)) return k('artoklasia');
  // Paschaltide: "Christ is risen" sung at the opening, with links to its
  // musical settings. Fixed text: recorded, never placed.
  if (/^VARIOUS ARRANGEMENTS OF\b/.test(bare)) return k('fixed', { key: 'paschalOpening' });
  // The variable parts.
  if (/\bLORD,? I HAVE CRIED\b|\bLORD,? I CALL\b/.test(bare)) return k('lordICall');
  if (/^(?:THE )?DOXASTI(?:CON|KON|CA|KA)\b/.test(bare)) return k('doxastikon');
  // "APOLYTIKIA AND THEOTOKION OF THE DAY": the troparia, theotokion included.
  if (/\b(?:APOLYTIKI(?:ON|A)|TROPARI(?:ON|A))\b.*\bTHEOTOKION\b/.test(bare)) {
    return k('apolytikion', { role: /\bRESURRECTIONAL\b/.test(bare) ? 'resurrection' : 'proper' });
  }
  if (/\bTHEOTOKION\b|\bDOGMATIKON\b/.test(bare)) return k('theotokion');
  // Soul Saturday eve: "Alleluia" with the verses for the departed, sung
  // in the prokeimenon's place.
  if (/^ALLELUIA$/.test(bare)) return k('prokeimenon', { alleluia: true });
  if (/\bPROKEIMENON\b/.test(bare)) {
    // "MONDAY PROKEIMENON …": a feast file that can fall on any weekday
    // prints the prokeimenon of each day; the evening's own is sung.
    const day = /^(SUNDAY|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY) PROKEIMENON$/.exec(bare);
    return k('prokeimenon', { great: /\bGREAT PROKEIMENON\b/.test(bare), ...(day ? { day: day[1] } : {}) });
  }
  if (/\bOLD TESTAMENT READINGS?\b|^(?:THE )?READINGS$|\bPAREMIA\b|^(?:THE )?PROPHECIES$/.test(bare)) return k('readings');
  // A weekend Eve of the Nativity or Theophany (GL-153): its lessons in
  // series ("THE FIRST SERIES OF OLD TESTAMENT PASSAGES"), the psalm stichoi
  // sung with the troparion after a series, then the Epistle and the Gospel.
  if (/^(?:THE )?(?:\w+ SERIES OF )?OLD TESTAMENT PASSAGES?$/.test(bare)) return k('readings');
  if (/^STICHOI\b/.test(bare)) return k('stichoi');
  if (/^(?:THE )?EPISTLE(?: READING)?$/.test(bare)) return k('epistle');
  if (/^(?:THE )?(?:HOLY )?GOSPEL(?: READING)?$/.test(bare)) return k('gospel');
  // Lessons from the Acts or the Epistles (St Stephen's eve, an Apostle's).
  if (/\bNEW TESTAMENT READINGS?\b/.test(bare)) return k('readings');
  if (/\bAPOSTICHA\b/.test(bare)) return k('aposticha');
  // Paschaltide: the Paschal stichera are sung at the Aposticha, each after
  // its verse ("Let God arise …").
  if (/^(?:THE )?PASCHAL STICHERA$/.test(bare)) return k('aposticha', { paschal: true });
  for (const [re, key] of FIXED) if (re.test(bare)) return k('fixed', { key });
  if (/\b(?:APOLYTIKION|APOLYTIKIA|TROPARION|TROPARIA)\b/.test(bare)) {
    return k('apolytikion', { role: /\bRESURRECTIONAL\b/.test(bare) ? 'resurrection' : 'proper' });
  }
  if (/^(?:THE )?(?:GREAT )?DISMISSAL$/.test(bare)) return k('dismissal');
  return null;
}

// ── Bilingual files ───────────────────────────────────────────────────────────

/**
 * Arabic set in a font the RTF does not mark as Arabic decodes as Latin-1
 * accented letters ("Ç", "á", "ó"): most of its letters fall in U+00C0-00FF.
 * English carries at most an occasional accent.
 */
function mojibake(text) {
  const letters = text.match(/\p{L}/gu) || [];
  const high = letters.filter(c => c >= '\u00C0' && c <= '\u00FF').length;
  return letters.length > 0 && high / letters.length > 0.4;
}

const isArabic = (p) => p.arabic || mojibake(p.text);

/**
 * A bilingual file sets Arabic and English side by side in table cells, in
 * either column (Vespers: Arabic first; Litia: English first), with Arabic
 * paragraphs between the English ones. Keep the English by its language,
 * not its column: a cell whose lettered paragraphs are mostly Arabic is
 * dropped whole, with its letterless lines (an Arabic column's "(14:10-21)").
 */
function bilingualEnglish(paras) {
  // A cell: a run of paragraphs with the same cell index.
  const cells = [];
  let cur = null;
  for (const p of paras) {
    if (p.cell === null) { cur = null; cells.push({ paras: [p], table: false }); continue; }
    if (!cur || p.cell !== cur.cell) { cur = { cell: p.cell, paras: [], table: true }; cells.push(cur); }
    cur.paras.push(p);
  }
  const out = [];
  for (const c of cells) {
    const lettered = c.paras.filter(p => /\p{L}/u.test(p.text || ''));
    const arabic = lettered.filter(isArabic).length;
    if (c.table && lettered.length && arabic * 2 > lettered.length) continue;
    for (const p of c.paras) if (p.text && !isArabic(p)) out.push({ ...p, cell: null });
  }
  return out;
}

/**
 * Bilingual headings are centred BOLD capitals, not underlined. After the
 * first heading a centred bold mixed-case line is one too when it names a
 * part ("The Litia", "The Artoklasia", "Theotokion from Menaion in Tone
 * Eight"); otherwise it is a title or a source label ("For the Resurrection
 * in Tone Eight").
 */
/** Every lettered run before the first one holding `stop` is bold (and there is one). */
function boldBefore(runs, stop) {
  const before = [];
  for (const r of runs) {
    const at = r.text.indexOf(stop);
    if (/\p{L}/u.test(at < 0 ? r.text : r.text.slice(0, at))) before.push(r);
    if (at >= 0) break;
  }
  return before.length > 0 && before.every(r => r.b);
}

function bilingualHeading(p, seenHeading, classifyHeading = classifyVespers) {
  if (!p.center || p.italic || !/\p{L}/u.test(p.text)) return false;
  if (p.underline || (p.bold && allCaps(p.text))) return true;
  // A melody printed after a heading ("… IN TONE FOUR (**Be quick**)") is in
  // mixed case and need not be bold: judge the words before it.
  if (!seenHeading || !(p.bold || boldBefore(p.runs || [], '('))) return false;
  // "In Tone Five" on its own line: the end of the heading above (merged).
  if (/^IN (?:THE )?(?:\w+ )*TONE\b/i.test(p.text)) return true;
  // A source label ("For …", "Also for …", "From …") is never a heading.
  if (/^(?:Also\s+)?(?:For|From)\s/i.test(p.text)) return false;
  return !!classifyHeading(p.text);
}

// ── Lines ─────────────────────────────────────────────────────────────────────

const REPEAT_TIMES = { twice: 2, thrice: 3, 'three times': 3 };
const times = (it) => REPEAT_TIMES[it.repeat] || 1;

/**
 * A speaker's line with rubrics printed after it: "Lord, have mercy. (thrice)
 * (use this response until noted below)" → { text, repeat: 'thrice', note }.
 * The rubric is kept, out of the sung text.
 */
function peel(text) {
  let t = text, repeat = null;
  const notes = [];
  let m;
  // Only the Guide's rubric forms: a parenthesis can also be spoken ("(and
  // for his servants, NN., who are offering these loaves)").
  while ((m = /\s*\(([^()]*)\)\.?\s*$/.exec(t)) && m.index > 0) {
    const inner = m[1].trim();
    if (!repeat && /^(?:once|twice|thrice|three times|forty times|\d+ times|\w+ times)$/i.test(inner)) repeat = inner.toLowerCase();
    else if (/^(?:use this response\b|for each (?:petition|part)\b|the clergy and people\b|no prostration|prostrations?$|with prostrations?$)/i.test(inner)) notes.unshift(inner);
    else break;
    t = t.slice(0, m.index);
  }
  return { text: t.trim(), ...(repeat ? { repeat } : {}), ...(notes.length ? { note: notes.join('; ') } : {}) };
}

/** "words (twice)" → ["words", "twice"]. */
function inlineRepeat(text) {
  const m = /\s*\(\s*(once|twice|thrice|three times)\s*\)\.?\s*$/i.exec(text);
  return m ? [text.slice(0, m.index).trim(), m[1].toLowerCase()] : [text, null];
}

// A source sub-label: "For the Resurrection from the Octoechos in Tone Three",
// "For St. X in Tone Eight (** melody **)" (C.4 VESP).
// "Also for St. X in Tone Two": the second source's label, the same way.
const SOURCE_LABEL = /^((?:Also\s+)?(?:For|From)\s.+?\bTone\s+\w+)\.?\s*(?:\(\s*\*\*\s*(.+?)\s*\*\*\s*\))?\s*$/i;

/** An instruction: kept out of the text; the Litia pointer and the patron slot are read. */
function instruction(g, line, d, ctx) {
  const items = g ? g.items : null;
  const last = items && items[items.length - 1];
  if (last) last.closed = true;
  if (!ctx.litiaFile && !ctx.orthros && /\bLiti[ay]\b/i.test(line.text)) {
    d.litiaPointer = { after: g ? g.at : null, at: d.groups.length - 1 };
  }
  // The rite of forgiveness is done, not sung: its rubrics ARE the rite (the
  // exchange, when it ends), so they stay in it, in printed order (GL-098).
  if (g?.part === 'forgiveness') { items.push({ type: 'rubric', text: line.text }); return; }
  if (g && g.part === 'troparia' && line.patron) {
    if (line.doNot) d.patronTroparion = false;
    else { d.patronTroparion = true; items.push({ type: 'patron', text: line.text }); }
    return;
  }
  d.instructions.push({ after: g ? g.at : 'first heading', text: line.text });
}

const DOXOLOGY_LINE = new RegExp('^(?:Glory to the Father,? and to the Son,? and to the Holy Spirit[.;,]?'
  + '(?:\\s*(?:now and ever|both now and ever),? and unto ages of ages\\.? Amen\\.?)?'
  + '|(?:Both )?now and ever,? and unto ages of ages\\.? Amen\\.?)$', 'i');

/** Stichera and troparia: source labels, melodies, verses, hymns, Glory / Both now. */
function sticheraLine(g, p, line, d, ctx) {
  const items = g.items;
  const last = items[items.length - 1];
  // A centred "For …" / "From …" line is a source label even without its tone.
  const lm = !p.italic && (SOURCE_LABEL.exec(p.text)
    || (p.center && /^(?:Also\s+)?(?:For|From)\s/i.test(p.text) && /^(.+?)\s*(?:\(\s*\*\*\s*(.+?)\s*\*\*\s*\))?\s*$/.exec(p.text)));
  if (lm) {
    const tone = splitTone(normHeading(lm[1])).tone;
    g.cur = { label: lm[1], tone, melody: lm[2] || null };
    if (last) last.closed = true;
    items.push({ type: 'source' });   // where a source's stichera begin (checkStichera)
    return;
  }
  // A centred line naming a tone ("Theotokion in Tone Four", "In Tone One",
  // a melody after it or not): the next hymn's label, never hymn text.
  if (p.center && !p.italic) {
    const mel = /\s*\(\s*\*\*\s*(.+?)\s*\*\*\s*\)\s*$/.exec(p.text);
    const words = mel ? p.text.slice(0, mel.index) : p.text;
    const st = splitTone(normHeading(`X ${words}`));
    if (st.tone) {
      const own = st.title.replace(/^X\s*/, '');
      g.cur = { label: own ? words.trim() : null, tone: st.tone, melody: mel ? mel[1] : null };
      if (last) last.closed = true;
      return;
    }
  }
  // Under a plural heading, "TONE THREE *melody*" starts the next hymn's tone.
  const tm = !p.italic && /^TONE\s+([A-Z]+|\d)\b\s*(?:\(?\s*\*+\s*(.+?)\s*\*+\s*\)?)?\s*$/.exec(p.text);
  if (tm) {
    const tone = splitTone(`X IN TONE ${tm[1]}`).tone;
    if (tone) {
      g.cur = { label: null, tone, melody: tm[2] || null };
      if (last) last.closed = true;
      return;
    }
  }
  // Psalm lines printed before the first verse: Lord I have cried's (until
  // the first source label), or a group that says so (the Orthros Praises).
  const psalmZone = !items.some(i => i.type === 'verse')
    && ((g.kind === 'lordICall' && !g.cur) || !!g.psalmsBeforeVerses);
  switch (line.kind) {
    case 'melody':
      if (g.cur) g.cur.melody = line.text; else g.melody = line.text;
      return;
    case 'verse':
      if (last) last.closed = true;
      items.push({ type: 'verse', n: line.n, text: line.text });
      return;
    case 'doxology':
      if (last) last.closed = true;
      items.push({ type: 'doxology', text: line.text });
      return;
    case 'repeat':
      if (last) last.repeat = line.text; else instruction(g, { text: p.text }, d, ctx);
      return;
    case 'speaker':
      if (psalmZone) { items.push({ type: 'psalm', speaker: line.speaker, text: line.text }); return; }
      if (last) last.closed = true;
      items.push({ type: 'speaker', speaker: line.speaker, ...peel(line.text) });
      return;
    case 'instruction': instruction(g, line, d, ctx); return;
    case 'text':
    case 'label': {
      const { text, repeat: rep = null, note = null } = peel(line.text);
      if (psalmZone) { items.push({ type: 'psalm', text }); return; }
      // "(For the After-feast) Both now and ever …": the next hymn's source
      // label and the doxology on one line. Never the hymn above's last line.
      const labelled = /^\(\s*((?:Also\s+)?(?:For|From)\s[^()]*?)\s*\)\s*(.+)$/i.exec(line.text);
      if (labelled && DOXOLOGY_LINE.test(labelled[2])) {
        if (last) last.closed = true;
        g.cur = { label: labelled[1], tone: null, melody: null };
        items.push({ type: 'doxology', text: labelled[2] });
        return;
      }
      // "Glory …" / "Both now …" set upright (some bilingual files): the
      // whole line is the doxology, never a hymn's first line.
      if (DOXOLOGY_LINE.test(line.text)) {
        if (last) last.closed = true;
        items.push({ type: 'doxology', text: line.text });
        return;
      }
      // Under a plural heading ("LENTEN TROPARIA") each paragraph is its own hymn.
      if (last && last.type === 'hymn' && !last.closed && !g.plural) {
        last.text += '\n' + text;
        if (rep) last.repeat = rep;
        if (note) last.note = note;
        return;
      }
      const src = g.cur || {};
      items.push({ type: 'hymn', text, ...(rep ? { repeat: rep } : {}), ...(note ? { note } : {}),
        ...(src.label ? { label: src.label } : {}), ...(src.tone ? { tone: src.tone } : {}),
        ...(src.melody ? { melody: src.melody } : {}) });
      return;
    }
    default: throw new Error(`no reader for a ${line.kind} line under "${normHeading(g.at)}"`);
  }
}

/** Two printings of one line: the same words, whatever the spacing, case or closing stop. */
const sameWords = (a, b) => {
  const n = (t) => t.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').replace(/[\s.,;:!]+$/, '').trim();
  return n(a) === n(b);
};

/** The prokeimenon: its refrain (italic, "(twice)"/"(thrice)"), then verses ending "(Refrain)". */
function prokLine(g, p, line, d, ctx) {
  const items = g.items;
  const last = items[items.length - 1];
  const refrainAgain = () => {
    if (!g.refrain) throw new Error(`a refrain before the prokeimenon under "${normHeading(g.at)}"`);
    items.push({ type: 'refrain' });
  };
  switch (line.kind) {
    case 'verse': {
      const after = /\s*\(\s*Refrain\s*\)\.?$/i;
      items.push({ type: 'verse', n: line.n, text: line.text.replace(after, '') });
      if (after.test(line.text)) refrainAgain();
      return;
    }
    case 'refrain':
      if (!line.text) { refrainAgain(); return; }
      if (g.refrain) { refrainAgain(); return; }
      break;   // "Refrain: words" as the first line: the prokeimenon itself
    case 'speaker':
      // "Choir: words (ONCE)" before any refrain: the choir sings the
      // prokeimenon itself (the deacon's announcement is the base's).
      if (!g.refrain && ['choir', 'people'].includes(line.speaker)) break;
      // "Choir: words" again after a verse: the refrain sung again.
      if (g.refrain && ['choir', 'people'].includes(line.speaker) && inlineRepeat(line.text)[0] === g.refrain) {
        items.push({ type: 'refrain' });
        return;
      }
      items.push({ type: 'speaker', speaker: line.speaker, text: line.text });
      return;
    case 'repeat':
      if (last) last.repeat = line.text; else instruction(g, { text: p.text }, d, ctx);
      return;
    case 'instruction':
      // A parenthesised note or a rubric ending in ":" is never the refrain.
      if (g.refrain || /^\(.*\)$/.test(line.text) || /:\s*$/.test(line.text)) { instruction(g, line, d, ctx); return; }
      break;
    case 'text':
      if (!g.refrain) break;
      // The refrain printed again, plain, after its verse (an Orthros
      // prokeimenon: refrain "(twice)", "Stichos: …", the refrain): the
      // same words, its repeat marker aside. Any other line still stops.
      if (sameWords(inlineRepeat(line.text)[0], g.refrain)) { items.push({ type: 'refrain' }); return; }
    // falls through: a second unlabelled line after the refrain is not a shape we know
    default:
      throw new Error(`the prokeimenon: a line that is neither its refrain nor a verse under "${normHeading(g.at)}"`);
  }
  const [text, rep] = inlineRepeat(line.text);
  g.refrain = text;
  items.push({ type: 'prok', text, ...(rep ? { repeat: rep } : {}) });
}

const ORDINAL = '(?:First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|\\d+(?:st|nd|rd|th))';

/** The Old Testament readings: "The First Reading", "Reader: The reading from … (ref)", the body. */
function readingsLine(g, p, line, d, ctx) {
  const t = p.text;
  if (!p.italic && new RegExp(`^(?:The )?${ORDINAL} (?:Readings?|Lesson|Prophecy|Passage)\\s*[.:]?$`, 'i').test(t)) {
    g.readings.push({ label: t, before: g.pending.splice(0), title: null, after: [], lines: [] });
    return;
  }
  let r = g.readings[g.readings.length - 1];
  // A title split over two bold lines: "The reading from …" / "(ref)".
  if (r && r.title && !r.lines.length && !r.after.length && p.bold && !p.italic && !/\)\s*\.?$/.test(r.title)) {
    r.title += ' ' + t;
    return;
  }
  // The reference printed on its own line under the title: "(Exodus 12:51 …)".
  if (r && r.title && !r.lines.length && !r.after.length && /^\(.*\)\.?$/.test(t) && !/\)\s*\.?$/.test(r.title)) {
    r.title = `${r.title.replace(/\.$/, '')} ${t}`;
    return;
  }
  if (line.kind === 'instruction') { instruction(g, line, d, ctx); return; }
  // Lenten weekday Vespers: a prokeimenon before each reading.
  if (line.kind === 'speaker' && /\bprokeimenon\b/i.test(line.text)) {
    throw new Error('the Old Testament readings: a prokeimenon among the readings (Lenten weekday Vespers): this shape is not built');
  }
  const titleText = line.kind === 'speaker' && line.speaker === 'reader' ? line.text : (line.kind === 'text' ? t : null);
  if (titleText && /^(?:The )?reading (?:is )?from /i.test(titleText)) {
    if (!r || r.title) {   // a reading printed with no "The First Reading" over it
      r = { label: null, before: g.pending.splice(0), title: null, after: [], lines: [] };
      g.readings.push(r);
    }
    r.title = titleText;
    return;
  }
  // "Wisdom!" before the only reading, printed with no "The First Reading".
  if (!r && line.kind === 'speaker' && line.speaker !== 'reader') {
    g.pending.push({ speaker: line.speaker, text: line.text });
    return;
  }
  if (!r) throw new Error('the Old Testament readings: a line before the first reading');
  if (line.kind === 'speaker' && line.speaker !== 'reader') {
    const item = { speaker: line.speaker, text: line.text };
    if (!r.title) r.before.push(item);
    else if (!r.lines.length) r.after.push(item);
    else g.pending.push(item);   // "Wisdom!" for the NEXT reading, printed before its label
    return;
  }
  if (!r.title) throw new Error(`the Old Testament readings: a line before "The reading from" in ${r.label || 'a reading'}`);
  r.lines.push(line.kind === 'speaker' ? line.text : t);
}

// ── A weekend Eve's lessons (GL-153) ─────────────────────────────────────────
//
// Great Vespers with the readings, on a Saturday or Sunday Eve of the
// Nativity or Theophany: after a series of lessons, the troparion with its
// refrain, the psalm stichoi (each followed by the refrain), and Glory … the
// troparion whole; after the last series, the Epistle and the Gospel.

/** The troparion among the lessons: the choir's troparion, its refrain, Glory and the troparion again. */
function eveTroparionLine(g, p, line, d, ctx) {
  const items = g.items;
  const refrain = (text) => {
    if (!text) throw new Error(`a refrain with no words under "${normHeading(g.at)}"`);
    g.refrain = text;
    items.push({ type: 'refrain', text });
  };
  // "(Refrain) …words": the refrain, printed after the troparion.
  const paren = /^\(\s*Refrain\s*\)\s*(.+)$/i.exec(p.text);
  if (paren) { refrain(paren[1].trim()); return; }
  switch (line.kind) {
    case 'speaker':
      if (!['choir', 'people'].includes(line.speaker)) throw new Error(`the ${line.speaker}'s line under "${normHeading(g.at)}": this shape is not built`);
      items.push({ type: 'hymn', text: line.text });
      return;
    case 'refrain': refrain(line.text); return;
    case 'doxology': items.push({ type: 'doxology', text: line.text }); return;
    case 'instruction': instruction(g, line, d, ctx); return;
    case 'text': items.push({ type: 'hymn', text: line.text }); return;
    default: throw new Error(`no reader for a ${line.kind} line under "${normHeading(g.at)}"`);
  }
}

/** The psalm stichoi: "+ verse (Refrain)", the refrain sung after each verse so marked. */
function stichoiLine(g, p, line, d, ctx) {
  if (line.kind === 'instruction' && !/^\+/.test(p.text)) { instruction(g, line, d, ctx); return; }
  const m = /^\+\s*(.+)$/.exec(p.text) || (line.kind === 'verse' ? [null, line.text] : null);
  if (!m) throw new Error(`the stichoi: a line that is not a "+" verse under "${normHeading(g.at)}"`);
  const after = /\s*\(\s*Refrain\s*\)\.?$/i;
  g.items.push({ type: 'verse', text: m[1].replace(after, '').trim(), refrain: after.test(m[1]) });
}

/**
 * The Epistle or the Gospel at Vespers: the lines before the title ("Let us
 * attend", the prokeimenon, "Wisdom"), the title and its reference, the lines
 * between it and the lesson ("Glory to Thee, O Lord", "Let us attend"), the
 * lesson (its WORDS are never kept: the KJV's are read for the reference,
 * GL-152), and the lines after it ("Peace be to thee", "Alleluia").
 */
function eveLessonLine(g, p, line, d, ctx) {
  const t = p.text;
  const said = (speaker, text) => ({ speaker, text });
  if (!g.title) {
    // The title, by its speaker; printed with none, the reader's (Epistle) or the priest's (Gospel).
    if ((line.kind === 'speaker' || line.kind === 'text') && /^(?:The )?reading (?:is )?from /i.test(line.text)) {
      g.title = line.text;
      g.titleSpeaker = line.speaker || (g.kind === 'epistle' ? 'reader' : 'priest');
      return;
    }
    if (line.kind === 'speaker') { g.before.push(said(line.speaker, line.text)); return; }
    if (line.kind === 'instruction') { instruction(g, line, d, ctx); return; }
    throw new Error(`${g.kind === 'epistle' ? 'the Epistle' : 'the Gospel'}: a line before "The reading from" that is not a speaker's`);
  }
  // The reference printed on its own line under the title.
  if (!g.lesson && !g.after.length && /^\(.*\)\.?$/.test(t) && !/\)\s*\.?$/.test(g.title)) {
    g.title = `${g.title.replace(/\.$/, '')} ${t}`;
    return;
  }
  if (line.kind === 'instruction') { instruction(g, line, d, ctx); return; }
  if (!g.lesson) {
    // The lesson is the title's speaker's next line (or an unlabelled one).
    if (line.kind === 'speaker' && line.speaker !== g.titleSpeaker) { g.after.push(said(line.speaker, line.text)); return; }
    if (line.kind === 'speaker' || line.kind === 'text') { g.lesson = { speaker: line.kind === 'speaker' ? line.speaker : g.titleSpeaker, paragraphs: 1 }; return; }
  } else {
    if (line.kind === 'speaker') { g.end.push(said(line.speaker, line.text)); return; }
    // A lesson printed in several paragraphs; never after the answer to it.
    if (line.kind === 'text' && !g.end.length) { g.lesson.paragraphs++; return; }
  }
  throw new Error(`${g.kind === 'epistle' ? 'the Epistle' : 'the Gospel'}: a ${line.kind} line where no such line belongs`);
}

/** Litanies, prayers, the Litia and Artoklasia: one item per paragraph, speakers carried on. */
function serviceLine(g, p, line, d, ctx) {
  const items = g.items;
  const last = items[items.length - 1];
  // "Arabic (slow, chant) // English (slow, chant)": links to musical
  // settings under "Various arrangements of …", never sung text.
  if (p.center && line.kind === 'text' && /\s\/\/\s/.test(p.text)) {
    d.instructions.push({ after: g.at, text: p.text, links: true });
    return;
  }
  switch (line.kind) {
    case 'speaker': items.push({ type: 'speaker', speaker: line.speaker, ...peel(line.text) }); return;
    case 'doxology': items.push({ type: 'doxology', text: line.text }); return;
    case 'verse': items.push({ type: 'verse', n: line.n, text: line.text }); return;
    case 'repeat':
      if (last) last.repeat = line.text; else instruction(g, { text: p.text }, d, ctx);
      return;
    case 'melody': g.melody = line.text; return;
    case 'instruction': instruction(g, line, d, ctx); return;
    default: {
      // A petition printed without its speaker keeps the last speaker who is
      // not the choir ("Again we pray …" after "Deacon: …" and "Choir: …").
      const lead = [...items].reverse().find(i => i.type === 'speaker' && !['choir', 'people'].includes(i.speaker));
      if (last && last.type === 'speaker') items.push({ type: 'speaker', speaker: (lead || last).speaker, text: p.text });
      else items.push({ type: 'hymn', text: p.text });
    }
  }
}

function noteLine(g, p) { g.items.push({ type: 'hymn', text: p.text }); }

// ── Parse ─────────────────────────────────────────────────────────────────────

const STICHERA = new Set(['lordICall', 'doxastikon', 'theotokion', 'aposticha', 'apolytikion', 'litiaStichera']);
const SERVICE = new Set(['fixed', 'litia', 'intercession', 'artoklasia', 'memorial', 'unplaced', 'forgiveness']);
const ONCE = new Set(['lordICall', 'prokeimenon', 'readings', 'dismissal', 'litia', 'artoklasia', 'forgiveness',
  'epistle', 'gospel']);
/** A weekend Eve's lessons (GL-153): the series, and the hymns sung between them. */
const EVE_ZONE = new Set(['readings', 'eveTroparion', 'stichoi']);
const EVE_LINES = { eveTroparion: eveTroparionLine, stichoi: stichoiLine, epistle: eveLessonLine, gospel: eveLessonLine };
/** What a group of these kinds collects, besides its items. */
const lessonState = () => ({ before: [], title: null, titleSpeaker: null, after: [], lesson: null, end: [] });
const GROUP_STATE = { readings: () => ({ readings: [], pending: [] }), epistle: lessonState, gospel: lessonState };
const LITIA_KINDS = new Set(['litiaStichera', 'litia', 'intercession', 'artoklasia']);
/** Forgiveness Sunday evening's rite of mutual forgiveness, placed after the
 *  Dismissal (GL-098). */
const FORGIVENESS_SECTION = 'Ceremony of Mutual Forgiveness';
/** Lenten Sunday Vespers: St Ephrem's prayer, placed after the troparia (GL-098). */
const EPHREM_SECTION = 'Prayer of St. Ephrem';
/** A Soul Saturday eve's memorial Trisagion, placed after the Vespers (GL-097). */
const MEMORIAL_SECTION = 'Trisagion for the Departed';

/**
 * Splits a Vespers or Litia file into header, groups, instructions, notice.
 * The Presanctified files (GL-094, scripts/lib/antiochian-presanctified.js)
 * are Lenten Vespers with readings, and read through this parser with:
 *   ctx.classify  their own heading map (falls back to classifyVespers)
 *   ctx.header    their own title-block check (instead of vespersHeader)
 *   ctx.lines     { <group kind>: reader } for kinds this parser has no reader
 *                 for, or reads another way (the Lenten readings)
 * With none of them set it is the Vespers parser, unchanged.
 */
function parseVespers(paras, ctx) {
  const d = { header: [], groups: [], instructions: [], notice: [], litiaPointer: null, patronTroparion: null };
  let g = null, part = null, inNotice = false, memorial = false;
  const seen = new Set();
  const classifyHeading = ctx.classify || classifyVespers;

  const english = ctx.bilingual
    ? englishParagraphs(bilingualEnglish(paras), classifyHeading,
      (p, seenHeading) => bilingualHeading(p, seenHeading, classifyHeading))
    : englishParagraphs(paras, classifyHeading);
  for (const p of english) {
    const t = p.text;
    if (p.heading) {
      // The title block says which kind of file this is: check it before
      // reading any heading, so a wrong file stops on its title.
      if (!g && !d.groups.length) (ctx.header || vespersHeader)(d.header, ctx.litiaFile);
      let c = classifyHeading(t);
      // "In Tone Six" after a hymn (not merged into the heading above): the
      // tone of the next hymn under the same heading.
      const toneOnly = !c && g && STICHERA.has(g.kind) && splitTone(normHeading(`X ${t}`));
      if (toneOnly && toneOnly.tone && toneOnly.title === 'X') {
        g.cur = { label: null, tone: toneOnly.tone, melody: null };
        const last = g.items[g.items.length - 1];
        if (last) last.closed = true;
        continue;
      }
      // A source label set like a heading ("For the Apostles in Tone Three",
      // underlined) under a hymn heading: the label, as when it is plain.
      if (!c && g && STICHERA.has(g.kind) && /^(?:Also\s+)?(?:For|From)\s/i.test(t)) {
        sticheraLine(g, { ...p, center: true, underline: false }, lineOf(p), d, { ...ctx });
        continue;
      }
      if (!c) throw new Error(`unknown heading "${normHeading(t)}"`);
      // Among the lessons (GL-153), "TROPARION IN TONE SIX" is the troparion
      // sung between two series, not the evening's troparia; the stichoi
      // follow it, and the next series continues the lessons.
      const zone = g && EVE_ZONE.has(g.kind) ? g.kind : null;
      if (zone && /^TROPARION\b/.test(c.heading)) c = { ...c, kind: 'eveTroparion' };
      if (c.kind === 'stichoi' && zone !== 'eveTroparion') {
        throw new Error(`"${normHeading(t)}" not after a troparion among the lessons: this shape is not built`);
      }
      const nextSeries = c.kind === 'readings' && zone === 'eveTroparion';
      if (c.kind === 'subtitle') {
        if (!g || g.kind !== 'note') throw new Error(`unknown heading "${normHeading(t)}"`);
        g.items.push({ type: 'hymn', text: t });
        continue;
      }
      if (ctx.litiaFile) {
        if (!LITIA_KINDS.has(c.kind) && !['doxastikon', 'theotokion', 'apolytikion', 'fixed', 'dismissal', 'note'].includes(c.kind)) {
          throw new Error(`"${normHeading(t)}" in a Litia file: this shape is not built`);
        }
      } else if (LITIA_KINDS.has(c.kind)) {
        throw new Error(`"${normHeading(t)}" inside a Vespers file: the Litia comes in its own LITART file; this shape is not built`);
      }
      if ((c.kind === 'memorial' || c.kind === 'unplaced') && !ctx.litiaFile && !seen.has('aposticha')) {
        throw new Error(`"${normHeading(t)}" before the Aposticha: this shape is not built`);
      }
      // The rite of forgiveness is placed after the Dismissal (GL-098): it
      // must be printed there.
      if (c.kind === 'forgiveness' && !seen.has('dismissal')) {
        throw new Error(`"${normHeading(t)}" before the dismissal: this shape is not built`);
      }
      // After the memorial Trisagion has begun, its dismissal is the memorial's.
      if (c.kind === 'dismissal' && memorial) {
        c = { ...c, kind: 'memorial', part: 'dismissal' };
        d.memorialDismissal = true;
      }
      if (c.kind === 'memorial') memorial = true;
      // A weekday's prokeimenon is once per day; the set of them stands for one.
      const onceKey = c.kind === 'prokeimenon' && c.day ? `prokeimenon ${c.day}` : c.kind;
      if (c.kind === 'prokeimenon' && seen.has(c.day ? 'prokeimenon' : 'prokeimenon-day')) {
        throw new Error('a prokeimenon for a weekday and one for no day: this shape is not built');
      }
      if (ONCE.has(c.kind) && seen.has(onceKey) && !nextSeries) throw new Error(`a second ${onceKey}: this shape is not built`);
      seen.add(onceKey);
      if (c.kind === 'prokeimenon') seen.add(c.day ? 'prokeimenon-day' : 'prokeimenon');
      // Which sung part a Glory / Both now heading belongs to.
      if (ctx.litiaFile) part = 'litia';
      else if (c.kind === 'lordICall') part = 'lic';
      else if (c.kind === 'aposticha') part = 'aposticha';
      else if (c.kind === 'apolytikion') part = 'troparia';
      else if (c.kind === 'unplaced') part = 'unplaced';
      else if (c.kind === 'forgiveness') part = 'forgiveness';
      else if (c.kind === 'doxastikon' || c.kind === 'theotokion') {
        if (!part) throw new Error(`"${normHeading(t)}" outside Lord I have cried, the Aposticha and the troparia: this shape is not built`);
      } else part = null;
      inNotice = false;
      g = { ...c, part, items: [], melody: c.melody || null, at: t, cur: null,
        plural: /\b(?:TROPARIA|APOLYTIKIA)\b/.test(c.heading) };
      if (GROUP_STATE[c.kind]) Object.assign(g, GROUP_STATE[c.kind]());
      d.groups.push(g);
      continue;
    }
    if ((NOTICE.test(t) && NOTICE_TOO.test(t)) || /^Portions of the .*Copyright/.test(t)
      || /^These texts have been prepared by the Department of Liturgics\b/i.test(t)) inNotice = true;
    if (inNotice) { d.notice.push(t); continue; }

    const line = lineOf(p);
    if (!g) {
      // The title block is centred; "(served on the evening prior)" belongs to it.
      if (p.center && !p.italic && !p.list) d.header.push(t);
      else instruction(null, { ...line, text: t }, d, ctx);
      continue;
    }
    if (ctx.lines && ctx.lines[g.kind]) ctx.lines[g.kind](g, p, line, d, ctx);
    else if (EVE_LINES[g.kind]) EVE_LINES[g.kind](g, p, line, d, ctx);
    else if (STICHERA.has(g.kind)) sticheraLine(g, p, line, d, ctx);
    else if (g.kind === 'prokeimenon') prokLine(g, p, line, d, ctx);
    else if (g.kind === 'readings') readingsLine(g, p, line, d, ctx);
    else if (g.kind === 'dismissal') dismissalLine(g, p, line, d);
    else if (SERVICE.has(g.kind)) serviceLine(g, p, line, d, ctx);
    else if (g.kind === 'note') noteLine(g, p);
    else throw new Error(`no reader for "${g.kind}"`);
  }
  return d;
}

// ── Header ────────────────────────────────────────────────────────────────────

const dayAfter = (date) => {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
};

function vespersHeader(lines, litiaFile) {
  let clean = lines.map(l => l.replace(/\*\*/g, '').trim()).filter(Boolean);
  if (!clean.length) throw new Error('no title block');
  // A feast file's title block can open with the bare day ("December 24"),
  // the title on the line after it.
  const bareDay = /^([A-Za-z]+) (\d{1,2})$/.exec(clean[0]);
  if (bareDay && MONTHS[bareDay[1].toLowerCase()] && clean.length > 1) clean = clean.slice(1);
  const first = clean[0];
  if (litiaFile) {
    if (!/\bLiti[ay]\b/i.test(first)) throw new Error('no "Litia and Artoklasia" title: is this a LITART file?');
  } else {
    if (/\bVesperal\b/i.test(first) || /Liturgy/i.test(first)) throw new Error('a Vesperal Liturgy file: not built');
    if (!/\bVespers\b/i.test(first)) throw new Error('no "Vespers" title: is this a VESP file?');
  }
  const info = { kind: null, headerDate: null, servedEvening: false, tone: null, title: null, commemorations: [] };
  if (!litiaFile) {
    info.kind = /^Daily\b/i.test(first) ? 'daily' : /\bLenten\b/i.test(first) ? 'lenten'
      : /^Great\b/i.test(first) ? 'great' : 'vespers';
  }
  let rest = clean.slice(1);
  // The date: on the title line, or on the next when the title is "Great Vespers of".
  const dated = [first, rest[0] || ''].map(l => /\b([A-Za-z]+) (\d{1,2}),? (\d{4})/.exec(l));
  const m = dated[0] || dated[1];
  if (m && MONTHS[m[1].toLowerCase()]) info.headerDate = `${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(+m[2])}`;
  if (!dated[0] && dated[1]) rest = rest.slice(1);
  const evening = rest.findIndex(l => /served on the evening (?:prior|before)/i.test(l));
  if (evening >= 0 || /served on the evening (?:prior|before)/i.test(first)) info.servedEvening = true;
  rest = rest.filter((_, i) => i !== evening);
  const toneAt = [first, ...rest].findIndex(l => /\bTone (\d)\b/i.test(l));
  if (toneAt >= 0) {
    info.tone = +/\bTone (\d)\b/i.exec([first, ...rest][toneAt])[1];
    if (toneAt > 0 && /^Tone \d\b/i.test(rest[toneAt - 1])) rest = rest.filter((_, i) => i !== toneAt - 1);
  }
  info.title = rest[0] || null;
  info.commemorations = rest.slice(1);
  return info;
}

// ── Checks ────────────────────────────────────────────────────────────────────

const need = (ok, what) => { if (!ok) throw new Error(`missing: ${what}`); };

/**
 * The verses and stichera count as the inventory says (C.2): Lord I have
 * cried counts DOWN to Verse 1 and sings one sticheron per verse from the
 * first printed (10, 8 or 6); the Aposticha sings one sticheron, then counts
 * UP. A sticheron marked "(twice)" covers the verse after it. Glory / Both
 * now and what follows are not counted.
 */
function checkStichera(items, what, down, { paschal = false } = {}) {
  const end = (() => {
    const lastVerse = items.map(i => i.type).lastIndexOf('verse');
    const dox = items.findIndex((i, k) => k > lastVerse && i.type === 'doxology');
    return dox >= 0 ? dox : items.length;
  })();
  const span = items.slice(0, end);
  const all = span.map((it, i) => (it.type === 'verse' ? i : -1)).filter(i => i >= 0);
  need(all.length, `${what}: its verses`);
  const allNs = all.map(i => span[i].n);
  let vs = all;
  if (down) {
    if (allNs.some(n => n == null)) throw new Error(`${what}: an unnumbered verse`);
    allNs.forEach((n, i) => { if (i && n >= allNs[i - 1]) throw new Error(`${what}: verse ${n} after verse ${allNs[i - 1]}`); });
    // On a day of 8 or 6 stichera the Guide may print Verse 10 (and 9) with
    // no sticheron: the psalm is sung through them, and the stichera start
    // at the first verse that has one.
    const firstSung = all.findIndex((at, k) => span.slice(at + 1, k + 1 < all.length ? all[k + 1] : span.length)
      .some(i => i.type === 'hymn'));
    // …but only before the first source label: a verse printed under a
    // label is sung to a sticheron, so a missing one is an error, not a skip.
    const source = span.findIndex(i => i.type === 'source');
    const unsung = firstSung > 0 ? all.slice(0, firstSung) : [];
    const afterLabel = unsung.find(at => source >= 0 && at > source);
    if (afterLabel !== undefined) throw new Error(`${what}: verse ${span[afterLabel].n} has no sticheron after it`);
    if (firstSung > 0) vs = all.slice(firstSung);
  }
  const ns = vs.map(i => span[i].n);
  if (down) {
    if (ns[ns.length - 1] !== 1) throw new Error(`${what}: the verses end at ${ns[ns.length - 1]}, not 1`);
  } else if (ns.every(n => n != null)) {
    ns.forEach((n, i) => { if (n !== i + 1) throw new Error(`${what}: verse ${n} where verse ${i + 1} belongs`); });
  }
  let slots = 0, carry = 0;
  if (paschal) {
    // Each Paschal sticheron follows its verse: none before Verse 1.
    if (span.slice(0, vs[0]).some(i => i.type === 'hymn')) throw new Error(`${what}: a sticheron before the first verse`);
  } else if (!down) {
    const first = span.slice(0, vs[0]).filter(i => i.type === 'hymn');
    if (!first.length) throw new Error(`${what}: no sticheron before the first verse`);
    slots = first.reduce((a, h) => a + times(h), 0);
    carry = slots - 1;
  }
  vs.forEach((at, k) => {
    const hymns = span.slice(at + 1, k + 1 < vs.length ? vs[k + 1] : span.length).filter(i => i.type === 'hymn');
    if (hymns.length) {
      const n = hymns.reduce((a, h) => a + times(h), 0);
      slots += n;
      carry = n - 1;
    } else if (carry > 0) carry--;
    else throw new Error(`${what}: verse ${span[at].n ?? k + 1} has no sticheron after it`);
  });
  const expected = down ? ns[0] : (ns.every(n => n != null) ? ns[ns.length - 1] : vs.length) + (paschal ? 0 : 1);
  if (slots !== expected) throw new Error(`${what}: ${slots} stichera for ${expected} verses`);
}

// ── Output ────────────────────────────────────────────────────────────────────

const block = (id, type, speaker, text, extra = {}) => ({ id, type, speaker, text, ...extra });
const label = (x) => `${titleCase(x.heading)}${x.tone ? `, Tone ${x.tone}` : ''}:`;
const spoken = (s) => (s === 'choir' || s === 'people' ? 'response' : 'prayer');

/** One heading's items as blocks. Psalm lines are fixed text: not emitted here. */
function itemBlocks(x, prefix, { verseSpeaker = 'reader', role = null } = {}) {
  const out = [];
  x.items.filter(it => it.type !== 'source').forEach((it, i) => {
    const id = `${prefix}-${i}`;
    const extra = { ...(it.repeat ? { repeat: it.repeat } : {}), ...(it.label ? { label: it.label } : {}),
      ...(it.note ? { note: it.note } : {}) };
    switch (it.type) {
      case 'psalm': return;
      case 'hymn':
        out.push(block(id, 'hymn', 'choir', it.text, {
          ...((it.tone || x.tone) ? { tone: it.tone || x.tone } : {}),
          ...((it.melody || x.melody) ? { melody: it.melody || x.melody } : {}),
          ...(role ? { role } : {}), ...extra }));
        return;
      case 'verse': out.push(block(id, 'verse', verseSpeaker, it.text, { ...(it.n ? { n: it.n } : {}), ...extra })); return;
      case 'doxology': out.push(block(id, 'doxology', 'choir', it.text, extra)); return;
      case 'speaker': out.push(block(id, spoken(it.speaker), it.speaker, it.text, extra)); return;
      case 'patron': out.push(block(`${prefix}-patron`, 'rubric', null, it.text, { slot: 'patron' })); return;
      case 'rubric': out.push(block(id, 'rubric', null, it.text)); return;
      default: throw new Error(`no block for a ${it.type}`);
    }
  });
  return out;
}

const headed = (x, prefix, i, opts) => [
  block(`${prefix}-rubric-${i}`, 'rubric', null, label(x)),
  ...itemBlocks(x, `${prefix}-${i}`, opts),
];

const ROLE = { doxastikon: 'doxastikon', theotokion: 'theotokion' };

/** The common fields of both outputs. */
function common(filename, info, date, d, head, opts) {
  const variant = [info.transfer && 'transfer', info.bilingual && 'bilingual'].filter(Boolean).join('.') || null;
  return {
    _source: `Antiochian Online Liturgical Guide, ${path.basename(filename)}`,
    _notice: d.notice.join('\n') || null,
    _input: opts.input || null,
    date, jurisdiction: 'antiochian',
    service: info.type === 'litia' ? 'litia' : 'vespers',
    variant,
    file: { type: info.type, family: info.family, bilingual: info.bilingual, duplicate: info.duplicate },
    header: d.header,
    headerDate: head.headerDate,
    servedEvening: head.servedEvening,
    servedFor: dayAfter(date),
  };
}

const notesOf = (d) => d.groups.filter(x => x.kind === 'note')
  .map(x => ({ heading: titleCase(x.heading), lines: x.items.map(it => it.text) }));

/** A Litia/Artoklasia file: the whole insert, in order, unplaced (GL-076 places it). */
function litiaPropers(filename, info, date, d, opts) {
  const head = vespersHeader(d.header, true);
  const kinds = new Set(d.groups.map(x => x.kind));
  need(kinds.has('litia'), 'the Litia');
  need(kinds.has('artoklasia'), 'the Artoklasia');
  const sung = d.groups.filter(x => !['dismissal', 'note'].includes(x.kind));
  // "The Litia" and "The Artoklasia" are part titles: what follows them may sit
  // under sub-headings ("THEOTOKION IN TONE FIVE"). Every hymn heading has text.
  const said = (x) => x.items.some(i => i.type !== 'source');
  for (const x of sung.filter(y => STICHERA.has(y.kind))) need(said(x), `the text under "${normHeading(x.at)}"`);
  for (const kind of ['litia', 'artoklasia']) {
    const at = sung.findIndex(x => x.kind === kind);
    const upTo = sung.findIndex((x, i) => i > at && (x.kind === 'litia' || x.kind === 'artoklasia'));
    need(sung.slice(at, upTo < 0 ? sung.length : upTo).some(said), `the text under "${titleCase(kind)}"`);
  }
  const dismissal = d.groups.find(x => x.kind === 'dismissal');
  return {
    ...common(filename, info, date, d, head, opts),
    title: head.title, commemorations: head.commemorations,
    placement: { section: 'Litia and Artoklasia', before: 'Aposticha', placed: false,
      why: 'no Vespers section takes the Antiochian Litia yet (GL-076 places it before the Aposticha)' },
    instructions: d.instructions,
    notes: notesOf(d),
    dismissal: dismissal ? {
      placed: false, why: 'the Vespers file carries the dismissal',
      blocks: dismissal.items.map((l, i) => block(`j-lit-dis-${i}`, spoken(l.speaker), l.speaker, l.text,
        l.slots.length ? { slots: l.slots } : {})),
    } : null,
    sections: {
      'Litia and Artoklasia': sung.flatMap((x, i) => headed(x, 'j-lit', i,
        { role: ROLE[x.kind] || (x.kind === 'apolytikion' ? 'troparion' : null) })),
    },
  };
}

const WEEKDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

const BASE_DISMISSAL_LEAD = ['dis-wisdom', 'dis-father-bless', 'dis-blessed', 'dis-confirm',
  'dis-theotokos', 'dis-magnification', 'dis-glory-christ', 'dis-final'];

/** A Vespers file → a vespers propers file. */
function vespersOf(filename, info, date, d, opts) {
  const head = vespersHeader(d.header, false);
  const groups = (kind, part) => d.groups.filter(x => x.kind === kind && (part === undefined || x.part === part));
  const inPart = (part) => d.groups.filter(x => x.part === part);
  const one = (kind) => groups(kind)[0] || null;

  const lic = one('lordICall');
  need(lic, 'Lord, I have cried');
  checkStichera(lic.items, 'Lord, I have cried', true);
  const apost = groups('aposticha');
  need(apost.length, 'the Aposticha');
  // Two Aposticha sets, each with its own Glory (two saints, the parish
  // sings one): a choice, not a sequence.
  const apostAt = d.groups.map((x, i) => (x.kind === 'aposticha' ? i : -1)).filter(i => i >= 0);
  if (apostAt.length > 1 && d.groups.slice(apostAt[0], apostAt[apostAt.length - 1]).some(x => x.kind === 'doxastikon')) {
    throw new Error('two Aposticha sets, each with its own Glory (alternatives): this shape is not built');
  }
  checkStichera(apost.flatMap(x => x.items), 'the Aposticha', false, { paschal: apost[0].paschal === true });
  for (const x of d.groups.filter(y => STICHERA.has(y.kind))) {
    need(x.items.some(i => i.type === 'hymn' || i.type === 'speaker'), `the text under "${normHeading(x.at)}"`);
  }
  const trop = inPart('troparia');
  need(trop.some(x => x.items.some(i => i.type === 'hymn')), 'the troparia');
  const proks = groups('prokeimenon');
  const days = proks.filter(x => x.day).map(x => x.day);
  let prok = proks[0] || null;
  if (days.length > 1) {
    // The evening's weekday (the file name's date is the civil evening).
    const evening = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
    prok = proks.find(x => x.day === evening) || null;
    if (!prok) throw new Error(`no ${evening} prokeimenon among the weekdays printed (${days.join(', ')})`);
  }
  // A weekend Eve of the Nativity or Theophany (GL-153): its own date rule
  // and shape, read below. It prints no prokeimenon ("No daily prokeimenon is
  // sung"), so it has none to check.
  const eve = eveForm(d, date, head, groups);
  if (!eve || prok) need(prok && prok.refrain, 'the prokeimenon');
  const readings = eve ? null : one('readings');
  if (readings) {
    need(readings.readings.length, 'the Old Testament readings');
    readings.readings.forEach((r, i) => need(r.title && r.lines.length, `Old Testament reading ${i + 1}`));
  }
  const mems = groups('memorial');
  const dismissal = one('dismissal');
  // A Soul Saturday eve can end with the memorial's own dismissal only (it is
  // then the evening's one dismissal: see the memorial below).
  need((dismissal && dismissal.items.length) || mems.length, 'the dismissal');

  const sections = {};
  let memorialPlacement = null;

  sections['Lord, I Have Cried'] = [
    block('j-lic-rubric', 'rubric', null, label(lic)),
    { keep: 'lic-refrain' }, { keep: 'ps140' }, { keep: 'ps141' },
    ...itemBlocks(lic, 'j-lic'),
    ...inPart('lic').filter(x => x !== lic).flatMap((x, i) => headed(x, 'j-lic-dox', i, { role: ROLE[x.kind] })),
  ];

  // The deacon's "Let us attend" / "Peace be unto all" are the base's; the
  // Guide's heading stands for the announcement.
  if (!prok) {
    // The weekend Eve prints none: the base's is deleted (an empty list).
    sections['Evening Prokeimenon'] = [];
  } else sections['Evening Prokeimenon'] = [
    { keep: 'prok-intro', optional: true }, { keep: 'prok-response', optional: true },
    block('j-prok-rubric', 'rubric', null, label(prok), prok.great ? { great: true } : {}),
    ...prok.items.map((it, i) => {
      const id = `j-prok-${i}`;
      const rep = it.repeat ? { repeat: it.repeat } : {};
      if (it.type === 'prok') return block(id, 'hymn', 'choir', it.text, { ...(prok.tone ? { tone: prok.tone } : {}), ...rep });
      if (it.type === 'refrain') return block(id, 'hymn', 'choir', prok.refrain);
      if (it.type === 'verse') return block(id, 'verse', 'deacon', it.text, { ...(it.n ? { n: it.n } : {}), ...rep });
      return block(id, spoken(it.speaker), it.speaker, it.text, rep);
    }),
  ];

  if (readings) {
    // The base heads an all-New-Testament set "Readings" (assemblers/
    // vespers-parts/ot-readings.js), by what is read: the Guide's two editions
    // can head the same lessons differently.
    const nt = readings.readings.every(r => /\b(?:Epistle|Acts|Apostle|Gospel)\b/i.test(r.title));
    sections[nt ? 'Readings' : 'Old Testament Readings'] = readings.readings.flatMap((r, i) => {
      const n = i + 1;
      const m = /^(.*?)\s*\(([^)]*)\)\.?$/.exec(r.title);
      const said = (items, at) => items.map((it, k) => block(`j-ot-${n}-${at}-${k}`, spoken(it.speaker), it.speaker, it.text));
      return [
        ...(r.before.length ? said(r.before, 'before') : [{ keep: `ot-${n}-wisdom`, optional: true }]),
        block(`j-ot-${n}-title`, 'prayer', 'reader', m ? m[1] : r.title, r.label ? { label: r.label } : {}),
        ...(r.after.length ? said(r.after, 'after') : [{ keep: `ot-${n}-attend`, optional: true }]),
        ...(m ? [block(`j-ot-${n}-ref`, 'rubric', null, m[2])] : []),
        block(`j-ot-${n}-text`, 'prayer', 'reader', r.lines.join('\n')),
      ];
    });
  }

  const placement = [];
  let scripture = null;
  if (eve) {
    scripture = [];
    Object.assign(sections, eveSections(d, scripture));
    // The base's evening has none of the three (GL-149 places them); a
    // render that has one replaces it in place. The base's Nativity and
    // Theophany Eves render no Aposticha either: the Guide's go before the
    // Song of Simeon, where Great Vespers sings them.
    placement.push({ section: OT_SECTION, after: 'Gladsome Light' },
      { section: EPISTLE_SECTION, after: OT_SECTION }, { section: GOSPEL_SECTION, after: EPISTLE_SECTION },
      { section: 'Aposticha', before: 'Nunc Dimittis' });
  }

  sections.Aposticha = [
    ...apost.flatMap((x, i) => headed(x, 'j-apo', i)),
    ...inPart('aposticha').filter(x => x.kind !== 'aposticha').flatMap((x, i) => headed(x, 'j-apo-dox', i, { role: ROLE[x.kind] })),
  ];

  sections.Troparia = trop.flatMap((x, i) => headed(x, 'j-trop', i,
    { role: ROLE[x.kind] || x.role || null }));

  // Lenten Sunday Vespers (Forgiveness Sunday and the Sundays of Lent, GL-098)
  // ends as the Guide prints it: the Song of Simeon and the Trisagion prayers,
  // the Lenten troparia (with "Lord, have mercy" forty times and the priest's
  // blessing), St Ephrem's prayer, the dismissal. The base's Lenten Sunday
  // evening has no troparia, no St Ephrem and a Litany of Fervent Supplication
  // instead, so the file places the two after the Song of Simeon and deletes
  // the litany when the Guide printed none. A render that has its own
  // Troparia replaces them in place (placement is ignored, GL-149).
  let placedEphrem = null;   // then recorded in `fixed` no more
  if (head.kind === 'lenten') {
    placement.push({ section: 'Troparia', after: 'Nunc Dimittis' });
    placedEphrem = groups('fixed').find(x => x.key === 'ephrem');
    if (placedEphrem) {
      sections[EPHREM_SECTION] = itemBlocks(placedEphrem, 'j-ephrem');
      placement.push({ section: EPHREM_SECTION, after: 'Troparia' });
    }
    if (!groups('fixed').some(x => x.key === 'ferventLitany')) sections['Litany of Fervent Supplication'] = [];
  }

  let dismissalLead = [];
  if (dismissal && dismissal.items.length) {
    // The base sings the opening exchange ("Wisdom" … "Glory to Thee, O
    // Christ"); the Dismissal proper starts at the priest's "May …".
    const proper = dismissal.items.findIndex(l => l.speaker === 'priest' && /^May\b/i.test(l.text));
    need(proper >= 0, 'the dismissal');
    dismissalLead = dismissal.items.splice(0, proper);
    const own = dismissal.items.map((l, i) => block(`j-dis-${i}`, spoken(l.speaker), l.speaker, l.text,
      l.slots.length ? { slots: l.slots } : {}));
    const endsWithAnswer = ['choir', 'people'].includes(dismissal.items[dismissal.items.length - 1].speaker);
    sections.Dismissal = [...BASE_DISMISSAL_LEAD.map(id => ({ keep: id })), ...own,
      ...(endsWithAnswer ? [] : [{ keep: 'dis-amen' }])];
  }

  // The rite of forgiveness after the dismissal (GL-098), whole and in
  // printed order: its rubrics, the theotokion sung during the exchange, the
  // priest's blessing. Keyed after the Dismissal, its anchor.
  const rite = one('forgiveness');
  if (rite) {
    need(sections.Dismissal, 'the dismissal before the rite of forgiveness');
    sections[FORGIVENESS_SECTION] = [
      ...itemBlocks(rite, 'j-forgive'),
      ...inPart('forgiveness').filter(x => x !== rite).flatMap((x, i) => headed(x, 'j-forgive-in', i, { role: ROLE[x.kind] })),
    ];
    placement.push({ section: FORGIVENESS_SECTION, after: 'Dismissal' });
  }

  if (mems.length) {
    // The memorial Trisagion at the kollyva (GL-097), placed where the Guide
    // prints it: last. Its own dismissal ends the evening, so with no Vespers
    // dismissal printed before it, it stands in the base Dismissal's place:
    // inserted before it, then the base's is deleted (an empty list). The
    // swap takes sections in key order, so the memorial's key comes first;
    // the other way round its anchor would be gone, and the route would
    // skip it with a `notPlaced` reason. A Vespers dismissal printed before
    // it: the memorial follows that.
    if (!d.memorialDismissal) throw new Error('the memorial Trisagion without its dismissal: this shape is not built');
    const own = !!sections.Dismissal;
    sections[MEMORIAL_SECTION] = mems.flatMap((x, i) => headed(x, 'j-mem', i));
    if (!own) sections.Dismissal = [];
    memorialPlacement = { section: MEMORIAL_SECTION, [own ? 'after' : 'before']: 'Dismissal' };
  }

  const fixed = {};
  for (const x of groups('fixed')) {
    if (x === placedEphrem) continue;
    fixed[x.key] = { heading: titleCase(x.heading), placed: false,
      blocks: itemBlocks(x, `j-fixed-${x.key}`) };
  }
  const psalms = lic.items.filter(i => i.type === 'psalm');
  if (psalms.length) {
    fixed.lordICallPsalms = { heading: titleCase(lic.heading), placed: false,
      blocks: psalms.map((it, i) => block(`j-fixed-lic-${i}`, it.speaker ? spoken(it.speaker) : 'prayer',
        it.speaker || 'reader', it.text)) };
  }
  if (d.litiaPointer) {
    const next = d.groups.slice(d.litiaPointer.at + 1).find(x => x.kind !== 'fixed' && x.kind !== 'note');
    d.litiaPointer.before = next ? ({ aposticha: 'Aposticha' }[next.kind] || titleCase(next.heading)) : null;
    delete d.litiaPointer.at;
  }

  return {
    ...common(filename, info, date, d, head, opts),
    vespers: head.kind,
    ...(eve ? { eve } : {}),
    tone: head.tone, title: head.title, commemorations: head.commemorations,
    ...(days.length > 1 ? { prokeimenonDay: { sung: prok.day, printed: days } } : {}),
    patron: {
      troparion: d.patronTroparion,
      dismissal: !!dismissal && dismissal.items.some(l => l.slots.length > 0),
    },
    litiaPointer: d.litiaPointer,
    instructions: d.instructions,
    notes: notesOf(d),
    fixed,
    // A part with no base section, with the hymn headings printed inside it.
    unplaced: groups('unplaced').map((x, i) => ({ heading: titleCase(x.heading), placed: false,
      why: 'the base Vespers has no section for it',
      blocks: [
        ...itemBlocks(x, `j-unplaced-${i}`),
        ...d.groups.slice(d.groups.indexOf(x) + 1)
          .filter((y, k, rest) => y.part === 'unplaced' && y.kind !== 'unplaced'
            && rest.slice(0, k).every(z => z.part === 'unplaced' && z.kind !== 'unplaced'))
          .flatMap((y, k) => headed(y, `j-unplaced-${i}-in`, k, { role: ROLE[y.kind] })),
      ] })),
    dismissalLead: dismissalLead.length ? {
      placed: false, why: 'the base Dismissal sings these itself',
      blocks: dismissalLead.map((l, i) => block(`j-dis-lead-${i}`, spoken(l.speaker), l.speaker, l.text)),
    } : null,
    // One object for the memorial alone (GL-097), else the list (GL-098): GL-149 reads either.
    ...(memorialPlacement && !placement.length ? { placement: memorialPlacement }
      : memorialPlacement || placement.length ? { placement: [...placement, memorialPlacement].filter(Boolean) } : {}),
    ...(scripture ? { scripture: { translation: KJV_LABEL, readings: scripture } } : {}),
    sections,
  };
}

// ── A weekend Eve's Great Vespers with the readings (GL-153) ─────────────────

const OT_SECTION = 'Old Testament Readings';
// The base Vesperal Liturgy's names for its Epistle and Gospel (assemblers/vesperal-liturgy.js).
const EPISTLE_SECTION = 'Epistle';
const GOSPEL_SECTION = 'Gospel';
const EVE_FEAST = { nativity: /\bNativity\b/i, theophany: /\b(?:Theophany|Epiphany)\b/i };

/**
 * The weekend-Eve form, or null for any other Vespers file. A Vespers file
 * that prints the Epistle and the Gospel is Great Vespers with all the
 * readings, which the Antiochian Archdiocese serves on the evening of an Eve
 * of the Nativity (12-24) or Theophany (01-05) that falls on a Saturday or
 * Sunday (GL-088: calendar/liturgy-day.js getLordsFeastEveForm). On a weekday
 * Eve the Vesperal Liturgy serves that evening, so the date must be a weekend
 * Eve of the feast the file names, or the run stops.
 */
function eveForm(d, date, head, groups) {
  const [ep] = groups('epistle'), [gos] = groups('gospel');
  if (!ep && !gos) return null;
  need(ep && gos, ep ? 'the Gospel after the Epistle' : 'the Epistle before the Gospel');
  const form = getLordsFeastEveForm(new Date(`${date}T12:00:00Z`), 'new', { jurisdiction: 'antiochian' });
  if (!form || form.day !== 'eve') {
    throw new Error(`${date} is not the Eve of the Nativity or Theophany: Vespers with the Epistle and Gospel is built for a weekend Eve only`);
  }
  if (form.form !== 'greatVespersWithReadings') {
    throw new Error(`the Eve ${date} is a ${form.eveDow[0].toUpperCase()}${form.eveDow.slice(1)}: on a weekday Eve the Vesperal Liturgy serves that evening; this file is the Saturday/Sunday form`);
  }
  const named = Object.keys(EVE_FEAST).filter(f => EVE_FEAST[f].test([head.title, ...d.header].join(' ')));
  if (named.length !== 1 || named[0] !== form.feast) {
    throw new Error(`the title names ${named.join(' and ') || 'no feast'}, not the ${form.feast} its date ${date} is the Eve of`);
  }
  for (const [x, what] of [[ep, 'the Epistle'], [gos, 'the Gospel']]) {
    need(x.title, `${what}: its title`);
    need(x.lesson, `${what}: its lesson`);
  }
  // The lessons, then the Epistle and the Gospel, in that order, with nothing between.
  const at = (x) => d.groups.indexOf(x);
  const zone = d.groups.filter(x => EVE_ZONE.has(x.kind));
  // (A troparion or stichoi heading is read only after lessons, so the run starts with them.)
  need(zone.length, 'the Old Testament readings');
  const first = at(zone[0]);
  if ([...zone, ep, gos].some((x, i) => d.groups[first + i] !== x)) {
    throw new Error('the lessons, the Epistle and the Gospel not in one run: this shape is not built');
  }
  if (zone[zone.length - 1].kind !== 'readings') throw new Error('a troparion after the last lessons: this shape is not built');
  for (const x of zone.filter(y => y.kind === 'stichoi')) need(x.items.length, `the verses under "${normHeading(x.at)}"`);
  for (const x of zone.filter(y => y.kind === 'eveTroparion')) need(x.items.some(i => i.type === 'hymn'), `the troparion under "${normHeading(x.at)}"`);
  return { feast: form.feast, eveDow: form.eveDow, form: form.form };
}

/**
 * The Lord's feast whose Eve a Vespers file NAME declares, or null: a named
 * file ("2 Nativity VESP", "2-Theophany Great VESPERS") or an undated one
 * ("Dec 24 Bilingual VESP", "Jan 05 Bilingual VESP"). Only a file with no year
 * is asked: a dated file carries its own date.
 */
function lordsFeastOfName(base) {
  if (/\bNativity\b|^Dec[\s_-]+24\b/i.test(base)) return 'nativity';
  if (/\b(?:Theophany|Epiphany)\b|^Jan[\s_-]+0?5\b/i.test(base)) return 'theophany';
  return null;
}

/** The Eve of `feast` in civil year `y`: 12-24 or 01-05. */
const eveOf = (feast, y) => `${y}-${feast === 'nativity' ? '12-24' : '01-05'}`;

/**
 * For a Vespers file named for a Lord's-feast Eve with no year in its name:
 * the first Eve from civil year `fromYear` on that falls on a Saturday or
 * Sunday (the only evening its weekend form serves). corpus-run converts such
 * a file for that date; null for any other file.
 */
function weekendEveDate(filename, fromYear) {
  let info;
  try { info = require('../antiochian-convert').nameInfo(filename); } catch { return null; }
  if (info.type !== 'vespers' || info.year) return null;
  const feast = lordsFeastOfName(info.base);
  if (!feast) return null;
  for (let y = fromYear; y < fromYear + 12; y++) {
    const form = getLordsFeastEveForm(new Date(`${eveOf(feast, y)}T12:00:00Z`), 'new', { jurisdiction: 'antiochian' });
    if (form.form === 'greatVespersWithReadings') return eveOf(feast, y);
  }
  return null;
}

/** The lessons, the hymns between them, the Epistle and the Gospel: KJV words for each printed reference. */
function eveSections(d, scripture) {
  const lesson = (section, idPrefix, title, what, speaker) => {
    const m = /^(.*?)\s*\(([^)]*)\)\.?$/.exec(title);
    if (!m) throw new Error(`${what}: no (reference) in its title, so no King James text`);
    const kjv = kjvText(m[1], m[2], what);
    scripture.push({ section, book: kjv.book, ref: kjv.ref, verses: kjv.verses.length,
      ...(kjv.printedRef ? { printedRef: kjv.printedRef } : {}) });
    return {
      title: block(`${idPrefix}-title`, 'prayer', speaker, m[1]),
      ref: block(`${idPrefix}-ref`, 'rubric', null, m[2]),
      text: block(`${idPrefix}-text`, 'prayer', speaker, kjv.text, kjvTags(kjv)),
    };
  };
  const said = (items, prefix) => items.map((it, k) => block(`${prefix}-${k}`, spoken(it.speaker), it.speaker, it.text));

  const zone = d.groups.filter(x => EVE_ZONE.has(x.kind));
  const ot = [];
  let n = 0, refrain = null;
  zone.forEach((x, i) => {
    if (x.kind === 'readings') {
      need(x.readings.length, 'the Old Testament readings');
      for (const r of x.readings) {
        n++;
        // (A lesson's lines need its title first: readingsLine stops otherwise.)
        need(r.lines.length, `Old Testament reading ${n}`);
        const l = lesson(OT_SECTION, `j-ot-${n}`, r.title, `Old Testament reading ${n}`, 'reader');
        ot.push(
          ...(r.before.length ? said(r.before, `j-ot-${n}-before`) : []),
          { ...l.title, ...(r.label ? { label: r.label } : {}) },
          ...said(r.after, `j-ot-${n}-after`),
          l.ref, l.text);
      }
      return;
    }
    ot.push(block(`j-ot-hymn-rubric-${i}`, 'rubric', null, label(x)));
    const tone = x.tone ? { tone: x.tone } : {};
    if (x.kind === 'eveTroparion') {
      // Its own refrain, for the stichoi after it (the troparion sung again
      // after Glory has none, and none follow it).
      refrain = x.refrain;
      x.items.forEach((it, k) => {
        const id = `j-ot-hymn-${i}-${k}`;
        if (it.type === 'doxology') ot.push(block(id, 'doxology', 'choir', it.text));
        else ot.push(block(id, 'hymn', 'choir', it.text, { ...tone, ...(it.type === 'refrain' ? { role: 'refrain' } : { role: 'troparion' }) }));
      });
      return;
    }
    // The stichoi: each verse, then the troparion's refrain where printed.
    x.items.forEach((it, k) => {
      ot.push(block(`j-ot-hymn-${i}-${k}`, 'verse', 'reader', it.text));
      if (it.refrain) {
        need(refrain, `the refrain the verses under "${normHeading(x.at)}" call for`);
        ot.push(block(`j-ot-hymn-${i}-${k}-refrain`, 'hymn', 'choir', refrain, { ...tone, role: 'refrain' }));
      }
    });
  });

  const nt = (kind, section, prefix) => {
    const x = d.groups.find(y => y.kind === kind);
    const what = kind === 'epistle' ? 'the Epistle' : 'the Gospel';
    const l = lesson(section, prefix, x.title, what, x.titleSpeaker);
    return [...said(x.before, `${prefix}-before`), l.title, ...said(x.after, `${prefix}-after`), l.ref,
      { ...l.text, speaker: x.lesson.speaker }, ...said(x.end, `${prefix}-end`)];
  };
  return { [OT_SECTION]: ot, [EPISTLE_SECTION]: nt('epistle', EPISTLE_SECTION, 'j-ep'),
    [GOSPEL_SECTION]: nt('gospel', GOSPEL_SECTION, 'j-gos') };
}

/** Entry point from scripts/antiochian-convert.js. */
function vespersPropers(paras, filename, info, date, opts = {}) {
  const litiaFile = info.type === 'litia';
  const d = parseVespers(paras, { litiaFile, bilingual: info.bilingual });
  return litiaFile ? litiaPropers(filename, info, date, d, opts) : vespersOf(filename, info, date, d, opts);
}

module.exports = { vespersPropers, classifyVespers, checkStichera, BASE_DISMISSAL_LEAD, MEMORIAL_SECTION, FORGIVENESS_SECTION, EPHREM_SECTION, parseVespers,
  OT_SECTION, EPISTLE_SECTION, GOSPEL_SECTION, lordsFeastOfName, weekendEveDate, eveOf,
  // Shared with scripts/lib/antiochian-orthros.js (GL-080).
  _parts: { instruction, sticheraLine, prokLine, serviceLine, noteLine, inlineRepeat, itemBlocks, headed,
    label, spoken, block, need, times, ROLE, VESPERS_KEYWORDS, FIXED },
  _bilingual: { bilingualEnglish, bilingualHeading, mojibake } };
