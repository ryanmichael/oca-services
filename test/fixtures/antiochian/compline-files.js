'use strict';

// Synthetic Antiochian Guide files for Great Compline with the Great Canon
// (GL-095): the service file and a night's quarter of the canon. They copy
// the LAYOUT of the Guide's RTFs (centred bold or underlined headings, italic
// rubrics and refrains, "Priest:" and "Right:" lines, the four nights' Gospels
// after the announcement); every hymn and prayer in them is made up. The real
// texts are licensed and never enter git.
//
// The Gospel paragraphs are the one exception to "made up": the converter
// checks that the printed text IS its reference (a 3-word-run overlap with
// the King James Version), so each is the KJV's own words (public domain,
// from the repo's verse store) behind a synthetic marker, GUIDE_MARK. The
// converter must keep neither: the marker proves no Guide word survives.

const path = require('node:path');
const { run, para, doc, TITLE, H, C, CB, CI, P, I, LI, SPK, NOTICE } = require('./read-files');
const { versesOf, parseRef } = require(path.join(__dirname, '..', '..', '..', 'scripts', 'lib', 'kjv'));

const GUIDE_MARK = 'GL095 GUIDE GOSPEL MARKER WORDS';
const NIGHTS = ['monday', 'tuesday', 'wednesday', 'thursday'];
const cap = (w) => w[0].toUpperCase() + w.slice(1);
const kjv = (book, ref) => versesOf(parseRef(ref, book)).map(v => v.text).join(' ');
const CBI = (t) => para('qc', run(t, '\\b\\i'));          // centred bold italic: a rubric
const BOLD = (t) => para('ql', run(t, '\\b'));             // a bold refrain, left: no heading
const MELODY_LINE = (t) => para('qc', run(`(**${t}**)`, '\\ul\\i'));
const EMPTY = () => para('ql', '');

/** The Gospels as the Guide heads them (Monday's chapter and verse swapped, as printed) and the KJV they are. */
const GOSPELS = {
  monday: { heading: 'MONDAY NIGHT – LUKE 8:21-36', words: () => kjv('LUK', '21:8-36') },
  tuesday: { heading: 'TUESDAY NIGHT – MATTHEW 6:1-13', words: () => kjv('MAT', '6:1-13') },
  wednesday: { heading: 'WEDNESDAY NIGHT – MARK 11:22-26 (& MATTHEW 7:7-8)', words: () => `${kjv('MRK', '11:22-26')} ${kjv('MAT', '7:7-8')}` },
  thursday: { heading: 'THURSDAY NIGHT – MATTHEW 7:7-11', words: () => kjv('MAT', '7:7-11') },
};

const S = (tag) => `GL095 synthetic ${tag}`;
/** A plain paragraph of more than 30 words that begins like the doxology: a prayer, not a doxology. */
const LONG_GLORY = `Glory to the Father, ${Array.from({ length: 32 }, (_, i) => `word${i}`).join(' ')}.`;

/**
 * The service file. `omit` drops a named part ('canonRubric', 'noGospel',
 * 'readsGospel', 'tuesdayGospel', 'littleDoxology', 'bothNow'); `gospelWords`
 * replaces a night's printed Gospel (night → words); `v` turns on a layout
 * variant (see the names below; each one a shape the converter must refuse or
 * place).
 */
function serviceFile({ omit = [], gospelWords = {}, v = [] } = {}) {
  const has = (k) => !omit.includes(k);
  const on = (k) => v.includes(k);
  const gospel = (n) => [
    H(GOSPELS[n].heading),
    ...(n === 'tuesday' && on('emptyNight') ? [] : [SPK('Priest', run(`${GUIDE_MARK} ${gospelWords[n] || GOSPELS[n].words()}`))]),
    ...(n === 'monday' && on('italicBetween') ? [I(S('stray italic line'))] : []),
  ];
  const mw = [
    I(`On Mondays and Wednesdays (Tuesdays and Thursdays, see below) ${S('rubric')} is chanted${on('noTone') ? '' : ' in Tone 2'}.`),
    ...(on('emptyMW') ? [] : [P(S('MW troparion one')), I('Glory to the Father, synthetic.'), P(S('MW troparion two')),
      I('Both now and ever, synthetic.'), P(S('MW theotokion'))]),
  ];
  const tt = [
    I(`On Tuesdays and Thursdays ${S('rubric')} these Troparia in Tone 8.`),
    P(S('TT troparion one')), I(S('TT verse')), P(S('TT troparion two')),
    LI(S('TT list rubric')), CI(S('TT centred rubric')),
    I('Glory to the Father, synthetic.'), P(S('TT troparion three')),
    ...(has('bothNow') ? [I('Both now and ever, synthetic.')] : []), ...(on('bothNowLast') ? [] : [P(S('TT theotokion'))]),
  ];
  const canonRubric = CI(`In the first week, ${S('placeholder')} Great Canon ${S('words')} is now chanted.`);
  const reads = CI('Priest reads the Gospel');
  const nights = NIGHTS.filter(n => has(`${n}Gospel`)).flatMap(gospel);
  return doc(
    ...(on('unknownFirst') ? [H('THE SYNTHETIC UNHEARD-OF OPENING')] : []),
    CI(S('opening rubric')),
    ...(on('readsEarly') ? [reads] : []),
    SPK('Priest', run(S('opening blessing'))), SPK('People', run('Amen.')),
    SPK('Choir', run(S('choir answer'))), SPK('Reader', run(S('reader line'))), SPK('Clergy', run(S('clergy line'))),
    EMPTY(),
    P(S('reader prayer')),
    P('Glory to the Father, synthetic short doxology. Amen.'),
    P(LONG_GLORY),
    P('(thrice)'), C(S('centred plain rubric')), I(LONG_GLORY),
    CB('PSALM 4'), P(S('psalm four')),
    ...(on('badTone') ? [CB('TONE NINE')] : []),
    ...(on('unknownBold') ? [CB('SYNTHETIC BOLD UNKNOWN')] : []),
    ...(on('emptySection') ? [CB('PSALM 6')] : []),
    H('GOD IS WITH US'), CI(S('stichoi rubric')), CB('TONE 6'),
    P(`1. Right: ${S('god is with us verse one')}`), P(`2. Left: ${S('god is with us verse two')}`),
    P(`Verse 3: Right: ${S('god is with us verse three')}`),
    ...(on('unknownHeading') ? [H('THE SYNTHETIC UNHEARD-OF PART')] : []),
    CBI(`Then ${S('placeholder')} we chant ${S('the following troparia')}.`),
    P(`Left: ${S('evening troparion')}`), I(S('italic rubric among the troparia')),
    P('Right: Glory to the Father, synthetic.'), P(S('evening troparion plain')),
    P(S('they sing it in Tone 3, a hymn')), P(S('evening troparion after')),
    CI(`Then the two choirs sing ${S('these')} in Tone 5.`), P(`1. R, L: ${S('angels verse')}`),
    H('THE NICENE CREED'), SPK('People', run(S('creed'))), CB('* * *'), CB('(A centred bold parenthesis, synthetic)'),
    ...(on('swapSets') ? [...tt, ...mw] : [...mw, ...tt]),
    ...(on('bothNowLast') ? [] : [P(S('after the troparia'))]),
    H('PRAYER OF ST. SYNTHETIC'), SPK('Reader', run(S('prayer'))),
    I(S('a rubric about standing')), P(S('plain after a rubric')),
    ...(has('littleDoxology') ? [H('THE LITTLE DOXOLOGY')] : []), P(S('little doxology one')), P(S('little doxology two')),
    ...(has('canonRubric') && !on('canonOutside') ? [canonRubric] : []),
    SPK('People', run(S('trisagion after the canon'))),
    P(S('our father after the canon')),
    H('O LORD OF HOSTS IN TONE 6'), BOLD(S('lord of hosts')), P(`Verse 1: Left: ${S('psalm 150 verse')}`),
    ...(on('canonOutside') ? [canonRubric] : []),
    SPK('Reader', run(S('lord have mercy forty'))), P(S('prayer after the reader')),
    H('PRAYER OF ST. EPHRAIM THE SYNTHETIC'), SPK('People', run(S('ephraim'))),
    ...(has('noGospel') ? [CI(`If it is not the first week, ${S('placeholder')} no Gospel ${S('and we say')}:`),
      SPK('People', run(S('other weeks glory'))), I(S('skip past the Gospel'))] : []),
    CI(`In the first week, ${S('placeholder')} the priest reads the Gospel ${S('from the doors')}.`),
    SPK('Priest', run(S('wisdom stand upright for (N.) the bishop'))),
    SPK('Priest', run('The reading from the holy gospel according to (N.).')),
    SPK('People', run(S('glory before the gospel'))),
    ...(on('gospelsEarly') ? nights : []),
    ...(has('readsGospel') ? [reads] : []),
    SPK('People', run(S('glory after the gospel'))),
    ...(on('gospelsEarly') ? [] : nights),
    ...(on('endAfterGospels') ? [] : [
      ...(on('headingAfterGospels') ? [] : [C(S('the blessing rubric')), SPK('Priest', run(S('peace be to all')))]),
      H('THEOTOKION IN TONE TWO (**Synthetic melody A**)'), P(S('theotokion two')),
      H('THEOTOKION IN TONE ONE'), MELODY_LINE('Synthetic melody B'), CI(S('rubric under the melody')), P(S('theotokion one')),
      H('THEOTOKION IN TONE ONE'), P(S('theotokion one again')),
      SPK('Priest', run(S('through the prayers'))), SPK('People', run('Amen.')),
    ]),
    NOTICE('Copyright synthetic, nobody.'),
    NOTICE('Portions of the synthetic texts are used with permission.'),
  );
}

const ODES = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];

/**
 * A night's quarter. Every troparion carries the night (`Q<n> …`), so a
 * render shows whose quarter it is. `odes` sets which odes are printed and in
 * what order; `title` the night the title names (null: no such title);
 * `v` a layout variant.
 */
function quarterFile(night, { odes = ODES, title = night, v = [] } = {}) {
  const q = NIGHTS.indexOf(night) + 1;
  const on = (k) => v.includes(k);
  const ode = (o) => [
    H(`ODE ${o}`),
    ...(on('emptyOde') && o === 'THREE' ? [I(S('have mercy refrain'))] : [
      P(S(`Q${q} ode ${o} heirmos`)), I(S('have mercy refrain')), EMPTY(), P(S(`Q${q} ode ${o} troparion`)),
      I('Glory to the Father, synthetic.'), P(S(`Q${q} ode ${o} triadikon`)),
      I('Both now and ever, synthetic.'), P(S(`Q${q} ode ${o} theotokion`))]),
    // The quarters print the kontakion in the canon's tone; Eight here, so its tone is seen to be the heading's.
    ...(o === 'SIX' ? [H('KONTAKION OF THE GREAT CANON IN TONE EIGHT'), P(S(`Q${q} kontakion`))] : []),
  ];
  return doc(
    ...(title ? [TITLE(`${cap(title)} in the First Week of Great Lent`)] : []),
    ...(on('noCanonTitle') ? [] : [TITLE(`The Synthetic Great Canon of the GL095 Fixture${on('noTone') ? '' : ', Chanted in Tone Six'}`)]),
    I(S(`Q${q} canon rubric`)),
    ...(on('kontakionFirst') ? [H('KONTAKION OF THE GREAT CANON IN TONE SIX'), P(S('early kontakion'))] : []),
    ...odes.flatMap(ode),
    ...(on('strayHeading') ? [H('PSALM 4'), P(S('a psalm in the quarter'))] : []),
    H('HEIRMOS OF THE NINTH ODE'), P(S(`Q${q} last heirmos`)),
    NOTICE('Portions of the synthetic texts are used with permission.'),
  );
}

const QUARTER_NAME = { monday: '1-Repentance-Canon-MONDAY.rtf', tuesday: '2-Repentance-Canon-TUESDAY.rtf',
  wednesday: '3-Repentance-Canon-WEDNESDAY.rtf', thursday: '4-Repentance-Canon-THURSDAY.rtf' };
const SERVICE_NAME = 'Bilingual Great Compline.rtf';

module.exports = { serviceFile, quarterFile, GOSPELS, GUIDE_MARK, NIGHTS, QUARTER_NAME, SERVICE_NAME, S, kjv, LONG_GLORY };
