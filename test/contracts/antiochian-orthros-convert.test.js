'use strict';

// Contract (GL-080): the Guide converter reads the Orthros (ORTHROS) files:
// each part lands in its base Matins section, in printed order; the parts
// whose base section is split (kathisma hymns, kontakion, katavasiae) or
// missing (hypakoe, synaxarion) are kept whole and unplaced, never moved; and
// an unknown heading, a full canon, odes out of order or an uncounted verse
// still stop the run. One synthetic fixture per variant in
// projects/antiochian-liturgy/research/guide-inventory.md (A.3, C.2-C.5) and
// research/other-services.md (4): Sunday, Festal (a weekday Great Feast),
// Daily (a Saturday minor feast), a Soul Saturday, a Triodion Sunday, a
// Pentecostarion Sunday and a bilingual Sunday. Every word in the fixtures is
// made up (the real texts are licensed and never enter git).

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { toPropers, nameInfo, dateFor } = require('../../scripts/antiochian-convert');
const { classifyOrthros, UNPLACED, BASE_CLOSING_PRAYERS } = require('../../scripts/lib/antiochian-orthros');
const { BASE_DISMISSAL_LEAD } = require('../../scripts/lib/antiochian-vespers');
const { checkPropers } = require('../../scripts/antiochian-check');
const { applyJurisdictionPropers } = require('../../server-lib/overlays/jurisdiction-propers');
// The Gospel's words are the KJV's for the printed reference, a verse a paragraph (GL-152).
const { versesOf, parseRef } = require('../../scripts/lib/kjv');
const kjv = (book, ref) => versesOf(parseRef(ref, book)).map(v => v.text).join('\n\n');
const JOHN = 'The reading from the Holy Gospel according to St. John.';
const { PROPERS_NAMES } = require('../../server-lib/search/service-catalog');
const { run, para, H, C, P, I, SPK, VERSE } = require('../fixtures/antiochian/read-files');
const {
  ODE, ODE_MARKS, sundayOrthros, festalOrthros, dailyOrthros, soulSaturdayOrthros, triodionSunday, pentecostarionSunday,
  bilingualOrthros, sunday2026, paschalSunday2026, bilingualSunday2026,
} = require('../fixtures/antiochian/orthros-files');

const texts = (entries) => entries.map(e => e.text || `keep ${e.keep || e.keepPrefix}`);
const convert = (rtf, name, opts = {}) => toPropers(rtf, name, opts);
const SHAPES = () => [
  ['Sunday Orthros', convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf')],
  ['Festal Orthros', convert(festalOrthros(), 'Aug 06 ORTHROS.rtf', { year: 1999 })],
  ['Daily Orthros', convert(dailyOrthros(), 'Feb 06 1999 ORTHROS.rtf')],
  ['Soul Saturday Orthros', convert(soulSaturdayOrthros(), 'Feb 13 1999 ORTHROS.rtf')],
  ['Triodion Sunday', convert(triodionSunday(), 'Feb 21 1999 ORTHROS.rtf')],
  ['Pentecostarion Sunday', convert(pentecostarionSunday(), 'Synthetic-Sunday-of-Pascha ORTHROS.rtf', { date: '1999-05-02' })],
  ['bilingual Sunday', convert(bilingualOrthros(), 'Dec 19 1999 Bilingual ORTHROS.rtf')],
  ['2026-shape Sunday', convert(sunday2026(), 'Mar 14 1999 ORTHROS.rtf')],
  ['2026-shape Paschal Sunday', convert(paschalSunday2026(), 'May 02 1999 ORTHROS.rtf')],
  ['2026-shape bilingual Sunday', convert(bilingualSunday2026(), 'Aug 15 1999 Bilingual ORTHROS.rtf')],
];
const unplaced = (f, part) => f.unplaced.find(u => u.part === part);

// ── Each variant, by position ─────────────────────────────────────────────────

test('Sunday Orthros: header, God is the Lord with its (Refrain)s, troparia with the patron slot, in printed order', () => {
  const f = convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf');
  assert.deepStrictEqual([f.service, f.date, f.orthros, f.tone, f.eothinon, f.title, f.headerDate],
    ['matins', '1999-01-10', 'sunday', 3, 3, 'Synthetic Sunday after Nothing', '1999-01-10']);
  assert.deepStrictEqual(f.commemorations, ['Synthetic commemoration']);
  assert.deepStrictEqual(texts(f.sections['God is the Lord']), [
    '"God Is the Lord", Tone 3:', 'god is the lord refrain words',
    'gitl verse one', 'god is the lord refrain words', 'gitl verse two', 'god is the lord refrain words',
    'gitl verse three', 'god is the lord refrain words', 'gitl verse four', 'god is the lord refrain words']);
  const gitl = f.sections['God is the Lord'];
  assert.deepStrictEqual(gitl.filter(b => b.type === 'verse').map(b => b.n), [1, 2, 3, 4]);
  assert.strictEqual(gitl[1].speaker, 'deacon');
  assert.ok(gitl.filter(b => b.type === 'hymn').every(b => b.speaker === 'choir' && b.tone === 3));
  const trop = f.sections.Troparia;
  assert.deepStrictEqual(texts(trop), [
    'Resurrectional Apolytikion, Tone 3:', 'resurrection apolytikion words',
    'Now sing the apolytikion of the patron saint of the church.',
    'Apolytikion of St. Nobody, Tone 4:', 'Glory placeholder.', 'saint apolytikion words',
    'Theotokion, Tone 4:', 'Both now placeholder.', 'dismissal theotokion words']);
  assert.strictEqual(trop[2].slot, 'patron', 'the patron rubric is a SLOT, between the resurrection and the saint');
  assert.strictEqual(f.patron.troparion, true);
  assert.deepStrictEqual(trop.filter(b => b.type === 'hymn').map(b => b.role), ['resurrection', 'proper', 'theotokion']);
});

test('Sunday Orthros: anavathmoi, prokeimenon, Eothinon Gospel, troparia after Psalm 50, by position', () => {
  const f = convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf');
  const anav = f.sections['Antiphons of Degrees'];
  assert.deepStrictEqual(texts(anav), ['Anabathmoi from the Octoechos, Tone 3:', 'first antiphon words',
    'Glory placeholder. Both now placeholder.', 'first antiphon glory words', 'second antiphon words']);
  assert.deepStrictEqual(anav.filter(b => b.type === 'hymn').map(b => b.label), ['First Antiphon', 'First Antiphon', 'Second Antiphon']);
  assert.deepStrictEqual(texts(f.sections['Matins Prokeimenon']), ['keep mat-prok-intro',
    'Resurrectional Prokeimenon, Tone 3:', 'prokeimenon refrain words', 'prokeimenon stichos words', 'prokeimenon refrain words']);
  assert.strictEqual(f.sections['Matins Prokeimenon'][2].repeat, 'twice');
  const gos = f.sections['Matins Gospel'];
  assert.deepStrictEqual(texts(gos), ['keep gospel-intro', 'keep gospel-response', 'keep gospel-excl', 'keep gospel-amen',
    'accounted worthy words', 'lord have mercy words', 'peace be unto all words', 'and to thy spirit words',
    '6:7-8', JOHN, 'glory to thee words',
    kjv('JHN', '6:7-8'), 'glory to thee after words']);
  const title = gos.find(b => b.id === 'j-mgos-title');
  assert.deepStrictEqual([title.speaker, title.eothinon], ['priest', 3]);
  assert.strictEqual(gos.find(b => b.text === 'lord have mercy words').repeat, 'thrice');
  assert.strictEqual(gos.find(b => b.id === 'j-mgos-text').label, 'King James Version');
  assert.deepStrictEqual(texts(f.sections['Post-Gospel Stichera']), ['Troparia After Psalm 50, Tone 6:',
    'Glory placeholder.', 'first after-fifty troparion', 'Both now placeholder.', 'second after-fifty troparion',
    'have mercy stichos words', 'after-fifty idiomelon words', 'keep pg-petition']);
});

test('Sunday Orthros: Magnifications, exaposteilarion, Praises 1→8 with a (twice), Doxasticon, Theotokion, the troparion after the Great Doxology', () => {
  const f = convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf');
  assert.deepStrictEqual(texts(f.sections.Magnificat), ['Magnifications, Tone 2:', 'let us magnify words',
    'magnificat verse one', 'more honourable words', 'magnificat verse two', 'more honourable words',
    'magnificat verse three', 'more honourable words'], 'the priest\'s line is not the refrain; (Refrain) and a bare Refrain repeat it');
  assert.deepStrictEqual(texts(f.sections.Exapostilarion), ['The Third Eothinon Exaposteilarion:',
    'eothinon exaposteilarion words', 'Theotokion, Tone 2:', 'Glory placeholder. Both now placeholder.', 'exaposteilarion theotokion words']);
  const lauds = f.sections.Lauds;
  assert.deepStrictEqual(lauds.filter(b => b.type === 'verse').map(b => b.n), [1, 2, 3, 4, 5, 6, 7, 8]);
  const after = (n) => lauds[lauds.findIndex(b => b.type === 'verse' && b.n === n) + 1];
  assert.strictEqual(after(5).repeat, 'twice');
  assert.strictEqual(after(6).type, 'verse', 'verse 6 is sung to the (twice) above it');
  assert.strictEqual(after(1).label, 'For the Resurrection from the Octoechos in Tone Three');
  assert.strictEqual(after(7).label, 'For the Anastasima from the Octoechos in Tone Three');
  assert.deepStrictEqual(texts(lauds.slice(-6)), ['Doxasticon for the Eothinon, Tone 6:', 'Glory placeholder.',
    'eothinon doxastikon words', 'Theotokion, Tone 2:', 'Both now placeholder.', 'most blessed theotokion words']);
  assert.ok(!lauds.some(b => /let every breath praise|praise him words/.test(b.text || '')), 'the psalm lines are not sung as stichera');
  assert.deepStrictEqual(texts(f.fixed.praisesPsalms.blocks), ['let every breath praise words', 'praise him words']);
  assert.deepStrictEqual(texts(f.sections['Great Doxology']), ['The Great Doxology, Tone 6:',
    'keep glory-shown-light', 'keep great-doxology', 'keep great-doxology-trisagion',
    'Resurrectional Troparion, Tone 4:', 'troparion after the doxology words']);
  assert.deepStrictEqual(f.doxology, { great: true, tone: 6 });
  assert.ok(!('Dismissal' in f.sections), 'a Sunday file runs into the Liturgy: no dismissal (GL-082)');
  assert.ok(f.instructions.some(i => /Divine Liturgy follows/.test(i.text)));
});

test('Sunday Orthros: kathisma hymns, hypakoe, kontakion and oikos, synaxarion and katavasiae are kept whole and UNPLACED', () => {
  const f = convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf');
  assert.deepStrictEqual(f.unplaced.map(u => u.part), ['sessional', 'hypakoe', 'kontakia', 'synaxarion', 'katavasiae']);
  for (const u of f.unplaced) {
    assert.strictEqual(u.placed, false);
    assert.deepStrictEqual([u.target, u.why], [UNPLACED[u.part].target, UNPLACED[u.part].why]);
  }
  const ses = unplaced(f, 'sessional').blocks;
  assert.deepStrictEqual(ses.filter(b => b.type === 'hymn').map(b => [b.text, b.label]), [
    ['first kathisma hymn words', 'First Kathisma'], ['second kathisma hymn words', 'First Kathisma'],
    ['first kathisma theotokion words', 'First Kathisma'], ['third kathisma hymn words', 'Second Kathisma'],
    ['second kathisma theotokion words', 'Second Kathisma']]);
  const hyp = unplaced(f, 'hypakoe').blocks;
  assert.deepStrictEqual([hyp[0].text, hyp[0].read, hyp[1].tone], ['Resurrectional Hypakoe, Tone 3:', true, 3]);
  assert.deepStrictEqual(texts(unplaced(f, 'kontakia').blocks), ['Resurrectional Kontakion and Oikos, Tone 3:',
    'resurrection kontakion words', 'resurrection oikos words']);
  assert.strictEqual(unplaced(f, 'kontakia').blocks[2].label, 'Oikos');
  assert.deepStrictEqual(unplaced(f, 'synaxarion').blocks.slice(1).map(b => b.text), ['synaxarion verse words', 'synaxarion words']);
  const kat = unplaced(f, 'katavasiae').blocks;
  assert.deepStrictEqual(kat.filter(b => b.ode).map(b => b.ode), [1, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(kat.filter(b => b.ode).every(b => b.tone === 1 && b.text === `katavasia ${b.ode} words`));
  for (const name of ['Kathisma 1', 'Kathisma 2', 'Kontakion', 'Canon']) assert.ok(!(name in f.sections), name);
});

test('Sunday Orthros: the printed fixed parts go to `fixed`, placed in no section (GL-083)', () => {
  const f = convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf');
  assert.deepStrictEqual(Object.keys(f.fixed), ['opening', 'psalm19', 'psalm20', 'trisagionPrayers', 'litany',
    'sixPsalms', 'psalm3', 'psalm142', 'greatLitany', 'littleLitany', 'littleLitany-2', 'evlogetaria', 'letEveryBreath',
    'havingBeheld', 'psalm50', 'intercession', 'holyIsTheLord', 'greatDoxology', 'praisesPsalms']);
  assert.ok(Object.values(f.fixed).every(x => x.placed === false));
  assert.deepStrictEqual(texts(f.fixed.opening.blocks), ['opening blessing words', 'Amen.']);
  assert.strictEqual(f.fixed.intercession.blocks[1].repeat, 'twelve times');
  const sectionTexts = Object.values(f.sections).flat().map(e => e.text).filter(Boolean).join('\n');
  for (const words of ['psalm fifty words', 'great doxology words', 'let every breath words', 'having beheld words',
    'intercession words', 'little litany words', 'opening blessing words']) {
    assert.ok(!sectionTexts.includes(words), `${words} is fixed text, not a section's`);
  }
});

test('Festal Orthros (undated feast file): polyeleos and the festal ninth ode unplaced, the feast\'s Gospel, Praises with a (twice), dismissal with its patron slot', () => {
  const f = convert(festalOrthros(), 'Aug 06 ORTHROS.rtf', { year: 1999 });
  assert.deepStrictEqual([f.date, f.orthros, f.tone, f.eothinon, f.headerDate, f.file.family], ['1999-08-06', 'festal', null, null, null, 'mmdd']);
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Apolytikion of the Synthetic Feast, Tone 7:', 'feast apolytikion words']);
  assert.strictEqual(f.sections.Troparia[1].repeat, 'thrice');
  assert.deepStrictEqual(f.unplaced.map(u => u.part), ['sessional', 'polyeleos', 'kontakia', 'katavasiae', 'ninthOde']);
  assert.deepStrictEqual(unplaced(f, 'polyeleos').headings, ['The Polyeleos', 'The Magnification of the Feast'],
    'a magnification BEFORE the Gospel is the polyeleos');
  assert.deepStrictEqual(texts(unplaced(f, 'ninthOde').blocks), ['The Ninth Ode of the Feast:',
    'ninth ode megalynarion words', 'ninth ode heirmos words']);
  assert.deepStrictEqual(unplaced(f, 'kontakia').headings, ['Kontakion of the Feast', 'Oikos'], 'a caps OIKOS heading stays in the kontakion part');
  assert.ok(!('Magnificat' in f.sections), 'the festal ninth ode replaces the Magnifications');
  const gos = f.sections['Matins Gospel'];
  assert.deepStrictEqual(texts(gos).slice(4), ['17:1-9', JOHN, kjv('JHN', '17:1-9')]);
  assert.strictEqual(gos.find(b => b.id === 'j-mgos-title').for, 'For the Feast');
  const lauds = f.sections.Lauds;
  assert.deepStrictEqual(lauds.filter(b => b.type === 'verse').map(b => b.n), [1, 2, 3, 4]);
  assert.deepStrictEqual(texts(f.sections['Great Doxology']).slice(-2), ['Troparion, Tone 7:', 'feast troparion after the doxology']);
  const dis = f.sections.Dismissal;
  assert.deepStrictEqual(texts(dis), [...BASE_DISMISSAL_LEAD.map(id => `keep ${id}`),
    'May kappa, through (patron saint of the church) and mu.', 'Amen.']);
  assert.deepStrictEqual(dis.find(b => b.slots).slots, [{ name: 'patron', text: '(patron saint of the church)' }]);
  assert.strictEqual(f.patron.dismissal, true);
  assert.deepStrictEqual(texts(f.dismissalLead.blocks), ['lead wisdom words', 'lead answer words']);
  assert.ok(f.fixed.ferventLitany && f.fixed.supplicationLitany);
});

test('Daily Orthros (Saturday): God is the Lord as a heading only keeps the base verses; Little Doxology; Aposticha and the closing troparion', () => {
  const f = convert(dailyOrthros(), 'Feb 06 1999 ORTHROS.rtf');
  assert.deepStrictEqual([f.orthros, f.tone, f.eothinon], ['daily', 2, null]);
  assert.deepStrictEqual(texts(f.sections['God is the Lord']), ['"God Is the Lord", Tone 8:', 'keep gitl-']);
  assert.ok(f.instructions.some(i => /Sung as usual/.test(i.text)));
  assert.ok(!('Great Doxology' in f.sections), 'the Little Doxology: the base\'s own section stays');
  assert.deepStrictEqual(f.doxology, { great: false, tone: null });
  assert.ok(f.fixed.littleDoxology);
  assert.deepStrictEqual(f.sections.Lauds.filter(b => b.type === 'verse').map(b => b.n), [4, 5, 6, 7], 'weekday Praises start part-way');
  assert.deepStrictEqual(texts(f.sections.Aposticha), ['Aposticha from the Octoechos, Tone 2:', 'minor aposticha 0',
    'minor aposticha verse 1', 'minor aposticha 1', 'minor aposticha verse 2', 'minor aposticha 2',
    'Doxasticon for St. Minor, Tone 6:', 'Glory placeholder. Both now placeholder.', 'minor aposticha doxastikon']);
  assert.deepStrictEqual(texts(f.sections['Closing Prayers']), [...BASE_CLOSING_PRAYERS.map(id => `keep ${id}`),
    'Apolytikion of St. Minor, Tone 8:', 'minor closing apolytikion words']);
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Apolytikion of St. Minor, Tone 8:', 'minor apolytikion words',
    'Theotokion, Tone 8:', 'Glory placeholder. Both now placeholder.', 'minor theotokion words'],
  'the apolytikion after "God is the Lord" and the one after the Aposticha go to different sections');
  assert.ok(!('Matins Gospel' in f.sections) && !('Matins Prokeimenon' in f.sections));
  assert.deepStrictEqual(texts(f.sections.Dismissal).slice(-2), ['May nu, through xi.', 'keep dis-amen']);
});

test('Soul Saturday Orthros: "Alleluia" in the God-is-the-Lord slot, each departed troparion its own hymn, Kathisma 17 fixed, memorial Trisagion unplaced', () => {
  const f = convert(soulSaturdayOrthros(), 'Feb 13 1999 ORTHROS.rtf');
  assert.strictEqual(f.orthros, 'saturday');
  const gitl = f.sections['God is the Lord'];
  assert.deepStrictEqual([gitl[0].text, gitl[0].alleluia], ['"Alleluia", Tone 8:', true]);
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Troparia for the Departed, Tone 8:', 'first departed troparion',
    'second departed troparion', 'Glory placeholder. Both now placeholder.', 'departed theotokion words']);
  assert.deepStrictEqual(f.sections.Troparia.filter(b => b.type === 'hymn').map(b => b.role), ['departed', 'departed', 'departed']);
  for (const key of ['kathismaPsalter', 'evlogetariaDeparted', 'departedLitany', 'littleDoxology']) assert.ok(f.fixed[key], key);
  assert.deepStrictEqual(texts(f.sections['Closing Prayers']).slice(-2), ['Apolytikion for the Departed, Tone 8:', 'departed closing troparion']);
  assert.deepStrictEqual(texts(f.sections.Aposticha).slice(-6), ['Doxasticon for the Departed, Tone 8:', 'Glory placeholder.',
    'departed doxastikon', 'Theotokion, Tone 8:', 'Both now placeholder.', 'departed aposticha theotokion']);
  assert.strictEqual(f.memorial.placed, false);
  assert.deepStrictEqual(f.memorial.blocks.map(b => b.text), ['The Memorial Trisagion for the Departed:',
    'Troparia for the Departed, Tone 4:', 'first memorial troparion', 'The Litany for the Departed:', 'memorial petition words',
    'The Dismissal:', 'May omega, through alpha.', 'Amen.']);
  assert.ok(!('Dismissal' in f.sections), 'the memorial\'s dismissal is not the Orthros dismissal');
});

test('Triodion Sunday: "Open to me the doors" in the after-Psalm-50 section, a two-line Gospel title and a wrapped heading, Ode 2', () => {
  const f = convert(triodionSunday(), 'Feb 21 1999 ORTHROS.rtf');
  assert.deepStrictEqual(texts(f.sections['Post-Gospel Stichera']), ['Open to Me the Doors of Repentance:',
    'Glory placeholder.', 'open the doors words', 'Both now placeholder.', 'path of salvation words',
    'have mercy stichos words', 'multitude of my sins words', 'keep pg-petition']);
  assert.deepStrictEqual(texts(f.sections['Matins Gospel']).slice(4), ['1:2', JOHN, kjv('JHN', '1:2')]);
  assert.deepStrictEqual(unplaced(f, 'sessional').headings, ['Resurrectional Kathismata Hymns']);
  assert.strictEqual(unplaced(f, 'sessional').blocks[0].text, 'Resurrectional Kathismata Hymns, Tone 1:');
  assert.deepStrictEqual(unplaced(f, 'katavasiae').blocks.filter(b => b.ode).map(b => b.ode), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepStrictEqual(f.sections['God is the Lord'][0].text, '"God Is the Lord", Tone 1:');
});

test('Pentecostarion Sunday (named file): arrangements note, "Christ is risen" fixed, the hypakoe of Pascha unplaced, Paschal katavasiae', () => {
  const f = convert(pentecostarionSunday(), 'Synthetic-Sunday-of-Pascha ORTHROS.rtf', { date: '1999-05-02' });
  assert.deepStrictEqual([f.date, f.orthros, f.file.family], ['1999-05-02', 'sunday', 'named']);
  assert.deepStrictEqual(f.notes.map(n => n.heading), ['Various Arrangements of "Christ Is Risen"']);
  assert.ok(f.fixed.christIsRisen && f.fixed.havingBeheld);
  const hyp = unplaced(f, 'hypakoe');
  assert.deepStrictEqual([hyp.blocks[0].text, hyp.blocks[0].read], ['The Hypakoe of Pascha, Tone 4:', true]);
  const odes = unplaced(f, 'katavasiae').blocks.filter(b => b.ode);
  assert.deepStrictEqual(odes.map(b => [b.ode, b.mark]), [[1, '1'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7'], [8, '8'], [9, '9']]);
  assert.strictEqual(odes[7].text, 'paschal katavasia 9\na second paragraph of the ninth', 'a paragraph without "Ode N" continues the ode');
  assert.ok(!('Magnificat' in f.sections));
});

test('bilingual Sunday Orthros: the English column only, no Arabic anywhere', () => {
  const f = convert(bilingualOrthros(), 'Dec 19 1999 Bilingual ORTHROS.rtf');
  assert.deepStrictEqual([f.variant, f.file.bilingual, f.tone, f.eothinon], ['bilingual', true, 2, 2]);
  assert.deepStrictEqual(texts(f.sections['God is the Lord']), ['"God Is the Lord", Tone 2:', 'english refrain words',
    'english verse words', 'english refrain words']);
  assert.deepStrictEqual(texts(f.sections['Matins Gospel']).slice(4), ['2:3', JOHN, kjv('JHN', '2:3')]);
  assert.ok(!/[\u0600-\u06FF]/.test(JSON.stringify(f)), 'no Arabic');
});

// ── Against the base ──────────────────────────────────────────────────────────

test('every keep in every Orthros shape names a block the Matins assembler emits; ids are unique', () => {
  const src = ['matins.js', 'common-parts/dismissal.js'].map(x => fs.readFileSync(path.join(ROOT, 'assemblers', x), 'utf8')).join('\n');
  for (const [shape, f] of SHAPES()) {
    assert.ok(PROPERS_NAMES.has(f.service), `${shape}: ${f.service} is a catalog propers name`);
    for (const e of Object.values(f.sections).flat().filter(x => x.keep || x.keepPrefix)) {
      const id = e.keep || e.keepPrefix;
      assert.ok(new RegExp(`['\`]${id}`).test(src), `${shape}: ${id}`);
    }
    const all = [...Object.values(f.sections).flat(), ...Object.values(f.fixed).flatMap(x => x.blocks),
      ...((f.memorial && f.memorial.blocks) || []), ...((f.dismissalLead && f.dismissalLead.blocks) || []),
      ...f.unplaced.flatMap(x => x.blocks)].filter(e => e.id).map(e => e.id);
    assert.strictEqual(new Set(all).size, all.length, `${shape}: ids are unique`);
    assert.deepStrictEqual(checkPropers(f).errors, [], shape);
  }
});

// The Sunday Matins the base assembles, by section run (a 2027 Sunday with a
// saint: Kathisma, Canon and Kontakion each split into several runs).
const sec = (section, ids) => ids.map(id => ({ id, section, text: id }));
const SUNDAY_BASE = () => [
  ...sec('The Peace Litany', ['gl-opening']),
  ...sec('God is the Lord', ['gitl-refrain', 'gitl-v0', 'gitl-rep-0']),
  ...sec('Troparia', ['trop-1', 'trop-glory', 'trop-saint']),
  ...sec('Kathisma 1', ['k2-rubric']), ...sec('Psalm 9', ['k2-ps9']), ...sec('Kathisma 1', ['k2-s0-sep0']),
  ...sec('Little Litany (after Kathisma 1)', ['ll-0-opening']), ...sec('Kathisma 1', ['sedalen-0']),
  ...sec('Polyeleios', ['poly-ps134-hd']),
  ...sec('Evlogitaria', ['evlog-refrain']),
  ...sec('Antiphons of Degrees', ['antiphons']),
  ...sec('Matins Prokeimenon', ['mat-prok-intro', 'mat-prok-refrain', 'mat-prok-verse', 'mat-prok-refrain-2']),
  ...sec('Let Everything That Breathes', ['let-everything']),
  ...sec('Matins Gospel', ['gospel-intro', 'gospel-response', 'gospel-excl', 'gospel-amen', 'gospel-reading']),
  ...sec('Having Beheld the Resurrection', ['having-beheld']),
  ...sec('Psalm 50', ['ps50']),
  ...sec('Post-Gospel Stichera', ['pg-glory', 'pg-sticheron', 'pg-petition', 'pg-petition-excl', 'pg-petition-amen']),
  ...sec('Canon', ['canon-ode1-irmos', 'canon-ode1-katav']), ...sec('Little Litany (after Ode 3)', ['canon-ll3-opening']),
  ...sec('Kontakion', ['canon-kontakion-ode3', 'canon-ikos-ode3']), ...sec('Canon', ['canon-ode4-katav']),
  ...sec('Little Litany (after Ode 6)', ['canon-ll6-opening']), ...sec('Kontakion', ['canon-kontakion', 'canon-ikos']),
  ...sec('Canon', ['canon-ode8-katav']), ...sec('Magnificat', ['mag-refrain-0', 'mag-verse-0']), ...sec('Canon', ['canon-ode9-katav']),
  ...sec('Exapostilarion', ['exapost-0']),
  ...sec('Lauds', ['lauds-verse-0', 'lauds-hymn-0', 'lauds-glory', 'lauds-doxastikon']),
  ...sec('Great Doxology', ['glory-shown-light', 'great-doxology', 'great-doxology-trisagion', 'trop-after-dox']),
  ...sec('Litany of Fervent Supplication', ['al-opening']),
  ...sec('Dismissal', [...BASE_DISMISSAL_LEAD, 'dis-proper', 'dis-amen']),
];

test('on a Sunday base the sections replace IN PLACE, and the split sections (Kathisma, Kontakion, Canon) are left exactly where they were', () => {
  const f = convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf');
  const base = SUNDAY_BASE();
  const { blocks, report } = applyJurisdictionPropers(base, f, { strict: true });
  assert.deepStrictEqual(report.skipped, []);
  assert.deepStrictEqual(report.missingKeeps, []);
  const runs = (bs) => { const o = []; for (const b of bs) if (o[o.length - 1] !== b.section) o.push(b.section); return o; };
  assert.deepStrictEqual(runs(blocks), runs(base), 'every section run stays where the base put it');
  const ids = blocks.map(b => b.id);
  const splitIds = base.filter(b => ['Kathisma 1', 'Psalm 9', 'Kontakion', 'Canon'].includes(b.section)).map(b => b.id);
  assert.deepStrictEqual(ids.filter(id => splitIds.includes(id)), splitIds, 'the split sections are untouched, in order');
  const at = (id) => ids.indexOf(id);
  assert.ok(at('gl-opening') < at('j-gitl-rubric') && at('j-gitl-rubric') < at('j-trop-rubric-0') && at('j-trop-rubric-0') < at('k2-rubric'));
  assert.ok(at('evlog-refrain') < at('j-anav-rubric-0') && at('j-anav-rubric-0') < at('mat-prok-intro'));
  assert.deepStrictEqual(ids.slice(at('mat-prok-intro'), at('mat-prok-intro') + 2), ['mat-prok-intro', 'j-mprok-rubric']);
  assert.deepStrictEqual(ids.slice(at('gospel-intro'), at('gospel-intro') + 5),
    ['gospel-intro', 'gospel-response', 'gospel-excl', 'gospel-amen', 'j-mgos-before-0']);
  assert.ok(at('j-mgos-text') < at('having-beheld'));
  assert.deepStrictEqual(ids.slice(at('pg-petition') - 1, at('pg-petition') + 3), ['j-pg-0-5', 'pg-petition', 'pg-petition-excl', 'pg-petition-amen']);
  assert.ok(at('canon-ode8-katav') < at('j-mag-rubric') && at('j-mag-rubric') < at('canon-ode9-katav'), 'the Magnifications between Ode 8 and Ode 9');
  assert.ok(at('j-exap-rubric-0') < at('j-praises-rubric-0') && at('j-praises-rubric-0') < at('glory-shown-light'));
  assert.deepStrictEqual(ids.slice(at('glory-shown-light') - 1, at('al-opening')), ['j-gdox-rubric', 'glory-shown-light',
    'great-doxology', 'great-doxology-trisagion', 'j-tad-rubric-0', 'j-tad-0-0']);
  for (const gone of ['gitl-refrain', 'trop-1', 'antiphons', 'mat-prok-refrain', 'gospel-reading', 'pg-glory', 'pg-sticheron',
    'mag-refrain-0', 'exapost-0', 'lauds-verse-0', 'lauds-doxastikon', 'trop-after-dox']) {
    assert.ok(!ids.includes(gone), `the OCA ${gone} is gone`);
  }
  assert.deepStrictEqual(ids.slice(at('dis-wisdom'), at('dis-wisdom') + 10), [...BASE_DISMISSAL_LEAD, 'dis-proper', 'dis-amen'],
    'no dismissal printed: the base one stays (GL-082 decides)');
});

test('a feast weekday base: the Kontakion stays after Ode 3 AND Ode 6; the Orthros sections land in place', () => {
  const f = convert(festalOrthros(), 'Aug 06 ORTHROS.rtf', { year: 1999 });
  const base = SUNDAY_BASE().filter(b => !['Antiphons of Degrees', 'Magnificat'].includes(b.section));
  const { blocks, report } = applyJurisdictionPropers(base, f, { strict: true });
  assert.deepStrictEqual(report.skipped, []);
  const ids = blocks.map(b => b.id);
  assert.ok(ids.indexOf('canon-kontakion-ode3') < ids.indexOf('canon-ode4-katav')
    && ids.indexOf('canon-ll6-opening') < ids.indexOf('canon-kontakion'), 'both Kontakion runs untouched');
  assert.ok(!ids.some(id => /^j-kontakia/.test(id)), 'the Guide\'s kontakion is not swapped into the split section');
  assert.deepStrictEqual(ids.slice(ids.indexOf('dis-wisdom'), ids.indexOf('dis-wisdom') + 10), [...BASE_DISMISSAL_LEAD, 'j-dis-0', 'j-dis-1']);
  assert.ok(!ids.includes('dis-proper'));
});

test('the propers check knows the Orthros variable sections', () => {
  const s = checkPropers(convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf'));
  assert.deepStrictEqual([s.errors, s.uncovered], [[], []]);
  assert.deepStrictEqual(s.mixed, ['Matins Prokeimenon', 'Matins Gospel', 'Post-Gospel Stichera', 'Great Doxology']);
  const d = checkPropers(convert(dailyOrthros(), 'Feb 06 1999 ORTHROS.rtf'));
  assert.deepStrictEqual(d.uncovered, ['Matins Prokeimenon', 'Matins Gospel', 'Post-Gospel Stichera', 'Great Doxology']);
  assert.ok(d.covered.includes('Aposticha') && d.covered.includes('Closing Prayers'));
});

// ── Refusals ──────────────────────────────────────────────────────────────────

/** A fixture's RTF with one paragraph inserted after the one carrying `after`. */
const withAfter = (rtf, after, extra) => {
  const at = rtf.indexOf(after);
  assert.ok(at > 0, `fixture has "${after}"`);
  const end = rtf.indexOf('\\par\n', at) + '\\par\n'.length;
  return rtf.slice(0, end) + extra + rtf.slice(end);
};

test('an unknown heading still stops the run in every Orthros shape, without echoing text', () => {
  for (const [shape, make, name, opts, after] of [
    ['Sunday', sundayOrthros, 'Jan 10 1999 ORTHROS.rtf', {}, 'THE THIRD EOTHINON GOSPEL'],
    ['Festal', festalOrthros, 'Aug 06 ORTHROS.rtf', { year: 1999 }, 'THE POLYELEOS'],
    ['Daily', dailyOrthros, 'Feb 06 1999 ORTHROS.rtf', {}, 'THE LITTLE DOXOLOGY'],
    ['Soul Saturday', soulSaturdayOrthros, 'Feb 13 1999 ORTHROS.rtf', {}, 'KATHISMA 17'],
    ['Triodion', triodionSunday, 'Feb 21 1999 ORTHROS.rtf', {}, 'OPEN TO ME THE DOORS OF REPENTANCE'],
    ['Pentecostarion', pentecostarionSunday, 'Synthetic-Sunday-of-Pascha ORTHROS.rtf', { date: '1999-05-02' }, 'CHRIST IS RISEN'],
    ['bilingual', bilingualOrthros, 'Dec 19 1999 Bilingual ORTHROS.rtf', {}, 'english gospel body'],
    ['2026 Sunday', sunday2026, 'Mar 14 1999 ORTHROS.rtf', {}, 'eothinon exaposteilarion words'],
    ['2026 Paschal Sunday', paschalSunday2026, 'May 02 1999 ORTHROS.rtf', {}, 'paschal stichera sticheron 2'],
  ]) {
    assert.doesNotThrow(() => convert(make(), name, opts), shape);
    const rtf = withAfter(make(), after, H('THE SYNTHETIC UNHEARD-OF HYMNS') + P('secret placeholder words'));
    assert.throws(() => convert(rtf, name, opts), (err) => {
      assert.match(err.message, /unknown heading "THE SYNTHETIC UNHEARD-OF HYMNS"/, shape);
      assert.ok(!/secret placeholder/.test(err.message), `${shape}: no text echoed`);
      return true;
    });
  }
});

test('a full canon, odes out of order, uncounted Praises verses, a second Gospel stop the run, naming the part, never the text', () => {
  const sun = () => sundayOrthros();
  const name = 'Jan 10 1999 ORTHROS.rtf';
  const stops = (rtf, re) => assert.throws(() => convert(rtf, name), (err) => {
    assert.match(err.message, re);
    assert.ok(!/words|sticheron \d/.test(err.message.replace(/"[^"]*"/g, '')), 'no text echoed');
    return true;
  });
  stops(withAfter(sun(), 'katavasia 9 words', H('THE CANON OF THE RESURRECTION IN TONE THREE') + P('canon words')),
    /full canon is printed .*not built/);
  stops(withAfter(sun(), 'katavasia 9 words', H('ODE ONE') + P('ode words')), /full canon is printed/);
  stops(withAfter(sun(), 'katavasia 4 words', ODE(3, 'stray ode words')), /the katavasiae: Ode 3 after Ode 4/);
  stops(sun().replace('katavasia 1 words', ''), /Ode 1 has no text/);
  stops(withAfter(sun(), 'KATAVASIAE OF THE SYNTHETIC SEASON', P('a line before any ode')), /a line before "Ode 1"/);
  stops(sun().replace('Verse 6.', 'Verse 9.'), /the Praises: verse 9 after verse 5/);
  stops(sun().replace(/Verse 2\.(\}[^\n]*? praises verse 2 words)/, 'Verse 3.$1'), /the Praises: verse 3 after verse 1$/);
  stops(withAfter(sun(), 'praises verse 2 words', VERSE(3, 'extra verse words')), /the Praises: verse 3 after verse 3/);
  stops(sun().replace('praises sticheron 5 (twice)', 'praises sticheron 5'), /the Praises: verse 6 has no sticheron after it/);
  stops(withAfter(sun(), 'gospel body two', H('THE ORTHROS GOSPEL') + P('x')), /a second gospel: this shape is not built/);
  stops(withAfter(sun(), 'glory to thee after words', P('more gospel words')), /text after the lines that close it/);
  stops(withAfter(sun(), 'third kathisma hymn words', H('APOLYTIKION OF SOMEONE IN TONE ONE') + P('x')),
    /between the kathisma hymns and the Doxology: this shape is not built/);
  stops(withAfter(sun(), 'hypakoe words', H('THEOTOKION IN TONE ONE')), /the text under|outside a part/);
  stops(sun().replace('PSALM 19', 'SYNTHETIC SONGS OF NOTHING'), /unknown heading "SYNTHETIC SONGS OF NOTHING"/);
});

test('the memorial Trisagion before the Praises, a Little-Doxology troparion, no troparia: not built', () => {
  assert.throws(() => convert(withAfter(soulSaturdayOrthros(), 'departed kathisma hymn words',
    H('THE MEMORIAL TRISAGION FOR THE DEPARTED') + P('x')), 'Feb 13 1999 ORTHROS.rtf'), /before the Praises: this shape is not built/);
  assert.throws(() => convert(withAfter(dailyOrthros(), 'little doxology words', H('TROPARION IN TONE ONE') + P('x')),
    'Feb 06 1999 ORTHROS.rtf'), /after the Little Doxology: this shape is not built/);
  assert.throws(() => convert(triodionSunday().replace('triodion resurrection apolytikion', ''), 'Feb 21 1999 ORTHROS.rtf'),
    /missing: the text under "RESURRECTIONAL APOLYTIKION/);
});

test('file names and titles: ORTHROS is read; Holy Week, reader\'s and non-Orthros files are refused', () => {
  const n = (s) => { const i = nameInfo(s); return [i.type, i.family, i.month, i.day, i.year, i.duplicate]; };
  assert.deepStrictEqual(n('Dec 20 2026 ORTHROS.rtf'), ['orthros', 'dated', 12, 20, 2026, false]);
  assert.deepStrictEqual(n('Aug 06 ORTHROS.rtf'), ['orthros', 'mmdd', 8, 6, null, false]);
  assert.deepStrictEqual(n('Sept 14 ORTHROS.rtf'), ['orthros', 'mmdd', 9, 14, null, false]);
  assert.deepStrictEqual(n('Bright Wednesday George ORTHROS.rtf'), ['orthros', 'named', null, null, null, false]);
  assert.deepStrictEqual(n('Dec 20 2026 ORTHROS1.rtf'), ['orthros', 'dated', 12, 20, 2026, true]);
  assert.strictEqual(nameInfo('Dec 20 2026 Bilingual ORTHROS.rtf').bilingual, true);
  assert.strictEqual(nameInfo('Jun 28 2026 ORTHROS Tr.rtf').transfer, true);
  assert.throws(() => nameInfo('Holy Thursday ORTHROS.rtf'), /Holy Week Matins .*not built/);
  assert.throws(() => nameInfo('Mar 22 2020 Readers ORTHROS.rtf'), /reader's service: not built/);
  assert.throws(() => nameInfo('Dec 20 2026 Abbr.pdf'), /not a Divine Liturgy Variables \(READ\), Vespers \(VESP\), Litia \(LITART\), Orthros \(ORTHROS\), Presanctified \(PRESAN\) or Vesperal Liturgy \(Vesp LIT\)/);
  assert.throws(() => dateFor(nameInfo('Aug 06 ORTHROS.rtf')), /--year/);
  assert.throws(() => dateFor(nameInfo('4 Nativity ORTHROS.rtf')), /--date/);
  assert.strictEqual(convert(sundayOrthros(), 'Jan 17 1999 ORTHROS.rtf').date, '1999-01-17', 'the name wins over the header');
  assert.throws(() => convert(sundayOrthros().replace('Orthros on Sunday', 'Vespers of Sunday'), 'Jan 10 1999 ORTHROS.rtf'),
    /no "Orthros" title/);
  assert.throws(() => convert(sundayOrthros().replace('Orthros on Sunday', 'Bridegroom Orthros on Holy Monday'), 'Jan 10 1999 ORTHROS.rtf'),
    /Holy Week Matins file: not built/);
});

test('Orthros headings: tone forms, (Plain Reading), quotes, &, misspellings and KATHISMA vs KATHISMATA', () => {
  const c = (h, o) => classifyOrthros(h, o) || {};
  assert.deepStrictEqual([c('THIRD TONE RESURRECTIONAL HYPAKOE (Plain Reading)').kind, c('THIRD TONE RESURRECTIONAL HYPAKOE (Plain Reading)').tone,
    c('THIRD TONE RESURRECTIONAL HYPAKOE (Plain Reading)').read], ['hypakoe', 3, true]);
  assert.strictEqual(c('PLAGAL OF THE FIRST TONE RESURRECTIONAL KONTAKION AND OIKOS').tone, 5);
  assert.strictEqual(c('GRAVE TONE RESURRECTIONAL HYPAKOE').tone, 7);
  assert.strictEqual(c('“GOD IS THE LORD” IN THE PLAGAL OF THE SECOND TONE').tone, 6);
  assert.strictEqual(c('THE ELEVENTH EOTHINON GOSPEL').eothinon, 11);
  assert.strictEqual(c('THE ELEVENTH EOTHINON EXAPOSTEILARION').kind, 'exaposteilarion');
  assert.strictEqual(c('THE EOTHINON GOSPEL 7').eothinon, 7);
  assert.strictEqual(c('KATAVASIAS OF THE CROSS IN TONE EIGHT').kind, 'katavasiae');
  assert.strictEqual(c('KATAVASIAE OF THE CANON OF THE CROSS').kind, 'katavasiae', 'not the full canon');
  assert.strictEqual(c('RESURRECTIONAL KATHISMATA HYMNS IN TONE TWO').kind, 'sessional');
  assert.strictEqual(c('KATHISMA 17').kind, 'fixed');
  assert.strictEqual(c('KATHISMA 17').key, 'kathismaPsalter', 'KATHISMA is never fuzzed into KATHISMATA');
  assert.strictEqual(c('THE EXAPOSTILARION & THEOTOKION FOR ST. X').kind, 'exaposteilarion');
  assert.strictEqual(c('EXAPOSTEILARION OF THE FEAST').kind, 'exaposteilarion');
  assert.strictEqual(c('EVLOGITARIA FOR THE DEPARTED').key, 'evlogetariaDeparted');
  assert.strictEqual(c('THE MAGNIFICATION').kind, 'polyeleos');
  assert.strictEqual(c('THE MAGNIFICATION', { afterGospel: true }).kind, 'ninthOde');
  assert.strictEqual(c('MEGALYNARIA OF THE FEAST', { afterGospel: true }).kind, 'ninthOde');
  assert.strictEqual(c('MAGNIFICATIONS IN TONE EIGHT', { afterGospel: true }).kind, 'magnificat');
  assert.strictEqual(c('"ALLELUIA" IN TONE EIGHT').alleluia, true);
  assert.strictEqual(c('IN THAT WE HAVE BEHELD THE RESURRECTION').key, 'havingBeheld');
  assert.strictEqual(c('THE APOSTICHA OF THE FEAST IN TONE TWO').kind, 'aposticha');
  assert.strictEqual(c('THE LESSER DOXOLOGY').great, false);
  assert.strictEqual(classifyOrthros('SYNTHETIC NONSENSE'), null);
});

test('the command line writes matins/ files under the Orthros date, never into the checkout outside local-sources/', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl080-'));
  try {
    const out = path.join(dir, 'out');
    const file = path.join(dir, 'Jan 10 1999 ORTHROS.rtf');
    fs.writeFileSync(file, sundayOrthros());
    fs.writeFileSync(`${file}.headers`, 'HTTP/1.1 200 OK\r\nETag: "0xSYNTH"\r\nLast-Modified: Thu, 07 Jan 1999 10:00:00 GMT\r\n');
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), file, '--out', out], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stderr);
    assert.ok(!/words|sticheron/.test(r.stdout), 'the run prints no text');
    assert.match(r.stdout, /kept unplaced: sessional, hypakoe, kontakia, synaxarion, katavasiae/);
    const v = JSON.parse(fs.readFileSync(path.join(out, 'antiochian', 'matins', '1999-01-10.json'), 'utf8'));
    assert.deepStrictEqual([v.service, v._input.etag], ['matins', '"0xSYNTH"']);
    const inside = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), file,
      '--out', path.join(ROOT, 'test')], { encoding: 'utf8' });
    assert.notStrictEqual(inside.status, 0);
    assert.match(inside.stderr, /refusing to write licensed text into the checkout/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a centred sub-label is a label, never a hymn; the Magnifications never take the priest\'s line as their refrain; a printed litany replaces the base\'s', () => {
  const f = convert(withAfter(sundayOrthros(), 'second kathisma hymn words', C('Theotokion') + P('labelled theotokion words')),
    'Jan 10 1999 ORTHROS.rtf');
  const ses = unplaced(f, 'sessional').blocks;
  assert.ok(!ses.some(b => b.text === 'Theotokion'));
  assert.strictEqual(ses.find(b => b.text === 'labelled theotokion words').label, 'Theotokion');
  const mag = convert(sundayOrthros(), 'Jan 10 1999 ORTHROS.rtf').sections.Magnificat;
  assert.ok(mag.filter(b => b.type === 'hymn').every(b => b.text === 'more honourable words'));
  // A speaker's text and a rubric before "The reading from" go where they belong.
  const g = convert(withAfter(sundayOrthros(), 'THE THIRD EOTHINON GOSPEL', I('A synthetic rubric.')), 'Jan 10 1999 ORTHROS.rtf');
  assert.ok(g.instructions.some(i => i.text === 'A synthetic rubric.'));
  assert.throws(() => convert(withAfter(sundayOrthros(), 'THE THIRD EOTHINON GOSPEL', P('stray plain words')), 'Jan 10 1999 ORTHROS.rtf'),
    /neither a speaker's line nor a rubric/);
  // A file that prints the litany before the Gospel replaces the base's.
  const lit = convert(withAfter(sundayOrthros(), 'THE THIRD EOTHINON GOSPEL', SPK('Deacon', run('Let us pray to the Lord.'))),
    'Jan 10 1999 ORTHROS.rtf').sections['Matins Gospel'];
  assert.ok(!lit.some(e => e.keep), 'no base litany kept when the file prints it');
  assert.strictEqual(lit[0].text, 'Let us pray to the Lord.');
  // "(Refrain)" with only the priest's line before it: refused, never the priest's words sung back.
  const magNoRefrain = sundayOrthros().replace(/\\pard[^\n]*Refrain[^\n]*more honourable words[^\n]*\n/, '');
  assert.ok(magNoRefrain.length < sundayOrthros().length, 'fixture edit applied');
  assert.throws(() => convert(magNoRefrain, 'Jan 10 1999 ORTHROS.rtf'), /a bare refrain with no refrain before it under "MAGNIFICATIONS/);
});

// ── Shapes measured on the real 2026 Sunday files (the 12-21 review) ──────────
// The reviewer ran the converter over every 2026 Sunday ORTHROS file (0/100).
// Each test below is one shape those files print, laid out as they lay it out,
// with made-up words.

const SUN26 = 'Mar 14 1999 ORTHROS.rtf';
const PAS26 = 'May 02 1999 ORTHROS.rtf';
const BIL26 = 'Aug 15 1999 Bilingual ORTHROS.rtf';
const shape = (bs) => bs.map(b => (b.keep ? `keep ${b.keep}` : `${b.type}:${b.text}`));

test('2026 prokeimenon: refrain "(twice)", "Stichos:", the refrain printed again plain: prokeimenon, verse, refrain, in that order', () => {
  const prok = convert(sunday2026(), SUN26).sections['Matins Prokeimenon'];
  assert.deepStrictEqual(shape(prok), ['keep mat-prok-intro', 'rubric:Resurrectional Prokeimenon, Tone 8:',
    'hymn:prokeimenon refrain words.', 'verse:prokeimenon stichos words.', 'hymn:prokeimenon refrain words.']);
  assert.strictEqual(prok[2].repeat, 'twice');
  assert.strictEqual(prok[3].speaker, 'deacon');
  // Any OTHER plain line after the refrain is still not a shape we know.
  assert.throws(() => convert(withAfter(sunday2026(), 'prokeimenon stichos words.', P('a different plain line')), SUN26),
    /the prokeimenon: a line that is neither its refrain nor a verse under "RESURRECTIONAL PROKEIMENON IN TONE EIGHT"/);
  // The repeat must be the SAME words: a refrain printed differently the second time stops.
  assert.throws(() => convert(sunday2026().replace('prokeimenon refrain words. (twice)', 'another refrain words. (twice)'), SUN26),
    /neither its refrain nor a verse/);
});

test('2026 Gospel: read in a "Priest:" line after "Let us attend"; "In that we have beheld" under its heading goes to fixed; the Beautiful Gate line is a rubric', () => {
  const f = convert(sunday2026(), SUN26);
  const g = f.sections['Matins Gospel'];
  const text = g.find(b => b.id === 'j-mgos-text');
  assert.strictEqual(text.text, kjv('JHN', '16:9-20'));
  assert.strictEqual(text.label, 'King James Version');
  assert.deepStrictEqual(g.filter(b => /^j-mgos-answer/.test(b.id)).map(b => b.text), ['glory to thee words', 'Let us attend.']);
  assert.ok(g.indexOf(text) > g.findIndex(b => b.text === 'Let us attend.'), 'the Gospel after "Let us attend"');
  assert.deepStrictEqual(g.filter(b => /^j-mgos-after/.test(b.id)).map(b => b.text), ['glory to thee after words']);
  assert.ok(!g.some(b => /beheld/.test(b.text || '')), 'Having beheld is not in the Gospel section');
  assert.deepStrictEqual(f.fixed.havingBeheld.blocks.map(b => [b.speaker, b.text]), [['reader', 'In that we have beheld words']]);
  assert.ok(f.instructions.some(i => i.after === 'THE THIRD EOTHINON GOSPEL' && i.text === '(To be read from the Beautiful Gate)'));
  // Under any other heading the Beautiful Gate line is not known.
  assert.throws(() => convert(withAfter(sunday2026(), 'psalm fifty words', para('qc', run('(**To be read from the Beautiful Gate**)', '\\i\\ul'))), SUN26),
    /unknown heading "\(TO BE READ FROM THE BEAUTIFUL GATE\)"/);
});

test('2026 kathisma hymns: "(For the After-feast) Both now …" is the doxology and the NEXT hymn\'s label, never the hymn above\'s last line', () => {
  const ses = unplaced(convert(sunday2026(), SUN26), 'sessional').blocks;
  assert.deepStrictEqual(shape(ses).slice(1), ['hymn:first kathisma hymn words',
    'doxology:Glory to the Father, and to the Son, and to the Holy Spirit.', 'hymn:second kathisma hymn words',
    'doxology:Both now and ever, and unto ages of ages. Amen.', 'hymn:afterfeast theotokion words', 'hymn:third kathisma hymn words']);
  assert.strictEqual(ses.find(b => b.text === 'afterfeast theotokion words').label, 'For the After-feast');
  assert.strictEqual(ses.find(b => b.text === 'third kathisma hymn words').label, 'Second Kathisma');
});

test('2026 katavasiae: "Ode 9." printed under the Magnifications is the katavasiae\'s Ode 9, not a Magnificat line; ode marks never enter the text', () => {
  const f = convert(sunday2026(), SUN26);
  const kat = unplaced(f, 'katavasiae').blocks.filter(b => b.ode);
  assert.deepStrictEqual(kat.map(b => b.ode), [1, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepStrictEqual([kat[0].mark, kat[0].text], ['alpha', 'katavasia 1 words']);
  assert.deepStrictEqual([kat[7].mark, kat[7].text], ['alpha; beta', 'katavasia 9 words']);
  assert.deepStrictEqual(shape(f.sections.Magnificat), ['rubric:Magnifications, Tone 1:', 'hymn:more honourable words',
    'verse:magnificat verse one', 'hymn:more honourable words', 'verse:magnificat verse two', 'hymn:more honourable words']);
  // A second Ode 9 (the katavasiae already had one) still stops the run.
  const twice = sunday2026().replace(ODE(8, 'katavasia 8 words'), ODE(8, 'katavasia 8 words') + ODE(9, 'early ninth words'));
  assert.throws(() => convert(twice, SUN26), /the katavasiae: Ode 9 after Ode 9/);
  // With no katavasiae printed, the ninth opens them.
  const alone = sunday2026().replace(/\\pard[^\n]*THE KATAVASIAE OF THE SYNTHETIC CANON[^\n]*\n(\\pard[^\n]*Ode \d\.[^\n]*\n)+/, '');
  assert.ok(alone.length < sunday2026().length, 'fixture edit applied');
  assert.deepStrictEqual(unplaced(convert(alone, SUN26), 'katavasiae').blocks.filter(b => b.ode).map(b => b.ode), [9]);
});

test('2026 headings: "THE THIRD EOTHINON DOXASTICON" and "THE DOXASTICON OF …" are the Doxasticon; the Cross procession is a note pointing to its own file', () => {
  const f = convert(sunday2026(), SUN26);
  const lauds = f.sections.Lauds;
  const dox = lauds.find(b => b.text === 'eothinon doxastikon words');
  assert.strictEqual(dox.role, 'doxastikon');
  assert.ok(lauds.indexOf(dox) > lauds.findIndex(b => b.text === 'praises sticheron 4'), 'after the Praises');
  assert.deepStrictEqual(f.notes, [{ heading: 'Procession of the Holy Cross', lines: ['As done on the synthetic Sunday', '(See the separate file.)'] }]);
  assert.strictEqual(f.sections['Great Doxology'].at(-1).text, 'troparion after the doxology words',
    'a hymn\'s translation credit is never its text');
  assert.match(f._notice, /^A synthetic hymn composed nowhere\. The English translation is copyright/);
  for (const h of ['THE THIRD EOTHINON DOXASTICON IN TONE THREE', 'THE DOXASTICON OF ST. NOBODY IN TONE EIGHT', 'DOXASTICON']) {
    assert.strictEqual(classifyOrthros(h).kind, 'doxastikon', h);
  }
  for (const h of ['THE FESTAL ORTHROS GOSPEL', 'THE FESTAL ORTHROS GOSPEL (FOR ST. NOBODY)', 'THE ORTHROS GOSPEL FOR THE FOREFEAST']) {
    assert.strictEqual(classifyOrthros(h).kind, 'gospel', h);
  }
  // A procession printed in full (its litanies), not pointed to: not built.
  assert.throws(() => convert(withAfter(sunday2026(), 'As done on the synthetic Sunday', SPK('Deacon', run('procession petition words'))), SUN26),
    /"PROCESSION OF THE HOLY CROSS" printed in full: this shape is not built/);
});

test('2026 Paschaltide Sunday: the ninth odes and the ninth katavasia unplaced with their megalynaria; the Paschal stichera after the Praises; two doxastica', () => {
  const f = convert(paschalSunday2026(), PAS26);
  assert.deepStrictEqual(unplaced(f, 'katavasiae').blocks.filter(b => b.ode).map(b => b.ode), [1, 3, 4, 5, 6, 7, 8]);
  const ninth = unplaced(f, 'ninthOde');
  assert.deepStrictEqual(ninth.headings, ['The Ninth Odes of the Paschal and Theotokos Canons', 'The Ninth Katavasia of the Paschal Canon']);
  assert.deepStrictEqual(shape(ninth.blocks).filter(t => !/^rubric/.test(t)), [
    'hymn:first megalynarion words', 'hymn:first ninth ode troparion', 'hymn:second megalynarion words',
    'hymn:second ninth ode troparion', 'hymn:second megalynarion words', 'hymn:third ninth ode troparion',
    'doxology:Glory to the Father, and to the Son, and to the Holy Spirit: glory megalynarion words', 'hymn:glory ninth ode troparion',
    'hymn:katavasia megalynarion words', 'hymn:ninth katavasia words']);
  assert.ok(!f.instructions.some(i => /megalynarion/.test(i.text)), 'the italic megalynaria are sung, not rubrics');
  assert.ok(!f.sections.Magnificat, 'no Magnificat: the ninth odes are sung in its place');
  const lauds = shape(f.sections.Lauds);
  const at = (t) => lauds.indexOf(t);
  assert.ok(at('hymn:paschal praises sticheron 4') < at('rubric:The Paschal Stichera, Tone 5:'));
  assert.deepStrictEqual(lauds.slice(at('rubric:The Paschal Stichera, Tone 5:') + 1, at('rubric:The Paschal Stichera, Tone 5:') + 9),
    [1, 2, 3, 4].flatMap(n => [`verse:paschal stichera verse ${n} words`, `hymn:paschal stichera sticheron ${n}`]));
  assert.ok(at('hymn:paschal stichera sticheron 4') < at('hymn:sunday doxastikon words'));
  assert.ok(at('hymn:sunday doxastikon words') < at('hymn:paschal doxastikon words'));
  // The Paschal stichera are counted like the Praises, and never come before them.
  assert.throws(() => convert(paschalSunday2026().replace('paschal stichera sticheron 2', ''), PAS26),
    /the Paschal stichera: verse 2 has no sticheron after it|the text under/);
  const early = withAfter(paschalSunday2026(), 'paschal exaposteilarion words', H('THE PASCHAL STICHERA IN TONE FIVE') + VERSE(1, 'x') + P('y'));
  assert.throws(() => convert(early, PAS26), /"THE PASCHAL STICHERA IN TONE FIVE" before the Praises: this shape is not built/);
});

test('2026 bilingual Sunday (English first, bold headings): the prokeimenon, "Let every breath" with no heading, kathisma sub-headings, and the eothinon misprint', () => {
  const f = convert(bilingualSunday2026(), BIL26);
  const all = JSON.stringify(f);
  assert.ok(!/[؀-ۿ]/.test(all), 'no Arabic');
  assert.deepStrictEqual(shape(f.sections['Matins Prokeimenon']), ['keep mat-prok-intro', 'rubric:Prokeimenon for the Resurrection, Tone 2:',
    'hymn:english prokeimenon refrain.', 'verse:english stichos words.', 'hymn:english prokeimenon refrain.']);
  // The litany and "Let every breath" run on after the prokeimenon: the fixed part, not the prokeimenon.
  assert.deepStrictEqual(f.fixed.letEveryBreath.blocks.map(b => b.text), ['english let us pray', 'english answer',
    'english exclamation', 'Amen.', 'Let every breath english words. (twice)', 'english praise verse words', 'Let every breath english words.']);
  // "Theotokion of …" (a mixed-case heading) then "Second Kathisma": the kathisma hymns go on, under no repeated heading.
  const ses = unplaced(f, 'sessional').blocks;
  assert.deepStrictEqual(ses.filter(b => b.type === 'rubric').map(b => b.text), ['Resurrectional Kathismata Hymns, Tone 2:',
    'Theotokion of the Resurrectional Apolytikion, Tone 2:']);
  assert.deepStrictEqual(ses.filter(b => b.type === 'hymn').map(b => [b.text, b.label || null, b.tone]), [
    ['english kathisma hymn one', 'First Kathisma', 2], ['english saint kathisma hymn', 'For the Synthetic Saint in Tone Four', 4],
    ['english kathisma theotokion', null, 2], ['english kathisma hymn two', 'Second Kathisma', 2], ['english second theotokion', null, 4]]);
  assert.strictEqual(f.sections['Matins Gospel'].find(b => b.id === 'j-mgos-text').text, kjv('JHN', '21:14-25'));
  assert.deepStrictEqual(f.fixed.havingBeheld.blocks.map(b => b.text), ['In that we have beheld english words']);
  assert.deepStrictEqual(unplaced(f, 'katavasiae').blocks.filter(b => b.ode).map(b => b.ode), [1, 3, 4, 5, 6, 7, 8, 9]);
  // "THE ELEVENTH EOTHINON THEOTOKION" where the exaposteilarion stands: read as it, and said so.
  assert.deepStrictEqual(shape(f.sections.Exapostilarion), ['rubric:The Eleventh Eothinon Exaposteilarion, Tone 2:',
    'hymn:english eothinon exaposteilarion']);
  assert.deepStrictEqual(f.headingCorrections, [{ heading: 'THE ELEVENTH EOTHINON THEOTOKION IN TONE TWO',
    readAs: 'exaposteilarion', why: 'an eothinon theotokion heading where the eothinon exaposteilarion stands' }]);
  assert.deepStrictEqual(Object.keys(f.sections), ['God is the Lord', 'Troparia', 'Matins Prokeimenon', 'Matins Gospel',
    'Magnificat', 'Exapostilarion', 'Lauds', 'Great Doxology']);
  // The Department of Liturgics line opens the notice: it and what follows are never the troparion's text.
  assert.strictEqual(f.sections['Great Doxology'].at(-1).text, 'english troparion words');
  assert.match(f._notice, /^These texts have been prepared by the Department of Liturgics of nobody\.\na line of the notice after it$/);
});

test('an eothinon theotokion heading anywhere else is not re-read: inside a part it is a theotokion; outside one it stops', () => {
  // Before the Magnificat (after Psalm 50, no part open): still refused.
  assert.throws(() => convert(withAfter(sunday2026(), 'psalm fifty words', H('THE THIRD EOTHINON THEOTOKION IN TONE TWO') + P('x')), SUN26),
    /"THE THIRD EOTHINON THEOTOKION IN TONE TWO" outside a part with stichera or troparia: this shape is not built/);
  // After the exaposteilarion (its part open): the exaposteilarion's theotokion, uncorrected.
  const f = convert(withAfter(sunday2026(), 'eothinon exaposteilarion words', H('THE THIRD EOTHINON THEOTOKION IN TONE TWO') + P('x')), SUN26);
  assert.strictEqual(f.headingCorrections, undefined);
  assert.strictEqual(f.sections.Exapostilarion.at(-1).role, 'theotokion');
});

test('a source label set like a heading under a hymn heading ("For the Archangels in Tone Four", underlined) is the label, never an unknown heading', () => {
  const f = convert(withAfter(sunday2026(), 'second kathisma hymn words', H('For the Synthetic Angels in Tone Four') + P('angels kathisma hymn')), SUN26);
  const hymn = unplaced(f, 'sessional').blocks.find(b => b.text === 'angels kathisma hymn');
  assert.deepStrictEqual([hymn.label, hymn.tone], ['For the Synthetic Angels in Tone Four', 4]);
  // Outside a hymn heading it is still unknown.
  assert.throws(() => convert(withAfter(sunday2026(), 'psalm fifty words', H('For the Synthetic Angels in Tone Four') + P('x')), SUN26),
    /unknown heading "FOR THE SYNTHETIC ANGELS IN TONE FOUR"/);
});

test('a sub-label HEADING after a part\'s Glory heading ("SECOND ANTIPHON" after a theotokion) continues the part under no repeated heading', () => {
  const f = convert(withAfter(sundayOrthros(), 'first antiphon glory words',
    H('THEOTOKION IN TONE THREE') + P('anavathmoi theotokion words') + H('THIRD ANTIPHON') + P('third antiphon words')), 'Jan 10 1999 ORTHROS.rtf');
  const anav = f.sections['Antiphons of Degrees'];
  assert.deepStrictEqual(anav.filter(b => b.type === 'rubric').map(b => b.text), ['Anabathmoi from the Octoechos, Tone 3:', 'Theotokion, Tone 3:']);
  const third = anav.find(b => b.text === 'third antiphon words');
  assert.strictEqual(third.label, 'Third Antiphon');
  assert.ok(anav.indexOf(third) > anav.findIndex(b => b.text === 'anavathmoi theotokion words'), 'in printed order');
  // A sub-label heading outside the kathisma hymns, the anavathmoi and the kontakion is unknown.
  assert.throws(() => convert(withAfter(sundayOrthros(), 'psalm fifty words', H('SECOND ANTIPHON') + P('x')), 'Jan 10 1999 ORTHROS.rtf'),
    /unknown heading "SECOND ANTIPHON"/);
});

test('"A GOOD WORD" (FROM PSALM 44): a Theotokos feast\'s polyeleos verses, kept with the polyeleos; its centred "**…**" line is a rubric', () => {
  const rtf = withAfter(festalOrthros(), 'polyeleos words', H('“A GOOD WORD” (FROM PSALM 44) IN TONE ONE')
    + para('qc', run('**A synthetic note on how the verses end.**')) + P('good word refrain words') + P('good word verse words'));
  const f = convert(rtf, 'Aug 06 ORTHROS.rtf', { year: 1999 });
  const poly = unplaced(f, 'polyeleos');
  assert.deepStrictEqual(poly.headings.slice(0, 2), ['The Polyeleos', '"A Good Word" (From Psalm 44)']);
  assert.ok(poly.blocks.some(b => b.text === 'good word verse words'));
  assert.ok(!poly.blocks.some(b => /synthetic note/.test(b.text || '')), 'the rubric is not sung');
  assert.ok(f.instructions.some(i => i.text === 'A synthetic note on how the verses end.'));
  assert.strictEqual(classifyOrthros('"A GOOD WORD" (VERSES FROM PSALM 44) IN TONE ONE').kind, 'polyeleos');
});
