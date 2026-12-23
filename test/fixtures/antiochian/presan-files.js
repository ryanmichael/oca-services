'use strict';

// Synthetic Antiochian Guide Presanctified files (GL-094): the weekly PRESAN
// variables and the Presanctified template, in the shapes measured on the real
// archive (projects/antiochian-liturgy/notes/GL-094.md). They copy the LAYOUT
// of a Guide RTF (centred, underlined, bold, italic, lists); every word in
// them is made up. The real texts are licensed and never enter git.

const { run, doc, TITLE, H, C, P, I, LI, SPK, VERSE, GLORY, COPYRIGHT } = require('./read-files');

/** The lesson's own words: a converted file must never hold them. */
const LESSON = (n) => `synthetic lesson ${n} words that the converter must never keep, `
  + 'long enough for the scripture check to take them for a reading paragraph of the Guide';

const TEN = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

/** Verse N…1, each with its sticheron; `from` drops the verses above it unsung. */
const countdown = (ns, skip = null) => ns.flatMap(n => [VERSE(n, `presan verse ${n} words`),
  ...(n === skip ? [] : [P(`presan sticheron ${n}`)])]);

/**
 * The readings, as the Guide prints them. `passages`: the older heading
 * ("THE OLD TESTAMENT PASSAGES"); `rubricAfterFirst: false`: no rubric between
 * the first lesson and "The Second Reading" (2026-03-26/27), with a second
 * prokeimenon long enough to look like a lesson to the leak check.
 */
const READINGS = ({ uprightRubric = false, passages = false, rubricAfterFirst = true, carry = false } = {}) => [
  H(passages ? 'THE OLD TESTAMENT PASSAGES' : 'THE OLD TESTAMENT READINGS'),
  C('The First Reading'),
  // `carry`: unlabelled lines, said by the reader when first, else by the last speaker.
  ...(carry ? [P('Synthetic first!')] : []),
  SPK('Deacon', run('Synthetic prokeimenon call!')),
  ...(carry ? [P('Synthetic answer!')] : []),
  SPK('Reader', run('first prokeimenon words of the synthetic day')),
  P('Verse: a synthetic prokeimenon verse of seven words'),
  SPK('Deacon', run('Synthetic wisdom!')),
  SPK('Reader', run('The Reading from Genesis. (1:1-5)')),
  SPK('Deacon', run('Synthetic attend!')),
  SPK('Reader', run(LESSON(1))),
  P(`${LESSON(1)}, a second paragraph`),
  ...(rubricAfterFirst ? [I('A rubric after the first reading.')] : []),
  C('The Second Reading'),
  SPK('Reader', run(rubricAfterFirst ? 'second prokeimenon words'
    : 'second prokeimenon words, long enough to be taken for a lesson by a check that never stops at a centred label line')),
  P('Synthetic command!'),
  I('A rubric before the light.'),
  // Some files set a rubric upright among the announcements (2026-03-26/27).
  ...(uprightRubric ? [P('The people remain synthetic standing while the priest turns.')] : []),
  SPK('Priest', run('Synthetic upright!')),
  SPK('Priest', run('synthetic light words')),
  SPK('Reader', run('The Reading from Proverbs. (1:1-6)')),
  SPK('Deacon', run('Synthetic attend again!')),
  // A lesson whose first paragraph carries no speaker.
  P(LESSON(2)),
  SPK('Reader', run(`${LESSON(2)}, a second paragraph`)),
  LI('The service continues as usual.'),
];

const DISMISSAL = [
  H('THE DISMISSAL'),
  SPK('Priest', run('synthetic glory words')),
  SPK('Choir', run('synthetic glory answer')),
  SPK('Priest', run('May synthetic, by the prayers of '), run('(patron saint of the church)', '\\i'), run(' and the rest.')),
  SPK('Choir', run('Amen.')),
];

/** A fifth-week file prints the whole opening: Psalm 103, the lamp-lighting
 *  prayers, the Great Litany, the Kathisma under its psalms' headings. */
const KATHISMA = (ordinal, psalm) => [
  H('THE PSALM OF INTRODUCTION—PSALM 103'), SPK('Reader', run('synthetic introductory psalm words')),
  H('LAMP LIGHTING PRAYERS OF VESPERS'), SPK('Priest', run('synthetic lamp lighting words')),
  H('THE GREAT LITANY'), SPK('Deacon', run('synthetic great litany words')),
  H(`${ordinal} KATHISMA, FIRST STASIS`), H(`PSALM ${psalm}`), P('synthetic psalm words'),
  H(`PSALM ${psalm + 1}`), P('synthetic psalm words again'),
  H('THE LITTLE LITANY'), SPK('Deacon', run('synthetic little litany words')),
];

/**
 * A weekly file. `verses`: the numbered verses printed with a sticheron each;
 * `penitential`: the fifth Wednesday's ten stichera before Verse 10 and ten
 * more after Verse 1 (30 in all); `kathisma`: [ordinal, first psalm];
 * `saint`: the Epistle, Gospel and Koinonikon of a saint's day; `compline`:
 * the first Wednesday's Compline Gospel.
 */
const weekly = ({ date = 'March 17, 2027', tone = 'EIGHT', verses = TEN, penitential = false,
  kathisma = null, saint = false, plainReading = true, uprightRubric = false, passages = false,
  rubricAfterFirst = true, title = 'Presanctified Divine Liturgy Variables on', toneLine = true,
  skipHymn = null, penitentialBefore = 10, theotokion = true, readings = true, dismissal = true, carry = false,
  compline = false, gospelLesson = 'plain', usualKoinonikon = false, refuse = null, epistleTitle = 'priest' } = {}) => doc(
  ...(title ? [TITLE(title), TITLE(date)] : []),
  // `title: null, toneLine: null`: no title block at all.
  ...(toneLine ? [TITLE(`Tone 8; Synthetic Weekday in Great Lent`)] : toneLine === false ? [TITLE('Synthetic Weekday in Great Lent')] : []),
  ...(title || toneLine !== null ? [C('Synthetic commemoration')] : []),
  LI('For the full, invariable parts see the synthetic template.'),
  ...(kathisma ? KATHISMA(...kathisma) : []),
  H(`“O LORD I HAVE CRIED” IN TONE ${tone}`),
  ...(penitential ? [P('+ synthetic psalm line one'), P('+ synthetic psalm line two')] : []),
  C(`For the Synthetic Weekday in Tone ${tone[0]}${tone.slice(1).toLowerCase()}`),
  // Each penitential sticheron follows its psalm verse, set in italics ("+ …").
  ...(penitential ? Array.from({ length: penitentialBefore }, (_, i) => [I(`+ synthetic psalm verse ${i + 1}`), P(`penitential sticheron ${i + 1}`)]).flat() : []),
  ...countdown(verses, skipHymn),
  ...(penitential ? Array.from({ length: 10 }, (_, i) => [I(`+ synthetic psalm verse after ${i + 1}`), P(`penitential sticheron after ${i + 1}`)]).flat() : []),
  H('THEOTOKION FROM THE MENAION IN TONE ONE'), GLORY(), ...(theotokion ? [P('synthetic theotokion words')] : []),
  LI('An instruction at the theotokion.'),
  SPK('Deacon', run('Synthetic wisdom upright!')),
  ...(kathisma ? [H('THE HOLY ENTRANCE'), SPK('Deacon', run('Synthetic entrance wisdom!'))] : []),
  H(plainReading ? 'O GLADSOME LIGHT (Plain Reading)' : 'O GLADSOME LIGHT'), SPK('Reader', run('synthetic gladsome words')),
  // `readings: 'empty'` / `dismissal: 'empty'`: the heading with nothing under it.
  ...(readings === 'empty' ? [H('THE OLD TESTAMENT READINGS'), LI('The service continues as usual.')]
    : readings ? READINGS({ uprightRubric, passages, rubricAfterFirst, carry }) : []),
  // `compline`: the first Wednesday's Compline Gospel, under its own heading.
  ...(compline ? [
    H('THE WEDNESDAY COMPLINE GOSPEL'),
    SPK('Priest', run('The reading from the Holy Gospel according to St. Mark. (11:22-26 & Matt 7:7-8)')),
    P('synthetic compline words never kept'),
  ] : []),
  // A saint's day, in the template's shape (its "THE EPISTLE" and "THE
  // GOSPEL"): the announcements, the title, the lesson, the closing lines.
  // `gospelLesson`: 'plain' (no speaker) or 'priest' (labelled, as the real
  // files print it); `usualKoinonikon`: the usual hymn printed after the
  // saint's (2018); `refuse`: a shape the converter must refuse ('noLesson',
  // 'secondLesson', 'twoEpistles', 'twoKoinonika'; 'lessonLast' is read: the
  // Gospel's lesson is its last line); `epistleTitle: 'plain'`: the Epistle's
  // title with no speaker.
  ...(saint ? [
    I('A synthetic rubric before the Epistle.'),
    H('THE EPISTLE (For the Synthetic Martyrs)'),
    // `carry`: unlabelled lines before the title, the reader's when first, else the last speaker's.
    ...(carry ? [P('Synthetic epistle first!')] : []),
    SPK('Deacon', run('Synthetic epistle attend!')),
    ...(carry ? [P('Synthetic epistle answer!')] : []),
    SPK('Reader', run('synthetic saint prokeimenon words')),
    SPK('Deacon', run('Synthetic epistle wisdom!')),
    // The priest announces the Epistle (2018-2024; 2026: the reader).
    epistleTitle === 'plain' ? P('The reading from the Epistle of St. Paul to the Hebrews. (12:1-10)')
      : SPK('Priest', run('The reading from the Epistle of St. Paul to the Hebrews. (12:1-10)')),
    SPK('Deacon', run('Synthetic epistle attend again!')),
    ...(refuse === 'noLesson' ? [] : [SPK('Reader', run('synthetic epistle words never kept')),
      P('synthetic epistle words never kept, a second paragraph')]),
    SPK('Priest', run('Synthetic peace to the reader!')),
    SPK('Choir', run('Synthetic alleluia.')),
    ...(refuse === 'secondLesson' ? [P('synthetic second lesson words never kept')] : []),
    ...(refuse === 'twoEpistles' ? [H('THE EPISTLE'),
      SPK('Reader', run('The reading from the Epistle of St. Paul to the Romans. (1:1-2)')), P('synthetic words')] : []),
    H('THE GOSPEL (For the Synthetic Martyrs)'),
    SPK('Deacon', run('Synthetic gospel wisdom!')),
    I('A synthetic rubric at the Gospel.'),
    SPK('Priest', run('Synthetic peace to all.')),
    SPK('Choir', run('Synthetic and to thy spirit.')),
    SPK('Priest', run('The reading from the Holy Gospel according to St. Matthew. (20:1-16)')),
    SPK('Choir', run('Synthetic glory to thee.')),
    SPK('Deacon', run('Synthetic gospel attend!')),
    gospelLesson === 'priest' ? SPK('Priest', run('synthetic gospel words never kept')) : P('synthetic gospel words never kept'),
    ...(refuse === 'lessonLast' ? [] : [SPK('Choir', run('Synthetic glory to thee again.'))]),
    I('A synthetic rubric before the koinonikon.'),
    H('THE KOINONIKON (COMMUNION HYMN) FOR THE SYNTHETIC MARTYRS IN TONE ONE'),
    SPK('Choir', run('synthetic koinonikon words')),
    ...(refuse === 'twoKoinonika' ? [H('KOINONIKON (COMMUNION HYMN) FOR THE SAINT'), P('synthetic words')] : []),
    ...(usualKoinonikon ? [I('A synthetic rubric for the usual hymn.'),
      H('THE KOINONIKON (COMMUNION HYMN)'), SPK('Choir', run('synthetic usual koinonikon words'))] : []),
    H('**ENDNOTE**'), P('synthetic endnote words'),
  ] : []),
  ...(dismissal === 'empty' ? [H('THE DISMISSAL')] : dismissal ? DISMISSAL : []), ...COPYRIGHT);

/**
 * The template: its parts in order, "Let my prayer arise" sung by priest and
 * choir, and the rest of the Antiochian order (GL-157): the litanies with the
 * choir's answers as italic instructions ("The choir responds “…” (thrice)"),
 * Psalm 50 with the choir's conclusion of "Now the Powers" inside it, the
 * Prayer of St Ephrem again, the Lenten post-communion hymn, Psalms 33 and 144
 * after the Dismissal.
 */
const template = ({ choirRefrains = 6 } = {}) => doc(
  TITLE('The Synthetic Presanctified Liturgy'),
  H('“O LORD, I HAVE CRIED”'), SPK('Choir', run('template lord i have cried words')),
  P('+ template psalm line'),
  H('LET MY PRAYER ARISE'),
  I('A rubric for the censing.'),
  P('The people make one synthetic metanoia.'),
  SPK('Priest', run('template refrain words')),
  ...['one', 'two', 'three', 'glory', 'now'].flatMap((v, i) => [
    I(`The priest moves ${v}.`),
    SPK('Priest', run(`template verse ${v} words`)),
    ...(i < choirRefrains - 1 ? [SPK('Choir', run('template refrain words'))] : []),
  ]),
  SPK('Priest', run('template first half;')),
  SPK('Priest', run('template second half;')),
  ...(choirRefrains >= 6 ? [SPK('Choir', run('template last half words'))] : []),
  H('THE PRAYER OF ST. EPHRAIM THE SYRIAN'), SPK('Priest', run('template ephraim words')), P('template ephraim line two'),
  // Not the notice: each names only one of its two marks.
  P('A synthetic line on the Holy Transfiguration feast.'), P('A synthetic line on copyright law.'),
  // The Lamb's seal, set as a centred heading: no part.
  H('IC XC NI KA'),
  H('THE LITANY OF FERVENT SUPPLICATION'), SPK('Deacon', run('template fervent opener')),
  I('The choir responds “Synthetic mercy” to the first two petitions.'),
  P('template fervent petition one'), P('template fervent petition two'),
  I('The choir responds “Synthetic mercy” (thrice) to this and the remaining petitions until noted.'),
  P('template fervent petition three'),
  I('The deacon moves synthetically.'),
  SPK('Priest', run('template fervent exclamation')), SPK('Choir', run('Amen.')),
  H('THE LITANY FOR THE CATECHUMENS'), SPK('Deacon', run('template catechumens words')),
  H('THE LITANY FOR THOSE PREPARING FOR ILLUMINATION'), SPK('Deacon', run('template illumination opener')),
  I('The choir responds “Synthetic mercy” to each petition until noted.'),
  SPK('Deacon', run('template illumination petition')), SPK('Deacon', run('template illumination bow')),
  SPK('Choir', run('To synthetic.')), SPK('Priest', run('template illumination exclamation')), SPK('Choir', run('Amen.')),
  SPK('Deacon', run('template illumination depart')),
  H('NOW THE POWERS OF HEAVEN'), SPK('Choir', run('template powers words')),
  H('PSALM 50'), SPK('Priest', run('template psalm fifty words')), SPK('Choir', run('template powers conclusion')),
  SPK('Deacon', run('template do good')),
  H('THE PRAYER OF ST. EPHRAIM THE SYRIAN'), SPK('Priest', run('template ephraim again')), P('template ephraim again two'),
  H('PSALM 33'), P('template psalm 33 line'),
  H('PSALM 33'), P('template psalm 33 again'),
  H('THE LENTEN POST-COMMUNION HYMN'), SPK('Choir', run('template lenten hymn words')), SPK('Priest', run('template always words')),
  H('THE DISMISSAL'), SPK('Priest', run('template dismissal words')),
  H('PSALM 33'), P('template psalm 33 at the end'),
  H('PSALM 144'), P('template psalm 144 words'), SPK('Priest', run('template through the prayers')),
  ...COPYRIGHT);

module.exports = { weekly, template, LESSON, TEN };
