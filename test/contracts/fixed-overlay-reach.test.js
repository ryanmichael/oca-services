/**
 * Feature contract: every base fixed-text file is reachable by a translation
 * overlay, on every route that renders it (GL-085).
 *
 * Until 2026-12-18, server-lib/boot/load-fixed.js registered 9 of the 19
 * fixed-text files with the overlay registry. The Paschal Hours, Midnight
 * Office, Paschal Matins, Passion Gospels, Bridegroom Matins, Lamentations,
 * both Vesperal Liturgies and both Royal Hours were loaded but never
 * registered, and their routes handed the assembler the raw base object, so no
 * overlay (an Antiochian text, a parish pick) could reach them. Two assemblers
 * also read a borrowed file straight off disk: Bridegroom Matins took the
 * Prayer of St Ephrem from presanctified-fixed.json, the Lamentations took the
 * Holy Saturday canon from midnight-office-fixed.json.
 *
 *   INV-1  Every fixed-texts/*-fixed.json is registered at boot under its file
 *          stem, holding that file's content. FALSIFIED BY: deleting one
 *          registerBaseFixed() line in load-fixed.js.
 *   INV-2  A synthetic overlay that overrides ONE leaf of a file reaches the
 *          route that renders it: the overridden text lands in the block that
 *          carried the base text, at the same position in the service, and in
 *          no other block. FALSIFIED BY: handing any route its base object
 *          again (e.g. `assembleRoyalHours(KIND.fixed)`), or restoring either
 *          direct require() in bridegroom-matins.js / lamentations.js.
 *   INV-3  The probe can fail: without the overlay that block renders the base
 *          leaf, which differs from the sentinel.
 *
 * In process (boot + dispatch, as route-pronoun.test.js), so no port is taken.
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { registerInMemoryOverlay, clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));
const { invalidateOverlayRubrics } = require(path.join(ROOT, 'server-lib', 'overlays', 'rubrics'));
const { fixedTextRegistry } = require(path.join(ROOT, 'server-lib', 'overlays', 'registry'));

const OVERLAY = 'test-gl085-fixed-reach';

// [registry service, dotted leaf, route URL (2027: the movable ones fall on
//  their next-year dates), block id that renders the leaf verbatim,
//  other block ids the assembler derives from the same leaf]
const CASES = [
  ['bridegroom-matins',         'monday.kontakion.text',        '/api/bridegroom-matins?date=2027-04-25',  'kontakion'],
  // ephrem-full is the same prayer with its paragraph breaks joined.
  ['presanctified',             'prayer-of-st-ephrem.text',     '/api/bridegroom-matins?date=2027-04-25',  'ephrem', ['ephrem-full']],
  ['passion-gospels',           'kontakion.text',               '/api/passion-gospels?date=2027-04-29',    'kontakion'],
  ['royal-hours',               'hours.first.glory.text',       '/api/royal-hours?date=2027-04-30',        'fi-glory'],
  ['lamentations',              'troparia.nobleJoseph.text',    '/api/lamentations?date=2027-04-30',       'trop-1'],
  ['midnight-office',           'canon.sessionalHymn.text',     '/api/lamentations?date=2027-04-30',       'sess-hymn'],
  ['vesperal-liturgy',          'songOfThreeYouths.text',       '/api/vesperal-liturgy?date=2027-05-01',   'song-3-text'],
  ['midnight-office',           'canon.sessionalHymn.text',     '/api/pascha-collection?date=2027-05-02',  'mo-mo-sess'],
  ['paschal-matins',            'canon.ode1.irmos',             '/api/pascha-collection?date=2027-05-02',  'pm-pm-ode1-irm'],
  ['paschal-hours',             'hypakoe.text',                 '/api/pascha-collection?date=2027-05-02',  'ph-hypakoe'],
  ['paschal-matins',            'canon.ode1.irmos',             '/api/matins?date=2027-05-03',             'pm-ode1-irm'],
  ['paschal-hours',             'hypakoe.text',                 '/api/paschal-hours?date=2027-05-03',      'hypakoe'],
  ['royal-hours-nativity',      'hours.first.theotokion.text',  '/api/royal-hours?date=2027-12-24',        'fi-theot'],
  ['vesperal-liturgy-nativity', 'epistle.text',                 '/api/vesperal-liturgy?date=2027-12-24',   'ep-text'],
  ['great-compline',            'rubrics.basilPrayer',          '/api/vigil?date=2027-12-24',              'gc-p1-prayer-rubric'],
  ['royal-hours-theophany',     'hours.first.theotokion.text',  '/api/royal-hours?date=2027-01-05',        'fi-theot'],
  ['vesperal-liturgy-theophany', 'greatBlessingOfWaters.prayersRubric', '/api/vesperal-liturgy?date=2027-01-05', 'bw-prayers-rubric'],
];

const sentinel = (svc, leaf) => `GL085 SENTINEL ${svc} ${leaf}`;

function setLeaf(obj, dotted, value) {
  const keys = dotted.split('.');
  let node = obj;
  for (const k of keys.slice(0, -1)) node = (node[k] ||= {});
  node[keys.at(-1)] = value;
}
function getLeaf(obj, dotted) {
  return dotted.split('.').reduce((n, k) => (n == null ? n : n[k]), obj);
}

function register() {
  const data = {};
  for (const [svc, leaf] of CASES) setLeaf((data[svc] ||= {}), leaf, sentinel(svc, leaf));
  registerInMemoryOverlay(OVERLAY, {
    manifest: { name: 'GL-085 fixture', kind: 'tradition', extends: [] },
    data,
  });
  invalidateOverlayCascade(OVERLAY);
  invalidateOverlayRubrics(OVERLAY);
}
function unregister() {
  clearInMemoryOverlay(OVERLAY);
  invalidateOverlayCascade(OVERLAY);
  invalidateOverlayRubrics(OVERLAY);
}

describe('fixed-text overlay reach (GL-085)', () => {
  let ctx, dispatch;
  before(() => {
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
    register();   // boot() may reset in-memory overlays: register after it
  });
  after(unregister);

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
  async function blocks(url) {
    const r = await get(url);
    assert.equal(r.status, 200, `${url} -> ${r.status}: ${r.body.slice(0, 200)}`);
    return JSON.parse(r.body).blocks;
  }

  it('INV-1: every fixed-texts/*-fixed.json is registered under its stem', () => {
    const stems = fs.readdirSync(path.join(ROOT, 'fixed-texts'))
      .filter(f => f.endsWith('-fixed.json'))
      .map(f => f.replace(/-fixed\.json$/, ''));
    assert.ok(stems.length >= 19, `expected the 19+ fixed-text files, found ${stems.length}`);
    const missing = stems.filter(s => !fixedTextRegistry[s]);
    assert.deepEqual(missing, [], `fixed-text files no overlay can reach: ${missing.join(', ')}`);
    for (const s of stems) {
      const disk = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixed-texts', `${s}-fixed.json`), 'utf8'));
      assert.deepEqual(fixedTextRegistry[s], disk, `registry '${s}' does not hold ${s}-fixed.json`);
    }
  });

  for (const [svc, leaf, url, id, derived = []] of CASES) {
    it(`INV-2/3: ${svc} ${leaf} reaches ${id} on ${url}`, async () => {
      const want = sentinel(svc, leaf);
      const base = await blocks(url);
      const over = await blocks(`${url}&translation=${OVERLAY}`);

      // INV-3: the probe can fail.
      const baseIdx = base.findIndex(b => b.id === id);
      assert.ok(baseIdx >= 0, `${url}: no block '${id}' in the base render`);
      assert.equal(base[baseIdx].text, getLeaf(fixedTextRegistry[svc], leaf),
        `${url}: base block '${id}' no longer renders ${svc}.${leaf} verbatim; re-point this case`);
      assert.ok(!base.some(b => (b.text || '').includes(want)), `${url}: sentinel present without the overlay`);

      // INV-2: same position, overridden text, nowhere else.
      assert.equal(over.length, base.length, `${url}: the overlay changed the block count`);
      assert.equal(over[baseIdx].id, id, `${url}: block '${id}' moved`);
      assert.equal(over[baseIdx].section, base[baseIdx].section, `${url}: block '${id}' changed section`);
      assert.equal(over[baseIdx].text, want, `${url}: ${svc}.${leaf} did not reach block '${id}'`);
      const elsewhere = over.filter((b, i) => i !== baseIdx && (b.text || '') === want).map(b => b.id);
      assert.deepEqual(elsewhere, derived, `${url}: sentinel landed in [${elsewhere.join(', ')}], expected [${derived.join(', ')}]`);
    });
  }
});
