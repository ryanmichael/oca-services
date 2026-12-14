/**
 * Feature contract: a weekday feast's Beatitudes land on their appointed slots
 *
 * January 1 (Circumcision + St. Basil) fell on a weekday in 2026 and falls on a
 * Friday in 2027. buildBeatitudesTroparia returned [] for every weekday, so the
 * Third Antiphon printed "Beatitudes troparia for this day are not yet in the
 * system" (audit L40). The fix is FEAST_BEATITUDES_BLENDS '1-1', marked
 * `weekday`, read from variable-sources/menaion/january-01.json.
 *
 * reference/orders/2023-0101-order-services.txt (a Sunday) appoints
 *   4 Resurrection + 4 from Ode 3 of the Circumcision canon (T2)
 *                  + 4 from Ode 6 of St. Basil's canon (T2)  = 12.
 * A weekday has no Resurrection: the feast's eight are sung "on 8".
 * Ode 3 of the Circumcision canon has only TWO troparia in every source we
 * hold, so two slots are reserved (silent) FIRST in that group.
 *
 * The renderer RIGHT-ALIGNS the list into twelve slots
 * (assemblers/liturgy-parts/antiphons.js, `startSlot = totalSlots - n`), so a
 * list short by its reservations slides every troparion onto the wrong verse
 * — the 2026-08-16 failure, heard from the kliros. These invariants therefore
 * assert the POSITION: the verse a troparion follows, and the exact text there.
 * The expected texts are read from the Menaion file by index, not through the
 * blend's own `canon`/`take` selection, so a selection bug cannot agree with
 * itself.
 *
 * FALSIFIED BY (2026-12-14), each run and watched fail, then restored:
 *  - dropping the `missing: 2` part: INV-3 fails (on the Sunday the four
 *    Resurrection troparia slide to slots 3-6). INV-1 still passes, and that
 *    is right: on a weekday the reservation LEADS the list, so right-alignment
 *    leaves slots 5-6 empty either way.
 *  - `take: 5` on Basil's ode: INV-1, -2, -3 fail (his Theotokion reaches
 *    Now-and-ever and everything shifts one slot early).
 *  - restoring `if (!isSunday) return []`: INV-1 fails (the placeholder).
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
const PORT = offsetPort(3197);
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

// The source, read by index. Ode 3: [0],[1] are the Circumcision canon; Ode 6:
// [2]..[5] are St. Basil's four troparia, [6] his Theotokion.
const canon = require(path.join(ROOT, 'variable-sources/menaion/january-01.json')).matins.canon;
const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const CIRC = [canon.ode3.troparia[0].text, canon.ode3.troparia[1].text].map(norm);
const BASIL = canon.ode6.troparia.slice(2, 6).map(t => norm(t.text));
const BASIL_THEOTOKION = norm(canon.ode6.troparia[6].text).replace(/^Theotokion:\s*/, '');

// Where each troparion must sit: the block id of the verse it follows.
// beat-v7 is "Blessed are the peacemakers" — the 7th of the twelve slots.
const WEEKDAY_SLOTS = {
  'beat-v7': CIRC[0], 'beat-v8': CIRC[1],
  'beat-v9': BASIL[0], 'beat-v10': BASIL[1],
  'beat-glory': BASIL[2], 'beat-now': BASIL[3],
};

const STACKS = [['base', ''], ['Tyler', '&translation=st-john-damascus-tyler']];

async function thirdAntiphon(date, q = '') {
  const { json } = await get(`/api/liturgy?date=${date}${q}`);
  assert.ok(json?.blocks, `no blocks for ${date}${q}`);
  return json.blocks.filter(b => b.section === 'Third Antiphon');
}

/** The troparion sung after the verse block `verseId`, or null. */
function troparionAfter(th, verseId) {
  const i = th.findIndex(b => b.id === verseId);
  assert.ok(i >= 0, `verse block ${verseId} not found`);
  const next = th[i + 1];
  return next && next.type === 'hymn' ? norm(next.text) : null;
}

describe('weekday feast Beatitudes: 01-01 Circumcision + St. Basil', () => {
  it('INV-1: Friday 2027-01-01 — each slot holds its appointed troparion, slots 1-6 none', async () => {
    for (const [name, q] of STACKS) {
      const th = await thirdAntiphon('2027-01-01', q);
      assert.ok(!th.some(b => b.type === 'rubric' && /not yet in the system/i.test(b.text || '')),
        `${name}: 01-01 still renders the Beatitudes placeholder`);
      for (let v = 1; v <= 6; v++) {
        assert.equal(troparionAfter(th, `beat-v${v}`), null,
          `${name}: Beatitude verse ${v} carries a troparion — on 8, the first six slots hold none ` +
          `(4 unsung + 2 reserved for the Circumcision troparia no source has)`);
      }
      for (const [verseId, want] of Object.entries(WEEKDAY_SLOTS)) {
        assert.equal(troparionAfter(th, verseId), want,
          `${name}: wrong troparion after ${verseId} — the list is mis-aligned in the 12 slots`);
      }
    }
  });

  it("INV-2: St. Basil's ode-6 Theotokion and the canon irmoi are not sung", async () => {
    for (const [name, q] of STACKS) {
      const th = await thirdAntiphon('2027-01-01', q);
      for (const b of th.filter(x => x.type === 'hymn')) {
        assert.notEqual(norm(b.text), BASIL_THEOTOKION, `${name}: Basil's Theotokion reached the Beatitudes`);
        assert.doesNotMatch(b.label || '', /irmos|theotokion/i, `${name}: ${b.label} in the Beatitudes`);
      }
    }
  });

  it('INV-3: on a Sunday 01-01 the four Resurrection troparia lead, the feast keeps the same slots', async () => {
    // 2023-01-01 is the order's own date. Slots 1-4 Resurrection, 5-6 reserved,
    // 7-12 exactly as on a weekday.
    const th = await thirdAntiphon('2023-01-01');
    for (let v = 1; v <= 4; v++) {
      const b = th[th.findIndex(x => x.id === `beat-v${v}`) + 1];
      assert.ok(b?.type === 'hymn' && b.source === 'octoechos',
        `Sunday: verse ${v} should carry a Resurrection troparion, got ${b?.type}/${b?.source}`);
    }
    for (const v of [5, 6]) assert.equal(troparionAfter(th, `beat-v${v}`), null, `Sunday: slot ${v} is reserved`);
    for (const [verseId, want] of Object.entries(WEEKDAY_SLOTS)) {
      assert.equal(troparionAfter(th, verseId), want, `Sunday: wrong troparion after ${verseId}`);
    }
  });

  it('INV-4: an ordinary weekday still sings no Beatitude troparia', async () => {
    // 2027-01-13: a Wednesday with no feast blend. A weekday blend must be
    // opted into per date; nothing else may start sprouting troparia.
    const th = await thirdAntiphon('2027-01-13');
    assert.equal(th.filter(b => b.type === 'hymn' && /^beat-/.test(b.id)).length, 0,
      'an ordinary weekday rendered Beatitude troparia');
  });
});
