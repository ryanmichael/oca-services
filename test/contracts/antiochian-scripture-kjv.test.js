'use strict';

// Contract (GL-152): the Antiochian readings are printed in the KING JAMES
// VERSION, taken by the Guide's printed reference, never in the Guide's own
// words (its Gospel is the RSV: 500-verse, no-changes free-use rule; the
// Archdiocese's grant does not cover it on its face). Ruling: Ryan, 2026-12-22.
//
//   - scripts/lib/kjv.js reads a title + reference into KJV verses from
//     data/orthocal (the OCA readings already served) and
//     data/kjv-supplement.json, and THROWS on what it cannot resolve.
//   - The Liturgy converter (Epistle, Gospel) and the Orthros converter
//     (Matins Gospel) write those verses, labelled "King James Version";
//     the Guide's lines appear nowhere in the file.
//   - A reference that cannot be resolved stops the conversion: no fallback.
//   - scripts/antiochian/scripture-kjv.js re-reads files converted before.
//   - corpus-run's leak check counts Guide reading text in a converted file.
//
// Fixtures are synthetic: made-up words in the Guide's LAYOUT. The KJV verses
// asserted come from the repo's own data (public domain).
//
// FALSIFIED (2026-12-22), each restored after:
//   - the Liturgy converter writing r.lines (the Guide's words) again: the
//     Liturgy tests fail ("Guide words in the file"), and corpus-run on the
//     real corpus reports 113/113 2026 READ files leaking.
//   - the Orthros converter writing gospel.lines again: the Orthros test fails.
//   - kjvReading falling back to '' instead of throwing on a missing verse:
//     "an unresolvable reference stops" fails.
//   - versesOf ignoring chapter lengths (a cross-chapter range): the
//     cross-chapter count fails.
//   - scripts/falsify-guards.js over every condition the branch adds: 153 of
//     155 mutations fail a test; the 2 left are the index cache (speed only)
//     and the Orthros title speaker's default (GL-080's, unchanged).

const test   = require('node:test');
const assert = require('node:assert/strict');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { toPropers } = require('../../scripts/antiochian-convert');
const { kjvReading, rewriteReadings, bookOfTitle, bookOfName, parseRef, versesOf, buildIndex, _index } =
  require('../../scripts/lib/kjv');
const { scriptureLeak, guideReadingParagraphs } = require('../../scripts/antiochian/corpus-run');
const { readRtf } = require('../../scripts/lib/rtf-paragraphs');
const {
  doc, run, para, TITLE, C, SMALL, H, P, I, CB, CI, SPK, DISMISSAL, COPYRIGHT,
} = require('../fixtures/antiochian/read-files');
const { saturdayGreat } = require('../fixtures/antiochian/vesp-files');
const { sundayOrthros } = require('../fixtures/antiochian/orthros-files');

const KJV = 'King James Version';
const words = (book, ref, joiner = ' ') => versesOf(parseRef(ref, book)).map(v => v.text).join(joiner);

// A Guide-shaped Gospel paragraph of made-up words, long enough for the leak check (20+ words).
const GUIDE_GOSPEL = 'Synthetic guide gospel words alpha beta gamma delta epsilon zeta eta theta iota kappa '
  + 'lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega.';
const GUIDE_EPISTLE = 'Synthetic guide epistle words one two three four five six seven eight nine ten '
  + 'eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty.';

/** A Sunday READ file with these reading titles (reference in parentheses). */
const readFile = ({ epistle = 'The reading from the Epistle of St. Paul to the Galatians. (5:22-6:2)',
  gospel = 'The reading from the Holy Gospel according to St. Luke. (14:16-24)' } = {}) => doc(
  TITLE('Divine Liturgy Variables on Sunday'), C('Tone 1 / Eothinon 1'), C('Synthetic Sunday'),
  SMALL('Synthetic commemoration'),
  H('RESURRECTIONAL APOLYTIKION IN TONE ONE'), P('synthetic resurrectional apolytikion'),
  H('KONTAKION OF THE SYNTHETIC SEASON IN TONE TWO'), P('synthetic kontakion'),
  H('THE EPISTLE'), CI('refrain words'), CI('verse words'),
  CB(epistle), P(GUIDE_EPISTLE),
  H('THE GOSPEL'), CB(gospel), P(GUIDE_GOSPEL),
  ...DISMISSAL, ...COPYRIGHT);
const NAME = 'Jan 24 2027 READ.rtf';

// ── The reference reader ──────────────────────────────────────────────────────

test('bookOfTitle: the Guide\'s title forms name the book; a wrong ordinal names none', () => {
  const cases = [
    ['The Reading from the Holy Gospel according to St. Matthew.', 'MAT'],
    ['The reading from the holy gospel according to Saint Mark', 'MRK'],
    ['The Reading from the Holy Gospel according to Luke.', 'LUK'],
    ['The reading from the Holy Gospel according to St. John.', 'JHN'],
    ['The Reading from the Acts of the Holy Apostles.', 'ACT'],
    ['The reading from the Acts of the Saintly and Pure Apostles.', 'ACT'],
    ['The Reading from the Epistle of St. Paul to the Hebrews.', 'HEB'],
    ['The Reading from the First Epistle of St. Paul to the Corinthians.', '1CO'],
    ['The Reading from the Second Epistle of St. Paul to the Corinthians.', '2CO'],
    ['The Reading from the First Epistle of St. Paul to the Thessalonians.', '1TH'],
    ['The Reading from the Second Epistle of St. Paul to St. Timothy.', '2TI'],
    ['The Reading from St. Paul’s Second Epistle to Timothy.', '2TI'],
    ['The Reading from the Epistle of St. Paul to St. Titus.', 'TIT'],
    ['The Reading from the Epistle of St. James.', 'JAS'],
    ['The Reading from the First Epistle of St. Peter.', '1PE'],
    ['The Reading from the Second Epistle of St. Peter.', '2PE'],
    ['The reading from the First Epistle of St. John.', '1JN'],
    ['The reading from the Epistle of St. Paul to the Galatians.', 'GAL'],
  ];
  for (const [title, book] of cases) assert.equal(bookOfTitle(title), book, title);
  for (const title of ['The reading from the Second Epistle of St. Paul to the Romans.',
    'The reading from the Epistle of St. Paul to the Corinthians.', 'The reading from the Epistle of St. Peter.',
    'The reading from the Prophecy of Nobody.', 'The reading from the Gospel of nobody.']) {
    assert.equal(bookOfTitle(title), null, title);
  }
});

test('parseRef: every reference form in the 2026 corpus; anything else throws', () => {
  const sp = (ref, book = 'LUK') => parseRef(ref, book).map(s => `${s.book} ${s.from.c}:${s.from.v}-${s.to.c}:${s.to.v}`);
  assert.deepEqual(sp('14:16-24'), ['LUK 14:16-14:24']);
  assert.deepEqual(sp('11:21-12:9'), ['LUK 11:21-12:9']);
  assert.deepEqual(sp('24: 36-53'), ['LUK 24:36-24:53']);
  assert.deepEqual(sp('1:24-25, 57-68, 76, 80'), ['LUK 1:24-1:25', 'LUK 1:57-1:68', 'LUK 1:76-1:76', 'LUK 1:80-1:80']);
  assert.deepEqual(sp('10:32-33, 37-38; 19:27-30', 'MAT'), ['MAT 10:32-10:33', 'MAT 10:37-10:38', 'MAT 19:27-19:30']);
  assert.deepEqual(sp('25:14-30, + Luke 8:8', 'MAT'), ['MAT 25:14-25:30', 'LUK 8:8-8:8']);
  assert.deepEqual(sp('Galatians 5:22–6:2', null), ['GAL 5:22-6:2']);
  for (const bad of ['', '5:22-6-2', 'nine', '12', '4:9-3', 'Nobody 1:2', '1:2;']) {
    assert.throws(() => parseRef(bad, 'LUK'), Error, JSON.stringify(bad));
  }
  assert.throws(() => parseRef('1:2', null), /no book/);
});

test('versesOf: a cross-chapter range runs to the KJV chapter end; a verse not found throws, naming it', () => {
  // Galatians 5:22-6:2: 5:22 to the chapter's last verse (26), then 6:1-2.
  const vs = versesOf(parseRef('5:22-6:2', 'GAL'));
  assert.deepEqual(vs.map(v => `${v.c}:${v.v}`), ['5:22', '5:23', '5:24', '5:25', '5:26', '6:1', '6:2']);
  assert.throws(() => versesOf(parseRef('21:24-27', 'JHN')), /no KJV text for JHN 21:26, JHN 21:27/);
});

test('the verse store: orthocal\'s KJV plus the supplement, agreeing; chapter lengths hold every verse', () => {
  const sup = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'kjv-supplement.json'), 'utf8'));
  const { verses, lengths } = _index();
  assert.ok(verses.size > 9000, `NT and OT verses on disk: ${verses.size}`);
  // Each supplement verse is in the index, verbatim (the index refuses a disagreement on load).
  for (const [k, text] of Object.entries(sup.verses)) assert.equal(verses.get(k), text, k);
  // The 2026 gaps the ruling measured: 2 Tim 1:3-8 (1:3-7 not on disk), Titus 3:8-15, Acts 11:27-28.
  assert.deepEqual(Object.keys(sup.verses).sort(), ['2TI 1:3', '2TI 1:4', '2TI 1:5', '2TI 1:6', '2TI 1:7',
    'ACT 11:27', 'ACT 11:28', 'TIT 3:10', 'TIT 3:11', 'TIT 3:12', 'TIT 3:13', 'TIT 3:14', 'TIT 3:15', 'TIT 3:8', 'TIT 3:9']);
  for (const k of verses.keys()) {
    const [book, cv] = k.split(' ');
    const [c, v] = cv.split(':').map(Number);
    assert.ok(lengths[book] && v <= lengths[book][c - 1], `${k} within the KJV chapter length`);
  }
  for (const ref of [['2TI', '1:3-8'], ['TIT', '3:8-15'], ['ACT', '11:19-30']]) {
    assert.doesNotThrow(() => versesOf(parseRef(ref[1], ref[0])), ref.join(' '));
  }
});

// ── The Liturgy converter ─────────────────────────────────────────────────────

test('Liturgy: the Epistle and Gospel are the KJV for the printed reference, labelled; the Guide\'s words are nowhere', () => {
  const f = toPropers(readFile(), NAME);
  const ep = f.sections['Epistle Reading'], gos = f.sections['Gospel Reading'];
  const at = (bs, id) => bs.findIndex(b => b.id === id);
  // Position: reference, title, "Let us attend", the KJV words.
  assert.deepEqual(ep.map(b => b.id || `keep ${b.keep}`),
    ['keep ep-wisdom', 'j-ep-ref', 'j-ep-title', 'keep ep-attend', 'j-ep-text', 'keep ep-peace', 'keep ep-peace-r']);
  assert.deepEqual(gos.map(b => b.id || `keep ${b.keep}`),
    ['keep gos-deacon', 'keep gos-peace', 'keep gos-peace-r', 'j-gos-ref', 'j-gos-title', 'keep gos-attend', 'j-gos-text', 'keep gos-end']);
  assert.equal(ep[at(ep, 'j-ep-ref')].text, '5:22-6:2');
  assert.equal(ep[at(ep, 'j-ep-title')].text, 'The reading from the Epistle of St. Paul to the Galatians.');
  assert.equal(ep[at(ep, 'j-ep-text')].text, words('GAL', '5:22-6:2'));
  assert.equal(gos[at(gos, 'j-gos-text')].text, words('LUK', '14:16-24'));
  for (const b of [ep[at(ep, 'j-ep-text')], gos[at(gos, 'j-gos-text')]]) {
    assert.equal(b.label, KJV);
    assert.equal(b.translation, KJV);
    assert.match(b._source, /^King James Version \(public domain\)/);
  }
  assert.deepEqual(f.scripture, { translation: KJV, readings: [
    { section: 'Epistle Reading', book: 'GAL', ref: '5:22-6:2', verses: 7 },
    { section: 'Gospel Reading', book: 'LUK', ref: '14:16-24', verses: 9 }] });
  const all = JSON.stringify(f);
  assert.ok(!all.includes('Synthetic guide gospel') && !all.includes('Synthetic guide epistle'), 'Guide words in the file');
});

test('Liturgy: a reference that cannot be resolved stops the conversion (no fallback to the Guide\'s words)', () => {
  const stops = (opts, re) => assert.throws(() => toPropers(readFile(opts), NAME), (err) => {
    assert.match(err.message, re);
    assert.ok(!/Synthetic guide/.test(err.message), 'no text echoed');
    return true;
  });
  stops({ gospel: 'The reading from the Holy Gospel according to St. John. (21:24-27)' }, /^the Gospel: no KJV text for JHN 21:26, JHN 21:27/);
  stops({ gospel: 'The reading from the Holy Gospel according to St. John.' }, /^the Gospel: no \(reference\) in its title/);
  stops({ gospel: 'The reading from the Gospel of nobody. (4:5)' }, /^the Gospel: reference "4:5": no book/);
  stops({ gospel: 'The reading from the Holy Gospel according to St. John. (4:5-4)' }, /^the Gospel: reference "4:5-4": a range that runs backwards/);
  stops({ epistle: 'The reading from the Epistle of St. Paul to the Romans. (5:22-6-2)' }, /^the Epistle: reference "5:22-6-2": cannot read/);
  stops({ epistle: 'The reading from the Epistle of St. Paul to the Romans. (Galatians 5:22)' }, /^the Epistle: reference "Galatians 5:22" names another book/);
});

// ── The Orthros converter ─────────────────────────────────────────────────────

test('Orthros: the Matins Gospel is the KJV for the printed reference, a verse a paragraph; an unresolvable one stops', () => {
  const name = 'Jan 10 1999 ORTHROS.rtf';
  const f = toPropers(sundayOrthros(), name);
  const g = f.sections['Matins Gospel'];
  const text = g.find(b => b.id === 'j-mgos-text');
  assert.ok(g.findIndex(b => b.id === 'j-mgos-ref') < g.findIndex(b => b.id === 'j-mgos-title')
    && g.findIndex(b => b.id === 'j-mgos-title') < g.indexOf(text), 'reference, title, then the words');
  assert.equal(text.text, words('JHN', '6:7-8', '\n\n'));
  assert.equal(text.label, KJV);
  assert.equal(g.find(b => b.id === 'j-mgos-title').speaker, 'priest', 'a title printed with no speaker is the priest\'s');
  assert.deepEqual(f.scripture, { translation: KJV, readings: [{ section: 'Matins Gospel', book: 'JHN', ref: '6:7-8', verses: 2 }] });
  assert.ok(!/gospel body/.test(JSON.stringify(f)), 'the Guide\'s Gospel words are nowhere in the file');
  const bad = sundayOrthros().replace('(6:7-8)', '(21:24-27)');
  assert.notEqual(bad, sundayOrthros());
  assert.throws(() => toPropers(bad, name), /^Error: the Orthros Gospel: no KJV text for JHN 21:26, JHN 21:27/);
  const noRef = sundayOrthros().replace(' (6:7-8)', '');
  assert.throws(() => toPropers(noRef, name), /the Orthros Gospel: no \(reference\) in its title/);
});

// ── Files converted before GL-152 ─────────────────────────────────────────────

/** A propers file in the 12-13 demo's shape (aoc-* ids, the book in the reference). */
const oldFile = (ref = 'Galatians 5:22–6:2') => ({
  _source: 'SYNTHETIC', date: '2027-01-24', jurisdiction: 'antiochian', service: 'liturgy',
  sections: {
    'Epistle Reading': [{ keep: 'ep-wisdom' },
      { id: 'aoc-ep-reader', type: 'prayer', speaker: 'reader', text: 'The reading from the Epistle of St. Paul to the Galatians.' },
      { keep: 'ep-attend' }, { id: 'aoc-ep-ref', type: 'rubric', speaker: null, text: ref },
      { id: 'aoc-ep-text', type: 'prayer', speaker: 'reader', text: GUIDE_EPISTLE }, { keep: 'ep-peace' }],
    'Gospel Reading': [{ keep: 'gos-deacon' }, { id: 'j-gos-ref', type: 'rubric', speaker: null, text: '14:16-24' },
      { id: 'j-gos-title', type: 'prayer', speaker: 'priest', text: 'The reading from the Holy Gospel according to St. Luke.' },
      { keep: 'gos-attend' }, { id: 'j-gos-text', type: 'prayer', speaker: 'reader', text: GUIDE_GOSPEL }, { keep: 'gos-end' }],
    Troparia: [{ id: 'j-trop-0', type: 'hymn', speaker: 'choir', text: 'synthetic troparion kept as is' }],
  },
});

test('rewriteReadings: an old file\'s reading words become the KJV, found by shape; the rest is untouched', () => {
  const f = oldFile();
  const { readings, errors } = rewriteReadings(f);
  assert.deepEqual(errors, []);
  assert.deepEqual(readings.map(r => [r.section, r.book, r.verses]), [['Epistle Reading', 'GAL', 7], ['Gospel Reading', 'LUK', 9]]);
  assert.equal(f.sections['Epistle Reading'][4].text, words('GAL', '5:22-6:2'));
  assert.equal(f.sections['Gospel Reading'][4].text, words('LUK', '14:16-24'));
  assert.equal(f.sections['Gospel Reading'][4].label, KJV);
  assert.equal(f.sections.Troparia[0].text, 'synthetic troparion kept as is');
  assert.equal(f.scripture.translation, KJV);
  assert.ok(!/Synthetic guide/.test(JSON.stringify(f)));

  const bad = oldFile('Galatians 5:99');
  const r = rewriteReadings(bad);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /^Epistle Reading: no KJV text for GAL 5:99/);
  assert.equal(bad.scripture, undefined, 'a file with an unresolved reading is not marked KJV');
});

test('scripture-kjv.js: rewrites a store\'s files; a file it cannot resolve is left unwritten and exits 1', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gl152-store-'));
  const dir = path.join(root, 'antiochian', 'liturgy');
  fs.mkdirSync(dir, { recursive: true });
  const good = path.join(dir, '2027-01-24.json'), bad = path.join(dir, '2027-01-31.json');
  fs.writeFileSync(good, JSON.stringify(oldFile()));
  const badText = JSON.stringify(oldFile('Galatians 5:99'));
  fs.writeFileSync(bad, badText);
  const cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian', 'scripture-kjv.js'), ...args],
    { encoding: 'utf8' });

  const dry = cli(root);
  assert.equal(dry.status, 1);
  assert.match(JSON.parse(fs.readFileSync(good, 'utf8')).sections['Gospel Reading'][4].text, /^Synthetic guide/, 'a dry run writes nothing');

  const wet = cli(root, '--write');
  assert.equal(wet.status, 1, wet.stdout);
  assert.match(wet.stdout, /KJV antiochian\/liturgy\/2027-01-24\.json/);
  assert.match(wet.stdout, /FAIL antiochian\/liturgy\/2027-01-31\.json: Epistle Reading: no KJV text for GAL 5:99/);
  assert.ok(!/Synthetic guide/.test(wet.stdout), 'no text printed');
  assert.equal(JSON.parse(fs.readFileSync(good, 'utf8')).sections['Gospel Reading'][4].text, words('LUK', '14:16-24'));
  assert.equal(fs.readFileSync(bad, 'utf8'), badText, 'the unresolved file is not written');
  fs.rmSync(root, { recursive: true, force: true });
});

// ── The corpus leak check ─────────────────────────────────────────────────────

test('corpus-run leak check: 0 for a converted file; counts the Guide\'s reading words wherever a file holds them', () => {
  const rtf = readFile();
  const f = toPropers(rtf, NAME);
  assert.deepEqual(scriptureLeak(Buffer.from(rtf, 'latin1'), f, readRtf), { paragraphs: 2, leaked: 0 });
  // The probe can fail: the Guide's Gospel in the text block (still labelled
  // "King James Version": the label is not trusted), or tucked into the instructions.
  const inText = JSON.parse(JSON.stringify(f));
  inText.sections['Gospel Reading'].find(b => b.id === 'j-gos-text').text = GUIDE_GOSPEL;
  assert.ok(scriptureLeak(Buffer.from(rtf, 'latin1'), inText, readRtf).leaked > 10);
  const inNotes = JSON.parse(JSON.stringify(f));
  inNotes.instructions.push({ after: 'THE GOSPEL', text: GUIDE_EPISTLE });
  assert.ok(scriptureLeak(Buffer.from(rtf, 'latin1'), inNotes, readRtf).leaked > 10);
  // A file with no `scripture` record excuses no KJV run: the KJV words themselves still are not Guide words.
  const unrecorded = JSON.parse(JSON.stringify(f));
  delete unrecorded.scripture;
  assert.equal(scriptureLeak(Buffer.from(rtf, 'latin1'), unrecorded, readRtf).leaked, 0);
  assert.equal(kjvReading('The reading from the Holy Gospel according to St. Luke.', '14:16-24').text, words('LUK', '14:16-24'));
});

// ── Edges of the reference reader and the verse store ─────────────────────────

test('bookOfName: a name or three letters of it; a numbered book needs its number', () => {
  const cases = [['Luke', 'LUK'], ['Gal', 'GAL'], ['Gal.', 'GAL'], ['1 Cor', '1CO'], ['II Timothy', '2TI'],
    ['John', 'JHN'], ['1 John', '1JN'], ['Jo', null], ['Cor', null], ['3 Luke', null], ['8:8', null], ['Nobody', null]];
  for (const [name, book] of cases) assert.equal(bookOfName(name), book, name);
});

test('parseRef and versesOf: each refusal says what it refuses', () => {
  assert.throws(() => parseRef(undefined, 'LUK'), /^Error: a reading with no reference$/);
  assert.throws(() => parseRef('', 'LUK'), /^Error: a reading with no reference$/);
  assert.throws(() => parseRef('1:2;', 'LUK'), /an empty part/);
  assert.throws(() => parseRef('Nobody 1:2', 'LUK'), /no book "Nobody"/);
  assert.throws(() => parseRef('5:2-4:9', 'LUK'), /a range that runs backwards/);
  assert.throws(() => parseRef('5:9-5', 'LUK'), /a range that runs backwards/);
  // A range out of a chapter the book does not have stops: it never drops verses.
  assert.throws(() => versesOf(parseRef('29:1-30:1', 'MAT')), /no KJV chapter length for MAT 29/);
  // A reference naming its own book needs no title.
  assert.equal(kjvReading('', 'Galatians 5:22').book, 'GAL');
});

test('buildIndex: the books the store reads (GL-153: the Old Testament too, not Wisdom); a verse given two ways refuses to load', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl152-index-'));
  const day = (name, readings) => fs.writeFileSync(path.join(dir, 'orthocal', name), JSON.stringify({ readings }));
  const sup = (verses) => { fs.writeFileSync(path.join(dir, 'sup.json'), JSON.stringify({ verses, chapterLengths: { LUK: [80] } })); return path.join(dir, 'sup.json'); };
  fs.mkdirSync(path.join(dir, 'orthocal'));
  const v = (book, verse, content) => ({ book, chapter: 1, verse, content });
  // Wisdom (unchecked) and composite lessons (no book) are never read, even when two files disagree.
  day('2099-01-01.json', [{ book: 'Luke', passage: [v('LUK', 1, ' alpha '), v('LUK', 2, 'beta')] },
    { book: 'OT', passage: [v('GEN', 1, 'old one'), v('WIS', 1, 'wisdom one')] }, { book: 'OT', passage: [v('', 1, 'composite one')] }]);
  day('2099-01-02.json', [{ book: 'OT', passage: [v('GEN', 1, 'old one'), v('WIS', 1, 'wisdom two')] }, { book: 'OT', passage: [v('', 1, 'composite two')] }]);
  fs.writeFileSync(path.join(dir, 'orthocal', 'README.md'), '# not a day');
  const ix = buildIndex(path.join(dir, 'orthocal'), sup({ 'LUK 1:3': 'gamma' }));
  assert.deepEqual([...ix.verses], [['LUK 1:1', 'alpha'], ['LUK 1:2', 'beta'], ['GEN 1:1', 'old one'], ['LUK 1:3', 'gamma']]);
  assert.deepEqual(ix.lengths, { LUK: [80] });
  assert.deepEqual(ix.versification, {});
  assert.doesNotThrow(() => buildIndex(path.join(dir, 'orthocal'), sup({ 'LUK 1:2': 'beta' })), 'agreeing');
  assert.throws(() => buildIndex(path.join(dir, 'orthocal'), sup({ 'LUK 1:2': 'other' })), /KJV supplement: LUK 1:2 disagrees/);
  assert.throws(() => buildIndex(path.join(dir, 'orthocal'), sup({ 'GEN 1:1': 'other' })), /KJV supplement: GEN 1:1 disagrees/);
  for (const bad of ['WIS 1:1', 'LUK1:1', 'LUK 1']) {
    assert.throws(() => buildIndex(path.join(dir, 'orthocal'), sup({ [bad]: 'x' })), /KJV supplement: bad key/, bad);
  }
  day('2099-01-03.json', [{ book: 'OT', passage: [v('GEN', 1, 'old otherwise')] }]);
  assert.throws(() => buildIndex(path.join(dir, 'orthocal'), sup({})), /KJV index: GEN 1:1 differs between orthocal files/);
  day('2099-01-03.json', [{ book: 'Luke', passage: [v('LUK', 2, 'beta otherwise')] }]);
  assert.throws(() => buildIndex(path.join(dir, 'orthocal'), sup({})), /KJV index: LUK 1:2 differs between orthocal files/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('rewriteReadings: what it leaves alone and what it refuses', () => {
  // Only keeps: the base's reading stays; nothing to do, and the file is not marked.
  const keeps = { sections: { 'Gospel Reading': [{ keep: 'gos-deacon' }, { keep: 'gos-text' }] } };
  assert.deepEqual(rewriteReadings(keeps), { readings: [], errors: [] });
  assert.equal(keeps.scripture, undefined);
  // A label rubric before the reference rubric: the reference is the one that reads as one.
  const labelled = oldFile();
  labelled.sections['Gospel Reading'].splice(1, 0, { id: 'j-gos-label', type: 'rubric', speaker: null, text: 'The Gospel:' });
  assert.deepEqual(rewriteReadings(labelled).errors, []);
  assert.equal(labelled.sections['Gospel Reading'].find(b => b.id === 'j-gos-text').text, words('LUK', '14:16-24'));
  const two = oldFile();
  two.sections['Gospel Reading'].push({ id: 'j-gos2-text', type: 'prayer', speaker: 'reader', text: 'x' });
  assert.match(rewriteReadings(two).errors[0], /^Gospel Reading: more than one reading text block/);
  const noRef = oldFile();
  noRef.sections['Gospel Reading'] = noRef.sections['Gospel Reading'].filter(b => b.id !== 'j-gos-ref');
  assert.match(rewriteReadings(noRef).errors[0], /^Gospel Reading: no reference rubric$/);
  assert.equal(noRef.sections['Gospel Reading'].find(b => b.id === 'j-gos-text').text, GUIDE_GOSPEL, 'left as it was');
});

test('scripture-kjv.js: usage, a missing store, and a file with no reading of its own', () => {
  const cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian', 'scripture-kjv.js'), ...args],
    { encoding: 'utf8' });
  const none = cli('--write');
  assert.equal(none.status, 2);
  assert.match(none.stderr, /^usage:/);
  const missing = cli(path.join(os.tmpdir(), 'gl152-no-such-store'));
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /no such directory/);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gl152-keeps-'));
  fs.mkdirSync(path.join(root, 'antiochian', 'matins'), { recursive: true });
  const file = path.join(root, 'antiochian', 'matins', '2027-01-24.json');
  const body = JSON.stringify({ sections: { 'Matins Gospel': [{ keep: 'gospel-intro' }] } });
  fs.writeFileSync(file, body);
  const r = cli(root, '--write');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /-- antiochian\/matins\/2027-01-24\.json: no reading text of its own/);
  assert.equal(fs.readFileSync(file, 'utf8'), body, 'not rewritten');
  fs.rmSync(root, { recursive: true, force: true });
});

// ── The leak check's reading region ───────────────────────────────────────────

test('guideReadingParagraphs: the reading runs from its title to a heading, the answer after it, or a rubric after it', () => {
  const long = (tag) => `${tag} ${Array.from({ length: 22 }, (_, i) => `w${i}`).join(' ')}.`;
  const TITLE_LINE = CB('The reading from the Holy Gospel according to St. John. (4:5)');
  const LIST = (t) => `\\pard\\plain \\ltrpar\\ql\\ls1\\ilvl0\\fs24 {\\listtext\\'b7\\tab}${run(t)}\\par\n`;
  const rtf = doc(
    P(long('before any reading')),
    // 1: the announcement's answer and a rubric BEFORE the text do not end it; a
    //    centred ornament is no heading; a short line is no reading paragraph.
    TITLE_LINE, C('* * *'), C('A centred mixed-case line'), SPK('Choir', run('Glory to Thee, O Lord, glory to Thee.')), I(long('rubric before the text')),
    P('Deacon: Wisdom. Let us attend.'), P(long('reading one')),
    para('ql', run(long('READING ONE IN CAPITALS').toUpperCase())),
    SPK('Choir', run('Glory to Thee, O Lord, glory to Thee.')), P(long('unheaded hymn after the answer')),
    // 2: an italic rubric after the text ends it.
    TITLE_LINE, P(long('reading two')), I(long('if pastors wish')), P(long('sermon')),
    // 3: an underlined heading, mixed case.
    TITLE_LINE, P(long('reading three')), H('The Synthetic Underlined Heading'), P(long('after the underlined heading')),
    // 4: a centred ALL-CAPS line, not underlined.
    TITLE_LINE, P(long('reading four')), C('THE SYNTHETIC HYMN'), P(long('after the caps heading')),
    // 5: a list item (not italic) after the text.
    TITLE_LINE, P(long('reading five')), LIST(long('list rubric')), P(long('after the list rubric')),
    // 6: a line wholly in parentheses after the text.
    TITLE_LINE, P(long('reading six')), P(`(${long('parenthesised rubric')})`), P(long('after the parentheses')),
  );
  const { readings, others } = guideReadingParagraphs(rtf, readRtf);
  assert.deepEqual(readings.map(t => t.split(/ w0/i)[0]), ['reading one', 'READING ONE IN CAPITALS', 'reading two',
    'reading three', 'reading four', 'reading five', 'reading six']);
  assert.ok(others.some(t => t.startsWith('unheaded hymn')) && others.some(t => t.startsWith('sermon')), 'kept as others');
});

test('corpus-run leak check: a run the KJV has for the reference, or the Guide prints elsewhere, is not a leak', () => {
  const kjvRun = words('LUK', '14:16-24').split(' ').slice(0, 12).join(' ');
  const DOX = 'of the Father and of the Son and of the Holy Spirit, now and ever and unto ages of ages';
  const gospel = `${kjvRun} synthetic guide filler words ${DOX} more synthetic guide filler words to close.`;
  const rtf = doc(
    TITLE('Divine Liturgy Variables on Sunday'), C('Tone 1 / Eothinon 1'), C('Synthetic Sunday'),
    H('RESURRECTIONAL APOLYTIKION IN TONE ONE'), P('synthetic resurrectional apolytikion'),
    H('KONTAKION OF THE SYNTHETIC SEASON IN TONE TWO'), P(`Glory to the Father and the Son ${DOX}.`),
    H('THE EPISTLE'), CI('refrain words'), CI('verse words'),
    CB('The reading from the Epistle of St. Paul to the Galatians. (5:22-6:2)'), P(GUIDE_EPISTLE),
    H('THE GOSPEL'), CB('The reading from the Holy Gospel according to St. Luke. (14:16-24)'), P(gospel),
    ...DISMISSAL, ...COPYRIGHT);
  const f = toPropers(rtf, NAME);
  assert.equal(scriptureLeak(rtf, f, readRtf).leaked, 0);
  // Without the file's record of its references, the KJV's run is not excused.
  const unrecorded = { ...f, scripture: undefined };
  assert.ok(scriptureLeak(rtf, unrecorded, readRtf).leaked > 0);
});

test('corpus-run on a synthetic corpus: counts, the scripture line, and exit 1 on a file that does not convert', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl152-corpus-'));
  const y = path.join(dir, '1999');
  fs.mkdirSync(y);
  fs.writeFileSync(path.join(y, 'Jan 24 1999 READ.rtf'), readFile(), 'latin1');
  fs.writeFileSync(path.join(y, 'Jan 10 1999 ORTHROS.rtf'), sundayOrthros(), 'latin1');
  fs.writeFileSync(path.join(y, 'Jan 09 1999 VESP.rtf'), saturdayGreat(), 'latin1');
  const runIt = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian', 'corpus-run.js'), '--dir', dir, ...args],
    { encoding: 'utf8' });
  let r = runIt();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /- scripture \(GL-152\): 0\/2 converted READ\/ORTHROS files hold the Guide's reading text \(0 8-word runs; 2 Guide reading paragraphs found in 1 files\)/);
  // (the Orthros fixture's Gospel lines are shorter than a reading paragraph)
  // Vespers files are not checked for scripture: no line when none of the kind was run.
  r = runIt('--kind', 'VESP');
  assert.equal(r.status, 0);
  assert.ok(!/scripture/.test(r.stdout), r.stdout);
  // A converter that keeps the Guide's words (a stub: every paragraph into the notes) is caught and fails the run.
  const stub = path.join(dir, 'leaky-convert.js');
  fs.writeFileSync(stub, `const real = require(${JSON.stringify(path.join(ROOT, 'scripts', 'antiochian-convert.js'))});
const { readRtf } = require(${JSON.stringify(path.join(ROOT, 'scripts', 'lib', 'rtf-paragraphs.js'))});
module.exports = { provenance: real.provenance, toPropers(buf, name, opts) {
  const p = real.toPropers(buf, name, opts);
  p.notes.push({ heading: 'leak', lines: readRtf(buf).map(x => x.text) });
  return p;
} };
`);
  r = runIt('--converter', stub);
  assert.equal(r.status, 1, 'a leak fails the run');
  assert.match(r.stdout, /- scripture \(GL-152\): 1\/2 converted READ\/ORTHROS files hold the Guide's reading text \([1-9]\d* 8-word runs;/);
  assert.match(r.stdout, /\n {4}1999\/Jan 24 1999 READ\.rtf\n/);
  fs.writeFileSync(path.join(y, 'Jan 31 1999 READ.rtf'), readFile().replace('THE GOSPEL', 'THE SYNTHETIC UNHEARD-OF PART'), 'latin1');
  r = runIt();
  assert.equal(r.status, 1, 'a file that does not convert fails the run');
  assert.match(r.stdout, /- READ: 1\/2 converted and checked/);
  fs.rmSync(dir, { recursive: true, force: true });
});
