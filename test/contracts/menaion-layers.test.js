/**
 * Feature contract: Menaion text layers by name (GL-133).
 *
 * Rubric `menaion.textSource` names a layer id. Its entries are found in a
 * committed file (variable-sources/parish-texts/<id>-menaion.json: Raphaela,
 * Tyler) or a PRIVATE one: local-sources/variable-sources/menaion-layers/<id>.json
 * (dev, git-ignored) or $JURISDICTION_PROPERS_DIR/variable-sources/menaion-layers/<id>.json
 * (the deployed store, fail-closed on JURISDICTION_PUBLIC as GL-058). A layer
 * entry replaces a base row (addressed by position, verified by sha256) or,
 * with `kind: "add"`, supplies a hymn the base has no row for. Design:
 * projects/antiochian-liturgy/design/any-date.md. Code:
 * server-lib/sources/menaion-overrides.js.
 *
 * Probe: Vespers of 2027-02-17 (content 2-18, Thursday), Saint Leo the Great.
 * The base sings his Lord-I-Call stichera orders 1, 2, 3 at v3, v2, v1 and the
 * Octoechos Theotokion as Glory + Now: he has no order-0 (Glory) row.
 *
 *   INV-1  The private layer root sits under local-sources/ (git-ignored),
 *          and `raphaela` still resolves to its committed file, unmarked.
 *   INV-2  translation=antiochian with a LOCAL layer: the replacement lands at
 *          lic-hymn-v2, the add (order 0) becomes the Lord-I-Call Glory and the
 *          Theotokion moves to Now: one block more, nothing else moves. Both
 *          blocks are credited to the Antiochian Menaion and the response
 *          carries ONE notice. Base, oca and Tyler renders are unchanged.
 *          FALSIFIED BY: skipping `kind: "add"` entries in applyToStichera.
 *   INV-3  A synthetic jurisdiction's layer in the STORE applies only when
 *          JURISDICTION_PUBLIC lists that jurisdiction; a local file wins over
 *          it. FALSIFIED BY: removing the isPublic() check in readPrivateLayer.
 *   INV-4  A changed base row detaches its replacement (sha256), and an add
 *          whose address the base already holds does not apply.
 *   INV-5  A parish pick wins over its jurisdiction's layer: a parish extending
 *          antiochian that picks "base" hears the base, and its explicit
 *          default survives rubric compaction (registry keepExplicitDefault).
 *   INV-6  A private file is never logged: a file that is not JSON leaves the
 *          base, and no console output quotes its content.
 *
 * Synthetic placeholders only: no licensed text in this file, ever
 * (projects/antiochian-liturgy/CLAUDE.md). In process (boot + dispatch), so
 * no port is taken.
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const layers = require(path.join(ROOT, 'server-lib', 'sources', 'menaion-overrides'));
const { sha256, invalidateMenaionLayers, overridesFrom, DEFAULT_PRIVATE_VARIABLE_DIR } = layers;
const { registerInMemoryOverlay, clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
const { invalidateOverlayRubrics } = require(path.join(ROOT, 'server-lib', 'overlays', 'rubrics'));
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));
const { buildRubrics } = require(path.join(ROOT, 'server-lib', 'parishes'));
const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));

const URL = '/api/service?date=2027-02-17&format=json';
const LEO = { month: 2, day: 18, title: 'Saint Leo the Great, Pope of Rome' };
const LIC = 'Lord, I Have Cried';
const SYNTH = 'gl133synth';      // a synthetic jurisdiction, overlay and layer id
const PARISH = 'gl133-parish';   // a synthetic parish extending antiochian
const ENV_KEYS = ['PRIVATE_VARIABLE_SOURCES_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
const TEXT = (tag) => `GL133 SYNTHETIC PLACEHOLDER ${tag}`;

function leoRow(order) {
  const db = openDb();
  try {
    return db.prepare(`
      SELECT s.text FROM stichera s JOIN commemorations c ON c.id = s.commemoration_id
      WHERE c.month = ? AND c.day = ? AND c.title = ? AND s.section = 'lordICall' AND s."order" = ?
    `).get(LEO.month, LEO.day, LEO.title, order);
  } finally { db.close(); }
}

const replace = (id, order, text, expect) => ({
  key: id, variantId: `r${order}`,
  target: { kind: 'menaion', commemoration: LEO, hymn: { table: 'stichera', section: 'lordICall', order }, expect: [expect] },
  value: { tone: 4, text },
});
const add = (id, order, text) => ({
  kind: 'add', key: id, variantId: `a${order}`,
  target: { kind: 'menaion', commemoration: LEO, hymn: { table: 'stichera', section: 'lordICall', order } },
  value: { tone: 6, text },
});

function plant(dir, id, data) {
  const d = path.join(dir, 'menaion-layers');
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, `${id}.json`), typeof data === 'string' ? data : JSON.stringify(data));
}

describe('Menaion layers by name (GL-133)', () => {
  let ctx, dispatch, tmp, local, store, savedEnv, base2;

  function reset() {
    invalidateMenaionLayers();
    for (const id of ['antiochian', SYNTH, PARISH]) { invalidateOverlayRubrics(id); invalidateOverlayCascade(id); }
  }
  function setEnv(vars) {
    for (const k of ENV_KEYS) delete process.env[k];
    Object.assign(process.env, vars);
    reset();
  }

  before(() => {
    savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl133-'));
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
    registerInMemoryOverlay(SYNTH, {
      manifest: { name: 'GL-133 synthetic', kind: 'jurisdiction', jurisdiction: SYNTH, extends: [], listed: false,
                  rubrics: { menaion: { textSource: SYNTH } } },
      data: {},
    });
    registerInMemoryOverlay(PARISH, {
      manifest: { name: 'GL-133 parish', kind: 'parish', extends: ['antiochian'], listed: false,
                  rubrics: { menaion: { textSource: 'base' } } },
      data: {},
    });
    const row = leoRow(2);
    assert.ok(row, 'Leo the Great has no Lord-I-Call order 2 row; re-point this probe');
    base2 = row.text;
    assert.equal(leoRow(0), undefined, 'Leo the Great now has an order-0 row; the add probe needs an empty address');
  });
  after(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k];
    }
    clearInMemoryOverlay(SYNTH);
    clearInMemoryOverlay(PARISH);
    reset();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  beforeEach(() => {
    // Fresh, empty roots per case, so a developer's real layer files never reach the probe.
    local = fs.mkdtempSync(path.join(tmp, 'local-'));
    store = fs.mkdtempSync(path.join(tmp, 'store-'));
    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local });
  });

  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        setHeader() {}, getHeader() {}, removeHeader() {},
        writeHead(s) { status = s; },
        write(c) { chunks.push(String(c)); },
        on() {}, once() {},
        end(body) { if (body != null) chunks.push(String(body)); resolve({ status, body: chunks.join('') }); },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }
  async function render(translation) {
    const url = translation ? `${URL}&translation=${translation}` : URL;
    const r = await get(url);
    assert.equal(r.status, 200, `${url} -> ${r.status}: ${r.body.slice(0, 200)}`);
    return JSON.parse(r.body);
  }
  const lic = (j) => j.blocks.filter(b => b.section === LIC && b.type === 'hymn');
  const byId = (j, id) => j.blocks.find(b => b.id === id);
  const withSynthetic = (j) => j.blocks.filter(b => /GL133 SYNTHETIC/.test(b.text || '')).map(b => b.id);

  it('INV-1: the private root is git-ignored; raphaela resolves to its committed file, unmarked', () => {
    assert.ok(DEFAULT_PRIVATE_VARIABLE_DIR.startsWith(path.join(ROOT, 'local-sources') + path.sep));
    const probe = path.join(path.relative(ROOT, DEFAULT_PRIVATE_VARIABLE_DIR), 'menaion-layers', 'antiochian.json');
    let ignored = true;
    try { execFileSync('git', ['check-ignore', '-q', '--no-index', probe], { cwd: ROOT }); } catch (_) { ignored = false; }
    assert.ok(ignored, `${probe} is not git-ignored: a plain \`git add\` would publish it`);

    const ovr = overridesFrom({ rubrics: { menaion: { textSource: 'raphaela' } } }, 1, 1);
    assert.ok(ovr && ovr.length > 0, 'the committed raphaela layer has entries for 1-1');
    for (const o of ovr) {
      assert.equal(o.target.dbSource, 'raphaela');
      assert.equal(o._layer, undefined, 'a committed layer is not a private one');
      assert.notEqual(o.kind, 'add', 'Raphaela only replaces');
    }
    assert.equal(overridesFrom({ rubrics: { menaion: { textSource: 'base' } } }, 1, 1), null, '"base" names no layer');
  });

  it('INV-2: a local antiochian layer replaces and adds, by position, credited once', async () => {
    const baseline = await render('antiochian');
    const before = lic(baseline);
    assert.deepEqual(before.map(b => b.id),
      ['lic-hymn-v6', 'lic-hymn-v5', 'lic-hymn-v4', 'lic-hymn-v3', 'lic-hymn-v2', 'lic-hymn-v1', 'lic-glory-hymn'],
      'the probe\'s Lord I Call changed shape; re-point this test');
    assert.equal(byId(baseline, 'lic-hymn-v2').text, base2);
    assert.equal(byId(baseline, 'lic-glory-hymn').label, 'Theotokion', 'base: the Theotokion is Glory + Now');
    assert.equal(baseline.attribution, undefined, 'the probe can fail: no layer, no notice');
    const otherRenders = { base: await render(null), oca: await render('oca'), tyler: await render('st-john-damascus-tyler') };

    plant(local, 'antiochian', { entries: [
      replace('antiochian', 2, TEXT('replacement'), sha256(base2)),
      add('antiochian', 0, TEXT('add')),
    ] });
    reset();
    const j = await render('antiochian');
    const after = lic(j);
    assert.deepEqual(after.map(b => b.id),
      ['lic-hymn-v6', 'lic-hymn-v5', 'lic-hymn-v4', 'lic-hymn-v3', 'lic-hymn-v2', 'lic-hymn-v1', 'lic-glory-hymn', 'lic-now-hymn']);
    assert.equal(byId(j, 'lic-hymn-v2').text, TEXT('replacement'), 'the replacement sits at its slot');
    assert.equal(byId(j, 'lic-glory-hymn').text, TEXT('add'), 'the order-0 add is the Glory');
    assert.equal(byId(j, 'lic-now-hymn').label, 'Theotokion', 'the Theotokion moved to Now');
    assert.deepEqual(withSynthetic(j).sort(), ['lic-glory-hymn', 'lic-hymn-v2']);
    for (const id of ['lic-hymn-v6', 'lic-hymn-v5', 'lic-hymn-v4', 'lic-hymn-v3', 'lic-hymn-v1']) {
      assert.equal(byId(j, id).text, byId(baseline, id).text, `${id} must not change`);
    }
    assert.equal(j.blocks.length, baseline.blocks.length + 2, 'one hymn block (and its verse/heading) more');
    // Credit: exactly the two layer blocks, one notice.
    const credited = j.blocks.filter(b => b.attribution).map(b => b.id).sort();
    assert.deepEqual(credited, ['lic-glory-hymn', 'lic-hymn-v2']);
    assert.equal(byId(j, 'lic-hymn-v2').provenance, 'Antiochian Menaion');
    assert.equal(j.attribution?.length, 1, 'ONE notice per document');
    assert.equal(j.attribution[0].jurisdiction, 'antiochian');
    // Nobody else hears it.
    for (const [name, t] of [['base', null], ['oca', 'oca'], ['tyler', 'st-john-damascus-tyler']]) {
      assert.equal(JSON.stringify(await render(t)), JSON.stringify(otherRenders[name]), `${name} render changed`);
    }
  });

  it('INV-3: a store layer fails closed on JURISDICTION_PUBLIC; a local file wins', async () => {
    const baseline = await render(SYNTH);
    assert.equal(byId(baseline, 'lic-hymn-v2').text, base2);
    plant(path.join(store, 'variable-sources'), SYNTH, { entries: [
      replace(SYNTH, 2, TEXT('store replacement'), sha256(base2)),
      add(SYNTH, 0, TEXT('store add')),
    ] });

    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local, JURISDICTION_PROPERS_DIR: store });
    assert.deepEqual(withSynthetic(await render(SYNTH)), [], 'not listed: the store must not apply');
    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: 'antiochian' });
    assert.deepEqual(withSynthetic(await render(SYNTH)), [], 'another jurisdiction listed: the store must not apply');

    setEnv({ PRIVATE_VARIABLE_SOURCES_DIR: local, JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: `oca, ${SYNTH}` });
    const j = await render(SYNTH);
    assert.equal(byId(j, 'lic-hymn-v2').text, TEXT('store replacement'));
    assert.equal(byId(j, 'lic-glory-hymn').text, TEXT('store add'));
    assert.equal(j.attribution, undefined, 'a jurisdiction with no notice on file prints none');

    plant(local, SYNTH, { entries: [replace(SYNTH, 2, TEXT('local replacement'), sha256(base2))] });
    reset();
    const k = await render(SYNTH);
    assert.equal(byId(k, 'lic-hymn-v2').text, TEXT('local replacement'), 'a local file wins over the store');
    assert.deepEqual(withSynthetic(k), ['lic-hymn-v2'], 'the store file is not read when a local one exists');
  });

  it('INV-4: a changed base row detaches its entry; an add never takes an occupied address', async () => {
    const baseline = await render('antiochian');
    plant(local, 'antiochian', { entries: [
      replace('antiochian', 2, TEXT('stale'), sha256(`${base2} (as it read before a re-author)`)),
      add('antiochian', 3, TEXT('occupied')),
    ] });
    reset();
    const j = await render('antiochian');
    assert.deepEqual(withSynthetic(j), []);
    assert.equal(JSON.stringify(j.blocks), JSON.stringify(baseline.blocks));
  });

  it('INV-5: a parish pick wins over its jurisdiction\'s layer', async () => {
    plant(local, 'antiochian', { entries: [replace('antiochian', 2, TEXT('jurisdiction'), sha256(base2))] });
    reset();
    assert.equal(byId(await render('antiochian'), 'lic-hymn-v2').text, TEXT('jurisdiction'), 'the probe can fail');
    assert.equal(byId(await render(PARISH), 'lic-hymn-v2').text, base2, 'the parish picked "base"');

    // The parish's explicit "base" reaches its overlay's rubrics (not compacted as a default)…
    const picked = buildRubrics({}, { menaionTextSource: 'base' });
    assert.deepEqual(picked.menaion, { textSource: 'base' });
    // …while a parish that never picked inherits its jurisdiction's.
    assert.equal(buildRubrics({}, {}).menaion, undefined);
  });

  it('INV-6: a private file is never logged; a bad file leaves the base', async (t) => {
    const secret = 'GL133 SYNTHETIC TEXT THAT MUST NOT BE LOGGED';
    const lines = [];
    for (const m of ['log', 'warn', 'error', 'info']) t.mock.method(console, m, (...a) => { lines.push(a.join(' ')); });
    plant(local, 'antiochian', `{ "entries": [ "${secret}`);
    reset();
    const j = await render('antiochian');
    assert.equal(byId(j, 'lic-hymn-v2').text, base2);
    assert.ok(lines.some(l => /Menaion layer antiochian \(local\): not valid JSON/.test(l)), 'the bad file is reported by name');
    assert.deepEqual(lines.filter(l => l.includes(secret)), [], 'no output quotes the file');
  });
});
