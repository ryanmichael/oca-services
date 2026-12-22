'use strict';

// Contract: the propers checker finds what is wrong or missing in a day's file
// and never echoes its text (the real files are licensed). Synthetic only.

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('node:fs');
const path   = require('node:path');
const { checkPropers, checkRendered, VARIABLE_SECTIONS, SOMETIMES_SECTIONS } = require('../../scripts/antiochian-check');

const SECRET = 'SYNTHETIC-TEXT-MUST-NOT-APPEAR';
const hymn = (id) => ({ id, type: 'hymn', speaker: 'choir', text: SECRET });
const good = () => ({
  date: '1999-01-03', jurisdiction: 'antiochian', _source: 'synthetic',
  sections: Object.fromEntries(VARIABLE_SECTIONS.map((s, i) => [s, [hymn(`j-${i}`)]])),
});

test('a complete file is clean', () => {
  const r = checkPropers(good());
  assert.deepStrictEqual([r.errors, r.warnings, r.uncovered], [[], [], []]);
});

test('missing sections are named; deletion and kept Beatitudes are warned', () => {
  const f = good();
  delete f.sections.Alleluia;
  f.sections['Communion Hymn'] = [];
  f.sections['Third Antiphon'] = [{ keepPrefix: 'beat-' }];
  const r = checkPropers(f);
  assert.deepStrictEqual(r.errors, []);
  assert.deepStrictEqual(r.uncovered, ['Third Antiphon', 'Alleluia']);
  assert.ok(r.warnings.some(w => w.startsWith('Communion Hymn: empty list')));
  assert.ok(r.warnings.some(w => w.startsWith('Third Antiphon[0]: keeps the OCA Beatitudes')));
});

test('a section that only keeps the base blocks still counts as OCA text', () => {
  const f = good();
  f.sections.Alleluia = [{ keepPrefix: 'al-' }];
  f.sections.Dismissal = [hymn('j-dis'), { keep: 'dis-amen' }];
  const r = checkPropers(f);
  assert.deepStrictEqual(r.uncovered, ['Alleluia']);
  assert.ok(!r.covered.includes('Alleluia') && r.covered.includes('Dismissal'));
  assert.deepStrictEqual(r.mixed, ['Dismissal']);
});

test('malformed entries are errors, and no message carries the text', () => {
  const f = good();
  delete f._source;
  f.sections.Troparia = [hymn('dup'), hymn('dup'), { id: 'x', text: SECRET }, null];
  const r = checkPropers(f);
  for (const want of [/_source/, /duplicate id "dup"/, /no "type"/, /not an object/]) {
    assert.ok(r.errors.some(e => want.test(e)), `expected ${want}`);
  }
  assert.ok(!JSON.stringify(r).includes(SECRET));
});

// The list above is only worth something while the assembler still uses these
// names: a renamed section would be silently skipped by the swap.
test('every variable section is one the Liturgy assembler emits', () => {
  const root = path.join(__dirname, '..', '..', 'assemblers');
  const src = ['liturgy.js', ...fs.readdirSync(path.join(root, 'liturgy-parts')).map(f => `liturgy-parts/${f}`)]
    .map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  for (const name of [...VARIABLE_SECTIONS, ...SOMETIMES_SECTIONS]) assert.ok(src.includes(`'${name}'`), name);
});

// GL-150: the OCA "Dismissal Troparia" repeat is on some dates only and no
// file names it, so a file is never "missing" it; but a block of it left in a
// jurisdiction's render is OCA text and must be reported, not silent.
test('a leftover OCA Dismissal Troparia block is reported on the render, never as missing from a file', () => {
  const file = good();
  assert.deepStrictEqual(checkPropers(file).uncovered, []);
  const tagged = (id, section) => ({ id, section, type: 'hymn', source: 'antiochian-propers', text: SECRET });
  const base = (id, section) => ({ id, section, type: 'hymn', source: 'feast', text: SECRET });
  const rest = VARIABLE_SECTIONS.map((s, i) => tagged(`j-${i}`, s));
  const leak = checkRendered({ jurisdiction: 'antiochian', file, report: {},
    blocks: [...rest, base('dt-trop', 'Dismissal Troparia'), base('dt-kont', 'Dismissal Troparia')] });
  assert.deepStrictEqual(leak.stillOca, ['Dismissal Troparia']);
  const none = checkRendered({ jurisdiction: 'antiochian', file, report: {}, blocks: rest });
  assert.deepStrictEqual([none.stillOca, none.partlyOca], [[], []]);
  const half = checkRendered({ jurisdiction: 'antiochian', file, report: {},
    blocks: [...rest, tagged('j-dt', 'Dismissal Troparia'), base('dt-kont', 'Dismissal Troparia')] });
  assert.deepStrictEqual(half.partlyOca, ['Dismissal Troparia']);
  assert.ok(!JSON.stringify([leak, none, half]).includes(SECRET));
});

// Same-name Guide files change yearly: a converted file says which upload.
test('a converted file without the input ETag / Last-Modified is warned', () => {
  const f = good();
  f._input = { file: 'x.rtf', sha256: 'a', etag: null, lastModified: null, unrecorded: true };
  assert.deepStrictEqual(checkPropers(f).warnings, ['no ETag / Last-Modified for the Guide file it was converted from']);
  f._input = { file: 'x.rtf', sha256: 'a', etag: '"e"', lastModified: 'Thu, 17 Dec 1998 10:00:00 GMT' };
  assert.deepStrictEqual(checkPropers(f).warnings, []);
});
