'use strict';

// Contract: jurisdiction propers swap a date's variable sections
// whole, in place, and touch nothing else. Synthetic blocks only — the real
// propers files live in git-ignored local-sources/ (licensed texts).

const test   = require('node:test');
const assert = require('node:assert');
const { jurisdictionOf, findJurisdictionPropers, loadJurisdictionPropers, applyJurisdictionPropers,
        jurisdictionStoreStatus, nextSundays } =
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

test('no file, or a malformed key, loads nothing', () => {
  assert.strictEqual(loadJurisdictionPropers('antiochian', 'liturgy', '1900-01-01'), null);
  assert.strictEqual(loadJurisdictionPropers('../etc', 'liturgy', '2026-12-13'), null);
  assert.strictEqual(loadJurisdictionPropers('antiochian', 'liturgy', '../../x'), null);
});

// GL-057: the deployed store (a Railway volume) is served ONLY to a
// jurisdiction listed in JURISDICTION_PUBLIC. No preview token, no env bundle.
// FALSIFIED (2026-12-18): dropping the isPublic() gate fails "nothing listed";
// letting any ?preview= through the gate fails "a preview token opens nothing".
test('private store is served ONLY to a jurisdiction JURISDICTION_PUBLIC lists', (t) => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'propers-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = { _source: 'synthetic', jurisdiction: 'antiochian', sections: { Troparia: [] } };
  fs.mkdirSync(path.join(dir, 'antiochian', 'liturgy'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'antiochian', 'liturgy', '1999-01-03.json'), JSON.stringify(file));
  fs.writeFileSync(path.join(dir, 'antiochian', 'liturgy', '1999-01-10.json'), '{ half a fi');
  t.mock.method(console, 'error', () => {});

  const find = (extra, date = '1999-01-03', opts = {}) => findJurisdictionPropers(
    'antiochian', 'liturgy', date, { env: { JURISDICTION_PROPERS_DIR: dir, ...extra }, ...opts });
  const status = (...a) => find(...a).status;

  assert.deepStrictEqual(find({}), { propers: null, status: 'not-public' }, 'nothing listed → closed');
  assert.strictEqual(status({ JURISDICTION_PUBLIC: 'serbian' }), 'not-public', 'another church listed → closed');
  assert.strictEqual(status({ JURISDICTION_PUBLIC: 'antiochian-aocana' }), 'not-public', 'no prefix match');
  assert.deepStrictEqual(find({}, '1999-01-03', { preview: 's3cret-token' }),
    { propers: null, status: 'not-public' }, 'a preview token opens nothing');
  assert.deepStrictEqual(find({ JURISDICTION_PUBLIC: 'serbian, antiochian' }),
    { propers: file, status: 'store' }, 'listed → served, with no preview');
  assert.deepStrictEqual(loadJurisdictionPropers('antiochian', 'liturgy', '1999-01-03',
    { env: { JURISDICTION_PROPERS_DIR: dir, JURISDICTION_PUBLIC: 'antiochian' } }), file);

  // Fails closed, and says why.
  assert.deepStrictEqual(find({ JURISDICTION_PUBLIC: 'antiochian' }, '1999-01-17'),
    { propers: null, status: 'no-file' }, 'a date with no file → reported, not silent');
  assert.deepStrictEqual(find({ JURISDICTION_PUBLIC: 'antiochian' }, '1999-01-10'),
    { propers: null, status: 'unreadable' }, 'an unreadable file → nothing, no throw');
  assert.deepStrictEqual(findJurisdictionPropers('antiochian', 'liturgy', '1999-01-03',
    { env: { JURISDICTION_PUBLIC: 'antiochian' } }), { propers: null, status: 'no-store' },
    'listed but no store configured → reported');
  assert.strictEqual(findJurisdictionPropers('../etc', 'liturgy', '1999-01-03',
    { env: { JURISDICTION_PROPERS_DIR: dir, JURISDICTION_PUBLIC: 'antiochian' } }).status, 'invalid');
});

test('the retired env bundle and preview token are not read at all', () => {
  const zlib = require('zlib');
  const file = { jurisdiction: 'antiochian', sections: { Troparia: [] } };
  const env = {
    ['JURISDICTION_PROPERS' + '_GZ_B64']: zlib.gzipSync(JSON.stringify({ 'antiochian/liturgy/1999-01-03': file })).toString('base64'),
    JURISDICTION_PREVIEW_TOKEN: 's3cret-token', JURISDICTION_PUBLIC: 'antiochian',
  };
  assert.strictEqual(loadJurisdictionPropers('antiochian', 'liturgy', '1999-01-03',
    { preview: 's3cret-token', env }), null, 'a bundled file with the old token is never served');
});

test('/healthz store status: how many of the next 4 Sundays have a file', (t) => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'propers-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = new Date(2026, 11, 18);  // a Friday
  assert.deepStrictEqual(nextSundays(4, now), ['2026-12-20', '2026-12-27', '2027-01-03', '2027-01-10']);
  assert.deepStrictEqual(nextSundays(2, new Date(2026, 11, 20, 23, 59)), ['2026-12-20', '2026-12-27'],
    'a Sunday counts itself');

  fs.mkdirSync(path.join(dir, 'antiochian', 'liturgy'), { recursive: true });
  for (const d of ['2026-12-20', '2027-01-03', '2027-01-17']) {
    fs.writeFileSync(path.join(dir, 'antiochian', 'liturgy', `${d}.json`), '{}');
  }
  assert.strictEqual(jurisdictionStoreStatus({ env: {}, now }), null, 'neither variable set → nothing');
  assert.deepStrictEqual(jurisdictionStoreStatus({ env: { JURISDICTION_PROPERS_DIR: dir, JURISDICTION_PUBLIC: 'antiochian' }, now }),
    { store: 'mounted', jurisdictions: { antiochian: { nextSundays: 4, withFile: 2, missing: ['2026-12-27', '2027-01-10'],
      sources: { guide: 2, corpus: 0, none: 2 }, unchecked: ['2026-12-27', '2027-01-10'] } } });
  assert.deepStrictEqual(jurisdictionStoreStatus({ env: { JURISDICTION_PROPERS_DIR: path.join(dir, 'gone'), JURISDICTION_PUBLIC: 'antiochian' }, now }).store,
    'missing', 'a store that is not mounted says so');
  assert.deepStrictEqual(jurisdictionStoreStatus({ env: { JURISDICTION_PUBLIC: 'antiochian' }, now }),
    { store: 'unset', jurisdictions: { antiochian: { nextSundays: 4, withFile: 0,
      missing: ['2026-12-20', '2026-12-27', '2027-01-03', '2027-01-10'],
      sources: { guide: 0, corpus: 0, none: 4 }, unchecked: ['2026-12-20', '2026-12-27', '2027-01-03', '2027-01-10'] } } });
});
