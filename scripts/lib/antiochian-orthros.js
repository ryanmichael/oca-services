'use strict';

// The Antiochian Guide's Orthros files (GL-080): ORTHROS, the UI's "Sunday
// Orthros", "Festal Orthros", "Saturday Orthros" and "Daily Orthros".
// Called by scripts/antiochian-convert.js, which reads the file name and the RTF.
//
// The heading map follows projects/antiochian-liturgy/research/
// guide-inventory.md (C.2, C.4 "ORTHROS", C.5) and research/other-services.md
// (section 4). It refuses rather than guesses: an unknown heading, verses that
// do not count, odes out of order or a full canon stop the run. Errors name a
// heading or a part, never the licensed text.
//
// ORTHROS → `<jurisdiction>/matins/<date>.json`, the file /api/matins reads
// (GL-072). Orthros is not date-shifted: the file's date is the morning's.
//
// `sections` holds the parts whose base Matins section is ONE run of blocks,
// so a whole-section swap lands them in place:
//   God is the Lord        the heading's tone, verses and refrain ("Alleluia"
//                          in its place on a Soul Saturday)
//   Troparia               apolytikia and theotokion, in printed order, with
//                          the patron rubric as a slot
//   Antiphons of Degrees   the anavathmoi (the base has the section only on
//                          some Sundays; elsewhere it is reported as skipped)
//   Matins Prokeimenon     the base's "Let us attend" kept; the prokeimenon
//   Matins Gospel          the base's litany and exclamation kept unless
//                          printed; the printed lines, reference and Gospel
//                          (its words the KJV's for the reference: GL-152)
//   Post-Gospel Stichera   the troparia after Psalm 50; the base's "O God,
//                          save Thy people" kept
//   Magnificat             the Magnifications, when printed
//   Exapostilarion         exapostilaria and theotokion
//   Lauds                  the Praises: verses and stichera, Doxasticon, Theotokion
//   Great Doxology         the base's Doxology kept (fixed text: GL-083) under
//                          the printed tone; the troparion after it
//   Aposticha              (Daily Orthros) the first sticheron, Verse 1…k, Glory/Now
//   Closing Prayers        (Daily Orthros) the base's prayers kept; the troparia
//   Dismissal              when printed (a Sunday file runs into the Liturgy
//                          and prints none: GL-082)
//
// `unplaced` holds the variable parts whose base section is SPLIT, or missing,
// so a whole-section swap would move them: the kathisma hymns ("Kathisma N"
// runs around the psalm sections), the hypakoe and synaxarion (no base
// section), the kontakion and oikos ("Kontakion" sits after Ode 3 and Ode 6 on
// a day with two commemorations), the katavasiae (inside "Canon"), the
// polyeleos and the festal ninth ode. Each is kept whole, in printed order,
// with `target` naming the base blocks it belongs at. Placing them is the
// Orthros structure work (GL-081: no Psalter kathismata, canon = katavasiae).
//
// Fixed parts the file also prints (the royal psalms, the Six Psalms, the
// litanies, Psalm 50, "Let every breath", "Having beheld", the Evlogetaria,
// the Doxology's text) go to `fixed`, placed in no section: fixed text is
// GL-083's, through the overlay cascade. A Soul Saturday's memorial Trisagion
// at the kollyva goes to `memorial`, as GL-060 and GL-074 do.

const path = require('path');
const {
  KEYWORDS, normHeading, fuzz, splitTone, englishParagraphs, lineOf, dismissalLine, titleCase,
  NOTICE, NOTICE_TOO, MONTHS, pad, kjvText, kjvTags,
} = require('../antiochian-convert')._guide;
const {
  BASE_DISMISSAL_LEAD, checkStichera,
  _parts: { instruction, sticheraLine, prokLine, serviceLine, noteLine, itemBlocks, headed, label, spoken,
    block, need, times, ROLE, VESPERS_KEYWORDS },
  _bilingual: { bilingualEnglish, bilingualHeading },
} = require('./antiochian-vespers');

// KATHISMA (the Psalter reading) and KATHISMATA (the hymns) are one letter
// pair apart: both are keywords, so fuzz never turns one into the other.
const ORTHROS_KEYWORDS = [...new Set([...KEYWORDS, ...VESPERS_KEYWORDS, 'KATHISMA', 'KATHISMATA', 'EOTHINON',
  'KATAVASIAE', 'KATAVASIA', 'EXAPOSTEILARION', 'EXAPOSTILARION', 'EXAPOSTEILARIA', 'SYNAXARION', 'EVLOGETARIA',
  'EVLOGITARIA', 'BENEDICTIONS', 'ANABATHMOI', 'ANAVATHMOI', 'MAGNIFICATIONS', 'MAGNIFICATION', 'DOXOLOGY',
  'HYPAKOE', 'POLYELEOS', 'MEGALYNARIA', 'SESSIONAL'])];

const ORDINALS = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH',
  'TENTH', 'ELEVENTH'];
const PLAGAL = { FIRST: 5, SECOND: 6, FOURTH: 8 };

// ── Headings ──────────────────────────────────────────────────────────────────

/** "(Plain Reading)" in a heading: read, not sung. */
const PLAIN = /\s*\(\s*PLAIN(?:LY)? READ(?:ING)?\s*\)/;

/** "THIRD TONE RESURRECTIONAL HYPAKOE": a tone printed BEFORE the title. */
function leadingTone(h) {
  const m = /^(?:THE )?(?:PLAGAL (?:OF THE )?(FIRST|SECOND|FOURTH)|(GRAVE)|(FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH)|([1-8])(?:ST|ND|RD|TH)?) TONE\s+(?=\S)/.exec(h);
  if (!m) return { title: h, tone: null };
  const tone = m[1] ? PLAGAL[m[1]] : m[2] ? 7 : m[3] ? ORDINALS.indexOf(m[3]) + 1 : +m[4];
  return tone >= 1 && tone <= 8 ? { title: h.slice(m[0].length).trim(), tone } : { title: h, tone: null };
}

/** Fixed parts an Orthros file prints: recorded, never placed (GL-083 owns them). */
const FIXED = [
  [/^(?:THE )?(?:ROYAL PSALMS|PSALMS 19 AND 20|PSALMS 19,? 20)$/, 'royalPsalms'],
  [/^(?:THE )?(?:SIX PSALMS|HEXAPSALMOS)$/, 'sixPsalms'],
  // The Psalter reading itself ("KATHISMA 17", the Amomos of a Soul Saturday).
  [/^(?:THE )?KATHISMA (?:\d+|[IVXL]+|SEVENTEEN)$|\bAMOMOS\b|^(?:THE )?PSALM 118$/, 'kathismaPsalter'],
  [/^(?:THE )?PSALM (\d+)$/, (m) => `psalm${m[1]}`],
  [/^(?:THE )?TRISAGION(?: PRAYERS)?$/, 'trisagionPrayers'],
  [/^(?:THE )?(?:SHORT )?LITANY$/, 'litany'],
  [/^(?:THE )?(?:GREAT|PEACE) LITANY$/, 'greatLitany'],
  [/^(?:THE )?(?:LITTLE|SMALL) LITANY$/, 'littleLitany'],
  [/\bFERVENT SUPPLICATION\b|\bAUGMENTED LITANY\b/, 'ferventLitany'],
  [/^(?:THE )?(?:MORNING )?LITANY OF SUPPLICATION$|^(?:THE )?MORNING LITANY$/, 'supplicationLitany'],
  [/^(?:THE )?PEACE$|\bHEAD-? ?BOWING\b|\bBOWING OF (?:THE )?HEADS\b/, 'peace'],
  [/\bEVLOGETARIA\b|\bEVLOGITARIA\b|\bBENEDICTIONS\b/, (m, t) => (/\bDEPARTED\b/.test(t) ? 'evlogetariaDeparted' : 'evlogetaria')],
  [/^(?:THE )?LITANY FOR THE DEPARTED$/, 'departedLitany'],
  [/^(?:THE )?PRAYERS? FOR THE DEPARTED$/, 'departedPrayer'],
  [/^LET EVERY(?:THING THAT HATH)? BREATH\b/, 'letEveryBreath'],
  [/\bWE HAVE BEHELD\b|^HAVING BEHELD\b/, 'havingBeheld'],   // (fuzz reads RESURRECTION as RESURRECTIONAL)
  [/^(?:THE )?INTERCESSION$|\bO GOD,? SAVE THY PEOPLE\b/, 'intercession'],
  [/^HOLY IS THE LORD OUR GOD\b/, 'holyIsTheLord'],
  [/\bIT IS (?:GOOD|A GOOD THING) TO GIVE THANKS\b/, 'itIsGood'],
  [/^CHRIST IS RISEN$/, 'christIsRisen'],
];

/** An Orthros heading's kind, or null for one this converter does not know.
 *  `afterGospel`: the Gospel has been read (a magnification or megalynarion
 *  before it is the polyeleos; after it, the ninth ode). */
function classifyOrthros(text, { afterGospel = false } = {}) {
  // "To be read from the Beautiful Gate", plain or as "(**…**)", set like a
  // heading under the Gospel's: a rubric (tested before a "(**…**)" melody is cut off).
  if (/^\(?\s*TO (?:BE )?READ FROM THE BEAUTIFUL GATE\.?\s*\)?$/.test(normHeading(text).trim())) {
    return { kind: 'rubric', heading: normHeading(text), tone: null };
  }
  const mel = /\s*\(\s*\*\*\s*(.+?)\s*\*\*\s*\)\s*$/.exec(text);
  let raw = mel ? text.slice(0, mel.index) : text;
  const plain = PLAIN.test(normHeading(raw));
  const strip = (h) => h.replace(PLAIN, '').trim();
  const lead = (h) => leadingTone(strip(h));
  // The label keeps the printed words; matching uses the fuzzed ones (C.5, 2).
  const p0 = lead(normHeading(raw));
  const printed = { ...splitTone(p0.title), lead: p0.tone };
  const f0 = lead(fuzz(normHeading(raw), ORTHROS_KEYWORDS));
  const fz = splitTone(f0.title);
  const title = fz.title;
  const tone = fz.tone || f0.tone || printed.tone || printed.lead;
  const bare = title.replace(/"/g, '').trim();
  const k = (kind, extra = {}) => ({ kind, heading: printed.title, tone,
    ...(plain ? { read: true } : {}), ...(mel ? { melody: mel[1] } : {}), ...extra });
  let m;
  if (/^(?:A )?(?:SPECIAL )?NOTES? (?:ON|FOR|ABOUT|REGARDING)\b/.test(bare)) return k('note');
  if (/\b(?:SERMON|HOMILY)\b/.test(bare) || /^NOTES?$|^PRONUNCIATION GUIDE$/.test(bare)) return k('note');
  if (/^VARIOUS ARRANGEMENTS OF\b/.test(bare)) return k('note');
  // The Cross procession (Third Sunday of Lent, the Elevation): the file
  // points to a separate one ("See the separate file"); kept as a note.
  if (/^(?:THE )?PROCESSION OF THE (?:HOLY |PRECIOUS )?(?:AND LIFE-? ?GIVING )?CROSS$/.test(bare)) return k('note', { procession: true });
  if (/^AS (?:IS )?DONE\b|^BY (?:FR|FATHER|ST|SAINT|METROPOLITAN|ARCHBISHOP|BISHOP)\b/.test(bare)) return k('subtitle');
  // A caps sub-label inside a group ("FIRST KATHISMA", "SECOND ANTIPHON", "OIKOS").
  if ((m = /^(?:THE )?(FIRST|SECOND|THIRD|FOURTH) (KATHISMA|ANTIPHON|STASIS)$/.exec(bare))) return k('subLabel');
  // The memorial Trisagion at the kollyva (Soul Saturday): its own service.
  if (/\bTRISAGION\b/.test(bare) && /\b(?:SOULS?|MEMORIAL|DEPARTED)\b/.test(bare)) return k('memorial', { part: 'opening' });
  // "THE NINTH KATAVASIA OF …" after the ninth odes (Paschaltide, feasts):
  // the ninth ode's katavasia, sung with them in the Magnificat's place.
  if (/\bNINTH KATAVASIA\b/.test(bare)) return k('ninthOde', { katavasia: true });
  // The full canon (Holy Week Matins): not this converter's (Phase 6).
  if (/\bKATAVASIA/.test(bare)) return k('katavasiae');
  if (/^(?:THE )?CANON\b|^(?:THE )?ODE (?:ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|[1-8])$|\bMESODION\b/.test(bare)) {
    return k('fullCanon');
  }
  if (/\bGOD IS THE LORD\b/.test(bare)) return k('godIsTheLord');
  if (/^ALLELUIA$/.test(bare)) return k('godIsTheLord', { alleluia: true });
  if (/\bKATHISMATA\b|\bKATHISMA HYMNS?\b|\bSESSIONAL HYMNS?\b|\bSEDAL(?:EN|ION)\b|\bPOETIC KATHISMA/.test(bare)) return k('sessional');
  if (/\bHYPAKOE\b/.test(bare)) return k('hypakoe');
  if (/\bANA(?:B|V)ATHMOI\b|\bANTIPHONS OF (?:THE )?DEGREES\b|\bGRADUAL ANTIPHONS\b|\bSONGS? OF ASCENT/.test(bare)) return k('anavathmoi');
  // '"A GOOD WORD" (FROM PSALM 44)': the selected verses of a Theotokos feast's polyeleos.
  if (/^"?A GOOD WORD"? \((?:VERSES )?FROM PSALM 44\)$/.test(title)) return k('polyeleos');
  if (/\bPOLYELEOS\b|\bSELECTED PSALMS?\b|\bBY THE WATERS OF BABYLON\b|^(?:THE )?PSALMS 134 AND 135\b|^(?:THE )?PSALM 136$/.test(bare)) {
    return k('polyeleos');
  }
  if (/\bPROKEIMENON\b/.test(bare)) return k('prokeimenon');
  if (/\bEXAPOST[EI]{1,2}LARI|\bPHOTAGOGIK/.test(bare)) return k('exaposteilarion');
  if (/\bEOTHINON GOSPEL\b/.test(bare)) {
    const ord = /\b(\w+) EOTHINON GOSPEL\b/.exec(bare);
    const num = /\bEOTHINON GOSPEL (\d{1,2})\b/.exec(bare);
    return k('gospel', { eothinon: (ord && ORDINALS.indexOf(ord[1]) + 1) || (num && +num[1]) || null });
  }
  // "THE FESTAL ORTHROS GOSPEL", "… (FOR ST. X)", "THE ORTHROS GOSPEL FOR THE FOREFEAST".
  if (/^(?:THE )?(?:(?:HOLY|ORTHROS|MATINS|FESTAL) )*GOSPEL(?: READING)?(?: \(FOR [^)]*\)| FOR (?:THE )?[A-Z.' ]+)?$/.test(bare)) return k('gospel', { eothinon: null });
  if (/\bAFTER (?:THE )?PSALM 50\b|\bAFTER THE GOSPEL\b|\bOPEN TO ME THE DOORS\b|\bPOST-? ?GOSPEL\b/.test(bare)) return k('afterPs50');
  if (/\bKONTAKI(?:ON|A)\b|^(?:THE )?(?:OIKOS|IKOS)\b/.test(bare)) return k('kontakion');
  if (/\bSYNAXARION\b|\bSYNAXARY\b/.test(bare)) return k('synaxarion');
  // "MAGNIFICATIONS": the Magnificat with its refrain (C.4). A magnification
  // or megalynarion before the Gospel is the polyeleos's; after it, the
  // festal ninth ode sung instead of "More honourable".
  if (/\bNINTH ODES?\b|\bODE (?:NINE|9)\b|\bINSTEAD OF (?:THE )?["']?MORE HONOU?RABLE/.test(bare)) return k('ninthOde');
  if (/\bMEGALYNARI(?:ON|A)\b|^(?:THE )?MAGNIFICATION\b(?!S)/.test(bare)) return k(afterGospel ? 'ninthOde' : 'polyeleos');
  if (/\bMAGNIFICATIONS\b|\bMAGNIFICAT\b|\bMORE HONOU?RABLE\b|\bSONG OF THE THEOTOKOS\b/.test(bare)) return k('magnificat');
  if (/\bAINOI\b|\bPRAISES\b|\bLAUDS\b/.test(bare)) return k('praises');
  // Paschaltide: the Paschal stichera with their own verses, after the Praises.
  if (/^(?:THE )?PASCHAL STICHERA$/.test(bare)) return k('paschalStichera');
  // "DOXASTICON", "THE THIRD EOTHINON DOXASTICON", "THE DOXASTICON OF ST. X".
  if (/^(?:THE )?(?:\w+ EOTHINON )?DOXASTI(?:CON|KON|CA|KA)\b/.test(bare)) return k('doxastikon');
  if (/\bTHEOTOKION\b/.test(bare)) return k('theotokion');
  if (/\bAPOSTICHA\b/.test(bare)) return k('aposticha');
  if ((m = /^(?:THE )?(GREAT|LITTLE|SMALL|LESSER|DAILY) DOXOLOGY$/.exec(bare))) return k('doxology', { great: m[1] === 'GREAT' });
  for (const [re, key] of FIXED) {
    const fm = re.exec(bare);
    if (fm) return k('fixed', { key: typeof key === 'function' ? key(fm, bare) : key });
  }
  if (/\b(?:APOLYTIKION|APOLYTIKIA|TROPARION|TROPARIA)\b/.test(bare)) {
    return k('apolytikion', { role: /\bRESURRECTIONAL\b/.test(bare) ? 'resurrection'
      : /\bDEPARTED\b/.test(bare) ? 'departed' : 'proper' });
  }
  if (/^(?:THE )?(?:GREAT )?DISMISSAL$/.test(bare)) return k('dismissal');
  return null;
}

// ── Lines ─────────────────────────────────────────────────────────────────────

/** A centred sub-label inside a group: "First Kathisma", "Second Antiphon",
 *  "Oikos", "Theotokion", "Verses" (mixed case; caps ones are headings). */
const SUB_LABEL = /^(?:The )?(?:(?:First|Second|Third|Fourth) (?:Kathisma|Antiphon|Stasis)\b.*|Oikos|Ikos|Theotokion\b.*|Verses|Sessional Hymn\b.*|Kathisma (?:Hymn )?(?:I{1,3}|IV|\d)\b.*)$/i;

const sameLine = (a, b) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/** Verses and a refrain: God is the Lord, the Magnifications. The first
 *  unlabelled line is the refrain; "(Refrain)" or a bare "Refrain" repeats it. */
function responsoryLine(g, p, line, d, ctx) {
  const items = g.items;
  const last = items[items.length - 1];
  const again = () => {
    if (!g.refrain) throw new Error(`a bare refrain with no refrain before it under "${normHeading(g.at)}"`);
    items.push({ type: 'refrain', text: g.refrain, again: true });
  };
  switch (line.kind) {
    case 'verse': {
      const after = /\s*\(\s*Refrain\s*\)\.?$/i;
      items.push({ type: 'verse', n: line.n, text: line.text.replace(after, '') });
      if (after.test(line.text)) again();
      return;
    }
    case 'refrain':
      if (!line.text) { again(); return; }
      g.refrain = line.text;
      items.push({ type: 'refrain', text: line.text });
      return;
    case 'speaker':
      // "Deacon: God is the Lord …" / "Choir: God is the Lord …": the first
      // line that is not a verse is the refrain, whoever sings it.
      // (Not the Magnifications: the priest's "Let us magnify …" is not their refrain.)
      if (g.kind === 'godIsTheLord' && !g.refrain && !items.some(i => i.type === 'verse')) g.refrain = line.text;
      items.push({ type: 'speaker', speaker: line.speaker, text: line.text });
      return;
    case 'doxology': items.push({ type: 'doxology', text: line.text }); return;
    case 'repeat':
      if (last) last.repeat = line.text; else instruction(g, { text: p.text }, d, ctx);
      return;
    case 'melody': g.melody = line.text; return;
    case 'instruction':
      // The ninth ode's megalynarion, printed in italics before each troparion
      // ("Magnify, O my soul, …"): its refrain. A parenthesis, a line ending
      // in ":" or "Instead of …" stays a rubric.
      if (g.kind === 'ninthOde' && !/^\(.*\)$/.test(line.text) && !/:\s*$/.test(line.text)
        && !/^(?:Instead of|Sung|Then|Note|Repeat)\b/i.test(line.text)) {
        if (g.refrain && sameLine(line.text, g.refrain)) { items.push({ type: 'refrain', text: g.refrain, again: true }); return; }
        g.refrain = line.text;
        items.push({ type: 'refrain', text: line.text });
        return;
      }
      instruction(g, line, d, ctx);
      return;
    default:
      if (!g.refrain) {
        g.refrain = line.text;
        items.push({ type: 'refrain', text: line.text });
      } else items.push({ type: 'hymn', text: line.text });
  }
}

/** The Gospel: printed lines before "The reading from", the reading, the lines after. */
function gospelLine(g, p, line, d, ctx) {
  const t = p.text;
  const said = line.kind === 'speaker' ? line.text : t;
  if (!g.title) {
    if (/^The reading (?:is )?from /i.test(said)) {
      g.title = said;
      g.titleSpeaker = line.kind === 'speaker' ? line.speaker : null;
      return;
    }
    if (/^\(For .*\)$/i.test(t) && !p.italic) { g.for = t.slice(1, -1); return; }
    if (line.kind === 'speaker') { g.before.push({ speaker: line.speaker, text: line.text }); return; }
    if (line.kind === 'repeat' && g.before.length) { g.before[g.before.length - 1].repeat = line.text; return; }
    if (line.kind === 'instruction' || line.kind === 'repeat') { instruction(g, line, d, ctx); return; }
    throw new Error('the Orthros Gospel: a line before "The reading from" that is neither a speaker\'s line nor a rubric');
  }
  // A title split over two bold lines: "The reading from …" / "(ref)".
  if (!g.lines.length && p.bold && !/\)\s*\.?$/.test(g.title)) { g.title += ' ' + t; return; }
  const answers = g.lines.length ? g.after : g.answer;
  if (line.kind === 'repeat' && answers.length) { answers[answers.length - 1].repeat = line.text; return; }
  if (line.kind === 'instruction' || line.kind === 'repeat') { instruction(g, line, d, ctx); return; }
  // "Priest: <the Gospel>" after the announcement's answers: the reading
  // itself, printed with its reader's name (the 2026 Sunday files).
  if (line.kind === 'speaker' && line.speaker === 'priest' && !g.lines.length) { g.lines.push(line.text); return; }
  // "Choir: Glory to Thee …" before the text answers the announcement; after it, the reading's end.
  if (line.kind === 'speaker') { answers.push({ speaker: line.speaker, text: line.text }); return; }
  if (g.after.length) throw new Error('the Orthros Gospel: text after the lines that close it');
  g.lines.push(t);
}

/** Katavasiae: "Ode N (…)." opens each ode (C.2); a paragraph without it continues the ode. */
function odeLine(g, p, line, d, ctx) {
  const items = g.items;
  const last = items[items.length - 1];
  // "Ode 9 (mark). text", "Ode 9. (mark) (mark) text": the marks (music
  // settings) are never sung text.
  const m = /^Ode\s+(\d+)\s*[.:]?\s*((?:\(\s*[^()]*?\s*\)\s*)*)[.:]?\s*(.*)$/i.exec(p.text);
  if (m) {
    const marks = [...m[2].matchAll(/\(\s*([^()]*?)\s*\)/g)].map(x => x[1]);
    items.push({ type: 'ode', n: +m[1], mark: marks.join('; ') || null, text: m[3] });
    return;
  }
  switch (line.kind) {
    case 'instruction': instruction(g, line, d, ctx); return;
    case 'repeat': if (last) last.repeat = line.text; else instruction(g, { text: p.text }, d, ctx); return;
    case 'doxology': items.push({ type: 'doxology', text: line.text }); return;
    case 'melody': g.melody = line.text; return;
    case 'label': if (!items.length) { g.cur = { label: line.text }; return; } break;
    default: break;
  }
  if (!last || last.type !== 'ode') throw new Error(`the katavasiae: a line before "Ode 1" under "${normHeading(g.at)}"`);
  last.text = last.text ? `${last.text}\n${line.text}` : line.text;
}

// ── Parse ─────────────────────────────────────────────────────────────────────

// Which reader each kind's lines go to.
const STICHERA = new Set(['apolytikion', 'doxastikon', 'theotokion', 'sessional', 'hypakoe', 'anavathmoi',
  'afterPs50', 'kontakion', 'exaposteilarion', 'praises', 'paschalStichera', 'aposticha']);
const RESPONSORY = new Set(['godIsTheLord', 'magnificat', 'ninthOde']);
const SERVICE = new Set(['fixed', 'doxology', 'synaxarion', 'polyeleos', 'memorial']);
const ONCE = new Set(['godIsTheLord', 'prokeimenon', 'gospel', 'katavasiae', 'magnificat', 'praises', 'doxology',
  'dismissal', 'synaxarion', 'hypakoe', 'anavathmoi', 'paschalStichera']);
// The part a Glory / Both-now heading (doxastikon, theotokion) joins.
const PART_OF = {
  apolytikion: null, sessional: 'sessional', hypakoe: 'hypakoe', anavathmoi: 'anavathmoi', afterPs50: 'afterPs50',
  kontakion: 'kontakia', exaposteilarion: 'exapost', praises: 'praises', paschalStichera: 'praises', aposticha: 'aposticha',
};

function parseOrthros(paras, { bilingual = false } = {}) {
  const d = { header: [], groups: [], instructions: [], notice: [], patronTroparion: null, opening: [], corrections: [] };
  const ctx = { litiaFile: false, orthros: true };
  let g = null, part = null, inNotice = false, memorial = false;
  const seen = new Set();
  const classifyHere = (t) => classifyOrthros(t, { afterGospel: seen.has('gospel') });

  // Bilingual files: the English cells, and headings set centred BOLD (not
  // underlined), read by the same rule as the bilingual Vespers files.
  const english = bilingual
    ? englishParagraphs(bilingualEnglish(paras), classifyHere, (p, s) => bilingualHeading(p, s, classifyHere))
    : englishParagraphs(paras, classifyHere);
  for (const p of english) {
    const t = p.text;
    if (p.heading) {
      if (!g && !d.groups.length) orthrosHeader(d.header);
      let c = classifyHere(t);
      // "In Tone Four" set as a heading after a hymn (bilingual): the tone of
      // the next hymn under the same heading, as in the Vespers files.
      const toneOnly = !c && g && STICHERA.has(g.kind) && splitTone(normHeading(`X ${t.replace(/\s*\(\s*\*\*.*\*\*\s*\)\s*$/, '')}`));
      if (toneOnly && toneOnly.tone && toneOnly.title === 'X') {
        const mel = /\(\s*\*\*\s*(.+?)\s*\*\*\s*\)\s*$/.exec(t);
        g.cur = { label: null, tone: toneOnly.tone, melody: mel ? mel[1] : null };
        const last = g.items[g.items.length - 1];
        if (last) last.closed = true;
        continue;
      }
      // A source label set like a heading ("For the Archangels in Tone Four"):
      // the label, as when it is plain.
      if (!c && g && STICHERA.has(g.kind) && /^(?:Also\s+)?(?:For|From)\s/i.test(t)) {
        sticheraLine(g, { ...p, center: true, underline: false }, lineOf(p), d, ctx);
        continue;
      }
      if (!c) throw new Error(`unknown heading "${normHeading(t)}"`);
      if (c.kind === 'rubric') {
        if (!g || g.kind !== 'gospel') throw new Error(`unknown heading "${normHeading(t)}"`);
        instruction(g, { kind: 'instruction', text: t.replace(/\*\*/g, '') }, d, ctx);
        continue;
      }
      if (c.kind === 'subtitle') {
        if (!g || g.kind !== 'note') throw new Error(`unknown heading "${normHeading(t)}"`);
        g.items.push({ type: 'hymn', text: t });
        continue;
      }
      if (c.kind === 'subLabel') {
        const SUB_PARTS = { sessional: 'sessional', anavathmoi: 'anavathmoi', kontakia: 'kontakion' };
        if (!g || !(Object.values(SUB_PARTS).includes(g.kind) || SUB_PARTS[g.part])) throw new Error(`unknown heading "${normHeading(t)}"`);
        // After the part's Glory / theotokion heading ("Second Kathisma" after
        // the first kathisma's theotokion): the part's next hymn group.
        if (!Object.values(SUB_PARTS).includes(g.kind)) {
          const owner = [...d.groups].reverse().find(x => x.kind === SUB_PARTS[g.part]);
          g = { ...owner, items: [], cur: null, melody: null, continued: true };
          d.groups.push(g);
        }
        const last = g.items[g.items.length - 1];
        if (last) last.closed = true;
        g.cur = { label: titleCase(c.heading), tone: c.tone };
        continue;
      }
      if (c.kind === 'fullCanon') {
        throw new Error(`"${normHeading(t)}": the full canon is printed (Holy Week Matins, Phase 6): not built`);
      }
      // After the memorial Trisagion has begun, what follows is the memorial's.
      if (memorial && ['dismissal', 'apolytikion', 'fixed'].includes(c.kind)) c = { ...c, kind: 'memorial', part: c.kind };
      if (c.kind === 'memorial') {
        if (!seen.has('praises') && !seen.has('aposticha')) throw new Error(`"${normHeading(t)}" before the Praises: this shape is not built`);
        memorial = true;
      }
      // "THE ELEVENTH EOTHINON THEOTOKION" where the exaposteilarion stands
      // (after the Magnificat or the ninth ode, before any exaposteilarion):
      // a misprint (the eothinon set has no theotokion; the other edition
      // prints EXAPOSTEILARION there). Read as the exaposteilarion, and say so.
      if (c.kind === 'theotokion' && /\bEOTHINON THEOTOKION\b/.test(normHeading(t))
        && (seen.has('magnificat') || seen.has('ninthOde')) && !seen.has('exaposteilarion') && !seen.has('praises')) {
        d.corrections.push({ heading: normHeading(t), readAs: 'exaposteilarion',
          why: 'an eothinon theotokion heading where the eothinon exaposteilarion stands' });
        c = { ...c, kind: 'exaposteilarion', heading: c.heading.replace(/\bTHEOTOKION\b/, 'EXAPOSTEILARION') };
      }
      if (ONCE.has(c.kind) && seen.has(c.kind)) throw new Error(`a second ${c.kind}: this shape is not built`);
      if (c.kind === 'paschalStichera' && !seen.has('praises')) throw new Error(`"${normHeading(t)}" before the Praises: this shape is not built`);
      seen.add(c.kind);
      // The part each heading belongs to: the apolytikia by where they stand.
      if (c.kind === 'apolytikion') {
        part = seen.has('aposticha') ? 'closing' : seen.has('doxology') ? 'afterDoxology'
          : (seen.has('sessional') || seen.has('gospel') || seen.has('afterPs50')) ? null : 'troparia';
        if (!part) throw new Error(`"${normHeading(t)}" between the kathisma hymns and the Doxology: this shape is not built`);
      } else if (c.kind === 'doxastikon' || c.kind === 'theotokion') {
        if (!part) throw new Error(`"${normHeading(t)}" outside a part with stichera or troparia: this shape is not built`);
      } else part = PART_OF[c.kind] || null;
      inNotice = false;
      g = { ...c, part, items: [], melody: c.melody || null, at: t, cur: null,
        plural: /\b(?:TROPARIA|APOLYTIKIA)\b/.test(c.heading),
        psalmsBeforeVerses: c.kind === 'praises' };
      if (c.kind === 'gospel') Object.assign(g, { before: [], title: null, titleSpeaker: null, answer: [], lines: [], after: [], for: null });
      d.groups.push(g);
      continue;
    }
    if ((NOTICE.test(t) && NOTICE_TOO.test(t)) || /^Portions of the .*Copyright/.test(t)
      || /^These texts have been prepared by the Department of Liturgics\b/i.test(t)) inNotice = true;
    if (inNotice) { d.notice.push(t); continue; }
    // A hymn's translation credit ("… The English translation is copyright ©
    // … Department of Liturgics …") printed under it: one notice line, never
    // the hymn's text. What follows it is read as usual.
    if (/(?:copyright|©)/i.test(t) && /\bDepartment of Liturgics\b/i.test(t)) { d.notice.push(t); continue; }

    const line = lineOf(p);
    // The bilingual edition prints "Let every breath" with no heading of its
    // own: once the prokeimenon's refrain has been sung again after its verse,
    // the deacon's "Let us pray to the Lord" (or "Let every breath" itself)
    // opens that fixed part, as the English edition's heading does.
    if (g && g.kind === 'prokeimenon' && g.items.some(i => i.type === 'refrain')
      && ((line.kind === 'speaker' && line.speaker === 'deacon') || /^Let every(?:thing that hath)? breath\b/i.test(line.text))) {
      g = { kind: 'fixed', key: 'letEveryBreath', heading: 'LET EVERY BREATH', tone: null, part: null, items: [],
        melody: null, at: 'LET EVERY BREATH', cur: null, unheaded: true };
      d.groups.push(g);
    }
    // "Ode 9. …" after the Magnifications' verses: the ninth katavasia,
    // printed under the Magnifications' heading. It is the katavasiae's Ode 9
    // (the base sings it in the Canon, after the Magnificat), never a
    // Magnificat verse: it joins the katavasiae, or opens them.
    if (g && g.kind === 'magnificat' && /^Ode\s+\d+\b/i.test(t) && !p.heading) {
      const kat = d.groups.find(x => x.kind === 'katavasiae');
      g = kat || { kind: 'katavasiae', heading: 'KATAVASIA', tone: g.tone, part: null, items: [], melody: null,
        at: g.at, cur: null, unheaded: true };
      if (!kat) d.groups.push(g);
    }
    // "Having beheld the Resurrection" printed under the Gospel's heading,
    // after its closing answer: the fixed hymn, as when it has its own heading.
    if (g && g.kind === 'gospel' && g.lines.length && /^(?:In that we have|Having) beheld\b/i.test(line.text)) {
      g = { kind: 'fixed', key: 'havingBeheld', heading: 'HAVING BEHELD THE RESURRECTION', tone: null, part: null,
        items: [], melody: null, at: 'HAVING BEHELD THE RESURRECTION', cur: null, unheaded: true };
      d.groups.push(g);
    }
    // The bilingual "Let every breath" (no heading): its psalm verse is set in
    // italics; it is the part's text, not a rubric.
    if (g && g.unheaded && g.key === 'letEveryBreath' && line.kind === 'instruction' && !/^\(.*\)$/.test(line.text)) {
      g.items.push({ type: 'verse', n: null, text: line.text });
      continue;
    }
    if (!g) {
      // The title block is centred; the untitled opening blessing is fixed text.
      if (p.center && !p.italic && !p.list) d.header.push(t);
      else if (line.kind === 'instruction') instruction(null, { ...line, text: t }, d, ctx);
      else d.opening.push(line.kind === 'speaker' ? { type: 'speaker', speaker: line.speaker, text: line.text } : { type: 'hymn', text: t });
      continue;
    }
    if (p.center && !p.italic && SUB_LABEL.test(t) && (STICHERA.has(g.kind) || g.kind === 'synaxarion')) {
      const last = g.items[g.items.length - 1];
      if (last) last.closed = true;
      g.cur = { label: t, tone: splitTone(normHeading(t)).tone };
      continue;
    }
    // A centred "**…**" line under the polyeleos ("End each numbered verse
    // with …"): how it is sung, a rubric.
    if (g.kind === 'polyeleos' && p.center && /^\*\*.*\*\*$/.test(t)) { instruction(g, { ...line, text: t.replace(/\*\*/g, '') }, d, ctx); continue; }
    if (g.kind === 'gospel') gospelLine(g, p, line, d, ctx);
    else if (g.kind === 'katavasiae') odeLine(g, p, line, d, ctx);
    else if (g.kind === 'prokeimenon') prokLine(g, p, line, d, ctx);
    else if (RESPONSORY.has(g.kind)) responsoryLine(g, p, line, d, ctx);
    else if (STICHERA.has(g.kind)) sticheraLine(g, p, line, d, ctx);
    else if (g.kind === 'dismissal') dismissalLine(g, p, line, d);
    else if (SERVICE.has(g.kind)) serviceLine(g, p, line, d, ctx);
    else if (g.kind === 'note') {
      // A procession printed in full (its litanies and hymns), not pointed to: not built.
      if (g.procession && line.kind === 'speaker') throw new Error(`"${normHeading(g.at)}" printed in full: this shape is not built`);
      noteLine(g, p);
    }
    else throw new Error(`no reader for "${g.kind}"`);
  }
  return d;
}

// ── Header ────────────────────────────────────────────────────────────────────

/** "Orthros on Sunday, December 20, 2026; Tone 3 / Eothinon 3", then the title
 *  and commemorations (C.3). Festal and Daily files say so in the title line. */
function orthrosHeader(lines) {
  const clean = lines.map(l => l.replace(/\*\*/g, '').trim()).filter(Boolean);
  if (!clean.length) throw new Error('no title block');
  const first = clean[0];
  if (/\bBridegroom\b|\bHoly (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\b/i.test(first)) {
    throw new Error('a Holy Week Matins file: not built');
  }
  if (/\bReaders?\b/i.test(first)) throw new Error('a reader\'s Orthros file: not built');
  if (!/\b(?:Orthros|Matins)\b/i.test(first)) throw new Error('no "Orthros" title: is this an ORTHROS file?');
  const info = { kind: /^Daily\b/i.test(first) ? 'daily' : /^Festal\b/i.test(first) ? 'festal'
      : /^Saturday\b/i.test(first) ? 'saturday' : /^Sunday\b/i.test(first) ? 'sunday' : null,
    headerDate: null, tone: null, eothinon: null, title: null, commemorations: [] };
  let rest = clean.slice(1);
  const dated = [first, rest[0] || ''].map(l => /\b([A-Za-z]+) (\d{1,2}),? (\d{4})/.exec(l));
  const m = dated[0] || dated[1];
  if (m && MONTHS[m[1].toLowerCase()]) info.headerDate = `${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(+m[2])}`;
  if (!dated[0] && dated[1]) rest = rest.slice(1);
  // "Tone N / Eothinon M": on the title line or its own.
  const all = [first, ...rest];
  const toneAt = all.findIndex(l => /\bTone (\d)\b/i.test(l));
  if (toneAt >= 0) {
    info.tone = +/\bTone (\d)\b/i.exec(all[toneAt])[1];
    const e = /\bEothinon (\d{1,2})\b/i.exec(all[toneAt]);
    if (e) info.eothinon = +e[1];
    if (toneAt > 0 && /^Tone \d\b/i.test(all[toneAt])) rest = rest.filter((_, i) => i !== toneAt - 1);
  }
  info.title = rest[0] || null;
  info.commemorations = rest.slice(1);
  return info;
}

// ── Checks ────────────────────────────────────────────────────────────────────

/**
 * The Praises: every verse is followed by a sticheron, or sung to one above
 * marked "(twice)" / "(thrice)" (C.2); the verses count by one, up or down.
 * Glory / Both now and what follows are not counted.
 */
function checkPraises(items, what) {
  const lastVerse = items.map(i => i.type).lastIndexOf('verse');
  const dox = items.findIndex((i, k) => k > lastVerse && i.type === 'doxology');
  const span = items.slice(0, dox >= 0 ? dox : items.length);
  const vs = span.map((it, i) => (it.type === 'verse' ? i : -1)).filter(i => i >= 0);
  need(vs.length, `${what}: its verses`);
  const ns = vs.map(i => span[i].n);
  if (ns.every(n => n != null) && ns.length > 1) {
    const step = ns[1] - ns[0];
    if (Math.abs(step) !== 1) throw new Error(`${what}: verse ${ns[1]} after verse ${ns[0]}`);
    ns.forEach((n, i) => { if (i && n - ns[i - 1] !== step) throw new Error(`${what}: verse ${n} after verse ${ns[i - 1]}`); });
  }
  if (span.slice(0, vs[0]).some(i => i.type === 'hymn')) throw new Error(`${what}: a sticheron before the first verse`);
  let carry = 0;
  vs.forEach((at, k) => {
    const hymns = span.slice(at + 1, k + 1 < vs.length ? vs[k + 1] : span.length).filter(i => i.type === 'hymn');
    if (hymns.length) carry = hymns.reduce((a, h) => a + times(h), 0) - 1;
    else if (carry > 0) carry--;
    else throw new Error(`${what}: verse ${span[at].n ?? k + 1} has no sticheron after it`);
  });
}

/** Katavasiae: odes in order, from 1 to 9. */
function checkOdes(items) {
  const odes = items.filter(i => i.type === 'ode');
  need(odes.length, 'the katavasiae: their odes');
  odes.forEach((o, i) => {
    if (o.n < 1 || o.n > 9) throw new Error(`the katavasiae: no Ode ${o.n}`);
    if (i && o.n <= odes[i - 1].n) throw new Error(`the katavasiae: Ode ${o.n} after Ode ${odes[i - 1].n}`);
    if (!o.text.trim()) throw new Error(`the katavasiae: Ode ${o.n} has no text`);
  });
}

// ── Output ────────────────────────────────────────────────────────────────────

const BASE_CLOSING_PRAYERS = ['it-is-good', 'trisagion-close', 'glory-now-close', 'our-father-close', 'kingdom-close'];

// Where each unplaced part belongs in the base Matins (for GL-081).
const UNPLACED = {
  sessional: { target: 'Kathisma N: each sedalen-N, after its little litany',
    why: 'the base "Kathisma N" section runs around its psalm sections; a whole-section swap would move the hymns before the psalms' },
  polyeleos: { target: 'Polyeleios (poly-*, magnification, mag-v*)',
    why: 'the Antiochian polyeleos rule is not built; the base section carries the psalms' },
  hypakoe: { target: 'after the little litany that follows the Evlogitaria (Sunday)',
    why: 'the base Matins has no Hypakoe section' },
  kontakia: { target: 'Kontakion after Ode 6 (canon-kontakion, canon-ikos)',
    why: 'the base "Kontakion" sits after Ode 3 as well as Ode 6 on a day with two commemorations; a whole-section swap would move it to Ode 3' },
  synaxarion: { target: 'after the kontakion and oikos (Ode 6)', why: 'the base Matins has no Synaxarion section' },
  katavasiae: { target: 'Canon: canon-ode{N}-katav, one per ode',
    why: 'the base "Canon" section is split by the little litanies, the kontakion and the Magnificat' },
  ninthOde: { target: 'Canon: Ode 9, instead of the Magnificat',
    why: 'the base Ode 9 sits inside the split "Canon" section' },
};

const WEEKDAY_KIND = { 0: 'sunday', 6: 'saturday' };

/** A verses-and-refrain part's items as blocks (God is the Lord, the
 *  Magnifications, the festal ninth ode). */
function responsoryBlocks(x, prefix) {
  return x.items.map((it, i) => {
    const id = `${prefix}-${i}`;
    const rep = it.repeat ? { repeat: it.repeat } : {};
    if (it.type === 'verse') return block(id, 'verse', 'reader', it.text, { ...(it.n ? { n: it.n } : {}), ...rep });
    if (it.type === 'refrain' || it.type === 'hymn') return block(id, 'hymn', 'choir', it.text, { ...(x.tone ? { tone: x.tone } : {}), ...rep });
    if (it.type === 'doxology') return block(id, 'doxology', 'choir', it.text, rep);
    return block(id, spoken(it.speaker), it.speaker, it.text, rep);
  });
}

function orthrosOf(filename, info, date, d, opts) {
  const head = orthrosHeader(d.header);
  // "Sunday Orthros" / "Saturday Orthros" (the UI's labels): the file's own
  // word when it has one, else the weekday of the date it is filed under.
  const kind = head.kind || WEEKDAY_KIND[new Date(`${date}T00:00:00Z`).getUTCDay()] || null;
  const groups = (kind) => d.groups.filter(x => x.kind === kind);
  const inPart = (prt) => d.groups.filter(x => x.part === prt);
  const one = (kind) => groups(kind)[0] || null;
  const variant = [info.transfer && 'transfer', info.bilingual && 'bilingual'].filter(Boolean).join('.') || null;

  // Every sung part has its text. "God is the Lord" may be printed as a
  // heading only ("sung as usual"): the base's verses are kept under its tone.
  for (const x of d.groups.filter(y => (STICHERA.has(y.kind) || RESPONSORY.has(y.kind) || y.kind === 'synaxarion')
    && y.kind !== 'godIsTheLord')) {
    need(x.items.some(i => ['hymn', 'speaker', 'refrain'].includes(i.type)), `the text under "${normHeading(x.at)}"`);
  }
  const gitl = one('godIsTheLord');
  const trop = inPart('troparia');
  need(trop.some(x => x.items.some(i => i.type === 'hymn')), 'the troparia');
  const prok = one('prokeimenon');
  if (prok) need(prok.refrain, 'the prokeimenon');
  const gospel = one('gospel');
  if (gospel) need(gospel.title && gospel.lines.length, 'the Orthros Gospel');
  const kat = one('katavasiae');
  if (kat) checkOdes(kat.items);
  const praises = one('praises');
  if (praises) checkPraises(inPart('praises').filter(x => x.kind === 'praises').flatMap(x => x.items), 'the Praises');
  const paschal = one('paschalStichera');
  if (paschal) checkPraises(paschal.items, 'the Paschal stichera');
  const apost = groups('aposticha');
  if (apost.length) checkStichera(apost.flatMap(x => x.items), 'the Aposticha', false);
  const dox = one('doxology');
  const afterDox = inPart('afterDoxology');
  if (afterDox.length && !dox) throw new Error('a troparion after the Doxology with no Doxology heading');
  const closing = inPart('closing');
  const mems = groups('memorial');
  const dismissal = one('dismissal');
  // A Sunday file ends at the troparion after the Doxology (it runs into the
  // Liturgy); a weekday one prints the litanies and the dismissal.
  need(gospel || kat || praises || apost.length, 'the Gospel, the katavasiae, the Praises or the Aposticha');

  const sections = {};
  const rubric = (id, x, extra = {}) => block(id, 'rubric', null, label(x), { ...(x.read ? { read: true } : {}), ...extra });
  // A group that continues its part after a Glory heading ("Second Kathisma")
  // repeats no heading.
  const partBlocks = (prt, prefix) => inPart(prt).flatMap((x, i) => [
    ...(x.continued ? [] : [rubric(`${prefix}-rubric-${i}`, x)]),
    ...itemBlocks(x, `${prefix}-${i}`, { role: ROLE[x.kind] || (x.kind === 'apolytikion' ? x.role : null) }),
  ]);

  if (gitl) {
    const sung = gitl.items.some(i => ['verse', 'refrain', 'hymn', 'speaker'].includes(i.type));
    sections['God is the Lord'] = [
      rubric('j-gitl-rubric', gitl, gitl.alleluia ? { alleluia: true } : {}),
      ...(sung ? responsoryBlocks(gitl, 'j-gitl')
        : [{ keepPrefix: 'gitl-' }]),   // only the heading printed: the base's verses under its tone
    ];
  }

  sections.Troparia = partBlocks('troparia', 'j-trop');

  if (one('anavathmoi')) sections['Antiphons of Degrees'] = partBlocks('anavathmoi', 'j-anav');

  if (prok) {
    sections['Matins Prokeimenon'] = [
      { keep: 'mat-prok-intro', optional: true },
      rubric('j-mprok-rubric', prok),
      ...prok.items.map((it, i) => {
        const id = `j-mprok-${i}`;
        const rep = it.repeat ? { repeat: it.repeat } : {};
        if (it.type === 'prok') return block(id, 'hymn', 'choir', it.text, { ...(prok.tone ? { tone: prok.tone } : {}), ...rep });
        if (it.type === 'refrain') return block(id, 'hymn', 'choir', prok.refrain);
        if (it.type === 'verse') return block(id, 'verse', 'deacon', it.text, { ...(it.n ? { n: it.n } : {}), ...rep });
        return block(id, spoken(it.speaker), it.speaker, it.text, rep);
      }),
    ];
  }

  // The Gospel's words are the KING JAMES VERSION's for the printed
  // reference (GL-152): the Guide's own text (the RSV) never enters the file,
  // and a reference the KJV cannot resolve stops the conversion.
  const scripture = [];
  if (gospel) {
    const m = /^(.*?)\s*\(([^)]*)\)\.?$/.exec(gospel.title);
    if (!m) throw new Error('the Orthros Gospel: no (reference) in its title, so no King James text');
    // Verse per paragraph, as the base's Matins Gospel (api-matins.js).
    const kjv = kjvText(m[1], m[2], 'the Orthros Gospel', { joiner: '\n\n' });
    scripture.push({ section: 'Matins Gospel', book: kjv.book, ref: kjv.ref, verses: kjv.verses.length });
    const said = (items, at) => items.map((it, k) => block(`j-mgos-${at}-${k}`, spoken(it.speaker), it.speaker, it.text,
      it.repeat ? { repeat: it.repeat } : {}));
    // The base sings the litany and exclamation before the Gospel; a file
    // that prints them replaces them.
    const printsLitany = gospel.before.some(l => /^Let us pray to the Lord\b/i.test(l.text));
    sections['Matins Gospel'] = [
      ...(printsLitany ? [] : ['gospel-intro', 'gospel-response', 'gospel-excl', 'gospel-amen'].map(id => ({ keep: id, optional: true }))),
      ...said(gospel.before, 'before'),
      block('j-mgos-ref', 'rubric', null, m[2]),
      block('j-mgos-title', 'prayer', gospel.titleSpeaker || 'priest', m[1], {
        ...(gospel.for ? { for: gospel.for } : {}), ...(gospel.eothinon ? { eothinon: gospel.eothinon } : {}) }),
      ...said(gospel.answer, 'answer'),
      block('j-mgos-text', 'prayer', 'priest', kjv.text, kjvTags(kjv)),
      ...said(gospel.after, 'after'),
    ];
  }

  if (inPart('afterPs50').length) {
    sections['Post-Gospel Stichera'] = [...partBlocks('afterPs50', 'j-pg'), { keepPrefix: 'pg-petition', optional: true }];
  }

  const mag = one('magnificat');
  if (mag) {
    sections.Magnificat = [
      rubric('j-mag-rubric', mag),
      ...responsoryBlocks(mag, 'j-mag'),
    ];
  }

  if (inPart('exapost').length) sections.Exapostilarion = partBlocks('exapost', 'j-exap');
  if (praises) sections.Lauds = partBlocks('praises', 'j-praises');

  // The Doxology's words are fixed text (GL-083); its printed tone and the
  // troparion after it are the day's.
  if (dox && dox.great) {
    sections['Great Doxology'] = [
      rubric('j-gdox-rubric', dox),
      ...['glory-shown-light', 'great-doxology', 'great-doxology-trisagion'].map(id => ({ keep: id, optional: true })),
      ...(afterDox.length ? partBlocks('afterDoxology', 'j-tad') : [{ keep: 'trop-after-dox', optional: true }]),
    ];
  } else if (afterDox.length) {
    throw new Error('a troparion after the Little Doxology: this shape is not built');
  }

  if (apost.length) sections.Aposticha = partBlocks('aposticha', 'j-apo');
  if (closing.length) {
    sections['Closing Prayers'] = [...BASE_CLOSING_PRAYERS.map(id => ({ keep: id, optional: true })),
      ...partBlocks('closing', 'j-close')];
  }

  let dismissalLead = [];
  if (dismissal && dismissal.items.length) {
    const proper = dismissal.items.findIndex(l => l.speaker === 'priest' && /^May\b/i.test(l.text));
    need(proper >= 0, 'the dismissal');
    dismissalLead = dismissal.items.splice(0, proper);
    const own = dismissal.items.map((l, i) => block(`j-dis-${i}`, spoken(l.speaker), l.speaker, l.text,
      l.slots.length ? { slots: l.slots } : {}));
    const endsWithAnswer = ['choir', 'people'].includes(dismissal.items[dismissal.items.length - 1].speaker);
    sections.Dismissal = [...BASE_DISMISSAL_LEAD.map(id => ({ keep: id })), ...own,
      ...(endsWithAnswer ? [] : [{ keep: 'dis-amen' }])];
  }

  // The parts a whole-section swap cannot place: kept whole, in printed order.
  const unplaced = [];
  const keepUnplaced = (key, xs) => {
    if (!xs.length) return;
    unplaced.push({ part: key, headings: xs.map(x => titleCase(x.heading)), placed: false, ...UNPLACED[key],
      blocks: xs.flatMap((x, i) => {
        const prefix = `j-${key}-${i}`;
        if (x.kind === 'katavasiae') {
          return [rubric(`${prefix}-rubric`, x), ...x.items.map((it, k) => (it.type === 'ode'
            ? block(`${prefix}-ode${it.n}`, 'hymn', 'choir', it.text, { ode: it.n, ...(it.mark ? { mark: it.mark } : {}),
              ...(x.tone ? { tone: x.tone } : {}), ...(it.repeat ? { repeat: it.repeat } : {}) })
            : block(`${prefix}-${k}`, 'doxology', 'choir', it.text)))];
        }
        if (RESPONSORY.has(x.kind)) return [rubric(`${prefix}-rubric`, x), ...responsoryBlocks(x, prefix)];
        return [...(x.continued ? [] : [rubric(`${prefix}-rubric`, x)]), ...itemBlocks(x, prefix, { role: ROLE[x.kind] || null })];
      }) });
  };
  keepUnplaced('sessional', inPart('sessional'));
  keepUnplaced('polyeleos', groups('polyeleos'));
  keepUnplaced('hypakoe', inPart('hypakoe'));
  keepUnplaced('kontakia', inPart('kontakia'));
  keepUnplaced('synaxarion', groups('synaxarion'));
  keepUnplaced('katavasiae', groups('katavasiae'));
  keepUnplaced('ninthOde', groups('ninthOde'));

  const fixed = {};
  const fixedKey = (key) => { let k = key, n = 2; while (fixed[k]) k = `${key}-${n++}`; return k; };
  if (d.opening.length) {
    fixed.opening = { heading: 'Opening', placed: false, blocks: itemBlocks({ items: d.opening }, 'j-fixed-opening') };
  }
  for (const x of [...groups('fixed'), ...groups('doxology')]) {
    const key = fixedKey(x.kind === 'doxology' ? (x.great ? 'greatDoxology' : 'littleDoxology') : x.key);
    fixed[key] = { heading: titleCase(x.heading), placed: false, blocks: itemBlocks(x, `j-fixed-${key}`) };
  }
  const psalms = praises ? praises.items.filter(i => i.type === 'psalm') : [];
  if (psalms.length) {
    fixed.praisesPsalms = { heading: titleCase(praises.heading), placed: false,
      blocks: psalms.map((it, i) => block(`j-fixed-praises-${i}`, it.speaker ? spoken(it.speaker) : 'prayer',
        it.speaker || 'reader', it.text)) };
  }

  return {
    _source: `Antiochian Online Liturgical Guide, ${path.basename(filename)}`,
    _notice: d.notice.join('\n') || null,
    _input: opts.input || null,
    date, jurisdiction: 'antiochian', service: 'matins',
    variant,
    file: { type: info.type, family: info.family, bilingual: info.bilingual, duplicate: info.duplicate },
    header: d.header,
    headerDate: head.headerDate,
    orthros: kind,
    tone: head.tone, eothinon: head.eothinon, title: head.title, commemorations: head.commemorations,
    patron: {
      troparion: d.patronTroparion,
      dismissal: !!sections.Dismissal && dismissal.items.some(l => l.slots.length > 0),
    },
    doxology: dox ? { great: dox.great, tone: dox.tone || null } : null,
    // The Gospel's words are the KJV's, by reference (GL-152), not the Guide's.
    scripture: { translation: 'King James Version', readings: scripture },
    instructions: d.instructions,
    ...(d.corrections.length ? { headingCorrections: d.corrections } : {}),
    notes: d.groups.filter(x => x.kind === 'note').map(x => ({ heading: titleCase(x.heading), lines: x.items.map(it => it.text) })),
    fixed,
    unplaced,
    memorial: mems.length ? { after: 'Orthros', placed: false, blocks: mems.flatMap((x, i) => headed(x, 'j-mem', i)) } : null,
    dismissalLead: dismissalLead.length ? {
      placed: false, why: 'the base Dismissal sings these itself',
      blocks: dismissalLead.map((l, i) => block(`j-dis-lead-${i}`, spoken(l.speaker), l.speaker, l.text)),
    } : null,
    sections,
  };
}

/** Entry point from scripts/antiochian-convert.js. */
function orthrosPropers(paras, filename, info, date, opts = {}) {
  return orthrosOf(filename, info, date, parseOrthros(paras, { bilingual: info.bilingual }), opts);
}

module.exports = { orthrosPropers, classifyOrthros, checkPraises, checkOdes, UNPLACED, BASE_CLOSING_PRAYERS };
