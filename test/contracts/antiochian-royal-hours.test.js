'use strict';

/**
 * Contract (GL-087): the Antiochian Royal Hours of the Nativity and the
 * Theophany. Rules (projects/antiochian-liturgy/research/other-services.md §9):
 *   1. Forefeast vs Eve: on the Eve itself the Hours read the Paramon's
 *      apolytikion; when the Eve falls on a Saturday or Sunday they move to the
 *      Friday before and read the Forefeast's. The converter keeps ONE, keyed
 *      by the morning they are served.
 *   2. Consecutive form, one dismissal: the First Hour opens with "Blessed is
 *      our God"; Hours 3, 6 and 9 begin at "Come, let us worship" (their
 *      opening is left out) and no Hour has its own dismissal; one dismissal,
 *      after the Typika.
 *   3. Censing: no censing at the First Hour; the great censing at the 3rd,
 *      6th and 9th, before the idiomela (the Guide's own rubric, in place).
 *   4. No Divine Liturgy on that Friday (the catalog: /api/days for antiochian).
 *   5. Readings: the Epistle and Gospel are the KJV's for the printed
 *      reference (GL-152); the prophecy is the base's (orthocal's KJV), kept.
 * Every hymn here is synthetic (test/fixtures/antiochian/royal-hours-files.js):
 * the real texts are licensed and never enter git.
 *
 * Run: npm run test:contracts
 */

const { describe, it } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const { toPropers } = require('../../scripts/antiochian-convert');
const { checkPropers } = require('../../scripts/antiochian-check');
const { applyJurisdictionPropers } = require('../../server-lib/overlays/jurisdiction-propers');
const assembleRoyalHours = require('../../assemblers/royal-hours');
const { versesOf, parseRef } = require('../../scripts/lib/kjv');
const { englishNativity, bilingualTheophany, variantOf, LONG } = require('../fixtures/antiochian/royal-hours-files');
const { guideReadingParagraphs } = require('../../scripts/antiochian/corpus-run');
const { readRtf } = require('../../scripts/lib/rtf-paragraphs');
const NAT_FIXED = require('../../fixed-texts/royal-hours-nativity-fixed.json');

const kjv = (book, ref) => versesOf(parseRef(ref, book)).map(v => v.text).join('\n\n');
const HOURS = ['First Hour', 'Third Hour', 'Sixth Hour', 'Ninth Hour'];
const EN = '1 Nativity Royal Hours BOTH.rtf';
const BI = 'Jan 05 Bilingual Royal HOURS.rtf';
const nat = (opts) => toPropers(englishNativity(), EN, opts);
const theo = (opts) => toPropers(bilingualTheophany(), BI, opts);
const texts = (bs) => bs.map(b => b.text || `keep ${b.keep}`);
/** Section names in render order, consecutive runs collapsed. */
const sectionRuns = (bs) => bs.reduce((a, b) => (a[a.length - 1] === b.section ? a : [...a, b.section]), []);

describe('Antiochian Royal Hours: the converter (GL-087)', () => {
  it('RH-1: the file is keyed by the morning served; the Eve reads the Paramon, the moved Friday the Forefeast', () => {
    const cases = [
      [nat({ year: 2026 }), '2026-12-24', 'paramon'],    // Thursday Eve
      [nat({ year: 2027 }), '2027-12-24', 'paramon'],    // a FRIDAY Eve: not moved, so not the Forefeast
      [nat({ year: 2022 }), '2022-12-23', 'forefeast'],  // Saturday Eve → Friday 23
      [nat({ year: 2028 }), '2028-12-22', 'forefeast'],  // Sunday Eve → Friday 22
      [nat({ date: '2023-12-22' }), '2023-12-22', 'forefeast'],
      [theo({ year: 2027 }), '2027-01-05', 'paramon'],
      [theo({ year: 2030 }), '2030-01-04', 'forefeast'], // Saturday Eve → Friday 4
      [theo({ year: 2025 }), '2025-01-03', 'forefeast'], // Sunday Eve → Friday 3 (THEO25)
    ];
    for (const [f, date, read] of cases) {
      assert.deepEqual([f.service, f.date, f.apolytikion.read], ['royal-hours', date, read], date);
      assert.deepEqual(checkPropers(f).errors, [], `${date}: the propers check`);
      assert.deepEqual(checkPropers(f).uncovered, [], `${date}: no variable section left OCA`);
      for (let h = 0; h < 4; h++) {
        const trop = f.sections[`${HOURS[h]} — Troparia`];
        const apo = trop.find(b => b.id.endsWith('-apolytikion'));
        const other = read === 'paramon' ? 'forefeast' : 'paramon';
        assert.equal(apo.text, `synthetic ${read} apolytikion ${h}`, `${date} ${HOURS[h]}`);
        assert.equal(apo.variant, read);
        assert.match(apo.label, read === 'paramon' ? /Paramon/ : /Forefeast/);
        assert.ok(!JSON.stringify(f.sections).includes(`synthetic ${other} apolytikion`), `${date}: the other apolytikion is read nowhere`);
        // Position: after the Glory/Alleluia, before the Theotokion, which ends the section.
        const at = trop.indexOf(apo);
        assert.ok(at > 0 && trop[at + 1].type === 'doxology' && trop[at + 2].role === 'theotokion' && at + 3 === trop.length);
      }
    }
    assert.equal(theo({ year: 2027 }).variant, 'bilingual', 'a bilingual file is a variant, read only once renamed');
  });

  it('RH-1b: a date that is not a day of those Hours, a missing year, Great Friday and the wrong feast are refused', () => {
    assert.throws(() => nat({ date: '2022-12-24' }), /not a day of the Royal Hours of the Nativity/, 'a Saturday Eve is not served');
    assert.throws(() => nat({ date: '2026-12-23' }), /not a day of the Royal Hours/, 'nor a weekday that is not the Eve');
    assert.throws(() => nat({ date: '2027-01-05' }), /not a day of the Royal Hours of the Nativity/);
    assert.throws(() => nat({}), /carries no year/);
    assert.throws(() => toPropers(englishNativity(), 'Holy Friday Bilingual Royal HOURS.rtf', { year: 2027 }), /Great Friday/);
    assert.throws(() => toPropers(bilingualTheophany(), 'Dec 24 Bilingual Royal HOURS.rtf', { year: 2027 }), /of the theophany/);
  });

  it('RH-2: consecutive form — one opening blessing, Hours 3/6/9 begin at "Come, let us worship", no Hour has its own dismissal', () => {
    for (const f of [nat({ year: 2022 }), theo({ year: 2027 })]) {
      const all = Object.values(f.sections).flat();
      assert.equal(all.filter(b => /^Blessed is our God/.test(b.text || '')).length, 1, 'one "Blessed is our God"');
      assert.match(f.sections['Opening Prayers'][0].text, /^Blessed is our God/, 'it opens the service');
      assert.match(f.sections['Opening Prayers'].at(-1).text, /^Come, let us worship, synthetic hour 0 two/);
      for (let h = 1; h < 4; h++) {
        const ps = f.sections[`${HOURS[h]} — Psalms`];
        assert.deepEqual(texts(ps.slice(0, 2)), [`Come, let us worship, synthetic hour ${h} one.`, `Come, let us worship, synthetic hour ${h} two.`]);
        assert.equal(ps[2].text, `Psalm ${ps[3].id.replace(/^.*-ps/, '')}`, 'then the first psalm');
      }
      assert.ok(!all.some(b => /Synthetic dismissal of hour/.test(b.text || '')), 'no Hour\'s own dismissal');
      assert.equal(all.filter(b => /Synthetic trisagion prayers words/.test(b.text || '')).length, 1, 'the opening prayers once');
      assert.equal(f.consecutive, true);
    }
    assert.deepEqual(nat({ year: 2022 }).omitted, { hourDismissals: 3, hourOpenings: 3, variantRubrics: 0 });
    assert.deepEqual(theo({ year: 2027 }).omitted, { hourDismissals: 0, hourOpenings: 0, variantRubrics: 8 },
      'the bilingual edition prints neither, and its "On January 5, read the following" rubrics are dropped');
  });

  it('RH-3: no censing at the First Hour; the great censing at the 3rd, 6th and 9th, before the first idiomelon', () => {
    for (const f of [nat({ year: 2026 }), theo({ year: 2030 })]) {
      const censing = Object.entries(f.sections).flatMap(([s, bs]) => bs.filter(b => b.type === 'rubric' && /censing/i.test(b.text)).map(b => [s, b]));
      assert.deepEqual(censing.map(([s]) => s), ['Third Hour — Stichera', 'Sixth Hour — Stichera', 'Ninth Hour — Stichera']);
      for (const [s, b] of censing) {
        const sti = f.sections[s];
        assert.ok(sti.indexOf(b) < sti.findIndex(x => x.type === 'hymn'), `${s}: the censing comes before the idiomela`);
      }
      assert.match(f.sections['First Hour — Stichera'][0].text, /chanted slowly/, 'the First Hour: only "chanted slowly"');
    }
  });

  it('RH-4: the idiomela in order, each in its tone, with its verse or Glory before it', () => {
    const f = nat({ year: 2026 });
    for (let h = 0; h < 4; h++) {
      const sti = f.sections[`${HOURS[h]} — Stichera`];
      const hymns = sti.filter(b => b.type === 'hymn');
      assert.deepEqual(hymns.map(b => b.tone), [8, 3, 6]);
      assert.deepEqual(hymns.map(b => b.text.split('\n')[0]), [1, 2, 3].map(k => `synthetic idiomelon ${h} ${['one', 'two', 'three'][k - 1]}`));
      assert.equal(sti[sti.indexOf(hymns[1]) - 1].type, 'verse');
      assert.equal(sti[sti.indexOf(hymns[2]) - 1].type, 'doxology');
    }
    // The Sixth Hour's first tone is printed in its heading (as the Theophany First Hour's is).
    assert.equal(f.sections['Sixth Hour — Stichera'].find(b => b.type === 'hymn').tone, 8);
    const ninth = f.sections['Ninth Hour — Stichera'];
    const last = ninth.filter(b => b.type === 'hymn').at(-1);
    assert.equal(last.text, 'synthetic idiomelon 3 three\n+ synthetic phrase two\n+ synthetic phrase three', 'printed phrase by phrase: one hymn');
    const centre = ninth.findIndex(b => b.type === 'rubric' && /center/.test(b.text));
    assert.ok(centre > ninth.indexOf(ninth.filter(b => b.type === 'hymn')[1]) && centre < ninth.indexOf(last),
      'the "from the center" rubric before the last idiomelon');
    const t = theo({ year: 2027 });
    assert.deepEqual(t.sections['First Hour — Stichera'].filter(b => b.type === 'hymn').map(b => b.tone), [8, 8, 8], 'one heading, three idiomela');
    assert.deepEqual(t.sections['Third Hour — Stichera'].filter(b => b.type === 'hymn').map(b => b.tone), [8, 4, 5], 'a heading per idiomelon');
  });

  it('RH-5: Epistle and Gospel in the KJV by the printed reference; the prophecy is the base\'s; the Guide\'s words in none', () => {
    const f = nat({ year: 2026 });
    const json = JSON.stringify(f);
    assert.ok(!/never kept/.test(json), 'no Guide reading text anywhere in the file');
    const rd = f.sections['First Hour — Readings'];
    assert.deepEqual(rd.filter(b => b.keep).map(b => b.keep), ['fi-proph-intro', 'fi-prophecy']);
    assert.equal(rd.find(b => b.id === 'j-fi-ep-text').text, kjv('HEB', '1:1-12'));
    assert.equal(rd.find(b => b.id === 'j-fi-gos-text').text, kjv('MAT', '1:18-25'));
    assert.equal(rd.find(b => b.id === 'j-fi-gos-text').label, 'King James Version');
    // Position: Wisdom, (base) announcement, Let us attend, (base) prophecy, then the Epistle, then the Gospel.
    assert.deepEqual(texts(rd.slice(0, 4)), ['Wisdom.', 'keep fi-proph-intro', 'Let us attend.', 'keep fi-prophecy']);
    assert.ok(rd.findIndex(b => b.id === 'j-fi-ep-text') < rd.findIndex(b => b.id === 'j-fi-gos-title'));
    const gos = rd.slice(rd.findIndex(b => b.id === 'j-fi-gos-ref'));
    assert.deepEqual(texts(gos), ['1:18-25', 'The reading from the holy Gospel according to Saint Matthew',
      'Glory to Thee, O Lord, glory to Thee.', 'Let us attend.', kjv('MAT', '1:18-25'), 'Glory to Thee, O Lord, glory to Thee.'],
      'the answers before the text and after it, in place');
    assert.deepEqual(texts(rd.slice(rd.findIndex(b => b.id === 'j-fi-gos-ref') - 2, rd.findIndex(b => b.id === 'j-fi-gos-ref'))),
      ['Wisdom. Stand upright, synthetic.', 'And to thy spirit.']);
    assert.deepEqual(f.scripture.readings.map(r => `${r.book} ${r.ref}`), ['HEB 1:1-12', 'MAT 1:18-25', 'GAL 3:23-29', 'LUK 2:1-20',
      'HEB 1:10-2:3', 'MAT 2:1-12', 'HEB 2:11-18', 'MAT 2:13-23']);
    const baruch = f.scripture.keptBase.find(r => r.book === 'Baruch');
    assert.deepEqual([baruch.guideRef, baruch.ref, !!baruch.note], ['3:36-4:4', NAT_FIXED.hours.third.prophecy.pericope, true]);
    const t = theo({ year: 2027 });
    assert.equal(t.sections['Ninth Hour — Readings'].find(b => b.id === 'j-ni-gos-text').text, kjv('LUK', '3:1-18'),
      'the Guide\'s own Gospel reference, not the base\'s');
    assert.ok(!/never kept/.test(JSON.stringify(t)));
  });

  it('RH-5b: the prokeimenon is the reader\'s unlabelled line before "Wisdom", split into refrain and verse', () => {
    const p = nat({ year: 2026 }).sections['Sixth Hour — Prokeimenon'];
    assert.deepEqual(texts(p), ['Let us attend.', 'Synthetic prokeimenon refrain 2.', 'Synthetic prokeimenon verse 2.']);
    assert.deepEqual(p.map(b => b.type), ['prayer', 'hymn', 'verse']);
  });

  it('RH-6: Closing holds the verses after the Gospel through the exclamation; Kontakion the kontakion and all after it', () => {
    const f = nat({ year: 2026 });
    const close = f.sections['Third Hour — Closing'];
    assert.deepEqual(texts(close), [`synthetic verses after the gospel 1${LONG}`,
      'Synthetic trisagion after the gospel.', 'Synthetic glory after the trisagion.', 'Synthetic exclamation.', 'Amen.']);
    // A speaker carries to the unlabelled lines after it; the people's lines are responses.
    assert.deepEqual(close.map(b => b.speaker), ['reader', 'people', 'people', 'priest', 'reader']);
    assert.deepEqual(close.map(b => b.type), ['prayer', 'response', 'response', 'prayer', 'prayer']);
    assert.deepEqual(texts(f.sections['Third Hour — Kontakion']), ['synthetic kontakion 1', 'Lord, have mercy. (forty times)',
      'synthetic prayer of the hour 1']);
    assert.equal(f.sections['Third Hour — Kontakion'][0].type, 'hymn');
    const t = theo({ year: 2027 });
    assert.deepEqual(texts(t.sections['Ninth Hour — Kontakion']).slice(2), ['Prayer of the Ninth Hour By St. Synthetic',
      'synthetic prayer of the hour 3', 'Amen.']);
    assert.ok(t.instructions.some(i => /offered separately/.test(i.text)), 'the NOTE is an instruction, not a block');
    assert.deepEqual(t.sections['Third Hour — Closing'].map(b => [b.speaker, b.type]).at(-1), ['choir', 'response'], 'the choir answers');
  });

  it('RH-7: one dismissal after the Typika, with the weekday\'s clause and the patron as a slot', () => {
    const fri = nat({ year: 2022 }).sections.Dismissal;   // Friday 2022-12-23
    const may = fri.find(b => /^May Christ/.test(b.text));
    assert.equal(may.text, 'May Christ our true God, synthetic intercessions of His Mother; synthetic cross clause; '
      + 'at the supplication of Saint N., (patron saint of the church); of all the synthetic saints.');
    assert.deepEqual(may.slots, [{ name: 'patron', text: 'of Saint N., (patron saint of the church);' }], 'a plain-type placeholder is a slot too');
    assert.equal(fri.at(-1).text, 'Amen.');
    const tue = theo({ year: 2027 }).sections.Dismissal;  // Tuesday 2027-01-05
    const may2 = tue.find(b => /^May Christ/.test(b.text));
    assert.match(may2.text, /Mother; synthetic tuesday clause; at the supplication of Saint N\./);
    assert.deepEqual(may2.slots, [{ name: 'patron', text: 'of Saint N., the synthetic patron of this community;' }]);
    assert.ok(!tue.some(b => /prepared by nobody/.test(b.text)), 'the credits after the Amen are not the dismissal');
    assert.ok(!tue.some(b => /monday|thursday/.test(b.text)), 'the other weekdays\' clauses are read nowhere');
  });

  it('RH-7b: the Typika in printed order, each part under its heading; the bilingual edition\'s bold headings too', () => {
    for (const f of [nat({ year: 2026 }), theo({ year: 2027 })]) {
      const typ = f.sections.Typika;
      assert.deepEqual(typ.filter(b => b.type === 'rubric').map(b => b.text), ['Psalm 102', 'Psalm 145', 'The Hymn of Justininan',
        'The Beatitudes (Plain Reading)', 'Typika Stichoi (Plain Reading)', 'The Creed', "The Lord's Prayer",
        f.feast === 'nativity' ? 'Kontakion of the Synthetic Forefeast' : 'Kontakion of the Forefeast of the Synthetic Feast', 'Psalm 33']);
      const after = (heading) => typ.slice(typ.findIndex(b => b.text === heading) + 1);
      // Psalm 145: its "Glory" first, then the psalm.
      assert.deepEqual(after('Psalm 145').slice(0, 2).map(b => [b.type, b.text]),
        [['doxology', 'Glory to the Father, synthetic.'], ['prayer', 'synthetic psalm 145 words']]);
      // The Beatitudes: "+" lines are verses, the mark dropped.
      assert.deepEqual(after('The Beatitudes (Plain Reading)').slice(0, 2).map(b => [b.type, b.text]),
        [['verse', 'synthetic beatitude one'], ['verse', 'synthetic beatitude two']]);
      assert.deepEqual(after('Typika Stichoi (Plain Reading)').slice(0, 3).map(b => b.type), ['prayer', 'verse', 'prayer']);
      const kon = typ.find(b => b.id.endsWith('-kontakion'));
      assert.deepEqual([kon.type, kon.text, kon.read], ['hymn', 'synthetic typika kontakion', true]);
      assert.equal(typ[typ.indexOf(kon) + 1].text, 'Lord, have mercy. (forty times)');
      // A psalm in two paragraphs is one block, as the base reads a psalm.
      assert.deepEqual(after('Psalm 33').map(b => [b.id.replace(/^j-typ-\d+-/, ''), b.text]),
        [['psalm', 'synthetic psalm 33 words\nsynthetic psalm 33 second paragraph']]);
    }
  });

  it('RH-7c: what is not text stays out of the sections: the title rule, the variant rubrics, the notices, the input record', () => {
    const f = nat({ year: 2026 });
    assert.deepEqual(f.instructions.map(i => i.after), ['title'], 'the rule under the title is an instruction');
    assert.ok(!f.header.some(h => /synthetic rule/.test(h)), 'not a header line');
    assert.deepEqual(f.header, ['Great (Royal) Hours of the Synthetic Nativity']);
    assert.equal(f._notice, 'Portions of the synthetic texts come from nobody.\nPortions of the texts are Copyright of nobody; used with permission.');
    assert.ok(!JSON.stringify(f.sections).includes('Portions of'), 'a notice is never a block');
    assert.equal(f._input, null);
    assert.equal(f.variant, null, 'the English edition is the file of the day');
    const rec = { file: 'x', sha256: 'y', etag: 'e', lastModified: 'l' };
    assert.deepEqual(nat({ year: 2026, input: rec })._input, rec);
    const t = theo({ year: 2027 });
    assert.ok(t.instructions.some(i => i.after === 'APOLYTIKION OF THE FOREFEAST' && /January 5, read/.test(i.text)),
      'a variant rubric is recorded under the part it follows');
    assert.ok(t._notice.startsWith('These synthetic texts were prepared by nobody.'));
  });

  it('RH-8: an unknown heading, an Hour out of order, a missing apolytikion or another book of prophecy stop the run', () => {
    const conv = (build) => toPropers(build(), EN, { year: 2026 });
    assert.throws(() => conv(variantOf(englishNativity, 'THE EPISTLE', 'THE SYNTHETIC SURPRISE')), /unknown heading "THE SYNTHETIC SURPRISE"/);
    assert.throws(() => conv(variantOf(englishNativity, 'THE THIRD GREAT', 'THE SIXTH GREAT')), /out of order/);
    assert.throws(() => conv(variantOf(englishNativity, 'APOLYTIKION OF THE PARAMON (EVE)', 'APOLYTIKION OF THE FOREFEAST')), /missing: the apolytikion of the Paramon/);
    assert.throws(() => conv(variantOf(englishNativity, 'prophecy of Micah', 'prophecy of Jonah')), /the Guide reads JONAH, the base MICAH/);
  });

  it('RH-8b: the other shapes it refuses: a malformed date, the Typika early, a Liturgy part in an Hour or the Typika, a title with no reference', () => {
    const conv = (build) => toPropers(build(), EN, { year: 2026 });
    assert.throws(() => nat({ date: '2026-12-24x' }), /--date must be YYYY-MM-DD/);
    assert.throws(() => conv(variantOf(englishNativity, 'THE NINTH GREAT (ROYAL) HOUR OF THE NATIVITY', 'THE TYPIKA SERVICE')),
      /before the Ninth Hour/);
    assert.throws(() => conv(variantOf(englishNativity, 'THE CREED', 'THE EPISTLE')), /"THE EPISTLE" in the Typika: this shape is not built/);
    assert.throws(() => conv(variantOf(englishNativity, 'THEOTOKION FOR THE FIRST HOUR', 'THE CREED')), /"THE CREED" inside an Hour/);
    assert.throws(() => conv(variantOf(englishNativity, 'Hebrews. (1:1-12)', 'Hebrews.')), /the Epistle at the First Hour: no \(reference\) in its title/);
    assert.throws(() => conv(variantOf(englishNativity, 'THE THIRD GREAT (ROYAL) HOUR OF THE NATIVITY', 'THE THIRD GREAT (ROYAL) HOUR OF THE THEOPHANY')),
      /named for the nativity, its Hours are of the theophany/);
    assert.throws(() => conv(variantOf(englishNativity, 'In Tone Three', 'In Tone Nine')), /a tone the converter cannot read \("IN TONE NINE"\)/);
  });

  it('RH-8c: the command line writes royal-hours/<date>.json outside the checkout and says which apolytikion and what it left out', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl087-out-'));
    try {
      const src = path.join(dir, EN);
      fs.writeFileSync(src, englishNativity(), 'latin1');
      const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), src, '--year', '2022',
        '--out', path.join(dir, 'out'), '--no-provenance'], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      const file = path.join(dir, 'out', 'antiochian', 'royal-hours', '2022-12-23.json');
      assert.ok(fs.existsSync(file));
      assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).apolytikion.read, 'forefeast');
      assert.match(r.stdout, /apolytikion of the forefeast: the Eve \(2022-12-24\) falls on a saturday/);
      assert.match(r.stdout, /consecutive form: left out 3 Hours' dismissals, 3 Hours' openings/);
      assert.ok(!/synthetic/.test(r.stdout), 'no text printed');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('RH-9: on the base render the file replaces every section in place: none skipped, no kept block lost, one dismissal last', () => {
    for (const [f, fixed] of [[nat({ year: 2022 }), NAT_FIXED], [theo({ year: 2027 }), require('../../fixed-texts/royal-hours-theophany-fixed.json')]]) {
      const base = assembleRoyalHours(fixed, {});
      const { blocks, report } = applyJurisdictionPropers(base, f, { strict: true });
      assert.deepEqual(report.skipped, []);
      assert.deepEqual(report.missingKeeps, []);
      const runs = sectionRuns(blocks);
      // The base's split "— Closing" runs once, before its Kontakion; the sections keep the base's order.
      assert.deepEqual(runs, sectionRuns(base).filter((s, i, all) => all.indexOf(s) === i));
      for (const h of HOURS) assert.equal(runs.indexOf(`${h} — Closing`) + 1, runs.indexOf(`${h} — Kontakion`));
      assert.deepEqual(runs.slice(-2), ['Typika', 'Dismissal']);
      // Only the prophecies are the base's.
      const own = blocks.filter(b => b.source !== 'antiochian-propers').map(b => b.id);
      assert.deepEqual(own, ['fi', 'th', 'si', 'ni'].flatMap(p => [`${p}-proph-intro`, `${p}-prophecy`]));
    }
  });

  it('RH-12: corpus-run\'s leak finder ends the Gospel at the reader\'s "Glory to Thee": the verses after it are the Hour\'s, not the reading', () => {
    const { readings, others } = guideReadingParagraphs(Buffer.from(englishNativity(), 'latin1'), readRtf);
    for (let h = 0; h < 4; h++) {
      assert.ok(readings.some(t => t.startsWith(`synthetic guide gospel words ${h} never kept`)), `the Gospel of hour ${h} is a reading`);
      assert.ok(!readings.some(t => t.startsWith(`synthetic verses after the gospel ${h}`)), `the verses after it are not (hour ${h})`);
      assert.ok(others.some(t => t.startsWith(`synthetic verses after the gospel ${h}`)));
    }
  });

  it('RH-13: corpus-run reads Royal Hours files as the HOURS kind, runs the leak check on them, and prints counts only', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl087-corpus-'));
    try {
      fs.mkdirSync(path.join(dir, '2026'));
      fs.writeFileSync(path.join(dir, '2026', EN), englishNativity(), 'latin1');
      fs.writeFileSync(path.join(dir, '2026', BI), bilingualTheophany(), 'latin1');
      const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian', 'corpus-run.js'), '--dir', dir, '--kind', 'HOURS'],
        { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /- HOURS: 2\/2 converted and checked \(bilingual 1\/1, english 1\/1\)/);
      assert.match(r.stdout, /- scripture \(GL-152\): 0\/2 converted READ\/ORTHROS\/HOURS files hold the Guide's reading text \(0 8-word runs; 4 Guide reading paragraphs found in 1 files\)/);
      assert.ok(!/synthetic/.test(r.stdout), 'no text printed');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
