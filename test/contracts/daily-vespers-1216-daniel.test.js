/**
 * Feature contract: Daily Vespers for the Prophet Daniel (sung 12-16, content 12-17)
 *
 * Found 2026-12-10 against Connie's packet
 * docs/choir-packets/2026-12-10/pdf/daily-vespers-2026-12-16.pdf (review
 * findings 10-12). `audit:date` passed it 0/0/0:
 *   10. the Aposticha closed with the Octoechos Theotokion "O Maiden, my sins
 *       are many" — the packet (p.3) and the Raphaela corpus both print ONE
 *       "Glory... Now and ever... Tone 6" over "Daniel, the Man of Desires";
 *   11. Tyler's Lord-I-Call Glory sang the St Sergius text, not the packet's
 *       "Faithful, today the prophet Daniel has gathered us in Spirit" (p.2);
 *   12. Tyler's troparion was the service-text wording, not the OCA engraved
 *       sheet's "fountain of flames" (p.4) — and every wording sang a stray
 *       oca.org footnote "1" after "restful waters,".
 *
 * Assertions read TEXT and POSITION, never the label.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3173);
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

async function vespers(extra = '') {
  const r = await get(`/api/service?date=2026-12-16${extra}`);
  assert.equal(r.status, 200, 'vespers 2026-12-16 status');
  return r.json.blocks;
}

// The blocks between the Aposticha's last psalm verse and the Nunc Dimittis.
function apostichaTail(bs) {
  const firstApost = bs.findIndex(b => b.section === 'Aposticha');
  assert.ok(firstApost >= 0, 'Aposticha present');
  let end = firstApost;
  while (end < bs.length && bs[end].section === 'Aposticha') end++;
  return bs.slice(firstApost, end);
}

for (const [name, extra] of [['base', ''], ['Tyler', TYLER]]) {
  describe(`DV 12-16 Prophet Daniel — ${name}`, () => {
    it('INV-1 the Aposticha ends on Daniel\'s Tone 6 hymn under ONE Glory… Now and ever', async () => {
      const ap = apostichaTail(await vespers(extra));
      const last = ap[ap.length - 1];
      assert.match(last.text, /^Daniel, the Man of Desires,[\s\S]*Savior of our souls!$/);
      assert.equal(last.tone, 6);
      assert.match(ap[ap.length - 2].text, /Holy Spirit,? now and ever/i,
        'the doxology before Daniel\'s hymn carries both Glory and Now');
      assert.ok(!ap.some(b => /O Maiden, my sins are many/.test(b.text || '')),
        'no Octoechos Theotokion after a Glory that claims Now');
      assert.match(last.text, /saw Thee, O Lord[\s\S]*foretold Thee/, 'thee register, as the packet');
    });

    it('INV-2 the troparion carries no scraped footnote digit', async () => {
      const bs = await vespers(extra);
      const trop = bs.find(b => /accomplishments of faith/.test(b.text || ''));
      assert.ok(trop, 'Daniel\'s troparion present');
      assert.doesNotMatch(trop.text, /[,;:.!][1-9](\s|$)/);
    });
  });
}

describe('DV 12-16 Prophet Daniel — Tyler sings the packet', () => {
  it('INV-3 the Lord-I-Call Glory is the packet\'s Anatolius sticheron', async () => {
    const bs = await vespers(TYLER);
    const glory = bs.findIndex(b => b.section === 'Lord, I Have Cried' && /^Glory to the Father/.test(b.text || ''));
    assert.ok(glory >= 0);
    assert.match(bs[glory + 1].text, /^Faithful, today the prophet Daniel has gathered us in Spirit/);
    assert.match(bs[glory + 3].text, /^Come, let us faithfully celebrate in advance the birth of Christ/);
  });

  it('INV-4 the troparion is the OCA engraved setting', async () => {
    const trop = (await vespers(TYLER)).find(b => /accomplishments of faith/.test(b.text || ''));
    assert.match(trop.text, /fountain of flames as though in the waters of rest/);
    assert.match(trop.text, /So by their prayers, O Christ God, save our souls!/);
  });

  it('INV-5 the base keeps the service-text troparion', async () => {
    const trop = (await vespers()).find(b => /accomplishments of faith/.test(b.text || ''));
    assert.match(trop.text, /source of the flame, as if by restful waters,\n/);
  });
});
