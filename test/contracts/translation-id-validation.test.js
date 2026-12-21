/**
 * Contract: an unknown ?translation= renders base and touches nothing (GL-139)
 *
 * `resolveTranslation` (server-lib/overlays/provenance.js) is the one place a
 * request's translation id enters. An id that names no overlay (no directory
 * under fixed-texts/translations/ or variable-sources/translations/, no
 * in-memory parish) counts as absent: the request renders base, as if the
 * parameter were not there.
 *
 *   INV-1  1,000 unique random ids across /api/service, /api/liturgy and
 *          /service leave every per-translation cache (server-lib/_shared/
 *          cache-registry.js) at its size, and each response equals the base
 *          render byte for byte.
 *          FALSIFIED BY: resolveTranslation returning the raw query value.
 *   INV-2  `..`, `../..` and their URL-encoded forms render base and open no
 *          file outside the two translations directories (every fs read is
 *          recorded while they are served).
 *          FALSIFIED BY: same.
 *   INV-3  Known ids still resolve: every committed overlay, a variable-source
 *          only stack, a hidden `_` fixture, and an in-memory parish
 *          registered AFTER boot. Case variants of a real id do not.
 *          FALSIFIED BY: an allow-list frozen at boot (the late parish fails),
 *          a stat-based check on a case-insensitive filesystem (OCA passes).
 *
 * In process (boot + dispatch, as private-variable-root.test.js), no port.
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const req = (...p) => require(path.join(ROOT, ...p));
const { cacheSizes } = req('server-lib', '_shared', 'cache-registry');
const { resolveTranslation } = req('server-lib', 'overlays', 'provenance');
const { listAvailableTranslations } = req('server-lib', 'overlays', 'manifest');
const { registerInMemoryOverlay, clearInMemoryOverlay } = req('server-lib', 'overlays', 'in-memory');

// One date per endpoint; vespers-shift and liturgy both exercise the
// Octoechos, Triodion and variable-source merges (2027-03-13 is a Lenten
// Saturday evening: tone dogmatikon + Triodion).
const URLS = [
  '/api/service?service=vespers&date=2027-03-13&format=json',
  '/api/liturgy?date=2027-03-14&format=json',
  '/service?service=vespers&date=2027-03-13',
];
const N = 1000;

const FIXED_TR = path.join(ROOT, 'fixed-texts', 'translations') + path.sep;
const VAR_TR   = path.join(ROOT, 'variable-sources', 'translations') + path.sep;

describe('translation id validation (GL-139)', () => {
  let ctx, dispatch, savedEnv;

  before(() => {
    savedEnv = process.env.LITURGY_TRANSLATION;
    delete process.env.LITURGY_TRANSLATION;
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
  });
  after(() => {
    if (savedEnv === undefined) delete process.env.LITURGY_TRANSLATION;
    else process.env.LITURGY_TRANSLATION = savedEnv;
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
  const withT = (url, raw) => `${url}&translation=${raw}`;
  // /service's og:url echoes the request's own URL, every parameter included
  // (escaped; `&foo=bar` shows up the same way). That is the share link for
  // the URL asked for, not a translation effect, so it is the one tag left
  // out of the byte comparison.
  const body = (r) => r.body.replace(/<meta property="og:url" content="[^"]*" \/>/, '<og:url/>');

  it('INV-1: 1,000 unknown ids leave every cache at its size and render base', async () => {
    const base = {};
    for (const u of URLS) {
      const r = await get(u);
      assert.equal(r.status, 200, `${u} -> ${r.status}`);
      base[u] = body(r);
      // Warm the base path a second time so lazy base-only entries are in
      // before the snapshot.
      assert.equal(body(await get(u)), base[u], `${u}: base render is not deterministic`);
    }
    const sizesBefore = cacheSizes();
    assert.ok(Object.keys(sizesBefore).length >= 8, `expected the per-translation caches registered, got ${Object.keys(sizesBefore)}`);

    const differs = [];
    for (let i = 0; i < N; i++) {
      const id = `gl139-${crypto.randomBytes(6).toString('hex')}-${i}`;
      const u = URLS[i % URLS.length];
      const r = await get(withT(u, id));
      assert.equal(r.status, 200, `${id} on ${u} -> ${r.status}`);
      if (body(r) !== base[u]) differs.push(`${id} on ${u}`);
    }
    // Caches first, so a falsification shows this check biting on its own.
    assert.deepEqual(cacheSizes(), sizesBefore, 'unknown ids grew a per-translation cache');
    assert.deepEqual(differs.slice(0, 3), [], `${differs.length}/${N} responses differ from the base render`);
  });

  it('INV-2: ../.. and encoded variants render base and read no file outside the translations dirs', async () => {
    const traversals = ['..', '../..', '..%2F..', '..%2f..%2f..', '%2E%2E%2F%2E%2E', '..%5C..', '%2e%2e',
                        '../../fixed-texts', '..%2F..%2F..%2Fetc', 'oca%2F..%2F..', 'oca/../oca', '.'];
    const base = {};
    for (const u of URLS) base[u] = body(await get(u));

    const reads = [];
    const wrap = (name) => {
      const orig = fs[name];
      fs[name] = function (p, ...rest) {
        if (typeof p === 'string' || p instanceof URL || Buffer.isBuffer(p)) reads.push(String(p));
        return orig.call(this, p, ...rest);
      };
      return () => { fs[name] = orig; };
    };
    const restores = ['readFileSync', 'existsSync', 'statSync', 'readdirSync'].map(wrap);
    const sizesBefore = cacheSizes();
    const differs = [];
    try {
      for (const t of traversals) {
        for (const u of URLS) {
          const r = await get(withT(u, t));
          assert.equal(r.status, 200, `${t} on ${u} -> ${r.status}`);
          if (body(r) !== base[u]) differs.push(`${t} on ${u}`);
        }
      }
    } finally {
      restores.forEach(f => f());
    }
    // Anything read under a translations root must stay inside it, and no
    // path may carry a `..` segment that a request supplied.
    const escaped = reads.filter(p => /(^|[\\/])\.\.([\\/]|$)/.test(p));
    assert.deepEqual(escaped, [], `a request id reached the filesystem as a path segment: ${escaped.slice(0, 5).join(', ')}`);
    const underRoots = reads.filter(p => p.startsWith(FIXED_TR) || p.startsWith(VAR_TR));
    for (const p of underRoots) {
      assert.ok(path.resolve(p).startsWith(FIXED_TR) || path.resolve(p).startsWith(VAR_TR), `${p} resolves outside its root`);
    }
    assert.deepEqual(cacheSizes(), sizesBefore, 'traversal ids grew a per-translation cache');
    assert.deepEqual(differs.slice(0, 3), [], `${differs.length} traversal responses differ from the base render`);
  });

  it('INV-3: known ids still resolve; case variants and late unknowns do not', () => {
    for (const id of listAvailableTranslations()) {
      assert.equal(resolveTranslation({ translation: id }), id, `committed overlay ${id} must resolve`);
    }
    // Variable-source-only stack, and a hidden fixture (smoke tests plant
    // `_test-*` overlays and request them by ?translation=).
    assert.equal(resolveTranslation({ translation: 'st-john-damascus-tyler' }), 'st-john-damascus-tyler');
    assert.equal(resolveTranslation({ translation: '_test-diff' }), '_test-diff');
    // A parish registered at runtime, after boot.
    const late = `gl139-late-${crypto.randomBytes(4).toString('hex')}`;
    assert.equal(resolveTranslation({ translation: late }), null, 'unregistered parish must not resolve');
    registerInMemoryOverlay(late, { manifest: { name: 'late', kind: 'parish', extends: ['oca'] }, data: {} });
    try {
      assert.equal(resolveTranslation({ translation: late }), late, 'a parish registered after boot must resolve');
    } finally {
      clearInMemoryOverlay(late);
    }
    // Case variants name no overlay, even where the filesystem would open them.
    assert.equal(resolveTranslation({ translation: 'OCA' }), null);
    assert.equal(resolveTranslation({ translation: 'Antiochian' }), null);
    // Unknown query value falls back to the env var, as if absent.
    process.env.LITURGY_TRANSLATION = 'oca';
    try {
      assert.equal(resolveTranslation({ translation: 'nope' }), 'oca');
      process.env.LITURGY_TRANSLATION = '../..';
      assert.equal(resolveTranslation({}), null, 'an unknown env value is no translation too');
    } finally {
      delete process.env.LITURGY_TRANSLATION;
    }
  });
});
