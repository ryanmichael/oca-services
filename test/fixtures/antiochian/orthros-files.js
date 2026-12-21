'use strict';

// Synthetic Antiochian Guide Orthros (ORTHROS) files, one per variant in
// projects/antiochian-liturgy/research/guide-inventory.md (A.3, C.2-C.5) and
// research/other-services.md (4): Sunday Orthros, Festal Orthros on a
// weekday feast, Daily Orthros on a Saturday, a Soul Saturday's Orthros, a
// Triodion Sunday, a Pentecostarion Sunday and a bilingual Sunday.
// They copy the LAYOUT of a Guide RTF (Word direct formatting: centred,
// underlined, bold, italic, sizes, lists, bilingual tables); every word in
// them is made up. The real texts are licensed and never enter git.

const {
  run, para, doc, TITLE, SMALL, H, HCAPS, C, CB, P, I, LI, SPK, VERSE, REFRAIN, GLORY, ROW, ARABIC, COPYRIGHT,
} = require('./read-files');
const { SOURCE, STICHOS } = require('./vesp-files');

/** "Ode N (…)." in bold, then the katavasia (C.2). */
const ODE = (n, t, mark = null) => para('ql', `${run(`Ode ${n}${mark ? ` (${mark})` : ''}.`, '\\b')}${run(` ${t}`)}`);
/** Verse N … with its sticheron, counting up (the Praises, C.2). */
const COUNTUP = (ns, word) => ns.flatMap(n => [VERSE(n, `${word} verse ${n} words`), P(`${word} sticheron ${n}`)]);
const KATAVASIAE = (odes = [1, 3, 4, 5, 6, 7, 8, 9]) => [
  H('KATAVASIAE OF THE SYNTHETIC SEASON IN TONE ONE'),
  ...odes.map(n => ODE(n, `katavasia ${n} words`)),
];

const OPENING = [
  SPK('Priest', run('opening blessing words')), SPK('Choir', run('Amen.')),
  H('PSALM 19'), SPK('Reader', run('psalm nineteen words')),
  H('PSALM 20'), SPK('Reader', run('psalm twenty words')),
  H('THE TRISAGION PRAYERS'), SPK('Reader', run('trisagion prayers words')),
  H('LITANY'), SPK('Deacon', run('short litany words')), SPK('Choir', run('answer words')), I('(thrice)'),
  H('THE SIX PSALMS'), I('All stand in silence.'),
  H('PSALM 3'), SPK('Reader', run('psalm three words')), H('PSALM 142'), SPK('Reader', run('psalm one-forty-two words')),
  H('THE GREAT LITANY'), SPK('Deacon', run('first petition words')), SPK('Choir', run('answer words')),
];
const GOD_IS_THE_LORD = (tone) => [
  H(`“GOD IS THE LORD” IN TONE ${tone}`),
  SPK('Deacon', run('god is the lord refrain words')), VERSE(1, 'gitl verse one (Refrain)'),
  VERSE(2, 'gitl verse two (Refrain)'), VERSE(3, 'gitl verse three (Refrain)'), VERSE(4, 'gitl verse four (Refrain)'),
];
const LITTLE_LITANY = [H('THE LITTLE LITANY'), SPK('Deacon', run('little litany words')), SPK('Choir', run('answer words'))];

/** Sunday Orthros (DATED, Tone / Eothinon in the header): the full shape, ending
 *  at the troparion after the Great Doxology (it runs into the Liturgy). */
const sundayOrthros = () => doc(
  TITLE('Orthros on Sunday, January 10, 1999; Tone 3 / Eothinon 3'), C('Synthetic Sunday after Nothing'),
  SMALL('Synthetic commemoration'),
  ...OPENING,
  ...GOD_IS_THE_LORD('THREE'),
  H('RESURRECTIONAL APOLYTIKION IN TONE THREE'), P('resurrection apolytikion words'),
  LI('Now sing the apolytikion of the patron saint of the church.'),
  H('APOLYTIKION OF ST. NOBODY IN TONE FOUR'), GLORY('Glory placeholder.'), P('saint apolytikion words'),
  H('THEOTOKION IN TONE FOUR'), GLORY('Both now placeholder.'), P('dismissal theotokion words'),
  ...LITTLE_LITANY,
  H('RESURRECTIONAL KATHISMATA HYMNS IN TONE THREE'),
  I('These may be plainly read or chanted at the discretion of the pastor.'),
  C('First Kathisma'), P('first kathisma hymn words'), STICHOS('kathisma stichos words'), P('second kathisma hymn words'),
  GLORY(), P('first kathisma theotokion words'),
  C('Second Kathisma'), P('third kathisma hymn words'), GLORY(), P('second kathisma theotokion words'),
  ...LITTLE_LITANY,
  H('EVLOGETARIA (BENEDICTIONS) IN TONE FIVE'), REFRAIN(run('evlogetaria refrain words')), P('first benediction words'),
  H('THIRD TONE RESURRECTIONAL HYPAKOE (Plain Reading)'), P('hypakoe words'),
  H('ANABATHMOI FROM THE OCTOECHOS IN TONE THREE'),
  C('First Antiphon'), P('first antiphon words'), GLORY(), P('first antiphon glory words'),
  C('Second Antiphon'), P('second antiphon words'),
  H('RESURRECTIONAL PROKEIMENON IN TONE THREE'), I('prokeimenon refrain words (twice)'),
  STICHOS('prokeimenon stichos words (Refrain)'),
  H('“LET EVERY BREATH”'), SPK('Choir', run('let every breath words')),
  H('THE THIRD EOTHINON GOSPEL'),
  SPK('Deacon', run('accounted worthy words')), SPK('Choir', run('lord have mercy words')), I('(thrice)'),
  SPK('Priest', run('peace be unto all words')), SPK('Choir', run('and to thy spirit words')),
  CB('The reading from the Gospel of nobody. (6:7-8)'),
  SPK('Choir', run('glory to thee words')),
  P('gospel body one'), P('gospel body two'),
  SPK('Choir', run('glory to thee after words')),
  H('HAVING BEHELD THE RESURRECTION OF CHRIST'), SPK('Choir', run('having beheld words')), I('(thrice)'),
  H('PSALM 50'), SPK('Reader', run('psalm fifty words')),
  H('TROPARIA AFTER PSALM 50 IN TONE SIX'), GLORY('Glory placeholder.'), P('first after-fifty troparion'),
  GLORY('Both now placeholder.'), P('second after-fifty troparion'),
  STICHOS('have mercy stichos words'), P('after-fifty idiomelon words'),
  H('THE INTERCESSION'), SPK('Deacon', run('intercession words')), SPK('Choir', run('answer words')), I('(twelve times)'),
  H('THIRD TONE RESURRECTIONAL KONTAKION AND OIKOS (Plain Reading)'), P('resurrection kontakion words'),
  C('Oikos'), P('resurrection oikos words'),
  H('THE SYNAXARION (Plain Reading)'), C('Verses'), P('synaxarion verse words'), P('synaxarion words'),
  ...KATAVASIAE(),
  H('MAGNIFICATIONS IN TONE TWO'), SPK('Priest', run('let us magnify words')),
  VERSE(1, 'magnificat verse one'), REFRAIN(run('more honourable words')),
  VERSE(2, 'magnificat verse two (Refrain)'), VERSE(3, 'magnificat verse three'), REFRAIN(),
  H('HOLY IS THE LORD OUR GOD'), SPK('Choir', run('holy is the lord words')), I('(thrice)'),
  H('THE THIRD EOTHINON EXAPOSTEILARION'), P('eothinon exaposteilarion words'),
  H('THEOTOKION IN TONE TWO'), GLORY(), P('exaposteilarion theotokion words'),
  H('AINOI (PRAISES) IN TONE THREE'), SPK('Choir', run('let every breath praise words')), P('praise him words'),
  SOURCE('For the Resurrection from the Octoechos in Tone Three'), ...COUNTUP([1, 2, 3, 4], 'praises'),
  SOURCE('For the Anastasima from the Octoechos in Tone Three'),
  VERSE(5, 'praises verse 5 words'), P('praises sticheron 5 (twice)'), VERSE(6, 'praises verse 6 words'),
  ...COUNTUP([7, 8], 'praises'),
  H('DOXASTICON FOR THE EOTHINON IN TONE SIX'), GLORY('Glory placeholder.'), P('eothinon doxastikon words'),
  H('THEOTOKION IN TONE TWO'), GLORY('Both now placeholder.'), P('most blessed theotokion words'),
  H('THE GREAT DOXOLOGY IN TONE SIX'), SPK('Choir', run('great doxology words')),
  H('RESURRECTIONAL TROPARION IN TONE FOUR'), P('troparion after the doxology words'),
  I('The Divine Liturgy follows.'),
  ...COPYRIGHT);

/** Festal Orthros on a weekday Great Feast (MMDD: no year, tone or eothinon in
 *  the header): polyeleos and magnification, the feast's prokeimenon and
 *  Gospel, the festal ninth ode instead of the Magnifications, and the closing
 *  litanies and dismissal. */
const festalOrthros = () => doc(
  TITLE('Festal Orthros for August 6'), C('The Synthetic Feast'),
  ...OPENING,
  ...GOD_IS_THE_LORD('EIGHT'),
  H('APOLYTIKION OF THE SYNTHETIC FEAST IN TONE SEVEN'), P('feast apolytikion words (thrice)'),
  ...LITTLE_LITANY,
  H('KATHISMA HYMNS OF THE FEAST'), C('First Kathisma'), P('feast kathisma hymn one'),
  GLORY(), P('feast kathisma hymn one repeated'), C('Second Kathisma'), P('feast kathisma hymn two'),
  H('THE POLYELEOS'), SPK('Choir', run('polyeleos words')),
  H('THE MAGNIFICATION OF THE FEAST'), SPK('Clergy', run('feast magnification words')),
  VERSE(1, 'selected psalm verse one'), VERSE(2, 'selected psalm verse two'),
  H('PROKEIMENON OF THE FEAST IN TONE FOUR'), I('feast prokeimenon refrain'), VERSE(1, 'feast prokeimenon verse (Refrain)'),
  H('THE ORTHROS GOSPEL'), C('(For the Feast)'),
  SPK('Priest', run('The reading from the Gospel of somebody. (17:1-9)')), P('feast gospel body'),
  H('PSALM 50'), SPK('Reader', run('psalm fifty words')),
  H('TROPARIA AFTER PSALM 50 IN TONE TWO'), GLORY('Glory placeholder.'), P('through the apostles words'),
  GLORY('Both now placeholder.'), P('through the theotokos words'),
  STICHOS('have mercy stichos words'), P('feast idiomelon words'),
  H('THE INTERCESSION'), SPK('Deacon', run('intercession words')),
  H('KONTAKION OF THE FEAST IN TONE SEVEN (Plain Reading)'), P('feast kontakion words'),
  HCAPS('Oikos'), P('feast oikos words'),
  ...KATAVASIAE([1, 3, 4, 5, 6, 7, 8]),
  H('THE NINTH ODE OF THE FEAST'), I('Instead of the Magnifications.'),
  REFRAIN(run('ninth ode megalynarion words')), P('ninth ode heirmos words'),
  H('EXAPOSTEILARION OF THE FEAST IN TONE TWO'), P('feast exaposteilarion words (twice)'),
  GLORY(), P('feast exaposteilarion again'),
  H('AINOI (PRAISES) IN TONE FOUR'),
  SOURCE('For the Feast in Tone Four'), VERSE(1, 'feast praises verse 1'), P('feast praises sticheron 1 (twice)'),
  VERSE(2, 'feast praises verse 2'), ...COUNTUP([3, 4], 'feast praises'),
  H('DOXASTICON OF THE FEAST IN TONE EIGHT'), GLORY(), P('feast praises doxastikon'),
  H('THE GREAT DOXOLOGY IN TONE EIGHT'), SPK('Choir', run('great doxology words')),
  H('TROPARION IN TONE SEVEN'), P('feast troparion after the doxology'),
  H('THE LITANY OF FERVENT SUPPLICATION'), SPK('Deacon', run('fervent petition words')),
  H('THE LITANY OF SUPPLICATION'), SPK('Deacon', run('supplication petition words')),
  H('THE DISMISSAL'), SPK('Deacon', run('lead wisdom words')), SPK('Choir', run('lead answer words')),
  SPK('Priest', run('May kappa, through '), run('(patron saint of the church)', '\\i'), run(' and mu.')),
  SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

/** Daily Orthros on a Saturday (a minor feast): "God is the Lord" printed as
 *  a heading only, the Little Doxology, then the Aposticha, the closing
 *  troparion and the dismissal (other-services.md 4). */
const dailyOrthros = () => doc(
  TITLE('Daily Orthros on Saturday, February 6, 1999; Tone 2'), C('Synthetic Minor Saint'),
  ...OPENING,
  H('“GOD IS THE LORD” IN TONE EIGHT'), I('Sung as usual, with the verses.'),
  H('APOLYTIKION OF ST. MINOR IN TONE EIGHT'), P('minor apolytikion words (twice)'),
  H('THEOTOKION IN TONE EIGHT'), GLORY(), P('minor theotokion words'),
  H('KATHISMA HYMNS FOR ST. MINOR'), P('minor kathisma hymn words'),
  H('PSALM 50'), SPK('Reader', run('psalm fifty words')),
  ...KATAVASIAE([1, 3, 4, 5, 6, 7, 8, 9]),
  H('MAGNIFICATIONS IN TONE TWO'), REFRAIN(run('more honourable words')), VERSE(1, 'magnificat verse one (Refrain)'),
  H('EXAPOSTEILARION FOR ST. MINOR'), P('minor exaposteilarion words'),
  H('AINOI (PRAISES) IN TONE EIGHT'), SOURCE('For St. Minor in Tone Eight'),
  VERSE(4, 'minor praises verse 4'), P('minor praises sticheron 4 (twice)'), VERSE(5, 'minor praises verse 5'),
  ...COUNTUP([6, 7], 'minor praises'),
  H('THE LITTLE DOXOLOGY'), SPK('Reader', run('little doxology words')),
  H('THE LITANY OF SUPPLICATION'), SPK('Deacon', run('supplication petition words')),
  H('APOSTICHA FROM THE OCTOECHOS IN TONE TWO'), P('minor aposticha 0'),
  VERSE(1, 'minor aposticha verse 1'), P('minor aposticha 1'), VERSE(2, 'minor aposticha verse 2'), P('minor aposticha 2'),
  H('DOXASTICON FOR ST. MINOR IN TONE SIX'), GLORY(), P('minor aposticha doxastikon'),
  H('IT IS GOOD TO GIVE THANKS'), SPK('Reader', run('it is good words')),
  H('THE TRISAGION PRAYERS'), SPK('Reader', run('trisagion prayers words')),
  H('APOLYTIKION OF ST. MINOR IN TONE EIGHT'), P('minor closing apolytikion words'),
  H('THE LITANY OF FERVENT SUPPLICATION'), SPK('Deacon', run('fervent petition words')),
  H('THE DISMISSAL'), SPK('Priest', run('May nu, through xi.')),
  ...COPYRIGHT);

/** A Soul Saturday's Orthros: "Alleluia" for "God is the Lord", troparia for
 *  the departed, the Psalter's Kathisma 17 with the Evlogetaria for the
 *  departed and the litany at the kollyva, the Little Doxology and the
 *  doxastica in the Aposticha shape, then the memorial Trisagion. */
const soulSaturdayOrthros = () => doc(
  TITLE('Orthros on Saturday, February 13, 1999; Tone 6'), C('Synthetic Saturday of Souls'),
  ...OPENING,
  H('“ALLELUIA” IN TONE EIGHT'), SPK('Deacon', run('alleluia words')), VERSE(1, 'alleluia verse one (Refrain)'),
  VERSE(2, 'alleluia verse two (Refrain)'),
  H('TROPARIA FOR THE DEPARTED IN TONE EIGHT'), P('first departed troparion'), P('second departed troparion'),
  GLORY(), P('departed theotokion words'),
  H('KATHISMA HYMNS FOR THE DEPARTED IN TONE FIVE'), P('departed kathisma hymn words'),
  H('KATHISMA 17'), I('Read in two stases.'), SPK('Reader', run('amomos words')),
  H('EVLOGETARIA FOR THE DEPARTED IN TONE FIVE'), REFRAIN(run('departed evlogetaria refrain')), P('departed benediction'),
  H('THE LITANY FOR THE DEPARTED'), SPK('Deacon', run('departed petition words')), SPK('Choir', run('answer words')),
  H('PSALM 50'), SPK('Reader', run('psalm fifty words')),
  ...KATAVASIAE([1, 3, 4, 5, 6, 7, 8, 9]),
  H('MAGNIFICATIONS IN TONE TWO'), REFRAIN(run('more honourable words')), VERSE(1, 'magnificat verse one (Refrain)'),
  H('EXAPOSTEILARION FOR THE DEPARTED'), P('departed exaposteilarion words'),
  H('AINOI (PRAISES) IN TONE SIX'), ...COUNTUP([1, 2, 3, 4], 'departed praises'),
  H('THE LITTLE DOXOLOGY'), SPK('Reader', run('little doxology words')),
  H('THE LITANY OF SUPPLICATION'), SPK('Deacon', run('supplication petition words')),
  H('APOSTICHA FOR THE DEPARTED IN TONE SIX'), P('departed aposticha 0'),
  VERSE(1, 'departed aposticha verse 1'), P('departed aposticha 1'),
  H('DOXASTICON FOR THE DEPARTED IN TONE EIGHT'), GLORY('Glory placeholder.'), P('departed doxastikon'),
  H('THEOTOKION IN TONE EIGHT'), GLORY('Both now placeholder.'), P('departed aposticha theotokion'),
  H('APOLYTIKION FOR THE DEPARTED IN TONE EIGHT'), P('departed closing troparion'),
  H('THE MEMORIAL TRISAGION FOR THE DEPARTED'), I('A synthetic rubric about the memorial table.'),
  H('TROPARIA FOR THE DEPARTED IN TONE FOUR'), P('first memorial troparion'),
  H('THE LITANY FOR THE DEPARTED'), SPK('Deacon', run('memorial petition words')),
  H('THE DISMISSAL'), SPK('Priest', run('May omega, through alpha.')), SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

/** A Triodion Sunday: "Open to me the doors" after Psalm 50 under its own
 *  heading, a Lenten katavasiae with Ode 2, a printed tone heading wrapped
 *  onto a second line. */
const triodionSunday = () => doc(
  TITLE('Orthros on Sunday, February 21, 1999; Tone 1 / Eothinon 1'), C('Synthetic Sunday of the Triodion'),
  ...GOD_IS_THE_LORD('ONE'),
  H('RESURRECTIONAL APOLYTIKION IN TONE ONE'), P('triodion resurrection apolytikion'),
  H('RESURRECTIONAL KATHISMATA HYMNS'), H('IN TONE ONE'), P('triodion kathisma hymn'),
  H('RESURRECTIONAL PROKEIMENON IN TONE ONE'), I('triodion prokeimenon refrain'), STICHOS('triodion stichos (Refrain)'),
  H('THE FIRST EOTHINON GOSPEL'),
  CB('The reading from the Gospel of nobody.'), CB('(1:2)'), P('triodion gospel body'),
  H('PSALM 50'), SPK('Reader', run('psalm fifty words')),
  H('OPEN TO ME THE DOORS OF REPENTANCE'), GLORY('Glory placeholder.'), P('open the doors words'),
  GLORY('Both now placeholder.'), P('path of salvation words'), STICHOS('have mercy stichos words'),
  P('multitude of my sins words'),
  H('KONTAKION OF THE TRIODION IN TONE THREE'), P('triodion kontakion words'),
  ...KATAVASIAE([1, 2, 3, 4, 5, 6, 7, 8, 9]),
  H('THE FIRST EOTHINON EXAPOSTEILARION'), P('first eothinon exaposteilarion'),
  H('AINOI (PRAISES) IN TONE ONE'), ...COUNTUP([1, 2, 3, 4], 'triodion praises'),
  H('DOXASTICON FOR THE EOTHINON IN TONE ONE'), GLORY(), P('triodion doxastikon'),
  H('THE GREAT DOXOLOGY IN TONE ONE'), SPK('Choir', run('great doxology words')),
  H('RESURRECTIONAL TROPARION IN TONE FOUR'), P('triodion troparion after the doxology'),
  ...COPYRIGHT);

/** A Pentecostarion Sunday (NAMED: no date in the name or header): "Christ is
 *  risen" and its arrangements note, the Paschal katavasiae, the hypakoe of
 *  Pascha, no Magnifications. */
const pentecostarionSunday = () => doc(
  TITLE('Orthros for the Synthetic Sunday of Pascha'),
  H('VARIOUS ARRANGEMENTS OF “CHRIST IS RISEN”'), P('a music link label'),
  H('CHRIST IS RISEN'), SPK('Clergy', run('christ is risen words')), I('(thrice)'),
  ...GOD_IS_THE_LORD('FIVE'),
  H('APOLYTIKION OF THE SYNTHETIC SUNDAY IN TONE FIVE'), P('paschal sunday apolytikion'),
  H('KATHISMA HYMNS OF THE SYNTHETIC SUNDAY'), P('paschal kathisma hymn'),
  H('THE HYPAKOE OF PASCHA IN THE FOURTH TONE (Plain Reading)'), P('paschal hypakoe words'),
  H('THE ORTHROS GOSPEL'), CB('The reading from the Gospel of nobody. (20:19-31)'), P('paschal gospel body'),
  H('HAVING BEHELD THE RESURRECTION OF CHRIST'), SPK('Choir', run('having beheld words')), I('(thrice)'),
  H('PSALM 50'), SPK('Reader', run('psalm fifty words')),
  H('TROPARIA AFTER PSALM 50 IN TONE TWO'), P('jesus having risen words'),
  H('KONTAKION OF THE SYNTHETIC SUNDAY IN TONE EIGHT'), P('paschal sunday kontakion'),
  H('KATAVASIAE OF PASCHA IN TONE ONE'), ...[1, 3, 4, 5, 6, 7, 8].map(n => ODE(n, `paschal katavasia ${n}`, n)),
  ODE(9, 'paschal katavasia 9', 9), P('a second paragraph of the ninth'),
  H('EXAPOSTEILARION OF PASCHA'), P('paschal exaposteilarion words'),
  H('AINOI (PRAISES) IN TONE FIVE'), ...COUNTUP([1, 2, 3, 4], 'paschal praises'),
  H('DOXASTICON IN TONE ONE'), GLORY('Glory placeholder.'), P('paschal doxastikon'),
  H('THE GREAT DOXOLOGY IN TONE ONE'), SPK('Choir', run('great doxology words')),
  H('RESURRECTIONAL TROPARION IN TONE FOUR'), P('paschal troparion after the doxology'),
  ...COPYRIGHT);

/** A bilingual Sunday Orthros (`Dec 19 1999 Bilingual ORTHROS`): two-column
 *  table rows, English left; the English column only. */
const bilingualOrthros = () => {
  const HROW = (en) => `\\trowd\\cellx4500\\cellx9000\\pard\\plain \\ltrpar\\qc\\intbl\\fs24 ${run(en, '\\ul')}\\cell `
    + `\\pard\\plain \\rtlpar\\qc\\intbl {\\rtlch\\fcs1 \\af1 \\ltrch\\fcs0 \\f1\\ul ${ARABIC}}\\cell \\trowd\\row\n`;
  return doc(
    TITLE('Orthros on Sunday, December 19, 1999; Tone 2 / Eothinon 2'), C('Synthetic Bilingual Sunday'),
    HROW('“GOD IS THE LORD” IN TONE TWO'), ROW('Deacon: english refrain words', ARABIC),
    ROW('Verse 1. english verse words (Refrain)', ARABIC),
    HROW('RESURRECTIONAL APOLYTIKION IN TONE TWO'), ROW('english apolytikion words', ARABIC),
    HROW('THE SECOND EOTHINON GOSPEL'), ROW('The reading from the Gospel of nobody. (2:3)', ARABIC),
    ROW('english gospel body', `${ARABIC} ${ARABIC}`),
    HROW('AINOI (PRAISES) IN TONE TWO'), ROW('Verse 1. english praises verse', ARABIC), ROW('english praises sticheron', ARABIC),
    HROW('THE GREAT DOXOLOGY IN TONE TWO'), ROW('Choir: english doxology words', ARABIC),
    HROW('RESURRECTIONAL TROPARION IN TONE FOUR'), ROW('english troparion words', ARABIC),
    ...COPYRIGHT);
};

module.exports = {
  ODE, COUNTUP, KATAVASIAE,
  sundayOrthros, festalOrthros, dailyOrthros, soulSaturdayOrthros, triodionSunday, pentecostarionSunday, bilingualOrthros,
};
