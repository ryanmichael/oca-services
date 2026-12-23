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
const { classifyVespers, BASE_DISMISSAL_LEAD, MEMORIAL_SECTION, FORGIVENESS_SECTION, EPHREM_SECTION } = require('../../scripts/lib/antiochian-vespers');
const { checkPropers } = require('../../scripts/antiochian-check');
const { applyJurisdictionPropers } = require('../../server-lib/overlays/jurisdiction-propers');
const { PROPERS_NAMES } = require('../../server-lib/search/service-catalog');
const { run, para, H, C, P, I, SPK, VERSE, SUB, GLORY } = require('../fixtures/antiochian/read-files');
const {
  SOURCE, saturdayGreat, feastEve, dailyWednesday, lentenSunday, soulSaturdayEve, litart, bilingualLitia,
  paschalSaturday, undatedFeast, bilingualSaturday, bilingualLitart,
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
  ['Paschal Saturday', convert(paschalSaturday(), 'May 01 1999 VESP.rtf')],
  ['undated feast, Thursday evening', convert(undatedFeast(), 'Dec 03 VESP.rtf', { year: 1998 })],
  ['bilingual Saturday', convert(bilingualSaturday(), 'Jan 09 1999 Bilingual VESP.rtf')],
  ['bilingual LITART', convert(bilingualLitart(), 'Dec 24 Bilingual LITART.rtf', { year: 1999 })],
  ['Forgiveness Sunday evening', convert(lentenSunday({ forgiveness: true }), 'Mar 14 1999 VESP.rtf')],
  ['Soul Saturday eve with Alleluia', convert(soulSaturdayEve({ alleluia: true }), 'Feb 12 1999 VESP.rtf')],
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
  assert.deepStrictEqual(f.instructions.map(i => i.text), ['With prostrations.']);
});

test('Lenten Sunday Vespers ends as printed (GL-098): Troparia after the Song of Simeon, St Ephrem after them, no Fervent Supplication unless printed', () => {
  const f = convert(lentenSunday(), 'Mar 14 1999 VESP.rtf');
  // The base's Lenten Sunday evening has no troparia and no St Ephrem: the
  // file says where they go, each anchored on the one before.
  assert.deepStrictEqual(f.placement, [
    { section: 'Troparia', after: 'Nunc Dimittis' },
    { section: EPHREM_SECTION, after: 'Troparia' }]);
  assert.deepStrictEqual(texts(f.sections[EPHREM_SECTION]), ['ephrem prayer words']);
  assert.deepStrictEqual(f.sections[EPHREM_SECTION].map(b => [b.type, b.speaker]), [['prayer', 'priest']]);
  assert.ok(!('ephrem' in f.fixed), 'placed, so no longer recorded unplaced');
  // Not printed: the base's litany is deleted (an empty list).
  assert.deepStrictEqual(f.sections['Litany of Fervent Supplication'], []);
  // Keys in swap order: an anchor is swapped before the section placed on it.
  const keys = Object.keys(f.sections);
  assert.ok(keys.indexOf('Troparia') < keys.indexOf(EPHREM_SECTION));
  assert.ok(keys.indexOf(EPHREM_SECTION) < keys.indexOf('Dismissal'));
  // Printed: the litany stays the base's (no deletion), and it is recorded.
  const withFervent = convert(lentenSunday({ fervent: true }), 'Mar 14 1999 VESP.rtf');
  assert.ok(!('Litany of Fervent Supplication' in withFervent.sections));
  assert.ok('ferventLitany' in withFervent.fixed);
  assert.deepStrictEqual(withFervent.placement.map(p => p.section), ['Troparia', EPHREM_SECTION]);
  // No St Ephrem printed: none placed, the Troparia still are.
  const ephrem = `${H('THE PRAYER OF ST. EPHREM')}${SPK('Priest', run('ephrem prayer words'))}`;
  assert.ok(lentenSunday().includes(ephrem));
  const noEphrem = convert(lentenSunday().replace(ephrem, ''), 'Mar 14 1999 VESP.rtf');
  assert.deepStrictEqual(noEphrem.placement, [{ section: 'Troparia', after: 'Nunc Dimittis' }]);
  assert.ok(!(EPHREM_SECTION in noEphrem.sections));
  // St Ephrem printed in another Vespers: recorded, not placed.
  const daily = convert(dailyWednesday().replace(H('THE DISMISSAL'), `${ephrem}${H('THE DISMISSAL')}`), 'Jan 13 1999 VESP.rtf');
  assert.ok('ephrem' in daily.fixed);
  assert.ok(!(EPHREM_SECTION in daily.sections) && !daily.placement);
  // Any other Vespers: no Lenten placement, nothing deleted.
  for (const [shape, g] of SHAPES().filter(([, x]) => x.vespers !== 'lenten')) {
    assert.ok([].concat(g.placement || []).every(x => !['Troparia', EPHREM_SECTION].includes(x.section)), `${shape}: no Lenten placement`);
    assert.ok(!(EPHREM_SECTION in g.sections) && !('Litany of Fervent Supplication' in g.sections), shape);
  }
});

test('Soul Saturday eve: the memorial Trisagion is a placed section in the base Dismissal\'s place (GL-097); the departed heirmoi stay unplaced', () => {
  const f = convert(soulSaturdayEve(), 'Feb 12 1999 VESP.rtf');
  assert.strictEqual(MEMORIAL_SECTION, 'Trisagion for the Departed');
  // Key order is the swap order: the memorial is inserted before the base
  // Dismissal, THEN the empty list deletes the base's.
  assert.deepStrictEqual(Object.keys(f.sections),
    ['Lord, I Have Cried', 'Evening Prokeimenon', 'Aposticha', 'Troparia', MEMORIAL_SECTION, 'Dismissal']);
  assert.deepStrictEqual(f.sections.Dismissal, [], 'no Vespers dismissal printed: the memorial\'s is the only one');
  assert.deepStrictEqual(f.placement, { section: MEMORIAL_SECTION, before: 'Dismissal' });
  assert.deepStrictEqual(f.unplaced.map(u => [u.heading, texts(u.blocks), u.placed]),
    [['Heirmoi of the Canon for the Departed from the Pannychis', ['first heirmos', 'second heirmos'], false]]);
  assert.ok(!('memorial' in f), 'no separate unplaced memorial any more');
  assert.deepStrictEqual(texts(f.sections[MEMORIAL_SECTION]), [
    'Souls Saturday Trisagion:', 'Troparia for the Departed, Tone 4:', 'first memorial troparion',
    'The Litany for the Departed:', 'memorial petition words', 'answer words',
    'The Prayer for the Departed:', 'memorial prayer words', 'The Dismissal:', 'May omega, through alpha.', 'Amen.']);
  assert.ok(!JSON.stringify(f.sections.Troparia).includes('memorial'), 'the memorial is not in the Vespers troparia');
  const early = soulSaturdayEve().replace(H('O GLADSOME LIGHT'), `${H('TROPARIA FOR THE DEPARTED IN TONE FOUR')}${P('x')}${H('O GLADSOME LIGHT')}`);
  assert.throws(() => convert(early, 'Feb 12 1999 VESP.rtf'), /"TROPARIA FOR THE DEPARTED IN TONE FOUR" before the Aposticha/);
});

test('Soul Saturday eve: a memorial with no dismissal of its own is refused; a Vespers dismissal printed before it keeps the base Dismissal and the memorial follows it (GL-097)', () => {
  const memDismissal = `${H('THE DISMISSAL')}${SPK('Priest', run('May omega, through alpha.'))}${SPK('Choir', run('Amen.'))}`;
  const src = soulSaturdayEve();
  assert.ok(src.includes(memDismissal), 'the fixture ends with the memorial\'s dismissal');
  assert.throws(() => convert(src.replace(memDismissal, ''), 'Feb 12 1999 VESP.rtf'),
    /the memorial Trisagion without its dismissal: this shape is not built/);
  // The Vespers dismissal printed after the litany, before the memorial.
  const vespDismissal = `${H('THE DISMISSAL')}${SPK('Priest', run('May vespers dismissal words.'))}${SPK('Choir', run('Amen.'))}`;
  const both = src.replace(H('SOULS SATURDAY TRISAGION'), `${vespDismissal}${H('SOULS SATURDAY TRISAGION')}`);
  const f = convert(both, 'Feb 12 1999 VESP.rtf');
  assert.deepStrictEqual(f.placement, { section: MEMORIAL_SECTION, after: 'Dismissal' });
  assert.deepStrictEqual(texts(f.sections.Dismissal).filter(t => !t.startsWith('keep')), ['May vespers dismissal words.', 'Amen.']);
  assert.strictEqual(texts(f.sections[MEMORIAL_SECTION]).slice(-2).join(' | '), 'May omega, through alpha. | Amen.');
  // On a base render: the memorial follows the kept Vespers dismissal, last.
  const base = [{ id: 'troparion-1', section: 'Troparia' }, ...BASE_DISMISSAL_LEAD.map(id => ({ id, section: 'Dismissal' })),
    { id: 'dis-proper', section: 'Dismissal' }, { id: 'dis-amen', section: 'Dismissal' }];
  const { blocks, report } = applyJurisdictionPropers(base, f, { strict: true });
  const order = []; for (const b of blocks) if (order[order.length - 1] !== b.section) order.push(b.section);
  assert.deepStrictEqual(order, ['Troparia', 'Dismissal', MEMORIAL_SECTION]);
  assert.deepStrictEqual(report.inserted, [{ section: MEMORIAL_SECTION, after: 'Dismissal', blocks: f.sections[MEMORIAL_SECTION].length }]);
});

test('Soul Saturday eve on a base render: the memorial ends the evening where the base Dismissal stood, and the base Dismissal is gone (GL-097)', () => {
  const f = convert(soulSaturdayEve(), 'Feb 12 1999 VESP.rtf');
  const sec = (section, ids) => ids.map(id => ({ id, section, text: id }));
  // The Friday-before-Pentecost order: the Fervent Litany AFTER the Troparia,
  // so "after Troparia" would land the memorial before it (measured, GL-097).
  const base = [
    ...sec('Aposticha', ['apost-idiomelon']),
    ...sec('Nunc Dimittis', ['nunc-dimittis']),
    ...sec('Troparia', ['troparion-1']),
    ...sec('Litany of Fervent Supplication', ['al-opening', 'al-amen']),
    ...sec('Dismissal', [...BASE_DISMISSAL_LEAD, 'dis-proper', 'dis-amen']),
  ];
  const { blocks, report } = applyJurisdictionPropers(base, f, { strict: true });
  const ids = blocks.map(b => b.id);
  const first = ids.indexOf(f.sections[MEMORIAL_SECTION][0].id);
  assert.strictEqual(ids[first - 1], 'al-amen', 'directly after the last block before the base Dismissal');
  assert.deepStrictEqual(ids.slice(first), f.sections[MEMORIAL_SECTION].map(e => e.id), 'contiguous, and last');
  assert.ok(!blocks.some(b => b.section === 'Dismissal'), 'no second dismissal');
  assert.deepStrictEqual(report.inserted, [{ section: MEMORIAL_SECTION, before: 'Dismissal', blocks: f.sections[MEMORIAL_SECTION].length }]);
  assert.ok(report.replaced.some(r => r.section === 'Dismissal' && r.after === 0));
  // Keys the other way round: the anchor is gone first, and the route says so.
  const r2 = applyJurisdictionPropers(base,
    { ...f, sections: { Dismissal: [], [MEMORIAL_SECTION]: f.sections[MEMORIAL_SECTION] } }, { strict: true });
  assert.deepStrictEqual(r2.report.notPlaced, [{ section: MEMORIAL_SECTION, before: 'Dismissal', why: "the render has no 'Dismissal'" }]);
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
  // The memorial's dismissal replaces the base's (GL-097): nothing left OCA.
  assert.deepStrictEqual(soul.uncovered, []);
  assert.ok(soul.covered.includes(MEMORIAL_SECTION));
  assert.ok(soul.warnings.includes('Dismissal: empty list, which DELETES the section'));
  // A dismissal printed with no patron slot says so (GL-097 kept this apart
  // from the memorial's emptied Dismissal).
  assert.strictEqual(convert(dailyWednesday(), 'Jan 13 1999 VESP.rtf').patron.dismissal, false);
  assert.strictEqual(convert(soulSaturdayEve(), 'Feb 12 1999 VESP.rtf').patron.dismissal, false);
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
  for (const h of ['THE KONTAKION IN TONE TWO', 'THE COMMUNION HYMN', 'THE ANTI-TRISAGION HYMN', 'MEGALYNARION']) {
    assert.strictEqual(classifyVespers(h), null, `${h}: a Liturgy heading is not a Vespers one`);
  }
  // "THE EPISTLE" is read only in a weekend Eve's Great Vespers with the
  // readings (GL-153, antiochian-weekend-eve-vespers.test.js): anywhere else
  // it still stops the run.
  const withEpistle = saturdayGreat().replace(H('THE EVENING PRAYER'), `${H('THE EPISTLE')}${H('THE EVENING PRAYER')}`);
  assert.notEqual(withEpistle, saturdayGreat());
  assert.throws(() => convert(withEpistle, 'Jan 09 1999 VESP.rtf'), /missing: the Gospel after the Epistle/);
  const withBoth = saturdayGreat().replace(H('THE EVENING PRAYER'),
    `${H('THE EPISTLE')}${SPK('Reader', run('The reading from the Epistle of St. Paul to the Hebrews. (1:1-3)'))}${SPK('Reader', run('lesson words'))}`
    + `${H('THE GOSPEL')}${SPK('Priest', run('The reading from the Holy Gospel according to St. Luke. (2:1-3)'))}${SPK('Priest', run('lesson words'))}${H('THE EVENING PRAYER')}`);
  assert.throws(() => convert(withBoth, 'Jan 09 1999 VESP.rtf'), /1999-01-09 is not the Eve of the Nativity or Theophany/);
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

test('file names: VESP, LITART and LITIA are read; the Vesperal Liturgy is its own kind (GL-154); reader\'s services and other types are refused', () => {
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
  // A Vesp LIT file is never read as Vespers: it is the Vesperal Liturgy's own
  // kind (GL-154, antiochian-vesperal-liturgy.test.js).
  assert.strictEqual(nameInfo('2 Nativity Vesp LIT.rtf').type, 'vesperalLiturgy');
  assert.strictEqual(nameInfo('Holy-Sat-Vesperal-Lit-NEW.rtf').type, 'vesperalLiturgy');
  assert.strictEqual(nameInfo('2-Theophany-Vesperal-LIT.rtf').type, 'vesperalLiturgy');
  assert.throws(() => nameInfo('Mar 22 2020 Readers VESP.rtf'), /reader's service: not built/);
  assert.strictEqual(nameInfo('Dec 13 2026 ORTHROS.rtf').type, 'orthros', 'Orthros files: GL-080 (antiochian-orthros-convert.test.js)');
  assert.strictEqual(convert(saturdayGreat(), 'Jan 10 1999 VESP.rtf').date, '1999-01-10', 'the name wins over the header');
});

test('the command line writes vespers/ and litia/ files, never into the checkout outside local-sources/', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl074-'));
  try {
    const out = path.join(dir, 'out');
    const printed = {};
    for (const [name, make] of [['Jan 09 1999 VESP.rtf', saturdayGreat], ['Jan 09 1999 LITART.rtf', litart],
      ['Feb 12 1999 VESP.rtf', soulSaturdayEve]]) {
      const file = path.join(dir, name);
      fs.writeFileSync(file, make());
      fs.writeFileSync(`${file}.headers`, 'HTTP/1.1 200 OK\r\nETag: "0xSYNTH"\r\nLast-Modified: Thu, 07 Jan 1999 10:00:00 GMT\r\n');
      const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), file, '--out', out], { encoding: 'utf8' });
      assert.strictEqual(r.status, 0, r.stderr);
      assert.ok(!/words|sticheron/.test(r.stdout), 'the run prints no text');
      printed[name] = r.stdout;
    }
    // The section a file adds, and where (GL-097); none for a plain Saturday.
    assert.match(printed['Feb 12 1999 VESP.rtf'], /placed: 'Trisagion for the Departed' before 'Dismissal'/);
    assert.ok(!/placed: '/.test(printed['Jan 09 1999 VESP.rtf']));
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

// ── Shapes of the 2026 files (review 2026-12-21: real VESP and LITART files) ──
// Built from the shapes the reviewer and the converter run over the real files
// reported (headings and formatting only; every word here is made up).

test('the Saturday prokeimenon as the 2026 files print it: "Choir: … (ONCE)", then each verse with its (Refrain)', () => {
  const f = convert(paschalSaturday(), 'May 01 1999 VESP.rtf');
  const prok = f.sections['Evening Prokeimenon'];
  assert.deepStrictEqual(texts(prok), [
    'keep prok-intro', 'keep prok-response', 'Saturday Prokeimenon, Tone 6:',
    'paschal refrain words.', 'first paschal verse words.', 'paschal refrain words.',
    'second paschal verse words.', 'paschal refrain words.']);
  assert.deepStrictEqual(prok.slice(3).map(b => [b.type, b.speaker]), [['hymn', 'choir'], ['verse', 'deacon'],
    ['hymn', 'choir'], ['verse', 'deacon'], ['hymn', 'choir']]);
  assert.strictEqual(prok[3].repeat, 'once');
  assert.ok(!/\(ONCE\)|Choir:/.test(JSON.stringify(prok)), 'the marks are not sung');
  // A speaker other than the choir before the refrain is still not the prokeimenon.
  assert.throws(() => convert(paschalSaturday().replace(SPK('Choir', run('paschal refrain words. (ONCE)')),
    SPK('Priest', run('paschal refrain words. (ONCE)'))), 'May 01 1999 VESP.rtf'), /a refrain before the prokeimenon/);
});

test('Paschaltide Saturday: "Christ is risen" kept as a fixed part, "Also for" a source label, the Paschal stichera each after its verse', () => {
  const f = convert(paschalSaturday(), 'May 01 1999 VESP.rtf');
  assert.deepStrictEqual(texts(f.fixed.paschalOpening.blocks),
    ['opening blessing words', 'Amen.', 'paschal troparion words', 'paschal troparion words']);
  assert.strictEqual(f.fixed.paschalOpening.placed, false);
  assert.deepStrictEqual(f.instructions.filter(x => x.links).map(x => x.text), ['First setting (slow) // Second setting (quick)'],
    'the links to the settings are not sung');
  const lic = f.sections['Lord, I Have Cried'];
  const hymns = lic.filter(b => b.type === 'hymn' && !b.role);
  assert.deepStrictEqual(hymns.slice(-3).map(b => [b.text, b.label, b.tone]), [
    ['paschal sticheron 3', 'For the Synthetic Sunday in Tone One', 1],
    ['also sticheron 2', 'Also for the Synthetic Sunday in Tone Two', 2],
    ['also sticheron 1', 'Also for the Synthetic Sunday in Tone Two', 2]]);
  assert.ok(!lic.some(b => /Also for/.test(b.text || '')), 'the label is never glued onto a sticheron');
  // Printed flush left, not centred, it is still the label.
  const left = convert(paschalSaturday().replace(SOURCE('Also for the Synthetic Sunday in Tone Two'),
    P('Also for the Synthetic Sunday in Tone Two')), 'May 01 1999 VESP.rtf').sections['Lord, I Have Cried'];
  assert.deepStrictEqual(left.filter(b => b.type === 'hymn' && !b.role).slice(-2).map(b => [b.text, b.label, b.tone]), [
    ['also sticheron 2', 'Also for the Synthetic Sunday in Tone Two', 2], ['also sticheron 1', 'Also for the Synthetic Sunday in Tone Two', 2]]);
  // Block ids number the printed items, labels not counted (as before labels were marked).
  assert.deepStrictEqual(lic.slice(4, 7).map(b => b.id), ['j-lic-1', 'j-lic-2', 'j-lic-3']);
  assert.deepStrictEqual(texts(f.sections.Aposticha), [
    'The Paschal Stichera, Tone 5:',
    'paschal verse 1 words', 'paschal aposticha 1', 'paschal verse 2 words', 'paschal aposticha 2',
    'paschal verse 3 words', 'paschal aposticha 3', 'paschal verse 4 words', 'paschal aposticha 4',
    'The Doxasticon for the Synthetic Sunday, Tone 5:', 'Glory placeholder.', 'paschal aposticha doxastikon',
    'The Doxasticon for Pascha, Tone 5:', 'Both now placeholder.', 'pascha doxastikon words']);
  assert.deepStrictEqual(f.sections.Aposticha.filter(b => b.role).map(b => b.role), ['doxastikon', 'doxastikon']);
  const sat = (from, to) => convert(paschalSaturday().replace(from, to), 'May 01 1999 VESP.rtf');
  assert.throws(() => sat(VERSE(1, 'paschal verse 1 words'), `${P('stray sticheron')}${VERSE(1, 'paschal verse 1 words')}`),
    /the Aposticha: a sticheron before the first verse/);
  assert.throws(() => sat(P('paschal aposticha 3'), ''), /the Aposticha: verse 3 has no sticheron after it/);
  assert.throws(() => sat('VARIOUS ARRANGEMENTS OF', 'VARIOUS SETTINGS OF'), /unknown heading "VARIOUS SETTINGS OF/);
});

test('an undated feast file: the evening\'s own weekday prokeimenon is sung, and a Saturday evening is refused by name', () => {
  const thu = convert(undatedFeast(), 'Dec 03 VESP.rtf', { year: 1998 });   // 1998-12-03: a Thursday
  assert.deepStrictEqual(texts(thu.sections['Evening Prokeimenon']), ['keep prok-intro', 'keep prok-response',
    'Thursday Prokeimenon, Tone 6:', 'thursday refrain words.', 'thursday verse words.', 'thursday refrain words.']);
  assert.strictEqual(thu.sections['Evening Prokeimenon'][3].repeat, 'twice');
  assert.deepStrictEqual(thu.sections['Evening Prokeimenon'].slice(3).map(b => [b.id, b.type, b.speaker]), [
    ['j-prok-0', 'hymn', 'choir'], ['j-prok-1', 'verse', 'deacon'], ['j-prok-2', 'hymn', 'choir']],
  '"Choir: words" again after the verse is the refrain sung again, not a choir response');
  assert.deepStrictEqual(thu.prokeimenonDay, { sung: 'THURSDAY',
    printed: ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] });
  const sun = convert(undatedFeast(), 'Dec 03 VESP.rtf', { year: 2023 });   // a Sunday
  assert.strictEqual(sun.sections['Evening Prokeimenon'][2].text, 'Sunday Prokeimenon, Tone 8:');
  assert.ok(!JSON.stringify(sun.sections).includes('thursday'), 'only the evening\'s prokeimenon is sung');
  assert.throws(() => convert(undatedFeast(), 'Dec 03 VESP.rtf', { year: 2022 }),   // a Saturday
    /no SATURDAY prokeimenon among the weekdays printed \(SUNDAY, MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY\)/);
  assert.throws(() => convert(undatedFeast().replace('TUESDAY PROKEIMENON', 'MONDAY PROKEIMENON'), 'Dec 03 VESP.rtf',
    { year: 1998 }), /a second prokeimenon MONDAY/, 'a weekday printed twice is not a set');
  assert.throws(() => convert(undatedFeast().replace('MONDAY PROKEIMENON', 'THE PROKEIMENON'), 'Dec 03 VESP.rtf',
    { year: 1998 }), /a prokeimenon for a weekday and one for no day/);
});

test('an undated feast file: Verse 10 and 9 printed with no sticheron (eight stichera), counted from the first sung verse', () => {
  const f = convert(undatedFeast(), 'Dec 03 VESP.rtf', { year: 1998 });
  const lic = f.sections['Lord, I Have Cried'];
  assert.deepStrictEqual(texts(lic).slice(4, 9), ['unsung verse 10 words', 'unsung verse 9 words', 'feast verse 8 words',
    'feast sticheron 8', 'feast verse 7 words']);
  assert.deepStrictEqual(lic.filter(b => b.type === 'verse').map(b => b.n), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.strictEqual(lic.filter(b => b.type === 'hymn' && !b.role).length, 8);
  const feast = (from, to) => convert(undatedFeast().replace(from, to), 'Dec 03 VESP.rtf', { year: 1998 });
  // A verse printed under a source label is sung: a missing sticheron is an error, never a skip.
  assert.throws(() => feast(P('feast sticheron 8'), ''), /Lord, I have cried: verse 8 has no sticheron after it/);
  assert.throws(() => feast(P('also feast sticheron 4'), ''), /Lord, I have cried: verse 4 has no sticheron after it/);
  assert.throws(() => feast(VERSE(9, 'unsung verse 9 words'), VERSE(11, 'unsung verse 9 words')),
    /Lord, I have cried: verse 11 after verse 10/);
});

test('an undated feast file: New Testament readings headed "Readings", a feast of the Theotokos\'s Aposticha, labels set as headings or centred', () => {
  const f = convert(undatedFeast(), 'Dec 03 VESP.rtf', { year: 1998 });
  assert.ok(!('Old Testament Readings' in f.sections));
  assert.deepStrictEqual(texts(f.sections.Readings), [
    'keep ot-1-wisdom', 'The reading from the Acts of Nobody.', 'attend words', '6:1-7', 'first passage body',
    'keep ot-2-wisdom', 'Reading from the Epistle of Nobody', 'attend words', '7:1-2', 'second passage body']);
  assert.deepStrictEqual(f.sections.Readings.filter(b => b.label).map(b => b.label), ['The First Passage', 'The Second Passage']);
  assert.strictEqual(f.sections.Aposticha[0].text, 'The Aposticha for the Nativity of the Theotokos, Tone 4:');
  assert.strictEqual(classifyVespers('APOSTICHA FOR THE NATIVITY OF THE THEOTOKOS IN TONE FOUR').kind, 'aposticha',
    'THEOTOKOS is not "corrected" to THEOTOKION');
  assert.strictEqual(classifyVespers('APOLYTIKIA AND THEOTOKION OF THE DAY FROM THE HOROLOGION').kind, 'apolytikion');
  assert.strictEqual(classifyVespers('LENTEN APOLYTIKIA AND THEOTOKION IN TONE FIVE').kind, 'apolytikion');
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Apolytikia and Theotokion of the Day from the Horologion:',
    'apostles apolytikion words', 'Glory placeholder.', 'saint apolytikion words', 'Both now placeholder.', 'day theotokion words']);
  assert.deepStrictEqual(f.sections.Troparia.filter(b => b.type === 'hymn').map(b => [b.label, b.tone]), [
    ['For the Apostles in Tone Three', 3], ['For St. Nobody in Tone Four', 4], ['Theotokion in Tone Four', 4]]);
});

test('a bilingual Saturday: English by language in either column, centred bold headings, Arabic (also in a Latin font) dropped', () => {
  const f = convert(bilingualSaturday(), 'Jan 09 1999 Bilingual VESP.rtf');
  assert.strictEqual(f.variant, 'bilingual');
  assert.strictEqual(f.tone, 8);
  assert.deepStrictEqual(Object.keys(f.sections), ['Lord, I Have Cried', 'Evening Prokeimenon', 'Old Testament Readings',
    'Aposticha', 'Troparia', 'Dismissal']);
  const lic = f.sections['Lord, I Have Cried'];
  assert.strictEqual(lic[0].text, '"O Lord, I Have Cried", Tone 8:');
  assert.deepStrictEqual(lic.filter(b => b.type === 'verse').map(b => b.n), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.deepStrictEqual(lic.filter(b => b.type === 'hymn' && !b.role).map(b => b.label).filter((x, i, a) => a.indexOf(x) === i),
    ['For the Resurrection in Tone Eight', 'For St. Nobody in Tone Four'], 'a centred bold mixed-case line is a source label');
  assert.deepStrictEqual(lic.slice(-6).map(b => [b.type, b.text, b.role || null]), [
    ['rubric', 'Doxasticon for St. Nobody, Tone 6:', null],
    ['doxology', 'Glory to the Father, and to the Son, and to the Holy Spirit.', null],   // printed upright
    ['hymn', 'lic doxastikon words', 'doxastikon'],
    ['rubric', 'Theotokion from Menaion, Tone 8:', null],                               // a mixed-case heading
    ['doxology', 'Both now and ever, and unto ages of ages. Amen.', null],
    ['hymn', 'dogmatikon words', 'theotokion']]);
  assert.deepStrictEqual(texts(f.sections['Evening Prokeimenon']).slice(2), ['Saturday Prokeimenon, Tone 6:',
    'bilingual refrain words.', 'first bilingual verse words.', 'bilingual refrain words.',
    'second bilingual verse words.', 'bilingual refrain words.']);
  assert.deepStrictEqual(texts(f.sections['Old Testament Readings']),
    ['keep ot-1-wisdom', 'The Reading is from Nobody', 'wisdom words', '1:2-3', 'first reading body'],
    'the Arabic column\'s letterless reference is dropped with its cell');
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Resurrectional Apolytikion, Tone 8:', 'resurrection apolytikion words',
    'Apolytikia for St. Nobody:', 'first saint apolytikion words',
    'Glory to the Father, and to the Son, and to the Holy Spirit.', 'second saint apolytikion words',
    'Resurrectional Theotokion, Tone 4:', 'Both now and ever, and unto ages of ages. Amen.', 'resurrectional theotokion words']);
  assert.deepStrictEqual(f.sections.Troparia.filter(b => b.type === 'hymn').map(b => [b.tone, b.melody || null, b.role]), [
    [8, null, 'resurrection'], [3, 'first apolytikion melody', 'proper'], [5, 'second apolytikion melody', 'proper'],
    [4, 'theotokion melody', 'theotokion']], '"TONE THREE *melody*" sets the next hymn; a heading\'s melody need not be bold');
  assert.deepStrictEqual(texts(f.sections.Dismissal).slice(8), ['May phi, through chi.', 'Amen.']);
  assert.match(f._notice, /^These texts have been prepared by the Department of Liturgics/);
  const all = JSON.stringify(f);
  assert.ok(!/[؀-ۿ]/.test(all), 'no Arabic');
  assert.ok(!/[À-ÿ]{2}/.test(all), 'no Arabic decoded as Latin letters');
  assert.ok(!all.includes('14:10-21'));
  // A centred line that is not bold is no bilingual heading: the rule is the bold.
  const notBold = bilingualSaturday().replace('\\b\\insrsid1234\\hich\\af0\\dbch\\af0\\loch\\f0 \\u8220?O LORD',
    '\\insrsid1234\\hich\\af0\\dbch\\af0\\loch\\f0 \\u8220?O LORD');
  assert.notStrictEqual(notBold, bilingualSaturday());
  assert.throws(() => convert(notBold, 'Jan 09 1999 Bilingual VESP.rtf'), /missing: Lord, I have cried|outside Lord I have cried/);
});

test('a bilingual LITART of a feast: English in the first column, the title after the bare day, tones on their own lines', () => {
  assert.throws(() => convert(bilingualLitart(), 'Dec 24 Bilingual LITART.rtf'), /--year/);
  const f = convert(bilingualLitart(), 'Dec 24 Bilingual LITART.rtf', { year: 1999 });
  assert.strictEqual(f.title, 'The Synthetic Nativity');
  assert.deepStrictEqual(f.header, ['December 24', 'The Service of the Litia and Artoklasia', 'The Synthetic Nativity']);
  const lit = f.sections['Litia and Artoklasia'];
  assert.deepStrictEqual(texts(lit), [
    'Doxastica of the Litia Procession, Tone 5:',
    'Glory to the Father, and to the Son, and to the Holy Spirit.', 'litia doxastikon words',
    'Both now and ever, and unto ages of ages. Amen.', 'litia theotokion words',
    'The Litia:', 'litia petition one', 'Lord, have mercy.', 'litia petition two', 'Lord, have mercy.',
    'litia exclamation words', 'Amen.',
    'The Peace:', 'peace words', 'spirit words',
    'The Intercession:', 'intercession words', 'Amen.',
    'The Artoklasia:', 'Theotokion, Tone 5:', 'first half words', 'second half words', 'blessing of loaves words', 'Amen.',
    'Troparion, Tone 7:', 'troparion words']);
  assert.deepStrictEqual(lit.filter(b => b.type === 'hymn').slice(0, 2).map(b => b.tone), [5, 6],
    '"In Tone Six" before the theotokion is its tone');
  assert.deepStrictEqual(lit.filter(b => b.repeat || b.note).map(b => [b.text, b.repeat || null, b.note || null]), [
    ['Lord, have mercy.', 'thrice', null], ['Lord, have mercy.', 'forty times', null], ['Amen.', null, 'for each petition']],
    'the rubric after an answer is kept out of the sung text');
  assert.ok(!/[؀-ۿ]/.test(JSON.stringify(f)), 'no Arabic');
});

test('a spoken parenthesis stays in the text; only the Guide\'s rubric forms are taken out', () => {
  const src = litart().replace(SPK('Deacon', run('litia petition one')),
    SPK('Deacon', run('litia petition one (and for the synthetic servants, NN.)')));
  const lit = convert(src, 'Jan 09 1999 LITART.rtf').sections['Litia and Artoklasia'];
  assert.ok(lit.some(b => b.text === 'litia petition one (and for the synthetic servants, NN.)'));
  const lenten = convert(lentenSunday().replace(P('lenten troparion two'), P('lenten troparion two (The clergy and people prostrate.)')),
    'Mar 14 1999 VESP.rtf');
  const t2 = lenten.sections.Troparia.find(b => /lenten troparion two/.test(b.text || ''));
  assert.deepStrictEqual([t2.text, t2.note], ['lenten troparion two', 'The clergy and people prostrate.']);
});

test('Forgiveness Sunday evening (GL-098): the rite placed after the Dismissal, whole, its rubrics where printed', () => {
  const f = convert(lentenSunday({ forgiveness: true }), 'Mar 14 1999 VESP.rtf');
  const rite = f.sections[FORGIVENESS_SECTION];
  assert.deepStrictEqual(rite.map(b => [b.text, b.role || b.type, b.speaker]), [
    ['A synthetic rubric about the exchange of forgiveness.', 'rubric', null],
    ['Theotokion, Tone 2:', 'rubric', null],
    ['forgiveness theotokion words', 'theotokion', 'choir'],
    ['A synthetic rubric about the end of the exchange.', 'rubric', null],
    ['forgiveness blessing words', 'prayer', 'priest'],
    ['Amen.', 'response', 'choir']]);
  assert.strictEqual(rite[2].melody, 'forgiveness melody');
  assert.strictEqual(rite[2].tone, 2);
  assert.deepStrictEqual(f.placement[f.placement.length - 1], { section: FORGIVENESS_SECTION, after: 'Dismissal' });
  const keys = Object.keys(f.sections);
  assert.strictEqual(keys[keys.length - 1], FORGIVENESS_SECTION, 'keyed after its anchor, the Dismissal');
  assert.deepStrictEqual(f.unplaced, [], 'nothing left unplaced');
  assert.ok(!/forgiveness|exchange/.test(JSON.stringify(f.instructions)), 'the rite\'s rubrics are in the rite, not kept out');
  assert.deepStrictEqual(texts(f.sections.Dismissal).slice(8), ['May chi, through psi.', 'Amen.'], 'the Vespers dismissal is unchanged');
  // Printed before the dismissal, the rite has nowhere to go: the run stops.
  const early = lentenSunday().replace(H('THE DISMISSAL'),
    `${H('THE CEREMONY OF MUTUAL FORGIVENESS')}${P('x')}${H('THE DISMISSAL')}`);
  assert.throws(() => convert(early, 'Mar 14 1999 VESP.rtf'), /"THE CEREMONY OF MUTUAL FORGIVENESS" before the dismissal/);
});

test('a Soul Saturday eve sung with "Alleluia" in the prokeimenon\'s place: the Alleluia and its verses', () => {
  const f = convert(soulSaturdayEve({ alleluia: true }), 'Feb 12 1999 VESP.rtf');
  assert.deepStrictEqual(texts(f.sections['Evening Prokeimenon']), ['keep prok-intro', 'keep prok-response',
    '"Alleluia", Tone 8:', 'alleluia words.', 'first departed verse words.', 'second departed verse words.']);
  assert.strictEqual(classifyVespers('“ALLELUIA” IN TONE EIGHT').kind, 'prokeimenon');
});

test('shapes the 2026 files have that are not built stop the run by name', () => {
  // Two Aposticha sets, each with its own Glory: the parish sings one (Oct 05 VESP).
  const twoSets = saturdayGreat().replace(H('THE HYMN OF ST. SIMEON THE GOD-RECEIVER'),
    `${H('APOSTICHA FOR ST. OTHER IN TONE FOUR')}${P('other aposticha 0')}${VERSE(1, 'other verse 1')}${P('other aposticha 1')}`
    + `${H('DOXASTICON FOR ST. OTHER IN TONE SIX')}${GLORY()}${P('other doxastikon')}${H('THE HYMN OF ST. SIMEON THE GOD-RECEIVER')}`);
  assert.throws(() => convert(twoSets, 'Jan 09 1999 VESP.rtf'), /two Aposticha sets, each with its own Glory \(alternatives\)/);
  // Lenten weekday Vespers: a prokeimenon before each reading (Mar 23 2026 VESP).
  assert.throws(() => convert(feastEve().replace(C('The Second Reading'),
    `${C('The Second Reading')}${SPK('Deacon', run('The evening prokeimenon!'))}`), 'Oct 24 1999 VESP.rtf'),
  /a prokeimenon among the readings \(Lenten weekday Vespers\)/);
});

test('a single reading printed with no "The First Reading" over it: the deacon\'s lines before it are its own', () => {
  const f = convert(feastEve().replace(C('The First Reading'), `${C('(For a synthetic day)')}${SPK('Deacon', run('wisdom first words'))}`),
    'Oct 24 1999 VESP.rtf');
  const ot = f.sections['Old Testament Readings'];
  assert.deepStrictEqual(texts(ot).slice(0, 4), ['wisdom first words', 'The reading from Nobody.', 'keep ot-1-attend', '1:1-3']);
  assert.ok(f.instructions.some(x => x.text === '(For a synthetic day)'), 'the "(For …)" line is kept out of the text');
});
