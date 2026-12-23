'use strict';

// Contract: the Guide converter puts each part in its section, in order, and
// refuses what it does not understand. One synthetic fixture per Liturgy
// Variables (READ) shape in projects/antiochian-liturgy/research/
// guide-inventory.md (C.2-C.5). The fixtures copy the LAYOUT of a Guide RTF
// (Word direct formatting: centred, underlined, bold, italic, sizes, lists,
// bilingual tables); every word in them is made up (the real texts are
// licensed and never enter git).

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { toPropers, nameInfo, dateFor, classify, outputDir, provenance, splitProkeimenon } =
  require('../../scripts/antiochian-convert');
const { readRtf } = require('../../scripts/lib/rtf-paragraphs');
const { applyJurisdictionPropers } = require('../../server-lib/overlays/jurisdiction-propers');
// The readings' words are the KJV's for the printed reference (GL-152).
const { versesOf, parseRef } = require('../../scripts/lib/kjv');
const kjv = (book, ref) => versesOf(parseRef(ref, book)).map(v => v.text).join(' ');

const {
  run, para, doc, SMALL, H, HCAPS, C, CI, P, I, LI, REFRAIN, ROW, ARABIC, READINGS,
  ordinarySunday, greatFeast, paschal, lentenBasil, crossSunday, annunciation, bilingual,
  saintWeekday, soulSaturday, withNotes, SUB, SPK,
} = require('../fixtures/antiochian/read-files');

const texts = (entries) => entries.map(e => e.text || `keep ${e.keep || e.keepPrefix}`);
const convert = (rtf, name = 'Jan 03 1999 READ.rtf', opts = {}) => toPropers(rtf, name, opts);
const ALL = () => [
  ['ordinary Sunday', convert(ordinarySunday())],
  ['great feast', convert(greatFeast(), 'Aug 06 READ.rtf', { year: 1999 })],
  ['Pentecostarion', convert(paschal(), '9-Paschal-READ.rtf', { date: '1999-04-11' })],
  ['Lenten Basil', convert(lentenBasil(), 'Mar 22 1998 READ.rtf')],
  ['Cross Sunday', convert(crossSunday(), 'Mar 15 1998 READ.rtf')],
  ['Annunciation', convert(annunciation(), 'Mar 25 READ.rtf', { year: 1998 })],
  ['bilingual', convert(bilingual(), 'Jan 03 1999 Bilingual READ.rtf')],
  ['saint weekday', convert(saintWeekday(), 'Apr 22 1999 READ.rtf')],
  ['Soul Saturday', convert(soulSaturday(), 'Feb 13 1999 READ.rtf')],
  ['Soul Saturday, no opening heading', convert(soulSaturday({ opening: false }), 'Feb 13 1999 READ.rtf')],
  ['notes and a sermon', convert(withNotes(), 'Nov 25 1999 READ.rtf')],
];

// ── The RTF reader ────────────────────────────────────────────────────────────

test('RTF reader: direct formatting, \\caps, \\u, cp1252/cp1256, lists, tables, skipped destinations', () => {
  const ps = readRtf(Buffer.from(doc(
    H('A HEADING'), HCAPS('mixed case'), I('a rubric'),
    para('ql', "{quote \\'93x\\'94 }{\\b \\u8212\\'97dash}"),
    LI('listed'),
    `{\\field{\\*\\fldinst HYPERLINK "https://example.invalid/x"}{\\fldrslt ${run('link words')}}}\\par\n`,
    ROW('left words', ARABIC)), 'latin1'));
  const by = Object.fromEntries(ps.map(p => [p.text, p]));
  assert.ok(!ps.some(p => /Footer|not text|Synthetic;/.test(p.text)), 'footer, info, generator are skipped');
  assert.ok(by['A HEADING'].center && by['A HEADING'].underline);
  assert.ok(by['MIXED CASE'], '\\caps upper-cases mixed-case source');
  assert.ok(by['a rubric'].italic && !by['a rubric'].center);
  assert.ok(by['quote “x” —dash'], 'cp1252 bytes and \\uN with its \\uc skip');
  assert.ok(by.listed.list);
  assert.ok(by['link words'] && !ps.some(p => /example\.invalid/.test(p.text)), 'field result kept, instruction dropped');
  assert.strictEqual(by['left words'].cell, 0);
  const right = ps.find(p => p.cell === 1);
  assert.ok(right.arabic && /ا/.test(right.text), 'cp1256 under \\fcharset178 decodes to Arabic');
});

// ── Each shape, by position ───────────────────────────────────────────────────

test('ordinary Sunday: troparia, patron slot, one kontakion, readings, dismissal slot, in printed order', () => {
  const f = convert(ordinarySunday());
  assert.strictEqual(f.date, '1999-01-03');
  assert.strictEqual(f.tone, 4); assert.strictEqual(f.eothinon, 7);
  assert.strictEqual(f.title, 'Synthetic Sunday');
  assert.deepStrictEqual(f.commemorations, ['Synthetic commemoration']);
  assert.strictEqual(f.liturgy, 'chrysostom');
  assert.match(f._notice, /^Portions of[^\n]*\nA second credit line\.$/);
  assert.deepStrictEqual(texts(f.sections.Troparia), [
    'Resurrectional Apolytikion, Tone 4:', 'alpha & omega',
    'Apolytikion of the Second Thing, Tone 2:', 'beta',
    'Now sing the synthetic hymn of the patron of this place.']);
  assert.strictEqual(f.sections.Troparia[0].type, 'rubric');
  assert.strictEqual(f.sections.Troparia[1].role, 'resurrection');
  assert.strictEqual(f.sections.Troparia[3].melody, 'melody words');
  assert.strictEqual(f.sections.Troparia[3].label, undefined);
  assert.strictEqual(f.sections.Troparia[2].label, 'For St. Nobody in Tone Two');
  assert.deepStrictEqual(f.sections.Troparia[4], { id: 'j-trop-patron', type: 'rubric', speaker: null,
    text: 'Now sing the synthetic hymn of the patron of this place.', slot: 'patron' });
  assert.deepStrictEqual(texts(f.sections.Kontakia), ['Kontakion of the Third Thing, Tone 3:',
    'Glory placeholder. Both now placeholder.', 'gamma', 'keep pre-tris-']);
  assert.strictEqual(f.sections.Kontakia[2].repeat, 'thrice');
  assert.deepStrictEqual(texts(f.sections.Prokeimenon), ['refrain words', 'verse words', 'refrain words']);
  assert.deepStrictEqual(texts(f.sections['Epistle Reading']), ['keep ep-wisdom', '1:2-3',
    'The reading from the Epistle of St. Paul to the Romans.', 'keep ep-attend', kjv('ROM', '1:2-3'),
    'keep ep-peace', 'keep ep-peace-r']);
  assert.strictEqual(f.sections['Epistle Reading'][2].for, 'For the synthetic day');
  assert.deepStrictEqual(texts(f.sections['Gospel Reading']), ['keep gos-deacon', 'keep gos-peace',
    'keep gos-peace-r', '4:5', 'The reading from the Holy Gospel according to St. John.', 'keep gos-attend',
    kjv('JHN', '4:5'), 'keep gos-end']);
  assert.deepStrictEqual(texts(f.sections['Communion Hymn']), ['keep ch-text', 'keep ch-2-']);
  // Most dates' base has no second communion hymn: that is not a missing keep.
  const onlyOne = [{ id: 'ch-text', section: 'Communion Hymn' }];
  assert.deepStrictEqual(applyJurisdictionPropers(onlyOne, { sections: { 'Communion Hymn': f.sections['Communion Hymn'] } },
    { strict: true }).blocks.map(b => b.id), ['ch-text']);
  assert.deepStrictEqual(texts(f.sections.Dismissal), [
    'May delta, by the prayers of our holy and epsilon.', 'keep dis-amen',
    'Through zeta and (patron saint of the church) and eta.', 'Amen.']);
  assert.deepStrictEqual(f.sections.Dismissal[2].slots, [{ name: 'patron', text: '(patron saint of the church)' }]);
  assert.deepStrictEqual(f.patron, { troparion: true, dismissal: true });
  assert.ok(!('First Antiphon' in f.sections) && !('Entrance Hymn' in f.sections)
    && !('Hymn to the Theotokos' in f.sections), 'unprinted sections stay the base');
  assert.deepStrictEqual(f.instructions.map(i => i.text),
    ['Instruction before the hymns.', 'A plain left-aligned rubric.', 'The service continues as usual.']);
  const sung = JSON.stringify(f.sections);
  assert.ok(!/Instruction|continues as usual|Footer/.test(sung), 'chanters’ notes and the footer are not sung');
});

test('great feast (undated file): antiphons, eisodikon, feast troparion, no patron, megalynarion, koinonikon, post-communion', () => {
  const f = convert(greatFeast(), 'Aug 06 READ.rtf', { year: 1999 });
  assert.strictEqual(f.date, '1999-08-06');
  assert.strictEqual(f.headerDate, null);
  assert.strictEqual(f.title, 'The Synthetic Feast');
  assert.deepStrictEqual(texts(f.sections['First Antiphon']), ['first verse words', 'first refrain words',
    'second verse words', 'first refrain words', 'Glory placeholder. Both now placeholder.', 'first refrain words']);
  assert.deepStrictEqual(f.sections['First Antiphon'].map(b => b.type),
    ['verse', 'response', 'verse', 'response', 'doxology', 'response']);
  assert.strictEqual(f.sections['First Antiphon'][0].n, 1);
  const a2 = f.sections['Second Antiphon'];
  assert.deepStrictEqual(texts(a2), ['third verse words', 'O placeholder, variable phrase, save us.',
    'fourth verse words', 'O placeholder, variable phrase, save us.',
    'Glory placeholder. Both now placeholder.', 'O Only-begotten placeholder hymn']);
  assert.strictEqual(a2[1].variable, 'variable phrase', 'the underlined phrase is the variable part');
  assert.ok(!a2.some(e => e.keep === 'only-begotten-son'), 'printed, so not kept from the base');
  assert.deepStrictEqual(texts(f.sections['Third Antiphon']), ['fifth verse words', 'the feast apolytikion as refrain']);
  assert.deepStrictEqual(texts(f.sections['Entrance Hymn']), ['The Eisodikon (Entrance Hymn) of the Synthetic Feast:',
    'entrance verse words', 'entrance refrain words']);
  assert.deepStrictEqual(f.sections['Entrance Hymn'].map(b => b.speaker), [null, 'deacon', 'choir']);
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Apolytikion of the Synthetic Feast, Tone 7:', 'feast apolytikion words']);
  assert.deepStrictEqual(f.patron, { troparion: false, dismissal: true });
  assert.deepStrictEqual(texts(f.sections['Hymn to the Theotokos']), ['Megalynarion of the Synthetic Feast:', 'megalynarion words']);
  assert.deepStrictEqual(texts(f.sections['Communion Hymn']),
    ['Koinonikon (Communion Hymn) of the Synthetic Feast:', 'koinonikon words']);
  assert.deepStrictEqual(texts(f.sections['Post-Communion Blessing']),
    ['keep pcb-priest', 'Post-Communion Hymn: sing the following.', 'post-communion words']);
});

test('Pentecostarion (named file): arrangements are a note, Paschal antiphon, anti-trisagion, wrapped koinonikon heading', () => {
  const f = convert(paschal(), '9-Paschal-READ.rtf', { date: '1999-04-11' });
  assert.strictEqual(f.date, '1999-04-11');
  assert.strictEqual(f.file.family, 'named');
  assert.deepStrictEqual(f.notes, [{ heading: 'Various Arrangements of "Christ Is Risen"', lines: ['arrangement link words'] }]);
  assert.ok(!('Paschal Troparion' in f.sections), 'the arrangements do not replace the Paschal troparion');
  assert.deepStrictEqual(texts(f.sections['First Antiphon']), ['paschal verse', 'paschal refrain']);
  assert.deepStrictEqual(texts(f.sections['Entrance Hymn']), ['The Eisodikon (Entrance Hymn) of Pascha:', 'paschal entrance words']);
  assert.deepStrictEqual(texts(f.sections.Kontakia), ['Kontakion of Pascha, Tone 8:', 'paschal kontakion words', 'keep pre-tris-']);
  assert.deepStrictEqual(texts(f.sections.Trisagion), ['The Anti-Trisagion Hymn:', 'anti-trisagion words',
    'Glory placeholder.', 'anti-trisagion end', 'keep tris-peace', 'keep tris-peace-resp']);
  assert.deepStrictEqual(texts(f.sections['Hymn to the Theotokos']), ['Instead of "It Is Truly Meet":', 'paschal megalynarion words']);
  assert.deepStrictEqual(texts(f.sections['Communion Hymn']), ['Koinonikon (Communion Hymn) for Pascha, Tone 8:', 'paschal koinonikon words']);
  assert.ok(!('Post-Communion Blessing' in f.sections));
});

test('Lenten Sunday: St Basil, misspelt and wrapped \\caps headings, reading title over two lines', () => {
  const f = convert(lentenBasil(), 'Mar 22 1998 READ.rtf');
  assert.strictEqual(f.liturgy, 'basil');
  assert.strictEqual(f.title, 'Synthetic Lenten Sunday');
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Resurrectional Apolytikion, Tone 8:', 'lent resurrection words',
    'Apolytikion of the Synthetic Father, Tone 8:', 'lent saint words',
    'Now sing the hymn of the patron of this place.']);
  assert.deepStrictEqual(texts(f.sections.Kontakia), ['Kontakion for Sundays in Great Lent, Tone 8:',
    'lent kontakion words', 'keep pre-tris-']);
  assert.deepStrictEqual(texts(f.sections['Epistle Reading']).slice(1, 3), ['6:13-20', 'The reading from the Epistle of St. Paul to the Romans']);
  assert.deepStrictEqual(texts(f.sections['Hymn to the Theotokos']), ['St. Basil Liturgy Megalynarion:', 'basil megalynarion words']);
});

test('Cross Sunday: anti-trisagion, koinonikon, the procession pointer is a note (not sung)', () => {
  const f = convert(crossSunday(), 'Mar 15 1998 READ.rtf');
  assert.deepStrictEqual(texts(f.sections.Trisagion), ['The Anti-Trisagion Hymn:', 'cross anti-trisagion words',
    'keep tris-peace', 'keep tris-peace-resp']);
  assert.deepStrictEqual(texts(f.sections['Communion Hymn']), ['Koinonikon (Communion Hymn) for the Cross:', 'cross koinonikon words']);
  assert.deepStrictEqual(f.notes, [{ heading: 'Procession of the Holy Cross',
    lines: ['As done on the Third Sunday of Synthetic Lent'] }], 'the sub-title is a line of the note');
  assert.ok(!JSON.stringify(f.sections).includes('procession file'));
});

test('Annunciation: two kontakia in order, a NOTE after the dismissal is not sung', () => {
  const f = convert(annunciation(), 'Mar 25 READ.rtf', { year: 1998 });
  assert.deepStrictEqual(texts(f.sections.Kontakia), [
    'Kontakion of the Annunciation, Tone 8:', 'first kontakion words',
    'Kontakion of the Akathist Saturday, Tone 8:', 'second kontakion words', 'keep pre-tris-']);
  assert.deepStrictEqual(f.notes, [{ heading: 'Note', lines: [] }]);
  assert.strictEqual(f.patron.troparion, null, 'neither rubric printed: unknown, not assumed');
  assert.deepStrictEqual(texts(f.sections.Dismissal).slice(-1), ['Amen.']);
});

test('bilingual: the English column only, no Arabic anywhere in the output', () => {
  const f = convert(bilingual(), 'Jan 03 1999 Bilingual READ.rtf');
  assert.strictEqual(f.variant, 'bilingual');
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Resurrectional Apolytikion, Tone 4:',
    'english apolytikion words\nenglish apolytikion line two\nenglish apolytikion line three']);
  assert.deepStrictEqual(texts(f.sections.Dismissal), ['english dismissal words', 'keep dis-amen', 'Amen.']);
  assert.ok(!/[؀-ۿ]/.test(JSON.stringify(f)), 'no Arabic text');
});

test('saint weekday: one prokeimenon paragraph split at its first full stop, (For …) in the reading headings, melody in a heading', () => {
  const f = convert(saintWeekday(), 'Apr 22 1999 READ.rtf');
  assert.deepStrictEqual(texts(f.sections.Prokeimenon), ['Refrain words, O placeholder! More refrain words.',
    'Verse words follow here.', 'Refrain words, O placeholder! More refrain words.']);
  assert.deepStrictEqual(f.sections.Prokeimenon.map(b => [b.type, b.speaker]),
    [['hymn', 'choir'], ['verse', 'reader'], ['hymn', 'choir']]);
  assert.match(f.prokeimenon.from, /one paragraph/);
  assert.match(convert(ordinarySunday()).prokeimenon.from, /two paragraphs/);
  const ep = f.sections['Epistle Reading'], gos = f.sections['Gospel Reading'];
  assert.deepStrictEqual(texts(ep), ['keep ep-wisdom', '1:2-3', 'The reading from the Acts of the Apostles.', 'keep ep-attend',
    kjv('ACT', '1:2-3'), 'keep ep-peace', 'keep ep-peace-r'], 'one Epistle: the heading\'s (For …) is not a second reading');
  assert.strictEqual(ep[2].for, 'For St. Nobody');
  assert.strictEqual(gos.find(b => b.id === 'j-gos-title').for, 'For St. Nobody');
  assert.deepStrictEqual(f.instructions.map(i => i.text), ['(NOTE: A synthetic note about the verse.)']);
  assert.ok(!JSON.stringify(f.sections).includes('synthetic note'), 'the (NOTE: …) line is not read out');
  assert.deepStrictEqual(texts(f.sections.Troparia), ['Apolytikion of St. Nobody, Tone 3:', 'weekday apolytikion words']);
  assert.strictEqual(f.sections.Troparia[1].melody, 'melody words');
  assert.deepStrictEqual(texts(f.sections['Communion Hymn']),
    ['Koinonikon (Communion Hymn) for St. Nobody, Tone 8:', 'weekday koinonikon words']);
});

test('prokeimenon split: a full stop before a "!", abbreviations, no sentence end', () => {
  assert.deepStrictEqual(splitProkeimenon('Alpha beta. Gamma delta.'), ['Alpha beta.', 'Gamma delta.']);
  assert.deepStrictEqual(splitProkeimenon('Alpha, O beta! Gamma delta. Epsilon zeta.'), ['Alpha, O beta! Gamma delta.', 'Epsilon zeta.']);
  assert.deepStrictEqual(splitProkeimenon('Alpha beta! Gamma delta!'), ['Alpha beta!', 'Gamma delta!']);
  assert.deepStrictEqual(splitProkeimenon('Alpha of St. Beta here. Gamma.'), ['Alpha of St. Beta here.', 'Gamma.']);
  assert.strictEqual(splitProkeimenon('alpha beta gamma'), null);
  assert.strictEqual(splitProkeimenon('Alpha beta. gamma delta'), null, 'a verse starts with a capital');
});

test('Soul Saturday: the memorial Trisagion after the Liturgy is kept whole and placed in NO Liturgy section', () => {
  for (const opening of [true, false]) {
    const f = convert(soulSaturday({ opening }), 'Feb 13 1999 READ.rtf');
    // The Little Entrance troparia are the apolytikion and the patron slot only.
    assert.deepStrictEqual(texts(f.sections.Troparia), ['Apolytikion of Souls Saturday, Tone 8:', 'souls apolytikion words',
      'Now sing the hymn of the patron of this place.']);
    assert.deepStrictEqual(texts(f.sections['Communion Hymn']),
      ['Koinonikon (Communion Hymn) for Souls Saturday, Tone 8:', 'souls koinonikon words']);
    assert.ok(!/memorial|petition|lead /.test(JSON.stringify(f.sections)), 'no memorial or ending line in any section');
    assert.strictEqual(f.memorial.placed, false);
    assert.deepStrictEqual(f.memorial.blocks.map(b => [b.type, b.speaker, b.text]), [
      ...(opening ? [['rubric', null, 'Souls Saturday Trisagion:']] : []),
      ['rubric', null, 'Troparia for the Departed, Tone 4:'],
      ['hymn', 'choir', 'first memorial troparion'], ['hymn', 'choir', 'second memorial troparion'],
      ['doxology', 'choir', 'Glory placeholder.'], ['hymn', 'choir', 'third memorial troparion'],
      ['rubric', null, 'The Litany for the Departed:'],
      ['prayer', 'deacon', 'first petition words'], ['prayer', 'deacon', 'second petition words'],
      ['response', 'choir', 'choir answer words'],
      ['rubric', null, 'The Prayer for the Departed:'],
      ['prayer', 'priest', 'memorial prayer words'], ['response', 'choir', 'Amen.'],
      ['response', 'choir', 'closing memorial words. (thrice)']]);
    // "THE GREAT DISMISSAL" printed with the whole ending: the Dismissal starts at "May …".
    assert.deepStrictEqual(texts(f.sections.Dismissal), ['May theta, by the prayers of iota.', 'keep dis-amen',
      'Through kappa.', 'Amen.']);
    assert.deepStrictEqual(f.dismissalLead.blocks.map(b => [b.speaker, b.text]),
      [['deacon', 'lead petition words'], ['choir', 'lead answer words'], ['priest', 'lead blessing words']]);
    assert.strictEqual(f.dismissalLead.placed, false);
  }
  assert.strictEqual(convert(ordinarySunday()).memorial, null);
  assert.strictEqual(convert(ordinarySunday()).dismissalLead, null);
});

test('notes and sermons: kept as notes, never sung, wherever they are printed', () => {
  const f = convert(withNotes(), 'Nov 25 1999 READ.rtf');
  assert.deepStrictEqual(f.notes, [
    { heading: '"Synthetic Title!" a Sermon for a Synthetic Day',
      lines: ['By Fr. Nobody Placeholder', '+ first sermon words\n+ second sermon words'] },
    { heading: 'Special Note on the Synthetic Fast', lines: ['fast note words'] }]);
  // The Gospel's words are the KJV's (GL-152); the sermon lines are the notes' above.
  assert.deepStrictEqual(texts(f.sections['Gospel Reading']).slice(-2), [kjv('JHN', '4:5'), 'keep gos-end'],
    'the sermon after the Gospel is not part of it');
  assert.deepStrictEqual(texts(f.sections.Dismissal).slice(-1), ['Amen.'], 'the note after the dismissal is not part of it');
  assert.ok(!/sermon|Nobody Placeholder|fast note/i.test(JSON.stringify(f.sections)));
  assert.deepStrictEqual(texts(f.sections['Communion Hymn']),
    ['Koinonikon (Communion Hymn) for Thursdays, Tone 8:', 'day koinonikon words']);
});

test('every keep in every shape names a block the Liturgy emits', () => {
  const root = path.join(__dirname, '..', '..', 'assemblers');
  const src = ['liturgy.js', ...fs.readdirSync(path.join(root, 'liturgy-parts')).map(x => `liturgy-parts/${x}`)]
    .map(x => fs.readFileSync(path.join(root, x), 'utf8')).join('\n');
  for (const [shape, f] of ALL()) {
    const base = Object.entries(f.sections).flatMap(([section, entries]) => [{ id: `${section}-x`, section },
      ...entries.filter(e => e.keep || e.keepPrefix).map(e => ({ id: e.keep || `${e.keepPrefix}a`, section }))]);
    assert.deepStrictEqual(applyJurisdictionPropers(base, f, { strict: true }).report.missingKeeps, [], shape);
    for (const id of Object.values(f.sections).flat().map(e => e.keep || e.keepPrefix).filter(Boolean)) {
      assert.ok(new RegExp(`['\`]${id}`).test(src), `${shape}: ${id}`);
    }
    const all = Object.values(f.sections).flat().filter(e => e.id).map(e => e.id);
    assert.strictEqual(new Set(all).size, all.length, `${shape}: ids are unique`);
  }
});

// ── Refusals ──────────────────────────────────────────────────────────────────

test('an unknown heading still stops the run, in every position, without echoing text', () => {
  for (const [shape, make, name, opts] of [
    ['ordinary', ordinarySunday, 'Jan 03 1999 READ.rtf', {}],
    ['feast', greatFeast, 'Aug 06 READ.rtf', { year: 1999 }],
  ]) {
    const odd = make().replace('THE GOSPEL', 'A NEW HEADING');
    assert.throws(() => convert(odd, name, opts), /unknown heading "A NEW HEADING"/, shape);
  }
  const alleluia = ordinarySunday().replace('THE GOSPEL', 'THE ALLELUIA');
  assert.throws(() => convert(alleluia), /unknown heading "THE ALLELUIA"/, 'never seen: not guessed');
  const afterHead = ordinarySunday().replace(SMALL('Synthetic commemoration'), '');
  assert.doesNotThrow(() => convert(afterHead));
  const capsLine = ordinarySunday().replace(P('gospel body'), `${C('A CENTRED CAPS LINE')}${P('gospel body')}`);
  assert.throws(() => convert(capsLine), /unknown heading "A CENTRED CAPS LINE"/);
});

test('a missing part or an unbuilt shape stops the run, without echoing text', () => {
  const noGospel = ordinarySunday().replace(P('gospel body'), '');
  assert.throws(() => convert(noGospel), (e) => /missing: the Gospel/.test(e.message) && !/body|alpha/.test(e.message));
  const twoEpistles = ordinarySunday().replace(H('THE GOSPEL'), `${READINGS().slice(0, 7).join('')}${H('THE GOSPEL')}`);
  assert.throws(() => convert(twoEpistles), /a second epistle: this shape is not built/);
  const oneProk = ordinarySunday().replace(CI('verse words'), '');
  assert.throws(() => convert(oneProk), /missing: two prokeimenon lines/);
  const emptyKont = ordinarySunday().replace(`${P('gamma')}`, '');
  assert.throws(() => convert(emptyKont), /missing: the text under "KONTAKION OF THE THIRD THING IN TONE THREE"/);
  const strayLine = ordinarySunday().replace(C('(For the synthetic day)'), P('a stray plain line'));
  assert.throws(() => convert(strayLine), (e) => /the Epistle: a line before/.test(e.message) && !/stray/.test(e.message));
  const presan = ordinarySunday().replace('Divine Liturgy Variables on', 'Presanctified Divine Liturgy Variables on');
  assert.throws(() => convert(presan), /Presanctified/);
  const noSentence = saintWeekday().replace('O placeholder! More refrain words. Verse words', 'o placeholder, more refrain words, verse words');
  assert.throws(() => convert(noSentence, 'Apr 22 1999 READ.rtf'), /missing: two prokeimenon lines/, 'one paragraph with no sentence end');
  const memorialEarly = soulSaturday().replace(H('APOLYTIKION OF SOULS SATURDAY IN TONE EIGHT'), H('TROPARIA FOR THE DEPARTED IN TONE FOUR'));
  assert.throws(() => convert(memorialEarly, 'Feb 13 1999 READ.rtf'), /"TROPARIA FOR THE DEPARTED IN TONE FOUR" before the readings/,
    'departed troparia at the Little Entrance: not guessed');
  const strayByline = ordinarySunday().replace(H('THE GOSPEL'), `${SUB('By Fr. Nobody Placeholder')}${H('THE GOSPEL')}`);
  assert.throws(() => convert(strayByline), /unknown heading "BY FR. NOBODY PLACEHOLDER"/, 'a byline only under a note');
  const noMay = soulSaturday().replace(SPK('Priest', run('May theta, by the prayers of iota.')), '');
  assert.throws(() => convert(noMay, 'Feb 13 1999 READ.rtf'), /missing: the dismissal/, 'no "May …" line: the deacon\'s lead is not a dismissal');
  const bareRefrain = greatFeast().replace(REFRAIN(run('first refrain words')), '');
  assert.throws(() => convert(bareRefrain, 'Aug 06 READ.rtf', { year: 1999 }), /bare refrain/);
});

// ── The file name, not the header ─────────────────────────────────────────────

test('the date comes from the file name, never the header', () => {
  const f = convert(ordinarySunday(), 'Jan 10 1999 READ.rtf');
  assert.strictEqual(f.date, '1999-01-10');
  assert.strictEqual(f.headerDate, '1999-01-03', 'the header date is kept, not used');
  const n = (s) => { const i = nameInfo(s); return [i.family, i.month, i.day, i.year]; };
  assert.deepStrictEqual(n('Dec 13 2026 READ.rtf'), ['dated', 12, 13, 2026]);
  assert.deepStrictEqual(n('June 07 2026 READ.rtf'), ['dated', 6, 7, 2026]);
  assert.deepStrictEqual(n('July 05 2026 Bilingual READ.rtf'), ['dated', 7, 5, 2026]);
  assert.deepStrictEqual(n('Sept 14 READ.rtf'), ['mmdd', 9, 14, null]);
  assert.deepStrictEqual(n('April 18 2021 READ.rtf'), ['dated', 4, 18, 2021]);
  assert.deepStrictEqual(n('02-25-2018 Tone 5 Eothinon 5 Variables FINAL.rtf'), ['legacy', 2, 25, 2018]);
  assert.deepStrictEqual(n('9-Paschal-READ.rtf'), ['named', null, null, null]);
  assert.strictEqual(nameInfo('Jun 28 2026 READ Tr.rtf').transfer, true);
  assert.strictEqual(nameInfo('Dec 24 READ BASIL.rtf').liturgyVariant, 'basil');
  assert.strictEqual(nameInfo('Jan 05 Read JOHN.rtf').liturgyVariant, 'john');
  assert.strictEqual(nameInfo('Dec 13 2026 READ (1).rtf').duplicate, true);
  assert.throws(() => nameInfo('Dec 13 2026 Abbr.pdf'), /not a Divine Liturgy Variables/);
  assert.strictEqual(nameInfo('Dec 12 2026 VESP.rtf').type, 'vespers', 'Vespers files: GL-074 (antiochian-vespers-convert.test.js)');
  assert.throws(() => dateFor(nameInfo('Aug 15 READ.rtf')), /no year .* --year/);
  assert.strictEqual(dateFor(nameInfo('Aug 15 READ.rtf'), { year: 2027 }), '2027-08-15');
  assert.throws(() => dateFor(nameInfo('9-Paschal-READ.rtf')), /--date/);
  assert.throws(() => dateFor(nameInfo('Dec 13 2026 READ.rtf'), { date: '2026-12-20' }), /disagrees/);
  assert.strictEqual(convert(ordinarySunday(), 'Jun 28 1999 READ Tr.rtf').variant, 'transfer');
});

test('every input records its ETag, upload time and hash; none recorded stops the run', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl060-'));
  try {
    const file = path.join(dir, 'Jan 03 1999 READ.rtf');
    fs.writeFileSync(file, ordinarySunday());
    assert.throws(() => provenance(file, {}), /no ETag \/ Last-Modified/);
    const loose = provenance(file, { noProvenance: true });
    assert.strictEqual(loose.unrecorded, true);
    fs.writeFileSync(`${file}.headers`, 'HTTP/1.1 301 Moved\r\nETag: "old"\r\n\r\nHTTP/1.1 200 OK\r\n'
      + 'ETag: "0x8DD000SYNTH"\r\nLast-Modified: Thu, 17 Dec 1998 10:00:00 GMT\r\nDate: Fri, 18 Dec 1998 09:00:00 GMT\r\n');
    const rec = provenance(file, {});
    assert.strictEqual(rec.etag, '"0x8DD000SYNTH"', 'the last response wins');
    assert.strictEqual(rec.lastModified, 'Thu, 17 Dec 1998 10:00:00 GMT');
    assert.strictEqual(rec.retrieved, 'Fri, 18 Dec 1998 09:00:00 GMT');
    assert.match(rec.sha256, /^[0-9a-f]{64}$/);
    const f = toPropers(fs.readFileSync(file), path.basename(file), { input: rec });
    assert.deepStrictEqual(f._input, rec);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('headings: case, quotes, dashes, & and misspellings read as the keyword; tone words, ordinals, plagal', () => {
  assert.strictEqual(classify('Kontakion of x in Tone Two').kind, 'kontakion');
  assert.strictEqual(classify('KONDAKION OF X').kind, 'kontakion');
  assert.strictEqual(classify('KOINONIKON OF X').kind, 'koinonikon');
  assert.strictEqual(classify('THE ANTI—TRISAGION HYMN').kind, 'trisagion');
  assert.strictEqual(classify('INSTEAD OF ‘IT IS TRULY MEET’').kind, 'megalynarion');
  assert.strictEqual(classify('APOLYTIKION OF A & B IN TONE 5').tone, 5);
  assert.strictEqual(classify('APOLYTIKION OF A IN THE FOURTH TONE').tone, 4);
  assert.strictEqual(classify('APOLYTIKION OF A IN THE PLAGAL OF THE SECOND TONE').tone, 6);
  assert.strictEqual(classify('THE GREAT LITANY'), null);
  assert.strictEqual(classify('THE LITANY FOR THE DEPARTED').kind, 'memorial');
  assert.strictEqual(classify('SOULS SATURDAY TRISAGION').kind, 'memorial');
  assert.strictEqual(classify('THE ANTI-TRISAGION HYMN').kind, 'trisagion', 'not the memorial');
  assert.strictEqual(classify('THE TRISAGION'), null);
  assert.deepStrictEqual([classify('THE EPISTLE (For St. Nobody)').kind, classify('THE EPISTLE (For St. Nobody)').for],
    ['epistle', 'For St. Nobody']);
  assert.strictEqual(classify('THE GOSPEL (For the Saturday before X)').for, 'For the Saturday before X');
  assert.strictEqual(classify('THE EPISTLE (AND MORE)'), null);
  assert.strictEqual(classify('**SPECIAL NOTE ON THE X**').kind, 'note');
  assert.strictEqual(classify('A HOMILY FOR X').kind, 'note');
  assert.strictEqual(classify('APOLYTIKION OF X IN TONE THREE (**a melody**)').melody, 'a melody');
  assert.strictEqual(classify('APOLYTIKION OF X IN TONE THREE (**a melody**)').tone, 3);
});

test('licensed output never lands in the checkout outside local-sources/', () => {
  const root = path.join(__dirname, '..', '..');
  assert.throws(() => outputDir(path.join(root, 'test')), /refusing/);
  assert.throws(() => outputDir(path.join(root, 'local-sources', '..', 'docs')), /refusing/);
  assert.strictEqual(outputDir(null), path.join(root, 'local-sources'));
  assert.strictEqual(outputDir('/var/data/propers'), '/var/data/propers');
});
