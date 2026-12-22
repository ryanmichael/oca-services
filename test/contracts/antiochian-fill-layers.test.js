/**
 * Feature contract: filling the private Antiochian layers from converted Guide
 * files (GL-128, scripts/antiochian/fill-layers.js). Design:
 * projects/antiochian-liturgy/design/any-date.md ("How the layers are filled").
 *
 *   INV-1  Synthetic archive (two years of one Sunday eve, a tone repeat, a
 *          saint on two weekdays, an edited text, a Guide-only hymn) → the
 *          exact overlay file and Menaion layer: ONE entry per address listing
 *          every source date; the edited text is two editions, newest written.
 *          FALSIFIED BY: keying the pairs by address AND date (no dedupe).
 *   INV-2  Pairing is by order, tone and the Glory / Now marks: a tone that
 *          disagrees refuses a pair, a Glory hymn pairs only with a Glory
 *          slot, and word overlap only breaks a tie.
 *   INV-3  An array is written whole only when every hymn in it is covered;
 *          otherwise its hymns wait in `_fill.pending` and it is reported.
 *   INV-4  The report carries addresses and counts, never text; kept base
 *          blocks are not gaps; unlayerable addresses are counted.
 *   INV-5  The output must be git-ignored or outside the checkout; a file the
 *          script did not write is never overwritten without --force.
 *   INV-6  End to end on a real render (2026-12-19 Vespers, OCA text is
 *          public): a synthetic Guide file built from the render's own slots
 *          fills the layers, and the render with those layers puts each
 *          placeholder back at the block that addressed it (by id), through
 *          the GL-119 overlay and the GL-133 Menaion layer.
 *   INV-14 (review 2026-12-22) The texts at one address are grouped into
 *          HYMNS by word overlap: (a) the hymn on the most dates is written,
 *          a different hymn on the newest date is reported as another hymn;
 *          (b) a tie writes nothing and is reported ambiguous; (c) a re-edit
 *          (same words, small change) on fewer dates is still the newest
 *          edition of the written hymn; (d) a verse pairs only together with
 *          the hymn it introduces; (e) a Lauds array of { text, verse } is
 *          written with the Guide's verses, never the base's.
 *          FALSIFIED BY: newest-overall (a), no tie rule (b), no grouping (c),
 *          no verse rule (d), an object's `text` as its only sung leaf (e).
 *
 * Synthetic placeholders only: no licensed text in this file, ever
 * (projects/antiochian-liturgy/CLAUDE.md). In process, no port.
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..', '..');
const fill = require(path.join(ROOT, 'scripts', 'antiochian', 'fill-layers.js'));

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const nsha = (s) => sha(String(s).replace(/\s+/g, ' ').trim());
const LIC = 'Lord, I Have Cried';
// An output inside the checkout that git does not ignore (never created when the guard holds).
const PROBE = path.join(ROOT, 'scripts', 'antiochian', `.gl128-probe-${process.pid}`);

// ── A synthetic base ────────────────────────────────────────────────────────

const OCTO = {
  tone1: { saturday: { vespers: {
    lordICall: { resurrectional: { note: 'synthetic', hymns: [{ order: 1, text: 'BASE O1 A' }, { order: 2, text: 'BASE O1 B' }] } },
    troparion: { tone: 1, text: 'BASE O1 TROPARION' },
  } } },
  // INV-14: a Sunday Matins prokeimenon and a Lauds array of { text, verse }.
  tone3: { sunday: { matins: {
    prokeimenon: { refrain: 'BASE PROK', verse: 'BASE PROK VERSE' },
    laudsStichera: [{ text: 'BASE L0', verse: 'BASE LV0', label: 'x' }, { text: 'BASE L1', verse: 'BASE LV1' }],
  } }, saturday: { vespers: { troparion: { tone: 3, text: 'BASE O3 TROPARION' } } } },
  tone2: { saturday: { vespers: {
    lordICall: { resurrectional: { hymns: ['BASE O2 A', 'BASE O2 B', 'BASE O2 C'] } },
  } } },
};
const COMMS = {
  501: { month: 1, day: 7, title: 'Synthetic Saint' },
  502: { month: 1, day: 4, title: 'Synthetic Sunday' },
};
const STICHERA = {
  '501 lordICall 1': { text: 'BASE SAINT 1', tone: 4 },
  '501 lordICall 2': { text: 'BASE SAINT 2', tone: 4 },
  '501 lordICall 0': { text: 'BASE SAINT GLORY', tone: 6 },
  '501 lordICall -1': { text: 'BASE SAINT NOW', tone: 6 },
  '502 lordICall 1': { text: 'BASE SUNDAY 1', tone: 1 },
};
const TROPARIA = { '501 troparion tt': { text: 'BASE SAINT TROPARION', tone: 4 } };
const base = {
  node: (rel) => (rel === 'octoechos.json' ? OCTO : null),
  commemoration: (id) => COMMS[id] || null,
  stichera: (c, s, o) => STICHERA[`${c} ${s} ${o}`] || null,
  troparion: (c, t, p) => TROPARIA[`${c} ${t} ${p}`] || null,
};

const node = (...p) => ({ kind: 'node', file: 'octoechos.json', path: p });
const st = (c, order) => ({ kind: 'row', table: 'stichera', commemoration: c, section: 'lordICall', order });
const trop = (c) => ({ kind: 'row', table: 'troparia', commemoration: c, type: 'troparion', pronoun: 'tt' });
const O1 = (i) => node('tone1', 'saturday', 'vespers', 'lordICall', 'resurrectional', 'hymns', i);
const O2 = (i) => node('tone2', 'saturday', 'vespers', 'lordICall', 'resurrectional', 'hymns', i);

// Render blocks: [section, id, type, tone, src] or a doxology marker.
const GLORY = 'Glory to the Father, and to the Son, and to the Holy Spirit,';
const NOW = 'now and ever, and unto ages of ages. Amen.';
const hymn = (section, id, tone, src) => ({ section, id, type: 'hymn', tone, src, text: `base ${id}` });
const dox = (section, id, text) => ({ section, id, type: 'doxology', text });

const RENDERS = {
  // Two years of one Sunday's eve, tone 1.
  'vespers|2025-01-04': [
    hymn(LIC, 'lic-hymn-v3', 1, O1(0)), hymn(LIC, 'lic-hymn-v2', 1, O1(1)), hymn(LIC, 'lic-hymn-v1', 1, st(502, 1)),
    hymn('Troparia', 'troparion-1', 1, node('tone1', 'saturday', 'vespers', 'troparion')),
  ],
  'vespers|2026-01-03': null, // same as 2025 (filled below)
  // The tone repeats eight weeks later, with the saint's stichera.
  'vespers|2025-03-01': [
    hymn(LIC, 'lic-hymn-v4', 1, O1(0)), hymn(LIC, 'lic-hymn-v3', 1, O1(1)),
    hymn(LIC, 'lic-hymn-v2', 4, st(501, 1)), hymn(LIC, 'lic-hymn-v1', 4, st(501, 2)),
  ],
  // Tone 2: two of three resurrectional hymns are sung (an incomplete array).
  'vespers|2025-01-11': [hymn(LIC, 'lic-hymn-v2', 2, O2(0)), hymn(LIC, 'lic-hymn-v1', 2, O2(1))],
  // A saint on two weekdays (a Tuesday, then a Wednesday a year later).
  'vespers|2025-01-07': [
    hymn(LIC, 'lic-hymn-v2', 4, st(501, 1)), hymn(LIC, 'lic-hymn-v1', 4, st(501, 2)),
    dox(LIC, 'lic-glory-label', GLORY), hymn(LIC, 'lic-glory-hymn', 6, st(501, 0)),
    dox(LIC, 'lic-now-label', NOW), hymn(LIC, 'lic-now-hymn', 6, st(501, -1)),
    hymn('Troparia', 'troparion-1', 4, trop(501)),
    hymn('Troparia', 'troparion-gm', 4, { kind: 'row', table: 'general_menaion', saintType: 'martyr', section: 'x', order: 1 }),
    hymn('Troparia', 'troparion-kept', 4, node('tone1', 'saturday', 'vespers', 'troparion')),
  ],
  'vespers|2026-01-07': null,
};
RENDERS['vespers|2026-01-03'] = RENDERS['vespers|2025-01-04'];
RENDERS['vespers|2026-01-07'] = RENDERS['vespers|2025-01-07'];
const render = async (service, date) => RENDERS[`${service}|${date}`] || null;

// Converted Guide files (the converter's shape: sections of blocks).
const g = (id, tone, text, extra = {}) => ({ id, type: 'hymn', speaker: 'choir', tone, text, ...extra });
const gd = (id, text) => ({ id, type: 'doxology', speaker: 'choir', text });
const gv = (id, text) => ({ id, type: 'verse', speaker: 'reader', text });
const file = (date, sections) => ({ rel: `antiochian/vespers/${date}.json`,
  data: { date, jurisdiction: 'antiochian', service: 'vespers', sections } });

const SUNDAY = (feastText) => ({
  [LIC]: [{ keep: 'lic-refrain' }, gv('j-v3', 'SYN VERSE 3'), g('j-1', 1, 'SYN O1 A'), gv('j-v2', 'SYN VERSE 2'),
    g('j-2', 1, 'SYN O1 B'), gv('j-v1', 'SYN VERSE 1'), g('j-3', 1, feastText)],
  Troparia: [g('j-t1', 1, 'SYN O1 TROPARION')],
});
const SAINT = (extra) => ({
  [LIC]: [g('j-1', 4, 'SYN SAINT 1'), g('j-2', 4, 'SYN SAINT 2'), ...(extra ? [g('j-x', 4, extra)] : []),
    gd('j-g', GLORY), g('j-3', 6, 'SYN SAINT GLORY', { role: 'doxastikon' }),
    ...(extra ? [gd('j-n', 'Both now and ever, and unto ages of ages. Amen.'), g('j-4', 6, 'SYN SAINT NOW', { role: 'theotokion' })] : [])],
  Troparia: [g('j-t1', 4, 'SYN SAINT TROPARION'), g('j-t2', 4, 'SYN GENERAL'), { keep: 'troparion-kept' }],
});
const FILES = [
  file('2025-01-04', SUNDAY('SYN SUNDAY 1')),
  file('2026-01-03', SUNDAY('SYN SUNDAY 1 EDITED')),     // an edited text
  file('2025-03-01', { [LIC]: [g('j-1', 1, 'SYN O1 A'), g('j-2', 1, 'SYN O1 B'), g('j-3', 4, 'SYN SAINT 1'), g('j-4', 4, 'SYN SAINT 2')] }),
  file('2025-01-11', { [LIC]: [g('j-1', 2, 'SYN O2 A'), g('j-2', 2, 'SYN O2 B')] }),
  file('2025-01-07', SAINT(null)),                       // no Now hymn printed: a gap
  file('2026-01-07', SAINT('SYN SAINT EXTRA')),          // a Guide-only hymn
];

describe('Fill the Antiochian layers from converted Guide files (GL-128)', () => {
  let result;
  before(async () => { result = await fill.fillLayers({ files: FILES, render, base, layer: 'antiochian' }); });

  it('INV-1: one entry per address, every source date listed; editions: newest written, both listed', () => {
    const ed = (text, dates) => ({ sha256: nsha(text), dates });
    const meta = (text, dates) => ({ sources: dates, editions: [ed(text, dates)] });
    const P = 'tone1/saturday/vespers/lordICall/resurrectional/hymns';
    assert.deepEqual(result.overlays.get('octoechos.json'), {
      _fill: {
        generatedBy: fill.GENERATED_BY, layer: 'antiochian',
        entries: {
          [`${P}/0/text`]: meta('SYN O1 A', ['2025-01-04', '2025-03-01', '2026-01-03']),
          [`${P}/1/text`]: meta('SYN O1 B', ['2025-01-04', '2025-03-01', '2026-01-03']),
          'tone1/saturday/vespers/troparion/text': meta('SYN O1 TROPARION', ['2025-01-04', '2026-01-03']),
          'tone2/saturday/vespers/lordICall/resurrectional/hymns/0': meta('SYN O2 A', ['2025-01-11']),
          'tone2/saturday/vespers/lordICall/resurrectional/hymns/1': meta('SYN O2 B', ['2025-01-11']),
        },
        pending: {
          'tone2/saturday/vespers/lordICall/resurrectional/hymns/0': 'SYN O2 A',
          'tone2/saturday/vespers/lordICall/resurrectional/hymns/1': 'SYN O2 B',
        },
      },
      tone1: { saturday: { vespers: {
        lordICall: { resurrectional: { hymns: [{ order: 1, text: 'SYN O1 A' }, { order: 2, text: 'SYN O1 B' }] } },
        troparion: { text: 'SYN O1 TROPARION' },
      } } },
    });
    assert.equal(result.overlays.size, 1);

    const target = (c, hymnAddr, baseText) => ({ kind: 'menaion', commemoration: COMMS[c], hymn: hymnAddr,
      ...(baseText ? { expect: [sha(baseText)] } : {}) });
    const sh = (order) => ({ table: 'stichera', section: 'lordICall', order });
    const want = {
      '501#lordICall#-1': { key: 'antiochian', variantId: '501#lordICall#-1', target: target(501, sh(-1), 'BASE SAINT NOW'),
        value: { tone: 6, text: 'SYN SAINT NOW' }, _meta: meta('SYN SAINT NOW', ['2026-01-07']) },
      '501#lordICall#0': { key: 'antiochian', variantId: '501#lordICall#0', target: target(501, sh(0), 'BASE SAINT GLORY'),
        value: { tone: 6, text: 'SYN SAINT GLORY' }, _meta: meta('SYN SAINT GLORY', ['2025-01-07', '2026-01-07']) },
      '501#lordICall#1': { key: 'antiochian', variantId: '501#lordICall#1', target: target(501, sh(1), 'BASE SAINT 1'),
        value: { tone: 4, text: 'SYN SAINT 1' }, _meta: meta('SYN SAINT 1', ['2025-01-07', '2025-03-01', '2026-01-07']) },
      '501#lordICall#2': { key: 'antiochian', variantId: '501#lordICall#2', target: target(501, sh(2), 'BASE SAINT 2'),
        value: { tone: 4, text: 'SYN SAINT 2' }, _meta: meta('SYN SAINT 2', ['2025-01-07', '2025-03-01', '2026-01-07']) },
      '501#troparion': { key: 'antiochian', variantId: '501#troparion',
        target: target(501, { table: 'troparia', type: 'troparion' }, 'BASE SAINT TROPARION'),
        value: { tone: 4, text: 'SYN SAINT TROPARION' }, _meta: meta('SYN SAINT TROPARION', ['2025-01-07', '2026-01-07']) },
      // The edited text: two editions, the newest (2026) written, both listed.
      '502#lordICall#1': { key: 'antiochian', variantId: '502#lordICall#1', target: target(502, sh(1), 'BASE SUNDAY 1'),
        value: { tone: 1, text: 'SYN SUNDAY 1 EDITED' },
        _meta: { sources: ['2025-01-04', '2026-01-03'],
          editions: [ed('SYN SUNDAY 1 EDITED', ['2026-01-03']), ed('SYN SUNDAY 1', ['2025-01-04'])] } },
      // The Guide-only hymn, after the saint's order-2 sticheron.
      'add#501#lordICall#2.1': { key: 'antiochian', kind: 'add', variantId: 'add#501#lordICall#2.1',
        target: target(501, sh(2.1), null), value: { tone: 4, text: 'SYN SAINT EXTRA' }, _meta: meta('SYN SAINT EXTRA', ['2026-01-07']) },
    };
    const got = Object.fromEntries(result.menaion.entries.map(e => [e.variantId, e]));
    assert.equal(result.menaion.entries.length, Object.keys(want).length, 'one entry per address');
    assert.deepEqual(got, want);
    assert.equal(result.menaion._meta.entries, 7);
  });

  it('INV-2: pairs by order, tone and Glory / Now; word overlap only breaks a tie', () => {
    const slot = (id, tone, mark, text = '') => ({ id, type: 'hymn', tone, mark, text, addr: { key: id } });
    const item = (tone, mark, text = '') => ({ type: 'hymn', tone, mark, text });
    // A tone that disagrees refuses the pair, even in order.
    assert.deepEqual(fill.align([item(3, 'body')], [slot('a', 4, 'body'), slot('b', 3, 'body')]), [[0, 1]]);
    // A Glory hymn pairs only with a Glory (or Glory-and-Now) slot.
    assert.deepEqual(fill.align([item(6, 'glory')], [slot('a', 6, 'body'), slot('b', 6, 'now')]), []);
    assert.deepEqual(fill.align([item(6, 'glory')], [slot('a', 6, 'body'), slot('b', 6, 'glorynow')]), [[0, 1]]);
    // Order first: overlap never trades a pair away.
    assert.deepEqual(fill.align([item(1, 'body', 'alpha words'), item(1, 'body', 'other things')],
      [slot('a', 1, 'body', 'other things'), slot('b', 1, 'body', 'alpha words')]), [[0, 0], [1, 1]]);
    // A tie (one hymn, two slots that fit): overlap chooses.
    assert.deepEqual(fill.align([item(1, 'body', 'shining lamps virgins')],
      [slot('a', 1, 'body', 'martyrs crowns'), slot('b', 1, 'body', 'virgins lamps shining')]), [[0, 1]]);
    assert.deepEqual(fill.align([item(1, 'body', 'martyrs crowns contest')],
      [slot('a', 1, 'body', 'martyrs crowns'), slot('b', 1, 'body', 'virgins lamps shining')]), [[0, 0]]);
    // The Guide's marks: a doxology line, else the doxastikon / theotokion role.
    const { items } = fill.guideItems([g('a', 1, 'x'), gd('d', GLORY), g('b', 1, 'y'), gd('n', NOW), g('c', 1, 'z'),
      g('dup', 1, 'z')]);
    assert.deepEqual(items.map(i => i.mark), ['body', 'glory', 'now'], 'a repeated hymn counts once');
    assert.deepEqual(fill.guideItems([g('a', 1, 'x', { role: 'doxastikon' }), g('b', 1, 'y', { role: 'theotokion' })])
      .items.map(i => i.mark), ['glory', 'now']);
  });

  it('INV-3: an incomplete array waits in pending and is reported', () => {
    const oct = result.overlays.get('octoechos.json');
    assert.equal(oct.tone2, undefined, 'tone 2 has 2 of 3 hymns: never written with base text');
    assert.deepEqual(result.report.pendingArrays,
      [{ address: 'node octoechos.json tone2/saturday/vespers/lordICall/resurrectional/hymns', covered: 2, of: 3 }]);
  });

  it('INV-4: the report is addresses and counts only', () => {
    const r = result.report;
    const json = JSON.stringify(r);
    assert.doesNotMatch(json, /SYN |BASE /, 'no text in the report');
    assert.equal(r.counts.files, 6);
    assert.equal(r.counts.editions, 1);
    assert.deepEqual(r.editions.map(e => e.address), ['row stichera 502 lordICall 1']);
    assert.equal(r.counts.guideOnly, 1);
    assert.equal(r.counts.adds, 1);
    assert.deepEqual(r.guideOnly, [{ date: '2026-01-07', service: 'vespers', section: LIC, position: 2, id: 'j-x',
      attachedTo: 'add stichera 501 lordICall 2.1' }]);
    // 2025-01-07 printed no Now hymn: a gap there, filled by 2026.
    assert.deepEqual(r.gaps, [{ address: 'row stichera 501 lordICall -1', service: 'vespers', section: LIC, dates: 1, filledElsewhere: true }]);
    assert.equal(r.counts.keptSlots, 2, 'a kept base block is not a gap');
    assert.equal(r.counts.unlayerable, 1);
    assert.equal(r.unlayerable[0].kind, 'row:general_menaion');
  });

  it('INV-5: writes only where git cannot commit, and never over a file it did not write', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl128-out-'));
    try {
      const written = fill.writeLayers(result, tmp, { layer: 'antiochian' });
      assert.deepEqual(written.sort(), ['antiochian/octoechos.json', 'menaion-layers/antiochian.json']);
      fill.writeLayers(result, tmp, { layer: 'antiochian' });     // its own files: rewritten
      // A stale generated overlay from an earlier run is removed.
      const stale = path.join(tmp, 'antiochian', 'prokeimena.json');
      fs.writeFileSync(stale, JSON.stringify({ _fill: { generatedBy: fill.GENERATED_BY } }));
      fill.writeLayers(result, tmp, { layer: 'antiochian' });
      assert.equal(fs.existsSync(stale), false);
      // A hand-placed file is never replaced without --force.
      fs.writeFileSync(path.join(tmp, 'menaion-layers', 'antiochian.json'), JSON.stringify({ entries: [] }));
      assert.throws(() => fill.writeLayers(result, tmp, { layer: 'antiochian' }), /was not written by/);
      fill.writeLayers(result, tmp, { layer: 'antiochian', force: true });
      // Inside the checkout and not ignored: refused, and nothing written.
      assert.throws(() => fill.writeLayers(result, PROBE, { layer: 'antiochian' }), /not git-ignored/);
      assert.equal(fs.existsSync(PROBE), false);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(PROBE, { recursive: true, force: true }); }
  });

  it('INV-7: marks and the Guide / render readers', () => {
    // Doxology lines.
    assert.equal(fill.markOf(`${GLORY} Both now and ever, and unto ages of ages.`, 'body'), 'glorynow');
    assert.equal(fill.markOf('Now, and ever, and unto ages of ages.', 'glory'), 'now');
    assert.equal(fill.markOf('And now and ever, and unto ages of ages.', 'glory'), 'now');
    assert.equal(fill.markOf('Amen.', 'glory'), 'glory', 'any other line keeps the mark');
    assert.equal(fill.marksPair('body', 'glorynow'), false);
    assert.equal(fill.marksPair('glorynow', 'body'), false);
    assert.equal(fill.marksPair('glorynow', 'now'), true);
    assert.equal(fill.marksPair('now', 'glorynow'), true);
    assert.equal(fill.marksPair('glory', 'now'), false);

    // The Guide reader: only hymns and verses with text; keeps; roles only before any doxology.
    const { items, keep } = fill.guideItems([
      null, 'a string', { keep: 'k1' }, { keepPrefix: 'p-' },
      { type: 'rubric', text: 'R' }, { type: 'hymn', text: '' }, { type: 'hymn', text: 5 }, { type: 'hymn', text: '  ' },
      g('a', null, 'A', { role: 'theotokion' }),
      gd('dg', GLORY), g('b', 1, 'B', { role: 'theotokion' }),
      gd('dn', NOW), g('c', 1, 'C', { role: 'doxastikon' }),
      gv('v', 'V'),
      { type: 'hymn', text: 'NO ID' },
    ]);
    assert.deepEqual(items, [
      { index: 8, id: 'a', type: 'hymn', tone: null, text: 'A', mark: 'glorynow' },
      { index: 10, id: 'b', type: 'hymn', tone: 1, text: 'B', mark: 'glory' },
      { index: 12, id: 'c', type: 'hymn', tone: 1, text: 'C', mark: 'now' },
      { index: 13, id: 'v', type: 'verse', tone: null, text: 'V', mark: 'now' },
      { index: 14, id: null, type: 'hymn', tone: null, text: 'NO ID', mark: 'now' },
    ]);
    assert.deepEqual([...keep.ids], ['k1']);
    assert.deepEqual(keep.prefixes, ['p-']);

    // The render reader: addressed hymns and verses, one per address, keeps excluded.
    const S = 'X';
    const { slots, kept } = fill.renderSlots([
      { section: S, id: 'no-src', type: 'hymn', text: 't' },
      { section: S, id: 'bad-src', type: 'hymn', src: 'not an address', text: 't' },
      { section: S, id: 'rubric', type: 'rubric', src: O1(0), text: 't' },
      { section: S, id: 'p-1', type: 'hymn', src: O1(1), text: 't' },
      { section: S, id: 'k1', type: 'hymn', src: O2(2), text: 't' },
      { section: S, id: 'h', type: 'hymn', tone: 2, src: O2(0), text: 'own words' },
      { section: S, id: 'h-again', type: 'hymn', src: O2(0), text: 'own words' },
      { section: 'Other', id: 'o', type: 'hymn', src: O2(1), text: 't' },
      { section: S, id: 'v', type: 'verse', src: O2(1) },
    ], S, keep);
    assert.deepEqual(slots.map(s => [s.id, s.text, s.tone, s.mark]), [['h', 'own words', 2, 'body'], ['v', '', null, 'body']]);
    assert.equal(kept, 2);

    // Overlap: no words, no overlap (never NaN).
    assert.equal(fill.overlap('', ''), 0);
    // A missing tone on either side does not refuse a pair.
    const slot = (tone) => ({ type: 'hymn', tone, mark: 'body', text: '' });
    const item = (tone, text = '') => ({ type: 'hymn', tone, mark: 'body', text });
    assert.deepEqual(fill.align([item(null)], [slot(3)]), [[0, 0]]);
    assert.deepEqual(fill.align([item(3)], [slot(null)]), [[0, 0]]);
    // Two hymns for one slot: overlap picks the hymn, even the later one.
    assert.deepEqual(fill.align([item(1, 'martyrs crowns'), item(1, 'virgins lamps shining')],
      [{ ...slot(1), text: 'shining lamps virgins' }]), [[1, 0]]);
  });

  it('INV-8: editions: newest by date, whatever the order read; tone from the newest that has one', () => {
    const eds = fill.editionsOf([
      { date: '2025-01-01', text: 'SAME TEXT', tone: 4 },
      { date: '2026-01-01', text: 'SAME  TEXT', tone: null },
      { date: '2027-01-01', text: 'OTHER', tone: null },
      { date: '2024-01-01', text: 'OTHER ', tone: null },
      { date: '2027-01-01', text: 'THIRD', tone: 5 },
    ]);
    const byText = Object.fromEntries(eds.map(e => [e.text, e]));
    assert.deepEqual(Object.keys(byText).sort(), ['OTHER', 'SAME  TEXT', 'THIRD'], 'each edition keeps its NEWEST date\'s own text');
    assert.deepEqual(byText.OTHER.dates, ['2024-01-01', '2027-01-01']);
    assert.equal(byText['SAME  TEXT'].tone, 4, 'a later observation with no tone keeps the tone');
    // Newest first; the same latest date: ordered by sha256, not by reading order.
    assert.deepEqual(eds.map(e => e.sha256), [...[nsha('OTHER'), nsha('THIRD')].sort(), nsha('SAME TEXT')]);
    assert.equal(fill.editionsOf([{ date: '2025-01-01', text: 'T', tone: null }, { date: '2026-01-01', text: 'T', tone: 5 }])[0].tone, 5);
  });

  it('INV-9: collect: unrendered files, sections, gaps over dates, adds before/after/fallback', async () => {
    const R = {
      'vespers|2025-02-01': [
        hymn(LIC, 'a', 4, st(501, 1)), hymn(LIC, 'b', 4, st(501, 2)), hymn(LIC, 'c', 1, st(502, 1)),
        hymn('Aposticha', 'ap', 1, O1(0)),
        hymn('Troparia', 't', 1, O1(1)),
        hymn('Kontakion', 'k', 1, node('tone1', 'saturday', 'vespers', 'troparion')),
      ],
      'vespers|2026-02-01': [
        hymn(LIC, 'a', 4, st(501, 1)), hymn(LIC, 'b', 4, st(501, 2)),
        dox(LIC, 'gd', GLORY), hymn(LIC, 'g', 6, st(501, 0)), hymn(LIC, 'f', 1, st(502, 1)),
        hymn('Aposticha', 'ap', 1, O1(0)),
        hymn('Kontakion', 'k', 1, node('tone1', 'saturday', 'vespers', 'troparion')),
        { section: 'Rubrics', id: 'r', type: 'rubric', text: 'no address' },
      ],
      'vespers|2027-02-01': [hymn('Aposticha', 'ap', 1, O1(0)), hymn('Troparia', 't', 1, trop(501)), hymn('Troparia', 't2', 1, trop(502))],
    };
    const r = async (service, date) => R[`${service}|${date}`] || null;
    const files = [
      file('2025-02-01', {
        // Before its first row (anchored AFTER): order 1 - 0.1. Between two
        // commemorations: the one before it.
        [LIC]: [g('x0', 5, 'EXTRA BEFORE'), g('1', 4, 'S1'), g('2', 4, 'S2'), g('x1', 7, 'EXTRA MIDDLE'), g('3', 1, 'F1')],
        // No row neighbour, and the render sings two commemorations → unattached.
        Aposticha: [gd('d', GLORY), g('ag', 8, 'APOSTICHA GLORY')],
        Troparia: 'not a list',
        'Not Rendered': [g('nr', 1, 'NR')],
      }),
      file('2026-02-01', {
        // A role-only Glory, then a body hymn: the row before it is a Glory
        // (order 0), the one after it another commemoration → unattached.
        // S2 is not printed: a gap on this date, filled on 2025's.
        [LIC]: [g('1', 4, 'S1'), g('gl', 6, 'GLORY', { role: 'doxastikon' }), g('x', 9, 'AFTER GLORY'),
          g('f', 1, 'F1', { role: 'doxastikon' })],
        Aposticha: [],
      }),
      file('2027-02-01', {
        // No row in the section; the render sings two commemorations → unattached.
        Aposticha: [gd('d', NOW), g('an', 8, 'APOSTICHA NOW')],
      }),
      file('2028-02-01', { [LIC]: [g('1', 1, 'NO RENDER')] }),
    ];
    const res = await fill.fillLayers({ files, render: r, base, layer: 'antiochian' });
    const rep = res.report;
    assert.deepEqual(rep.unrendered, [{ file: 'antiochian/vespers/2028-02-01.json', service: 'vespers', date: '2028-02-01' }]);
    assert.deepEqual(rep.sectionsNotInRender, [{ file: 'antiochian/vespers/2025-02-01.json', section: 'Not Rendered' }]);
    assert.deepEqual(rep.sectionsNotInGuide, { 'vespers | Kontakion': 2, 'vespers | Troparia': 1 });
    assert.deepEqual(rep.guideOnly.map(x => [x.date, x.id, x.attachedTo]), [
      ['2025-02-01', 'x0', 'add stichera 501 lordICall 0.9'],
      ['2025-02-01', 'x1', 'add stichera 501 lordICall 2.1'],
      ['2025-02-01', 'ag', null],
      ['2026-02-01', 'x', null],
      ['2027-02-01', 'an', null],
    ]);
    assert.equal(rep.counts.guideOnlyAttached, 2);
    // The Aposticha slot unpaired on three dates: one gap address, three dates.
    const ap = rep.gaps.find(x => x.address === 'node octoechos.json tone1/saturday/vespers/lordICall/resurrectional/hymns/0');
    assert.deepEqual(ap, { address: ap.address, service: 'vespers', section: 'Aposticha', dates: 3, filledElsewhere: false });
    assert.equal(rep.counts.gapsNeverFilled, rep.gaps.filter(x => !x.filledElsewhere).length);
    assert.deepEqual(rep.gaps.find(x => x.address === 'row stichera 501 lordICall 2'),
      { address: 'row stichera 501 lordICall 2', service: 'vespers', section: LIC, dates: 1, filledElsewhere: true });
    assert.ok(rep.counts.gapsNeverFilled >= 1 && rep.counts.gapsNeverFilled < rep.counts.gapAddresses,
      'a gap filled on another date is not "never filled"');
  });

  it('INV-10: one commemoration in the render takes a section\'s Guide-only hymns; Glory 0, Now -1', async () => {
    const R = {
      'vespers|2025-04-01': [
        dox(LIC, 'gd', GLORY), hymn(LIC, 'g', 6, st(501, 0)),
        hymn('Aposticha', 'ap', 1, O1(0)),
        hymn('Troparia', 't', 4, trop(501)),
        // A general-Menaion row names no commemoration: it never counts as one.
        hymn('Other', 'gm', 4, { kind: 'row', table: 'general_menaion', saintType: 'martyr', section: 'x', order: 1 }),
      ],
      // The saint is sung here only by a stichera row.
      'vespers|2025-04-02': [hymn(LIC, 'l', 4, st(501, 1)), hymn('Aposticha', 'ap', 1, O1(0))],
      // ... and here only by its troparion.
      'vespers|2025-04-03': [hymn('Aposticha', 'ap', 1, O1(0)), hymn('Troparia', 't', 4, trop(501))],
    };
    const r = async (service, date) => R[`${service}|${date}`] || null;
    const res = await fill.fillLayers({ files: [
      file('2025-04-01', {
        // Before a Glory row (order 0) with nothing before it: no body order to take.
        [LIC]: [g('xb', 9, 'BEFORE THE GLORY'), g('gl', 6, 'G', { role: 'doxastikon' })],
        Aposticha: [g('ap', 1, 'AP'), g('ab', 9, 'APOSTICHA BODY'),
          gd('d', GLORY), g('ag', 8, 'GLORY ONE'), gd('n', NOW), g('an', 8, 'NOW ONE')],
        // Troparia has no Menaion section for an add, Glory or not.
        Troparia: [g('t', 4, 'T'), g('tx', 7, 'TROPARIA EXTRA'), gd('tgd', GLORY), g('tg', 7, 'TROPARIA GLORY')],
      }),
      file('2025-04-02', { Aposticha: [g('ap', 1, 'AP'), gd('d', `${GLORY} ${NOW}`), g('ag', 8, 'GLORY TWO')] }),
      file('2025-04-03', { Aposticha: [g('ap', 1, 'AP'), gd('d', GLORY), g('ag', 8, 'GLORY THREE')] }),
    ], render: r, base, layer: 'antiochian' });
    assert.deepEqual(res.report.guideOnly.map(x => [x.date, x.id, x.attachedTo]), [
      ['2025-04-01', 'xb', null],
      ['2025-04-01', 'ab', null],            // a body hymn with no row on either side
      ['2025-04-01', 'ag', 'add stichera 501 aposticha 0'],
      ['2025-04-01', 'an', 'add stichera 501 aposticha -1'],
      ['2025-04-01', 'tx', null],
      ['2025-04-01', 'tg', null],
      ['2025-04-02', 'ag', 'add stichera 501 aposticha 0'],
      ['2025-04-03', 'ag', 'add stichera 501 aposticha 0'],
    ]);
    const add0 = res.menaion.entries.find(e => e.variantId === 'add#501#aposticha#0');
    assert.equal(add0.value.text, 'GLORY THREE', 'newest edition');
    assert.deepEqual(add0._meta.sources, ['2025-04-01', '2025-04-02', '2025-04-03']);
    assert.ok(res.report.editions.some(e => e.address === 'add stichera 501 aposticha 0'), 'an add\'s editions are reported');
  });

  it('INV-11: addresses no layer can take are reported, never written', () => {
    const OCTO2 = { t: {
      arr: [{ verses: ['A', ['B']], label: 'L', note: 'N', _x: 'Y', n: 3, z: null }, { text: 'T', refrainNote: 'E' }],
      composite: { verses: ['C'] }, nul: { text: null },
      lauds: [{ text: 'LT', verse: 'LV', canon: 'c', label: 'L' }],
    } };
    const b2 = { ...base, node: () => OCTO2,
      commemoration: (id) => (id === 999 ? null : base.commemoration(id)),
      stichera: (c, s, o) => (c === 999 && o === 1 ? { text: 'A ROW WITH NO COMMEMORATION' } : c === 501 && o === 7 ? { text: null } : (c === 501 && o === 3 ? { text: 'BASE TAKEN' } : base.stichera(c, s, o))),
    };
    const obs = (text) => [{ date: '2025-01-01', text, tone: null }];
    const pairs = new Map();
    const put = (src, text) => { const a = fill.addressOf(src); pairs.set(a.key, { addr: a, obs: obs(text) }); };
    put({ kind: 'node', file: 'o.json', path: ['t', 'arr', 0, 'verses', 0] }, 'GA');
    put({ kind: 'node', file: 'o.json', path: ['t', 'arr', 0, 'verses', 1, 0] }, 'GB');
    put({ kind: 'node', file: 'o.json', path: ['t', 'arr', 1] }, 'GT');
    put({ kind: 'node', file: 'o.json', path: ['t', 'missing'] }, 'GM');
    put({ kind: 'node', file: 'o.json', path: ['t', 'composite'] }, 'GC');
    put({ kind: 'node', file: 'o.json', path: ['t', 'nul'] }, 'GN');
    put({ kind: 'node', file: 'o.json', path: ['t', 'lauds', 0] }, 'GL');      // its verse is not covered
    put(st(999, 1), 'NO COMM');               // a commemoration the base lacks
    put(st(501, 8), 'NO ROW');                // a row the base lacks
    put(st(501, 7), 'NULL ROW TEXT');
    put({ kind: 'code', file: 'calendar/x.js', name: 'y' }, 'CODE');
    const adds = new Map([
      ['add stichera 501 lordICall 3', { add: { key: 'add stichera 501 lordICall 3', commemoration: 501, section: 'lordICall', order: 3 }, obs: obs('TAKEN') }],
      ['add stichera 999 lordICall 4', { add: { key: 'add stichera 999 lordICall 4', commemoration: 999, section: 'lordICall', order: 4 }, obs: obs('ORPHAN') }],
    ]);
    // Two different Guide-only hymns at one add address, one date each: a tie.
    adds.set('add stichera 501 lordICall 5', { add: { key: 'add stichera 501 lordICall 5', commemoration: 501, section: 'lordICall', order: 5 },
      obs: [{ date: '2025-01-01', text: 'MARTYRS CROWNS CONTEST', tone: null }, { date: '2026-01-01', text: 'VIRGINS LAMPS SHINING', tone: null }] });
    const res = fill.build({ pairs, adds, gaps: new Map(), guideOnly: [], sections: { aligned: 0, notInRender: [], notInGuide: new Map() },
      unrendered: [], keptSlots: 0 }, { base: b2, layer: 'antiochian' });
    assert.deepEqual(res.overlays.get('o.json').t,
      { arr: [{ verses: ['GA', ['GB']], label: 'L', note: 'N', _x: 'Y', n: 3, z: null }, { text: 'GT', refrainNote: 'E' }] },
      'the array is complete: written whole, its metadata as it was');
    assert.deepEqual(res.report.unresolved.map(u => [u.address, u.why]), [
      ['node o.json t/composite', 'a node holding several hymns'],
      ['node o.json t/missing', 'no base node'],
      ['node o.json t/nul', 'a node holding several hymns'],
      ['row stichera 501 lordICall 7', 'no base row'],
      ['row stichera 501 lordICall 8', 'no base row'],
      ['row stichera 999 lordICall 1', 'no base row'],
      ['add stichera 501 lordICall 3', 'the base holds this address'],
      ['add stichera 999 lordICall 4', 'no commemoration'],
    ]);
    assert.deepEqual(res.report.unlayerable.map(u => u.kind), ['code:code']);
    assert.deepEqual(res.menaion.entries, [], 'nothing written: not even the tied add');
    assert.deepEqual(res.report.ambiguous.map(a => [a.address, a.hymns.length]), [['add stichera 501 lordICall 5', 2]]);
    assert.deepEqual(fill.textLeaves(OCTO2.t.arr).map(p => p.join('/')), ['0/verses/0', '0/verses/1/0', '1/text'],
      'an object\'s text is a hymn; strings beside it that are not sung are not');
    assert.deepEqual(fill.textLeaves(OCTO2.t.lauds).map(p => p.join('/')), ['0/text', '0/verse'],
      'a verse beside the text is sung: the array needs it covered too');
    assert.deepEqual(res.report.pendingArrays.find(a => a.address === 'node o.json t/lauds'),
      { address: 'node o.json t/lauds', covered: 1, of: 2 }, 'never written whole with the base verse left in');
    assert.equal(res.overlays.get('o.json').t.lauds, undefined);
  });

  it('INV-12: a rewrite removes only its own stale files', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl128-stale-'));
    try {
      const mark = JSON.stringify({ _fill: { generatedBy: fill.GENERATED_BY } });
      fs.mkdirSync(path.join(tmp, 'antiochian', 'menaion'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'antiochian', 'menaion', 'old.json'), mark);   // ours, nested, stale
      fs.writeFileSync(path.join(tmp, 'antiochian', 'notes.txt'), mark);             // not a JSON file
      fs.writeFileSync(path.join(tmp, 'antiochian', 'hand.json'), '{"x":1}');        // hand-placed
      fill.writeLayers(result, tmp, { layer: 'antiochian' });
      assert.equal(fs.existsSync(path.join(tmp, 'antiochian', 'menaion', 'old.json')), false);
      assert.equal(fs.existsSync(path.join(tmp, 'antiochian', 'notes.txt')), true);
      assert.equal(fs.existsSync(path.join(tmp, 'antiochian', 'hand.json')), true);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('INV-13: reads converted files, skipping what is not one (named, never quoted)', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl128-in-'));
    try {
      const w = (rel, body) => { fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true }); fs.writeFileSync(path.join(tmp, rel), body); };
      const ok = (date, service, extra = {}) => JSON.stringify({ date, service, sections: {}, ...extra });
      w('antiochian/vespers/2026-01-03.json', ok('2026-01-03', 'vespers'));
      w('antiochian/liturgy/2025-01-05.json', ok('2025-01-05', 'liturgy'));
      w('antiochian/vespers/2025-01-04.json', ok('2025-01-04', 'vespers'));
      w('a.txt', 'SECRET TEXT');
      w('bad.json', '{ "SECRET TEXT');
      w('null.json', 'null');
      w('nosections.json', JSON.stringify({ date: '2025-01-01', service: 'vespers' }));
      w('nodate.json', JSON.stringify({ service: 'vespers', sections: {} }));
      w('baddate.json', ok('Jan 1', 'vespers'));
      w('noservice.json', JSON.stringify({ date: '2025-01-01', sections: {} }));
      w('dup.json', ok('2025-01-01', 'vespers', { file: { duplicate: true } }));
      w('nodup.json', ok('2025-01-02', 'vespers', { file: { duplicate: false } }));
      const { files, skipped } = fill.readConverted(tmp);
      assert.deepEqual(files.map(f => f.rel), ['nodup.json', 'antiochian/vespers/2025-01-04.json',
        'antiochian/liturgy/2025-01-05.json', 'antiochian/vespers/2026-01-03.json']);
      assert.deepEqual(Object.fromEntries(skipped.map(s => [s.file, s.why])), {
        'bad.json': 'not JSON', 'null.json': 'not a converted propers file', 'nosections.json': 'not a converted propers file',
        'nodate.json': 'not a converted propers file', 'baddate.json': 'not a converted propers file',
        'noservice.json': 'not a converted propers file', 'dup.json': 'a duplicate upload',
      });
      assert.doesNotMatch(JSON.stringify(skipped), /SECRET/);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  describe('INV-14: hymns, not texts: the best-attested hymn is written; verses go with their hymns', () => {
    const MP = 'Matins Prokeimenon';
    const T3 = (...p) => node('tone3', ...p);
    const versesBlock = (section, id, src) => ({ section, id, type: 'verse', src, text: `base ${id}` });
    const R14 = {
      matins: [
        hymn(MP, 'mat-prok-refrain', 3, T3('sunday', 'matins', 'prokeimenon', 'refrain')),
        versesBlock(MP, 'mat-prok-verse', T3('sunday', 'matins', 'prokeimenon', 'verse')),
        hymn(MP, 'mat-prok-refrain-2', 3, T3('sunday', 'matins', 'prokeimenon', 'refrain')),
        versesBlock('Lauds', 'lauds-verse-0', T3('sunday', 'matins', 'laudsStichera', 0, 'verse')),
        hymn('Lauds', 'lauds-hymn-0', 3, T3('sunday', 'matins', 'laudsStichera', 0)),
        versesBlock('Lauds', 'lauds-verse-1', T3('sunday', 'matins', 'laudsStichera', 1, 'verse')),
        hymn('Lauds', 'lauds-hymn-1', 3, T3('sunday', 'matins', 'laudsStichera', 1)),
      ],
      vespers: [hymn('Troparia', 'troparion-1', 3, T3('saturday', 'vespers', 'troparion'))],
    };
    const r14 = async (service) => R14[service] || null;
    const mfile = (date, sections) => ({ rel: `antiochian/matins/${date}.json`,
      data: { date, jurisdiction: 'antiochian', service: 'matins', sections } });
    const WEEKLY = 'WEEKLY PROKEIMENON ARISE LORD', WEEKLY_V = 'WEEKLY VERSE PRAISE MIGHTY';
    const FEAST = 'FEAST PROKEIMENON SHINING GLORIOUS', FEAST_V = 'FEAST VERSE THRONE HEAVENLY';
    const L0 = 'LAUDS ALPHA BRAVO CHARLIE DELTA', L0_EDIT = 'LAUDS ALPHA BRAVO CHARLIE DELTAS';
    const L1 = 'LAUDS ECHO FOXTROT GOLF HOTEL';
    const LV0 = 'PSALM VERSE ZERO HEAVENS', LV1 = 'PSALM VERSE ANGELS HOSTS';
    const SAINT_V = 'SAINT VERSE MARTYR CROWNS';
    const lauds = (l0, tone0 = 3, v0 = LV0) => [gv('lv0', v0), g('l0', tone0, l0), gv('lv1', LV1), g('l1', 3, L1)];
    const prok = (refrain, verse) => [g('p', 3, refrain), gv('pv', verse), g('p2', 3, refrain)];
    const FILES14 = [
      // (a) The weekly prokeimenon on three dates; (c) the Lauds hymn's older edition on the same three.
      mfile('2025-01-05', { [MP]: prok(WEEKLY, WEEKLY_V), Lauds: lauds(L0) }),
      mfile('2025-03-02', { [MP]: prok(WEEKLY, WEEKLY_V), Lauds: lauds(L0) }),
      mfile('2025-04-27', { [MP]: prok(WEEKLY, WEEKLY_V), Lauds: lauds(L0) }),
      // (a) A feast's prokeimenon on the NEWEST date pairs with the same slot.
      // (c) The Lauds hymn re-edited (one word changed) on that date only.
      mfile('2026-01-04', { [MP]: prok(FEAST, FEAST_V), Lauds: lauds(L0_EDIT) }),
      // (d) A saint's verse before a hymn that cannot pair (its tone conflicts).
      mfile('2026-03-01', { Lauds: lauds('SAINT STICHERON UNPAIRED WORDS', 5, SAINT_V) }),
      // (b) Two different troparia, each on two dates: a tie.
      file('2025-05-03', { Troparia: [g('t', 3, 'TROPARION XRAY YANKEE ZULU')] }),
      file('2025-06-28', { Troparia: [g('t', 3, 'TROPARION XRAY YANKEE ZULU')] }),
      file('2026-05-02', { Troparia: [g('t', 3, 'KONTAKION HOTEL INDIA JULIET')] }),
      file('2026-06-27', { Troparia: [g('t', 3, 'KONTAKION HOTEL INDIA JULIET')] }),
    ];
    let res;
    before(async () => { res = await fill.fillLayers({ files: FILES14, render: r14, base, layer: 'antiochian' }); });
    const W3 = ['2025-01-05', '2025-03-02', '2025-04-27'];
    const ed = (text, dates) => ({ sha256: nsha(text), dates });

    it('(a) the weekly prokeimenon (3 dates) is written; the feast one (newest) is another hymn', () => {
      const oct = res.overlays.get('octoechos.json');
      assert.deepEqual(oct.tone3.sunday.matins.prokeimenon, { refrain: WEEKLY, verse: WEEKLY_V });
      assert.deepEqual(oct._fill.entries['tone3/sunday/matins/prokeimenon/refrain'], {
        sources: W3, editions: [ed(WEEKLY, W3)],
        otherHymns: [{ dates: ['2026-01-04'], editions: [ed(FEAST, ['2026-01-04'])] }],
      });
      const other = res.report.otherHymns.find(o => o.address === 'node octoechos.json tone3/sunday/matins/prokeimenon/refrain');
      assert.deepEqual(other, { address: other.address,
        written: { sha256: nsha(WEEKLY).slice(0, 12), editions: 1, dates: W3 },
        hymns: [{ sha256: nsha(FEAST).slice(0, 12), editions: 1, dates: ['2026-01-04'] }] });
      assert.equal(res.report.counts.otherHymns, 2, 'the refrain and its verse');
      assert.doesNotMatch(JSON.stringify(res.report), /PROKEIMENON|VERSE|LAUDS|TROPARION|KONTAKION/, 'no text');
    });

    it('(b) two hymns on as many dates: nothing written, reported ambiguous', () => {
      const oct = res.overlays.get('octoechos.json');
      assert.equal(oct.tone3.saturday, undefined);
      assert.equal(oct._fill.entries['tone3/saturday/vespers/troparion/text'], undefined);
      assert.equal(res.report.counts.ambiguous, 1);
      assert.deepEqual(res.report.ambiguous, [{ address: 'node octoechos.json tone3/saturday/vespers/troparion',
        hymns: [{ sha256: nsha('KONTAKION HOTEL INDIA JULIET').slice(0, 12), editions: 1, dates: ['2026-05-02', '2026-06-27'] },
          { sha256: nsha('TROPARION XRAY YANKEE ZULU').slice(0, 12), editions: 1, dates: ['2025-05-03', '2025-06-28'] }] }]);
    });

    it('the grouping does not chain, and seeds from the best-attested edition', () => {
      // B overlaps A and C; A and C share nothing. C is best attested, so B joins C.
      const A = 'ALPHA BRAVO CHARLIE DELTA', B = 'CHARLIE DELTA ECHO FOXTROT', C = 'ECHO FOXTROT GOLF HOTEL';
      assert.ok(fill.overlap(A, B) >= fill.SAME_HYMN && fill.overlap(B, C) >= fill.SAME_HYMN && fill.overlap(A, C) < fill.SAME_HYMN);
      const o = (text, ...dates) => dates.map(date => ({ date, text, tone: null }));
      const obs = [...o(A, '2023-01-01', '2024-01-01'), ...o(B, '2025-01-01'), ...o(C, '2020-01-01', '2021-01-01', '2022-01-01')];
      const hymns = fill.hymnsOf(obs);
      assert.deepEqual(hymns.map(h => h.editions.map(e => e.text)), [[B, C], [A]]);
      const { hymn, others } = fill.chooseHymn(obs);
      assert.equal(hymn.editions[0].text, B, 'the newest edition of the best-attested hymn');
      assert.deepEqual(others.map(h => h.dates), [['2023-01-01', '2024-01-01']]);
    });

    it('the grouping does not chain when the bridge is seeded between its two ends', () => {
      // Same A, B, C. Seed order A, B, C: B joins A; C overlaps B but not A, so
      // complete linkage starts a new hymn. Single linkage (every -> some) would
      // chain all three into one hymn and write C.
      const A = 'ALPHA BRAVO CHARLIE DELTA', B = 'CHARLIE DELTA ECHO FOXTROT', C = 'ECHO FOXTROT GOLF HOTEL';
      const o = (text, ...dates) => dates.map(date => ({ date, text, tone: null }));
      const obs = [...o(A, '2020-01-01', '2021-01-01', '2022-01-01'), ...o(B, '2023-01-01', '2024-01-01'), ...o(C, '2025-01-01')];
      assert.deepEqual(fill.hymnsOf(obs).map(h => h.editions.map(e => e.text)), [[B, A], [C]]);
      const { hymn, others } = fill.chooseHymn(obs);
      assert.equal(hymn.editions[0].text, B, 'the newest edition of the best-attested hymn');
      assert.deepEqual(others.map(h => h.dates), [['2025-01-01']]);
    });

    it('(c) a re-edit on fewer dates is still the newest edition of the written hymn', () => {
      const four = [...W3, '2026-01-04'];
      assert.deepEqual(res.overlays.get('octoechos.json')._fill.entries['tone3/sunday/matins/laudsStichera/0/text'],
        { sources: four, editions: [ed(L0_EDIT, ['2026-01-04']), ed(L0, W3)] });
      assert.ok(res.report.editions.some(e => e.address === 'node octoechos.json tone3/sunday/matins/laudsStichera/0'));
      assert.ok(fill.overlap(L0, L0_EDIT) >= fill.SAME_HYMN && fill.overlap(WEEKLY, FEAST) < fill.SAME_HYMN);
    });

    it('(d) a verse whose hymn does not pair does not pair; (e) the Lauds array is written with the Guide verses', () => {
      const oct = res.overlays.get('octoechos.json');
      const v0 = 'tone3/sunday/matins/laudsStichera/0/verse';
      // Without the verse rule the saint's verse pairs on 2026-03-01 (another hymn there).
      assert.deepEqual(oct._fill.entries[v0], { sources: [...W3, '2026-01-04'], editions: [ed(LV0, [...W3, '2026-01-04'])] });
      assert.deepEqual(res.report.gaps.find(x => x.address === `node octoechos.json ${v0}`),
        { address: `node octoechos.json ${v0}`, service: 'matins', section: 'Lauds', dates: 1, filledElsewhere: true });
      // The verse before a hymn that pairs still pairs on that date.
      assert.deepEqual(oct._fill.entries['tone3/sunday/matins/laudsStichera/1/verse'].sources, [...W3, '2026-01-04', '2026-03-01']);
      // The prokeimenon verse has no hymn slot after it (its refrain repeats are one slot): it stands alone.
      assert.ok(oct._fill.entries['tone3/sunday/matins/prokeimenon/verse']);
      assert.deepEqual(oct.tone3.sunday.matins.laudsStichera,
        [{ text: L0_EDIT, verse: LV0, label: 'x' }, { text: L1, verse: LV1 }], 'written whole, every sung leaf from the Guide');
      // Direct: a verse pairs only when the next hymn after it pairs with the next hymn slot.
      const S = [{ type: 'verse' }, { type: 'hymn' }, { type: 'verse' }];
      const I = [{ type: 'verse' }, { type: 'hymn' }, { type: 'verse' }];
      assert.deepEqual(fill.versesWithTheirHymns(I, S, [[0, 0], [1, 1], [2, 2]]), [[0, 0], [1, 1], [2, 2]]);
      assert.deepEqual(fill.versesWithTheirHymns(I, S, [[0, 0], [2, 2]]), [[2, 2]], 'hymn unpaired: its verse goes');
      assert.deepEqual(fill.versesWithTheirHymns([{ type: 'verse' }], S, [[0, 0]]), [], 'no Guide hymn after the verse');
      // Two render verses before one hymn: the verse's hymn is the next HYMN slot, not the next slot.
      assert.deepEqual(fill.versesWithTheirHymns([{ type: 'verse' }, { type: 'hymn' }], [{ type: 'verse' }, { type: 'verse' }, { type: 'hymn' }],
        [[0, 0], [1, 2]]), [[0, 0], [1, 2]]);
    });
  });

  describe('INV-6: end to end on a real render', () => {
    const ENV = ['PRIVATE_VARIABLE_SOURCES_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
    let saved, renderReal, out, guide, pre;
    const placeholder = new Map();     // address key → placeholder
    before(async () => {
      saved = Object.fromEntries(ENV.map(k => [k, process.env[k]]));
      renderReal = fill.makeRenderer({ layer: 'antiochian' });
      pre = await renderReal('vespers', '2026-12-19');
      assert.ok(Array.isArray(pre), 'the alignment render answers');
      const sections = {};
      let n = 0;
      for (const b of pre) {
        if (![LIC, 'Evening Prokeimenon', 'Aposticha', 'Troparia'].includes(b.section)) continue;
        sections[b.section] = sections[b.section] || [];
        if (b.type === 'doxology') { sections[b.section].push(gd(`d-${n++}`, b.text)); continue; }
        if (!b.src || !['hymn', 'verse'].includes(b.type)) continue;
        const k = fill.addressOf(b.src).key;
        if (!placeholder.has(k)) placeholder.set(k, `GL128 SYNTHETIC PLACEHOLDER ${placeholder.size}`);
        sections[b.section].push({ id: `j-${n++}`, type: b.type, tone: b.tone, text: placeholder.get(k) });
      }
      guide = [{ rel: 'antiochian/vespers/2026-12-19.json',
        data: { date: '2026-12-19', jurisdiction: 'antiochian', service: 'vespers', sections } }];
      out = fs.mkdtempSync(path.join(os.tmpdir(), 'gl128-e2e-'));
    });
    after(() => {
      renderReal?.dispose();
      for (const k of ENV) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
      require(path.join(ROOT, 'server-lib', 'sources', 'menaion-overrides')).invalidateMenaionLayers();
      require(path.join(ROOT, 'server-lib', 'sources', 'variable-source-overlay')).invalidateVariableSourceOverlay();
      require(path.join(ROOT, 'server-lib', 'sources', 'octoechos-overlay')).invalidateOctoechosOverlay();
      if (out) fs.rmSync(out, { recursive: true, force: true });
    });

    it('every slot pairs, the layers are written, and the layered render puts each text back at its block', async () => {
      const realBase = fill.makeBase();
      let res;
      try { res = await fill.fillLayers({ files: guide, render: renderReal, base: realBase, layer: 'antiochian' }); }
      finally { realBase.close(); }
      const c = res.report.counts;
      assert.equal(c.gapAddresses, 0, 'every render slot pairs with its synthetic hymn');
      assert.equal(c.guideOnly, 0);
      assert.ok(res.menaion.entries.length >= 10, `Menaion entries: ${res.menaion.entries.length}`);
      for (const e of res.menaion.entries) assert.equal(e.target.expect.length, 1);
      fill.writeLayers(res, out, { layer: 'antiochian' });

      // Render again with the layers in the private root.
      process.env.PRIVATE_VARIABLE_SOURCES_DIR = out;
      require(path.join(ROOT, 'server-lib', 'sources', 'menaion-overrides')).invalidateMenaionLayers();
      require(path.join(ROOT, 'server-lib', 'sources', 'variable-source-overlay')).invalidateVariableSourceOverlay();
      require(path.join(ROOT, 'server-lib', 'sources', 'octoechos-overlay')).invalidateOctoechosOverlay();
      renderReal.clear();
      const post = await renderReal('vespers', '2026-12-19');
      const byId = new Map(post.map(b => [b.id, b]));
      let rows = 0, nodes = 0;
      const writtenNode = (k) => {
        const [, rel, p] = k.split(' ');
        const o = res.overlays.get(rel);
        return o && p.split('/').reduce((v, x) => (v && typeof v === 'object' ? v[x] : undefined), o) !== undefined;
      };
      for (const b of pre) {
        if (!b.src || !placeholder.size) continue;
        const k = fill.addressOf(b.src).key;
        if (!placeholder.has(k)) continue;
        const isRow = b.src.kind === 'row';
        if (!isRow && !writtenNode(k)) continue;      // a pending array stays base
        const a = byId.get(b.id);
        assert.ok(a, `${b.id} is still in the render`);
        assert.equal(a.text.replace(/\s+/g, ' ').trim().toUpperCase(), placeholder.get(k).toUpperCase(),
          `${b.section} ${b.id} sings its own address's text`);
        if (isRow) rows++; else nodes++;
      }
      assert.ok(rows >= 10, `Menaion rows replaced at their blocks: ${rows}`);
      assert.ok(nodes >= 4, `variable-source nodes replaced at their blocks: ${nodes}`);
      assert.ok(res.overlays.has('prokeimena.json') && res.overlays.has('octoechos.json'), [...res.overlays.keys()].join());
    });

    it('the CLI: usage, --dry-run writes nothing, --report and --out in any order, no text printed', () => {
      const { spawnSync } = require('node:child_process');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl128-cli-'));
      try {
        const conv = path.join(tmp, 'converted');
        fs.mkdirSync(path.join(conv, 'antiochian', 'vespers'), { recursive: true });
        fs.writeFileSync(path.join(conv, 'antiochian', 'vespers', '2026-12-19.json'), JSON.stringify(guide[0].data));
        const env = { ...process.env };
        for (const k of ENV) delete env[k];
        const run = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian', 'fill-layers.js'), ...a],
          { cwd: ROOT, env, encoding: 'utf8', timeout: 120000 });
        assert.equal(run().status, 2, 'no converted dir: usage');
        assert.equal(run(conv, '--layer', 'a/b').status, 2, 'an unsafe layer id');
        // A dry run may name an output it could never write: it writes nothing.
        const dry = run('--dry-run', conv, '--out', PROBE);
        assert.equal(dry.status, 0, dry.stderr);
        assert.match(dry.stdout, /paired: \d+ addresses/);
        assert.equal(fs.existsSync(PROBE), false);
        // Not a dry run: that output is refused before anything is read.
        assert.equal(run(conv, '--out', PROBE).status, 1);
        assert.equal(fs.existsSync(PROBE), false);
        const out = path.join(tmp, 'out'), rep = path.join(tmp, 'report', 'r.json');
        const real = run('--out', out, '--report', rep, conv);
        assert.equal(real.status, 0, real.stderr);
        assert.ok(fs.existsSync(path.join(out, 'menaion-layers', 'antiochian.json')));
        assert.ok(fs.existsSync(path.join(out, 'antiochian', 'prokeimena.json')));
        const report = JSON.parse(fs.readFileSync(rep, 'utf8'));
        assert.equal(report.counts.files, 1);
        assert.equal(report.counts.gapAddresses, 0);
        for (const t of [real.stdout, real.stderr, dry.stdout, JSON.stringify(report)]) assert.doesNotMatch(t, /GL128 SYNTHETIC/);
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(PROBE, { recursive: true, force: true }); }
    });
  });
});
