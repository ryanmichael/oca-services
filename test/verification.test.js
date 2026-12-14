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
const { wordHunks } = require('../scripts/lib/word-hunks');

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

test('aggregate: all → ok, some → part, none → none, unmeasurable → na; any recheck surfaces', () => {
  assert.equal(V.aggregate(['ok', 'ok', 'na']), 'ok');
  assert.equal(V.aggregate(['ok', 'diff']), 'diff');
  // A changed text must not be averaged away into "partly" (falsified 2026-12-11).
  assert.equal(V.aggregate(['recheck', 'none', 'none']), 'recheck');
  assert.equal(V.aggregate(['ok', 'recheck']), 'recheck');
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
  const sheet = { name: 's', date: '2026-10-03', detail: [{ verdict: 'verbatim', matched: 'lic-hymn-v6', hunks: [] },
                                                          { verdict: 'located', matched: 'lic-hymn-v5', hunks: [] }] };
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
  const mk = (date, verdict) => ({ name: date, date, detail: [{ verdict, matched: 'troparion-1', hunks: [] }] });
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
  assert.equal(V.validateEvidence({ entries: [{ ...ok, status: 'pick' }] }).length, 1, 'a pick must name its variant');
  assert.equal(V.validateEvidence({ entries: [{ ...ok, transcript: '../etc/passwd.json#x' }] }).length, 1);
  assert.equal(V.validateEvidence({ entries: [{ ...ok, transcript: 'fixed-texts/a.json#creed' }] }).length, 0);
  assert.equal(V.validateEvidence({ entries: [ok, { ...ok }] }).length, 1, 'duplicate entry');
});

test('evidence files in audit/verification/ are well formed', () => {
  const dir = path.join(__dirname, '..', 'audit', 'verification');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && !/\.(ledger|snapshot)\.json$/.test(f));
  assert.ok(files.length >= 1);
  for (const f of files) {
    const ev = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.deepEqual(V.validateEvidence(ev), [], f);
    assert.equal(ev.parish, f.replace(/\.json$/, ''), `${f}: parish must match the file name`);
    // Its ledger, if recorded, must speak only of entries that still exist.
    const lp = path.join(dir, f.replace(/\.json$/, '.ledger.json'));
    if (!fs.existsSync(lp)) continue;
    const led = JSON.parse(fs.readFileSync(lp, 'utf8'));
    const ids = new Set(ev.entries.map(V.handId));
    for (const k of Object.keys(led.hand)) assert.ok(ids.has(k), `${path.basename(lp)}: hand record "${k}" has no entry`);
    for (const sl of led.slots) {
      assert.match(sl.hash, /^[0-9a-f]{16}$/);
      assert.ok(V.CLASSES[sl.cls] && /^\d{4}-\d{2}-\d{2}$/.test(sl.date) && sl.id && sl.sheet, JSON.stringify(sl));
    }
  }
});

test('html: text from renders and evidence is escaped', () => {
  assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  const cls = (id) => ({ ...V.CLASSES[id], id, services: 1, packets: 0, toneRows: [], datedRows: [],
    fixedRows: [{ section: '<script>x</script>', pos: 0, state: 'ok', occasional: false, source: 'Choir "book"', citation: '<b>', pick: false }],
    tiles: { fixed: { ok: 1 }, tones: {}, dated: {} } });
  const html = renderHtml({ parish: 'p', parishName: 'P', asOf: '2026-12-11', year: 2026,
    classes: Object.fromEntries(Object.keys(V.CLASSES).map(k => [k, cls(k)])),
    upcoming: [], progress: [], sources: { sheets: 0, packets: 0, hand: 0 }, dropped: {},
    changes: [{ date: '2026-12-01', cls: 'sun-liturgy', section: '<i>s</i>', id: 'x', sheet: 'p', checkedOn: '2026-12-01', now: '<b>n</b>', incipit: '<u>' }],
    wording: [{ sheet: 's', section: 'S', kind: 'tone', incipit: 'i', hunks: [{ sheet: ['<script>'], ours: ['ok'] }] }] });
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('&lt;script&gt;x&lt;/script&gt;'));
  assert.ok(!/data-tip="<b>/.test(html));
  assert.ok(!html.includes('<script>') || html.indexOf('<script>') === html.lastIndexOf('<script>'), 'only the page script is raw');
  assert.ok(!html.includes('<i>s</i>') && !html.includes('<b>n</b>') && !html.includes('<u>'));
});

// ── step 2 ────────────────────────────────────────────────────────────────

test('word hunks: headings and split syllables are not differences; changed words are', () => {
  assert.deepEqual(wordHunks('Tone 6 Glory now and ever O Lord who hast saved us', 'O Lord who hast saved us').hunks, []);
  assert.deepEqual(wordHunks('the life creating sa vior for ever', 'the life-creating Savior forever').hunks, []);
  assert.deepEqual(wordHunks('O Lord who hast saved us', 'O Lord who has saved us').hunks, [{ sheet: ['hast'], ours: ['has'] }]);
  // An extra word OF OURS at the start is a difference (Tyler's vocative "O"
  // only where the sheet prints it) — only SHEET-side edges are headings.
  assert.deepEqual(wordHunks('Lord who hast saved us', 'O Lord who hast saved us').hunks, [{ sheet: [], ours: ['o'] }]);
});

test('verdict: verbatim counts as checked only with no differing word', () => {
  assert.equal(V.verdictOf({ verdict: 'verbatim', hunks: [] }), 'ok');
  assert.equal(V.verdictOf({ verdict: 'verbatim', hunks: [{ sheet: ['hast'], ours: ['has'] }] }), 'diff');
  assert.equal(V.verdictOf({ verdict: 'verbatim' }), 'diff', 'no word check → not checked');
  assert.equal(V.verdictOf({ verdict: 'located', hunks: [] }), 'diff');
  assert.equal(V.verdictOf({ verdict: 'MISS' }), null);
});

test('classify: a Great Feast sings its own antiphons, entrance hymn and megalynarion', () => {
  const f = (id, section) => V.classify(hymn(id, section, LONG), { cls: 'feast-liturgy', season: 'ordinaryTime', rubric: '' });
  assert.equal(f('a1-v0', 'First Antiphon'), 'feast');
  assert.equal(f('ent-1', 'Entrance Hymn'), 'feast');
  assert.equal(f('megalynarion', 'Hymn to the Theotokos'), 'feast');
  assert.equal(f('only-begotten-son', 'Second Antiphon'), 'fixed');
  assert.equal(f('creed', 'The Creed'), 'fixed');
  const sun = (id, section, season) => V.classify(hymn(id, section, LONG), { cls: 'sun-liturgy', season, rubric: '' });
  assert.equal(sun('a1-v0', 'First Antiphon', 'ordinaryTime'), 'fixed');
  assert.equal(sun('dt-trop-0', 'Dismissal Troparia', 'pentecostarion'), 'season');
});

test('recorded slots: merge keeps old records, takes new hashes; a changed slot is found', () => {
  const s1 = { family: 'vespers', cls: 'sat-great-vespers', date: '2026-10-03', id: 'lic-hymn-v6', hash: 'aaaaaaaaaaaaaaaa', sheet: 'a' };
  const s2 = { ...s1, id: 'lic-hymn-v5', hash: 'bbbbbbbbbbbbbbbb' };
  const merged = V.mergeSlots([s1, s2], [{ ...s1, hash: 'cccccccccccccccc', sheet: 'b' }]);
  assert.equal(merged.length, 2, 'a slot not re-confirmed this run is kept');
  assert.equal(merged.find(x => x.id === 'lic-hymn-v6').hash, 'cccccccccccccccc');
  const blocks = [{ id: 'lic-hymn-v6', key: 'cccccccccccccccc' }, { id: 'lic-hymn-v5', key: 'dddddddddddddddd' }];
  const ch = V.changedSlots(merged, () => blocks);
  assert.deepEqual(ch.map(c => c.slot.id), ['lic-hymn-v5']);
  assert.equal(V.changedSlots(merged, () => null).length, 0, 'a failed render is not "changed"');
  assert.equal(V.changedSlots([s1], () => [])[0].now, null, 'a vanished slot is reported, as gone');
});

test('ledger + recheck: a changed text no sheet confirms is "changed since checked", not "never checked"', () => {
  const ctx = { cls: 'sat-great-vespers', season: 'ordinaryTime' };
  const b = V.scopedBlocks([hymn('lic-hymn-v6', 'Lord, I Have Cried', LONG + ' edited', { source: 'octoechos' })], ctx)[0];
  const ledger = new Map();
  assert.equal(V.blockState(ledger, 'vespers', b), 'none');
  assert.equal(V.blockState(ledger, 'vespers', b, new Set([V.ledgerKey('vespers', b)])), 'recheck');
  // Fresh sheet evidence outranks the stale record.
  ledger.set(V.ledgerKey('vespers', b), { state: 'diff' });
  assert.equal(V.blockState(ledger, 'vespers', b, new Set([V.ledgerKey('vespers', b)])), 'diff');
});

test('hand coverage: only texts IN the cited transcription; recheck on edit; reset on a new pick', () => {
  const CREED = 'I believe in one God, the Father Almighty, Maker of heaven and earth';
  const e = { services: ['sun-liturgy'], section: 'The Creed', status: 'checked', checkedOn: '2026-08-07', source: 'Choir book',
              variant: 'creed/royster' };
  Object.defineProperty(e, '_src', { value: V.letters(`${CREED} and of all things visible and invisible`) });
  const blk = (text, id = 'creed') => V.scopedBlocks([hymn(id, 'The Creed', text, { speaker: 'all' })], { cls: 'sun-liturgy', season: 'ordinaryTime' })[0];
  const picks = { creed: 'royster' };
  const ok = blk(CREED);
  assert.equal(V.handCoverage(e, 'sun-liturgy', ok, '2026-10-04', undefined, picks).state, 'ok');
  // Not in the source, never recorded → the entry does not speak for it.
  assert.equal(V.handCoverage(e, 'sun-liturgy', blk('I believe in one God, Father of all, Creator'), '2026-10-04', undefined, picks), null);
  // Wrong class, or another section → null.
  assert.equal(V.handCoverage(e, 'feast-liturgy', ok, '2026-10-04', undefined, picks), null);
  // A short text is never "contained".
  assert.equal(V.handCoverage(e, 'sun-liturgy', blk('I believe'), '2026-10-04', undefined, picks), null);
  // Recorded: same text → ok; contained but not the recorded hash → recheck.
  const rec = { recordedOn: '2026-12-11', texts: [ok.key], ids: { 'sun-liturgy|creed': ['2026-01-04', '2026-12-27'] } };
  assert.equal(V.handCoverage(e, 'sun-liturgy', ok, '2026-10-04', rec, picks).state, 'ok');
  assert.equal(V.handCoverage(e, 'sun-liturgy', blk('Maker of heaven and earth and of all things visible'), '2026-10-04', rec, picks).state, 'recheck');
  // Overridden at a recorded slot, inside its span → recheck; outside the span → null.
  const other = blk('We believe in one God, the Father, the Almighty');
  assert.equal(V.handCoverage(e, 'sun-liturgy', other, '2026-10-04', rec, picks).state, 'recheck');
  assert.equal(V.handCoverage(e, 'sun-liturgy', other, '2027-01-03', rec, picks), null);
  // The pick changed → reset, for any text of the section.
  const r = V.handCoverage(e, 'sun-liturgy', other, '2026-10-04', rec, { creed: 'oca' });
  assert.equal(r.state, 'none');
  assert.match(r.note, /^reset: checked as creed\/royster; the parish pick is now creed\/oca/);
  // A pick entry is never "checked".
  assert.equal(V.handCoverage({ ...e, status: 'pick', _src: e._src }, 'sun-liturgy', ok, '2026-10-04', undefined, picks).state, 'none');
});

test('hunk text: repeated differences once; a long passage is named by its start', () => {
  const h = { sheet: ['your'], ours: ['thy'] };
  assert.equal(V.hunkText([h, h]), '“your” where we print “thy”');
  // Falsified: without the cap, a 141-word sheet-only passage printed whole.
  const long = Array.from({ length: 30 }, (_, i) => `w${i}`);
  const t = V.hunkText([{ sheet: long, ours: ['teacher'] }]);
  assert.match(t, /w9… \(30 words\)/);
  assert.doesNotMatch(t, /w10/);
  assert.match(V.hunkText([1, 2, 3, 4, 5, 6].map(i => ({ sheet: [`a${i}`], ours: [] }))), /and 2 more$/);
});

// The report's `upcoming` shape, as scripts/verification-report.js builds it.
const up = (date, cls, parts, fixedTodo = [], packet = true) => ({ cls, date, label: '', packet, parts, fixedTodo });
const part = (section, kind, state, extra = {}) => ({ section, kind, state, note: '', incipit: `${section} first words`, ...extra });

test('pre-service prompt: the window, the groups, and fixed parts kept apart', () => {
  const upcoming = [
    up('2026-12-12', 'sat-great-vespers', [
      part('Lord, I Have Cried', 'tone', 'ok'),
      part('Lord, I Have Cried', 'saint', 'none'),
      part('Aposticha', 'saint', 'diff', { note: 'sheet x: “hast” where we print “has”' }),
      part('Troparia', 'tone', 'recheck'),
      part('Troparia', 'saint', 'part'),
    ], [{ section: 'Gladsome Light', state: 'none', incipit: 'O Gladsome Light' },
        { section: 'Troparia', state: 'none', incipit: 'Thou wast a holy' },
        { section: 'The Creed', state: 'recheck', incipit: 'I believe' }]),
    up('2026-12-13', 'sun-liturgy', [part('Kontakia', 'tone', 'ok')], [], false),
    up('2026-12-17', 'wed-daily-vespers', [part('Aposticha', 'tone', 'ok')]),    // day 7: the last one in
    up('2026-12-18', 'sat-great-vespers', [part('Aposticha', 'tone', 'none')]),   // day 8: outside (not a real Saturday; the window is all it tests)
  ];
  const pr = V.preServicePrompt(upcoming, '2026-12-11', 7);
  assert.equal(pr.to, '2026-12-17');
  // Day 7 is in, day 8 is out: a window of `days` (not days-1) takes 12-18.
  assert.deepEqual(pr.services.map(s => s.date), ['2026-12-12', '2026-12-13', '2026-12-17']);
  const gv = pr.services[0];
  assert.deepEqual(gv.groups.none.map(p => p.section), ['Lord, I Have Cried']);
  assert.deepEqual(gv.groups.diff.map(p => p.section), ['Aposticha']);
  // A fixed text changed since checked is listed with the week's rechecks, not buried.
  assert.deepEqual(gv.groups.recheck.map(p => `${p.section}/${p.kind}`), ['Troparia/tone', 'The Creed/fixed']);
  assert.equal(gv.checked, 1);
  assert.equal(gv.parts, 5);
  // Fixed never-checked parts stay out of the groups; one sharing a section
  // with the day's changing parts is named by its first words.
  assert.deepEqual(gv.fixedNever, ['Gladsome Light', 'Troparia (“Thou wast a holy”)']);
  assert.deepEqual(pr.counts, { services: 3, recheck: 2, diff: 1, none: 1, part: 1, fixedNever: 2 });

  const text = V.promptText(pr, { parish: 'St John', report: 'r.html' });
  assert.match(text, /^# Before the services of the next 7 days/);
  assert.match(text, /## Sat 2026-12-12 · Saturday Great Vespers — packet in hand/);
  assert.match(text, /## Sun 2026-12-13 · Sunday Divine Liturgy — no packet yet\n.*\nEverything in it has been checked\./);
  // Most urgent first: changed since checked, then a differing sheet, then never checked.
  const at = (re) => text.search(re);
  assert.ok(at(/Changed since it was checked/) < at(/A sheet shows different words/));
  assert.ok(at(/A sheet shows different words/) < at(/Never checked/));
  assert.match(text, /- Aposticha \(saint\) — “Aposticha first words”\n  sheet x: “hast” where we print “has”/);
  assert.match(text, /A list to read, not a gate/);
  assert.match(V.promptText(V.preServicePrompt([], '2026-12-14', 2)), /No Saturday Great Vespers/);
});

test('scorecard: the verification figures it keeps, and the change lines it prints', () => {
  const { summariseVerification, diffLines } = require('../scripts/scorecard');
  const model = (fixedOk, changes) => ({
    parish: 'p', asOf: '2026-12-11', sources: { sheets: 1, packets: 1, hand: 1 },
    classes: { 'sun-liturgy': { services: 49, toneRows: [{}], tiles: { fixed: { ok: fixedOk, none: 20 - fixedOk }, tones: { none: 8 }, dated: { none: 49 } } },
               'feast-liturgy': { services: 13, toneRows: [], tiles: { fixed: { ok: 4, none: 9 }, tones: {}, dated: { none: 13 } } } },
    progress: [['2026-10-01', 40], ['2026-12-10', 58]],
    changes: Array(changes).fill({}), wording: [{}, {}],
    prompt: { days: 7, counts: { services: 3, none: 11, recheck: 0, diff: 3, part: 6, fixedNever: 13 } },
  });
  const a = summariseVerification(model(6, 0));
  assert.equal(a.confirmedTexts, 58);
  assert.equal(a.classes['feast-liturgy'].tones, null);        // no tone rows → not "0 of 0"
  assert.deepEqual(a.next, { days: 7, services: 3, none: 11, recheck: 0, diff: 3, part: 6, fixedNever: 13 });
  const row = (v) => ({ words: {}, short: {}, internal: {}, verification: v });
  const lines = diffLines(row(a), row(summariseVerification(model(7, 2))));
  assert.ok(lines.some(l => /better Sunday Divine Liturgy fixed parts confirmed: 6 -> 7/.test(l)), lines.join('\n'));
  assert.ok(lines.some(l => /WORSE  changed since checked: 0 -> 2/.test(l)), lines.join('\n'));
  // The next-7-days count moves with the calendar, not with the work: never a change line.
  assert.ok(!lines.some(l => /never checked|next/i.test(l)), lines.join('\n'));
  assert.deepEqual(diffLines(row(null), row(a)).filter(l => /verification/.test(l)), ['  new   verification completeness: now measured']);
});
