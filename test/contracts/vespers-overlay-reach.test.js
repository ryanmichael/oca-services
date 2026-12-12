'use strict';

/**
 * Feature contract: a parish's Vespers fixed-text picks reach EVERY service
 * that borrows the Vespers fixed texts — not only /api/service and the Vigil.
 *
 * Found 2026-12-09: Tyler picked "O Gladsome Light" (variant
 * gladsome-light/o-gladsome-light). Daily/Great Vespers and the Vigil sang it;
 * the Presanctified Liturgy, Kneeling Vespers and the Vesperal Liturgy still
 * rendered the base "Gladsome Light", because their routes handed the
 * assembler the raw base vespers-fixed.json instead of
 * getOverlayFixed('vespers', translation). A base edit reached them; a parish
 * pick silently did not.
 *
 *   INV-1  For each borrowing service, Tyler's Gladsome Light is the SAME text
 *          /api/service renders for Tyler — read from the render, not
 *          hard-coded, so re-picking cannot stale this test.
 *   INV-2  The unparished render of each borrowing service still equals the
 *          unparished /api/service text (the base is untouched).
 *   INV-3  The probe can fail: Tyler's text differs from the base. If Tyler
 *          ever drops the pick, INV-1 would pass vacuously — this says so.
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3162);  // unique across the suite — enforced by test/contracts/port-ledger.test.js
const TYLER = 'translation=st-john-damascus-tyler';
let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, json });
      });
    }).on('error', reject);
  });
}

async function gladsome(urlPath) {
  const r = await get(urlPath);
  assert.equal(r.status, 200, `${urlPath} -> ${r.status}`);
  const hits = r.json.blocks.filter((b) => b.id === 'gladsome-light');
  assert.equal(hits.length, 1, `${urlPath}: expected exactly one gladsome-light block, got ${hits.length}`);
  assert.equal(hits[0].section, 'Gladsome Light', `${urlPath}: gladsome-light block is in section "${hits[0].section}"`);
  return hits[0].text;
}

// Each service that assembles Gladsome Light from the Vespers fixed texts,
// on a date it is served.
const BORROWERS = [
  ['Presanctified Liturgy', '/api/presanctified?date=2027-03-17'],
  ['Kneeling Vespers',      '/api/kneeling-vespers?date=2027-06-20'],
  ['Vesperal Liturgy',      '/api/vesperal-liturgy?date=2027-05-01'],
];
const REFERENCE = '/api/service?date=2026-12-09';

before(async () => {
  serverProcess = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try { await get('/'); return; } catch (_) { await new Promise((r) => setTimeout(r, 300)); }
  }
  throw new Error('server did not start');
});
after(() => { if (serverProcess) serverProcess.kill(); });

describe('Vespers fixed-text picks reach the services that borrow them', () => {
  it('INV-3 the probe can fail: Tyler\'s Gladsome Light differs from the base', async () => {
    const tyler = await gladsome(`${REFERENCE}&${TYLER}`);
    const base  = await gladsome(REFERENCE);
    assert.notEqual(tyler, base,
      'Tyler renders the base Gladsome Light at Vespers — INV-1 below would pass vacuously. ' +
      'Point this test at another Vespers fixed-text pick Tyler still has.');
  });

  for (const [name, url] of BORROWERS) {
    it(`INV-1 ${name}: Tyler hears the same Gladsome Light as at Vespers`, async () => {
      assert.equal(await gladsome(`${url}&${TYLER}`), await gladsome(`${REFERENCE}&${TYLER}`));
    });
    it(`INV-2 ${name}: the unparished render keeps the base`, async () => {
      assert.equal(await gladsome(url), await gladsome(REFERENCE));
    });
  }
});
