/**
 * Feature contract: Thomas, Ascension and Pentecost sing their OWN Aposticha verses
 *
 * The OCA service texts give each of these feasts its own psalm verses at the
 * Aposticha:
 *   Thomas     Ps. 147:1, 147:2   storage/raw/2026-0419-texts-tt.xml
 *   Ascension  Ps. 46:1, 46:5     storage/raw/2025-0529-texts-tt.xml
 *   Pentecost  Ps. 50:10, 50:11   storage/raw/2025-0608-texts-tt.xml
 * Before 2026-12-03 Thomas fell through to the Paschal Ps. 67 verses ("Let God
 * arise…") and Ascension/Pentecost to the weekday Ps. 122 ("To Thee I lift up
 * mine eyes…").
 *
 * POSITIONAL: the Nth verse block of the Aposticha is the Nth verse of the
 * feast's psalm, and each sits between two stichera.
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
const PORT = offsetPort(3156); // distinct: see sibling contract tests for the port ledger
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

const FEAST_EVES = {
  '2027-05-08': { feast: 'Thomas',    verses: [/^V\. Praise the Lord, O Jerusalem!.*\(Ps\. 147:1\)$/, /^V\. For He strengthens the bars of thy gates.*\(Ps\. 147:2\)$/] },
  '2027-06-09': { feast: 'Ascension', verses: [/^V\. Oh, clap your hands, all you peoples.*\(Ps\. 46:1\)$/, /^V\. God has gone up with a shout.*\(Ps\. 46:5\)$/] },
  '2027-06-19': { feast: 'Pentecost', verses: [/^V\. Create in me a clean heart, O God.*\(Ps\. 50:10\)$/, /^V\. Cast me not away from Thy presence.*\(Ps\. 50:11\)$/] },
};

/** Positional rule. Returns a reason string on violation, else null. */
function versesInPlace(ap, want) {
  const verseIdx = ap.map((b, i) => (b.type === 'verse' ? i : -1)).filter(i => i >= 0);
  if (verseIdx.length !== want.length) return `${verseIdx.length} verses, want ${want.length}`;
  for (let n = 0; n < want.length; n++) {
    const i = verseIdx[n];
    if (!want[n].test(ap[i].text)) return `verse ${n + 1} is "${ap[i].text}"`;
    if (ap[i - 1]?.type !== 'hymn' || ap[i + 1]?.type !== 'hymn') return `verse ${n + 1} is not between two stichera`;
  }
  return null;
}

describe('Feature contract: Aposticha verses of Thomas, Ascension, Pentecost', () => {
  it('INV-1: each feast eve sings its own psalm verses, in order, between the stichera (base and Tyler)', async () => {
    for (const [date, want] of Object.entries(FEAST_EVES)) {
      for (const q of ['', TYLER]) {
        const d = (await get(`/api/service?date=${date}${q}`)).json;
        const ap = d.blocks.filter(b => b.section === 'Aposticha');
        assert.equal(versesInPlace(ap, want.verses), null, `${date} ${want.feast} ${q ? 'Tyler' : 'base'}`);
      }
    }
  });

  it('INV-2: an ordinary Saturday eve keeps the Ps. 92 verses (the feast sets do not leak)', async () => {
    const d = (await get('/api/service?date=2027-01-09')).json;
    const verses = d.blocks.filter(b => b.section === 'Aposticha' && b.type === 'verse');
    assert.match(verses[0].text, /^V\. The Lord is King/);
  });

  it('INV-3: the rule itself can fail — the pre-fix Paschal verse is rejected', () => {
    const preFix = [
      { type: 'hymn', text: 'O most glorious wonder!' },
      { type: 'verse', text: 'V. Let God arise, let His enemies be scattered; let those who hate Him flee from before His face! (Ps. 67:1)' },
      { type: 'hymn', text: 'x' },
      { type: 'verse', text: 'V. As smoke vanishes so let them vanish; as wax melts before the fire! (Ps. 67:2a)' },
      { type: 'hymn', text: 'y' },
    ];
    assert.notEqual(versesInPlace(preFix, FEAST_EVES['2027-05-08'].verses), null);
  });
});
