/**
 * Feature contract: serve from the corpus when the Guide has no file (GL-131).
 *
 * Design: projects/antiochian-liturgy/design/any-date.md ("Precedence when
 * serving"); code: server-lib/overlays/jurisdiction-corpus.js, wired into
 * applyServicePropers (jurisdiction-propers.js).
 *
 *   INV-1  A date and service with no Guide file is served from the layers,
 *          `jurisdictionPropers.status = 'corpus'`, when every variable slot
 *          sings the jurisdiction's text AND the oracle scorecard passes the
 *          threshold for its service and season (a real render: the
 *          Pentecost 2027 Liturgy, its layers filled by fill-layers from a
 *          synthetic Guide file of placeholders).
 *   INV-2  One section without the jurisdiction's text: the status stays
 *          `no-file` and the response names THAT section (and only it).
 *   INV-3  Under the threshold (match + differs below the minimum, any
 *          wrong-hymn, a scorecard of another window, no row for the
 *          season, no scorecard): the status stays `no-file`, with why.
 *   INV-4  A date with a Guide file still uses the file: the corpus is not
 *          consulted.
 *   INV-5  A preview host (JURISDICTION_PREVIEW) flags the incomplete
 *          render's gap blocks, by position; a production host never does
 *          and sends the render unchanged.
 *   INV-6  /healthz counts the next 4 Sundays by source (guide, corpus,
 *          none), and re-checks the threshold.
 *   INV-7  The decision's parts, on synthetic blocks: which text counts as
 *          the jurisdiction's, the scorecard's guards (local wins, store only
 *          when public), the config, the season key the oracle shares, the
 *          oracle's --window-years.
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

const ROOT = path.join(__dirname, '..', '..');
const corpus = require(path.join(ROOT, 'server-lib', 'overlays', 'jurisdiction-corpus'));
const propersLib = require(path.join(ROOT, 'server-lib', 'overlays', 'jurisdiction-propers'));
const { withLayer } = require(path.join(ROOT, 'server-lib', 'sources', 'src-address'));

const JUR = 'antiochian';
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), `gl131-${p}-`));

/** A scorecard as the oracle writes it with --window-years (keys and counts). */
function scorecard(rows, { years = 2 } = {}) {
  return { window: { since: '2024-12-01', through: '2026-12-01', ...(years === null ? {} : { years }) },
           totals: {}, byService: rows, addresses: [], unrendered: [] };
}
const row = (service, season, { hymns = 1000, match = 600, differs = 400, wrong = 0 } = {}) =>
  ({ service, season, files: 50, hymns, match, differs, 'wrong-hymn': wrong, missing: hymns - match - differs - wrong, unsung: 0 });
function writeCard(dir, card) {
  fs.mkdirSync(path.join(dir, JUR), { recursive: true });
  fs.writeFileSync(path.join(dir, JUR, corpus.SCORECARD_NAME), JSON.stringify(card));
}

// ── INV-1..6: the real render ───────────────────────────────────────────────

describe('GL-131: the corpus serves a date the Guide has no file for', () => {
  const fill = require(path.join(ROOT, 'scripts', 'antiochian', 'fill-layers.js'));
  const D = '2027-06-20';                       // Pentecost 2027: every Liturgy slot is layerable
  const SEASON = corpus.seasonOf(D, 'liturgy');
  const OMIT = 'Communion Hymn';                // the section INV-2 leaves without Antiochian text
  const ENV = ['PRIVATE_VARIABLE_SOURCES_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC',
               'JURISDICTION_SCORECARD_DIR', 'JURISDICTION_PREVIEW'];
  let saved, render, baseBlocks, full, partial, store, cards;
  const dirs = [];

  const invalidate = () => {
    require(path.join(ROOT, 'server-lib', 'sources', 'menaion-overrides')).invalidateMenaionLayers();
    require(path.join(ROOT, 'server-lib', 'sources', 'variable-source-overlay')).invalidateVariableSourceOverlay();
    require(path.join(ROOT, 'server-lib', 'sources', 'octoechos-overlay')).invalidateOctoechosOverlay();
  };
  /** A converted Guide file singing a placeholder at every slot of `blocks`. */
  const guideFile = (blocks, { omit = null } = {}) => {
    const slotted = new Set(blocks.filter(corpus.isSlot).map(b => b.section));
    const sections = {};
    let n = 0;
    for (const b of blocks) {
      if (!slotted.has(b.section) || b.section === omit) continue;
      (sections[b.section] ||= []);
      if (b.type === 'doxology') { sections[b.section].push({ id: `d-${n++}`, type: 'doxology', speaker: 'choir', text: b.text }); continue; }
      if (!corpus.isSlot(b)) continue;
      sections[b.section].push({ id: `j-${n++}`, type: b.type, tone: b.tone,
        text: `GL131 SYNTHETIC PLACEHOLDER ${fill.addressOf(b.src).key}` });
    }
    return { rel: `antiochian/liturgy/${D}.json`, data: { date: D, jurisdiction: JUR, service: 'liturgy', sections } };
  };
  const fillInto = async (file) => {
    const base = fill.makeBase();
    let filled;
    try { filled = await fill.fillLayers({ files: [file], render, base }); } finally { base.close(); }
    const out = tmp('layers'); dirs.push(out);
    fill.writeLayers(filled, out, { layer: JUR });
    return out;
  };
  /** The real /api/liturgy for D on the Antiochian stack, with these layers. */
  const liturgy = async ({ layers, card = cards.pass, preview = false } = {}) => {
    process.env.PRIVATE_VARIABLE_SOURCES_DIR = layers;
    process.env.JURISDICTION_SCORECARD_DIR = card;
    if (preview) process.env.JURISDICTION_PREVIEW = '1'; else delete process.env.JURISDICTION_PREVIEW;
    invalidate();
    const r = await render.get(`/api/liturgy?date=${D}&translation=${JUR}&format=json`);
    assert.equal(r.status, 200, r.body.slice(0, 200));
    return JSON.parse(r.body);
  };

  before(async () => {
    saved = Object.fromEntries(ENV.map(k => [k, process.env[k]]));
    assert.ok(!fs.existsSync(path.join(propersLib.LOCAL_DIR, JUR, 'liturgy', `${D}.json`)),
      `local-sources has a Guide file for ${D}: this contract needs a date without one`);
    render = fill.makeRenderer({ layer: JUR });   // clears the store variables: base text only
    baseBlocks = await render('liturgy', D);
    assert.ok(Array.isArray(baseBlocks), `${D} renders`);
    assert.ok(baseBlocks.some(b => corpus.isSlot(b) && b.section === OMIT), `${D} sings a ${OMIT}`);
    full = await fillInto(guideFile(baseBlocks));
    partial = await fillInto(guideFile(baseBlocks, { omit: OMIT }));
    // The store: public, no Guide file for D, so the lookup says 'no-file'.
    store = tmp('store'); dirs.push(store);
    process.env.JURISDICTION_PROPERS_DIR = store;
    process.env.JURISDICTION_PUBLIC = JUR;
    cards = {};
    const card = (name, c) => { const d = tmp(`card-${name}`); dirs.push(d); if (c) writeCard(d, c); cards[name] = d; };
    card('pass', scorecard([row('liturgy', SEASON, { hymns: 1000, match: 500, differs: 480 })]));   // exactly 98.0 %
    card('below', scorecard([row('liturgy', SEASON, { hymns: 1000, match: 500, differs: 479 })]));  // 97.9 %
    card('wrong', scorecard([row('liturgy', SEASON, { hymns: 1000, match: 600, differs: 399, wrong: 1 })]));
    card('window', scorecard([row('liturgy', SEASON)], { years: 3 }));
    card('unwindowed', scorecard([row('liturgy', SEASON)], { years: null }));
    card('otherSeason', scorecard([row('liturgy', 'ordinaryTime'), row('vespers', SEASON)]));
    card('none', null);
  });
  after(() => {
    render?.dispose();
    for (const k of ENV) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    invalidate();
    corpus.clearDecisions();
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  });

  it('INV-1: complete and over the threshold → status corpus, nothing missing', async () => {
    const j = await liturgy({ layers: full });
    const jp = j.jurisdictionPropers;
    assert.equal(jp.status, 'corpus', JSON.stringify(jp));
    assert.equal(jp.applied, true);
    assert.deepEqual(jp.corpus.missing, []);
    assert.equal(jp.corpus.gate.pass, true);
    assert.equal(jp.corpus.season, SEASON);
    assert.ok(jp.corpus.slots > 0);
    // The render IS the layers': every slot sings its placeholder, and the
    // document carries the rights notice.
    const slots = j.blocks.filter(corpus.isSlot);
    assert.equal(slots.length, jp.corpus.slots);
    // (A verse prints with its "V." marker, the one stated derivation.)
    const notOurs = slots.filter(b => !/^(V\. )?GL131 SYNTHETIC PLACEHOLDER /i.test(b.text));
    assert.deepEqual(notOurs.map(b => [b.section, b.id]), [], 'every slot sings Antiochian (placeholder) text');
    assert.ok(j.attribution, 'served from the licensed layers: the notice prints');
    assert.ok(!j.blocks.some(b => b.corpusGap), 'nothing flagged');
  });

  it('INV-2: one section without Antiochian text → no-file, and the response names it', async () => {
    const j = await liturgy({ layers: partial });
    const jp = j.jurisdictionPropers;
    assert.equal(jp.status, 'no-file');
    assert.equal(jp.applied, false);
    assert.equal(jp.corpus.gate.pass, true, 'the threshold passes: completeness alone refuses');
    const omitted = baseBlocks.filter(b => corpus.isSlot(b) && b.section === OMIT).length;
    assert.deepEqual(jp.corpus.missing, [{ section: OMIT, slots: omitted }]);
    assert.ok(!jp.corpus.preview, 'not a preview host');
  });

  it('INV-3: under the threshold → no-file, with why', async () => {
    for (const [name, why] of [['below', 'below-threshold'], ['wrong', 'wrong-hymn'], ['window', 'window'],
                               ['unwindowed', 'window'], ['otherSeason', 'no-score'], ['none', 'no-scorecard']]) {
      const jp = (await liturgy({ layers: full, card: cards[name] })).jurisdictionPropers;
      assert.equal(jp.status, 'no-file', `${name}: ${JSON.stringify(jp)}`);
      assert.equal(jp.applied, false, name);
      assert.equal(jp.corpus.gate.pass, false, name);
      assert.equal(jp.corpus.gate.why, why, name);
      assert.deepEqual(jp.corpus.missing, [], `${name}: the render itself is complete`);
    }
    const below = (await liturgy({ layers: full, card: cards.below })).jurisdictionPropers.corpus.gate.score;
    assert.deepEqual(below, { files: 50, hymns: 1000, matchOrDiffers: 97.9, wrongHymn: 0 });
  });

  it('INV-4: a date with a Guide file still uses the file', async () => {
    const dir = path.join(store, JUR, 'liturgy');
    fs.mkdirSync(dir, { recursive: true });
    const sentinel = 'GL131 SYNTHETIC GUIDE FILE TEXT';
    const header = { title: 'GL131 SYNTHETIC HEADER' };
    fs.writeFileSync(path.join(dir, `${D}.json`), JSON.stringify({ _source: 'synthetic', date: D, jurisdiction: JUR,
      service: 'liturgy', header, sections: { [OMIT]: [{ id: 'gl131-guide', type: 'hymn', speaker: 'choir', text: sentinel }] } }));
    try {
      for (const layers of [full, partial]) {
        const j = await liturgy({ layers });
        assert.equal(j.jurisdictionPropers.status, 'store');
        assert.equal(j.jurisdictionPropers.applied, true);
        assert.ok(!('corpus' in j.jurisdictionPropers), 'the corpus is not consulted');
        assert.deepEqual(j.jurisdictionPropers.header, header, "the file's header is reported");
        assert.deepEqual(j.blocks.filter(b => b.section === OMIT).map(b => b.text), [sentinel], 'the Guide wins');
      }
    } finally {
      fs.rmSync(path.join(dir, `${D}.json`));
    }
  });

  it('INV-5: a preview host flags the incomplete render by position; production does not', async () => {
    const prod = await liturgy({ layers: partial });
    const prev = await liturgy({ layers: partial, preview: true });
    assert.equal(prev.jurisdictionPropers.status, 'no-file');
    assert.equal(prev.jurisdictionPropers.corpus.preview, true);
    const flagged = prev.blocks.filter(b => b.corpusGap);
    assert.ok(flagged.length > 0);
    assert.ok(flagged.every(b => b.section === OMIT && corpus.isSlot(b)), 'only the gap slots');
    assert.deepEqual(prev.blocks.filter(b => corpus.isSlot(b) && b.section === OMIT).map(b => b.id),
      flagged.map(b => b.id), 'every gap slot');
    assert.ok(!prod.blocks.some(b => 'corpusGap' in b), 'production never flags');
    assert.deepEqual(prev.blocks.map(({ corpusGap, ...b }) => b), prod.blocks, 'the flag is the only difference');
    // A complete render has nothing to flag, preview or not.
    const ok = await liturgy({ layers: full, preview: true });
    assert.equal(ok.jurisdictionPropers.status, 'corpus');
    assert.ok(!ok.blocks.some(b => b.corpusGap));
  });

  it('INV-6: /healthz counts the next 4 Sundays by source', async () => {
    const now = new Date(2027, 5, 14, 12);     // Monday 2027-06-14: Sundays 06-20, 06-27, 07-04, 07-11
    const sundays = propersLib.nextSundays(4, now);
    assert.equal(sundays[0], D);
    const env = { JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: JUR, JURISDICTION_SCORECARD_DIR: cards.pass };
    const status = () => propersLib.jurisdictionStoreStatus({ env, now }).jurisdictions[JUR];
    // A Guide file for 07-04.
    const dir = path.join(store, JUR, 'liturgy');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${sundays[2]}.json`), '{}');
    try {
      await liturgy({ layers: full });
      let s = status();
      assert.deepEqual(s.sources, { guide: 1, corpus: 1, none: 2 });
      assert.deepEqual(s.unchecked, [sundays[1], sundays[3]], 'not rendered yet: counted none, listed');
      // The threshold is re-checked: a scorecard that no longer passes.
      env.JURISDICTION_SCORECARD_DIR = cards.below;
      assert.deepEqual(status().sources, { guide: 1, corpus: 0, none: 3 });
      env.JURISDICTION_SCORECARD_DIR = cards.pass;
      // The last render decided: incomplete now.
      await liturgy({ layers: partial });
      s = status();
      assert.deepEqual(s.sources, { guide: 1, corpus: 0, none: 3 });
      assert.deepEqual(s.unchecked, [sundays[1], sundays[3]], 'a checked date is not unchecked');
    } finally {
      fs.rmSync(path.join(dir, `${sundays[2]}.json`));
    }
  });
});

// ── INV-7: the decision's parts ─────────────────────────────────────────────

describe('GL-131: the decision, on synthetic blocks', () => {
  const D = '2027-02-07';            // a Sunday, ordinary time
  const SEASON = corpus.seasonOf(D, 'liturgy');
  const node = (...p) => ({ kind: 'node', file: 'octoechos.json', path: p });
  const mark = (src, jurisdiction = JUR) => withLayer(src, { id: jurisdiction, jurisdiction, root: 'local', book: 'octoechos' });
  const blk = (section, id, src, type = 'hymn') => ({ section, id, type, text: `SYN ${id}`, src });
  const complete = () => [
    { section: 'Opening', id: 'fixed-1', type: 'prayer', text: 'SYN FIXED' },     // no src: not a slot
    blk('Troparia', 't1', mark(node('a', 0))),
    blk('Troparia', 't2', mark(node('a', 1))),
    blk('Prokeimenon', 'p1', mark(node('p')), 'verse'),
    blk('Prokeimenon', 'rubric', node('r'), 'rubric'),                            // src, not hymn/verse: not a slot
  ];
  let cardDir, empty;
  before(() => {
    cardDir = tmp('unit-card'); empty = tmp('unit-empty');
    writeCard(cardDir, scorecard([row('liturgy', SEASON), row('vespers', corpus.seasonOf('2027-02-06', 'vespers'))]));
  });
  after(() => { for (const d of [cardDir, empty]) fs.rmSync(d, { recursive: true, force: true }); });
  const decide = (blocks, opts = {}) => corpus.decideCorpus(blocks,
    { jurisdiction: JUR, service: 'liturgy', date: D, env: {}, localDir: cardDir, ...opts });

  it('only the jurisdiction\'s layer mark or its propers file count as its text', () => {
    assert.equal(decide(complete()).servable, true);
    const cases = [
      ['an unmarked slot (OCA text)', blk('Troparia', 't3', node('a', 2))],
      ['another jurisdiction\'s layer', blk('Troparia', 't3', mark(node('a', 2), 'rocor'))],
      ['a code address', blk('Troparia', 't3', { kind: 'code', file: 'x.js', name: 'y' })],
    ];
    for (const [what, b] of cases) {
      const d = decide([...complete(), b]);
      assert.equal(d.servable, false, what);
      assert.deepEqual(d.missing, [{ section: 'Troparia', slots: 1 }], what);
      assert.equal(d.gaps, 1, what);
    }
    const litia = { section: 'Litia and Artoklasia', id: 'l1', type: 'hymn', text: 'SYN', src: node('x'), source: `${JUR}-propers` };
    assert.equal(decide([...complete(), litia]).servable, true, 'a propers block counts');
    assert.equal(decide([...complete(), { ...litia, source: 'rocor-propers' }]).servable, false);
    assert.equal(decide([complete()[0]]).servable, false, 'no slot at all is not a complete service');
    assert.equal(corpus.isSlot(null), false);
    assert.equal(corpus.isSlot(undefined), false);
  });

  it('flagGaps carries the assembler warnings; the decision record is bounded', () => {
    const gap = [...complete(), blk('Troparia', 'oca', node('z'))];
    assert.ok(!('_warnings' in corpus.flagGaps(gap, JUR)), 'no warnings, no key');
    gap._warnings = ['SYN WARNING'];
    assert.deepEqual(corpus.flagGaps(gap, JUR)._warnings, ['SYN WARNING']);
    corpus.clearDecisions();
    assert.strictEqual(corpus.decisionOf(JUR, 'liturgy', D), null, 'never rendered: null');
    corpus.recordDecision(JUR, 'liturgy', '1900-01-01', 'corpus');
    for (let i = 0; i < 2000; i++) corpus.recordDecision(JUR, 'liturgy', `x-${i}`, 'none');
    assert.strictEqual(corpus.decisionOf(JUR, 'liturgy', '1900-01-01'), null, 'the oldest is evicted');
    assert.equal(corpus.decisionOf(JUR, 'liturgy', 'x-1999'), 'none');
    corpus.clearDecisions();
  });

  it('missing sections are named in service order with their counts', () => {
    const d = decide([blk('Kontakia', 'k1', node('k')), ...complete(), blk('Troparia', 'x', node('x')),
                      blk('Kontakia', 'k2', node('k2'))]);
    assert.deepEqual(d.missing, [{ section: 'Kontakia', slots: 2 }, { section: 'Troparia', slots: 1 }]);
    assert.equal(d.slots, 6);
  });

  it('the scorecard: local wins; the store only when the jurisdiction is public', () => {
    const store = tmp('unit-store');
    try {
      writeCard(store, scorecard([row('liturgy', SEASON, { match: 10, differs: 10 })]));   // fails
      const pub = { JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: JUR };
      assert.equal(corpus.readScorecard(JUR, { env: pub, localDir: cardDir }).root, 'local');
      assert.equal(corpus.corpusGate(JUR, 'liturgy', D, { env: pub, localDir: cardDir }).pass, true);
      assert.equal(corpus.readScorecard(JUR, { env: pub, localDir: empty }).root, 'store');
      assert.equal(corpus.corpusGate(JUR, 'liturgy', D, { env: pub, localDir: empty }).why, 'below-threshold');
      assert.equal(corpus.readScorecard(JUR, { env: { JURISDICTION_PROPERS_DIR: store }, localDir: empty }), null,
        'not public: the store is not read');
      assert.equal(corpus.readScorecard(JUR, { env: { JURISDICTION_PUBLIC: JUR }, localDir: empty }), null, 'no store');
      assert.equal(corpus.readScorecard(JUR, { env: { JURISDICTION_SCORECARD_DIR: cardDir } }).root, 'local',
        'JURISDICTION_SCORECARD_DIR is the local root');
      assert.equal(corpus.readScorecard('../x', { env: pub, localDir: cardDir }), null, 'a malformed id');
      // ...even when the path it names holds a scorecard.
      const evil = tmp('unit-evil');
      try {
        fs.mkdirSync(path.join(evil, 'local'));
        fs.writeFileSync(path.join(evil, corpus.SCORECARD_NAME), JSON.stringify(scorecard([row('liturgy', SEASON)])));
        assert.equal(corpus.readScorecard('..', { env: {}, localDir: path.join(evil, 'local') }), null,
          'an id that climbs out of the root is refused');
      } finally { fs.rmSync(evil, { recursive: true, force: true }); }
      // Read once, cached by size and mtime.
      assert.strictEqual(corpus.readScorecard(JUR, { env: pub, localDir: cardDir }).card,
        corpus.readScorecard(JUR, { env: pub, localDir: cardDir }).card, 'an unchanged file is not re-parsed');
      // A replaced file applies at once.
      const f = path.join(store, JUR, corpus.SCORECARD_NAME);
      fs.writeFileSync(f, JSON.stringify(scorecard([row('liturgy', SEASON)])) + '   ');
      assert.equal(corpus.corpusGate(JUR, 'liturgy', D, { env: pub, localDir: empty }).pass, true);
      fs.writeFileSync(f, 'not json');
      assert.equal(corpus.corpusGate(JUR, 'liturgy', D, { env: pub, localDir: empty }).why, 'no-scorecard');
      fs.writeFileSync(f, JSON.stringify({ window: { years: 2 } }) + '     ');
      assert.equal(corpus.corpusGate(JUR, 'liturgy', D, { env: pub, localDir: empty }).why, 'no-scorecard', 'no byService');
      fs.writeFileSync(f, 'null' + ' '.repeat(40));
      assert.equal(corpus.corpusGate(JUR, 'liturgy', D, { env: pub, localDir: empty }).why, 'no-scorecard', 'JSON null');
      const { window: _w, ...noWindow } = scorecard([row('liturgy', SEASON)]);
      fs.writeFileSync(f, JSON.stringify(noWindow) + ' '.repeat(60));
      assert.equal(corpus.corpusGate(JUR, 'liturgy', D, { env: pub, localDir: empty }).why, 'window', 'no window at all');
    } finally { fs.rmSync(store, { recursive: true, force: true }); }
  });

  it('the gate: boundaries and a zero-hymn row', () => {
    const at = (r, t) => {
      const d = tmp('unit-gate');
      try { writeCard(d, scorecard([r])); return corpus.corpusGate(JUR, 'liturgy', D, { env: {}, localDir: d, threshold: t }); }
      finally { fs.rmSync(d, { recursive: true, force: true }); }
    };
    const T = { minMatchOrDiffersPct: 98, maxWrongHymn: 0, windowYears: 2 };
    assert.equal(at(row('liturgy', SEASON, { match: 500, differs: 480 }), T).pass, true, '98.0 % passes');
    assert.equal(at(row('liturgy', SEASON, { match: 500, differs: 479 }), T).why, 'below-threshold');
    assert.equal(at(row('liturgy', SEASON, { match: 990, differs: 9, wrong: 1 }), T).why, 'wrong-hymn');
    assert.equal(at(row('liturgy', SEASON, { match: 990, differs: 9, wrong: 1 }), { ...T, maxWrongHymn: 1 }).pass, true,
      'the numbers come from the config');
    assert.equal(at(row('liturgy', SEASON, { hymns: 0, match: 0, differs: 0 }), T).why, 'no-score');
    // A count the row leaves out is zero, never NaN.
    const sparse = (drop) => { const r = row('liturgy', SEASON, { hymns: 100, match: 100, differs: 0 }); delete r[drop]; return r; };
    assert.deepEqual(at(sparse('differs'), T), { pass: true, season: SEASON,
      score: { files: 50, hymns: 100, matchOrDiffers: 100, wrongHymn: 0 } }, 'no differs');
    assert.deepEqual(at(sparse('wrong-hymn'), T).score.wrongHymn, 0, 'no wrong-hymn');
    assert.deepEqual(at(sparse('files'), T).score.files, 0, 'no files');
    const noMatch = row('liturgy', SEASON, { hymns: 100, match: 0, differs: 100 }); delete noMatch.match;
    assert.equal(at(noMatch, T).score.matchOrDiffers, 100, 'no match');
    const d = tmp('unit-null-row');
    try {
      writeCard(d, scorecard([null, row('liturgy', SEASON)]));
      assert.equal(corpus.corpusGate(JUR, 'liturgy', D, { env: {}, localDir: d, threshold: T }).pass, true, 'a null row is skipped');
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  });

  it('the config: one file, and a malformed one refuses', () => {
    const t = corpus.loadThreshold();
    assert.deepEqual(t, { minMatchOrDiffersPct: 98, maxWrongHymn: 0, windowYears: 2 });
    assert.strictEqual(corpus.loadThreshold(), t, 'read once');
    const d = tmp('unit-cfg');
    try {
      for (const bad of [{ minMatchOrDiffersPct: '98', maxWrongHymn: 0, windowYears: 2 },
                         { minMatchOrDiffersPct: 101, maxWrongHymn: 0, windowYears: 2 },
                         { minMatchOrDiffersPct: 98, maxWrongHymn: -1, windowYears: 2 },
                         { minMatchOrDiffersPct: 98, maxWrongHymn: 0 }]) {
        const f = path.join(d, `c${Math.random()}.json`);
        fs.writeFileSync(f, JSON.stringify(bad));
        assert.throws(() => corpus.loadThreshold(f), /must be a number/);
      }
    } finally {
      fs.rmSync(d, { recursive: true, force: true });
      corpus.loadThreshold();          // the real config again
    }
  });

  it('the season is the oracle\'s: a Vespers is the next day\'s', () => {
    const oracle = require(path.join(ROOT, 'scripts', 'antiochian', 'oracle.js'));
    assert.strictEqual(oracle.seasonOf, corpus.seasonOf, 'one function');
    assert.equal(corpus.seasonOf('2027-03-14', 'vespers'), 'greatLent');   // Clean Monday 2027-03-15
    assert.equal(corpus.seasonOf('2027-03-14', 'liturgy'), 'preLenten');
    assert.equal(corpus.seasonOf('2027-03-14', 'litia'), 'greatLent');
  });

  it('applyServicePropers: no Guide file → the decision; another status → none', () => {
    const { applyServicePropers } = propersLib;
    const store = tmp('unit-asp');
    const env = { JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: JUR, JURISDICTION_SCORECARD_DIR: cardDir };
    try {
      const blocks = complete();
      const r = applyServicePropers(blocks, { translation: JUR, service: 'liturgy', date: D, env });
      assert.equal(r.jurisdictionPropers.status, 'corpus');
      assert.strictEqual(r.blocks, blocks, 'served as rendered');
      assert.equal(r.unapplied, null);
      // Not public: the store scorecard is unreadable, but the local one is
      // read and the layers are local, so the corpus serves (a dev checkout).
      const np = applyServicePropers(blocks, { translation: JUR, service: 'liturgy', date: D,
        env: { JURISDICTION_SCORECARD_DIR: cardDir } });
      assert.equal(np.jurisdictionPropers.status, 'corpus');
      // An unreadable Guide file is a problem with a file: no corpus.
      fs.mkdirSync(path.join(store, JUR, 'liturgy'), { recursive: true });
      fs.writeFileSync(path.join(store, JUR, 'liturgy', `${D}.json`), '{ half');
      const un = applyServicePropers(blocks, { translation: JUR, service: 'liturgy', date: D, env });
      assert.deepEqual(un.unapplied, { jurisdiction: JUR, status: 'unreadable', applied: false });
      assert.equal(un.jurisdictionPropers, null);
      // The other Liturgy's file (GL-088): no corpus either.
      fs.writeFileSync(path.join(store, JUR, 'liturgy', `${D}.json`), JSON.stringify({ liturgy: 'basil', sections: {} }));
      const other = applyServicePropers(blocks, { translation: JUR, service: 'liturgy', date: D, env, liturgy: 'chrysostom' });
      assert.deepEqual(other.unapplied, { jurisdiction: JUR, status: 'other-liturgy', applied: false });
      fs.rmSync(path.join(store, JUR, 'liturgy', `${D}.json`));
      // OCA: never.
      assert.equal(applyServicePropers(blocks, { translation: 'oca', service: 'liturgy', date: D, env }).jurisdictionPropers, null);
      // Preview, incomplete: a flagged COPY; the input is untouched.
      const gap = [...complete(), blk('Troparia', 'oca', node('z'))];
      const pv = applyServicePropers(gap, { translation: JUR, service: 'liturgy', date: D,
        env: { ...env, JURISDICTION_PREVIEW: 'true' } });
      assert.notStrictEqual(pv.blocks, gap);
      assert.deepEqual(pv.blocks.filter(b => b.corpusGap).map(b => b.id), ['oca']);
      assert.ok(!gap.some(b => b.corpusGap), 'the input array is not mutated');
      assert.deepEqual(pv.unapplied.corpus.missing, [{ section: 'Troparia', slots: 1 }]);
      // Preview, complete but under the threshold: nothing to flag, the same array.
      const noCard = tmp('unit-nocard');
      try {
        const pc = applyServicePropers(blocks, { translation: JUR, service: 'liturgy', date: D,
          env: { ...env, JURISDICTION_SCORECARD_DIR: noCard, JURISDICTION_PREVIEW: '1' } });
        assert.equal(pc.unapplied.corpus.gate.why, 'no-scorecard');
        assert.strictEqual(pc.blocks, blocks, 'a complete render is not copied');
        assert.ok(!('preview' in pc.unapplied.corpus), 'no gap, no preview flag');
      } finally { fs.rmSync(noCard, { recursive: true, force: true }); }
      for (const off of ['', '0', 'false', 'no']) {
        const p = applyServicePropers(gap, { translation: JUR, service: 'liturgy', date: D,
          env: { ...env, JURISDICTION_PREVIEW: off } });
        assert.strictEqual(p.blocks, gap, `JURISDICTION_PREVIEW='${off}' is not a preview`);
      }
    } finally { fs.rmSync(store, { recursive: true, force: true }); }
  });

  it('applyServicePropers: a Vespers with only a Litia file is served from the corpus under the same gate', () => {
    const { applyServicePropers, LITIA_SECTION } = propersLib;
    const store = tmp('unit-litia');
    const VD = '2027-02-06';
    const env = { JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: JUR, JURISDICTION_SCORECARD_DIR: cardDir };
    try {
      fs.mkdirSync(path.join(store, JUR, 'litia'), { recursive: true });
      fs.writeFileSync(path.join(store, JUR, 'litia', `${VD}.json`), JSON.stringify({ _source: 'synthetic', jurisdiction: JUR,
        date: VD, service: 'litia', sections: { [LITIA_SECTION]: [{ id: 'l1', type: 'hymn', speaker: 'choir', text: 'SYN LITIA' }] } }));
      const vespers = () => [blk('Lord, I Have Cried', 'v1', mark(node('v', 0))),
        { section: 'Aposticha', id: 'ap', type: 'rubric', text: 'SYN' }];
      const ok = applyServicePropers(vespers(), { translation: JUR, service: 'vespers', date: VD, env });
      assert.equal(ok.jurisdictionPropers.litia.mode, 'inserted');
      assert.equal(ok.jurisdictionPropers.status, 'corpus');
      assert.strictEqual(ok.jurisdictionPropers.header, null, 'only a litia file: no header');
      const gap = [...vespers(), blk('Lord, I Have Cried', 'oca', node('v', 1))];
      const no = applyServicePropers(gap, { translation: JUR, service: 'vespers', date: VD, env });
      assert.equal(no.jurisdictionPropers.status, 'no-file', 'the insert applies; the rest is not complete');
      assert.equal(no.jurisdictionPropers.applied, true);
      assert.deepEqual(no.jurisdictionPropers.corpus.missing, [{ section: 'Lord, I Have Cried', slots: 1 }]);
      // A litia file that does not apply (no Aposticha to stand by): the
      // render is the layers' alone, under the same gate.
      const noAnchor = () => vespers().filter(b => b.section !== 'Aposticha');
      const sk = applyServicePropers(noAnchor(), { translation: JUR, service: 'vespers', date: VD, env });
      assert.equal(sk.jurisdictionPropers.status, 'corpus');
      assert.equal(sk.jurisdictionPropers.litia.skipped, true);
      assert.equal(sk.unapplied, null);
      const skGap = [...noAnchor(), blk('Lord, I Have Cried', 'oca', node('v', 1))];
      const sg = applyServicePropers(skGap, { translation: JUR, service: 'vespers', date: VD, env });
      assert.equal(sg.jurisdictionPropers, null);
      assert.equal(sg.unapplied.status, 'no-file');
      assert.equal(sg.unapplied.litia.skipped, true);
      assert.deepEqual(sg.unapplied.corpus.missing, [{ section: 'Lord, I Have Cried', slots: 1 }]);
      assert.strictEqual(sg.blocks, skGap, 'not a preview host: the render as assembled');
      const sp = applyServicePropers(skGap, { translation: JUR, service: 'vespers', date: VD,
        env: { ...env, JURISDICTION_PREVIEW: '1' } });
      assert.deepEqual(sp.blocks.filter(b => b.corpusGap).map(b => b.id), ['oca'], 'a preview host flags the gap');
      // An unreadable Vespers file beside it: a problem with a file, no corpus.
      fs.mkdirSync(path.join(store, JUR, 'vespers'), { recursive: true });
      fs.writeFileSync(path.join(store, JUR, 'vespers', `${VD}.json`), '{ half');
      const ur = applyServicePropers(noAnchor(), { translation: JUR, service: 'vespers', date: VD, env });
      assert.equal(ur.jurisdictionPropers, null);
      assert.equal(ur.unapplied.status, 'unreadable');
      assert.equal(ur.unapplied.litia.skipped, true);
      assert.ok(!('corpus' in ur.unapplied), 'the corpus is not consulted');
    } finally { fs.rmSync(store, { recursive: true, force: true }); }
  });

  it('the oracle writes the window the gate reads (--window-years)', () => {
    const oracle = require(path.join(ROOT, 'scripts', 'antiochian', 'oracle.js'));
    const f = (date) => ({ data: { date } });
    assert.equal(oracle.windowSince([f('2026-12-19'), f('2024-03-02'), f('2026-01-01')], 2), '2024-12-19');
    assert.equal(oracle.windowSince([f('2028-02-29')], 1), '2027-03-01', 'Feb 29 falls to Mar 1');
    assert.equal(oracle.windowSince([], 2), null);
    const card = oracle.score({ records: [
      { date: '2025-01-05', service: 'liturgy', sections: [] }, { date: '2026-02-01', service: 'liturgy', sections: [] },
    ], pairs: new Map(), adds: new Map(), unrendered: [] }, { base: { node: () => null }, since: '2025-06-01' });
    assert.deepEqual(card.window, { since: '2025-06-01', through: '2026-02-01' });
    const unsorted = oracle.score({ records: [
      { date: '2026-03-01', service: 'liturgy', sections: [] }, { date: '2025-09-07', service: 'liturgy', sections: [] },
    ], pairs: new Map(), adds: new Map(), unrendered: [] }, { base: { node: () => null } });
    assert.deepEqual(unsorted.window, { since: null, through: '2026-03-01' }, 'through is the newest date, not the last');
    assert.equal(card.skippedBySince, 1);
  });
});
