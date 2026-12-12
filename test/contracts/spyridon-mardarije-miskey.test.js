/**
 * Feature contract: St Spyridon's stichera belong to St Spyridon (12-12)
 *
 * Found 2026-12-10, a side session of the Forefathers fix. Commemoration 2515,
 * Saint Mardarije (Uskokovic), held St Spyridon's Lord-I-Call set: the same
 * four hymns as 2516 (Spyridon, Lambertsen) in Mother Raphaela's translation,
 * plus two troparia and a stavrotheotokion, all labelled "the holy hierarch".
 *  - In 2027 the Forefathers' eve (12-11) sang them as Mardarije's, and gave
 *    the troparia Glory to Mardarije.
 *  - The Raphaela layer paired onto 2515's rows, so Tyler's Spyridon eve
 *    (whose stichera come from 2516) never heard Raphaela's text.
 * drift.js missed it: its name-stem folds k→c but not y→i, and Raphaela spells
 * "Spiridon". Rows deleted, ledger audit/holy-fathers-spyridon-miskey-deleted.json.
 *
 * Assertions read TEXT and POSITION, never the label.
 *
 * Falsified against the pre-fix DB and code: INV-1 and INV-3 fail. INV-2 and
 * INV-4 pass there BY DESIGN: in 2027 only two of 2515's rows reached the
 * service, and the pre-fix drift.js could not see the y/i spelling at all —
 * they guard against a recurrence, and INV-4 fails if the fold is removed.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3174);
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
    try { await get('/'); return; } catch (_) {
      await new Promise(r => setTimeout(r, 300));
    }
  }
  throw new Error(`Server did not start within ${maxMs}ms`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  await waitForServer();
});

after(() => { if (serverProcess) serverProcess.kill(); });

const TYLER = '&translation=st-john-damascus-tyler';

async function vespers(date, extra = '') {
  const r = await get(`/api/service?date=${date}${extra}`);
  assert.equal(r.status, 200, `service ${date} status`);
  return r.json.blocks;
}
const text = (bs, id) => (bs.find(b => b.id === id)?.text || '');
function licHymns(bs) {
  return bs.filter(b => /^lic-hymn-v\d+$/.test(b.id))
    .sort((a, b) => Number(b.id.slice(10)) - Number(a.id.slice(10)))
    .map(b => b.text);
}

const SPYRIDON_TROP = /First Council/;
const MARDARIJE_TROP = /truth of things revealed thee/;

describe('St Spyridon (12-12)', () => {
  it('INV-1 2027 Forefathers eve: the troparia Glory is St Spyridon\'s, not Mardarije\'s', async () => {
    const bs = await vespers('2027-12-11');
    assert.match(text(bs, 'troparion-glory'), SPYRIDON_TROP);
    assert.doesNotMatch(text(bs, 'troparion-glory'), MARDARIJE_TROP);
  });

  it('INV-2 2027 Forefathers eve: St Spyridon\'s hymns are not stavrotheotokia or troparia in LIC slots', async () => {
    const bs = await vespers('2027-12-11');
    const h = licHymns(bs);
    assert.ok(!h.some(t => /champion of the First Council|truth of things revealed/.test(t)),
      'no troparion sung as a Lord-I-Call sticheron');
  });

  it('INV-3 Tyler, Spyridon eve 2026-12-11: the Raphaela layer reaches his own stichera', async () => {
    const bs = await vespers('2026-12-11', TYLER);
    const h = licHymns(bs);
    assert.ok(h.some(t => /Spiridon, glory of the fathers/.test(t)),
      `Raphaela's "Spiridon, glory of the fathers": ${h.map(t => t.slice(0, 30))}`);
    assert.match(text(bs, 'lic-glory-hymn'), /Venerable Father Spiridon/);
  });

  it('INV-4 drift: no stichera name a sibling saint of their date (y/i spellings fold)', () => {
    const { validateSticheraCommemorationMismatch } = require('../../server-lib/overlays/drift');
    const origWarn = console.warn; const origLog = console.log;
    const seen = [];
    console.warn = (m) => seen.push(m); console.log = () => {};
    try {
      validateSticheraCommemorationMismatch();
    } finally { console.warn = origWarn; console.log = origLog; }
    assert.deepEqual(seen.filter(m => /Spiridon|Spyridon/.test(m)), []);
  });
});
