'use strict';

// Synthetic Antiochian Guide Vesperal Liturgy files (GL-154), in the two
// layouts the Guide posts for the Nativity and Theophany Eves:
//   englishNativity()     "2 Nativity Vesp LIT": headings centred and
//                         underlined, "The First Reading" centred plain, the
//                         troparion's refrain as "Refrain: …", the stichoi
//                         "+ … (Refrain)", the "no daily prokeimenon" rubric
//                         as a list item, the feast's apolytikion after the
//                         dismissal.
//   bilingualTheophany()  "Jan 05 Bilingual Vesp LIT": Arabic | English rows,
//                         headings centred bold, "The First Reading" centred
//                         bold mixed case, the refrain as "(Refrain) …", the
//                         second troparion with no speaker, 13 readings.
// They copy the LAYOUT of a Guide RTF; every word in them is made up, except
// the formulae the converter keys on ("The reading from …", "Let us attend",
// "Wisdom", "Peace be to …", "Glory to Thee, O Lord", "Alleluia", "May …")
// and the readings' REFERENCES, which are the real ones so that the King
// James text resolves and the base's lessons match. The real texts are
// licensed and never enter git.

const { run, para, doc, TITLE, H, C, P, I, LI, SPK, VERSE, REFRAIN, GLORY, COPYRIGHT } = require('./read-files');
const { cell, row, AR } = require('./vesp-files');

/** Twenty more words: a paragraph long enough for corpus-run's leak finder to count it. */
const LONG = ' one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty';
const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth',
  'Eleventh', 'Twelfth', 'Thirteenth'];
const R = (who, t) => SPK(who, run(t));

/** The base's readings (fixed-texts/vesperal-liturgy-*-fixed.json), as the Guide titles them. */
const NATIVITY = [
  ['Genesis. (1:1-13)'], ['Numbers. (24:2-3, 5-9, 17-18)'], ['the Prophecy of Micah. (4:6-7, 5:2-4)'],
  ['the Prophecy of Isaiah. (11:1-10)'], ['the Prophecy of Jeremiah (Baruch 3:36-4:4).'], ['the Prophecy of Daniel. (2:31-36, 44-45)'],
  ['the Prophecy of Isaiah. (9:6-7)'], ['the Prophecy of Isaiah. (7:10-16; 8:1-4, 9-10)'],
].map(([t]) => t);
const THEOPHANY = [
  'Genesis. (1:1-13)', 'Exodus (14:15-18, 21-23, 27-29).', 'Exodus (15:22-16:1).',
  'Joshua the Son of Nun. (3:7-8, 15-17)', 'the Fourth Book of Kings. (II Kings 2:6-14)', 'the Fourth Book of Kings. (II Kings 5:9-14)',
  'the prophecy of Isaiah. (1:16-20)', 'Genesis. (32:1-10)', 'Exodus. (2:5-10)', 'the book of Judges. (6:36-40)',
  'the Third Book of Kings. (I Kings 18:30-39)', 'the Fourth Book of Kings. (II Kings 2:19-22)', 'the prophecy of Isaiah. (49:8-15)',
];
/** Where each set of troparia with verses stands: after this many readings. */
const SETS_AFTER = [3, 6];

// ── The English edition ───────────────────────────────────────────────────────

function englishNativity({ readings = NATIVITY, sets = SETS_AFTER, prokRubric = true, apolytikion = true,
  title = 'The Synthetic Nativity of Nobody', truncateSet = null } = {}) {
  const body = [];
  let n = 0;
  const readingGroup = (count) => {
    body.push(H('THE OLD TESTAMENT READINGS'));
    for (let k = 0; k < count; k++, n++) {
      body.push(C(`The ${ORD[n]} Reading`), R('Reader', `The reading from ${readings[n]}`),
        R('Deacon', 'Wisdom. Let us attend.'), R('Reader', `synthetic guide lesson ${n + 1} never kept${LONG}`));
    }
  };
  const set = (k) => body.push(
    H('TROPARION IN TONE SIX'), R('Choir', `synthetic troparion ${k} opening`),
    REFRAIN(run(`synthetic refrain ${k} words`)),
    // `truncateSet`: that set prints its opening only (no stichoi, no troparion whole).
    ...(k === truncateSet ? [] : [
    H('STICHOI FROM PSALM 86 IN TONE SIX'),
    P(`+ synthetic stichos ${k} one. (Refrain)`), P(`+ synthetic stichos ${k} two. (Refrain)`), P(`+ synthetic stichos ${k} three. (Refrain)`),
    H('TROPARION IN TONE SIX'), GLORY('Glory to the Father and to the Son and to the Holy Spirit, both now and ever, and unto ages of ages. Amen.'),
    P(`synthetic troparion ${k} whole`)]));
  let at = 0;
  sets.forEach((after, k) => { readingGroup(after - at); at = after; set(k + 1); });
  readingGroup(readings.length - at);
  return doc(
    TITLE('Vesperal Divine Liturgy of St. Basil of December 25'), TITLE(title),
    C('(Served in the late afternoon or early evening on December 24)'),
    R('Priest', 'Blessed is the Kingdom, synthetic.'), R('Reader', 'Amen.'), P('Come, let us worship, synthetic.'),
    H('THE PSALM OF INTRODUCTION—PSALM 103'), R('Reader', 'synthetic introductory psalm words'),
    H('THE GREAT LITANY'), R('Deacon', 'synthetic petition words'), R('Choir', 'synthetic answer words'),
    H('“LORD, I HAVE CRIED” IN TONE TWO'), R('Choir', 'synthetic psalm 140 words'), P('+ synthetic psalm 141 words'),
    ...[10, 9, 8, 7].map(v => VERSE(v, `synthetic unsung verse ${v}`)),
    C('For the Synthetic Nativity in Tone Two'),
    VERSE(6, 'synthetic verse 6'), P('synthetic sticheron A'),
    VERSE(5, 'synthetic verse 5'), P('synthetic sticheron A… (repeat above)'),
    VERSE(4, 'synthetic verse 4'), P('synthetic sticheron B'),
    VERSE(3, 'synthetic verse 3'), P('synthetic sticheron B… (repeat above)'),
    VERSE(2, 'synthetic verse 2'), P('synthetic sticheron C'),
    VERSE(1, 'synthetic verse 1'), P('synthetic sticheron D'),
    H('DOXASTICON FOR THE NATIVITY IN TONE TWO'), GLORY('Glory to the Father and to the Son and to the Holy Spirit, both now and ever, and unto ages of ages. Amen.'),
    P('synthetic doxastikon words'),
    H('THE LITTLE ENTRANCE'), I('(While the doxastikon is chanted, synthetic.)'), R('Deacon', 'synthetic entrance words'),
    H('GLADSOME LIGHT'), R('Choir', 'synthetic gladsome light words'),
    ...(prokRubric ? [LI('Synthetic rubric: no daily prokeimenon, synthetic words.')] : []),
    ...body,
    H('THE PRAYER OF THE TRISAGION HYMN'), R('Priest', 'synthetic trisagion prayer words'),
    H('THE TRISAGION HYMN'), R('Choir', 'synthetic trisagion words'),
    H('THE EPISTLE'), R('Deacon', 'Let us attend.'),
    R('Reader', 'Synthetic prokeimenon refrain. Synthetic prokeimenon verse.'),
    R('Deacon', 'Wisdom.'), R('Reader', 'The reading from the Epistle of St. Paul to the Hebrews. (1:1-12)'),
    R('Deacon', 'Let us attend.'), R('Reader', `synthetic guide epistle words never kept${LONG}`),
    R('Priest', 'Peace be to thee that readest.'), R('Choir', 'Alleluia, Alleluia, Alleluia.'),
    H('THE GOSPEL'), R('Deacon', 'Wisdom. Stand upright. Let us hear the holy gospel.'),
    R('Priest', 'Peace be to all.'), R('Choir', 'And to thy spirit.'),
    R('Priest', 'The reading from the holy Gospel according to Saint Luke. (2:1-20)'),
    R('Choir', 'Glory to thee, O Lord, glory to thee.'), R('Deacon', 'Let us attend.'),
    R('Deacon', `synthetic guide gospel words never kept${LONG}`), R('Choir', 'Glory to thee, O Lord, glory to thee.'),
    LI('The Divine Liturgy of St. Basil continues, synthetic.'),
    H('ST. BASIL LITURGY MEGALYNARION'), P('synthetic megalynarion words'),
    H('KOINONIKON (COMMUNION HYMN) OF PARAMON VESPERAL LITURGY'), C('synthetic koinonikon words'),
    LI('After Communion, synthetic.'),
    H('THE GREAT DISMISSAL'), R('Deacon', 'Let us pray to the Lord.'), R('Choir', 'Lord, have mercy.'),
    R('Priest', 'synthetic blessing words'), R('Choir', 'Amen.'),
    R('Priest', 'Glory to Thee, O Christ our God and our Hope, glory to Thee.'), R('Choir', 'synthetic glory words'),
    R('Priest', 'May synthetic feast dismissal words, through the prayers of synthetic.'),
    R('Priest', 'Through the prayers of synthetic fathers.'), R('Choir', 'Amen.'),
    ...(apolytikion ? [LI('Synthetic rubric after the dismissal.'),
      H('APOLYTIKION OF THE NATIVITY IN TONE FOUR'), P('synthetic feast apolytikion words')] : []),
    ...COPYRIGHT);
}

// ── The bilingual edition (Arabic first, English second) ──────────────────────

const BH = (t) => row(cell('qc', AR('\\b')), cell('qc', run(t, '\\b')));
const BC = (t) => row(cell('qc', AR('\\b')), cell('qc', run(t, '\\b')));
const BP = (t, ctl = '') => row(cell('ql', AR(ctl)), cell('ql', run(t, ctl)));
const BV = (n, t) => row(cell('ql', AR('\\i')), cell('ql', `${run(`Verse ${n}.`, '\\b\\i')}${run(` ${t}`, '\\i')}`));
const BI = (t) => row(cell('ql', AR('\\i')), cell('ql', run(t, '\\i')));

function bilingualTheophany() {
  const body = [];
  let n = 0;
  const readingGroup = (count) => {
    body.push(BH('THE OLD TESTAMENT READINGS'));
    for (let k = 0; k < count; k++, n++) {
      body.push(BC(`The ${ORD[n]} Reading`), BP('Deacon: Wisdom!'), BP(`Reader: The reading from ${THEOPHANY[n]}`),
        BP('Deacon: Let us attend!'), BP(`Reader: synthetic guide lesson ${n + 1} never kept${LONG}`));
    }
  };
  const set = (k, choir) => body.push(
    BH('TROPARION IN TONE FIVE'), BP(`${choir ? 'Choir: ' : ''}synthetic troparion ${k} opening…`),
    BP(`(Refrain) …synthetic refrain ${k} words`),
    BC(`Stichoi from Psalm 66 in Tone Five`),
    BP(`+ synthetic stichos ${k} one. (Refrain)`), BP(`+ synthetic stichos ${k} two. (Refrain)`),
    BH('TROPARION IN TONE FIVE'), BI('Glory to the Father, and to the Son, and to the Holy Spirit; both now and ever, and unto ages of ages. Amen.'),
    BP(`synthetic troparion ${k} whole`));
  readingGroup(3); set(1, true); readingGroup(3); set(2, false); readingGroup(7);
  return doc(
    TITLE('Vesperal Divine Liturgy of St. Basil of January 06'), TITLE('The Synthetic Theophany of Nobody'),
    C('(served on the evening prior)'),
    BP('Priest: Blessed is the Kingdom, synthetic.'), BP('Choir: Amen.'),
    BH('PSALM 103'), BP('Reader: synthetic introductory psalm words'),
    BH('THE GREAT LITANY'), BP('Deacon: synthetic petition words'), BP('Choir: synthetic answer words. (use this response until noted below)'),
    BH('“O LORD I HAVE CRIED” IN TONE TWO'), BP('synthetic psalm 140 words'), BP('synthetic psalm 141 words'),
    ...[10, 9, 8, 7].map(v => BV(v, `synthetic unsung verse ${v}`)),
    BC('For the Synthetic Theophany in Tone Two'),
    ...[6, 5, 4, 3, 2, 1].flatMap(v => [BV(v, `synthetic verse ${v}`), BP(`synthetic sticheron ${v}`)]),
    BH('DOXASTICON FOR THE THEOPHANY IN TONE TWO'),
    BI('Glory to the Father, and to the Son, and to the Holy Spirit; both now and ever, and unto ages of ages. Amen.'),
    BP('synthetic doxastikon words'),
    BH('THE HOLY ENTRANCE'), BI('(While the doxastikon is chanted, synthetic.)'), BP('Deacon: synthetic entrance words'),
    BH('O GLADSOME LIGHT'), BP('Choir: synthetic gladsome light words'),
    BI('Synthetic rubric: no daily prokeimenon, synthetic words.'),
    ...body,
    BH('PRAYER OF THE TRISAGION HYMN'), BP('Priest: synthetic trisagion prayer words'),
    BH('THE TRISAGION HYMN'), BP('Choir: synthetic trisagion words'),
    BH('THE EPISTLE'), BP('Deacon: Let us attend!'),
    BP('Reader: Synthetic prokeimenon refrain: whom? Synthetic prokeimenon verse: whom?'),
    BP('Deacon: Wisdom!'), BP('Reader: The reading from the First Epistle of St. Paul to the Corinthians. (9:19-27)'),
    BP('Deacon: Let us attend!'), BP(`Reader: synthetic guide epistle words never kept${LONG}`),
    BP('Priest: Peace be to thee that readest!'), BP('Choir: Alleluia. Alleluia. Alleluia.'),
    BH('THE GOSPEL'), BP('Deacon: Wisdom! Stand upright! Let us hear the Holy Gospel.'),
    BP('Priest: Peace be to all.'), BP('Choir: And to thy spirit.'),
    BP('Priest: The reading from the Holy Gospel according to St. Luke. (3:1-18)'),
    BP('Choir: Glory to Thee, O Lord, glory to Thee.'), BP('Deacon: Let us attend!'),
    BP(`Priest: synthetic guide gospel words never kept${LONG}`), BP('Choir: Glory to Thee, O Lord, glory to Thee.'),
    BH('ST. BASIL LITURGY MEGALYNARION'), BP('synthetic megalynarion words'),
    BH('KOINONIKON (COMMUNION HYMN) FOR THE VESPERAL LITURGY'), BP('synthetic koinonikon words'),
    BH('THE DISMISSAL'), BP('Deacon: Let us pray to the Lord.'), BP('Choir: Lord, have mercy.'),
    BP('Priest: synthetic blessing words'), BP('Choir: Amen.'),
    BP('Priest: May synthetic theophany dismissal words.'), BP('Priest: Through the prayers of synthetic fathers.'),
    BP('Choir: Amen.'),
    BI('Synthetic rubric after the dismissal.'),
    BH('APOLYTIKION OF THE THEOPHANY IN TONE ONE'), BP('synthetic theophany apolytikion words'),
    para('qc', run('These texts have been prepared by the Department of Liturgics of nobody.', '\\b')),
    ...COPYRIGHT);
}

module.exports = { englishNativity, bilingualTheophany, NATIVITY, THEOPHANY, SETS_AFTER, LONG };
