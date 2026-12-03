/**
 * Feature contract: the Aposticha's "Glory" is never dropped
 *
 * Spec: features/aposticha-glory-before-now.md
 *
 * Caught in church, Tyler, 2026-12-02 (Daily Vespers, Zephaniah): the page
 * printed "Now and ever…" over the Theotokion and the choir sang "Glory to the
 * Father… now and ever…". The choir was right. When the saint has no Aposticha
 * doxastichon the reader still says "Glory…" and runs straight on into "now and
 * ever"; Connie's sheets print the rule ("Glory… ‹insert Glory verse, if it
 * exists, or else continue with 'now and ever'›").
 *
 * Before the fix 82 weekday evenings of 2026-12..2027-11 printed the Now alone.
 *
 * The assertion is POSITIONAL, not a label check: walking the Aposticha's
 * doxology blocks in order, "Glory to the Father" must be said before (or in
 * the same block as) "Now and ever", and the Theotokion hymn must come straight
 * after the block that says "now and ever". A test that only looked for the id
 * `apost-now-label` would pass on the defect — that id is right; its text and
 * what precedes it were wrong.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const PORT = 3155; // distinct: see sibling contract tests for the port ledger
const TYLER = '&translation=st-john-damascus-tyler';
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

const aposticha = async (date, q = '') => {
  const d = (await get(`/api/service?date=${date}${q}`)).json;
  return { serviceType: d.serviceType, ap: d.blocks.filter(b => b.section === 'Aposticha') };
};

const GLORY = /^Glory to the Father/i;
const NOW = /now and ever/i;

/** The positional rule. Returns a reason string on violation, else null. */
function gloryPrecedesNow(ap) {
  const dox = ap.filter(b => b.type === 'doxology');
  const nowIdx = dox.findIndex(b => NOW.test(b.text));
  if (nowIdx < 0) return 'no "now and ever" in the Aposticha';
  const sayGloryBefore = dox.slice(0, nowIdx + 1).some(b => GLORY.test(b.text));
  if (!sayGloryBefore) return `"${dox[nowIdx].text}" with no "Glory to the Father" before it`;
  return null;
}

// One witness per civil weekday: each printed "Now and ever" alone before the
// fix (live sweep of gladsomelight.org, 2026-12-02).
const NO_DOXASTICHON_EVES = {
  '2026-12-01': 'Tue', '2026-12-02': 'Wed', '2026-12-06': 'Sun',
  '2026-12-17': 'Thu', '2026-12-18': 'Fri', '2027-01-04': 'Mon',
};

describe('Feature contract: Aposticha "Glory" before "Now and ever"', () => {
  it('INV-1: 2026-12-02 eve (the night it was caught) says "Glory… now and ever" over the Theotokion, base and Tyler', async () => {
    for (const q of ['', TYLER]) {
      const { serviceType, ap } = await aposticha('2026-12-02', q);
      assert.equal(serviceType, 'dailyVespers', `serviceType ${q || 'base'}`);
      const i = ap.findIndex(b => b.id === 'apost-now-label');
      assert.ok(i >= 0, 'Now label present');
      assert.match(ap[i].text, /^Glory to the Father.*now and ever/is, `label text ${q || 'base'}`);
      assert.equal(ap[i + 1].id, 'apost-now-hymn', 'Theotokion follows the label directly');
      assert.match(ap[i + 1].text, /^Rejoice, O Virgin/);
      assert.ok(!ap.some(b => b.id === 'apost-glory-label'), 'no separate Glory line — there is no doxastichon');
    }
  });

  it('INV-2: on a no-doxastichon evening of every weekday, "Glory" is said before "now and ever"', async () => {
    for (const [date, dow] of Object.entries(NO_DOXASTICHON_EVES)) {
      for (const q of ['', TYLER]) {
        const { ap } = await aposticha(date, q);
        assert.equal(gloryPrecedesNow(ap), null, `${date} (${dow}) ${q || 'base'}`);
      }
    }
  });

  it('INV-3: a doxastichon evening is unchanged — Glory, its hymn, then "Now and ever" alone', async () => {
    // 2026-12-03 eve (Tyler's patronal eve, St John's Glory). Base too.
    for (const q of ['', TYLER]) {
      const { ap } = await aposticha('2026-12-03', q);
      const g = ap.findIndex(b => b.id === 'apost-glory-label');
      const gh = ap.findIndex(b => b.id === 'apost-glory-hymn');
      const n = ap.findIndex(b => b.id === 'apost-now-label');
      if (n < 0) {
        // A combined Glory+Now doxastichon (Tyler's set) is also correct shape.
        assert.ok(ap.some(b => b.id === 'apost-glory-now-label'), `${q || 'base'}: Glory/Now present`);
        continue;
      }
      assert.ok(g >= 0 && gh === g + 1 && n > gh, `${q || 'base'}: Glory, hymn, then Now`);
      assert.equal(ap[n].text, 'Now and ever and unto ages of ages. Amen.', 'Now stays Now alone');
    }
  });

  it('INV-4: the rule itself can fail — a "Now and ever" with no Glory before it is rejected', () => {
    const before = [
      { type: 'hymn', text: 'x' },
      { type: 'doxology', text: 'Now and ever and unto ages of ages. Amen.' },
      { type: 'hymn', text: 'Rejoice, O Virgin' },
    ];
    assert.notEqual(gloryPrecedesNow(before), null);
  });
});
