'use strict';

/**
 * Contract (GL-154): the Antiochian Vesperal Liturgy of the Nativity and
 * Theophany Eves, converted from the Guide's "Vesp LIT" files and applied by
 * /api/vesperal-liturgy through the propers hook (GL-072). Rules:
 *   1. The file is keyed by the Eve, and only a WEEKDAY Eve: on a Saturday or
 *      Sunday Eve the Antiochian evening is Great Vespers with the readings
 *      (GL-153). Holy Saturday (GL-106) and the Annunciation (GL-155) are
 *      refused by name.
 *   2. Position: each troparion with verses stands where the base sings it,
 *      after the 3rd and after the 6th reading. The base prints that section
 *      twice, so the file keys each run ("Troparion with Verses #1", "#2");
 *      a plain key would pile both after the 3rd reading.
 *   3. No daily prokeimenon: the Guide's rubric stands between Gladsome Light
 *      and the First Reading, and the base's prokeimenon is gone.
 *   4. Readings: the Old Testament lessons are the BASE's (orthocal's KJV),
 *      under the Guide's title, and must be the base's book and chapter; the
 *      Epistle and Gospel are the KJV's for the printed reference (GL-152).
 *      No Guide reading word is kept. The Alleluia stays the base's.
 *   5. Dismissal: from the priest's "May …"; the feast's apolytikion after it
 *      (in the base's place on the Nativity Eve, placed after the Dismissal on
 *      the Theophany Eve, whose Great Blessing of Waters stays the base's).
 * Every hymn here is synthetic (test/fixtures/antiochian/vesperal-liturgy-files.js):
 * the real texts are licensed and never enter git.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const { toPropers } = require('../../scripts/antiochian-convert');
const { checkPropers } = require('../../scripts/antiochian-check');
const { applyJurisdictionPropers } = require('../../server-lib/overlays/jurisdiction-propers');
const assembleVesperalLiturgy = require('../../assemblers/vesperal-liturgy');
const { versesOf, parseRef } = require('../../scripts/lib/kjv');
const { scriptureLeak, kindOf } = require('../../scripts/antiochian/corpus-run');
const { readRtf } = require('../../scripts/lib/rtf-paragraphs');
const { englishNativity, bilingualTheophany, NATIVITY, LONG } = require('../fixtures/antiochian/vesperal-liturgy-files');
const { run, TITLE, H, C, P, I, LI, SPK, VERSE, GLORY, REFRAIN, COPYRIGHT } = require('../fixtures/antiochian/read-files');
const R = (who, t) => SPK(who, run(t));
/** The English fixture with paragraphs swapped (each anchor must be in it). */
function edited(pairs, fileOpts) {
  let rtf = englishNativity(fileOpts);
  for (const [from, to] of pairs) {
    assert.ok(rtf.includes(from), 'a fixture edit anchor is missing');
    rtf = rtf.replace(from, to);
  }
  return toPropers(rtf, EN, { year: 2026 });
}

const PORT = offsetPort(3021); // distinct: enforced by test/contracts/port-ledger.test.js
const EN = '2 Nativity Vesp LIT.rtf';
const BI = 'Jan 05 Bilingual Vesp LIT.rtf';
const nat = (opts = { year: 2026 }, fileOpts) => toPropers(englishNativity(fileOpts), EN, opts);
const theo = (opts = { year: 2027 }) => toPropers(bilingualTheophany(), BI, opts);
const kjv = (book, ref) => versesOf(parseRef(ref, book)).map(v => v.text).join(' ');
/** Section names in render order, consecutive runs collapsed. */
const sectionRuns = (bs) => bs.reduce((a, b) => (a[a.length - 1] === b.section ? a : [...a, b.section]), []);
const FIXED = (k) => require(`../../fixed-texts/vesperal-liturgy-${k}-fixed.json`);
const base = (kind) => assembleVesperalLiturgy(FIXED(kind), require('../../fixed-texts/vespers-fixed.json'),
  require('../../fixed-texts/liturgy-fixed.json'),
  { prokeimenon: { tone: 4, refrain: 'base prokeimenon', verses: [{ text: 'base prokeimenon verse' }] }, dismissalSpec: {} });
const applied = (propers, kind) => applyJurisdictionPropers(base(kind), propers, { strict: true });
const ids = (bs) => bs.map(b => b.id);

describe('Antiochian Vesperal Liturgy: the converter (GL-154)', () => {
  it('VL-1: keyed by the Eve, a weekday only; other Vesperal Liturgies refused by name', () => {
    assert.equal(nat({ year: 2026 }).date, '2026-12-24');            // Thursday
    assert.equal(nat({ year: 2027 }).date, '2027-12-24');            // Friday
    assert.equal(nat({ date: '2026-12-24' }).servedFor, '2026-12-25');
    assert.equal(theo({ year: 2027 }).date, '2027-01-05');           // Tuesday
    assert.equal(theo({ year: 2028 }).date, '2028-01-05');           // Wednesday
    for (const [f, why] of [[() => nat({ year: 2028 }), /sunday.*Great Vespers with the readings/],     // 2028-12-24 is a Sunday
      [() => nat({ year: 2022 }), /saturday/], [() => theo({ year: 2030 }), /saturday/],
      [() => nat({ date: '2026-12-23' }), /not the Eve of the Nativity/],
      [() => nat({}), /carries no date/]]) {
      assert.throws(f, why);
    }
    for (const [name, why] of [['Holy-Sat-Vesperal-Lit-NEW.rtf', /Holy Saturday \(GL-106\)/],
      ['Mar 25 Vesperal LIT.rtf', /Annunciation .*GL-155/], ['Mar 25 Bilingual Vesp LIT.rtf', /Annunciation/]]) {
      assert.throws(() => toPropers(englishNativity(), name, { year: 2026 }), why, name);
    }
    // The name names the feast; the title must name it too.
    assert.throws(() => nat({ year: 2026 }, { title: 'The Synthetic Feast of Nobody' }), /title names another feast/);
    for (const f of [nat(), theo()]) {
      assert.equal(f.service, 'vesperal-liturgy');
      assert.equal(f.liturgy, 'basil');
      assert.deepEqual(checkPropers(f).errors, []);
      // Only the Alleluia, which the Guide does not print, is still OCA.
      assert.deepEqual(checkPropers(f).uncovered, ['Alleluia']);
    }
    assert.equal(theo().variant, 'bilingual');
    assert.equal(nat().variant, null);
  });

  it('VL-2: each troparion with verses stands after its own group of readings', () => {
    for (const [f, kind] of [[nat(), 'nativity'], [theo(), 'theophany']]) {
      const { blocks, report } = applied(f, kind);
      assert.deepEqual(report.missingKeeps, []);
      const runs = sectionRuns(blocks);
      const at = (s, from = 0) => runs.indexOf(s, from);
      const t1 = at('Troparion with Verses'), t2 = at('Troparion with Verses', t1 + 1);
      assert.equal(runs[t1 - 1], 'Third Reading', kind);
      assert.equal(runs[t1 + 1], 'Fourth Reading', kind);
      assert.equal(runs[t2 - 1], 'Sixth Reading', kind);
      assert.equal(runs[t2 + 1], 'Seventh Reading', kind);
      // Each run holds its own set, opening to close, and nothing of the base's.
      const run = (k) => {
        let n = 0, last = null;
        return blocks.filter(b => {
          if (b.section !== last) { last = b.section; if (b.section === 'Troparion with Verses') n++; }
          return b.section === 'Troparion with Verses' && n === k;
        });
      };
      for (const k of [1, 2]) {
        const r = run(k);
        assert.match(r[0].text, new RegExp(`synthetic troparion ${k} opening`), `${kind} set ${k}`);
        assert.equal(r[r.length - 1].text, `synthetic troparion ${k} whole`);
        assert.equal(r[r.length - 2].type, 'doxology');
        // A stichos, then its refrain.
        const v = r.findIndex(b => b.type === 'verse');
        assert.match(r[v].text, /^synthetic stichos/);
        assert.equal(r[v + 1].role, 'refrain');
        assert.ok(r.every(b => b.source === 'antiochian-propers'), `${kind} set ${k}: no base block left`);
      }
    }
  });

  it('VL-3: no daily prokeimenon: the Guide\'s rubric between Gladsome Light and the First Reading', () => {
    const { blocks } = applied(nat(), 'nativity');
    const runs = sectionRuns(blocks);
    assert.deepEqual(runs.slice(runs.indexOf('Gladsome Light'), runs.indexOf('Gladsome Light') + 3),
      ['Gladsome Light', 'Prokeimenon', 'First Reading']);
    const prok = blocks.filter(b => b.section === 'Prokeimenon');
    assert.deepEqual(prok.map(b => [b.type, b.role]), [['rubric', 'noProkeimenon']]);
    assert.ok(!blocks.some(b => /base prokeimenon/.test(b.text || '')));
    assert.throws(() => nat({ year: 2026 }, { prokRubric: false }), /no daily prokeimenon/);
  });

  it('VL-4: the lessons are the base\'s, the Epistle and Gospel the KJV\'s; no Guide reading word is kept', () => {
    for (const [f, kind, rtf, name] of [[nat(), 'nativity', englishNativity(), EN], [theo(), 'theophany', bilingualTheophany(), BI]]) {
      const before = base(kind);
      const { blocks } = applied(f, kind);
      const all = JSON.stringify(f);
      assert.ok(!/never kept/.test(all), `${kind}: a Guide reading word was kept`);
      // Each lesson: the base's reference and text, the Guide's title between them.
      const n = FIXED(kind).readingGroups.flatMap(g => g.readings).length;
      for (let i = 1; i <= n; i++) {
        const sec = blocks.filter(b => b.id === `reading-${i}-label` || b.id === `reading-${i}-text`
          || b.id === `j-ot-${i}-title`);
        assert.deepEqual(ids(sec), [`reading-${i}-label`, `j-ot-${i}-title`, `reading-${i}-text`], `${kind} reading ${i}`);
        assert.equal(sec[2].text, before.find(b => b.id === `reading-${i}-text`).text);
      }
      const ep = blocks.filter(b => b.section === 'Epistle'), gos = blocks.filter(b => b.section === 'Gospel');
      const [book, ref] = kind === 'nativity' ? ['HEB', '1:1-12'] : ['1CO', '9:19-27'];
      assert.equal(ep.find(b => b.id === 'j-ep-text').text, kjv(book, ref));
      assert.equal(ep.find(b => b.id === 'j-ep-text').translation, 'King James Version');
      assert.equal(gos.find(b => b.id === 'j-gos-text').text, kjv('LUK', kind === 'nativity' ? '2:1-20' : '3:1-18'));
      // The prokeimenon, split: refrain, then verse, before the title; "Peace be to thee" ends the Epistle.
      const p = ep.findIndex(b => b.id === 'j-ep-prok-refrain');
      assert.ok(p > 0 && ep[p + 1].id === 'j-ep-prok-verse' && p + 1 < ep.findIndex(b => b.id === 'j-ep-title'));
      assert.match(ep[ep.length - 1].text, /^Peace be to thee that readest/);
      // The Alleluia is the base's, whole, between the Epistle and the Gospel.
      const runs = sectionRuns(blocks);
      assert.equal(runs[runs.indexOf('Epistle') + 1], 'Alleluia');
      assert.deepEqual(ids(blocks.filter(b => b.section === 'Alleluia')), ids(before.filter(b => b.section === 'Alleluia')));
      // corpus-run's leak check finds the Guide's reading paragraphs, and none of their words.
      const leak = scriptureLeak(Buffer.from(rtf), f, readRtf);
      assert.ok(leak.paragraphs >= n + 2, `${kind}: ${leak.paragraphs} reading paragraphs found`);
      assert.equal(leak.leaked, 0);
      assert.equal(kindOf(name), 'VESPLIT');
    }
    assert.equal(kindOf('Jan 05 VESP.rtf'), 'VESP');
    assert.equal(kindOf('2-Theophany-Vesperal-LIT.rtf'), 'VESPLIT');
    // Baruch: the Guide numbers from 3:36, the base from 3:35: kept, and recorded.
    assert.deepEqual(nat().scripture.keptBase.filter(r => r.note).map(r => r.section), ['Fifth Reading']);
    // Who says what, as printed: the deacon's "Wisdom!" before a lesson's
    // title, the deacon reading the Nativity Gospel, the priest the Theophany's.
    const t = theo(), n = nat();
    assert.equal(t.sections['First Reading'].find(b => b.id === 'j-ot-1-before-0').speaker, 'deacon');
    assert.equal(n.sections.Gospel.find(b => b.id === 'j-gos-text').speaker, 'deacon');
    assert.equal(t.sections.Gospel.find(b => b.id === 'j-gos-text').speaker, 'priest');
    assert.match(n.alleluia.printed, /triple Alleluia/);
    const noAlleluia = edited([[R('Choir', 'Alleluia, Alleluia, Alleluia.'), '']]);
    assert.equal(noAlleluia.alleluia.printed, 'none');
    assert.deepEqual(n.notPrinted, []);
  });

  it('VL-4c: a lesson in two paragraphs is still never kept; the record names the input and the notice', () => {
    const two = edited([[R('Reader', `synthetic guide epistle words never kept${LONG}`),
      R('Reader', `synthetic guide epistle words never kept${LONG}`) + P('synthetic second epistle paragraph never kept')]]);
    assert.ok(!/never kept/.test(JSON.stringify(two)));
    assert.equal(two.sections.Epistle.find(b => b.id === 'j-ep-text').text, kjv('HEB', '1:1-12'));
    assert.equal(nat({ year: 2026, input: { sha256: 'synthetic' } })._input.sha256, 'synthetic');
    assert.equal(nat()._input, null);
    assert.match(nat()._notice, /Copyright/);
    assert.equal(edited(COPYRIGHT.map(c => [c, '']))._notice, null);
    assert.equal(nat().headerDate, '2026-12-25');
    assert.equal(theo().headerDate, '2027-01-06');
    assert.equal(edited([[TITLE('Vesperal Divine Liturgy of St. Basil of December 25'), TITLE('Vesperal Divine Liturgy of St. Basil')]]).headerDate, null);
  });

  it('VL-7: it refuses rather than guesses', () => {
    const bad = (pairs, why, fileOpts) => assert.throws(() => edited(pairs, fileOpts), why);
    const TITLE1 = R('Reader', 'The reading from Genesis. (1:1-13)');
    const LESSON1 = R('Reader', `synthetic guide lesson 1 never kept${LONG}`);
    const TROP = H('TROPARION IN TONE SIX');
    const DOX = GLORY('Glory to the Father and to the Son and to the Holy Spirit, both now and ever, and unto ages of ages. Amen.');
    // The readings.
    bad([[R('Deacon', 'Wisdom. Let us attend.'), TITLE1]], /two titles in The First Reading/);
    bad([[TITLE1, R('Reader', 'The reading from Genesis.')]], /a reading title with no reference in The First Reading/);
    bad([[C('The First Reading'), R('Deacon', 'Wisdom.') + C('The First Reading')]], /a line before "The First Reading"/);
    bad([[LESSON1, LESSON1 + R('Deacon', 'synthetic stray words')]], /the deacon's line after the lesson of The First Reading/);
    bad([[C('The Second Reading'), C('The Third Reading')]], /The Third Reading where reading 2 belongs/);
    // The troparia with verses.
    bad([[H('THE PRAYER OF THE TRISAGION HYMN'), H('STICHOI FROM PSALM 86 IN TONE SIX') + P('+ synthetic stray stichos. (Refrain)')
      + H('THE PRAYER OF THE TRISAGION HYMN')]], /"STICHOI FROM PSALM 86 IN TONE SIX" not after a troparion/);
    bad([[H('STICHOI FROM PSALM 86 IN TONE SIX'), TROP + R('Choir', 'synthetic extra opening') + REFRAIN(run('extra refrain'))
      + H('STICHOI FROM PSALM 86 IN TONE SIX')]], /the Guide prints 3 sets, the base sings 2/);
    bad([[REFRAIN(run('synthetic refrain 1 words')), '']], /the troparion and its refrain \(set 1\)/);
    bad([[R('Choir', 'synthetic troparion 1 opening'), '']], /the troparion and its refrain \(set 1\)/);
    bad([[TROP + DOX, TROP]], /Glory… and the troparion whole \(set 1\)/);
    bad([[TROP + DOX + P('synthetic troparion 1 whole'), TROP + P('synthetic troparion 1 whole') + DOX]], /Glory… and the troparion whole \(set 1\)/);
    bad([], /the stichoi and the troparion after them \(set 2\)/, { truncateSet: 2 });
    // The Epistle and Gospel.
    const EP_TITLE = R('Reader', 'The reading from the Epistle of St. Paul to the Hebrews. (1:1-12)');
    bad([[EP_TITLE, R('Reader', 'The reading from the Epistle of St. Paul to the Hebrews.')]], /"THE EPISTLE": a title with no \(reference\)/);
    bad([[EP_TITLE, EP_TITLE + EP_TITLE]], /"THE EPISTLE": two titles/);
    bad([[R('Priest', 'Peace be to thee that readest.'), R('Priest', 'Peace be to thee that readest.') + R('Reader', 'synthetic stray words')]],
      /"THE EPISTLE": a line after the answer to the reading/);
    // Lord, I have cried: its doxastikon, and only once.
    const DOXASTICON = H('DOXASTICON FOR THE NATIVITY IN TONE TWO');
    bad([[DOXASTICON, H('THEOTOKION IN TONE TWO')]], /the doxastikon of Lord, I have cried/);
    bad([[P('synthetic doxastikon words'), '']], /the doxastikon of Lord, I have cried/);
    const lic = nat().sections['Lord, I Have Cried'];
    assert.deepEqual(lic.filter(b => b.type === 'verse').map(b => b.n), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    // A part it does not place stops the run, wherever it is printed.
    bad([[H('THE EPISTLE'), H('APOLYTIKION OF THE NATIVITY IN TONE FOUR') + P('synthetic stray apolytikion') + H('THE EPISTLE')]],
      /\(apolytikion\) in a Vesperal Liturgy file: this shape is not built/);
    bad([[H('THE EPISTLE'), H('PROKEIMENON IN TONE SIX') + R('Choir', 'synthetic stray refrain') + H('THE EPISTLE')]],
      /\(prokeimenon\) in a Vesperal Liturgy file/);
    bad([[P('synthetic feast apolytikion words'), P('synthetic feast apolytikion words') + H('THE TRISAGION HYMN') + R('Choir', 'stray')]],
      /"THE TRISAGION HYMN" after the dismissal/);
    // The dismissal: the priest's "May …".
    const MAY = R('Priest', 'May synthetic feast dismissal words, through the prayers of synthetic.');
    bad([[MAY, R('Priest', 'Synthetic dismissal words.')]], /the dismissal \("May …"\)/);
    const choirMay = edited([[MAY, R('Choir', 'May synthetic choir words.') + MAY]]);
    assert.equal(choirMay.sections.Dismissal[0].speaker, 'priest');
    bad([[H('THE GREAT DISMISSAL'), H('THE GREAT DISMISSAL')], [P('synthetic feast apolytikion words'),
      P('synthetic feast apolytikion words') + H('PROKEIMENON IN TONE SIX') + R('Choir', 'stray')]], /\(prokeimenon\) in a Vesperal Liturgy file/);
    // The file name and the date.
    assert.throws(() => toPropers(englishNativity(), 'Synthetic Vesp LIT.rtf', { year: 2026 }), /no feast the converter knows/);
    assert.throws(() => nat({ date: '2026-12-4' }), /--date must be YYYY-MM-DD/);
    assert.throws(() => nat({ date: '2026-11-24' }), /not the Eve of the Nativity/);
    assert.equal(toPropers(englishNativity(), 'Dec 24 2026 Vesp LIT.rtf', {}).date, '2026-12-24');
    // The title block.
    const HEAD = [TITLE('Vesperal Divine Liturgy of St. Basil of December 25'), TITLE('The Synthetic Nativity of Nobody'),
      C('(Served in the late afternoon or early evening on December 24)')];
    bad(HEAD.map(h => [h, '']), /no title block/);
    bad([[HEAD[0], TITLE('Great Vespers of December 25')]], /no "Vesperal … Liturgy" title/);
  });

  it('VL-7b: the lines of a lesson, a troparion and its stichoi', () => {
    const bad = (pairs, why, fileOpts) => assert.throws(() => edited(pairs, fileOpts), why);
    const LESSON1 = R('Reader', `synthetic guide lesson 1 never kept${LONG}`);
    const OPEN1 = R('Choir', 'synthetic troparion 1 opening');
    const STICHOS1 = P('+ synthetic stichos 1 one. (Refrain)');
    // A lesson: said lines before the title, its answer after it, the lesson
    // in one or more paragraphs (a deacon may read it), a rubric kept apart.
    const n = nat();
    assert.deepEqual(n.sections['First Reading'].map(b => b.keep || b.id),
      ['reading-1-label', 'j-ot-1-title', 'j-ot-1-after-0', 'reading-1-text']);
    assert.equal(n.sections.Gospel.find(b => b.id === 'j-gos-answer-0').speaker, 'choir');
    assert.equal(n.sections.Epistle[n.sections.Epistle.length - 1].speaker, 'priest');
    const long = edited([[LESSON1, LESSON1 + P('synthetic unlabelled paragraph never kept')
      + R('Reader', 'synthetic second paragraph never kept') + LI('synthetic readings rubric')]]);
    assert.ok(long.instructions.some(i => i.text === 'synthetic readings rubric'));
    assert.ok(!/never kept/.test(JSON.stringify(long)));
    assert.ok(edited([[LESSON1, R('Deacon', 'synthetic deacon-read lesson never kept')]]).sections['First Reading']);
    bad([[LESSON1, LESSON1 + R('Deacon', 'Wisdom.')]], /the deacon's line after the lesson of The First Reading/);
    // A troparion: the refrain set in italics is still the refrain; a rubric
    // is kept apart; anyone but the choir, or a verse, stops the run.
    const italic = edited([[REFRAIN(run('synthetic refrain 1 words')), I('(Refrain) synthetic refrain 1 words')]]);
    assert.equal(italic.sections['Troparion with Verses #1'].find(b => b.id === 'j-rg1-refrain').text, 'synthetic refrain 1 words');
    const rubric = edited([[OPEN1, LI('synthetic troparion rubric') + OPEN1]]);
    assert.ok(rubric.instructions.some(i => i.text === 'synthetic troparion rubric'));
    bad([[OPEN1, R('Deacon', 'synthetic stray words') + OPEN1]], /the deacon's line under "TROPARION IN TONE SIX"/);
    bad([[OPEN1, OPEN1 + VERSE(1, 'synthetic stray verse')]], /no reader for a verse line under "TROPARION IN TONE SIX"/);
    bad([[P('synthetic troparion 1 whole'), P('synthetic troparion 1 whole') + P('synthetic second hymn')]],
      /Glory… and the troparion whole \(set 1\)/);
    // The stichoi: a rubric kept apart; a said line, a second set of stichoi,
    // or stichoi before any troparion stop the run.
    const sr = edited([[STICHOS1, LI('synthetic stichoi rubric') + STICHOS1]]);
    assert.ok(sr.instructions.some(i => i.text === 'synthetic stichoi rubric'));
    bad([[STICHOS1, R('Reader', '+ synthetic said stichos') + STICHOS1]], /no reader for a speaker line under "STICHOI FROM PSALM 86/);
    const STICHOI = H('STICHOI FROM PSALM 86 IN TONE SIX');
    bad([[STICHOI, STICHOI + STICHOS1 + STICHOI]], /"STICHOI FROM PSALM 86 IN TONE SIX" not after a troparion/);
    bad([[H('TROPARION IN TONE SIX'), STICHOI + STICHOS1 + H('TROPARION IN TONE SIX')]],
      /"STICHOI FROM PSALM 86 IN TONE SIX" not after a troparion/);
  });

  it('VL-8: the command line writes vesperal-liturgy/<Eve>.json and says what stays the base\'s', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl154-cli-'));
    try {
      // A bilingual file is written as the `bilingual` variant, read once renamed (as for every kind).
      for (const [name, rtf, out, waters] of [['2 Nativity Vesp LIT.rtf', englishNativity(), '2027-12-24.json', false],
        ['Jan 05 Bilingual Vesp LIT.rtf', bilingualTheophany(), '2027-01-05.bilingual.json', true]]) {
        const input = path.join(dir, name);
        fs.writeFileSync(input, rtf);
        const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), input,
          '--out', path.join(dir, 'out'), '--year', '2027', '--no-provenance'], { encoding: 'utf8' });
        assert.equal(r.status, 0, r.stderr);
        assert.ok(fs.existsSync(path.join(dir, 'out', 'antiochian', 'vesperal-liturgy', out)), name);
        assert.equal(r.stdout.includes('not printed'), waters, name);
        if (waters) assert.match(r.stdout, /not printed, the base's stays: The Great Blessing of Waters/);
        assert.match(r.stdout, /Alleluia: the Guide prints the triple Alleluia only/);
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('VL-4b: a lesson that is not the base\'s stops the run', () => {
    const swap = (i, t) => NATIVITY.map((x, k) => (k === i ? t : x));
    assert.throws(() => nat({ year: 2026 }, { readings: swap(1, 'Exodus. (24:2-3)') }), /another book than the base's NUMBERS/);
    assert.throws(() => nat({ year: 2026 }, { readings: swap(3, 'the Prophecy of Isaiah. (12:1-10)') }), /chapter 12, the base chapter 11/);
    assert.throws(() => nat({ year: 2026 }, { readings: NATIVITY.slice(0, 7) }), /the Guide prints 7, the base reads 8/);
    // A troparion set out of its place (after the 4th reading, not the 3rd).
    assert.throws(() => nat({ year: 2026 }, { sets: [4, 6] }), /after reading 4, where the base sings it after reading 3/);
    assert.throws(() => nat({ year: 2026 }, { sets: [3] }), /prints 1 sets, the base sings 2/);
  });

  it('VL-5: the dismissal from "May …"; the feast\'s apolytikion after it', () => {
    const n = applied(nat(), 'nativity').blocks;
    const dis = n.filter(b => b.section === 'Dismissal');
    assert.match(dis[0].text, /^May synthetic feast dismissal/);
    assert.equal(dis[1].id, 'dis-amen');
    assert.equal(nat().dismissalLead.blocks.length, 6);
    const runs = sectionRuns(n);
    assert.deepEqual(runs.slice(-2), ['Dismissal', 'Troparion and Kontakion of the Feast']);
    // The base has the section: replaced in place (the file's placement is not used).
    const { report: nr } = applied(nat(), 'nativity');
    assert.ok(nr.replaced.some(r => r.section === 'Troparion and Kontakion of the Feast'));
    assert.equal(nr.inserted, undefined);
    const feast = n.filter(b => b.section === 'Troparion and Kontakion of the Feast');
    assert.equal(feast[feast.length - 1].text, 'synthetic feast apolytikion words');
    assert.ok(!feast.some(b => b.id === 'feast-kontakion'), 'the Guide prints no kontakion');
    // Theophany: the base has no such section; it is placed after the Dismissal,
    // and the base's Great Blessing of Waters stands where it was.
    const { blocks: t, report } = applied(theo(), 'theophany');
    assert.deepEqual(report.inserted, [{ section: 'Troparion and Kontakion of the Feast', after: 'Dismissal', blocks: 3 }]);
    const truns = sectionRuns(t);
    assert.deepEqual(truns.slice(-2), ['Dismissal', 'Troparion and Kontakion of the Feast']);
    assert.equal(truns[truns.indexOf('Prayer behind the Ambon') + 1], 'The Great Blessing of Waters');
    assert.deepEqual(theo().notPrinted, ['The Great Blessing of Waters']);
    // No apolytikion printed: no section, and the base's stays.
    assert.ok(!('Troparion and Kontakion of the Feast' in nat({ year: 2026 }, { apolytikion: false }).sections));
  });
});

describe('Propers hook: a section printed in separate runs (GL-154)', () => {
  const B = (id, section) => ({ id, section, type: 'prayer', text: id });
  const render = [B('a1', 'A'), B('x1', 'X'), B('b1', 'B'), B('x2', 'X'), B('x3', 'X'), B('c1', 'C')];
  const file = (sections) => ({ jurisdiction: 'test', _source: 'test', sections });
  const swap = (sections) => applyJurisdictionPropers(render, file(sections), { strict: true });
  const t = (bs) => bs.map(b => `${b.section}:${b.text}`);

  it('RUN-1: "<section> #<n>" replaces that run alone, in its place', () => {
    const { blocks, report } = swap({ 'X #2': [{ id: 'n2', type: 'hymn', text: 'new2' }, { keep: 'x3' }] });
    assert.deepEqual(t(blocks), ['A:a1', 'X:x1', 'B:b1', 'X:new2', 'X:x3', 'C:c1']);
    assert.deepEqual(report.replaced, [{ section: 'X #2', before: 2, after: 2 }]);
    // Both runs, each in its place; the second counted on the render as assembled.
    const both = swap({ 'X #1': [], 'X #2': [{ id: 'n2', type: 'hymn', text: 'new2' }] }).blocks;
    assert.deepEqual(t(both), ['A:a1', 'B:b1', 'X:new2', 'C:c1']);
  });

  it('RUN-2: a keep reaches only its own run; a run the render lacks is skipped', () => {
    assert.throws(() => swap({ 'X #2': [{ keep: 'x1' }] }), /keep names no base block: x1/);
    const { blocks, report } = swap({ 'X #3': [{ id: 'n', type: 'hymn', text: 'n' }] });
    assert.deepEqual(t(blocks), t(render));
    assert.deepEqual(report.skipped, ['X #3']);
    // …even when the file places the plain section: a run key never inserts.
    const placedToo = applyJurisdictionPropers(render, { ...file({ 'X #3': [{ id: 'n', type: 'hymn', text: 'n' }] }),
      placement: { section: 'X', after: 'C' } }, { strict: true });
    assert.deepEqual(t(placedToo.blocks), t(render));
    assert.equal(placedToo.report.inserted, undefined);
  });

  it('RUN-3: the plain key keeps its meaning, and a section literally so named wins', () => {
    assert.deepEqual(t(swap({ X: [{ id: 'n', type: 'hymn', text: 'n' }] }).blocks), ['A:a1', 'X:n', 'B:b1', 'C:c1']);
    const literal = [B('h1', 'Hymn #1'), B('x1', 'X')];
    const { blocks } = applyJurisdictionPropers(literal, file({ 'Hymn #1': [{ id: 'n', type: 'hymn', text: 'n' }] }), { strict: true });
    assert.deepEqual(t(blocks), ['Hymn #1:n', 'X:x1']);
  });
});

// ── Served: /api/vesperal-liturgy from the private store ─────────────────────

describe('Antiochian Vesperal Liturgy: served (GL-154)', () => {
  let server, store;
  const EVE = '2027-01-05';   // Tuesday: the Theophany Eve's Vesperal Liturgy
  function get(urlPath) {
    return new Promise((resolve, reject) => {
      http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          let json = null; try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) {}
          resolve({ status: res.statusCode, json });
        });
      }).on('error', reject);
    });
  }
  before(async () => {
    store = fs.mkdtempSync(path.join(os.tmpdir(), 'gl154-'));
    const dir = path.join(store, 'antiochian', 'vesperal-liturgy');
    fs.mkdirSync(dir, { recursive: true });
    // The route reads `<date>.json`: the bilingual fixture, renamed as the English file would be.
    fs.writeFileSync(path.join(dir, `${EVE}.json`), JSON.stringify({ ...theo({ year: 2027 }), variant: null }));
    server = spawn('node', ['server.js'], {
      cwd: ROOT, stdio: 'pipe',
      env: { ...process.env, PORT: String(PORT), JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: 'antiochian' },
    });
    const start = Date.now();
    while (Date.now() - start < 30000) {
      try { const r = await get('/healthz'); if (r.status === 200) return; } catch (_) {}
      await new Promise(r => setTimeout(r, 250));
    }
    throw new Error('server did not start');
  });
  after(() => {
    if (server) server.kill();
    if (store) fs.rmSync(store, { recursive: true, force: true });
  });

  it('VL-6: the Antiochian render carries the file in position; the base and Tyler do not', async () => {
    const a = await get(`/api/vesperal-liturgy?date=${EVE}&translation=antiochian`);
    assert.equal(a.status, 200);
    assert.equal(a.json.vesperalLiturgyKind, 'theophany');
    assert.equal(a.json.jurisdictionPropers && a.json.jurisdictionPropers.applied, true);
    assert.deepEqual(a.json.jurisdictionPropers.missingKeeps, []);
    const runs = sectionRuns(a.json.blocks);
    const t1 = runs.indexOf('Troparion with Verses');
    assert.deepEqual([runs[t1 - 1], runs[t1 + 1]], ['Third Reading', 'Fourth Reading']);
    assert.ok(a.json.blocks.some(b => b.text === 'synthetic troparion 2 whole'));
    assert.deepEqual(runs.slice(-2), ['Dismissal', 'Troparion and Kontakion of the Feast']);
    for (const q of ['', '&translation=st-john-damascus-tyler']) {
      const o = await get(`/api/vesperal-liturgy?date=${EVE}${q}`);
      assert.equal(o.status, 200);
      assert.ok(!JSON.stringify(o.json.blocks).includes('synthetic'), `no Antiochian text for "${q || 'oca'}"`);
      assert.ok(!o.json.jurisdictionPropers);
    }
  });
});
