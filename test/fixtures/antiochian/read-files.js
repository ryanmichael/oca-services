'use strict';

// Synthetic Antiochian Guide "Divine Liturgy Variables" (READ) files, one per
// shape in projects/antiochian-liturgy/research/guide-inventory.md (C.2-C.5).
// They copy the LAYOUT of a Guide RTF (Word direct formatting: centred,
// underlined, bold, italic, sizes, lists, bilingual tables); every word in
// them is made up. The real texts are licensed and never enter git.

// ── A synthetic Word RTF ──────────────────────────────────────────────────────

const esc = (t) => t.replace(/[\\{}]/g, c => `\\${c}`)
  .replace(/[^\x00-\x7F]/gu, c => `\\u${c.codePointAt(0) > 32767 ? c.codePointAt(0) - 65536 : c.codePointAt(0)}?`);
// Word wraps runs in revision groups and font triplets; so do we.
const run = (t, ctl = '') => `{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 ${ctl}\\insrsid1234\\hich\\af0\\dbch\\af0\\loch\\f0 ${esc(t)}}`;
const para = (align, body, size = 24) => `\\pard\\plain \\ltrpar\\${align}\\li0\\ri0\\widctlpar\\fs${size} ${body}\\par\n`;

const TITLE = (t) => para('qc', run(t, '\\b'), 28);
const SMALL = (t) => para('qc', run(t), 18);
const H     = (t) => para('qc', run(t, '\\ul'));               // a section heading
const HCAPS = (t) => para('qc', run(t, '\\ul\\caps'));         // \caps over mixed-case source
const SUB   = (t) => para('qc', run(t, '\\b'), 28);            // bold 14 pt sub-title
const C     = (t) => para('qc', run(t));                       // centred plain
const CB    = (t) => para('qc', run(t, '\\b'));                // centred bold (reading intro)
const CI    = (t) => para('qc', run(t, '\\i'));                // centred italic (prokeimenon)
const P     = (t) => para('ql', run(t));
const I     = (t) => para('ql', run(t, '\\i'));                // a rubric
const LI    = (t) => `\\pard\\plain \\ltrpar\\ql\\ls1\\ilvl0\\fs24 {\\listtext\\'b7\\tab}${run(t, '\\i')}\\par\n`;
const MELODY = (t) => para('ql', `${run('(** ')}${run(t, '\\i')}${run(' **)')}`);
const SPK   = (who, ...parts) => para('ql', `${run(`${who}: `)}${parts.join('')}`);
const NOTICE = (t) => para('ql', run(t), 20);
const VERSE = (n, t) => para('ql', `${run(`Verse ${n}.`, '\\b\\i')}${run(` ${t}`, '\\i')}`);
const REFRAIN = (...parts) => para('ql', `${run('Refrain', '\\b\\i')}${run(': ')}${parts.join('')}`);
const GLORY = (t = 'Glory placeholder. Both now placeholder.') => para('ql', run(t, '\\i'));
const ROW = (en, ar) => `\\trowd\\trgaph108\\cellx4500\\cellx9000\\pard\\plain \\ltrpar\\ql\\intbl\\fs24 ${run(en)}\\cell `
  + `\\pard\\plain \\rtlpar\\qr\\intbl\\fs24 {\\rtlch\\fcs1 \\af1 \\ltrch\\fcs0 \\f1 ${ar}}\\cell \\trowd\\row\n`;
const ARABIC = "\\'c7\\'e1\\'e1\\'e5";                          // four cp1256 letters

const doc = (...body) => ['{\\rtf1\\ansi\\ansicpg1252\\uc1\\deff0',
  '{\\fonttbl{\\f0\\froman\\fcharset0 Times New Roman;}{\\f1\\fnil\\fcharset178 Arabic Font;}}',
  '{\\colortbl;\\red0\\green0\\blue0;\\red0\\green0\\blue255;}',
  '{\\*\\generator Synthetic;}{\\info{\\title not text}}',
  '{\\footerr \\pard\\plain \\qc Footer words never read\\par}\n',
  ...body, '}'].join('');

/** The reading block every READ file ends with; parts can be swapped. */
const READINGS = ({ epistleTitle = [CB('The reading from the Epistle of St. Paul to the Romans. (1:2-3)')] } = {}) => [
  H('THE EPISTLE'), C('(For the synthetic day)'), CI('refrain words'), CI('verse words'),
  ...epistleTitle, P('epistle body one'), P('epistle body two'),
  H('THE GOSPEL'), C('(For the synthetic week)'),
  CB('The reading from the Holy Gospel according to St. John. (4:5)'), P('gospel body'),
];
const DISMISSAL = [
  H('THE DISMISSAL'),
  SPK('Priest', run('May delta, ', '\\i'), run('by the prayers of ')),
  P('our holy and epsilon.'),
  SPK('Priest', run('Through zeta and '), run('(patron saint of the church)', '\\i'), run(' and eta.')),
  SPK('Choir', run('Amen.')),
];
const COPYRIGHT = [NOTICE('Portions of the texts are Copyright of nobody; used with permission.'),
  NOTICE('A second credit line.')];

const ordinarySunday = () => doc(
  TITLE('Divine Liturgy Variables on Sunday, January 3, 1999'),
  C('Tone 4 / Eothinon 7'), C('Synthetic Sunday'), SMALL('Synthetic commemoration'),
  LI('Instruction before the hymns.'), P('A plain left-aligned rubric.'),
  H('RESURRECTIONAL APOLYTIKION IN TONE FOUR'), P('alpha & omega'),
  H('APOLYTIKION OF THE SECOND THING IN TONE TWO'), C('For St. Nobody in Tone Two'),
  MELODY('melody words'), P('beta'),
  LI('Now sing the synthetic hymn of the patron of this place.'),
  H('KONTAKION OF THE THIRD THING IN TONE THREE'), GLORY(), P('gamma'), I('(thrice)'),
  ...READINGS(),
  LI('The service continues as usual.'),
  ...DISMISSAL, ...COPYRIGHT);

const greatFeast = () => doc(
  TITLE('Divine Liturgy Variables on August 6'), C('The Synthetic Feast'),
  H('THE FIRST ANTIPHON'), VERSE(1, 'first verse words'),
  REFRAIN(run('first refrain words')), VERSE(2, 'second verse words'), REFRAIN(),
  GLORY(), I('(Refrain)'),
  H('THE SECOND ANTIPHON'), VERSE(1, 'third verse words'),
  REFRAIN(run('O placeholder, '), run('variable phrase', '\\ul'), run(', save us.')),
  VERSE(2, 'fourth verse words (Refrain)'),
  GLORY(), P('O Only-begotten placeholder hymn'),
  H('THE THIRD ANTIPHON'), VERSE(1, 'fifth verse words'), REFRAIN(run('the feast apolytikion as refrain')),
  H('THE EISODIKON (ENTRANCE HYMN) OF THE SYNTHETIC FEAST'),
  SPK('Deacon', run('entrance verse words')), P('entrance refrain words'),
  H('APOLYTIKION OF THE SYNTHETIC FEAST IN THE GRAVE TONE'), P('feast apolytikion words'),
  LI('Do NOT sing the hymn of the patron of this place today.'),
  H('KONTAKION OF THE SYNTHETIC FEAST IN TONE SEVEN'), P('feast kontakion words'),
  ...READINGS(),
  H('MEGALYNARION OF THE SYNTHETIC FEAST'), I('Instead of the usual hymn, sing:'), P('megalynarion words'),
  H('KOINONIKON (COMMUNION HYMN) OF THE SYNTHETIC FEAST'), P('koinonikon words'),
  I('Post-Communion Hymn: sing the following.'), P('post-communion words'),
  ...DISMISSAL, ...COPYRIGHT);

const paschal = () => doc(
  TITLE('Divine Liturgy Variables for'), TITLE('Synthetic Paschal Sunday'),
  H('VARIOUS ARRANGEMENTS OF “CHRIST IS RISEN”'), P('arrangement link words'),
  H('THE FIRST ANTIPHON'), VERSE(1, 'paschal verse'), REFRAIN(run('paschal refrain')),
  H('THE EISODIKON (ENTRANCE HYMN) OF PASCHA'), P('paschal entrance words'),
  H('RESURRECTIONAL APOLYTIKION IN TONE ONE'), P('resurrection words'),
  LI('Now sing the hymn of the patron of this place.'),
  H('KONTAKION OF PASCHA IN THE PLAGAL OF THE FOURTH TONE'), P('paschal kontakion words'),
  H('THE ANTI-TRISAGION HYMN'), P('anti-trisagion words'), GLORY('Glory placeholder.'), P('anti-trisagion end'),
  ...READINGS(),
  H('INSTEAD OF “IT IS TRULY MEET”'), P('paschal megalynarion words'),
  H('KOINONIKON (COMMUNION HYMN) FOR PASCHA'), H('IN TONE EIGHT'), P('paschal koinonikon words'),
  ...DISMISSAL, ...COPYRIGHT);

const lentenBasil = () => doc(
  TITLE('Divine Liturgy Variables on Sunday, March 22, 1998'), C('Tone 8 / Eothinon 4'),
  C('Synthetic Lenten Sunday'), C('**Divine Liturgy of St. Basil the Great**'),
  H('RESURRECTIONAL APOLYTIKION IN TONE EIGHT'), P('lent resurrection words'),
  H('APOLYTIKON OF THE SYNTHETIC FATHER IN TONE EIGHT'), P('lent saint words'),          // misspelt (edge case 2): read, and labelled, as the keyword
  LI('Now sing the hymn of the patron of this place.'),
  HCAPS('Kontakion for Sundays in Great Lent'), HCAPS('in Tone Eight'),                    // wrapped + \caps (edge case 1)
  P('lent kontakion words'),
  ...READINGS({ epistleTitle: [CB('The reading from the Epistle of St. Paul to the Romans'), CB('(6:13-20)')] }),
  H('ST. BASIL LITURGY MEGALYNARION'), P('basil megalynarion words'),
  ...DISMISSAL, ...COPYRIGHT);

const crossSunday = () => doc(
  TITLE('Divine Liturgy Variables on Sunday, March 15, 1998'), C('Tone 7 / Eothinon 3'),
  C('Synthetic Cross Sunday'),
  H('RESURRECTIONAL APOLYTIKION IN TONE SEVEN'), P('cross resurrection words'),
  H('APOLYTIKION OF THE CROSS IN TONE ONE'), P('cross apolytikion words'),
  LI('Now sing the hymn of the patron of this place.'),
  H('KONTAKION OF THE CROSS IN TONE SEVEN'), P('cross kontakion words'),
  H('THE ANTI–TRISAGION HYMN'), P('cross anti-trisagion words'),
  ...READINGS(),
  H('KOINONIKON (COMMUNION HYMN) FOR THE CROSS'), P('cross koinonikon words'),
  SUB('Procession of the Holy Cross'), SUB('As done on the Third Sunday of Synthetic Lent'),     // a sub-title of the note
  I('See the procession file.'),
  ...DISMISSAL, ...COPYRIGHT);

const annunciation = () => doc(
  TITLE('Divine Liturgy Variables on March 25'), C('Synthetic Annunciation'),
  H('APOLYTIKION OF THE ANNUNICATION IN TONE FOUR'), P('annunciation apolytikion words'),
  H('KONTAKION OF THE ANNUNCIATION IN TONE EIGHT'), P('first kontakion words'),
  H('KONTAKION OF THE AKATHIST SATURDAY IN TONE EIGHT'), P('second kontakion words'),
  ...READINGS(),
  ...DISMISSAL,
  H('NOTE'), I('A synthetic note about the second kontakion.'),
  ...COPYRIGHT);

const bilingual = () => doc(
  TITLE('Divine Liturgy Variables on Sunday, January 3, 1999'), C('Tone 4 / Eothinon 7'), C('Synthetic Sunday'),
  `\\trowd\\cellx4500\\cellx9000\\pard\\plain \\ltrpar\\qc\\intbl\\fs24 ${run('RESURRECTIONAL APOLYTIKION IN TONE FOUR', '\\ul')}\\cell `
    + `\\pard\\plain \\rtlpar\\qc\\intbl {\\rtlch\\fcs1 \\af1 \\ltrch\\fcs0 \\f1\\ul ${ARABIC}}\\cell \\trowd\\row\n`,
  ROW('english apolytikion words', ARABIC),
  ROW('english apolytikion line two', `${ARABIC} ${ARABIC}`),
  ROW('english apolytikion line three', '12:3'),                                       // a right cell with no Arabic letters
  H('KONTAKION OF THE THIRD THING IN TONE THREE'), ROW('english kontakion words', ARABIC),
  ...READINGS(),
  para('qc', `{\\rtlch\\fcs1 \\af1 \\ltrch\\fcs0 \\f1 ${ARABIC} ${ARABIC}}`),            // the Arabic reading block
  H('THE DISMISSAL'),
  ROW('Priest: english dismissal words', ARABIC), ROW('Choir: Amen.', ARABIC),
  ...COPYRIGHT);

// ── Shapes found when the 57 files of 2026 were converted (review, 12-19) ─────

/** A saint's weekday: "(For …)" printed IN the reading headings, a melody after
 *  a heading, a centred (NOTE: …) line and ONE prokeimenon paragraph holding
 *  refrain and verse as two sentences (the refrain carries a "!" inside it). */
const saintWeekday = () => doc(
  TITLE('Divine Liturgy Variables on Thursday, April 22, 1999'), TITLE('Synthetic Weekday'),
  H('APOLYTIKION OF ST. NOBODY IN TONE THREE (**melody words**)'), P('weekday apolytikion words'),
  H('KONTAKION OF THE SYNTHETIC WEEK IN TONE EIGHT'), P('weekday kontakion words'),
  H('THE EPISTLE (For St. Nobody)'), C('(NOTE: A synthetic note about the verse.)'),
  CI('Refrain words, O placeholder! More refrain words. Verse words follow here.'),
  CB('The reading from the Acts of the Apostles. (1:2-3)'), P('weekday epistle body'),
  H('THE GOSPEL (For St. Nobody)'), CB('The reading from the Holy Gospel according to St. John. (4:5)'), P('weekday gospel body'),
  H('KOINONIKON (COMMUNION HYMN) FOR ST. NOBODY IN TONE EIGHT'), C('weekday koinonikon words'),
  ...DISMISSAL, ...COPYRIGHT);

/** A Soul Saturday: after the koinonikon, the memorial Trisagion (its own
 *  service: troparia, litany, prayer), then the whole ending under "THE GREAT
 *  DISMISSAL". `opening: false` drops the "… TRISAGION" heading (some files
 *  start at the troparia). */
const soulSaturday = ({ opening = true } = {}) => doc(
  TITLE('Divine Liturgy Variables on Saturday, February 13, 1999'), TITLE('Synthetic Saturday of Souls'),
  H('APOLYTIKION OF SOULS SATURDAY IN TONE EIGHT'), P('souls apolytikion words'),
  LI('Now sing the hymn of the patron of this place.'),
  H('KONTAKION FOR THE DEPARTED IN TONE EIGHT'), P('souls kontakion words'),
  ...READINGS(),
  H('KOINONIKON (COMMUNION HYMN) FOR SOULS SATURDAY IN TONE EIGHT'), C('souls koinonikon words'),
  LI('After the usual blessing, a memorial service follows.'),
  ...(opening ? [H('SOULS SATURDAY TRISAGION'), I('A synthetic rubric about the memorial table.')] : []),
  H('TROPARIA FOR THE DEPARTED IN TONE FOUR'), P('first memorial troparion'), P('second memorial troparion'),
  GLORY('Glory placeholder.'), P('third memorial troparion'),
  H('THE LITANY FOR THE DEPARTED'), SPK('Deacon', run('first petition words')),
  I('The choir answers each petition.'), P('second petition words'), SPK('Choir', run('choir answer words')),
  H('THE PRAYER FOR THE DEPARTED'), SPK('Priest', run('memorial prayer words')), SPK('Choir', run('Amen.')),
  P('closing memorial words. (thrice)'),
  H('THE GREAT DISMISSAL'),
  SPK('Deacon', run('lead petition words')), SPK('Choir', run('lead answer words')),
  SPK('Priest', run('lead blessing words')),
  SPK('Priest', run('May theta, by the prayers of iota.')),
  SPK('Priest', run('Through kappa.')), SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

/** Notes for the clergy after the readings and after the dismissal: a sermon
 *  (bold 14 pt heading and byline) and a special note (** in the heading). */
const withNotes = () => doc(
  TITLE('Divine Liturgy Variables on Thursday, November 25, 1999'), TITLE('Synthetic Thanksgiving'),
  H('APOLYTIKION FOR THE SYNTHETIC DAY IN TONE THREE'), P('day apolytikion words'),
  H('KONTAKION OF THE SYNTHETIC DAY IN TONE THREE'), P('day kontakion words'),
  ...READINGS(),
  LI('If pastors wish, a synthetic sermon may be read.'),
  SUB('“Synthetic Title!” A Sermon for a Synthetic Day'), SUB('By Fr. Nobody Placeholder'),
  P('+ first sermon words'), P('+ second sermon words'),
  LI('The service continues as usual.'),
  H('KOINONIKON (COMMUNION HYMN) FOR THURSDAYS IN TONE EIGHT'), P('day koinonikon words'),
  ...DISMISSAL,
  H('**SPECIAL NOTE ON THE SYNTHETIC FAST**'), P('fast note words'),
  ...COPYRIGHT);

// ── Weekday shapes (GL-086) ───────────────────────────────────────────────────
// What the real feast and weekday files print, unlike the labelled fixtures
// above: each antiphon psalm verse a PLAIN paragraph (no "Verse N."), the
// refrain once ("Refrain: …", plain) after the first verse and "(Refrain)"
// after the later ones, and the doxology as a cue paragraph with either
// "(Refrain)" or the opening words of "O only-begotten Son" after it. Only
// the opening words of Psalms 91, 92 and 94 are real (the weekday template
// is recognised by them); every other word is made up.

const CUE_REFRAIN = 'Glory… Both now… (Refrain)';
const CUE_ONLY_BEGOTTEN = 'Glory… Both now… O, only begotten placeholder…';

/** The daily antiphons printed in full, as the archive's Thanksgiving files
 *  do: a weekday whose file prints all three antiphons. `incipits` swaps the
 *  psalms' opening words (a feast's antiphons on a weekday); `only` lists the
 *  antiphons printed; `firstCue` / `onlyBegotten` the First / Second
 *  Antiphon's last line (`italicCue` sets the First's in italic, as 11 files
 *  do); `rubric: false` drops the entrance rubric; `thirdRubrics` adds rubric
 *  lines after it. The Second Antiphon refrain has an underlined (variable)
 *  part. */
const dailyAntiphonsDay = ({
  title = 'Divine Liturgy Variables on Thursday, November 25, 1999',
  incipits = ['It is good to give praise', 'The Lord is King', 'Come, let us rejoice'],
  only = [1, 2, 3], rubric = true, thirdRubrics = [],
  firstCue = CUE_REFRAIN, italicCue = false, onlyBegotten = CUE_ONLY_BEGOTTEN,
} = {}) => doc(
  TITLE(title), TITLE('Synthetic Civic Day'),
  ...(only.includes(1) ? [H('THE FIRST ANTIPHON'), P(`${incipits[0]} placeholder, daily verse one.`),
    P('Refrain: daily first refrain words.'), P('Daily verse two words. (Refrain)'), (italicCue ? I : P)(firstCue)] : []),
  ...(only.includes(2) ? [H('THE SECOND ANTIPHON'), P(`${incipits[1]} placeholder, daily verse three.`),
    para('ql', `${run('Refrain: daily second refrain ')}${run('variable words', '\\ul')}${run(': Alleluia.')}`),
    P('Daily verse four words. (Refrain)'),
    P('Glory and riches placeholder, daily verse five. (Refrain)'), P(onlyBegotten)] : []),
  ...(only.includes(3) ? [H('THE THIRD ANTIPHON'), P(`${incipits[2]} placeholder, daily verse six; daily verse seven.`),
    ...(rubric ? [LI('During the little entrance, after the verses of the third antiphon, chant the apolytikion '
      + 'of the day. The eisodikon (entrance hymn) is “placeholder… wondrous in the saints…” as on ordinary weekdays.')] : []),
    ...thirdRubrics.map(t => LI(t))] : []),
  H('APOLYTIKION FOR THE SYNTHETIC CIVIC DAY IN TONE THREE'), P('civic day apolytikion words'),
  H('KONTAKION OF THE SYNTHETIC CIVIC DAY IN TONE THREE'), P('civic day kontakion words'),
  ...READINGS(),
  H('KOINONIKON (COMMUNION HYMN) FOR THURSDAYS IN TONE EIGHT'), P('thursday koinonikon words'),
  ...DISMISSAL, ...COPYRIGHT);

const WEEKDAY_RUBRIC = {
  named: 'During the little entrance, chant the apolytikion of St. Nobody. The eisodikon (entrance hymn) is '
    + '“placeholder… wondrous in the saints…” as on ordinary weekdays. Now sing these hymns in the following order.',
  plain: 'During the Little Entrance, sing the apolytikion of St. Nobody. Then, the following:',
};

/** A weekday saint: the Second Antiphon refrain alone, CENTRED, no verses;
 *  the Little Entrance rubric after it (`rubric` replaces its words); the
 *  weekday eisodikon printed under its own heading (`eisodikon: 'printed'`),
 *  the heading with nothing under it (`'heading-only'`), only named in the
 *  rubric (`'named'`, the newer files), or neither (`'none'`).
 *  `troparionRubric` prints a rubric line under the apolytikion. */
const ordinaryWeekday = ({
  title = 'Divine Liturgy Variables on Friday, January 22, 1999', eisodikon = 'printed',
  rubric = null, troparionRubric = null,
} = {}) => doc(
  TITLE(title), TITLE('Synthetic Apostle'), SMALL('Synthetic commemoration'),
  H('THE SECOND ANTIPHON'), C('Save us placeholder, the day\'s own weekday refrain: Alleluia.'),
  LI(rubric || (eisodikon === 'named' ? WEEKDAY_RUBRIC.named : WEEKDAY_RUBRIC.plain)),
  ...(eisodikon === 'printed'
    ? [H('THE EISODIKON (ENTRANCE HYMN) OF ORDINARY WEEKDAYS'), P('weekday eisodikon words, wondrous placeholder.'),
      LI('Now sing these hymns in the following order.')]
    : eisodikon === 'heading-only' ? [H('THE EISODIKON (ENTRANCE HYMN) OF ORDINARY WEEKDAYS')] : []),
  H('APOLYTIKION OF ST. NOBODY IN TONE FOUR'), P('weekday saint apolytikion words'),
  ...(troparionRubric ? [LI(troparionRubric)] : []),
  LI('Now sing the synthetic hymn of the patron of this place.'),
  H('KONTAKION OF ST. NOBODY IN TONE TWO'), P('weekday saint kontakion words'),
  ...READINGS(),
  H('KOINONIKON (COMMUNION HYMN) FOR THE APOSTLE IN TONE EIGHT'), P('apostle koinonikon words'),
  ...DISMISSAL, ...COPYRIGHT);

module.exports = {
  // builders
  esc, run, para, doc, TITLE, SMALL, H, HCAPS, SUB, C, CB, CI, P, I, LI, MELODY, SPK, NOTICE,
  VERSE, REFRAIN, GLORY, ROW, ARABIC, READINGS, DISMISSAL, COPYRIGHT,
  // one file per shape
  ordinarySunday, greatFeast, paschal, lentenBasil, crossSunday, annunciation, bilingual,
  saintWeekday, soulSaturday, withNotes,
  // GL-086: the weekday shapes
  CUE_REFRAIN, CUE_ONLY_BEGOTTEN, dailyAntiphonsDay, ordinaryWeekday,
};
