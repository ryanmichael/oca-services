/**
 * Feature contract: the hymns sung while the clergy commune follow the
 * Communion Prayer (parish rubric `liturgy.communionHymnsAfterPrayer`)
 *
 * Spec: features/communion-hymns-after-prayer.md
 *
 * Heard at St John of Damascus, Tyler, 2026-12-04: the faithful say "I
 * believe, O Lord…" straight after the Koinonikon, and the stichera and the
 * usual hymns fill the wait AFTER it; the page printed them before it.
 *
 * POSITIONAL: anchored on the texts that define the moments ("I believe", "In
 * the fear of God"), not on ids or section names alone.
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
const PORT = offsetPort(3160); // distinct: 3159 was the last taken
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

const liturgy = async (date, q = '') =>
  (await get(`/api/liturgy?date=${date}&pronoun=tt${q}`)).json.blocks;

const WAIT = 'While the Clergy Commune';
const I_BELIEVE = /^I believe, O Lord/i;
const DRAW_NEAR = /In the fear of God/i;
const at = (bl, re) => bl.findIndex(b => re.test(b.text || ''));

describe('Feature contract: communion hymns after the Communion Prayer', () => {
  it('INV-1 — off by default: the base sings the hymns before the Communion Prayer', async () => {
    const bl = await liturgy('2026-12-06');
    assert.ok(!bl.some(b => b.section === WAIT), 'no wait section in the base');
    const lastHymnSection = bl.map(b => b.section).lastIndexOf('Communion Hymn');
    const prayer = bl.findIndex(b => b.section === 'Communion Prayer');
    assert.ok(lastHymnSection >= 0 && prayer > lastHymnSection, 'Communion Hymn precedes Communion Prayer');
  });

  it('INV-2 — Tyler: Koinonikon → "I believe…" → the hymns → "In the fear of God…"', async () => {
    for (const date of ['2026-12-04', '2026-12-06']) {
      const bl = await liturgy(date, TYLER);
      const koin = bl.findIndex(b => b.id === 'ch-text');
      const believe = at(bl, I_BELIEVE);
      const drawNear = at(bl, DRAW_NEAR);
      assert.ok(koin >= 0 && believe > koin && drawNear > believe, `${date}: anchors in order`);
      // Only the Koinonikon — with a second Communion Verse where the day has
      // one (St Nicholas on 12-06) — between it and the prayer.
      const between = bl.slice(koin + 1, believe).filter(b => !/^ch-2-(label|text)$/.test(b.id));
      assert.deepEqual(between.map(b => b.id), [], `${date}: "I believe" follows the Koinonikon directly`);
      // Every choir hymn of the wait sits after the last prayer, before the call.
      const lastPrayer = bl.map(b => b.section === 'Communion Prayer').lastIndexOf(true);
      const waitHymns = bl.map((b, i) => [b, i]).filter(([b]) => b.section === WAIT && b.type === 'hymn');
      assert.ok(waitHymns.length > 0, `${date}: hymns while the clergy commune`);
      for (const [b, i] of waitHymns) {
        assert.ok(i > lastPrayer && i < drawNear, `${date}: ${b.id} sits between the prayer and the call`);
      }
    }
  });

  it('INV-3 — Communion Hymn holds only the Koinonikon; 12-04\'s wait holds the stichera, the usual hymns and the silent prayer', async () => {
    const bl = await liturgy('2026-12-04', TYLER);
    const ch = bl.filter(b => b.section === 'Communion Hymn');
    assert.deepEqual(ch.map(b => b.id).filter(id => !/^ch-(label|text|2-label|2-text)$/.test(id)), []);
    const wait = bl.filter(b => b.section === WAIT);
    assert.ok(wait.some(b => b.type === 'hymn' && /blessed God-bearer John/i.test(b.text)), 'St John\'s stichera');
    assert.ok(wait.some(b => b.type === 'hymn' && /born of the Virgin/i.test(b.text)), '"O Lord, born of the Virgin"');
    assert.ok(wait.some(b => b.type === 'prayer' && b.density === 'fine'), 'the silent prayer');
  });

  it('INV-4 — Paschal period is untouched: no wait section, Communion Hymn before the prayer', async () => {
    const bl = await liturgy('2027-05-03', TYLER);
    assert.ok(!bl.some(b => b.section === WAIT));
    const lastHymn = bl.map(b => b.section).lastIndexOf('Communion Hymn');
    assert.ok(at(bl, I_BELIEVE) > lastHymn);
  });
});
