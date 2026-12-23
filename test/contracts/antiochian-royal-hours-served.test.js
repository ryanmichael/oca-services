'use strict';

/**
 * Contract (GL-087), served: the Antiochian Royal Hours from the private store
 * on /api/royal-hours, and no Divine Liturgy for antiochian on the Friday the
 * Hours move to (the catalog, through GL-148's dayContext jurisdiction). The
 * converter's rules are test/contracts/antiochian-royal-hours.test.js. Every
 * hymn is synthetic (test/fixtures/antiochian/royal-hours-files.js).
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const { toPropers } = require('../../scripts/antiochian-convert');
const { englishNativity } = require('../fixtures/antiochian/royal-hours-files');

const PORT = offsetPort(3209); // distinct: enforced by test/contracts/port-ledger.test.js
const nat = (opts) => toPropers(englishNativity(), '1 Nativity Royal Hours BOTH.rtf', opts);
/** Section names in render order, consecutive runs collapsed. */
const sectionRuns = (bs) => bs.reduce((a, b) => (a[a.length - 1] === b.section ? a : [...a, b.section]), []);

// ── The served render and the day list ───────────────────────────────────────

let server, store;
function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json });
      });
    }).on('error', reject);
  });
}

describe('Antiochian Royal Hours: served (GL-087)', () => {
  const MOVED = '2028-12-22';   // Friday: the Nativity Eve is a Sunday
  before(async () => {
    store = fs.mkdtempSync(path.join(os.tmpdir(), 'gl087-'));
    const dir = path.join(store, 'antiochian', 'royal-hours');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${MOVED}.json`), JSON.stringify(nat({ year: 2028 })));
    server = spawn('node', ['server.js'], {
      cwd: ROOT, stdio: 'pipe',
      env: { ...process.env, PORT: String(PORT), JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: 'antiochian' },
    });
    const start = Date.now();
    while (Date.now() - start < 30000) {
      try { if ((await get('/healthz')).status === 200) return; } catch (_) {}
      await new Promise(r => setTimeout(r, 300));
    }
    throw new Error('server did not start');
  });
  after(() => {
    if (server) server.kill();
    if (store) fs.rmSync(store, { recursive: true, force: true });
  });

  it('RH-10: no Divine Liturgy for antiochian on the Friday the Hours move to; the base and Tyler list theirs', async () => {
    const day = async (date, tr = '') => (await get(`/api/days?from=${date}&to=${date}${tr}`)).json[0].services;
    for (const date of ['2022-12-23', MOVED, '2025-01-03', '2030-01-04']) {
      const ant = await day(date, '&translation=antiochian');
      assert.deepEqual([ant.royalHours, ant.liturgy], [true, false], `antiochian ${date}`);
      for (const tr of ['', '&translation=st-john-damascus-tyler']) {
        const s = await day(date, tr);
        assert.deepEqual([s.royalHours, s.liturgy], [true, true], `${tr || 'base'} ${date}: unchanged`);
      }
    }
    // A Friday that is the Eve keeps its Vesperal Liturgy; an ordinary Friday its Liturgy.
    for (const tr of ['&translation=antiochian', '', '&translation=st-john-damascus-tyler']) {
      const eve = await day('2027-12-24', tr);
      assert.deepEqual([eve.royalHours, eve.vesperalLiturgy, eve.liturgy], [true, true, false], `${tr || 'base'}: the Friday Eve`);
    }
    assert.equal((await day('2028-12-15', '&translation=antiochian')).liturgy, true);
  });

  it('RH-11: /api/royal-hours serves the store file for antiochian only, in the consecutive form with the Forefeast apolytikion', async () => {
    const ant = (await get(`/api/royal-hours?date=${MOVED}&translation=antiochian`)).json;
    assert.equal(ant.jurisdictionPropers.status, 'store');
    const bs = ant.blocks;
    assert.equal(bs.find(b => b.id === 'j-fi-apolytikion').text, 'synthetic forefeast apolytikion 0');
    assert.equal(sectionRuns(bs).filter(s => s === 'Dismissal').length, 1, 'one dismissal');
    assert.equal(bs.filter(b => b.section === 'Dismissal').length, 5, 'the five printed lines');
    assert.equal(bs.at(-1).section, 'Dismissal');
    assert.equal(bs.filter(b => /^Blessed is our God/.test(b.text || '')).length, 1);
    assert.ok(!bs.some(b => /Saint N\./.test(b.text || '')), 'no parish named: the patron clause is removed');
    assert.ok(ant.attribution, 'the rights notice');
    for (const tr of ['', '&translation=st-john-damascus-tyler']) {
      const r = (await get(`/api/royal-hours?date=${MOVED}${tr}`)).json;
      assert.ok(!r.blocks.some(b => b.source === 'antiochian-propers'), `${tr || 'base'}: no Antiochian text`);
      assert.ok(r.blocks.some(b => b.id === 'op-blessing'), `${tr || 'base'}: the base render`);
    }
  });
});
