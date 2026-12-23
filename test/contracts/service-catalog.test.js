/**
 * Contract: the searchable service catalog (server-lib/search/service-catalog.js)
 *
 * The catalog is the single source of truth for "which services exist and
 * when are they served" — /api/days reads it for the week list and
 * /api/search reads it to answer "is there a Presanctified / a Panikhida?".
 * These tests pin that the two views cannot drift apart and that search
 * answers land on real dates.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { SERVICE_CATALOG, matches } = require('../../server-lib/search/service-catalog');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3130);  // unique across the suite — enforced by test/contracts/port-ledger.test.js

const get = (p) => new Promise((resolve, reject) => {
  http.get(`http://localhost:${PORT}${p}`, (res) => {
    let data = '';
    res.on('data', c => { data += c; });
    res.on('end', () => { let json = null; try { json = JSON.parse(data); } catch (_) {} resolve({ status: res.statusCode, json }); });
  }).on('error', reject);
});

describe('service catalog', () => {
  it('INV-1: every entry is well-formed and keys are unique', () => {
    const keys = new Set();
    for (const s of SERVICE_CATALOG) {
      assert.ok(!keys.has(s.key), `duplicate key ${s.key}`); keys.add(s.key);
      assert.ok(s.name && s.description && Array.isArray(s.keywords) && s.keywords.length, s.key);
      assert.ok(['date', 'form'].includes(s.kind), s.key);
      if (s.kind === 'date') assert.equal(typeof s.isServed, 'function', `${s.key} needs isServed`);
      if (s.kind === 'form') assert.ok(s.form, `${s.key} needs a form id`);
      // GL-148: an entry limited to some jurisdictions, and the order services.
      if ('jurisdictions' in s) {
        assert.ok(Array.isArray(s.jurisdictions) && s.jurisdictions.length
          && s.jurisdictions.every(j => /^[a-z-]+$/.test(j)), `${s.key}: jurisdictions must be a non-empty list of ids`);
      }
      if ('order' in s) {
        assert.equal(s.order, true, `${s.key}: order is true or absent`);
        assert.equal(s.kind, 'date', `${s.key}: an order service opens on a date`);
        assert.ok(!s.propers, `${s.key}: an order service has no propers (its file is the jurisdiction's text)`);
        assert.match(s.key, /^[A-Za-z][A-Za-z0-9-]*$/, `${s.key}: the key names its order directory and route`);
      }
    }
  });

  it('INV-2: matching — name, keyword, multi-word prefix; not a saint name', () => {
    const pk = SERVICE_CATALOG.find(s => s.key === 'panikhida');
    for (const q of ['memorial', 'Panikhida', 'pannik', 'requiem', 'memory eternal', 'departed', 'forty days']) {
      assert.ok(matches(pk, q), `panikhida should match "${q}"`);
    }
    const pre = SERVICE_CATALOG.find(s => s.key === 'presanctified');
    assert.ok(matches(pre, 'presanct'));
    assert.ok(matches(pre, 'pres lit'), 'multi-word prefix');
    for (const s of SERVICE_CATALOG) {
      assert.ok(!matches(s, 'nicholas'), `${s.key} must not match a saint name`);
      assert.ok(!matches(s, 'x'), 'single char never matches');
    }
  });

  it('INV-6: each suggestion button on the search page sits under the right heading', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const queries = (id) => {
      const start = html.indexOf(`id="${id}"`);
      assert.notEqual(start, -1, `#${id} missing`);
      const rest = html.slice(start);
      const end = rest.search(/<!--|id="(?!hint-)[a-z-]+"/);
      return [...rest.slice(0, end).matchAll(/data-query="([^"]+)"/g)].map(m => m[1]);
    };
    const services = queries('hint-services');
    const saints = queries('hint-saints');
    assert.ok(services.length && saints.length, 'both groups have buttons');
    // A special service is one off the ordinary cycle, and every button must find one.
    const ordinary = new Set(['greatVespers', 'dailyVespers', 'allNightVigil', 'matins', 'liturgy', 'typika']);
    for (const q of services) {
      const hits = SERVICE_CATALOG.filter(s => s.searchable !== false && matches(s, q));
      assert.ok(hits.length, `"${q}" finds no service`);
      assert.deepEqual(hits.filter(s => ordinary.has(s.key)).map(s => s.key), [], `"${q}" finds an ordinary service`);
    }
    for (const q of ['Baptism', 'Memorial']) assert.ok(services.includes(q), `${q} has no date, so it must be offered here`);
  });

  describe('over HTTP', () => {
    let proc;
    before(async () => {
      proc = spawn('node', ['server.js', '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
      const t0 = Date.now();
      while (Date.now() - t0 < 20000) {
        try { await get('/healthz'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
      }
      throw new Error('server did not start');
    });
    after(() => proc?.kill());

    // For the base (OCA) and for antiochian: an entry limited to some
    // jurisdictions (GL-148) is listed for those only.
    for (const [jur, qs] of [['oca', ''], ['antiochian', '&translation=antiochian']]) {
      it(`INV-3 (${jur}): /api/days emits exactly the catalog's date-kind services for it (minus inDays:false)`, async () => {
        const expected = SERVICE_CATALOG.filter(s => s.kind === 'date' && s.inDays !== false
          && (!s.jurisdictions || s.jurisdictions.includes(jur))).map(s => s.key).sort();
        const { json } = await get(`/api/days?from=2026-09-19&to=2026-09-19${qs}`);
        assert.deepEqual(Object.keys(json[0].services).sort(), expected);
        assert.equal(json[0].services.greatVespers, true, '2026-09-19 is a Saturday');
        // The probe can fail: the two lists differ by the antiochian-only entries.
        assert.equal(expected.includes('greatCompline'), jur === 'antiochian');
      });
    }

    it('INV-4: search answers with the next real date — Presanctified lands on a Lenten Wed/Fri', async () => {
      const { json } = await get('/api/search?q=presanctified');
      const hit = json.services.find(s => s.key === 'presanctified');
      assert.ok(hit && hit.nextDate, 'presanctified hit with a nextDate');
      assert.match(hit.nextDate, /^\d{4}-\d{2}-\d{2}$/);
      const dow = new Date(hit.nextDate + 'T12:00:00Z').getUTCDay();
      assert.ok(dow === 3 || dow === 5, `Presanctified on Wed/Fri, got dow=${dow}`);
      // and that date's own /api/days row agrees — the two views share one predicate
      const days = await get(`/api/days?from=${hit.nextDate}&to=${hit.nextDate}`);
      assert.equal(days.json[0].services.presanctified, true);
      // and no earlier date in the scan window is served (it really is the NEXT one)
      const today = new Date().toISOString().slice(0, 10);
      const span  = await get(`/api/days?from=${today}&to=${hit.nextDate}`);
      const earlier = span.json.filter(d => d.date < hit.nextDate && d.services.presanctified);
      assert.deepEqual(earlier.map(d => d.date), []);
    });

    it('INV-5: a form service comes back as kind=form with no date; a saint query yields no services', async () => {
      const m = await get('/api/search?q=memorial');
      const pk = m.json.services.find(s => s.key === 'panikhida');
      assert.deepEqual({ kind: pk.kind, form: pk.form, nextDate: pk.nextDate }, { kind: 'form', form: 'panikhida', nextDate: undefined });
      const n = await get('/api/search?q=nicholas');
      assert.equal(n.json.services.length, 0);
      assert.ok(n.json.saints.length > 0);
    });
  });
});
