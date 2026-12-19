/**
 * Feature contract: a translation/parish overlay's Matins keys reach Matins.
 *
 * Found 2026-12-18 (GL-079, Antiochian code survey). `matins` is a registered
 * base in the overlay cascade (server-lib/boot/load-fixed.js), and the Passion
 * Gospels route already resolved it, but /api/matins and /api/vigil handed the
 * BASE matinsFixed to assembleMatins. Any overlay key under matins-fixed (the
 * Six Psalms, the Polyeleos, the Gospel versicles…) was silently dropped, for
 * the OCA overlays as much as for an Antiochian one.
 *
 *   INV-1  /api/matins: a synthetic overlay that changes ONE matins-fixed key
 *          (sixPsalms.intro) renders that text in the `6ps-intro` block, and
 *          every other block is identical to a control overlay with the same
 *          manifest and no Matins data. Position, not label: the sentinel
 *          must sit at the control's `6ps-intro` index and nowhere else.
 *   INV-2  /api/vigil: the same, for the Matins half (`mt-6ps-intro`); the
 *          Vespers half is untouched.
 *   FALSIFIED BY: passing `matinsFixed` instead of the resolved overlay in
 *          either route (each INV names its route).
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { registerInMemoryOverlay, clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
const { invalidateOverlayRubrics } = require(path.join(ROOT, 'server-lib', 'overlays', 'rubrics'));
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));

const WITH    = 'test-matins-overlay-with';
const CONTROL = 'test-matins-overlay-control';
const SENTINEL = 'GL079 SENTINEL: the overlay Six Psalms intro.';

// A Sunday Matins, and an appointed vigil eve (Theophany, 2027-01-05 → 01-06).
const MATINS_DATE = '2027-01-10';
const VIGIL_DATE  = '2027-01-05';

function register() {
  const manifest = { name: 'Fixture', kind: 'parish', jurisdiction: 'oca', extends: ['oca'], rubrics: {} };
  registerInMemoryOverlay(WITH,    { manifest, data: { matins: { sixPsalms: { intro: SENTINEL } } } });
  registerInMemoryOverlay(CONTROL, { manifest, data: {} });
  for (const id of [WITH, CONTROL]) { invalidateOverlayRubrics(id); invalidateOverlayCascade(id); }
}
function unregister() {
  for (const id of [WITH, CONTROL]) {
    clearInMemoryOverlay(id); invalidateOverlayRubrics(id); invalidateOverlayCascade(id);
  }
}

describe('Matins overlay cascade (GL-079)', () => {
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
      let status = 0; const headers = {};
      const res = {
        setHeader(k, v) { headers[k.toLowerCase()] = v; },
        getHeader(k) { return headers[k.toLowerCase()]; },
        writeHead(s, h) { status = s; Object.assign(headers, h || {}); },
        write() {},
        on() {}, once() {},
        end(body) { resolve({ status, body: String(body ?? '') }); },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }

  async function blocks(route, date, translation) {
    const r = await get(`${route}?date=${date}&translation=${translation}`);
    assert.equal(r.status, 200, `${route} ${date} ${translation}: ${r.body.slice(0, 200)}`);
    return JSON.parse(r.body).blocks;
  }

  async function assertOnlySlotChanged(route, date, slotId) {
    const control = await blocks(route, date, CONTROL);
    const withOv  = await blocks(route, date, WITH);

    const slot = control.findIndex(b => b.id === slotId);
    assert.ok(slot >= 0, `${route}: control render has no ${slotId} block, so this probe cannot fail`);
    assert.notEqual(control[slot].text, SENTINEL, 'precondition: the control must not already carry the sentinel');

    const hits = withOv.map((b, i) => (String(b.text || '').includes(SENTINEL) ? i : -1)).filter(i => i >= 0);
    assert.deepEqual(hits, [slot],
      `${route}: the overlay's sixPsalms.intro must render exactly once, at ${slotId} (index ${slot}); ` +
      `found at [${hits.join(', ')}]. Empty = the route passed the BASE matinsFixed (GL-079).`);
    assert.equal(withOv[slot].id, slotId);

    // Everything else is the control, block for block.
    assert.equal(withOv.length, control.length, `${route}: the overlay changed the block count`);
    const strip = (arr) => arr.map((b, i) => (i === slot ? null : b));
    assert.deepEqual(strip(withOv), strip(control), `${route}: the overlay changed blocks other than ${slotId}`);
  }

  it('INV-1: /api/matins renders the overlay key in the 6ps-intro slot', async () => {
    await assertOnlySlotChanged('/api/matins', MATINS_DATE, '6ps-intro');
  });

  it('INV-2: /api/vigil renders the overlay key in the Matins half (mt-6ps-intro)', async () => {
    await assertOnlySlotChanged('/api/vigil', VIGIL_DATE, 'mt-6ps-intro');
  });
});
