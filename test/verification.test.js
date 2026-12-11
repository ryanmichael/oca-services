'use strict';

// scripts/lib/verification.js — the pure half of the verification report.
// Each test is written to FAIL if the rule it guards is broken; the comments
// say how it was falsified.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const V = require('../scripts/lib/verification');
const { renderHtml, esc } = require('../scripts/lib/verification-html');

const hymn = (id, section, text, extra = {}) => ({ id, section, type: 'hymn', speaker: 'choir', text, ...extra });
const rubric = (section, text) => ({ id: 'r', section, type: 'rubric', speaker: null, text });
const LONG = 'Thy Resurrection, O Christ our Saviour, the angels in heaven sing; enable us on earth';

test('scope: choir and all count; reader parts, litanies and rubrics do not', () => {
  assert.equal(V.inScope(hymn('a', 'Trisagion', LONG)), true);
  assert.equal(V.inScope(hymn('a', 'The Creed', LONG, { speaker: 'all' })), true);
  assert.equal(V.inScope(hymn('a', 'Third Antiphon', LONG, { speaker: 'reader' })), false);
  assert.equal(V.inScope(hymn('a', 'Great Litany', 'Lord, have mercy.')), false);
  assert.equal(V.inScope(rubric('Troparia', 'Troparion of the Resurrection, Tone 3:')), false);
});

test('classify: Vespers by its source book', () => {
  const ctx = { cls: 'sat-great-vespers', season: 'ordinaryTime' };
  assert.equal(V.classify(hymn('x', 'Aposticha', LONG, { source: 'octoechos' }), ctx), 'tone');
  assert.equal(V.classify(hymn('x', 'Aposticha', LONG, { source: 'menaion' }), ctx), 'saint');
  assert.equal(V.classify(hymn('x', 'Aposticha', LONG, { source: 'triodion' }), ctx), 'season');
  assert.equal(V.classify(hymn('x', 'Aposticha', LONG, { source: 'feast' }), ctx), 'feast');
  assert.equal(V.classify(hymn('x', 'Gladsome Light', LONG), ctx), 'fixed');
});

test('classify: Liturgy troparia by the rubric that precedes them, not the block', () => {
  const blocks = [
    rubric('Troparia', 'Troparion of the Resurrection, Tone 3:'), hymn('trop-0', 'Troparia', LONG + ' a'),
    rubric('Troparia', 'Troparion of the Patron of the Temple, Tone 8:'), hymn('trop-1', 'Troparia', LONG + ' b'),
    rubric('Troparia', 'Troparion of St Herman, Tone 7:'), hymn('trop-2', 'Troparia', LONG + ' c'),
    rubric('Kontakia', 'Kontakion of Pascha, Tone 8:'), hymn('kont-0', 'Kontakia', LONG + ' d'),
    hymn('kont-3', 'Kontakia', 'Steadfast Protectress of Christians, constant advocate before the Creator'),
    hymn('beat-v1', 'Third Antiphon', 'Blessed are the poor in spirit, for theirs is the Kingdom of Heaven.'),
    hymn('prok-refrain', 'Prokeimenon', LONG + ' e'), hymn('prok-2-refrain', 'Prokeimenon', LONG + ' f'),
    hymn('ch-text', 'Communion Hymn', 'Praise the Lord from the heavens! Praise Him in the highest! Alleluia.'),
  ];
  const k = Object.fromEntries(V.scopedBlocks(blocks, { cls: 'sun-liturgy', season: 'ordinaryTime' }).map(b => [b.id, b.kind]));
  assert.deepEqual(k, { 'trop-0': 'tone', 'trop-1': 'fixed', 'trop-2': 'saint', 'kont-0': 'season', 'kont-3': 'fixed',
                        'beat-v1': 'fixed', 'prok-refrain': 'tone', 'prok-2-refrain': 'saint', 'ch-text': 'fixed' });
  // The rubric must NOT leak across a section boundary (falsified by removing
  // the section reset in scopedBlocks: trop-2's rubric then labels kont-0).
  const k2 = V.scopedBlocks([rubric('Troparia', 'Troparion of the Resurrection, Tone 1:'), hymn('k', 'Kontakia', LONG)],
                            { cls: 'sun-liturgy', season: 'ordinaryTime' });
  assert.equal(k2[0].kind, 'saint');
  // On a Great Feast the propers are the feast's, whatever the rubric says.
  const f = V.scopedBlocks(blocks.slice(4, 6), { cls: 'feast-liturgy', season: 'ordinaryTime' });
  assert.equal(f[0].kind, 'feast');
});

test('aggregate: all → ok, some → part, none → none, unmeasurable → na', () => {
  assert.equal(V.aggregate(['ok', 'ok', 'na']), 'ok');
  assert.equal(V.aggregate(['ok', 'diff']), 'diff');
  assert.equal(V.aggregate(['ok', 'none']), 'part');
  assert.equal(V.aggregate(['diff', 'none']), 'part');
  assert.equal(V.aggregate(['none', 'none']), 'none');
  assert.equal(V.aggregate(['na']), 'na');
  assert.equal(V.aggregate([]), 'na');
});

// The ledger is keyed by TEXT within (family, section, kind). This is the
// falsification of the whole report: a check must carry to the same text on
// another date, and must NOT carry to an edited text or another section.
test('ledger: a check carries by text, and an edited or moved text is unchecked again', () => {
  const ctx = { cls: 'sat-great-vespers', season: 'ordinaryTime' };
  const seen = V.scopedBlocks([hymn('lic-hymn-v6', 'Lord, I Have Cried', LONG, { source: 'octoechos' }),
                               hymn('lic-hymn-v5', 'Lord, I Have Cried', LONG + ' twice', { source: 'octoechos' })], ctx);
  const sheet = { name: 's', date: '2026-10-03', detail: [{ verdict: 'verbatim', matched: 'lic-hymn-v6' },
                                                          { verdict: 'located', matched: 'lic-hymn-v5' }] };
  const ledger = V.buildLedger([sheet], () => ({ family: 'vespers', blocks: seen }));

  const later = (id, section, text) => V.scopedBlocks([hymn(id, section, text, { source: 'octoechos' })], ctx)[0];
  // Same text, eight weeks later, different slot id → still checked.
  assert.equal(V.blockState(ledger, 'vespers', later('lic-hymn-v9', 'Lord, I Have Cried', LONG)), 'ok');
  assert.equal(V.blockState(ledger, 'vespers', later('lic-hymn-v4', 'Lord, I Have Cried', LONG + ' twice')), 'diff');
  // One word changed → unchecked.
  assert.equal(V.blockState(ledger, 'vespers', later('lic-hymn-v6', 'Lord, I Have Cried', LONG.replace('angels', 'saints'))), 'none');
  // Same text in another section → unchecked.
  assert.equal(V.blockState(ledger, 'vespers', later('apost-hymn-1', 'Aposticha', LONG)), 'none');
  // Same text in the other family → unchecked.
  assert.equal(V.blockState(ledger, 'liturgy', later('lic-hymn-v6', 'Lord, I Have Cried', LONG)), 'none');
  // A short text the matcher could never score is 'na', never 'none'.
  assert.equal(V.blockState(ledger, 'vespers', later('x', 'Lord, I Have Cried', 'Glory to Thee, O God.')), 'na');
});

test('ledger: verbatim on one sheet beats located on another', () => {
  const ctx = { cls: 'sat-great-vespers', season: 'ordinaryTime' };
  const b = V.scopedBlocks([hymn('troparion-1', 'Troparia', LONG, { source: 'octoechos' })], ctx);
  const mk = (date, verdict) => ({ name: date, date, detail: [{ verdict, matched: 'troparion-1' }] });
  for (const order of [[mk('2026-01-01', 'located'), mk('2026-02-01', 'verbatim')],
                       [mk('2026-01-01', 'verbatim'), mk('2026-02-01', 'located')]]) {
    const l = V.buildLedger(order, () => ({ family: 'vespers', blocks: b }));
    assert.equal(V.blockState(l, 'vespers', b[0]), 'ok');
  }
  // MISS and other-service verdicts confirm nothing.
  const l = V.buildLedger([{ name: 'm', date: '2026-01-01', detail: [{ verdict: 'other-service', matched: 'troparion-1' },
                                                                      { verdict: 'MISS', matched: null }] }],
                          () => ({ family: 'vespers', blocks: b }));
  assert.equal(l.size, 0);
});

test('evidence: malformed entries are rejected; "pick" is not "checked"', () => {
  const ok = { services: ['sun-liturgy'], section: 'The Creed', status: 'checked', citation: 'Parish choir book, the Creed', checkedOn: '2026-08-07' };
  assert.deepEqual(V.validateEvidence({ entries: [ok] }), []);
  assert.equal(V.validateEvidence({ entries: [{ ...ok, status: 'verified' }] }).length, 1);
  assert.equal(V.validateEvidence({ entries: [{ ...ok, citation: '' }] }).length, 1);
  assert.equal(V.validateEvidence({ entries: [{ ...ok, services: ['sunday'] }] }).length, 1);
  assert.equal(V.validateEvidence({ entries: [{ ...ok, checkedOn: 'Aug 7' }] }).length, 1);
  assert.equal(V.handState(ok), 'ok');
  assert.equal(V.handState({ ...ok, status: 'abridged' }), 'ok');
  assert.equal(V.handState({ ...ok, status: 'pick' }), 'none');
});

test('evidence files in audit/verification/ are well formed', () => {
  const dir = path.join(__dirname, '..', 'audit', 'verification');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  assert.ok(files.length >= 1);
  for (const f of files) {
    const ev = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.deepEqual(V.validateEvidence(ev), [], f);
    assert.equal(ev.parish, f.replace(/\.json$/, ''), `${f}: parish must match the file name`);
  }
});

test('html: text from renders and evidence is escaped', () => {
  assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  const cls = (id) => ({ ...V.CLASSES[id], id, services: 1, packets: 0, toneRows: [], datedRows: [],
    fixedRows: [{ section: '<script>x</script>', pos: 0, state: 'ok', occasional: false, source: 'Choir "book"', citation: '<b>', pick: false }],
    tiles: { fixed: { ok: 1 }, tones: {}, dated: {} } });
  const html = renderHtml({ parish: 'p', parishName: 'P', asOf: '2026-12-11', year: 2026,
    classes: Object.fromEntries(Object.keys(V.CLASSES).map(k => [k, cls(k)])),
    upcoming: [], progress: [], sources: { sheets: 0, packets: 0, hand: 0 }, dropped: {} });
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('&lt;script&gt;x&lt;/script&gt;'));
  assert.ok(!/data-tip="<b>/.test(html));
});
