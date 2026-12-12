/**
 * Feature contract: Sunday Liturgy Kontakia Restructure
 * Spec: features/sunday-kontakia-restructure.md
 *
 * One test per INV-* invariant. If you change the Sunday-kontakia restructure
 * behavior, update both the feature file and these tests in the same commit.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3131);  // unique across the suite — enforced by test/contracts/port-ledger.test.js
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
  serverProcess.stderr.on('data', (d) => {
    const msg = d.toString();
    if (msg.includes('Error') && !msg.includes('EADDRINUSE')) {
      console.error('[server stderr]', msg);
    }
  });
  await waitForServer();
});

after(() => { if (serverProcess) serverProcess.kill(); });

// ── Helpers ───────────────────────────────────────────────────────────────

function kontakiaBlocks(json) {
  return json.blocks.filter(b => b.section === 'Kontakia');
}

function findIdx(blocks, re) {
  return blocks.findIndex(b => re.test(b.text || ''));
}

// ── Contract tests ────────────────────────────────────────────────────────

describe('Feature contract: Sunday Kontakia Restructure', () => {

  it('INV-1: Sunday — Resurrection kontakion LEADS the Kontakia section (per OCA OOS)', async () => {
    // 2026-06-21 — ordinary-time Sunday, Julian of Tarsus (simple-rank), no overlay.
    // Verified against OCA Order of Services for ordinary Sundays 2021-1003
    // (St Dionysius) and 2021-0926 (St John): at the Divine Liturgy the
    // Kontakion of the Resurrection is the FIRST kontakion, before Glory: <saint>
    // and Now: Theotokion-Kontakion. (Superseded the pre-2026-07-11 belief that
    // it was dropped — that had no rubric citation and contradicted the OOS.)
    const { json } = await get('/api/liturgy?date=2026-06-21');
    const ks = kontakiaBlocks(json);

    const resIdx   = ks.findIndex(b => /Kontakion of the Resurrection/i.test(b.text || ''));
    assert.ok(resIdx >= 0, 'Resurrection kontakion must appear in the Sunday Kontakia section');
    const gloryIdx = findIdx(ks, /^Glory to the Father/);
    assert.ok(gloryIdx < 0 || resIdx < gloryIdx,
      `Resurrection kontakion (${resIdx}) must lead, before Glory: <saint> (${gloryIdx})`);
  });

  it('INV-2: Sunday with saint kontakion and no patron — shape is Glory: <saint> / Now: Kontakion-Theotokion', async () => {
    // 2026-06-21 — Julian of Tarsus (OCA principal on this Sunday, picked by
    // orthocal-ordering alignment in liturgy-from-orthocal.js), no overlay so
    // no patron.
    const { json } = await get('/api/liturgy?date=2026-06-21');
    const ks = kontakiaBlocks(json);

    const gloryIdx     = findIdx(ks, /^Glory to the Father/);
    const saintLabIdx  = findIdx(ks, /Kontakion of Martyr Julian of Tarsus/);
    const nowIdx       = findIdx(ks, /^Now and ever/);
    const theoLabelIdx = findIdx(ks, /^Kontakion-Theotokion/);

    assert.ok(gloryIdx     >= 0, 'expected Glory connector');
    assert.ok(saintLabIdx  >  gloryIdx, `saint kontakion (${saintLabIdx}) must follow Glory (${gloryIdx})`);
    assert.ok(nowIdx       >  saintLabIdx, `Now (${nowIdx}) must follow saint kontakion (${saintLabIdx})`);
    assert.ok(theoLabelIdx >  nowIdx, `Kontakion-Theotokion (${theoLabelIdx}) must follow Now (${nowIdx})`);
  });

  // Until 2026-12-04 this pinned "weekdays are left unchanged" — bare
  // kontakia, no Glory/Now, no Theotokion. St John's 12-04 Liturgy showed that
  // was wrong; weekdays now get their own shape
  // (features/weekday-kontakia-glory-now.md). What stays Sunday-only is the
  // Resurrection kontakion.
  it('INV-3: weekday Liturgy — no Resurrection kontakion; the weekday shape closes with the Theotokion at "Now"', async () => {
    // 2026-06-22 — Monday, Hieromartyr Eusebius (after the Pentecostarion).
    const { json } = await get('/api/liturgy?date=2026-06-22');
    const ks = kontakiaBlocks(json);

    assert.equal(ks.find(b => /Resurrection/i.test(b.text || '')), undefined,
      'the Resurrection kontakion is Sunday-only');
    const theoLabelIdx = ks.findIndex(b => /Kontakion-Theotokion/i.test(b.text || ''));
    const nowIdx = ks.findIndex(b => b.type === 'doxology' && /^Now and ever/i.test(b.text || ''));
    assert.ok(nowIdx >= 0 && theoLabelIdx === nowIdx + 1,
      `the Kontakion-Theotokion (${theoLabelIdx}) is announced right after "Now and ever" (${nowIdx})`);
  });

  it('INV-4: feastOnly Sunday (Great Feast) — restructure skipped; no Kontakion-Theotokion', async () => {
    // 2026-04-12 — Pascha. feastOnly: true; feast claims all hymn slots.
    const { json } = await get('/api/liturgy?date=2026-04-12');
    const ks = kontakiaBlocks(json);

    const theoBlock = ks.find(b => /Kontakion-Theotokion/i.test(b.text || ''));
    assert.equal(theoBlock, undefined,
      `Kontakion-Theotokion must not appear on a feastOnly day; found: ${theoBlock?.text || ''}`);
  });

  it('INV-5: Now-slot Kontakion-Theotokion text matches the fixed-text source (no silent text drift)', async () => {
    const { json } = await get('/api/liturgy?date=2026-06-21');
    const ks = kontakiaBlocks(json);

    // The block whose tone is set and which renders the body text — find it by
    // matching the Romanos opening phrase, then confirm against the fixed-text.
    const theoBodyBlock = ks.find(b =>
      b.type === 'hymn' && /Protection of Christians/.test(b.text || ''));
    assert.ok(theoBodyBlock, `expected a hymn block with "Protection of Christians..."; got: ${ks.map(b=>b.text?.slice(0,60)).join(' | ')}`);

    const fixed = JSON.parse(fs.readFileSync(
      path.join(__dirname, '..', '..', 'fixed-texts', 'liturgy-fixed.json'), 'utf8'));
    const expectedText = fixed['kontakion-theotokion']?.text;
    assert.ok(expectedText, 'fixed-texts/liturgy-fixed.json#kontakion-theotokion.text must exist');
    assert.equal(theoBodyBlock.text, expectedText,
      'Rendered Kontakion-Theotokion text must match fixed-text source verbatim');
  });
});
