'use strict';

// Contract: jurisdiction propers (demo) swap a date's variable sections
// whole, in place, and touch nothing else. Synthetic blocks only — the real
// propers files live in git-ignored local-sources/ (licensed texts).

const test   = require('node:test');
const assert = require('node:assert');
const { jurisdictionOf, loadJurisdictionPropers, applyJurisdictionPropers } =
  require('../../server-lib/overlays/jurisdiction-propers');

const base = [
  { id: 'ent',    section: 'Entrance Hymn', text: 'Come, let us worship' },
  { id: 'trop-0', section: 'Troparia',      text: 'base troparion A' },
  { id: 'trop-1', section: 'Troparia',      text: 'base troparion B' },
  { id: 'kont-0', section: 'Kontakia',      text: 'base kontakion' },
  { id: 'pre-tris-a', section: 'Kontakia',  text: 'Let us pray to the Lord.' },
  { id: 'pre-tris-b', section: 'Kontakia',  text: 'Lord, have mercy.' },
  { id: 'tris',   section: 'Trisagion',     text: 'Holy God' },
];

const propers = {
  _source: 'synthetic', jurisdiction: 'antiochian',
  sections: {
    Troparia: [{ id: 'j-trop', type: 'hymn', speaker: 'choir', text: 'J troparion' },
               { id: 'j-trop-2', type: 'hymn', text: 'from elsewhere', _source: 'second doc' }],
    Kontakia: [{ id: 'j-kont', type: 'hymn', speaker: 'choir', text: 'J kontakion' },
               { keepPrefix: 'pre-tris-' }, { keep: 'no-such-id' }],
    Nowhere:  [{ id: 'x', text: 'never placed' }],
  },
};

test('sections are replaced whole, in place; others untouched', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { blocks, report } = applyJurisdictionPropers(base, propers);
  assert.deepStrictEqual(blocks.map(b => b.id),
    ['ent', 'j-trop', 'j-trop-2', 'j-kont', 'pre-tris-a', 'pre-tris-b', 'tris']);
  assert.strictEqual(blocks[0], base[0], 'untouched sections keep the same object');
  assert.strictEqual(blocks[1].section, 'Troparia');
  assert.strictEqual(blocks[1].source, 'antiochian-propers');
  assert.strictEqual(blocks[1]._source, 'synthetic');
  assert.strictEqual(blocks[2]._source, 'second doc', "an entry's own _source wins");
  assert.deepStrictEqual(report.skipped, ['Nowhere']);
  assert.deepStrictEqual(report.missingKeeps, ['no-such-id']);
  assert.strictEqual(base.length, 7, 'input array is not mutated');
  assert.strictEqual(warn.mock.callCount(), 1, 'production: a missing keep is logged at warn');
  assert.match(warn.mock.calls[0].arguments[0], /no-such-id/);
});

// Antiochian Sundays have no Beatitudes: an empty list deletes the OCA
// section outright, and its neighbours close up in their own order.
test('an empty section list deletes that section, and only it', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const liturgy = [
    { id: 'ant-3',  section: 'Third Antiphon', text: 'base third antiphon' },
    { id: 'beat-0', section: 'Beatitudes',     text: 'base beatitude 1' },
    { id: 'beat-1', section: 'Beatitudes',     text: 'base beatitude 2' },
    { id: 'ent',    section: 'Entrance Hymn',  text: 'Come, let us worship' },
  ];
  const del = { _source: 'synthetic', jurisdiction: 'antiochian', sections: { Beatitudes: [] } };
  const { blocks, report } = applyJurisdictionPropers(liturgy, del, { strict: true });
  assert.deepStrictEqual(blocks.map(b => b.id), ['ant-3', 'ent'],
    'Beatitudes gone; the Third Antiphon is followed directly by the Entrance');
  assert.ok(!blocks.some(b => b.section === 'Beatitudes'), 'no Beatitudes block survives');
  assert.strictEqual(blocks[0], liturgy[0]);
  assert.strictEqual(blocks[1], liturgy[3]);
  assert.deepStrictEqual(report.replaced, [{ section: 'Beatitudes', before: 2, after: 0 }]);
  assert.deepStrictEqual(report.skipped, []);
  assert.strictEqual(liturgy.length, 4, 'input array is not mutated');
  assert.strictEqual(warn.mock.callCount(), 0, 'a deletion is not a warning');
});

// `keep` names a base block id, so an OCA change can silently break a file.
// Tests (and the propers check) run strict: a missing keep FAILS.
test('strict: a keep naming a missing base block throws', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const file = (entry) => ({ jurisdiction: 'antiochian', date: '1999-01-03',
    sections: { Kontakia: [{ id: 'j-kont', text: 'J kontakion' }, entry] } });

  assert.throws(() => applyJurisdictionPropers(base, file({ keep: 'pre-tris-gone' }), { strict: true }),
    /antiochian propers 1999-01-03: keep names no base block: pre-tris-gone/);
  assert.throws(() => applyJurisdictionPropers(base, file({ keepPrefix: 'gone-' }), { strict: true }),
    /keep names no base block: gone-\*/);
  assert.strictEqual(warn.mock.callCount(), 0, 'strict throws instead of warning');

  // The same file with keeps that DO resolve passes strict.
  const ok = applyJurisdictionPropers(base, file({ keep: 'pre-tris-b' }), { strict: true });
  assert.deepStrictEqual(ok.blocks.map(b => b.id), ['ent', 'trop-0', 'trop-1', 'j-kont', 'pre-tris-b', 'tris']);
  assert.deepStrictEqual(ok.report.missingKeeps, []);
});

// A second communion hymn exists only on some dates: an OPTIONAL keep that
// matches nothing is not missing, and one that matches keeps its place.
test('optional: a keep for a block only some dates have', () => {
  const file = (entry) => ({ jurisdiction: 'antiochian', date: '1999-01-03',
    sections: { Kontakia: [{ id: 'j-kont', text: 'J kontakion' }, entry, { keep: 'pre-tris-b' }] } });
  const none = applyJurisdictionPropers(base, file({ keepPrefix: 'gone-', optional: true }), { strict: true });
  assert.deepStrictEqual(none.report.missingKeeps, []);
  assert.deepStrictEqual(none.blocks.map(b => b.id), ['ent', 'trop-0', 'trop-1', 'j-kont', 'pre-tris-b', 'tris']);
  const some = applyJurisdictionPropers(base, file({ keepPrefix: 'pre-tris-a', optional: true }), { strict: true });
  assert.deepStrictEqual(some.blocks.map(b => b.id), ['ent', 'trop-0', 'trop-1', 'j-kont', 'pre-tris-a', 'pre-tris-b', 'tris']);
  assert.throws(() => applyJurisdictionPropers(base, file({ keep: 'gone', optional: false }), { strict: true }),
    /keep names no base block: gone/);
});

test('translation ids resolve to their jurisdiction through extends', () => {
  assert.strictEqual(jurisdictionOf('antiochian'), 'antiochian');
  assert.strictEqual(jurisdictionOf('antiochian-aocana'), 'antiochian');
  assert.strictEqual(jurisdictionOf('oca'), 'oca');
  assert.strictEqual(jurisdictionOf('no-such-overlay'), null);
  assert.strictEqual(jurisdictionOf(null), null);
});

test('env bundle applies ONLY with the matching ?preview token', () => {
  const zlib = require('zlib');
  const file = { jurisdiction: 'antiochian', sections: { Troparia: [] } };
  const bundle = zlib.gzipSync(JSON.stringify({ 'antiochian/liturgy/1999-01-03': file })).toString('base64');
  const env = { JURISDICTION_PROPERS_GZ_B64: bundle, JURISDICTION_PREVIEW_TOKEN: 's3cret-token' };
  const load = (preview, e = env) =>
    loadJurisdictionPropers('antiochian', 'liturgy', '1999-01-03', { preview, env: e });

  assert.deepStrictEqual(load('s3cret-token'), file, 'right token → the bundled file');
  assert.strictEqual(load(null), null, 'no token in the request → nothing');
  assert.strictEqual(load('s3cret-tokeN'), null, 'wrong token → nothing');
  assert.strictEqual(load('s3cret'), null, 'prefix of the token → nothing');
  assert.strictEqual(load('s3cret-token', { JURISDICTION_PROPERS_GZ_B64: bundle }), null,
    'no token configured → the bundle is never served');
  assert.strictEqual(load('s3cret-token', { ...env, JURISDICTION_PROPERS_GZ_B64: 'not-gzip' }), null,
    'an unreadable bundle → nothing, no throw');
  assert.strictEqual(loadJurisdictionPropers('antiochian', 'liturgy', '1999-01-04',
    { preview: 's3cret-token', env }), null, 'a date the bundle lacks → nothing');
});

test('no file, or a malformed key, loads nothing', () => {
  assert.strictEqual(loadJurisdictionPropers('antiochian', 'liturgy', '1900-01-01'), null);
  assert.strictEqual(loadJurisdictionPropers('../etc', 'liturgy', '2026-12-13'), null);
  assert.strictEqual(loadJurisdictionPropers('antiochian', 'liturgy', '../../x'), null);
});

test('private store is served ONLY to a listed jurisdiction or the preview token', (t) => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'propers-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = { jurisdiction: 'antiochian', sections: { Troparia: [] } };
  fs.mkdirSync(path.join(dir, 'antiochian', 'liturgy'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'antiochian', 'liturgy', '1999-01-03.json'), JSON.stringify(file));
  fs.writeFileSync(path.join(dir, 'antiochian', 'liturgy', '1999-01-10.json'), '{ half a fi');

  const load = (extra, preview = null, date = '1999-01-03') => loadJurisdictionPropers(
    'antiochian', 'liturgy', date, { preview, env: { JURISDICTION_PROPERS_DIR: dir, ...extra } });

  assert.strictEqual(load({}), null, 'nothing listed, no token → closed');
  assert.strictEqual(load({ JURISDICTION_PUBLIC: 'serbian' }), null, 'another church listed → closed');
  assert.strictEqual(load({ JURISDICTION_PUBLIC: 'antiochian-aocana' }), null, 'no prefix match');
  assert.deepStrictEqual(load({ JURISDICTION_PUBLIC: 'serbian, antiochian' }), file);
  assert.deepStrictEqual(load({ JURISDICTION_PREVIEW_TOKEN: 's3cret-token' }, 's3cret-token'), file);
  assert.strictEqual(load({ JURISDICTION_PUBLIC: 'antiochian' }, null, '1999-01-10'), null,
    'an unreadable file → nothing, no throw');
});
