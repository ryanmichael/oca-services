/**
 * Feature contract: every service route renders in the chosen parish's
 * register when the request names none.
 *
 * Found 2026-12-13 (texts-picker lane B): once the client stopped sending
 * `pronoun=` until the visitor chooses one (INV-20), 15 routes still read
 * `q.pronoun` inline and fell back to 'tt'. A You/Your parish got Thee/Thy at a
 * Panikhida, a Baptism, the Typika, the Presanctified Liturgy… The Liturgy,
 * Vespers, Vigil and Matins already used resolvePronoun().
 *
 *   INV-1  No route reads `q.pronoun` itself: the register goes through
 *          routePronoun() / resolvePronoun(), the one place that knows the
 *          parish default. FALSIFIED BY: restoring the inline read in
 *          api-panikhida.js (this test names the file).
 *   INV-2  routePronoun(): explicit ?pronoun wins; else the parish's
 *          defaultPronoun through its extends chain; else 'tt'.
 *   INV-3  End to end, in process: a fixture parish at `yy` gets the SAME
 *          Panikhida and Baptism with no pronoun= as with pronoun=yy, and a
 *          DIFFERENT one from pronoun=tt (the probe can fail).
 *          FALSIFIED BY: the inline read in either route.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const ROUTES = path.join(ROOT, 'server-lib', 'routes');
const { registerInMemoryOverlay, clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
const { invalidateOverlayRubrics } = require(path.join(ROOT, 'server-lib', 'overlays', 'rubrics'));
const { routePronoun } = require(path.join(ROOT, 'server-lib', 'overlays', 'route-pronoun'));

const YY = 'test-route-pronoun-yy';
const TT = 'test-route-pronoun-tt';

function register() {
  registerInMemoryOverlay(YY, {
    manifest: { name: 'Fixture YY', kind: 'parish', jurisdiction: 'oca', extends: ['oca'], rubrics: { defaultPronoun: 'yy' } },
    data: {},
  });
  registerInMemoryOverlay(TT, {
    manifest: { name: 'Fixture TT', kind: 'parish', jurisdiction: 'oca', extends: ['oca'], rubrics: {} },
    data: {},
  });
  invalidateOverlayRubrics(YY); invalidateOverlayRubrics(TT);
}
function unregister() {
  clearInMemoryOverlay(YY); clearInMemoryOverlay(TT);
  invalidateOverlayRubrics(YY); invalidateOverlayRubrics(TT);
}

describe('route pronoun: the parish register reaches every route', () => {
  before(register);
  after(unregister);

  it('INV-1: no route reads q.pronoun itself', () => {
    const offenders = fs.readdirSync(ROUTES)
      .filter(f => f.endsWith('.js'))
      .filter(f => /\bq\.pronoun\b/.test(fs.readFileSync(path.join(ROUTES, f), 'utf8')));
    assert.deepEqual(offenders, [], `these routes read q.pronoun instead of routePronoun(q): ${offenders.join(', ')}`);
  });

  it('INV-1 (detector): the scan finds an inline read when one exists', () => {
    const inline = "const pronoun = (['tt','yy'].includes(q.pronoun) ? q.pronoun : 'tt');";
    assert.ok(/\bq\.pronoun\b/.test(inline), 'the INV-1 regex no longer matches the inline form');
  });

  it('INV-2: explicit wins, then the parish default, then tt', () => {
    assert.equal(routePronoun({ translation: YY }), 'yy', 'a yy parish without pronoun= must read yy');
    assert.equal(routePronoun({ translation: YY, pronoun: 'tt' }), 'tt', 'an explicit pronoun must win');
    assert.equal(routePronoun({ translation: TT }), 'tt');
    assert.equal(routePronoun({ translation: TT, pronoun: 'yy' }), 'yy');
    assert.equal(routePronoun({}), 'tt');
    assert.equal(routePronoun({ pronoun: 'bogus' }), 'tt');
  });

  describe('INV-3: in process, through the dispatcher', () => {
    let ctx, dispatch;
    before(() => {
      const lib = require(path.join(ROOT, 'server-lib'));
      dispatch = lib.dispatch;
      ctx = lib.boot();
      register();   // boot() may reset in-memory overlays: register again after it
    });

    function get(url) {
      return new Promise((resolve, reject) => {
        let status = 0; const headers = {};
        const res = {
          setHeader(k, v) { headers[k.toLowerCase()] = v; },
          getHeader(k) { return headers[k.toLowerCase()]; },
          writeHead(s, h) { status = s; Object.assign(headers, h || {}); },
          write() {},
          on() {}, once() {},   // the request logger listens for 'finish'
          end(body) { resolve({ status, body: String(body ?? '') }); },
        };
        try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
      });
    }

    for (const route of ['/api/panikhida', '/api/baptism']) {
      it(`${route}: a yy parish renders yy with no pronoun=`, async () => {
        const none = await get(`${route}?translation=${YY}`);
        const yy   = await get(`${route}?translation=${YY}&pronoun=yy`);
        const tt   = await get(`${route}?translation=${YY}&pronoun=tt`);
        assert.equal(none.status, 200, none.body.slice(0, 200));
        const blocks = r => JSON.stringify(JSON.parse(r.body).blocks);
        assert.notEqual(blocks(yy), blocks(tt), `${route}: yy and tt render the same text, so this probe cannot fail`);
        assert.equal(blocks(none), blocks(yy), `${route}: with no pronoun= a yy parish got Thee/Thy`);
      });
    }
  });
});
