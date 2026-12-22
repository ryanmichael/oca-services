'use strict';

// The temple patron in a jurisdiction's propers (GL-065).
//
// The Antiochian Guide prints the parish patron as a SLOT, twice, and the
// converters (scripts/antiochian-convert.js, scripts/lib/antiochian-vespers.js,
// scripts/lib/antiochian-orthros.js) carry both through:
//
//   Troparia  the standing rubric telling the choir to sing the temple
//             patron's apolytikion becomes a rubric block with
//             `slot: 'patron'`, where it is printed (last of the troparia
//             in all 87 of the 2026 READ files that print it). On a great
//             feast of the Lord or of the Theotokos, Lazarus Saturday and
//             Thomas Sunday the Guide prints a "do not sing it" rubric
//             instead: no slot, and the file's `patron.troparion` is false.
//   Dismissal the italic placeholder in the intercessor list becomes
//             `slots: [{ name: 'patron', text }]` on its line. It is ONE
//             clause between semicolons (or after a dash). Measured over every
//             READ, VESP and ORTHROS file of 2018-2026 that converts (1112
//             placeholders, none unplaced), it comes in these shapes:
//               the whole clause in italics, "of Saint N., <words>;" (the
//               italic run may carry the ";", as in the 2026 Vespers);
//               "of Saint N. (<note>);", only the bracketed note italic;
//               the clause in brackets, "(of Saint N., <words>;)";
//               "of N. (<note>);" with no "Saint".
//             The 2026 Orthros files print neither slot.
//
// This step fills both from the PARISH OVERLAY's `rubrics.temple`, the same
// knob the OCA render reads (server-lib/parishes/index.js buildRubrics;
// sources/calendar.js isTemplePatronDay):
//   temple.title          the patron, as the parish names it
//   temple.naturalKey     "MM-DD/slug": the patron's day
//   temple.troparion      optional { text, tone, _source }: the parish's own
//                         text of the patron's troparion
//   temple.dismissalName  optional: the words that replace "Saint N." in the
//                         dismissal (default: title)
//
// Ruling 2026-12-21 (Ryan, GL-033/GL-065): no parish is named yet, so the
// plain jurisdiction render has no patron, and then:
//   Troparia   the slot is removed: no patron troparion is sung, and no
//              rubric about one is printed.
//   Dismissal  the placeholder's whole clause is removed, with the
//              separator after it (and the clause's brackets, if any), so
//              "…; of Saint N., <words>; of the next …" reads "…; of the
//              next …", and "…—of Saint N., <words>; of the next …" reads
//              "…—of the next …".
// With a patron:
//   Troparia   the slot becomes the rubric "Apolytikion of the Patron of the
//              Temple, <title>, Tone N:" and the troparion, in that place.
//              The text is the parish's (temple.troparion), else the Guide's
//              own file for the patron's day (this year's, else last
//              year's): the one apolytikion whose rubric names the patron
//              (a word of temple.title). No text found: the Guide's
//              rubric stays, as printed, so the choir is still told to sing it.
//              Not filled when the file's rubric is conditional (sing it
//              "only if" saint X is not the patron, printed on X's own day)
//              and today is the temple's patron day, or when the same text
//              is already among the day's troparia.
//   Dismissal  "Saint N." (or "N.") becomes temple.dismissalName (or the
//              title); an italic note in brackets is dropped, and so are the
//              brackets round a bracketed clause; other words stay.
//
// The report says what happened, never the text.

const PLACEHOLDER = /\b(?:(?:Saint|St\.)\s+N\.?|N\.)(?=[\s,;:()]|$)/;
const SEPARATORS = [';', '—'];
const EVENING = new Set(['vespers']);   // dated by the civil evening: the feast is the next day
const GENERIC = new Set(['saint', 'saints', 'holy', 'great', 'martyr', 'great-martyr', 'greatmartyr',
  'venerable', 'righteous', 'apostle', 'prophet', 'father', 'mother', 'blessed', 'glorious', 'with',
  'and', 'the', 'our', 'among', 'equal-to-the-apostles', 'hieromartyr', 'bishop', 'archbishop']);

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

function nextDay(date) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The civil date a fixed MM-DD feast falls on in `year`. */
function civilDate(year, month, day, style) {
  const d = new Date(Date.UTC(year, month - 1, day, 12));
  if (style === 'old') d.setUTCDate(d.getUTCDate() + 13);
  return d.toISOString().slice(0, 10);
}

/** The patron's apolytikion in a propers file for his day, or null: the one
 *  hymn of its Troparia whose rubric names him (a word of temple.title that
 *  is not a rank or a title). Not the only apolytikion of the day: on an
 *  afterfeast day that is the feast's (Feb 3: the Presentation's, not
 *  Simeon's). */
function pickPatronTroparion(propers, temple) {
  const entries = propers?.sections?.Troparia;
  if (!Array.isArray(entries)) return null;
  const words = norm(temple.title).split(/[^a-z-]+/).filter(w => w.length >= 4 && !GENERIC.has(w));
  const named = [];
  let rubric = '';
  for (const e of entries) {
    if (e.type === 'rubric') rubric = norm(e.text);
    else if (e.type === 'hymn' && words.some(w => rubric.includes(w))) named.push(e);
  }
  return named.length === 1 ? named[0] : null;
}

/** The patron's troparion: the parish's own, else the Guide's file for his day. */
function patronTroparion(temple, { jurisdiction, date, style, env }) {
  const own = temple.troparion;
  if (own?.text) {
    return { text: own.text, tone: own.tone ?? null, from: 'overlay',
             _source: own._source ?? 'parish overlay (temple.troparion)' };
  }
  const m = /^(\d{1,2})-(\d{1,2})\b/.exec(String(temple.naturalKey));
  if (!m) return null;
  const { findJurisdictionPropers } = require('./jurisdiction-propers');
  const year = Number(String(date).slice(0, 4));
  for (const y of [year, year - 1]) {
    const day = civilDate(y, Number(m[1]), Number(m[2]), style);
    const { propers } = findJurisdictionPropers(jurisdiction, 'liturgy', day, { env });
    const hit = pickPatronTroparion(propers, temple);
    if (hit) {
      return { text: hit.text, tone: hit.tone ?? null, from: 'guide', guideDate: day,
               source: `${jurisdiction}-propers`, _source: hit._source ?? propers._source };
    }
  }
  return null;
}

/** The separator-bounded clause holding text[at], or null:
 *   start, end  the clause's words (without the separator after it)
 *   outer       where the clause starts, its bracket included
 *   cut         past the separator after it, and the space that follows
 *   bracketed   the whole clause is in brackets, "(of Saint N., …;)" (as the
 *               Guide prints it) or "(of Saint N., …);": start/end are
 *               inside them, the cut is past both ";" and ")"
 *  A clause with no separator before it or no ";" after it is not one the
 *  Guide prints: null. */
function clauseAround(text, at) {
  const before = Math.max(...SEPARATORS.map(s => text.lastIndexOf(s, at - 1)));
  const after = text.indexOf(';', at);
  if (before < 0 || after < 0) return null;
  let start = before + 1;
  while (/\s/.test(text[start])) start++;
  // The clause up to its ";", with a ")" just after the ";" moved inside.
  const closeAfter = text[after + 1] === ')' ? ')' : '';
  const br = /^\(([^()]*)\)$/.exec(text.slice(start, after) + closeAfter);
  let cut = after + 1 + (br ? closeAfter.length : 0);
  while (/\s/.test(text[cut])) cut++;
  return br
    ? { start: start + 1, end: start + 1 + br[1].length, cut, outer: start, bracketed: true }
    : { start, end: after, cut, outer: start, bracketed: false };
}

/** Where the slot's clause is: its "Saint N." if the slot holds it, else its
 *  start. The italic run may carry the clause's own ";" (Vespers, 2026),
 *  so the clause is found from inside it, never from its end. -1: the slot's
 *  words are not in the line. */
function anchorOf(text, slotText) {
  const i = text.indexOf(slotText);
  if (i < 0) return -1;
  const k = slotText.search(PLACEHOLDER);
  return i + Math.max(k, 0);
}

/** The dismissal line without the patron's clause, or null if it cannot be found. */
function omitPatron(text, slotText) {
  const at = anchorOf(text, slotText);
  const c = at < 0 ? null : clauseAround(text, at);
  return c ? text.slice(0, c.outer) + text.slice(c.cut) : null;
}

/** The dismissal line naming the patron, or null if the placeholder cannot be found. */
function namePatron(text, slotText, name) {
  const at = anchorOf(text, slotText);
  const c = at < 0 ? null : clauseAround(text, at);
  if (!c) return null;
  // An italic note in brackets describes the slot; it is not said.
  const clause = text.slice(c.start, c.end).replace(`(${slotText})`, '')
    .replace(/\s+(?=[,;]|$)/g, '').replace(/\s{2,}/g, ' ');
  if (!PLACEHOLDER.test(clause)) return null;
  // A bracketed clause is said once it names the patron: the brackets go.
  const rest = c.bracketed ? `; ${text.slice(c.cut)}` : text.slice(c.end);
  return text.slice(0, c.outer) + clause.replace(PLACEHOLDER, () => name) + rest;
}

const isPatronSlot = (s) => s.name === 'patron';

/**
 * Fills the patron slots of an applied propers file. Returns { blocks, report }
 * (a new array; untouched blocks are the same objects), or { blocks, report:
 * null } when the file has neither slot nor a patron rubric.
 *   report.troparion  filled | no-patron | suppressed | own-day | already-sung
 *                     | no-text | no-slot
 *   report.from       overlay | guide (when filled; guide adds guideDate)
 *   report.dismissal  filled | omitted | unplaced | no-slot
 * `style` null or 'new': the civil calendar; 'old': thirteen days later.
 */
function fillPatronSlots(blocks, propers, { rubrics = {}, service, date, style = 'new',
                                           jurisdiction, env = process.env, strict = false } = {}) {
  const hasTropSlot = blocks.some(b => b.slot === 'patron');
  const hasDisSlot = blocks.some(b => b.slots?.some(isPatronSlot));
  const rubric = propers?.patron?.troparion;   // the Guide's: true "Now sing", false "Do NOT sing"
  if (!hasTropSlot && !hasDisSlot && rubric == null) return { blocks, report: null };

  const temple = rubrics?.temple?.title ? rubrics.temple : null;
  const report = { troparion: rubric === false ? 'suppressed' : 'no-slot', dismissal: 'no-slot' };
  const out = [];

  for (const b of blocks) {
    if (b.slot === 'patron') {
      if (rubric === false) continue;
      if (!temple) { report.troparion = 'no-patron'; continue; }
      if (/\bonly if\b/i.test(b.text)) {
        const { isTemplePatronDay } = require('../sources/calendar');
        const feastDay = EVENING.has(service) ? nextDay(date) : date;
        if (isTemplePatronDay(feastDay, style, rubrics)) { report.troparion = 'own-day'; continue; }
      }
      const trop = patronTroparion(temple, { jurisdiction, date, style, env });
      if (!trop) { report.troparion = 'no-text'; out.push(b); continue; }
      if (blocks.some(x => x.section === b.section && norm(x.text) === norm(trop.text))) {
        report.troparion = 'already-sung';
        continue;
      }
      Object.assign(report, { troparion: 'filled', from: trop.from },
        trop.guideDate ? { guideDate: trop.guideDate } : {});
      const tone = trop.tone ? `, Tone ${trop.tone}` : '';
      out.push(
        { id: `${b.id}-rubric`, section: b.section, type: 'rubric', speaker: null,
          text: `Apolytikion of the Patron of the Temple, ${temple.title}${tone}:`,
          source: 'temple-patron', _source: null },
        { id: b.id, section: b.section, type: 'hymn', speaker: 'choir', text: trop.text,
          ...(trop.tone ? { tone: trop.tone } : {}), role: 'patron',
          source: trop.source ?? 'temple-patron', _source: trop._source });
      continue;
    }
    const slots = (b.slots ?? []).filter(isPatronSlot);
    if (!slots.length) { out.push(b); continue; }
    const name = temple?.dismissalName ?? temple?.title;
    const text = slots.reduce((t, s) => (t == null ? null
      : temple ? namePatron(t, s.text, name) : omitPatron(t, s.text)), b.text);
    if (text == null) {
      const msg = `${propers?.jurisdiction} propers ${propers?.date}: the dismissal patron placeholder could not be placed (${b.id})`;
      if (strict) throw new Error(msg);
      console.warn(msg);
      report.dismissal = 'unplaced';
      out.push(b);
      continue;
    }
    const rest = b.slots.filter(s => !isPatronSlot(s));
    const { slots: _drop, ...plain } = b;
    out.push({ ...plain, text, ...(rest.length ? { slots: rest } : {}), patronSlot: temple ? 'filled' : 'omitted' });
    // One unplaced line is the report's answer, whatever the others did.
    if (report.dismissal !== 'unplaced') report.dismissal = temple ? 'filled' : 'omitted';
  }
  return { blocks: out, report };
}

module.exports = { fillPatronSlots, pickPatronTroparion, omitPatron, namePatron, civilDate };
