'use strict';

// Synthetic Antiochian Guide Royal Hours files (GL-087), in the two layouts
// the Guide posts (research/other-services.md §9):
//   englishNativity()     "1 Nativity Royal Hours BOTH": headings centred and
//                         underlined, the Forefeast and Paramon apolytikia side
//                         by side in a two-cell table, each Hour's dismissal and
//                         the next Hour's opening printed (the consecutive form
//                         leaves both out), "In Tone N" set under the idiomela
//                         heading, the dismissal's patron in plain type.
//   bilingualTheophany()  "Jan 05 Bilingual Royal HOURS": English | Arabic
//                         rows, headings centred bold, the apolytikia one after
//                         the other under "On January 3-4 / On January 5, read
//                         the following", a heading per idiomelon, a Prayer of
//                         the Hour and a NOTE, the patron in italics.
// They copy the LAYOUT of a Guide RTF; every word in them is made up, except
// the formulae the converter keys on ("Come, let us worship", "Glory to the
// Father", "The reading from …", "Let us attend", "May Christ our true God",
// "On Friday, say:") and the readings' REFERENCES, which are the real ones so
// the King James text resolves. The real texts are licensed and never enter git.

const { run, para, doc, TITLE, H, C, P, I, LI, SPK, NOTICE } = require('./read-files');
const { cell, row, AR, LB, LP } = require('./vesp-files');

const ORD = ['FIRST', 'THIRD', 'SIXTH', 'NINTH'];
/** Twenty more words: a paragraph long enough for corpus-run's leak finder to count it. */
const LONG = ' one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty';
const CB = (t) => para('qc', run(t, '\\b'));                        // an Hour's heading
const R = (who, t) => SPK(who, run(t));
/** One table cell of mixed paragraphs: [align, body] each. */
const cellOf = (items) => items.map(([align, body], i, all) =>
  `\\pard\\plain \\ltrpar\\${align}\\intbl\\fs24 ${body}${i === all.length - 1 ? '\\cell ' : '\\par '}`).join('');

const NATIVITY = {
  psalms: [[5, 44, 45], [66, 86, 50], [71, 131, 90], [109, 110, 85]],
  prophecy: [['Micah', '5:2-4'], ['Jeremiah (Baruch 3:36-4:4)', null], ['Isaiah', '7:10-16; 8:1-4, 9-10'], ['Isaiah', '9:6-7']],
  epistle: [['the Hebrews', '1:1-12'], ['the Galatians', '3:23-29'], ['the Hebrews', '1:10-2:3'], ['the Hebrews', '2:11-18']],
  gospel: [['Matthew', '1:18-25'], ['Luke', '2:1-20'], ['Matthew', '2:1-12'], ['Matthew', '2:13-23']],
};
const THEOPHANY = {
  psalms: [[5, 22, 26], [28, 41, 50], [73, 76, 90], [92, 113, 85]],
  prophecy: [['Isaiah', '35:1-10'], ['Isaiah', '1:16-20'], ['Isaiah', '12:3-6'], ['Isaiah', '49:8-15']],
  epistle: [['Acts', '13:25-33'], ['Acts', '19:1-8'], ['the Romans', '6:3-11'], ['Titus', '2:11-14; 3:4-7']],
  gospel: [['Matthew', '3:1-6'], ['Mark', '1:1-8'], ['Mark', '1:9-11'], ['Luke', '3:1-18']],
};
const prophTitle = ([book, ref]) => (ref ? `The reading from the prophecy of ${book}. (${ref})` : `The reading from the prophecy of ${book}.`);
const epTitle = ([to, ref]) => (to === 'Acts' ? `The reading from the Acts of the Apostles. (${ref})`
  : `The reading from the Epistle of Saint Paul to ${to}. (${ref})`);
const gosTitle = ([ev, ref]) => `The reading from the holy Gospel according to Saint ${ev}. (${ref})`;

// ── The English edition ("BOTH") ──────────────────────────────────────────────

function englishHour(h, f, feast) {
  const out = [CB(`THE ${ORD[h]} GREAT (ROYAL) HOUR OF THE ${feast}`),
    R('Priest', 'Blessed is our God, synthetic opening.'), R('Reader', 'Amen.'),
    P('Synthetic trisagion prayers words.'),
    R('Reader', `Come, let us worship, synthetic hour ${h} one.`), P(`Come, let us worship, synthetic hour ${h} two.`)];
  for (const n of f.psalms[h]) out.push(H(`PSALM ${n}`), R('Reader', `synthetic psalm ${n} words`));
  out.push(R('Reader', 'Glory to the Father, synthetic. Alleluia, synthetic.'), P('Lord, have mercy, synthetic.'),
    LI('Now read plainly the apolytikion, synthetic rubric.'),
    row(cellOf([['qc', run('APOLYTIKION OF THE FOREFEAST', '\\ul')], ['ql', run(`synthetic forefeast apolytikion ${h}`)]]),
      cellOf([['qc', run('APOLYTIKION OF THE PARAMON (EVE)', '\\ul')], ['ql', run(`synthetic paramon apolytikion ${h}`)]])),
    H(`THEOTOKION FOR THE ${ORD[h]} HOUR`), I('Both now and ever, synthetic.'), P(`synthetic theotokion ${h}`));
  if (h === 0) out.push(LI('The idiomela are chanted slowly, synthetic rubric.'));
  else out.push(LI(`The priest does the great censing, synthetic rubric ${h}.`));
  // The Sixth Hour carries its first tone in the heading ("… HOUR IN TONE EIGHT").
  out.push(...(h === 2 ? [H(`THE IDIOMELA FOR THE ${ORD[h]} HOUR IN TONE EIGHT`)] : [H(`THE IDIOMELA OF THE ${ORD[h]} HOUR`), C('In Tone Eight')]),
    P(`synthetic idiomelon ${h} one`),
    C('In Tone Three'), I('Verse. Synthetic verse words.'), P(`synthetic idiomelon ${h} two`));
  if (h === 3) out.push(LI('This last idiomelon is chanted from the center, synthetic rubric.'));
  out.push(C('In Tone Six'), I('Glory to the Father, synthetic, both now.'), P(`synthetic idiomelon ${h} three`));
  if (h === 3) out.push(P('+ synthetic phrase two'), P('+ synthetic phrase three'));
  out.push(H('THE OLD TESTAMENT PROPHECY'), R('Priest', 'Let us attend.'),
    R('Reader', `Synthetic prokeimenon refrain ${h}. Synthetic prokeimenon verse ${h}.`),
    R('Priest', 'Wisdom.'), R('Reader', prophTitle(f.prophecy[h])), R('Priest', 'Let us attend.'),
    R('Reader', `synthetic guide prophecy words ${h} never kept`),
    H('THE EPISTLE'), R('Priest', 'Wisdom.'), R('Reader', epTitle(f.epistle[h])), R('Priest', 'Let us attend.'),
    R('Reader', `synthetic guide epistle words ${h} never kept`),
    H('THE GOSPEL'), R('Priest', 'Wisdom. Stand upright, synthetic.'), R('Reader', 'And to thy spirit.'),
    R('Priest', gosTitle(f.gospel[h])), R('Reader', 'Glory to Thee, O Lord, glory to Thee.'), R('Priest', 'Let us attend.'),
    R('Priest', `synthetic guide gospel words ${h} never kept${LONG}`), R('Reader', 'Glory to Thee, O Lord, glory to Thee.'),
    R('Reader', `synthetic verses after the gospel ${h}${LONG}`),
    R('People', 'Synthetic trisagion after the gospel.'), P('Synthetic glory after the trisagion.'),
    R('Priest', 'Synthetic exclamation.'), R('Reader', 'Amen.'),
    H('KONTAKION OF THE SYNTHETIC FOREFEAST'), R('Reader', `synthetic kontakion ${h}`),
    R('Reader', 'Lord, have mercy. (forty times)'), R('Reader', `synthetic prayer of the hour ${h}`));
  // Each Hour's own dismissal, before the next Hour (left out: consecutive form).
  if (h < 3) out.push(H('THE DISMISSAL'), R('Priest', `Synthetic dismissal of hour ${h}.`), R('Reader', 'Amen.'));
  return out;
}

/** The Typika; `Hd` sets its headings (underlined, or bold in the bilingual edition). */
const TYPIKA = (kontakion, tail, Hd = H) => [CB('THE TYPIKA SERVICE'),
  Hd('PSALM 102'), R('Reader', 'synthetic psalm 102 words'),
  Hd('PSALM 145'), R('Reader', 'Glory to the Father, synthetic.'), P('synthetic psalm 145 words'),
  Hd('THE HYMN OF JUSTININAN'), R('Reader', 'Both now and ever, synthetic.'), P('synthetic only-begotten words'),
  Hd('THE BEATITUDES (Plain Reading)'), P('+ synthetic beatitude one'), P('+ synthetic beatitude two'),
  Hd('TYPIKA STICHOI (Plain Reading)'), P('synthetic heavenly choir words'), I('Verse. Synthetic stichos words.'),
  P('synthetic heavenly choir words again'),
  Hd('THE CREED'), R('People', 'synthetic creed words'),
  Hd("THE LORD'S PRAYER"), R('People', 'synthetic our father words'), R('Priest', 'Synthetic exclamation.'),
  Hd(kontakion), R('Reader', 'synthetic typika kontakion'), R('Reader', 'Lord, have mercy. (forty times)'),
  Hd('PSALM 33'), R('Reader', 'synthetic psalm 33 words'), P('synthetic psalm 33 second paragraph'),
  ...tail];
const BOLD = (t) => para('qc', run(t, '\\b'), 28);   // a bilingual heading: centred bold, mixed case allowed

const englishNativity = () => doc(
  TITLE('Great (Royal) Hours of the Synthetic Nativity'),
  LI('If the Great (Royal) Hours are celebrated on December 22 or 23, the forefeast; synthetic rule.'),
  ...[0, 1, 2, 3].flatMap(h => englishHour(h, NATIVITY, 'NATIVITY')),
  ...TYPIKA('KONTAKION OF THE SYNTHETIC FOREFEAST', [
    H('THE DISMISSAL'), R('Priest', 'Synthetic glory to thee.'), R('Reader', 'Synthetic father bless.'),
    R('Priest', 'May Christ our true God, synthetic intercessions of His Mother;'),
    LI('On Monday, say: synthetic monday clause;'), LI('On Tuesday, say: synthetic tuesday clause;'),
    LI('On Wednesday and Friday, say: synthetic cross clause;'), LI('On Thursday, say: synthetic apostles clause;'),
    P('at the supplication of Saint N., (patron saint of the church); of all the synthetic saints.'),
    R('Priest', 'Synthetic through the prayers.'), R('Reader', 'Amen.')]),
  NOTICE('Portions of the synthetic texts come from nobody.'),
  NOTICE('Portions of the texts are Copyright of nobody; used with permission.'));

// ── The bilingual edition ─────────────────────────────────────────────────────

const LR = (who, t) => LP(`${who}: ${t}`);
const LI2 = (t) => LP(t, '\\i');

function bilingualHour(h, f, feast) {
  const out = [LB(`THE ${ORD[h]} GREAT (ROYAL) HOUR OF THE ${feast}`)];
  if (h === 0) out.push(LR('Priest', 'Blessed is our God, synthetic opening.'), LR('Choir', 'Amen.'), LP('Synthetic trisagion prayers words.'));
  out.push(LR('Reader', `Come, let us worship, synthetic hour ${h} one.`), LP(`Come, let us worship, synthetic hour ${h} two.`));
  for (const n of f.psalms[h]) out.push(LB(`PSALM ${n}`), LR('Reader', `synthetic psalm ${n} words`));
  out.push(LR('Reader', 'Glory to the Father, synthetic. Alleluia, synthetic.'), LR('Reader', 'Lord, have mercy, synthetic.'),
    LI2('On January 3-4, read the following:'), LB('APOLYTIKION OF THE FOREFEAST'), LR('Reader', `synthetic forefeast apolytikion ${h}`),
    LI2('On January 5, read the following:'), LB('APOLYTIKION OF THE PARAMON'), LR('Reader', `synthetic paramon apolytikion ${h}`),
    LB(h ? `THEOTOKION OF THE ${ORD[h]} HOUR` : 'THEOTOKION'), LR('Reader', 'Both now and ever, synthetic.'), LP(`synthetic theotokion ${h}`));
  // Set in small type, as the Guide sets it (a small line is not a notice).
  if (h) out.push(row(cell('ql', run(`The Priest does the Great Censing, synthetic rubric ${h}.`, '\\i'), 20), cell('ql', AR('\\i'))));
  else out.push(LI2('The idiomela are chanted slowly, synthetic rubric.'));
  if (h === 0) {
    out.push(LB('IDIOMELA IN TONE EIGHT'), LP(`synthetic idiomelon ${h} one`),
      LI2('Verse. Synthetic verse words.'), LP(`synthetic idiomelon ${h} two`),
      LI2('Glory to the Father, synthetic, both now.'), LP(`synthetic idiomelon ${h} three`));
  } else {
    out.push(LB('IDIOMELON IN TONE EIGHT'), LP(`synthetic idiomelon ${h} one`),
      LB('IDIOMELON IN TONE FOUR'), LI2('Verse. Synthetic verse words.'), LP(`synthetic idiomelon ${h} two`));
    if (h === 3) out.push(LI2('This last idiomelon is chanted from the center, synthetic rubric.'));
    out.push(LB('IDIOMELON IN TONE FIVE'), LI2('Glory to the Father, synthetic, both now.'), LP(`synthetic idiomelon ${h} three`));
  }
  out.push(LB('THE OLD TESTAMENT PROPHECY'), LR('Deacon', 'Let us attend!'),
    LR('Reader', `Synthetic prokeimenon refrain ${h}. Synthetic prokeimenon verse ${h}.`),
    LR('Deacon', 'Wisdom!'), LR('Reader', prophTitle(f.prophecy[h])), LR('Deacon', 'Let us attend!'),
    LR('Reader', `synthetic guide prophecy words ${h} never kept`),
    LB('THE EPISTLE'), LR('Deacon', 'Wisdom!'), LR('Reader', epTitle(f.epistle[h])), LR('Deacon', 'Let us attend!'),
    LR('Reader', `synthetic guide epistle words ${h} never kept`),
    LB('THE GOSPEL'), LR('Deacon', 'Wisdom! Stand upright, synthetic.'), LR('Priest', 'Peace be to all.'),
    LR('Choir', 'And to thy spirit.'), LR('Priest', gosTitle(f.gospel[h])), LR('Choir', 'Glory to Thee, O Lord, glory to Thee.'),
    LR('Deacon', 'Let us attend!'), LR('Priest', `synthetic guide gospel words ${h} never kept`),
    LR('Choir', 'Glory to Thee, O Lord, glory to Thee.'), LR('Reader', `synthetic verses after the gospel ${h}`),
    LR('People', 'Synthetic trisagion after the gospel.'), LR('Priest', 'Synthetic exclamation.'), LR('Choir', 'Amen.'),
    LB('KONTAKION OF THE FOREFEAST OF THE SYNTHETIC FEAST'), LR('Reader', `synthetic kontakion ${h}`),
    LR('Reader', 'Lord, have mercy. (forty times)'),
    LB(`PRAYER OF THE ${ORD[h]} HOUR${h === 3 ? ' BY ST. SYNTHETIC' : ''}`), LR('Priest', `synthetic prayer of the hour ${h}`),
    LR('Choir', 'Amen.'), LI2('NOTE: If the Hours are offered separately, synthetic note.'));
  return out;
}

const bilingualTheophany = () => doc(
  row(cell('qc', run('Great (Royal) Hours of the Synthetic Theophany', '\\b'), 40), cell('qc', AR('\\b'))),
  LI2('If the Great (Royal) Hours are celebrated on January 03 or 04, the forefeast; synthetic rule.'),
  ...[0, 1, 2, 3].flatMap(h => bilingualHour(h, THEOPHANY, 'THEOPHANY')),
  ...TYPIKA('KONTAKION OF THE FOREFEAST OF THE SYNTHETIC FEAST', [], BOLD),
  LB('THE DISMISSAL'), LR('Priest', 'Synthetic glory to thee.'), LR('Choir', 'Synthetic father bless.'),
  LR('Priest', 'May Christ our true God, synthetic intercessions of His Mother;'),
  LI2('On Monday, say: synthetic monday clause;'), LI2('On Tuesday, say: synthetic tuesday clause;'),
  LI2('On Wednesday and Friday, say: synthetic cross clause;'), LI2('On Thursday, say: synthetic apostles clause;'),
  row(cell('ql', `${run('…at the supplication ')}${run('of Saint N., the synthetic patron of this community; ', '\\i')}${run('of all the ')}${run('synthetic', '\\i')}${run(' saints.')}`),
    cell('ql', AR())),
  LR('Priest', 'Synthetic through the prayers.'), LR('Choir', 'Amen.'),
  row(cell('qc', run('These synthetic texts were prepared by nobody.', '\\i'), 22), cell('qc', AR('\\i'))),
  NOTICE('Portions of the texts are Copyright of nobody; used with permission.'));

/** The same English file with one change, for the refusals. */
const variantOf = (build, from, to) => () => build().replace(from, to);

module.exports = { englishNativity, bilingualTheophany, variantOf, NATIVITY, THEOPHANY, LONG };
