/**
 * Feature contract: 12-31 evening (Vespers of 01-01) sings Lord I Call in the
 * book's order, with its Glory and its Now-and-ever
 *
 * reference/scrape/2024-01-01.docx (OCA service texts), Lord I Call, Tone 8:
 *   V.8 Circumcision 1      V.7 (Repeat) Circumcision 1
 *   V.6 Circumcision 2      V.5 (Repeat) Circumcision 2
 *   V.4 St. Basil 1         V.3 (Repeat) St. Basil 1
 *   V.2 St. Basil 2         V.1 St. Basil 3
 *   Glory… St. Basil, by Anatolius, Tone 8 ("Thou didst become a lover of wisdom")
 *   Now and ever… Circumcision, Tone 8 (= Circumcision 1)
 *
 * Until 2026-12-14 the Now-and-ever was stored as numbered sticheron 6 and no
 * Glory row existed, so the eight stichoi ran C1 C1 C2 C2 B1 B2 B3 C1 and the
 * section ended with no Glory and no Now (audit D20, filed as a co-celebration
 * pattern gap). Fixed by migration 2026-12-14-jan01-lic-glory-now.sql and the
 * "01-01" entry in variable-sources/lic-repeat-patterns.json.
 *
 * Asserts the POSITION: the block after verse N is sticheron X, by text. The
 * expected texts are incipits from the docx, not from the DB, so a DB that
 * agrees with itself cannot pass.
 *
 * FALSIFIED BY (2026-12-14): the pre-migration DB (INV-1 fails at stichos 3
 * and 1; INV-2 fails, no Glory); the pattern set to [1,2,3,4,5,1,2,3] (INV-1).
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3198);
let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, body: data, json });
      });
    }).on('error', reject);
  });
}

async function waitForServer(maxMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { await get('/'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
  }
  throw new Error(`Server did not start within ${maxMs}ms`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe',
  });
  serverProcess.stderr.on('data', (d) => {
    const msg = d.toString();
    if (msg.includes('Error') && !msg.includes('EADDRINUSE')) console.error('[server stderr]', msg);
  });
  await waitForServer();
});
after(() => { if (serverProcess) serverProcess.kill(); });

// Incipits, base (OCA) and Tyler. Tyler's Circumcision stichera are the OCA
// rows (the Raphaela layer pairs none of them); St. Basil's are Raphaela's.
const BASE = {
  C1: /^The Savior was willing to be wrapped/,
  C2: /^The God of all goodness did not disdain/,
  B1: /^Thy very name means/,
  B2: /^Robed in the vestments of a bishop/,
  B3: /^Thou dost dwell with the hosts of heaven/,
  GLORY: /^Thou didst become a lover of wisdom, O righteous Father/,
};
const TYLER = {
  C1: BASE.C1, C2: BASE.C2,
  B1: /^Your very name means/,
  B2: /^Robed in the vestments of bishop/,
  B3: /^You dwell with the hosts of heaven/,
  GLORY: /^You became a Lover of wisdom, righteous Father/,
};
const ORDER = ['C1', 'C1', 'C2', 'C2', 'B1', 'B1', 'B2', 'B3'];   // stichos 8 → 1
const STACKS = [['base', '', BASE], ['Tyler', '&translation=st-john-damascus-tyler', TYLER]];

async function lic(q) {
  const { json } = await get(`/api/service?date=2026-12-31${q}`);
  assert.ok(json?.blocks, `no blocks for 2026-12-31${q}`);
  return json.blocks.filter(b => b.section === 'Lord, I Have Cried');
}

describe('12-31 evening: Lord I Call for the Circumcision + St. Basil', () => {
  it('INV-1: stichoi 8→1 carry C1 C1 C2 C2 B1 B1 B2 B3', async () => {
    for (const [name, q, T] of STACKS) {
      const sec = await lic(q);
      ORDER.forEach((key, i) => {
        const stichos = 8 - i;
        const b = sec.find(x => x.id === `lic-hymn-v${stichos}`);
        assert.ok(b, `${name}: no sticheron at stichos ${stichos}`);
        assert.match(String(b.text || '').trim(), T[key],
          `${name}: stichos ${stichos} should be ${key} (reference/scrape/2024-01-01.docx)`);
      });
    }
  });

  it('INV-2: Glory = St. Basil (Anatolius), Now and ever = the Circumcision', async () => {
    for (const [name, q, T] of STACKS) {
      const sec = await lic(q);
      const ids = sec.map(b => b.id);
      assert.ok(ids.includes('lic-glory-label') && !ids.includes('lic-glory-now-label'),
        `${name}: Glory and Now must be two slots, not one collapsed "Glory… now and ever"`);
      const glory = sec.find(b => b.id === 'lic-glory-hymn');
      const now   = sec.find(b => b.id === 'lic-now-hymn');
      assert.match(String(glory?.text || '').trim(), T.GLORY, `${name}: wrong or missing Glory`);
      assert.match(String(now?.text || '').trim(), T.C1, `${name}: wrong or missing Now-and-ever`);
      assert.equal(now.tone, 8, `${name}: the Now is Tone 8`);
      assert.doesNotMatch(now.label || '', /theotokion/i,
        `${name}: the Now is the Circumcision's hymn, not a Theotokion`);
    }
  });
});
