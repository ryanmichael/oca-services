/**
 * Contract (GL-148): the generic order assembler and its route.
 *
 * A service our build does not have is a jurisdiction's private ORDER FILE
 * rendered by ONE generic assembler (assemblers/order.js) at
 * /api/order/<key> (design: projects/antiochian-liturgy/design/
 * whole-order-services.md). Pinned here:
 *
 *   ORDER-1  Position: the file's sections in file order; every block takes its
 *            order section's name; a part's blocks sit where the part stood,
 *            namespaced by position; an inline block keeps its id and is
 *            tagged for attribution.
 *   ORDER-2  The part allowlist: an unknown part (an Object method name too)
 *            is an error, as are a bad psalm, a part-and-psalm block, an
 *            inline block with no text, a duplicate id and an empty file.
 *            Every allowlisted part renders from its base stem, and every
 *            path it declares exists there (or no layer could ever supply it).
 *   ORDER-3  One translation: a part or psalm no jurisdiction layer supplies
 *            in FULL is `stillOca`; one the layers supply is not; OCA's own
 *            chain supplies nothing.
 *   ORDER-4  Fail-closed lookup: local wins and is served unlisted; the store
 *            only when JURISDICTION_PUBLIC lists the jurisdiction; a dated
 *            file beats default.json; the day list counts dated files only.
 *   ORDER-5  End to end (in process): the synthetic Great Compline renders for
 *            ?translation=antiochian with no stillOca; with a part no layer
 *            supplies it is 404 `still-oca`; no file 404 `no-file`; the store
 *            file with JURISDICTION_PUBLIC unset 404 `not-public`. /api/days
 *            and /api/search offer it to antiochian only, on its date only.
 *   ORDER-6  The client (public/scripts/app.js, the shipped source sliced
 *            out): the names /api/days gives become rows, the day shows, and
 *            serviceUrl opens /api/order/<key> for them and only them.
 *
 * Synthetic text only (projects/antiochian-liturgy/CLAUDE.md). Nothing here
 * reads local-sources/: the private fixed root is a temp dir
 * (PRIVATE_FIXED_TEXTS_DIR), the store another.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs   = require('node:fs');
const os   = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { assembleOrder, orderGaps } = require(path.join(ROOT, 'assemblers', 'order'));
const { PARTS, orderPart } = require(path.join(ROOT, 'assemblers', 'order-parts'));
const { findJurisdictionOrder, peekJurisdictionOrder, resolveOrder, layerSupplier } =
  require(path.join(ROOT, 'server-lib', 'overlays', 'jurisdiction-order'));
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));
const { SERVICE_CATALOG } = require(path.join(ROOT, 'server-lib', 'search', 'service-catalog'));

const VESPERS = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixed-texts', 'vespers-fixed.json'), 'utf8'));
const BASE_PSALTER = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixed-texts', 'psalter.json'), 'utf8'));
const { psalmBody } = require(path.join(ROOT, 'oca-psalter'));

const JUR = 'antiochian';
const SVC = 'greatCompline';
const DATE = '2031-03-18';            // a Tuesday; no real order file will be keyed to it
const SRC = 'synthetic (GL-148 contract)';
const S = (tag) => `GL148 SYNTHETIC ${tag}`;
const ENV_KEYS = ['PRIVATE_FIXED_TEXTS_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];

// A synthetic Little Litany: every string the part prints, replaced.
const LITTLE = Object.fromEntries(Object.keys(VESPERS.litanies.little).map(k => [k, S(`little ${k}`)]));
// Psalm 4 with its verse division kept (the cascade warns otherwise).
const PS4 = { number: 4, title: '', verses: psalmBody(BASE_PSALTER['4']).map((_, i) => S(`psalm 4 verse ${i + 1}`)) };

/** The synthetic Great Compline: inline, a part, a psalm, inline. */
function complineOrder({ extra = [] } = {}) {
  return {
    _source: SRC, jurisdiction: JUR, service: SVC, date: DATE, title: 'Great Compline (synthetic)',
    sections: [
      { name: 'Opening', blocks: [
        { type: 'rubric', speaker: null, text: S('opening rubric') },
        { part: 'smallLitany' },
        { psalm: 4 },
        ...extra,
      ] },
      { name: 'Canon', blocks: [
        { id: 'gc-canon-1', type: 'hymn', speaker: 'choir', text: S('canon troparion we bless thee'), tone: 6,
          label: 'For thy name' },
      ] },
    ],
  };
}

const plant = (dir, rel, data) => {
  const file = path.join(dir, ...rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data));
  return file;
};

let tmp, savedEnv;
before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl148-'));
  savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
});
after(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k];
  }
  for (const id of ['antiochian', 'antiochian-aocana', 'oca']) invalidateOverlayCascade(id);
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('order assembler (GL-148)', () => {
  const opts = (supplies = () => true) => ({
    fixedFor: (stem) => (stem === 'vespers' ? VESPERS : null),
    psalter: { 4: PS4 }, supplies, jurisdiction: JUR,
  });

  it('ORDER-1: sections in file order, parts in place, ids namespaced, inline tagged', () => {
    const { blocks, stillOca } = assembleOrder(complineOrder(), opts());
    const little = ['ll-opening', 'll-response', 'll-petition', 'll-commemoration', 'll-comm-response',
                    'll-exclamation', 'll-amen'].map(id => `o1-2-${id}`);
    assert.deepEqual(blocks.map(b => b.id), ['o1-1', ...little, 'o1-3-ps4', 'gc-canon-1']);
    assert.deepEqual(blocks.map(b => b.section),
      [...Array(1 + little.length + 1).fill('Opening'), 'Canon'], 'every block takes its order section');
    assert.equal(blocks[1].text, VESPERS.litanies.little.opening, 'the part renders from its stem');
    assert.equal(blocks[1 + little.length].text, PS4.verses.join('\n'));
    assert.equal(blocks[1 + little.length].label, 'Psalm 4');
    for (const b of [blocks[0], blocks.at(-1)]) {
      assert.equal(b.source, `${JUR}-propers`, `${b.id}: inline blocks are credited like propers`);
      assert.equal(b._source, SRC);
    }
    assert.equal(blocks.at(-1).tone, 6, 'an inline block keeps its own fields');
    assert.deepEqual(stillOca, []);
    assert.ok(blocks.every(b => !('stillOca' in b)));
  });

  it('ORDER-2: unknown parts and malformed files are errors', () => {
    const bad = (blocks) => ({ sections: [{ name: 'X', blocks }] });
    const cases = [
      [bad([{ part: 'noSuchPart' }]), /unknown part/],
      [bad([{ part: 'constructor' }]), /unknown part/],
      [JSON.parse('{"sections":[{"name":"X","blocks":[{"part":"__proto__"}]}]}'), /unknown part/],
      [bad([{ part: ['smallLitany'] }]), /unknown part/],
      [bad([{ part: 'smallLitany', args: 'x' }]), /args/],
      [bad([null]), /must be an object/],
      [bad([[]]), /must be an object/],
      [bad([{ text: 'x' }]), /inline block/],
      [bad([{ psalm: 0 }]), /psalm must be/],
      [bad([{ psalm: 152 }]), /psalm must be/],
      [bad([{ psalm: '4' }]), /psalm must be/],
      [bad([{ part: 'smallLitany', psalm: 4 }]), /not both/],
      [bad([{ type: 'hymn' }]), /inline block/],
      [bad(['text']), /must be an object/],
      [bad([{ id: 'a', type: 'hymn', text: 'x' }, { id: 'a', type: 'hymn', text: 'y' }]), /duplicate block id/],
      [{ sections: [] }, /non-empty/],
      [{ sections: { Opening: [] } }, /non-empty/],
      [{ sections: [{ blocks: [] }] }, /needs a name/],
      [{ sections: [{ name: '  ', blocks: [] }] }, /needs a name/],
      [{ sections: [{ name: 'X' }] }, /needs a name/],
      [{ sections: [null] }, /needs a name/],
      [{ sections: 'ab' }, /non-empty/],
      [null, /non-empty/],
    ];
    for (const [order, re] of cases) {
      assert.throws(() => assembleOrder(order, opts()), (err) => err.code === 'invalid-order' && re.test(err.message),
        `${JSON.stringify(order).slice(0, 80)} should fail with ${re}`);
    }
    const invalid = (re) => (err) => err.code === 'invalid-order' && re.test(err.message);
    assert.throws(() => assembleOrder(bad([{ psalm: 5 }]), opts()), invalid(/psalm 5 is not in the Psalter/));
    assert.throws(() => assembleOrder(bad([{ psalm: 4 }]), { ...opts(), psalter: { 4: { number: 4 } } }),
      invalid(/psalm 4 is not in the Psalter/));
    assert.throws(() => assembleOrder(bad([{ psalm: 4 }]), { ...opts(), psalter: null }), invalid(/not in the Psalter/));
    assert.throws(() => assembleOrder(bad([{ part: 'smallLitany' }]), { ...opts(), fixedFor: () => null }),
      invalid(/no fixed texts for stem 'vespers'/));
    assert.equal(orderPart('toString'), null);
    // Well-formed args pass; an inline block's own _source wins over the file's.
    const ok = assembleOrder({ _source: SRC, sections: [{ name: 'X', blocks: [
      { part: 'smallLitany', args: {} }, { type: 'rubric', text: 'r', _source: 'second document' }] }] }, opts());
    assert.equal(ok.blocks.at(-1)._source, 'second document');
    const noSrc = assembleOrder({ sections: [{ name: 'X', blocks: [{ type: 'rubric', text: 'r' }] }] }, opts());
    assert.equal(noSrc.blocks[0]._source, null, 'no _source anywhere: null, never undefined');
  });

  it('ORDER-2: every allowlisted part renders from its base stem, and its paths exist there', () => {
    assert.ok(Object.keys(PARTS).length >= 5);
    assert.deepEqual(PARTS.ourFather.build(VESPERS, {}).map(b => b.id), ['our-father', 'kingdom-doxology']);
    for (const [name, p] of Object.entries(PARTS)) {
      assert.equal(p.stem, 'vespers', `${name}: this test reads the vespers base; extend it for a new stem`);
      const blocks = p.build(VESPERS, {});
      assert.ok(blocks.length, `${name}: no blocks`);
      for (const b of blocks) assert.equal(typeof b.text, 'string', `${name}: ${b.id} has no text`);
      for (const k of p.keys) {
        const v = k.reduce((o, key) => (o && typeof o === 'object' ? o[key] : undefined), VESPERS);
        assert.notEqual(v, undefined, `${name}: ${k.join('.')} is not in the base`);
      }
      // Every text it prints comes from a declared path (no hard-coded English
      // a layer could never replace), bar the bare response "Amen.".
      const declared = new Set();
      const collect = (v) => (typeof v === 'string' ? declared.add(v)
        : v && typeof v === 'object' ? Object.values(v).forEach(collect) : null);
      for (const k of p.keys) collect(k.reduce((o, key) => o[key], VESPERS));
      const stray = blocks.filter(b => b.text !== 'Amen.' && !declared.has(b.text)).map(b => b.id);
      assert.deepEqual(stray, [], `${name}: prints text from no declared path`);
    }
  });

  it('ORDER-3: a part or psalm the layers do not supply is stillOca, by position', () => {
    const noVespers = (stem) => stem !== 'vespers';
    const { blocks, stillOca } = assembleOrder(complineOrder(), opts(noVespers));
    assert.deepEqual(stillOca, [{ section: 'Opening', part: 'smallLitany' }]);
    assert.deepEqual(blocks.filter(b => b.stillOca).map(b => b.id),
      blocks.filter(b => b.id.startsWith('o1-2-')).map(b => b.id), 'exactly the part\'s blocks');
    assert.deepEqual(orderGaps(complineOrder(), noVespers), stillOca, 'the cheap check agrees');
    const noPsalter = (stem) => stem !== 'psalter';
    assert.deepEqual(orderGaps(complineOrder(), noPsalter), [{ section: 'Opening', psalm: 4 }]);
    assert.deepEqual(assembleOrder(complineOrder(), opts(noPsalter)).blocks.filter(b => b.stillOca).map(b => b.id),
      ['o1-3-ps4']);
  });

  it('ORDER-3: layerSupplier reads the jurisdiction\'s layers, in full, and nothing of OCA\'s', () => {
    const lib = require(path.join(ROOT, 'server-lib'));
    lib.boot();   // registers the base stems the supplier walks
    const local = fs.mkdtempSync(path.join(tmp, 'sup-'));
    const env = { PRIVATE_FIXED_TEXTS_DIR: local };
    plant(local, ['antiochian', 'vespers-fixed.json'], { litanies: { little: LITTLE } });
    plant(local, ['antiochian', 'psalter-fixed.json'], { 4: PS4 });
    const sup = layerSupplier('antiochian', JUR, env);
    assert.equal(sup('vespers', ['litanies', 'little']), true);
    assert.equal(sup('psalter', ['4']), true);
    assert.equal(sup('psalter', ['5']), false);
    assert.equal(sup('vespers', ['litanies', 'great']), false);
    // A layer that leaves one string to the base does not supply the part.
    const partial = { ...LITTLE }; delete partial.commemorationResponse;
    const local2 = fs.mkdtempSync(path.join(tmp, 'sup-'));
    plant(local2, ['antiochian-aocana', 'vespers-fixed.json'], { litanies: { little: partial } });
    assert.equal(layerSupplier('antiochian', JUR, { PRIVATE_FIXED_TEXTS_DIR: local2 })('vespers', ['litanies', 'little']), false);
    // …unless a later layer of the jurisdiction completes it.
    plant(local2, ['antiochian', 'vespers-fixed.json'], { litanies: { little: { commemorationResponse: S('x') } } });
    assert.equal(layerSupplier('antiochian', JUR, { PRIVATE_FIXED_TEXTS_DIR: local2 })('vespers', ['litanies', 'little']), true);
    // An array is replaced whole by the cascade: a shorter list still supplies it.
    const aug = Object.fromEntries(Object.entries(VESPERS.litanies.augmented).filter(([k]) => !k.startsWith('_'))
      .map(([k, v]) => [k, Array.isArray(v) ? [S(`augmented ${k}`)] : S(`augmented ${k}`)]));
    assert.ok(VESPERS.litanies.augmented.petitions.length > 1, 'the probe needs a base list longer than one');
    plant(local, ['antiochian', 'vespers-fixed.json'], { litanies: { little: LITTLE, augmented: aug } });
    assert.equal(layerSupplier('antiochian', JUR, env)('vespers', ['litanies', 'augmented']), true);
    // OCA's chain belongs to another jurisdiction: nothing counts.
    plant(local, ['oca', 'vespers-fixed.json'], { litanies: { little: LITTLE } });
    assert.equal(layerSupplier('oca', JUR, env)('vespers', ['litanies', 'little']), false);
    assert.equal(layerSupplier(null, JUR, env)('vespers', ['litanies', 'little']), false);
  });
});

describe('order route: crediting the parts (GL-148)', () => {
  const { creditParts } = require(path.join(ROOT, 'server-lib', 'routes', 'api-jurisdiction-order'));
  const groups = () => [
    { kind: 'part', stem: 'vespers', blocks: [{ id: 'p', text: 'x' }] },
    { kind: 'psalm', stem: 'psalter', blocks: [{ id: 'ps4', text: 'y' }] },
    { kind: 'psalm', stem: 'psalter', blocks: [{ id: 'ps5', text: 'z', stillOca: true }] },
  ];
  it('ORDER-5: parts are tagged by their stem; supplied psalms credited to the Psalter, still-OCA ones not', () => {
    const calls = [];
    const g = groups();
    creditParts(g, JUR, 'antiochian', (blocks, stem, tr) => calls.push([blocks.map(b => b.id), stem, tr]));
    assert.deepEqual(calls, [[['p'], 'vespers', 'antiochian']], 'only parts are tagged');
    assert.deepEqual(g.flatMap(x => x.blocks).map(b => [b.id, b.attribution || null, b.provenance || null]),
      [['p', null, null], ['ps4', JUR, 'Antiochian Psalter'], ['ps5', null, null]]);
    const o = groups();
    creditParts(o, 'oca', null, () => {});
    assert.ok(o.flatMap(x => x.blocks).every(b => !b.attribution), 'no licence notice: no credit');
  });
});

describe('order files: fail-closed lookup (GL-148)', () => {
  let local, store;
  before(() => {
    local = fs.mkdtempSync(path.join(tmp, 'local-'));
    store = fs.mkdtempSync(path.join(tmp, 'store-'));
  });
  const at = (name) => [JUR, 'order', SVC, `${name}.json`];
  const find = (env, o = {}) => findJurisdictionOrder(JUR, SVC, DATE, { env, localDir: local, ...o });

  it('ORDER-4: the store only when listed; local always; dated beats default', () => {
    const pub = { JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: `oca, ${JUR}` };
    assert.equal(find(pub).status, 'no-file');
    const dflt = plant(store, at('default'), { title: 'D', sections: [] });
    assert.deepEqual([find(pub).status, find(pub).name], ['store', 'default'], 'a default answers any date');
    assert.equal(find(pub, { dated: true }).status, 'no-file', 'the day list counts dated files only');
    const dated = plant(store, at(DATE), { title: 'T', sections: [] });
    assert.deepEqual([find(pub).status, find(pub).name, find(pub).order.title], ['store', DATE, 'T']);
    assert.equal(find(pub, { dated: true }).status, 'store');
    assert.equal(find({ JURISDICTION_PROPERS_DIR: store }).status, 'not-public', 'unlisted: the store is shut');
    assert.equal(find({ JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: 'rocor' }).status, 'not-public');
    assert.equal(find({ JURISDICTION_PUBLIC: JUR }).status, 'no-store');
    assert.equal(peekJurisdictionOrder(JUR, SVC, DATE, { env: { JURISDICTION_PROPERS_DIR: store }, localDir: local }).status,
      'store', 'the weekly check peeks past the gate');
    // A local default beats the store's default, but not the store's dated file.
    plant(local, at('default'), { title: 'L', sections: [] });
    assert.deepEqual([find(pub).status, find(pub).order.title], ['store', 'T']);
    fs.rmSync(dated);
    assert.deepEqual([find(pub).status, find(pub).order.title], ['local', 'L']);
    assert.equal(find({}).status, 'local', 'a local file is served unlisted (a dev checkout)');
    fs.rmSync(dflt);
    fs.writeFileSync(path.join(store, ...at(DATE)), '{ half a file');
    assert.equal(find(pub, { dated: true }).status, 'unreadable');
    for (const [j, s, d] of [[null, SVC, DATE], [JUR, null, DATE], ['Antiochian', SVC, DATE], [JUR, '../x', DATE], [JUR, SVC, '2031-3-18'], [JUR, SVC, null]]) {
      assert.equal(findJurisdictionOrder(j, s, d, { env: pub, localDir: local, dated: true }).status, 'invalid',
        `${j}/${s}/${d}`);
    }
  });

  it('ORDER-4: a still-OCA store file is refused, a local one served flagged, a bad one invalid', () => {
    const l2 = fs.mkdtempSync(path.join(tmp, 'local-'));
    const s2 = fs.mkdtempSync(path.join(tmp, 'store-'));
    const env = { JURISDICTION_PROPERS_DIR: s2, JURISDICTION_PUBLIC: JUR, PRIVATE_FIXED_TEXTS_DIR: l2 };
    plant(s2, at(DATE), complineOrder());
    const r = resolveOrder(JUR, SVC, DATE, 'antiochian', { env, localDir: l2, dated: true });
    assert.deepEqual([r.servable, r.status], [false, 'still-oca']);
    assert.deepEqual(r.stillOca, [{ section: 'Opening', part: 'smallLitany' }, { section: 'Opening', psalm: 4 }]);
    plant(l2, at(DATE), complineOrder());
    const l = resolveOrder(JUR, SVC, DATE, 'antiochian', { env, localDir: l2, dated: true });
    assert.deepEqual([l.servable, l.status, l.stillOca.length], [true, 'local', 2], 'a preview renders, flagged');
    plant(l2, at(DATE), { sections: [{ name: 'X', blocks: [{ part: 'noSuchPart' }] }] });
    assert.deepEqual(Object.values(resolveOrder(JUR, SVC, DATE, 'antiochian', { env, localDir: l2 }))
      .slice(0, 2), [false, 'invalid']);
  });
});

describe('order route, end to end in process (GL-148)', () => {
  let ctx, dispatch, local, store, storeFile;

  function setEnv(vars) {
    for (const k of ENV_KEYS) delete process.env[k];
    Object.assign(process.env, vars);
  }
  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        setHeader() {}, getHeader() {}, writeHead(s) { status = s; },
        write(c) { chunks.push(String(c)); }, on() {}, once() {},
        end(body) {
          if (body !== undefined) chunks.push(String(body));
          const text = chunks.join('');
          let json = null; try { json = JSON.parse(text); } catch (_) {}
          resolve({ status, json, body: text });
        },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }
  const URL = (q = '') => `/api/order/${SVC}?date=${DATE}&translation=${JUR}${q}`;

  before(() => {
    local = fs.mkdtempSync(path.join(tmp, 'fixed-'));
    store = fs.mkdtempSync(path.join(tmp, 'store-'));
    // The Antiochian layers supply the Little Litany and Psalm 4, nothing else.
    plant(local, ['antiochian', 'vespers-fixed.json'], { litanies: { little: LITTLE } });
    plant(local, ['antiochian', 'psalter-fixed.json'], { 4: PS4 });
    setEnv({ PRIVATE_FIXED_TEXTS_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: JUR });
    for (const id of ['antiochian', 'antiochian-aocana', 'oca']) invalidateOverlayCascade(id);
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
    storeFile = path.join(store, JUR, 'order', SVC, `${DATE}.json`);
  });
  const write = (order) => plant(store, [JUR, 'order', SVC, `${DATE}.json`], order);

  it('ORDER-5: no translation is the base, OCA; an entry for oca serves a context that names none', () => {
    const { jurisdictionFor, servesJurisdiction } = require(path.join(ROOT, 'server-lib', 'search', 'service-catalog'));
    assert.equal(jurisdictionFor(null), 'oca');
    assert.equal(jurisdictionFor('st-john-damascus-tyler'), 'oca');
    assert.equal(jurisdictionFor('antiochian'), JUR);
    assert.equal(servesJurisdiction({ jurisdictions: ['oca'] }, {}), true);
    assert.equal(servesJurisdiction({ jurisdictions: [JUR] }, {}), false);
    assert.equal(servesJurisdiction({}, { jurisdiction: JUR }), true);
  });

  it('ORDER-5: the catalog registers the synthetic Great Compline as an antiochian order service', () => {
    const e = SERVICE_CATALOG.find(s => s.key === SVC);
    assert.ok(e && e.order === true && e.kind === 'date' && !e.propers);
    assert.deepEqual(e.jurisdictions, [JUR]);
  });

  it('ORDER-5: no file → 404 no-file; the day list does not offer it', async () => {
    fs.rmSync(storeFile, { force: true });
    const r = await get(URL());
    assert.equal(r.status, 404);
    assert.equal(r.json.status, 'no-file');
    const days = await get(`/api/days?from=${DATE}&to=${DATE}&translation=${JUR}`);
    assert.equal(days.json[0].services[SVC], false);
    assert.ok(!('orderServices' in days.json[0]));
  });

  it('ORDER-5: the synthetic Great Compline renders for antiochian with no stillOca', async () => {
    write(complineOrder());
    const r = await get(URL());
    assert.equal(r.status, 200, r.body.slice(0, 300));
    const blocks = r.json.blocks;
    assert.equal(r.json.serviceName, 'Great Compline (synthetic)', 'the file\'s own title');
    assert.deepEqual(r.json.jurisdictionOrder,
      { jurisdiction: JUR, status: 'store', file: DATE, source: SRC, stillOca: [] });
    assert.ok(blocks.every(b => !b.stillOca), 'no block is OCA text');
    assert.deepEqual(blocks.map(b => b.section), [...Array(blocks.length - 1).fill('Opening'), 'Canon']);
    assert.equal(blocks[0].text, S('opening rubric'));
    assert.equal(blocks[1].id, 'o1-2-ll-opening');
    assert.equal(blocks[1].text, LITTLE.opening, 'the part prints the Antiochian layer\'s text');
    assert.deepEqual([blocks[1].attribution, blocks[1].provenance, blocks[1]._overlay],
      [JUR, 'Antiochian pew book', 'antiochian'], 'and credits it to the pew book, tagged by its stem');
    const ps = blocks.find(b => b.id === 'o1-3-ps4');
    assert.equal(ps.text, PS4.verses.join('\n'));
    assert.deepEqual([ps.attribution, ps.provenance], [JUR, 'Antiochian Psalter']);
    const inline = blocks.at(-1);
    assert.deepEqual([inline.id, inline.attribution, inline.provenance], ['gc-canon-1', JUR, SRC]);
    assert.deepEqual(r.json.attribution.map(a => a.jurisdiction), [JUR], 'the notice, once');

    const yy = await get(URL('&pronoun=yy'));
    assert.equal(yy.status, 200);
    const page = await get(URL('&format=html'));
    assert.equal(page.status, 200);
    assert.ok(page.body.includes(S('canon troparion')) && page.body.includes('attribution-notice'));
    // The register: the file's own blocks follow ?pronoun=, and only then.
    assert.deepEqual([inline.text, inline.label], [S('canon troparion we bless thee'), 'For thy name']);
    const yyInline = yy.json.blocks.at(-1);
    assert.deepEqual([yyInline.text, yyInline.label], [S('canon troparion we bless you'), 'For your name']);
  });

  it('ORDER-5: /api/days and /api/search offer it to antiochian, on its date only', async () => {
    write(complineOrder());
    const days = await get(`/api/days?from=2031-03-17&to=2031-03-19&translation=${JUR}`);
    assert.deepEqual(days.json.map(d => d.services[SVC]), [false, true, false]);
    assert.deepEqual(days.json.map(d => d.orderServices || null),
      [null, [{ key: SVC, name: 'Great Compline' }], null]);
    for (const t of ['', '&translation=oca', '&translation=st-john-damascus-tyler']) {
      const other = await get(`/api/days?from=${DATE}&to=${DATE}${t}`);
      assert.ok(!(SVC in other.json[0].services), `${t || 'base'}: an antiochian service in the list`);
      assert.ok(!('orderServices' in other.json[0]));
      const s = await get(`/api/search?q=compline${t}`);
      assert.deepEqual(s.json.services.map(h => h.key), [], `${t || 'base'}: search offers it`);
    }
    const s = await get(`/api/search?q=compline&translation=${JUR}`);
    // (Little Compline, GL-096, is the other antiochian order service the word finds.)
    assert.deepEqual(s.json.services.map(h => h.key).sort(), [SVC, 'littleCompline']);
    // Search dates a hit from today (clamped to the server's), so the scan
    // that finds its next date is asked directly, from just before DATE.
    const { nextServed } = require(path.join(ROOT, 'server-lib', 'search', 'service-catalog'));
    const e = SERVICE_CATALOG.find(x => x.key === SVC);
    const from = new Date('2031-03-01T12:00:00Z');
    assert.equal(nextServed(e, ctx, from, 'new', ctx.sources, 40, null, JUR), DATE);
    assert.equal(nextServed(e, ctx, from, 'new', ctx.sources, 40, null, null), null, 'no translation: never');
    const oca = await get(`/api/order/${SVC}?date=${DATE}`);
    assert.deepEqual([oca.status, oca.json.status], [404, 'other-jurisdiction']);
  });

  it('ORDER-5: a part no Antiochian layer supplies → 404 still-oca, and the list drops it', async () => {
    write(complineOrder({ extra: [{ part: 'greatLitany' }] }));
    const r = await get(URL());
    assert.equal(r.status, 404);
    assert.equal(r.json.status, 'still-oca');
    assert.deepEqual(r.json.stillOca, [{ section: 'Opening', part: 'greatLitany' }]);
    const days = await get(`/api/days?from=${DATE}&to=${DATE}&translation=${JUR}`);
    assert.equal(days.json[0].services[SVC], false);
  });

  it('ORDER-5: the store file with JURISDICTION_PUBLIC unset → 404 not-public', async (t) => {
    write(complineOrder());
    t.after(() => setEnv({ PRIVATE_FIXED_TEXTS_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: JUR }));
    setEnv({ PRIVATE_FIXED_TEXTS_DIR: local, JURISDICTION_PROPERS_DIR: store });
    const r = await get(URL());
    assert.deepEqual([r.status, r.json.status], [404, 'not-public']);
    const days = await get(`/api/days?from=${DATE}&to=${DATE}&translation=${JUR}`);
    assert.equal(days.json[0].services[SVC], false);
  });

  it('ORDER-5: no date → only a default.json answers; a bad date is 400', async (t) => {
    write(complineOrder());
    const none = await get(`/api/order/${SVC}?translation=${JUR}`);
    assert.deepEqual([none.status, none.json.status, none.json.date], [404, 'no-file', null]);
    const dflt = plant(store, [JUR, 'order', SVC, 'default.json'],
      { sections: [{ name: 'Only', blocks: [{ type: 'rubric', text: S('default order') }] }] });
    t.after(() => fs.rmSync(dflt, { force: true }));
    const r = await get(`/api/order/${SVC}?translation=${JUR}`);
    assert.equal(r.status, 200, r.body.slice(0, 200));
    assert.equal(r.json.date, null);
    assert.equal(r.json.serviceName, 'Great Compline', 'no title in the file: the catalog name');
    assert.deepEqual([r.json.jurisdictionOrder.file, r.json.jurisdictionOrder.source], ['default', null]);
    assert.deepEqual(r.json.blocks.map(b => [b.id, b.text]), [['o1-1', S('default order')]]);
    const dated = await get(URL());
    assert.equal(dated.json.jurisdictionOrder.file, DATE, 'the dated file still wins on its date');
    const bad = await get(`/api/order/${SVC}?date=2031-3-18&translation=${JUR}`);
    assert.equal(bad.status, 400);
  });

  it('ORDER-5: an unknown order key is a plain 404', async () => {
    const r = await get(`/api/order/noSuchService?date=${DATE}&translation=${JUR}`);
    assert.equal(r.status, 404);
    assert.ok(!r.json.status);
  });
});

describe('order services in the client (GL-148)', () => {
  // Browser code with no module boundary: slice the shipped functions out, as
  // weekday-vigil-service-row.test.js does, and run them on stubs.
  function loadClient(fetchStub) {
    const src = fs.readFileSync(path.join(ROOT, 'public', 'scripts', 'app.js'), 'utf8');
    const cut = (from, to) => {
      const a = src.indexOf(from), b = src.indexOf(to, a);
      assert.ok(a !== -1 && b > a, `app.js: ${from} not found — restructured?`);
      return src.slice(a, b);
    };
    const code = [
      cut('const ORDER_SERVICE_NAMES = new Map();', '/** The texts in use'),
      cut('function serviceUrl(date, svcType)', 'async function fetchService'),
      cut('function getServiceRows(day)', 'function renderServiceList'),
    ].join('\n');
    // eslint-disable-next-line no-new-func
    return new Function('fetch', 'LITURGY_TYPE_BY_KEY', 'pronounParam', 'translationParam', 'styleParam', 'todayStr',
      `${code}\nreturn { ORDER_SERVICE_NAMES, fetchDays, serviceUrl, getServiceRows, shouldShowDay };`)(
      fetchStub, {}, () => '', () => '&translation=antiochian', () => '', () => '2031-03-01');
  }
  const NONE = { greatVespers: false, dailyVespers: false, allNightVigil: false, matins: false, liturgy: false };
  const day = (dayOfWeek, orderServices) => ({ dayOfWeek, services: { ...NONE }, ...(orderServices ? { orderServices } : {}) });

  it('ORDER-6: /api/days names become rows, the day shows, serviceUrl opens /api/order/<key>', async () => {
    const OS = [{ key: SVC, name: 'Great Compline' }];
    const days = [day('monday'), day('tuesday', OS)];
    const c = loadClient(async () => ({ ok: true, json: async () => days }));
    assert.equal(c.serviceUrl(DATE, SVC).split('?')[0], '/api/service', 'unknown until /api/days names it');
    assert.strictEqual(await c.fetchDays('2031-03-17', '2031-03-18'), days);
    assert.deepEqual([...c.ORDER_SERVICE_NAMES], [[SVC, 'Great Compline']]);
    assert.equal(c.serviceUrl(DATE, SVC), `/api/order/${SVC}?date=${DATE}&translation=antiochian`);
    assert.equal(c.serviceUrl(DATE, 'matins').split('?')[0], '/api/matins', 'other services unchanged');
    for (const dow of ['monday', 'saturday', 'sunday']) {
      assert.deepEqual(c.getServiceRows(day(dow, OS)).filter(r => r.key === SVC),
        [{ key: SVC, name: 'Great Compline', available: true }], `${dow}: one row`);
      assert.deepEqual(c.getServiceRows(day(dow)).filter(r => r.key === SVC), [], `${dow}: no row without it`);
    }
    assert.equal(!!c.shouldShowDay(day('tuesday', OS)), true, 'a weekday with only an order service shows');
    assert.equal(!!c.shouldShowDay(day('tuesday', [])), false);
    assert.equal(!!c.shouldShowDay(day('tuesday')), false);
  });
});
