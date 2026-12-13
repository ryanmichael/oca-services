/**
 * Feature contract: Lazarus Saturday is not a fixed April 4 commemoration
 *
 * Lazarus Saturday is movable (Pascha − 8). It fell on 2026-04-04, and the
 * scrape of that month-day left a commemoration "The Raising of Lazarus
 * (Lazarus Saturday)" (id 668) on FIXED 4-4. It was the first 4-4 commemoration
 * with both a troparion and stichera, so it ranked principal every year. On
 * Cross Sunday 2027-04-04 the Liturgy sang "By raising Lazarus from the dead…"
 * and its kontakion, and the 04-03 eve named Lazarus as the day's principal.
 *
 * Fix (2026-12-03): comm 668 and its troparia are removed. Its stichera 1-5
 * were a Lenten Thursday service, also in `blocks` under lent.week.3.thursday.
 * Its stichera 6-8, Ven. Joseph the Hymnographer's own OCA stichera, moved to
 * Joseph's commemoration. Ledger: audit/lazarus-0404-projection-removed.json.
 *
 * POSITIONAL: the Liturgy's troparion right after the Resurrection troparion is
 * not Lazarus's, and the day's principal (the first commemoration) is not
 * Lazarus Saturday. The movable Lazarus Saturday Vespers, served from the
 * Triodion, still sings it.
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
const PORT = offsetPort(3158); // distinct: see sibling contract tests for the port ledger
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

const LAZARUS = /Lazarus/i;

/** The Liturgy troparion right after the Resurrection troparion. */
function troparionAfterResurrection(blocks) {
  const trop = blocks.filter(b => b.section === 'Troparia' && b.type === 'hymn');
  const rubrics = blocks.filter(b => b.section === 'Troparia' && b.type === 'rubric');
  const r = rubrics.findIndex(b => /Resurrection/i.test(b.text));
  return { rubric: rubrics[r + 1], hymn: trop[r + 1] };
}

describe('Feature contract: Lazarus Saturday is not a fixed April 4 commemoration', () => {
  it('INV-1: Cross Sunday 2027-04-04 Liturgy — the troparion after the Resurrection troparion is not Lazarus\'s, and no Lazarus troparion/kontakion is sung (base and Tyler)', async () => {
    for (const q of ['', TYLER]) {
      const tag = q ? 'Tyler' : 'base';
      const d = (await get(`/api/liturgy?date=2027-04-04${q}`)).json;
      const { rubric, hymn } = troparionAfterResurrection(d.blocks);
      assert.ok(rubric && hymn, `${tag}: a troparion follows the Resurrection troparion`);
      assert.doesNotMatch(rubric.text, LAZARUS, `${tag}: ${rubric.text}`);
      assert.doesNotMatch(hymn.text, /^By raising Lazarus/, tag);
      const tk = d.blocks.filter(b => /Troparia|Kontakia|Communion/.test(b.section));
      assert.ok(!tk.some(b => LAZARUS.test(b.text)), `${tag}: no Lazarus text in Troparia/Kontakia/Communion`);
      assert.doesNotMatch((d.commemorations || [])[0]?.title || '', LAZARUS, `${tag}: principal`);
    }
  });

  // Since 2026-12-13 (commemorations.pascha_offset) the movable Cross Sunday
  // row reaches its own 2027 day and leads; Joseph, the fixed 4-4 saint, follows.
  it('INV-2: the 2027-04-03 eve (Cross Sunday Vespers) does not name Lazarus Saturday as the day\'s principal', async () => {
    for (const q of ['', TYLER]) {
      const tag = q ? 'Tyler' : 'base';
      const d = (await get(`/api/service?date=2027-04-03${q}`)).json;
      const titles = d.commemorations.map(c => c.title);
      assert.ok(!titles.some(t => LAZARUS.test(t)), `${tag}: no Lazarus commemoration on 4-4: ${titles.join(' ; ')}`);
      assert.match(titles[0], /Veneration of the Cross/, tag);
      assert.match(titles[1], /Joseph the Hymnographer/, tag);
    }
  });

  it('INV-3: the real Lazarus Saturday Vespers (2027-04-23 eve) still sings "By raising Lazarus"', async () => {
    const d = (await get('/api/service?date=2027-04-23')).json;
    const trop = d.blocks.filter(b => b.section === 'Troparia' && b.type === 'hymn');
    assert.match(trop[0].text, /^By raising Lazarus/);
  });

  it('INV-4: the rule itself can fail — the pre-fix Liturgy shape is rejected', () => {
    const preFix = [
      { section: 'Troparia', type: 'rubric', text: 'Troparion of the Resurrection, Tone 3:' },
      { section: 'Troparia', type: 'hymn', text: 'Let the heavens rejoice' },
      { section: 'Troparia', type: 'rubric', text: 'Troparion of The Raising of Lazarus (Lazarus Saturday), Tone 1:' },
      { section: 'Troparia', type: 'hymn', text: 'By raising Lazarus from the dead before Thy passion' },
    ];
    const { rubric } = troparionAfterResurrection(preFix);
    assert.match(rubric.text, LAZARUS);
  });
});
