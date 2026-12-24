'use strict';

// Synthetic Antiochian Guide files for Little Compline of the Lenten evenings
// (GL-096): the Akathist file of Fridays 1-4, the fifth Friday's, the 5th
// week's Great Canon (MON / WED / THUR) and the eve of Lazarus Saturday. They
// copy the LAYOUT of the Guide's RTFs (centred bold or underlined headings,
// "1. OIKOS" stanzas under a stasis headed with its Friday, italic rubrics
// and refrains, the choice rubrics, the one Compline Gospel); every hymn,
// prayer and rubric in them is made up. The real texts are licensed and never
// enter git.
//
// The Gospel paragraph is the one exception to "made up": the converter
// checks that the printed text IS its reference (a 3-word-run overlap with
// the King James Version), so it is the KJV's own words (public domain, from
// the repo's verse store) behind a synthetic marker, GUIDE_MARK. The
// converter must keep neither: the marker proves no Guide word survives.
//
// Each builder takes `omit` (parts left out) and `v` (layout variants), each
// one a shape the converter must refuse or place; the names are listed on the
// builder.

const path = require('node:path');
const { run, para, doc, TITLE, H, C, CB, P, I, LI, SPK, NOTICE } = require('./read-files');
const { versesOf, parseRef } = require(path.join(__dirname, '..', '..', '..', 'scripts', 'lib', 'kjv'));

const GUIDE_MARK = 'GL096 GUIDE GOSPEL MARKER WORDS';
const S = (tag) => `GL096 synthetic ${tag}`;
const kjv = (book, ref) => versesOf(parseRef(ref, book)).map(v => v.text).join(' ');
const GOSPEL = { book: 'JHN', ref: '15:1-7', printed: 'Saint John (15:1-7)' };
/** A heading set flush left, underlined, in capitals (the fifth Friday's first apolytikion). */
const LEFT_HEADING = (t) => para('ql', run(t, '\\ul'));
/** A centred bold italic line ("Verses", "The first reader"): a rubric. */
const CBI = (t) => para('qc', run(t, '\\b\\i'));
/** A list line in plain type: a rubric all the same. */
const LP = (t) => `\\pard\\plain \\ltrpar\\ql\\ls1\\ilvl0\\fs24 {\\listtext\\'b7\\tab}${run(t)}\\par\n`;
/** An italic, underlined list line (the Great Canon's NOTE): a rubric, never a heading. */
const LIU = (t) => `\\pard\\plain \\ltrpar\\ql\\ls1\\ilvl0\\fs24 {\\listtext\\'b7\\tab}${run(t, '\\i\\ul')}\\par\n`;

const ORD = ['FIRST', 'SECOND', 'THIRD', 'FOURTH'];
const WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
const AKATHIST_ODES = [1, 3, 4, 5, 6, 7, 8, 9];

const NAME = {
  akathist14: 'Little-Compline-AKATHIST-1-4.rtf',
  akathist5: 'Little-Compline-AKATHIST-5.rtf',
  monday: 'Little Compline Fifth MON.rtf',
  wednesday: 'Little Compline Fifth WED.rtf',
  thursday: 'Little Compline Fifth THUR.rtf',
  lazarus: '1-Laz-Sat-COMPLINE.rtf',
};

const notice = () => [NOTICE('Copyright synthetic, nobody.'), NOTICE('Portions of the synthetic texts are used with permission.')];

/** What every file prints before its canon. */
const opening = (title, v = []) => [
  ...(v.includes('unknownFirst') ? [H('THE SYNTHETIC UNHEARD-OF OPENING')] : []),
  TITLE(title), TITLE('**Instructions**'),
  I(S('instructions rubric')),
  SPK('Priest', run(S('opening blessing'))), SPK('Choir', run('Amen.')),
  P(S('opening prayer')),
  // The bilingual editions set their headings bold, not underlined ('boldPsalm').
  v.includes('boldPsalm') ? CB('PSALM 50') : H('PSALM 50'), P(S('psalm fifty')),
  H('THE LITTLE DOXOLOGY (Plain Reading)'), P(`+ ${S('little doxology one')}`), P(`+ ${S('little doxology two')}`),
  H('THE NICENE-CONSTANTINOPOLITAN CREED'), SPK('People', run(S('creed'))),
];

/** An ode of a canon: the heirmos, troparia with their italic refrain, the Glory and Both now. `extra` goes after the heirmos. */
const ode = (n, tag, refrain = 'Most-holy synthetic, save us!', extra = []) => [
  H(`ODE ${WORDS[n - 1]}`),
  P(S(`${tag} ode ${n} heirmos`)), ...extra, I(refrain), P(S(`${tag} ode ${n} troparion`)),
  I('Glory to the Father, synthetic.'), P(S(`${tag} ode ${n} triadikon`)),
  I('Both now and ever, synthetic.'), P(S(`${tag} ode ${n} theotokion`)),
];

/** A stasis of the Akathist: six stanzas (odd an oikos, even a kontakion), each marked with its stasis. */
const stanzas = (k, { style = 'numbered', extraFirst = false } = {}) => {
  const out = [];
  for (let n = 6 * (k - 1) + 1; n <= 6 * k; n++) {
    const word = n % 2 ? 'OIKOS' : 'KONTAKION';
    out.push(H(style === 'numbered' ? `${n}. ${word}` : `OIKOS ${n}`),
      SPK('Priest', run(S(`stasis ${k} stanza ${n}`))),
      ...(n % 2 ? [P(`+ ${S(`stasis ${k} hail ${n}`)}`), SPK('Choir', run(S('bride refrain')))] : [SPK('Choir', run('Alleluia.'))]));
  }
  if (extraFirst) out.push(H('OIKOS 1'), SPK('Priest', run(S('stasis 4 stanza 1 again'))), SPK('Choir', run(S('bride refrain'))));
  return out;
};

const kontakion = (n = '') => [H('KONTAKION FOR THE ANNUNCIATION IN TONE EIGHT'), P(S(`champion kontakion ${n}`)), LI(S(`rubric after the kontakion ${n}`))];

const trisagion = () => [H('THE TRISAGION PRAYERS'), SPK('People', run(S('trisagion'))), I('Glory to the Father, synthetic.'),
  SPK('Priest', run(S('for thine is the kingdom'))), SPK('Choir', run('Amen.'))];

const afterKontakion = () => [SPK('Choir', run(S('lord have mercy forty'))), SPK('Reader', run(S('prayer of the hours')))];

const closing = () => [
  H('PRAYER OF PAUL THE SYNTHETIC TO THE MOST HOLY THEOTOKOS'), P(S('paul')), SPK('Reader', run('Amen.')),
];

const dismissal = (solea = true) => [
  ...(solea ? [LI(S('standing on the solea'))] : []),
  H('THE DISMISSAL'), SPK('Priest', run(S('dismissal'))), SPK('Choir', run('Amen.')),
  H('THEOTOKION IN TONE THREE'), P(S('theotokion three')),
];

const guardian = (heading = true) => [...(heading ? [H('PRAYER TO OUR GUARDIAN ANGEL')] : []),
  SPK('Priest', run(S('guardian angel'))), SPK('Reader', run('Amen.'))];

/**
 * The Akathist file of Fridays 1-4.
 *   omit: 'stasis3', 'guardianRubric', 'gospel', 'kontakion4' (the kontakion
 *         after the fourth stasis), 'march23', 'kontakionChoice' (all three
 *         options), 'firstWeek', 'announcement'
 *   v:    'wrongFriday' (the second stasis headed for the third Friday),
 *         'unknownHeading', 'unknownFirst', 'noRef' (an announcement with no
 *         reference), 'rubricNoHeading' (the March 23 rubric with text and no
 *         heading), 'emptyOption' (St Theodore's heading with no text),
 *         'gospelLate' (the Gospel after the Guardian Angel prayer),
 *         'guardianNoHeading', 'noSolea' (no rubric between the Guardian
 *         Angel prayer and the Dismissal)
 *   gospelWords replaces the printed Gospel.
 */
function akathist14({ omit = [], v = [], gospelWords = null } = {}) {
  const has = (k) => !omit.includes(k);
  const on = (k) => v.includes(k);
  const stasis = (k) => [
    CB(`${ORD[k - 1]} STASIS: ${on('wrongFriday') && k === 2 ? 'THIRD' : ORD[k - 1]} FRIDAY OF GREAT LENT`),
    ...stanzas(k),
    ...(k < 4 ? [LI(`This concludes the ${ORD[k - 1].toLowerCase()} stasis ${S('cross-reference to the kontakion')}`)] : []),
  ];
  const gospel = has('gospel') ? [
    H('THE COMPLINE GOSPEL (FIRST FRIDAY IN GREAT LENT)'),
    SPK('Deacon', run(S('wisdom attend'))), SPK('Choir', run(S('and to thy spirit'))),
    ...(has('announcement') ? [SPK('Priest', run(on('noRef') ? 'The Reading from the Holy Gospel according to Saint John.'
      : `The Reading from the Holy Gospel according to ${GOSPEL.printed}.`))] : []),
    SPK('Choir', run(S('glory before the gospel'))),
    H('**TO BE READ FROM THE HOLY DOORS**'),
    SPK('Priest', run(`${GUIDE_MARK} ${gospelWords ?? kjv(GOSPEL.book, GOSPEL.ref)}`)),
    SPK('Choir', run(S('glory after the gospel'))),
  ] : [];
  const choice = [
    LI(`On the First Friday of Great Lent ${S('choice')} Kontakion ${S('of the soldier')}`),
    H('KONTAKION OF ST. SYNTHETIC THE SOLDIER (Plain Reading)'), ...(on('emptyOption') ? [] : [P(S('kontakion friday one'))]),
    LI(`On the Second, Third and Fourth Fridays ${S('choice')} Kontakion ${S('of the martyrs')}`),
    H('KONTAKION OF THE MARTYRS (Plain Reading)'), P(S('kontakion of the martyrs')),
    ...(has('march23') ? [LP(`${S('choice')} on the night of March 23 ${S('the forefeast')}`),
      ...(on('rubricNoHeading') ? [] : [H('KONTAKION OF THE FOREFEAST OF THE ANNUNCIATION (Plain Reading)')]), P(S('kontakion of the forefeast'))] : []),
  ];
  return doc(
    ...opening('The Synthetic Office with the Akathist Canon and Hymn', v),
    H('THEOTOKION (Plain Reading)'), P(S('theotokion read')),
    CB('THE CANON OF THE AKATHIST, CHANTED IN TONE FOUR'),
    ...AKATHIST_ODES.flatMap(n => ode(n, 'akathist')),
    LI(S('as the kontakion is sung')),
    ...kontakion(1),
    LI(S('the priest begins the stasis')),
    ...(on('unknownHeading') ? [H('THE SYNTHETIC UNHEARD-OF PART'), P(S('unheard'))] : []),
    ...[1, 2, 3, 4].filter(k => has(`stasis${k}`)).flatMap(stasis),
    ...(has('kontakion4') ? kontakion(2) : []),
    ...trisagion(),
    ...(has('kontakionChoice') ? choice : []),
    ...afterKontakion(),
    ...closing(),
    ...(has('firstWeek') ? [I(`In the first week, ${S('the priest prepares')} for the Gospel ${S('lection')}.`),
      I(`In the first week, ${S('another reading of it')}, the Gospel ${S('lection')}.`)] : []),
    ...(on('gospelLate') ? [] : gospel),
    ...(has('guardianRubric') ? [LI(`${S('the rubric:')} Guardian Angel ${S('when')} no gospel ${S('is read')}`)] : []),
    ...guardian(!on('guardianNoHeading')),
    ...(on('gospelLate') ? gospel : []),
    ...dismissal(!on('noSolea')),
    ...notice(),
  );
}

/** The fifth Friday: the stases and the canon's odes alternating. `v`: 'swap' (the second stasis printed after its odes). */
function akathist5({ v = [] } = {}) {
  // A troparion that begins with an anchor's word ("Otherwise …") is no rubric.
  const canon = (odes) => [CB('THE CANON OF THE AKATHIST, CHANTED IN TONE FOUR'),
    ...odes.flatMap(n => ode(n, 'akathist', undefined, n === 1 ? [P(`Otherwise ${S('a troparion that begins so')}`)] : []))];
  const kont = (n) => [H('KONTAKION FOR THE AKATHIST HYMN IN TONE EIGHT'), P(S(`akathist kontakion ${n}`)), LI(S(`rubric after the kontakion ${n}`))];
  const stasis = (k) => [CB(`${ORD[k - 1]} STASIS OF THE AKATHIST HYMN`), ...stanzas(k, { style: 'oikos', extraFirst: k === 4 })];
  const middle = v.includes('swap') ? [...canon([4, 5, 6]), ...stasis(2)] : [...stasis(2), ...canon([4, 5, 6])];
  return doc(
    ...opening('The Synthetic Little Compline of the Fifth Friday'),
    H('THEOTOKION (Plain Reading)'), P(S('theotokion read')),
    LI(S('as the apolytikion is sung')),
    LEFT_HEADING('APOLYTIKION (ORIGINAL KONTAKION) OF AKATHIST SATURDAY IN TONE EIGHT'), P(S('akathist apolytikion')),
    ...stasis(1), ...canon([1, 3]), ...kont(1),
    ...middle, ...kont(2),
    ...stasis(3), ...canon([7, 8, 9]), ...kont(3),
    ...stasis(4), ...kont(4),
    ...trisagion(),
    LI(`${S('choice')} on the night of March 23 ${S('the forefeast')}`),
    H('KONTAKION OF THE FOREFEAST OF THE ANNUNCIATION (Plain Reading)'), P(S('kontakion of the forefeast')),
    LI(`Otherwise ${S('choice of the apolytikion')}`),
    H('APOLYTIKION (ORIGINAL KONTAKION) OF AKATHIST SATURDAY (Plain Reading)'), P(S('apolytikion read')),
    ...afterKontakion(),
    ...closing(),
    ...guardian(),
    ...dismissal(),
    ...notice(),
  );
}

/**
 * The 5th week's Great Canon with the Life of St Mary.
 *   omit: 'secondLife' (the rubric that begins its second half), 'ode5'
 *   v:    'noTone' (the NOTE under the title names no tone)
 */
function greatCanon(day, { omit = [], v = [] } = {}) {
  const has = (k) => !omit.includes(k);
  const saints = (n) => [H('FOR SS. MARY AND ANDREW IN TONE SIX'), I(S('holy mother refrain')), P(S(`saints troparion ${n}`))];
  const odes = [];
  for (let n = 1; n <= 9; n++) {
    if (!has(`ode${n}`)) continue;
    odes.push(...ode(n, 'great canon', 'Have mercy on me, synthetic.'));
    // An ode printed in two parts: "PART II" (the English editions) or "PART TWO" (the bilingual).
    if (n === 2) odes.push(H('ODE TWO, PART II'), P(S('ode two part two troparion')), I('Have mercy on me, synthetic.'));
    if (n === 3) odes.push(H('ODE THREE, PART TWO'), P(S('ode three part two troparion')));
    odes.push(...saints(n));
    if (n === 3) {
      odes.push(CB('The Life of our Holy Mother Mary of Egypt'), CB('By St. Synthetic, Patriarch of Nowhere'), C('(100-200; synthetic dates)'),
        LI(S('NOTE the Life is split in two')), P(S('the life, first half')), I(S('the life, first half, quoted speech')));
    }
    if (n === 6) {
      if (has('secondLife')) odes.push(LI(`${S('the')} second half ${S('of the Life')}`));
      odes.push(P(S('the life, second half')), I(S('the life, second half, quoted speech')),
        H('KONTAKION OF THE GREAT CANON IN TONE SIX'), P(S('great canon kontakion')));
    }
  }
  return doc(
    ...opening(day === 'monday' ? 'Fifth Monday of Synthetic Lent*' : 'Fifth Wednesday (or Thursday) of Synthetic Lent'),
    H('THEOTOKION (Plain Reading)'), P(S('theotokion read')),
    CB('The Great Canon of Repentance'), CB('By St. Synthetic, Bishop of Nowhere'), C('(c.100 – c.200; synthetic)'),
    LIU(`NOTE: ${S('the canon is')} ${v.includes('noTone') ? 'sung' : 'chanted in Tone Six'} ${S('prostrations')}`),
    ...odes,
    H('HEIRMOS OF THE NINTH ODE IN TONE SIX'), P(S('last heirmos')), LI(S('the priest stands before the doors')),
    ...trisagion(),
    H('KONTAKION OF THE GREAT CANON (Plain Reading)'), P(S('kontakion read')),
    ...afterKontakion(),
    ...closing(),
    ...guardian(),
    LI(S('standing on the solea')),
    H('THE DISMISSAL'), SPK('Priest', run(S('dismissal'))), SPK('Choir', run('Amen.')),
    ...(day === 'monday' ? [H('THEOTOKION IN TONE TWO'), P(S('monday theotokion'))] : [
      LI(`If this service is sung on the fifth Wednesday ${S('choice')}`),
      H('THEOTOKION IN TONE TWO (**Synthetic melody**)'), P(S('wednesday theotokion')),
      LI(`If this service is sung on the fifth Thursday ${S('choice')}`),
      H('THEOTOKION IN TONE ONE'), P(S('thursday theotokion')),
    ]),
    // The Synaxarion follows the last option directly (no rubric between).
    H('THE SYNAXARION (Plain Reading)'), P(S('synaxarion')),
    LI(S('the choir may repeat')),
    SPK('Priest', run(S('through the prayers'))), SPK('Choir', run('Amen.')),
    ...(day === 'monday' ? [P(`*${S('a footnote on the Guide year')}`)] : []),
    ...notice(),
  );
}

/**
 * The eve of Lazarus Saturday.
 *   v: 'notLazarus' (its canon titled for another), 'godIsWithUs' (a Great
 *      Compline heading Little Compline never prints), 'emptyKontakion',
 *      'weekdayTheotokia' (the 5th week's choice of theotokia, printed here)
 */
function lazarus({ v = [] } = {}) {
  const on = (k) => v.includes(k);
  const extra = (n) => (n === 1 ? [C(S('centred line in the canon'))] : n === 2 ? [P('(thrice)')] : []);
  return doc(
    ...opening('Synthetic Friday Evening before Palm Sunday', ['boldPsalm']),
    ...(on('godIsWithUs') ? [H('GOD IS WITH US'), P(S('god is with us'))] : []),
    CB(on('notLazarus') ? 'THE CANON OF THE SYNTHETIC SAINT, CHANTED IN TONE ONE' : 'THE CANON OF THE RAISING OF LAZARUS THE RIGHTEOUS, CHANTED IN TONE ONE'),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(n => ode(n, 'lazarus', 'Glory to Thee, synthetic.', extra(n))),
    H('THEOTOKION (Plain Reading)'), P(S('theotokion read')),
    ...trisagion(),
    H('KONTAKION OF LAZARUS SATURDAY (Plain Reading)'), ...(on('emptyKontakion') ? [] : [P(S('lazarus kontakion'))]),
    ...(on('emptyKontakion') ? [] : afterKontakion()),
    ...closing(),
    CBI(S('the first reader')), P(S('first reader prayer')),
    ...guardian(),
    ...dismissal(),
    ...(on('weekdayTheotokia') ? [
      LI(`On Mondays and Wednesdays ${S('choice')}`), H('THEOTOKION IN TONE TWO'), P(S('weekday theotokion two')),
      LI(`On Tuesdays and Thursdays ${S('choice')}`), H('STAVRO-THEOTOKION IN TONE ONE'), P(S('weekday theotokion one')),
    ] : []),
    ...notice(),
  );
}

module.exports = { akathist14, akathist5, greatCanon, lazarus, NAME, GOSPEL, GUIDE_MARK, S, kjv, AKATHIST_ODES };
