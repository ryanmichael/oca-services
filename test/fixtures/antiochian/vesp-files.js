'use strict';

// Synthetic Antiochian Guide Vespers (VESP) and Litia/Artoklasia (LITART,
// LITIA) files, one per variant in projects/antiochian-liturgy/research/
// guide-inventory.md (A.3, C.2-C.5) and research/other-services.md (1-2).
// They copy the LAYOUT of a Guide RTF (Word direct formatting: centred,
// underlined, bold, italic, sizes, lists, bilingual tables); every word in
// them is made up. The real texts are licensed and never enter git.

const {
  run, para, doc, TITLE, SMALL, H, SUB, C, CB, P, I, LI, SPK, VERSE, GLORY, ROW, ARABIC, COPYRIGHT,
} = require('./read-files');

/** A centred source sub-label with its melody on the same line: "For … in Tone N (** melody **)". */
const SOURCE = (label, melody = null) => para('qc', melody
  ? `${run(`${label} `)}${run('(** ')}${run(melody, '\\i')}${run(' **)')}`
  : run(label));
/** An unnumbered verse ("Stichos: …"). */
const STICHOS = (t) => para('ql', `${run('Stichos:', '\\b\\i')}${run(` ${t}`, '\\i')}`);
/** Verse N … 1 (or the given numbers), each with its sticheron. */
const COUNTDOWN = (ns, word) => ns.flatMap(n => [VERSE(n, `${word} verse ${n} words`), P(`${word} sticheron ${n}`)]);

const HEAD_FIXED = [
  H('THE PSALM OF INTRODUCTION—PSALM 103'), SPK('Reader', run('introductory psalm words')), P('more introductory psalm words'),
  H('THE GREAT LITANY'), SPK('Deacon', run('first petition words')), SPK('Choir', run('answer words')),
  P('second petition words'),
];
const BEFORE_APOSTICHA = [
  H('THE LITANY OF FERVENT SUPPLICATION'), SPK('Deacon', run('fervent petition words')),
  SPK('Choir', run('answer words')), I('(thrice)'),
  H('THE EVENING PRAYER'), SPK('Reader', run('evening prayer words')),
  H('THE LITANY OF SUPPLICATION'), SPK('Deacon', run('supplication petition words')), SPK('Choir', run('grant words')),
  H('THE PEACE'), SPK('Priest', run('peace words')), SPK('Choir', run('spirit words')),
];
const AFTER_APOSTICHA = [
  H('THE HYMN OF ST. SIMEON THE GOD-RECEIVER'), SPK('Reader', run('simeon words')),
  H('THE TRISAGION PRAYERS'), SPK('Reader', run('trisagion prayers words')),
];

/** Saturday Great Vespers (DATED, filed under the Saturday): the full shape. */
const saturdayGreat = () => doc(
  TITLE('Great Vespers of Sunday, January 10, 1999'), C('Tone 6'), C('Synthetic Sunday after Nothing'),
  SMALL('Synthetic commemoration'), C('(served on the evening prior)'),
  ...HEAD_FIXED,
  LI('The appointed kathisma is not read on this evening.'),
  H('“LORD, I HAVE CRIED” IN TONE SIX'), SPK('Choir', run('lord i have cried words')), P('psalm one-forty words'),
  SOURCE('For the Resurrection from the Octoechos in Tone Six'),
  ...COUNTDOWN([10, 9, 8, 7], 'resurrection'),
  SOURCE('For St. Nobody in Tone Eight', 'saint melody words'),
  VERSE(6, 'saint verse 6 words'), P('saint sticheron 6 (twice)'),
  VERSE(5, 'saint verse 5 words'),                                    // sung to the sticheron above
  ...COUNTDOWN([4, 3, 2, 1], 'saint'),
  H('DOXASTICON FOR ST. NOBODY IN TONE TWO'), GLORY('Glory placeholder.'), P('lic doxastikon words'),
  H('THEOTOKION FROM THE OCTOECHOS IN TONE SIX'), GLORY('Both now placeholder.'), P('dogmatikon words'),
  I('The entrance is made with the censer.'),
  H('O GLADSOME LIGHT'), P('gladsome light words'),
  H('SATURDAY PROKEIMENON IN TONE SIX'), I('saturday refrain words (thrice)'),
  VERSE(1, 'first prokeimenon verse (Refrain)'), VERSE(2, 'second prokeimenon verse (Refrain)'),
  VERSE(3, 'third prokeimenon verse (Refrain)'),
  ...BEFORE_APOSTICHA,
  LI('If your parish will offer the Service of the Litia and Artoklasia, it is done here.'),
  H('APOSTICHA FOR THE RESURRECTION IN TONE SIX'), P('aposticha sticheron 0'),
  VERSE(1, 'aposticha verse 1 words'), P('aposticha sticheron 1'),
  VERSE(2, 'aposticha verse 2 words'), P('aposticha sticheron 2'),
  VERSE(3, 'aposticha verse 3 words'), P('aposticha sticheron 3'),
  H('DOXASTICON FOR ST. NOBODY IN TONE EIGHT'), GLORY('Glory placeholder.'), P('aposticha doxastikon words'),
  H('THEOTOKION IN TONE EIGHT'), GLORY('Both now placeholder.'), P('aposticha theotokion words'),
  ...AFTER_APOSTICHA,
  H('RESURRECTIONAL APOLYTIKION IN TONE SIX'), P('resurrection apolytikion words'),
  H('APOLYTIKION OF ST. NOBODY IN TONE FOUR'), GLORY('Glory placeholder.'), P('saint apolytikion words'),
  H('THEOTOKION FROM THE HOROLOGION IN TONE FOUR'), GLORY('Both now placeholder.'), P('horologion theotokion words'),
  H('THE DISMISSAL'), SPK('Deacon', run('lead wisdom words')), SPK('Choir', run('lead answer words')),
  SPK('Priest', run('lead blessing words')),
  SPK('Priest', run('May omicron, by the prayers of '), run('(patron saint of the church)', '\\i'), run(' and lambda.')),
  SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

/** Great Vespers on a Sunday evening for a Monday feast: eight stichera, one
 *  Glory/Both-now paragraph, Old Testament readings, feast Aposticha verses. */
const feastEve = () => doc(
  TITLE('Great Vespers of Monday, October 25, 1999'), C('The Synthetic Feast'), C('(served on the evening prior)'),
  ...HEAD_FIXED,
  H('"LORD, I HAVE CRIED" IN TONE ONE'), P('psalm words'),
  SOURCE('For the Synthetic Feast in Tone One'),
  ...COUNTDOWN([8, 7, 6, 5, 4, 3, 2, 1], 'feast'),
  H('DOXASTICON FOR THE SYNTHETIC FEAST IN TONE SIX'), GLORY(), P('feast lic doxastikon words'),
  I('The entrance is made with the censer.'),
  H('O GLADSOME LIGHT'), P('gladsome light words'),
  H('SUNDAY EVENING PROKEIMENON IN TONE EIGHT'), I('sunday evening refrain words'),
  VERSE(1, 'sunday evening verse (Refrain)'),
  H('THE OLD TESTAMENT READINGS'),
  C('The First Reading'), SPK('Reader', run('The reading from Nobody. (1:1-3)')), P('first reading body'),
  P('first reading body more'),
  C('The Second Reading'), SPK('Deacon', run('wisdom words')),
  SPK('Reader', run('The reading from Somebody. (2:4)')), SPK('Deacon', run('attend words')), P('second reading body'),
  C('The Third Reading'), CB('The reading from the Prophecy of Nobody'), CB('(3:4-5)'), P('third reading body'),
  ...BEFORE_APOSTICHA,
  H('APOSTICHA FOR THE SYNTHETIC FEAST IN TONE TWO'), P('feast aposticha 0'),
  VERSE(1, 'feast aposticha verse 1'), P('feast aposticha 1'), VERSE(2, 'feast aposticha verse 2'), P('feast aposticha 2'),
  H('DOXASTICON FOR THE SYNTHETIC FEAST IN TONE SIX'), GLORY(), P('feast aposticha doxastikon words'),
  ...AFTER_APOSTICHA,
  H('APOLYTIKION OF THE SYNTHETIC FEAST IN TONE THREE'), P('feast apolytikion words (thrice)'),
  H('THE DISMISSAL'), SPK('Priest', run('May sigma, through tau.')), SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

/** Wednesday Daily Vespers (headed Thursday): six stichera, no entrance, a
 *  weekday prokeimenon, unnumbered Aposticha verses, and the fervent litany
 *  AFTER the troparia (C.4). */
const dailyWednesday = () => doc(
  TITLE('Daily Vespers of Thursday, January 14, 1999'), C('Synthetic Weekday Saint'), C('(served on the evening prior)'),
  ...HEAD_FIXED,
  H('“LORD, I HAVE CRIED” IN TONE FOUR'), P('weekday psalm words'),
  SOURCE('For St. Weekday in Tone Four', 'weekday melody words'),
  VERSE(6, 'weekday verse 6 words'), P('weekday sticheron 6 (twice)'),       // verse 5 not printed: sung to it
  ...COUNTDOWN([4, 3, 2, 1], 'weekday'),
  H('THEOTOKION IN TONE FOUR'), GLORY(), P('weekday theotokion words'),
  H('O GLADSOME LIGHT'), P('gladsome light words'),
  H('WEDNESDAY EVENING PROKEIMENON IN TONE FOUR'), I('weekday refrain words (twice)'),
  VERSE(1, 'weekday prokeimenon verse (Refrain)'),
  H('THE EVENING PRAYER'), SPK('Reader', run('evening prayer words')),
  H('THE LITANY OF SUPPLICATION'), SPK('Deacon', run('supplication petition words')),
  H('THE PEACE'), SPK('Priest', run('peace words')),
  H('APOSTICHA FROM THE OCTOECHOS IN TONE FOUR'), P('weekday aposticha 0'),
  STICHOS('weekday stichos one'), P('weekday aposticha 1'), STICHOS('weekday stichos two'), P('weekday aposticha 2'),
  H('DOXASTICON FOR ST. WEEKDAY IN TONE TWO'), GLORY('Glory placeholder.'), P('weekday aposticha doxastikon'),
  GLORY('Both now placeholder.'), P('weekday aposticha theotokion'),
  ...AFTER_APOSTICHA,
  H('APOLYTIKION OF ST. WEEKDAY IN TONE FOUR'), P('weekday apolytikion words'),
  H('THEOTOKION IN TONE FOUR'), GLORY(), P('weekday dismissal theotokion'),
  H('THE LITANY OF FERVENT SUPPLICATION'), SPK('Deacon', run('fervent petition words')),
  H('THE DISMISSAL'), SPK('Priest', run('May upsilon, through phi.')),
  ...COPYRIGHT);

/** Lenten Sunday Vespers (Sunday evening): a great prokeimenon, the prayer of
 *  St Ephrem printed, Lenten troparia. */
const lentenSunday = () => doc(
  TITLE('Lenten Sunday Vespers of Monday, March 15, 1999'), C('Synthetic Lenten Monday'), C('(served on the evening prior)'),
  ...HEAD_FIXED,
  H('“LORD, I HAVE CRIED” IN TONE TWO'), P('lenten psalm words'),
  SOURCE('From the Triodion in Tone Two'), ...COUNTDOWN([10, 9, 8, 7, 6, 5], 'triodion'),
  SOURCE('For St. Lent in Tone Four'), ...COUNTDOWN([4, 3, 2, 1], 'lent saint'),
  H('DOXASTICON FROM THE TRIODION IN TONE SIX'), GLORY(), P('lenten doxastikon words'),
  H('O GLADSOME LIGHT'), P('gladsome light words'),
  H('THE GREAT PROKEIMENON IN TONE EIGHT'), I('great refrain words'),
  VERSE(1, 'great verse one (Refrain)'), VERSE(2, 'great verse two (Refrain)'),
  VERSE(3, 'great verse three (Refrain)'), VERSE(4, 'great verse four (Refrain)'),
  ...BEFORE_APOSTICHA,
  H('APOSTICHA FROM THE TRIODION IN TONE FOUR'), P('lenten aposticha 0'),
  VERSE(1, 'lenten aposticha verse 1'), P('lenten aposticha 1'),
  VERSE(2, 'lenten aposticha verse 2'), P('lenten aposticha 2'),
  ...AFTER_APOSTICHA,
  H('LENTEN TROPARIA'), I('With prostrations.'), P('lenten troparion one'), P('lenten troparion two'),
  H('THE PRAYER OF ST. EPHREM'), SPK('Priest', run('ephrem prayer words')),
  H('THE DISMISSAL'), SPK('Priest', run('May chi, through psi.')), SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

/** A Soul Saturday eve: Daily Vespers that ends with the departed heirmoi and
 *  the memorial Trisagion at the kollyva, whose dismissal is the only one. */
const soulSaturdayEve = () => doc(
  TITLE('Daily Vespers of Saturday, February 13, 1999'), C('Synthetic Saturday of Souls'),
  C('(served on the evening prior)'),
  ...HEAD_FIXED,
  H('“LORD, I HAVE CRIED” IN TONE SIX'), P('souls psalm words'),
  SOURCE('For the Departed from the Octoechos in Tone Six'), ...COUNTDOWN([6, 5, 4, 3, 2, 1], 'souls'),
  H('DOXASTICON FOR THE DEPARTED IN TONE EIGHT'), GLORY('Glory placeholder.'), P('souls doxastikon'),
  H('THEOTOKION IN TONE EIGHT'), GLORY('Both now placeholder.'), P('souls theotokion'),
  H('O GLADSOME LIGHT'), P('gladsome light words'),
  H('FRIDAY EVENING PROKEIMENON IN TONE SEVEN'), I('friday refrain words'), VERSE(1, 'friday verse (Refrain)'),
  ...BEFORE_APOSTICHA,
  H('APOSTICHA FOR THE DEPARTED IN TONE SIX'), P('souls aposticha 0'),
  VERSE(1, 'souls aposticha verse 1'), P('souls aposticha 1'),
  H('THE HYMN OF ST. SIMEON THE GOD-RECEIVER'), SPK('Reader', run('simeon words')),
  H('HEIRMOI OF THE CANON FOR THE DEPARTED FROM THE PANNYCHIS IN TONE SIX'), P('first heirmos'), P('second heirmos'),
  H('THE TRISAGION PRAYERS'), SPK('Reader', run('trisagion prayers words')),
  H('APOLYTIKION FOR THE DEPARTED IN TONE EIGHT'), P('souls apolytikion words'),
  H('THE LITANY OF FERVENT SUPPLICATION'), SPK('Deacon', run('fervent petition words')),
  H('SOULS SATURDAY TRISAGION'), I('A synthetic rubric about the memorial table.'),
  H('TROPARIA FOR THE DEPARTED IN TONE FOUR'), P('first memorial troparion'),
  H('THE LITANY FOR THE DEPARTED'), SPK('Deacon', run('memorial petition words')), SPK('Choir', run('answer words')),
  H('THE PRAYER FOR THE DEPARTED'), SPK('Priest', run('memorial prayer words')),
  H('THE DISMISSAL'), SPK('Priest', run('May omega, through alpha.')), SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

/** The Litia and Artoklasia insert (DATED, filed under the Saturday; its
 *  header names the wrong date, as Dec 12 2026 LITART does: C.5, 9). */
const litart = () => doc(
  TITLE('The Litia and Artoklasia of Sunday, January 9, 1999'), C('(served on the evening prior)'),
  H('DOXASTICON & THEOTOKION AT THE LITIA PROCESSION IN TONE TWO'),
  I('Other litia hymns from the Menaion may be sung at the discretion of the pastor.'),
  GLORY('Glory placeholder.'), P('litia doxastikon words'), GLORY('Both now placeholder.'), P('litia theotokion words'),
  SUB('The Litia'),
  SPK('Deacon', run('litia petition one')), SPK('Choir', run('litia answer words')), I('(forty times)'),
  P('litia petition two'), SPK('Choir', run('litia answer words')),
  SPK('Priest', run('litia exclamation words')), SPK('Choir', run('Amen.')),
  H('THE PEACE'), SPK('Priest', run('peace words')), SPK('Choir', run('spirit words')),
  H('THE INTERCESSION'), SPK('Priest', run('intercession words')), I('The pastor may add locally venerated saints.'),
  SUB('The Artoklasia'),
  H('THEOTOKION IN TONE FIVE'), SPK('Clergy', run('first half words')), SPK('Choir', run('second half words')),
  SPK('Priest', run('blessing of loaves words')), SPK('Choir', run('Amen.')),
  H('TROPARION IN TONE SEVEN'), I('Clergy once, choir twice.'), P('troparion words'),
  H('THE GREAT DISMISSAL'), SPK('Priest', run('May beta, through gamma.')), SPK('Choir', run('Amen.')),
  I('Great Vespers resumes with the aposticha.'),
  ...COPYRIGHT);

/** A bilingual LITIA (MMDD, `Oct 12 Bilingual LITIA`): English column only. */
const bilingualLitia = () => doc(
  TITLE('The Litia and Artoklasia of the Synthetic Saint'),
  `\\trowd\\cellx4500\\cellx9000\\pard\\plain \\ltrpar\\qc\\intbl\\fs24 ${run('DOXASTICON AT THE LITIA PROCESSION IN TONE ONE', '\\ul')}\\cell `
    + `\\pard\\plain \\rtlpar\\qc\\intbl {\\rtlch\\fcs1 \\af1 \\ltrch\\fcs0 \\f1\\ul ${ARABIC}}\\cell \\trowd\\row\n`,
  ROW('english litia doxastikon words', ARABIC),
  SUB('The Litia'), ROW('Deacon: english petition words', ARABIC), ROW('Choir: english answer words', ARABIC),
  SUB('The Artoklasia'), ROW('Priest: english blessing words', `${ARABIC} ${ARABIC}`),
  ...COPYRIGHT);

module.exports = {
  SOURCE, STICHOS, COUNTDOWN,
  saturdayGreat, feastEve, dailyWednesday, lentenSunday, soulSaturdayEve, litart, bilingualLitia,
};
