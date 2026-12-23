'use strict';

// Synthetic Antiochian Guide Vespers (VESP) and Litia/Artoklasia (LITART,
// LITIA) files, one per variant in projects/antiochian-liturgy/research/
// guide-inventory.md (A.3, C.2-C.5) and research/other-services.md (1-2).
// They copy the LAYOUT of a Guide RTF (Word direct formatting: centred,
// underlined, bold, italic, sizes, lists, bilingual tables); every word in
// them is made up. The real texts are licensed and never enter git.

const {
  run, para, doc, TITLE, SMALL, H, SUB, C, CB, P, I, LI, SPK, VERSE, GLORY, ROW, ARABIC, NOTICE, COPYRIGHT,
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
const FERVENT = [
  H('THE LITANY OF FERVENT SUPPLICATION'), SPK('Deacon', run('fervent petition words')),
  SPK('Choir', run('answer words')), I('(thrice)'),
];
const BEFORE_APOSTICHA = [
  ...FERVENT,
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
 *  St Ephrem printed, Lenten troparia, and no Litany of Fervent Supplication
 *  (none of the 24 real Lenten Sunday files 2023-2026 prints one; `fervent`
 *  prints it). With `forgiveness`, the first one (Feb 22 2026 VESP): the rite
 *  of mutual forgiveness after the dismissal, with the theotokion sung during
 *  it. */
const lentenSunday = ({ forgiveness = false, fervent = false } = {}) => doc(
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
  ...(fervent ? BEFORE_APOSTICHA : BEFORE_APOSTICHA.slice(FERVENT.length)),
  H('APOSTICHA FROM THE TRIODION IN TONE FOUR'), P('lenten aposticha 0'),
  VERSE(1, 'lenten aposticha verse 1'), P('lenten aposticha 1'),
  VERSE(2, 'lenten aposticha verse 2'), P('lenten aposticha 2'),
  ...AFTER_APOSTICHA,
  H('LENTEN TROPARIA'), I('With prostrations.'), P('lenten troparion one'), P('lenten troparion two'),
  H('THE PRAYER OF ST. EPHREM'), SPK('Priest', run('ephrem prayer words')),
  H('THE DISMISSAL'), SPK('Priest', run('May chi, through psi.')), SPK('Choir', run('Amen.')),
  ...(forgiveness ? [
    H('THE CEREMONY OF MUTUAL FORGIVENESS'), I('A synthetic rubric about the exchange of forgiveness.'),
    H('THEOTOKION IN TONE TWO (**forgiveness melody**)'), P('forgiveness theotokion words'),
    I('A synthetic rubric about the end of the exchange.'),
    SPK('Priest', run('forgiveness blessing words')), SPK('Choir', run('Amen.')),
  ] : []),
  ...COPYRIGHT);

/** A Soul Saturday eve: Daily Vespers that ends with the departed heirmoi and
 *  the memorial Trisagion at the kollyva, whose dismissal is the only one. */
const soulSaturdayEve = ({ alleluia = false } = {}) => doc(
  TITLE('Daily Vespers of Saturday, February 13, 1999'), C('Synthetic Saturday of Souls'),
  C('(served on the evening prior)'),
  ...HEAD_FIXED,
  H('“LORD, I HAVE CRIED” IN TONE SIX'), P('souls psalm words'),
  SOURCE('For the Departed from the Octoechos in Tone Six'), ...COUNTDOWN([6, 5, 4, 3, 2, 1], 'souls'),
  H('DOXASTICON FOR THE DEPARTED IN TONE EIGHT'), GLORY('Glory placeholder.'), P('souls doxastikon'),
  H('THEOTOKION IN TONE EIGHT'), GLORY('Both now placeholder.'), P('souls theotokion'),
  H('O GLADSOME LIGHT'), P('gladsome light words'),
  // Feb 13 2026 VESP: "Alleluia" with the verses for the departed instead.
  ...(alleluia
    ? [H('“ALLELUIA” IN TONE EIGHT'), SPK('Choir', run('alleluia words.')),
      VERSE(1, 'first departed verse words.'), VERSE(2, 'second departed verse words.')]
    : [H('FRIDAY EVENING PROKEIMENON IN TONE SEVEN'), I('friday refrain words'), VERSE(1, 'friday verse (Refrain)')]),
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

// ── Shapes found when the 2026 VESP and LITART files were converted (review, 12-21) ──

/** Saturday Great Vespers in Paschaltide (Apr 18 2026 VESP): "Christ is risen"
 *  at the opening with links to its settings, an "Also for …" source label,
 *  the Saturday prokeimenon as the 2026 files print it ("Choir: … (ONCE)",
 *  then "Verse N. … (Refrain)"), the Paschal stichera at the Aposticha (each
 *  AFTER its verse) and "THE DOXASTICON …" headings. */
const paschalSaturday = () => doc(
  TITLE('Great Vespers of Sunday, May 2, 1999'), C('Synthetic Paschal Sunday'), C('(served on the evening prior)'),
  H('VARIOUS ARRANGEMENTS OF “CHRIST IS RISEN”'), C('First setting (slow) // Second setting (quick)'),
  SPK('Priest', run('opening blessing words')), SPK('Choir', run('Amen.')),
  SPK('Priest', run('paschal troparion words')), SPK('Choir', run('paschal troparion words')),
  ...HEAD_FIXED,
  H('“O LORD I HAVE CRIED” IN TONE ONE'), SPK('Choir', run('paschal psalm words')),
  SOURCE('For the Synthetic Sunday in Tone One'), ...COUNTDOWN([10, 9, 8, 7, 6, 5, 4, 3], 'paschal'),
  SOURCE('Also for the Synthetic Sunday in Tone Two'), ...COUNTDOWN([2, 1], 'also'),
  H('DOXASTICON FOR THE SYNTHETIC SUNDAY IN TONE SIX'), GLORY(), P('paschal lic doxastikon words'),
  H('O GLADSOME LIGHT'), SPK('Choir', run('gladsome light words')), SPK('Deacon', run('evening prokeimenon words')),
  H('SATURDAY PROKEIMENON IN TONE SIX'), SPK('Choir', run('paschal refrain words. (ONCE)')),
  VERSE(1, 'first paschal verse words. (Refrain)'), VERSE(2, 'second paschal verse words. (Refrain)'),
  ...BEFORE_APOSTICHA,
  H('THE PASCHAL STICHERA IN TONE FIVE'),
  ...[1, 2, 3, 4].flatMap(n => [VERSE(n, `paschal verse ${n} words`), P(`paschal aposticha ${n}`)]),
  H('THE DOXASTICON FOR THE SYNTHETIC SUNDAY IN TONE FIVE'), GLORY('Glory placeholder.'), P('paschal aposticha doxastikon'),
  H('THE DOXASTICON FOR PASCHA IN TONE FIVE'), GLORY('Both now placeholder.'), P('pascha doxastikon words'),
  ...AFTER_APOSTICHA,
  H('APOLYTIKION FOR THE SYNTHETIC SUNDAY IN TONE SEVEN'), P('paschal apolytikion words'),
  H('THE DISMISSAL'), SPK('Priest', run('May rho, through sigma.')), SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

/** An undated feast file (`Dec 03 VESP`, converted with --year): it can fall
 *  on any weekday, so it prints the prokeimenon of each (Sunday to Friday,
 *  "Choir: … (twice)" / "Verse. …" / "Choir: …"); Lord I have cried prints
 *  Verse 10 and 9 with no sticheron (eight stichera); New Testament readings
 *  with the reference on its own line; an Aposticha for a feast of the
 *  Theotokos; "APOLYTIKIA AND THEOTOKION OF THE DAY" with an underlined
 *  source label and a centred "Theotokion in Tone Four". */
const WEEKDAY_PROKEIMENA = [['SUNDAY', 'EIGHT'], ['MONDAY', 'FOUR'], ['TUESDAY', 'ONE'], ['WEDNESDAY', 'FIVE'],
  ['THURSDAY', 'SIX'], ['FRIDAY', 'SEVEN']];
const undatedFeast = () => doc(
  TITLE('Great Vespers of December 04'), C('Synthetic Feast of the Theotokos'), C('(served on the evening prior)'),
  ...HEAD_FIXED,
  H('“LORD, I HAVE CRIED” IN TONE TWO'), P('+ feast psalm words'), P('+ more feast psalm words'),
  VERSE(10, 'unsung verse 10 words'), VERSE(9, 'unsung verse 9 words'),
  SOURCE('For the Synthetic Feast in Tone Two', 'feast melody words'), ...COUNTDOWN([8, 7, 6, 5], 'feast'),
  SOURCE('Also for the Synthetic Feast in Tone Two', 'second feast melody'), ...COUNTDOWN([4, 3, 2, 1], 'also feast'),
  H('DOXASTICON OF THE SYNTHETIC FEAST IN TONE SIX'), GLORY('Glory placeholder.'), P('feast doxastikon words'),
  H('THEOTOKION IN TONE SIX'), GLORY('Both now placeholder.'), P('feast theotokion words'),
  H('O GLADSOME LIGHT'), P('gladsome light words'),
  ...WEEKDAY_PROKEIMENA.flatMap(([day, tone]) => [H(`${day} PROKEIMENON IN TONE ${tone}`),
    SPK('Choir', run(`${day.toLowerCase()} refrain words. (twice)`)),
    para('ql', `${run('Verse.', '\\b\\i')}${run(` ${day.toLowerCase()} verse words.`, '\\i')}`),
    SPK('Choir', run(`${day.toLowerCase()} refrain words.`))]),
  H('THE NEW TESTAMENT READINGS'),
  C('The First Passage'), SPK('Reader', run('The reading from the Acts of Nobody. (6:1-7)')),
  SPK('Deacon', run('attend words')), SPK('Reader', run('first passage body')),
  C('The Second Passage'), SPK('Reader', run('Reading from the Epistle of Nobody.')), P('(7:1-2)'),
  SPK('Deacon', run('attend words')), SPK('Reader', run('second passage body')),
  ...BEFORE_APOSTICHA,
  H('THE APOSTICHA FOR THE NATIVITY OF THE THEOTOKOS IN TONE FOUR'), P('feast aposticha 0'),
  VERSE(1, 'feast aposticha verse 1'), P('feast aposticha 1'), VERSE(2, 'feast aposticha verse 2'), P('feast aposticha 2'),
  H('DOXASTICON OF THE SYNTHETIC FEAST IN TONE SIX'), GLORY('Glory placeholder. Both now placeholder.'),
  P('feast aposticha doxastikon'),
  ...AFTER_APOSTICHA,
  H('APOLYTIKIA AND THEOTOKION OF THE DAY FROM THE HOROLOGION'),
  H('For the Apostles in Tone Three'), P('apostles apolytikion words'),
  C('For St. Nobody in Tone Four'), GLORY('Glory placeholder.'), P('saint apolytikion words'),
  C('Theotokion in Tone Four'), GLORY('Both now placeholder.'), P('day theotokion words'),
  H('THE DISMISSAL'), SPK('Priest', run('May tau, through upsilon.')), SPK('Choir', run('Amen.')),
  ...COPYRIGHT);

// ── Bilingual files: Arabic and English side by side in table cells ───────────

/** Paragraphs in one table cell; the last ends the cell. */
const cell = (align, bodies, size = 28) => [].concat(bodies).map((b, i, all) =>
  `\\pard\\plain \\ltrpar\\${align}\\intbl\\fs${size} ${b}${i === all.length - 1 ? '\\cell ' : '\\par '}`).join('');
const row = (...cells) => `\\trowd\\trgaph108\\cellx4500\\cellx9000${cells.join('')}\\trowd\\row\n`;
/** Arabic in its own font (read as Arabic), and Arabic set in a Latin font:
 *  the same bytes decode as accented Latin letters, as in the 2026 files. */
const AR = (ctl = '') => `{\\rtlch\\fcs1 \\af1 \\ltrch\\fcs0 \\f1${ctl} ${ARABIC}}`;
const AR_LATIN = (ctl = '') => `{\\rtlch\\fcs1 \\af0 \\ltrch\\fcs0 \\f0${ctl} ${ARABIC} ${ARABIC}: ${ARABIC}}`;
/** Bilingual VESP (Arabic first): a heading row, centred BOLD, not underlined. */
const BH = (t, size = 28) => row(cell('qc', AR('\\b')), cell('qc', run(t, '\\b'), size));
/** A heading whose melody is not bold ("… IN TONE FOUR (**melody**)"). */
const BHM = (t, melody) => row(cell('qc', AR('\\b')),
  cell('qc', `${run(`${t} `, '\\b')}${run('(')}${run(`**${melody}**`, '\\i')}${run(')')}`));
/** A centred bold mixed-case line: a source label or a sub-title, not a heading. */
const BC = (t) => row(cell('qc', AR('\\b')), cell('qc', run(t, '\\b')));
const BP = (t, ctl = '') => row(cell('ql', AR_LATIN(ctl)), cell('ql', run(t, ctl)));
const BV = (n, t) => row(cell('ql', AR_LATIN('\\i')), cell('ql', `${run(`Verse ${n}.`, '\\b\\i')}${run(` ${t}`, '\\i')}`));

/** A bilingual Saturday (Aug 01 2026 Bilingual VESP): Arabic in the first
 *  column (some of it in a Latin font), English in the second, headings
 *  centred bold with curly quotes, an Arabic column's letterless reference,
 *  an upright Glory, a mixed-case "Theotokion from Menaion …" heading, a
 *  plural Apolytikia heading with "TONE THREE *melody*" sub-labels, and the
 *  Department of Liturgics line opening the notice. */
const bilingualSaturday = () => doc(
  TITLE('Great Vespers of Sunday, January 10, 1999; Tone 8'), C('Synthetic Bilingual Sunday'),
  C('(served on the evening prior)'),
  BH('PSALM 103'), BP('Reader: introductory psalm words'),
  BH('THE GREAT LITANY'), BP('Deacon: first petition words'), BP('Choir: answer words. (use this response until noted below)'),
  BH('“O LORD, I HAVE CRIED” IN TONE EIGHT', 27), BP('psalm one-forty words'), BP('psalm one-forty-one words'),
  BC('For the Resurrection in Tone Eight'),
  ...[10, 9, 8, 7, 6, 5].flatMap(n => [BV(n, `resurrection verse ${n} words`), BP(`resurrection sticheron ${n}`)]),
  BC('For St. Nobody in Tone Four (**nobody melody**)'),
  ...[4, 3, 2, 1].flatMap(n => [BV(n, `saint verse ${n} words`), BP(`saint sticheron ${n}`)]),
  BH('DOXASTICON FOR ST. NOBODY IN TONE SIX'), BP('Glory to the Father, and to the Son, and to the Holy Spirit.'),
  BP('lic doxastikon words'),
  BC('Theotokion from Menaion in Tone Eight'), BP('Both now and ever, and unto ages of ages. Amen.', '\\i'),
  BP('dogmatikon words'),
  BH('O GLADSOME LIGHT'), BP('Choir: gladsome light words'), BP('Deacon: evening prokeimenon words'),
  BH('SATURDAY PROKEIMENON IN TONE SIX', 27), BP('Choir: bilingual refrain words. (ONCE)'),
  BV(1, 'first bilingual verse words. (Refrain)'), BV(2, 'second bilingual verse words. (Refrain)'),
  BH('THE OLD TESTAMENT READINGS'),
  BC('The First Reading'),
  row(cell('ql', [AR_LATIN(), run('(14:10-21)')]), cell('ql', run('Reader: The Reading is from Nobody (1:2-3).'))),
  BP('Deacon: wisdom words'), BP('Reader: first reading body'),
  BH('THE PEACE'), BP('Priest: peace words'), BP('Choir: spirit words'),
  BH('APOSTICHA FOR THE RESURRECTION IN TONE EIGHT'), BP('aposticha sticheron 0'),
  ...[1, 2, 3].flatMap(n => [BV(n, `aposticha verse ${n} words`), BP(`aposticha sticheron ${n}`)]),
  BH('THE HYMN OF ST. SIMEON THE GOD-RECEIVER'), BP('Reader: simeon words'),
  BH('RESURRECTIONAL APOLYTIKION IN TONE EIGHT'), BP('resurrection apolytikion words'),
  BH('APOLYTIKIA FOR ST. NOBODY'), BP('TONE THREE *first apolytikion melody*'), BP('first saint apolytikion words'),
  BP('TONE FIVE *second apolytikion melody*'), BP('Glory to the Father, and to the Son, and to the Holy Spirit.', '\\i'),
  BP('second saint apolytikion words'),
  BHM('RESURRECTIONAL THEOTOKION IN TONE FOUR', 'theotokion melody'),
  BP('Both now and ever, and unto ages of ages. Amen.', '\\i'), BP('resurrectional theotokion words'),
  BH('THE DISMISSAL'), BP('Deacon: lead wisdom words'), BP('Choir: lead answer words'),
  BP('Priest: May phi, through chi.'), BP('Choir: Amen.'),
  para('qc', run('These texts have been prepared by the Department of Liturgics of nobody.', '\\b')),
  NOTICE('Portions of the texts are Copyright of nobody; used with permission.'));

/** A bilingual LITART of a feast (Dec 24 Bilingual LITART): English in the
 *  FIRST column, the title block opening with the bare day, "In Tone Five" on
 *  its own line under the heading and "In Tone Six" before the theotokion,
 *  "The Litia" and "The Artoklasia" as centred bold mixed-case titles, the
 *  choir's answers printed as lines. */
const LB = (t, size = 28) => row(cell('qc', run(t, '\\b'), size), cell('qc', AR('\\b')));
const LP = (t, ctl = '') => row(cell('ql', run(t, ctl)), cell('ql', AR(ctl)));
const bilingualLitart = () => doc(
  TITLE('December 24'), TITLE('The Service of the Litia and Artoklasia'), TITLE('The Synthetic Nativity'),
  LB('DOXASTICA OF THE LITIA PROCESSION'), LB('In Tone Five'),
  LP('Glory to the Father, and to the Son, and to the Holy Spirit.', '\\i'), LP('litia doxastikon words'),
  LB('In Tone Six'), LP('Both now and ever, and unto ages of ages. Amen.', '\\i'), LP('litia theotokion words'),
  LP('After the hymns, a synthetic rubric.', '\\i'),
  LB('The Litia'), LP('Deacon: litia petition one'), LP('Choir: Lord, have mercy. (thrice)'),
  LP('Deacon: litia petition two'), LP('Choir: Lord, have mercy. (forty times)'),
  LP('Priest: litia exclamation words'), LP('Choir: Amen.'),
  LB('THE PEACE'), LP('Priest: peace words'), LP('Choir: spirit words'),
  LB('THE INTERCESSION'), LP('Priest: intercession words'), LP('Choir: Amen. (for each petition)'),
  LB('The Artoklasia', 32),
  LB('THEOTOKION IN TONE FIVE'), LP('Clergy: first half words'), LP('Choir: second half words'),
  LP('Priest: blessing of loaves words'), LP('Choir: Amen.'),
  LB('TROPARION IN TONE SEVEN'), LP('troparion words'),
  LB('THE GREAT DISMISSAL'), LP('Priest: May psi, through omega.'), LP('Choir: Amen.'),
  ...COPYRIGHT);

/**
 * A weekend Eve of the Nativity or Theophany (GL-153): Great Vespers with
 * all the readings ("2 Nativity VESP", "2-Theophany VESP"). No prokeimenon;
 * three series of lessons, the first two each followed by a troparion with
 * its refrain, psalm stichoi "+ … (Refrain)", and Glory … the troparion
 * whole; then the Epistle and the Gospel. The REFERENCES are real (the KJV is
 * read for them); every lesson's own words are made up and marked GUIDE, so a
 * test can show none of them is kept. `series`: the second edition's
 * "THE FIRST SERIES OF OLD TESTAMENT PASSAGES" headings, numbering anew.
 */
const weekendEve = ({ feast = 'nativity', series = false, entrance = 'THE HOLY ENTRANCE' } = {}) => {
  const nat = feast === 'nativity';
  const head = (n) => H(series ? `THE ${['FIRST', 'SECOND', 'THIRD'][n]} SERIES OF OLD TESTAMENT PASSAGES` : 'THE OLD TESTAMENT READINGS');
  const label = (k) => C(`The ${['First', 'Second', 'Third', 'Fourth', 'Fifth'][k]} Reading`);
  // A lesson's made-up words: long enough (20+) for corpus-run's leak check to count it as a reading.
  const body = (words) => `GUIDE ${words} lesson alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho`;
  const lesson = (k, title, words) => [label(k), SPK('Deacon', run('wisdom words')), SPK('Reader', run(title)),
    SPK('Deacon', run('attend words')), SPK('Reader', run(body(words)))];
  // [title, Nativity reference; Theophany reference]
  const R = nat
    ? ['The reading from Genesis. (1:1-3)', 'The reading from the Prophecy of Jeremiah (Baruch 3:36-4:4).',
      'The reading from the Prophecy of Micah. (4:6-7, 5:2-4)', 'The reading from the Prophecy of Isaiah. (9:6-7)']
    : ['The reading from Genesis. (1:1-3)', 'The Reading from Exodus (15:22-16:1).',
      'The reading from the Fourth Book of Kings. (II Kings 2:6-8)', 'The reading from the Third Book of Kings. (I Kings 18:30-32)'];
  return doc(
    TITLE(nat ? 'Great Vespers on December 24' : 'Great Vespers of January 06'),
    C(nat ? 'The Synthetic Nativity of Nobody' : 'The Synthetic Theophany of Nobody'),
    ...(nat ? [] : [C('(served on the evening prior)')]),
    ...HEAD_FIXED,
    H('"LORD, I HAVE CRIED" IN TONE TWO'), SPK('Choir', run('lord i have cried words')), P('psalm words'),
    SOURCE('For the Synthetic Feast in Tone Two'),
    ...COUNTDOWN([6, 5, 4, 3, 2, 1], 'eve'),
    H('DOXASTICON FOR THE SYNTHETIC FEAST IN TONE TWO'), GLORY('Glory placeholder.'), P('eve lic doxastikon words'),
    H(entrance), I('(entrance rubric words)'), SPK('Deacon', run('entrance prayer words')), SPK('Deacon', run('Wisdom! Stand upright!')),
    H('O GLADSOME LIGHT'), SPK('Choir', run('gladsome light words')),
    I('No daily prokeimenon placeholder words.'),
    head(0), ...lesson(0, R[0], 'first'), ...lesson(1, R[1], 'second'),
    H('TROPARION IN TONE SIX'), SPK('Choir', run('eve troparion one words')), P('Refrain: eve refrain one words'),
    H('STICHOI FROM PSALM 86 IN TONE SIX'), P('+ first stichos words (Refrain)'), P('+ second stichos words (Refrain)'),
    H('TROPARION IN TONE SIX'), GLORY('Glory placeholder.'), P('eve troparion one whole words'),
    head(1), ...lesson(series ? 0 : 2, R[2], 'third'),
    H('TROPARION IN TONE FIVE'), P('eve troparion two words'), P('(Refrain) …eve refrain two words'),
    H('STICHOI FROM PSALM 92 IN TONE FIVE'), P('+ third stichos words (Refrain)'),
    H('TROPARION IN TONE FIVE'), GLORY('Glory placeholder.'), P('eve troparion two whole words'),
    head(2), ...lesson(series ? 0 : 3, R[3], 'fourth'),
    H('THE EPISTLE'), SPK('Deacon', run('attend words')), SPK('Reader', run('epistle prokeimenon words')),
    SPK('Deacon', run('wisdom words')),
    SPK('Reader', run(nat ? 'The reading from the Epistle of St. Paul to the Hebrews. (1:1-3)'
      : 'The reading from the First Epistle of St. Paul to the Corinthians. (9:19-21)')),
    SPK('Deacon', run('attend words')), SPK('Reader', run(body('epistle'))),
    SPK('Priest', run('peace to the reader words')), SPK('Choir', run('alleluia words')),
    H('THE GOSPEL'), SPK('Deacon', run('gospel wisdom words')), SPK('Priest', run('peace words')), SPK('Choir', run('spirit words')),
    SPK('Priest', run(`The reading from the Holy Gospel according to St. Luke. (${nat ? '2:1-3' : '3:1-3'})`)),
    SPK('Choir', run('glory to thee words')), SPK('Deacon', run('attend words')),
    SPK('Priest', run(body('gospel'))), P(body('gospel more')),
    SPK('Choir', run('glory to thee words')),
    ...BEFORE_APOSTICHA,
    LI('If your parish will offer the Service of the Litia and Artoklasia, it is done here.'),
    H('THE APOSTICHA FOR THE SYNTHETIC FEAST'), C('In Tone Two'), P('eve aposticha 0'),
    VERSE(1, 'eve aposticha verse 1'), P('eve aposticha 1'), VERSE(2, 'eve aposticha verse 2'), P('eve aposticha 2'),
    H('DOXASTICON FOR THE SYNTHETIC FEAST IN TONE FOUR'), GLORY(), P('eve aposticha doxastikon words'),
    ...AFTER_APOSTICHA,
    H('APOLYTIKION OF THE SYNTHETIC FEAST IN TONE FOUR'), P('eve apolytikion words'),
    H('THE DISMISSAL'), SPK('Deacon', run('lead wisdom words')), SPK('Choir', run('lead answer words')),
    SPK('Priest', run('May sigma, through tau.')), SPK('Choir', run('Amen.')),
    ...COPYRIGHT);
};

module.exports = {
  SOURCE, STICHOS, COUNTDOWN, WEEKDAY_PROKEIMENA,
  saturdayGreat, feastEve, dailyWednesday, lentenSunday, soulSaturdayEve, litart, bilingualLitia,
  paschalSaturday, undatedFeast, bilingualSaturday, bilingualLitart, weekendEve,
  // The bilingual table helpers (the bilingual ORTHROS fixtures reuse them).
  cell, row, AR, LB, LP,
};
