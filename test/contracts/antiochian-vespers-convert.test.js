'use strict';

// Contract (GL-074): the Guide converter reads the Vespers (VESP) and Litia/
// Artoklasia (LITART, LITIA) files: each part lands in its section, in
// printed order, verses counted as the inventory says, and an unknown
// heading or an uncounted verse still stops the run. One synthetic fixture
// per variant in projects/antiochian-liturgy/research/guide-inventory.md
// (A.3, C.2-C.5) and research/other-services.md (1-2): Saturday Great
// Vespers, a Sunday-evening feast eve with Old Testament readings, Wednesday
// Daily Vespers, Lenten Sunday Vespers, a Soul Saturday eve, LITART and a
// bilingual LITIA. Every word in the fixtures is made up (the real texts are
// licensed and never enter git).

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { toPropers, nameInfo, dateFor } = require('../../scripts/antiochian-convert');
const { classifyVespers, BASE_DISMISSAL_LEAD } = require('../../scripts/lib/antiochian-vespers');
const { checkPropers } = require('../../scripts/antiochian-check');
const { applyJurisdictionPropers } = require('../../server-lib/overlays/jurisdiction-propers');
const { PROPERS_NAMES } = require('../../server-lib/search/service-catalog');
const { run, para, H, C, P, I, SPK, VERSE, SUB } = require('../fixtures/antiochian/read-files');
const {
  SOURCE, saturdayGreat, feastEve, dailyWednesday, lentenSunday, soulSaturdayEve, litart, bilingualLitia,
} = require('../fixtures/antiochian/vesp-files');

const texts = (entries) => entries.map(e => e.text || `keep ${e.keep || e.keepPrefix}`);
const convert = (rtf, name, opts = {}) => toPropers(rtf, name, opts);
const SHAPES = () => [
  ['Saturday Great Vespers', convert(saturdayGreat(), 'Jan 09 1999 VESP.rtf')],
  ['feast eve, Sunday evening', convert(feastEve(), 'Oct 24 1999 VESP.rtf')],
  ['Wednesday Daily Vespers', convert(dailyWednesday(), 'Jan 13 1999 VESP.rtf')],
  ['Lenten Sunday Vespers', convert(lentenSunday(), 'Mar 14 1999 VESP.rtf')],
  ['Soul Saturday eve', convert(soulSaturdayEve(), 'Feb 12 1999 VESP.rtf')],
  ['LITART', convert(litart(), 'Jan 09 1999 LITART.rtf')],
  ['bilingual LITIA', convert(bilingualLitia(), 'Oct 12 Bilingual LITIA.rtf', { year: 1999 })],
];

// ── Each variant, by position ─────────────────────────────────────────────────

test('Saturday Great Vespers: Lord I have cried counts 10→1 by source, Glory and dogmatikon after it, in printed order', () => {
  const f = convert(saturdayGreat(), 'Jan 09 1999 VESP.rtf');
  assert.strictEqual(f.service, 'vespers');
  assert.strictEqual(f.date, '1999-01-09', 'the civil evening, from the file name');
  assert.strictEqual(f.servedFor, '1999-01-10');
  assert.strictEqual(f.headerDate, '1999-01-10');
  assert.strictEqual(f.servedEvening, true);
  assert.strictEqual(f.vespers, 'great');
  assert.strictEqual(f.tone, 6);
  assert.strictEqual(f.title, 'Synthetic Sunday after Nothing');
  assert.deepStrictEqual(f.commemorations, ['Synthetic commemoration']);
  const lic = f.sections['Lord, I Have Cried'];
  assert.deepStrictEqual(texts(lic), [
    '"Lord, I Have Cried", Tone 6:', 'keep lic-refrain', 'keep ps140', 'keep ps141',
    'resurrection verse 10 words', 'resurrection sticheron 10', 'resurrection verse 9 words', 'resurrection sticheron 9',
    'resurrection verse 8 words', 'resurrection sticheron 8', 'resurrection verse 7 words', 'resurrection sticheron 7',
    'saint verse 6 words', 'saint sticheron 6', 'saint verse 5 words',
    'saint verse 4 words', 'saint sticheron 4', 'saint verse 3 words', 'saint sticheron 3',
    'saint verse 2 words', 'saint sticheron 2', 'saint verse 1 words', 'saint sticheron 1',
    'Doxasticon for St. Nobody, Tone 2:', 'Glory placeholder.', 'lic doxastikon words',
    'Theotokion from the Octoechos, Tone 6:', 'Both now placeholder.', 'dogmatikon words']);
  const verses = lic.filter(b => b.type === 'verse');
  assert.deepStrictEqual(verses.map(v => v.n), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.ok(verses.every(v => v.speaker === 'reader'));
  const st = (t) => lic.find(b => b.text === t);
  assert.strictEqual(st('resurrection sticheron 10').label, 'For the Resurrection from the Octoechos in Tone Six');
  assert.strictEqual(st('resurrection sticheron 10').tone, 6);
  assert.strictEqual(st('resurrection sticheron 10').melody, undefined);
  assert.deepStrictEqual([st('saint sticheron 6').label, st('saint sticheron 6').tone, st('saint sticheron 6').melody, st('saint sticheron 6').repeat],
    ['For St. Nobody in Tone Eight', 8, 'saint melody words', 'twice'], 'the label line carries its melody; (twice) sings verse 5');
  assert.strictEqual(st('lic doxastikon words').role, 'doxastikon');
  assert.strictEqual(st('lic doxastikon words').tone, 2);
  assert.strictEqual(st('dogmatikon words').role, 'theotokion');
  assert.ok(!lic.some(b => /lord i have cried words|psalm one-forty/.test(b.text || '')), 'the printed psalms are not sung twice');
  assert.deepStrictEqual(texts(f.fixed.lordICallPsalms.blocks), ['lord i have cried words', 'psalm one-forty words']);
});

test('Saturday Great Vespers: prokeimenon with its (Refrain)s, Aposticha 1→3, troparia, dismissal, fixed parts unplaced', () => {
  const f = convert(saturdayGreat(), 'Jan 09 1999 VESP.rtf');
  assert.deepStrictEqual(texts(f.sections['Evening Prokeimenon']), [
    'keep prok-intro', 'keep prok-response', 'Saturday Prokeimenon, Tone 6:',
    'saturday refrain words', 'first prokeimenon verse', 'saturday refrain words', 'second prokeimenon verse',
    'saturday refrain words', 'third prokeimenon verse', 'saturday refrain words']);
  assert.strictEqual(f.sections['Evening Prokeimenon'][3].repeat, 'thrice');
  assert.deepStrictEqual(f.sections['Evening Prokeimenon'].filter(b => b.type === 'verse').map(b => b.n), [1, 2, 3]);
  assert.deepStrictEqual(texts(f.sections.Aposticha), [
    'Aposticha for the Resurrection, Tone 6:', 'aposticha sticheron 0',
    'aposticha verse 1 words', 'aposticha sticheron 1', 'aposticha verse 2 words', 'aposticha sticheron 2',
    'aposticha verse 3 words', 'aposticha sticheron 3',
    'Doxasticon for St. Nobody, Tone 8:', 'Glory placeholder.', 'aposticha doxastikon words',
    'Theotokion, Tone 8:', 'Both now placeholder.', 'aposticha theotokion words']);
  assert.deepStrictEqual(texts(f.sections.Troparia), [
    'Resurrectional Apolytikion, Tone 6:', 'resurrection apolytikion words',
    'Apolytikion of St. Nobody, Tone 4:', 'Glory placeholder.', 'saint apolytikion words',
    'Theotokion from the Horologion, Tone 4:', 'Both now placeholder.', 'horologion theotokion words']);
  assert.deepStrictEqual(f.sections.Troparia.filter(b => b.type === 'hymn').map(b => b.role), ['resurrection', 'proper', 'theotokion']);
  // The base sings the opening exchange; the Dismissal proper is the Guide's.
  assert.deepStrictEqual(texts(f.sections.Dismissal), [...BASE_DISMISSAL_LEAD.map(k => `keep ${k}`),
    'May omicron, by the prayers of (patron saint of the church) and lambda.', 'Amen.']);
  assert.deepStrictEqual(f.sections.Dismissal[8].slots, [{ name: 'patron', text: '(patron saint of the church)' }]);
  assert.strictEqual(f.patron.dismissal, true);
  assert.deepStrictEqual(texts(f.dismissalLead.blocks), ['lead wisdom words', 'lead answer words', 'lead blessing words']);
  assert.strictEqual(f.dismissalLead.placed, false);
  assert.deepStrictEqual(Object.keys(f.fixed), ['psalm103', 'greatLitany', 'phosHilaron', 'ferventLitany',
    'eveningPrayer', 'supplicationLitany', 'peace', 'nuncDimittis', 'trisagionPrayers', 'lordICallPsalms']);
  assert.ok(Object.values(f.fixed).every(x => x.placed === false));
  assert.deepStrictEqual(Object.keys(f.sections), ['Lord, I Have Cried', 'Evening Prokeimenon', 'Aposticha', 'Troparia', 'Dismissal'],
    'fixed parts take no section (GL-077 owns fixed text)');
  assert.deepStrictEqual(f.litiaPointer, { after: 'THE PEACE', before: 'Aposticha' });
  const sung = JSON.stringify(f.sections);
  assert.ok(!/kathisma is not read|entrance is made|Litia|Footer|Copyright/.test(sung), 'rubrics, the footer and the notice are not sung');
  assert.match(f._notice, /^Portions of/);
});

test('feast eve on a Sunday evening: eight stichera, one Glory/Both-now paragraph, three Old Testament readings by position', () => {
  const f = convert(feastEve(), 'Oct 24 1999 VESP.rtf');
  assert.strictEqual(f.date, '1999-10-24');
  assert.strictEqual(f.servedFor, '1999-10-25');
  assert.deepStrictEqual(f.sections['Lord, I Have Cried'].filter(b => b.type === 'verse').map(b => b.n), [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepStrictEqual(texts(f.sections['Lord, I Have Cried'].slice(-3)),
    ['Doxasticon for the Synthetic Feast, Tone 6:', 'Glory placeholder. Both now placeholder.', 'feast lic doxastikon words']);
  assert.deepStrictEqual(texts(f.sections['Old Testament Readings']), [
    'keep ot-1-wisdom', 'The reading from Nobody.', 'keep ot-1-attend', '1:1-3', 'first reading body\nfirst reading body more',
    'wisdom words', 'The reading from Somebody.', 'attend words', '2:4', 'second reading body',
    'keep ot-3-wisdom', 'The reading from the Prophecy of Nobody', 'keep ot-3-attend', '3:4-5', 'third reading body']);
  const ot = f.sections['Old Testament Readings'];
  assert.deepStrictEqual(ot.filter(b => /title$/.test(b.id || '')).map(b => b.label),
    ['The First Reading', 'The Second Reading', 'The Third Reading']);
  assert.ok(ot.filter(e => e.keep).every(e => e.optional), 'the base prints its own Wisdom/attend only on some evenings');
  assert.deepStrictEqual(ot.filter(b => b.speaker === 'deacon').map(b => b.id), ['j-ot-2-before-0', 'j-ot-2-after-0'],
    'a printed deacon line replaces the base one, in its place');
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Apolytikion of the Synthetic Feast, Tone 3:', 'feast apolytikion words']);
  assert.strictEqual(f.sections.Troparia[1].repeat, 'thrice');
  assert.strictEqual(f.litiaPointer, null);
  assert.strictEqual(f.dismissalLead, null);
});

test('Wednesday Daily Vespers: six stichera with an unprinted verse sung to a (twice), unnumbered Aposticha verses, fervent litany after the troparia', () => {
  const f = convert(dailyWednesday(), 'Jan 13 1999 VESP.rtf');
  assert.strictEqual(f.vespers, 'daily');
  assert.strictEqual(f.servedFor, '1999-01-14');
  assert.deepStrictEqual(f.sections['Lord, I Have Cried'].filter(b => b.type === 'verse').map(b => b.n), [6, 4, 3, 2, 1]);
  assert.deepStrictEqual(texts(f.sections.Aposticha), [
    'Aposticha from the Octoechos, Tone 4:', 'weekday aposticha 0', 'weekday stichos one', 'weekday aposticha 1',
    'weekday stichos two', 'weekday aposticha 2', 'Doxasticon for St. Weekday, Tone 2:', 'Glory placeholder.',
    'weekday aposticha doxastikon', 'Both now placeholder.', 'weekday aposticha theotokion']);
  assert.deepStrictEqual(texts(f.sections['Evening Prokeimenon']).slice(2),
    ['Wednesday Evening Prokeimenon, Tone 4:', 'weekday refrain words', 'weekday prokeimenon verse', 'weekday refrain words']);
  assert.ok(!('The Entrance' in f.sections));
  assert.deepStrictEqual(Object.keys(f.fixed).slice(-2), ['ferventLitany', 'lordICallPsalms'], 'printed after the troparia, kept unplaced');
  assert.deepStrictEqual(texts(f.sections.Dismissal).slice(-2), ['May upsilon, through phi.', 'keep dis-amen'],
    'no Amen printed: the base one is kept');
});

test('Lenten Sunday Vespers: a great prokeimenon, each Lenten troparion its own hymn, St Ephrem\'s prayer unplaced', () => {
  const f = convert(lentenSunday(), 'Mar 14 1999 VESP.rtf');
  assert.strictEqual(f.vespers, 'lenten');
  assert.strictEqual(f.sections['Evening Prokeimenon'][2].great, true);
  assert.strictEqual(f.sections['Evening Prokeimenon'].filter(b => b.type === 'verse').length, 4);
  const lic = f.sections['Lord, I Have Cried'].filter(b => b.type === 'hymn');
  assert.deepStrictEqual([...new Set(lic.map(b => b.label).filter(Boolean))],
    ['From the Triodion in Tone Two', 'For St. Lent in Tone Four']);
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Lenten Troparia:', 'lenten troparion one', 'lenten troparion two']);
  assert.ok('ephrem' in f.fixed);
  assert.deepStrictEqual(f.instructions.map(i => i.text), ['With prostrations.']);
});

test('Soul Saturday eve: departed heirmoi and the memorial Trisagion kept whole, unplaced; its dismissal is the memorial\'s', () => {
  const f = convert(soulSaturdayEve(), 'Feb 12 1999 VESP.rtf');
  assert.deepStrictEqual(Object.keys(f.sections), ['Lord, I Have Cried', 'Evening Prokeimenon', 'Aposticha', 'Troparia'],
    'no Vespers dismissal printed: the base keeps its own');
  assert.deepStrictEqual(f.unplaced.map(u => [u.heading, texts(u.blocks), u.placed]),
    [['Heirmoi of the Canon for the Departed from the Pannychis', ['first heirmos', 'second heirmos'], false]]);
  assert.strictEqual(f.memorial.placed, false);
  assert.deepStrictEqual(texts(f.memorial.blocks), [
    'Souls Saturday Trisagion:', 'Troparia for the Departed, Tone 4:', 'first memorial troparion',
    'The Litany for the Departed:', 'memorial petition words', 'answer words',
    'The Prayer for the Departed:', 'memorial prayer words', 'The Dismissal:', 'May omega, through alpha.', 'Amen.']);
  assert.ok(!JSON.stringify(f.sections).includes('memorial'), 'the memorial is in no Vespers section');
  const early = soulSaturdayEve().replace(H('O GLADSOME LIGHT'), `${H('TROPARIA FOR THE DEPARTED IN TONE FOUR')}${P('x')}${H('O GLADSOME LIGHT')}`);
  assert.throws(() => convert(early, 'Feb 12 1999 VESP.rtf'), /"TROPARIA FOR THE DEPARTED IN TONE FOUR" before the Aposticha/);
});

test('LITART: the whole insert in printed order, one unplaced block (GL-076 places it), header date not used', () => {
  const f = convert(litart(), 'Jan 09 1999 LITART.rtf');
  assert.strictEqual(f.service, 'litia');
  assert.strictEqual(f.date, '1999-01-09');
  assert.strictEqual(f.headerDate, '1999-01-09', 'kept for comparison; it names the wrong day (C.5, 9)');
  assert.strictEqual(f.servedFor, '1999-01-10');
  assert.deepStrictEqual(Object.keys(f.sections), ['Litia and Artoklasia']);
  assert.deepStrictEqual(texts(f.sections['Litia and Artoklasia']), [
    'Doxasticon and Theotokion at the Litia Procession, Tone 2:', 'Glory placeholder.', 'litia doxastikon words',
    'Both now placeholder.', 'litia theotokion words',
    'The Litia:', 'litia petition one', 'litia answer words', 'litia petition two', 'litia answer words',
    'litia exclamation words', 'Amen.',
    'The Peace:', 'peace words', 'spirit words',
    'The Intercession:', 'intercession words',
    'The Artoklasia:',
    'Theotokion, Tone 5:', 'first half words', 'second half words', 'blessing of loaves words', 'Amen.',
    'Troparion, Tone 7:', 'troparion words']);
  const s = f.sections['Litia and Artoklasia'];
  assert.strictEqual(s[7].repeat, 'forty times');
  assert.deepStrictEqual(s.slice(8, 10).map(b => b.speaker), ['deacon', 'choir'], 'an unlabelled petition keeps the deacon');
  assert.deepStrictEqual(s.slice(19, 21).map(b => b.speaker), ['clergy', 'choir'], 'Rejoice: split clergy / choir');
  assert.deepStrictEqual(f.placement, { section: 'Litia and Artoklasia', before: 'Aposticha', placed: false,
    why: 'no Vespers section takes the Antiochian Litia yet (GL-076 places it before the Aposticha)' });
  assert.ok(!PROPERS_NAMES.has('litia'), 'no route reads a litia file: nothing renders until GL-076 places it');
  assert.deepStrictEqual(texts(f.dismissal.blocks), ['May beta, through gamma.', 'Amen.']);
  assert.strictEqual(f.dismissal.placed, false);
  assert.deepStrictEqual(f.instructions.map(i => i.text).length, 4);
  assert.ok(!/discretion|resumes|locally venerated|once, choir/.test(JSON.stringify(f.sections)), 'rubrics are not sung');
});

test('bilingual LITIA (undated name): the English column only, no Arabic anywhere', () => {
  assert.throws(() => convert(bilingualLitia(), 'Oct 12 Bilingual LITIA.rtf'), /--year/);
  const f = convert(bilingualLitia(), 'Oct 12 Bilingual LITIA.rtf', { year: 1999 });
  assert.strictEqual(f.variant, 'bilingual');
  assert.strictEqual(f.date, '1999-10-12');
  assert.deepStrictEqual(texts(f.sections['Litia and Artoklasia']), [
    'Doxasticon at the Litia Procession, Tone 1:', 'english litia doxastikon words',
    'The Litia:', 'english petition words', 'english answer words', 'The Artoklasia:', 'english blessing words']);
  assert.ok(!/[؀-ۿ]/.test(JSON.stringify(f)), 'no Arabic');
});

// ── Against the base ──────────────────────────────────────────────────────────

test('every keep in every Vespers shape names a block the Vespers assembler emits; ids are unique', () => {
  const root = path.join(ROOT, 'assemblers');
  const src = [...fs.readdirSync(path.join(root, 'vespers-parts')).map(x => `vespers-parts/${x}`), 'common-parts/dismissal.js']
    .map(x => fs.readFileSync(path.join(root, x), 'utf8')).join('\n');
  for (const [shape, f] of SHAPES()) {
    const base = Object.entries(f.sections).flatMap(([section, entries]) => [{ id: `${section}-x`, section },
      ...entries.filter(e => e.keep).map(e => ({ id: e.keep, section }))]);
    const applied = applyJurisdictionPropers(base, f, { strict: true });
    assert.deepStrictEqual(applied.report.missingKeeps, [], shape);
    for (const id of Object.values(f.sections).flat().map(e => e.keep).filter(Boolean)) {
      // ot-N-wisdom / ot-N-attend come from a template: `ot-${r.order}-wisdom`.
      const pat = /^ot-\d+-(\w+)$/.test(id) ? new RegExp(`ot-\\$\\{r\\.order\\}-${id.split('-')[2]}`) : new RegExp(`['\`]${id}['\`]`);
      assert.ok(pat.test(src), `${shape}: ${id}`);
    }
    const all = [...Object.values(f.sections).flat(), ...Object.values(f.fixed || {}).flatMap(x => x.blocks),
      ...((f.memorial && f.memorial.blocks) || []), ...((f.dismissalLead && f.dismissalLead.blocks) || []),
      ...(f.unplaced || []).flatMap(x => x.blocks), ...((f.dismissal && f.dismissal.blocks) || [])].filter(e => e.id).map(e => e.id);
    assert.strictEqual(new Set(all).size, all.length, `${shape}: ids are unique`);
  }
});

test('the sections replace the base IN PLACE: a Saturday base keeps every other block, in order', () => {
  const f = convert(saturdayGreat(), 'Jan 09 1999 VESP.rtf');
  const sec = (section, ids) => ids.map(id => ({ id, section, text: id }));
  const base = [
    ...sec('Psalm 103', ['ps103-body']),
    ...sec('Lord, I Have Cried', ['lic-refrain', 'ps140', 'ps141', 'lic-verse-10', 'lic-hymn-v10']),
    ...sec('Gladsome Light', ['gladsome-light']),
    ...sec('Evening Prokeimenon', ['prok-intro', 'prok-response', 'prok-announce', 'prok-refrain']),
    ...sec('Aposticha', ['apost-idiomelon']),
    ...sec('Nunc Dimittis', ['nunc-dimittis']),
    ...sec('Troparia', ['troparion-1']),
    ...sec('Dismissal', [...BASE_DISMISSAL_LEAD, 'dis-proper', 'dis-amen']),
  ];
  const { blocks, report } = applyJurisdictionPropers(base, f, { strict: true });
  assert.deepStrictEqual(report.skipped, []);
  const order = []; for (const b of blocks) if (order[order.length - 1] !== b.section) order.push(b.section);
  assert.deepStrictEqual(order, ['Psalm 103', 'Lord, I Have Cried', 'Gladsome Light', 'Evening Prokeimenon', 'Aposticha',
    'Nunc Dimittis', 'Troparia', 'Dismissal'], 'every section stays where the base put it, contiguous');
  const ids = blocks.map(b => b.id);
  assert.deepStrictEqual(ids.slice(0, 5), ['ps103-body', 'j-lic-rubric', 'lic-refrain', 'ps140', 'ps141']);
  assert.ok(!ids.includes('lic-verse-10') && !ids.includes('apost-idiomelon') && !ids.includes('troparion-1')
    && !ids.includes('dis-proper') && !ids.includes('prok-announce') && !ids.includes('prok-refrain'), 'the OCA variables are gone');
  assert.deepStrictEqual(ids.slice(ids.indexOf('dis-wisdom'), ids.indexOf('dis-wisdom') + 10),
    [...BASE_DISMISSAL_LEAD, 'j-dis-0', 'j-dis-1']);
});

test('the propers check knows each service\'s variable sections', () => {
  const v = checkPropers(convert(saturdayGreat(), 'Jan 09 1999 VESP.rtf'));
  assert.deepStrictEqual(v.errors, []);
  assert.deepStrictEqual(v.uncovered, []);
  assert.deepStrictEqual(v.mixed, ['Lord, I Have Cried', 'Evening Prokeimenon', 'Dismissal']);
  const soul = checkPropers(convert(soulSaturdayEve(), 'Feb 12 1999 VESP.rtf'));
  assert.deepStrictEqual(soul.uncovered, ['Dismissal']);
  const l = checkPropers(convert(litart(), 'Jan 09 1999 LITART.rtf'));
  assert.deepStrictEqual([l.errors, l.uncovered, l.covered], [[], [], ['Litia and Artoklasia']]);
});

// ── Refusals ──────────────────────────────────────────────────────────────────

test('an unknown heading still stops the run in every Vespers and Litia shape, without echoing text', () => {
  for (const [shape, make, name, opts, heading] of [
    ['Saturday', saturdayGreat, 'Jan 09 1999 VESP.rtf', {}, 'APOSTICHA FOR THE RESURRECTION IN TONE SIX'],
    ['feast eve', feastEve, 'Oct 24 1999 VESP.rtf', {}, 'THE OLD TESTAMENT READINGS'],
    ['daily', dailyWednesday, 'Jan 13 1999 VESP.rtf', {}, 'WEDNESDAY EVENING PROKEIMENON IN TONE FOUR'],
    ['Lenten Sunday', lentenSunday, 'Mar 14 1999 VESP.rtf', {}, 'LENTEN TROPARIA'],
    ['Soul Saturday eve', soulSaturdayEve, 'Feb 12 1999 VESP.rtf', {}, 'THE LITANY FOR THE DEPARTED'],
    ['LITART', litart, 'Jan 09 1999 LITART.rtf', {}, 'THE INTERCESSION'],
    ['bilingual LITIA', bilingualLitia, 'Oct 12 Bilingual LITIA.rtf', { year: 1999 }, 'DOXASTICON AT THE LITIA PROCESSION IN TONE ONE'],
  ]) {
    const src = make();
    assert.ok(src.includes(heading), `${shape}: the fixture has ${heading}`);
    assert.throws(() => convert(src.replace(heading, 'A NEW HEADING'), name, opts), /unknown heading "A NEW HEADING"/, shape);
  }
  const capsLine = saturdayGreat().replace(P('aposticha sticheron 2'), `${C('A CENTRED CAPS LINE')}${P('aposticha sticheron 2')}`);
  assert.throws(() => convert(capsLine, 'Jan 09 1999 VESP.rtf'), /unknown heading "A CENTRED CAPS LINE"/);
  for (const h of ['THE KONTAKION IN TONE TWO', 'THE EPISTLE', 'THE ANTI-TRISAGION HYMN', 'MEGALYNARION']) {
    assert.strictEqual(classifyVespers(h), null, `${h}: a Liturgy heading is not a Vespers one`);
  }
});

test('verses that do not count as the inventory says stop the run, naming the part, never the text', () => {
  const sat = (from, to) => convert(saturdayGreat().replace(from, to), 'Jan 09 1999 VESP.rtf');
  const noText = (re) => (e) => re.test(e.message) && !/sticheron \d+[^ ]|words/.test(e.message);
  assert.throws(() => sat(VERSE(9, 'resurrection verse 9 words'), VERSE(11, 'resurrection verse 9 words')),
    noText(/Lord, I have cried: verse 11 after verse 10/));
  assert.throws(() => sat(`${VERSE(1, 'saint verse 1 words')}${P('saint sticheron 1')}`, ''),
    noText(/Lord, I have cried: the verses end at 2, not 1/));
  assert.throws(() => sat(P('resurrection sticheron 9'), ''), noText(/Lord, I have cried: verse 9 has no sticheron after it/));
  assert.throws(() => sat(P('saint sticheron 6 (twice)'), P('saint sticheron 6')), noText(/verse 5 has no sticheron after it/),
    'without (twice), the unprinted verse is unsung');
  assert.throws(() => sat(P('saint sticheron 4'), `${P('saint sticheron 4')}${I('(twice)')}`), noText(/Lord, I have cried: 11 stichera for 10 verses/));
  assert.throws(() => sat(VERSE(10, 'resurrection verse 10 words'), para('ql', run('Verse. no number', '\\i'))),
    /Lord, I have cried: an unnumbered verse/);
  assert.throws(() => sat(P('aposticha sticheron 0'), ''), /the Aposticha: no sticheron before the first verse/);
  assert.throws(() => sat(VERSE(2, 'aposticha verse 2 words'), VERSE(3, 'aposticha verse 2 words')),
    /the Aposticha: verse 3 where verse 2 belongs/);
  assert.throws(() => sat(P('aposticha sticheron 3'), ''), /the Aposticha: verse 3 has no sticheron after it/);
});

test('a missing part or an unbuilt shape stops the run, without echoing text', () => {
  const sat = (from, to) => convert(saturdayGreat().replace(from, to), 'Jan 09 1999 VESP.rtf');
  assert.throws(() => sat(H('SATURDAY PROKEIMENON IN TONE SIX'), H('THE PEACE')), /missing: the prokeimenon/);
  assert.throws(() => sat(I('saturday refrain words (thrice)'), ''), /a refrain before the prokeimenon/);
  assert.throws(() => sat(SPK('Priest', run('May omicron, by the prayers of '), run('(patron saint of the church)', '\\i'), run(' and lambda.')), ''),
    /missing: the dismissal/, 'no "May …": the opening exchange is not a dismissal');
  assert.throws(() => sat(H('APOLYTIKION OF ST. NOBODY IN TONE FOUR'), H('“LORD, I HAVE CRIED” IN TONE FOUR')), /a second lordICall/);
  assert.throws(() => sat(H('THE GREAT LITANY'), H('DOXASTICON FOR NOBODY')),
    /"DOXASTICON FOR NOBODY" outside Lord I have cried, the Aposticha and the troparia/);
  assert.throws(() => sat(H('THE PEACE'), SUB('The Litia')), /inside a Vespers file: the Litia comes in its own LITART file/);
  assert.throws(() => sat('Great Vespers of Sunday', 'Vesperal Divine Liturgy of Sunday'), /a Vesperal Liturgy file/);
  assert.throws(() => sat(P('resurrection apolytikion words'), ''), /missing: the text under "RESURRECTIONAL APOLYTIKION IN TONE SIX"/);
  assert.throws(() => convert(feastEve().replace(C('The First Reading'), P('a stray line')), 'Oct 24 1999 VESP.rtf'),
    (e) => /the Old Testament readings: a line before the first reading/.test(e.message) && !/stray/.test(e.message));
  assert.throws(() => convert(litart().replace(SUB('The Artoklasia'), ''), 'Jan 09 1999 LITART.rtf'), /missing: the Artoklasia/);
  assert.throws(() => convert(litart().replace('THE INTERCESSION', 'APOSTICHA FOR NOBODY'), 'Jan 09 1999 LITART.rtf'),
    /"APOSTICHA FOR NOBODY" in a Litia file: this shape is not built/);
  assert.throws(() => convert(saturdayGreat(), 'Jan 09 1999 LITART.rtf'), /no "Litia and Artoklasia" title/);
  assert.throws(() => convert(litart(), 'Jan 09 1999 VESP.rtf'), /no "Vespers" title/);
});

// ── The file name ─────────────────────────────────────────────────────────────

test('file names: VESP, LITART and LITIA are read; the Vesperal Liturgy, reader\'s services and other types are refused', () => {
  const n = (s) => { const i = nameInfo(s); return [i.type, i.family, i.month, i.day, i.year]; };
  assert.deepStrictEqual(n('Dec 12 2026 VESP.rtf'), ['vespers', 'dated', 12, 12, 2026]);
  assert.deepStrictEqual(n('Sep 25 VESP.rtf'), ['vespers', 'mmdd', 9, 25, null]);
  assert.deepStrictEqual(n('Dec 18 2026 LITART.rtf'), ['litia', 'dated', 12, 18, 2026]);
  assert.deepStrictEqual(n('Dec 18 2026 LitArt.rtf'), ['litia', 'dated', 12, 18, 2026]);
  assert.deepStrictEqual(n('Oct 12 Bilingual LITIA.rtf'), ['litia', 'mmdd', 10, 12, null]);
  assert.deepStrictEqual(n('4-Palm-Sunday-VESP.rtf'), ['vespers', 'named', null, null, null]);
  assert.strictEqual(nameInfo('Dec 12 2026 Bilingual VESP.rtf').bilingual, true);
  assert.strictEqual(nameInfo('Dec 13 2026 READ.rtf').type, 'read');
  assert.throws(() => dateFor(nameInfo('11A-Agape-VESP.rtf')), /--date/);
  assert.throws(() => nameInfo('2 Nativity Vesp LIT.rtf'), /not a Divine Liturgy Variables \(READ\), Vespers \(VESP\) or Litia/);
  assert.throws(() => nameInfo('Holy-Sat-Vesperal-Lit-NEW.rtf'), /not a Divine Liturgy Variables/);
  assert.throws(() => nameInfo('Mar 22 2020 Readers VESP.rtf'), /reader's service: not built/);
  assert.throws(() => nameInfo('Dec 13 2026 ORTHROS.rtf'), /not a Divine Liturgy Variables/);
  assert.strictEqual(convert(saturdayGreat(), 'Jan 10 1999 VESP.rtf').date, '1999-01-10', 'the name wins over the header');
});

test('the command line writes vespers/ and litia/ files, never into the checkout outside local-sources/', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl074-'));
  try {
    const out = path.join(dir, 'out');
    for (const [name, make] of [['Jan 09 1999 VESP.rtf', saturdayGreat], ['Jan 09 1999 LITART.rtf', litart]]) {
      const file = path.join(dir, name);
      fs.writeFileSync(file, make());
      fs.writeFileSync(`${file}.headers`, 'HTTP/1.1 200 OK\r\nETag: "0xSYNTH"\r\nLast-Modified: Thu, 07 Jan 1999 10:00:00 GMT\r\n');
      const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), file, '--out', out], { encoding: 'utf8' });
      assert.strictEqual(r.status, 0, r.stderr);
      assert.ok(!/words|sticheron/.test(r.stdout), 'the run prints no text');
    }
    assert.deepStrictEqual(fs.readdirSync(path.join(out, 'antiochian')).sort(), ['litia', 'vespers']);
    const v = JSON.parse(fs.readFileSync(path.join(out, 'antiochian', 'vespers', '1999-01-09.json'), 'utf8'));
    assert.strictEqual(v._input.etag, '"0xSYNTH"');
    assert.ok(fs.existsSync(path.join(out, 'antiochian', 'litia', '1999-01-09.json')));
    const inside = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), path.join(dir, 'Jan 09 1999 VESP.rtf'),
      '--out', path.join(ROOT, 'test')], { encoding: 'utf8' });
    assert.notStrictEqual(inside.status, 0);
    assert.match(inside.stderr, /refusing to write licensed text into the checkout/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Vespers headings: quotes, dashes, &, misspellings and tone forms read as the keyword', () => {
  const kind = (h) => (classifyVespers(h) || {}).kind;
  assert.strictEqual(kind('“O LORD, I HAVE CRIED” IN TONE PLAGAL'), 'lordICall');
  assert.strictEqual(classifyVespers('"LORD, I HAVE CRIED" IN THE PLAGAL OF THE FIRST TONE').tone, 5);
  assert.strictEqual(kind('THE PSALM OF INTRODUCTION—PSALM 103'), 'fixed');
  assert.strictEqual(classifyVespers('THE PSALM OF INTRODUCTION—PSALM 103').key, 'psalm103');
  assert.strictEqual(kind('DOXASTICA FROM THE MENAION IN TONE SIX'), 'doxastikon');
  assert.strictEqual(kind('Doxasticon for St. X in Tone Two'), 'doxastikon');
  assert.strictEqual(kind('APOSTIHCA FOR THE RESURRECTION IN TONE ONE'), 'aposticha', 'misspelt');
  assert.strictEqual(kind('THEOTOKION FROM THE HOROLOGION IN TONE FOUR'), 'theotokion');
  assert.strictEqual(kind('SATURDAY PROKEIMENON IN TONE SIX'), 'prokeimenon');
  assert.strictEqual(classifyVespers('THE GREAT PROKEIMENON IN TONE EIGHT').great, true);
  assert.strictEqual(kind('DOXASTICON & THEOTOKION AT THE LITIA PROCESSION IN TONE TWO'), 'litiaStichera');
  assert.strictEqual(kind('THE HYMN OF ST. SIMEON THE GOD-RECEIVER'), 'fixed');
  assert.strictEqual(kind('TROPARIA FOR THE DEPARTED IN TONE FOUR'), 'memorial', 'not the Vespers troparia');
  assert.strictEqual(kind('APOLYTIKION FOR THE DEPARTED IN TONE EIGHT'), 'apolytikion');
  assert.strictEqual(classifyVespers('APOLYTIKION OF X IN TONE THREE (**a melody**)').melody, 'a melody');
  assert.strictEqual(kind('THE TRISAGION'), undefined, 'the bare Trisagion is not the Trisagion prayers');
});

test('a centred source label without its tone is still a label, never a psalm line or part of a sticheron', () => {
  const odd = saturdayGreat()
    .replace(SOURCE('For the Resurrection from the Octoechos in Tone Six'), SOURCE('From the Octoechos'))
    .replace(SOURCE('For St. Nobody in Tone Eight', 'saint melody words'), SOURCE('For St. Nobody', 'saint melody words'));
  const lic = convert(odd, 'Jan 09 1999 VESP.rtf').sections['Lord, I Have Cried'];
  const st = (t) => lic.find(b => b.text === t);
  assert.deepStrictEqual([st('resurrection sticheron 10').label, st('resurrection sticheron 10').tone], ['From the Octoechos', 6],
    'no tone on the label: the heading\'s');
  assert.deepStrictEqual([st('resurrection sticheron 7').text, st('saint sticheron 4').label, st('saint sticheron 4').melody],
    ['resurrection sticheron 7', 'For St. Nobody', 'saint melody words']);
  assert.ok(!lic.some(b => /^(From the Octoechos|For St\. Nobody)/.test(b.text)));
});
