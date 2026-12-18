/**
 * Feature contract: a weekday leavetaking's Vespers troparia close on the Feast
 *
 * GL-044 (2026-12-17). A leavetaking repeats its feast's service, so the feast
 * troparion closes the Vespers troparia after "Glory… now and ever…", never a
 * Dismissal Theotokion. Every weekday leavetaking evening printed
 * "Feast / Glory… now and ever… / Dismissal Theotokion" (18 evenings in
 * 2026-2028, base and Tyler; next 2026-12-30).
 *
 *   - With a saint: "Saint / Glory… now and ever… / Feast". OCA text for
 *     2024-11-25 (a Monday leavetaking of the Entry;
 *     reference/scrape/2024-11-25.docx): "Troparion (St. Clement) / Glory…
 *     now and ever… / Troparion (Feast)".
 *   - With no saint the repo holds no source (every other leavetaking source
 *     is a Sunday). Ruled 2026-12-17: "Feast / Glory… now and ever… / Feast",
 *     the feast troparion sung twice.
 *   - Saturday evening: "Resurrectional / Glory… now and ever… / Feast"
 *     (orders 2024-0114, 2025-0921, 2026-0823); already right, must not move.
 *
 * Every check reads POSITION: the doxology block's own text and the hymn that
 * follows it, compared by TEXT with the hymn that leads, not by label.
 *
 * Run: node --test test/contracts/leavetaking-vespers-troparia-feast-twice.test.js
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3194);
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

async function waitForServer(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { await get('/healthz'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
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

const TRANSLATIONS = [null, 'st-john-damascus-tyler'];

// Weekday leavetaking evenings with no saint at the Glory (API date = civil
// evening). One per feast, across the weekdays, Friday evening included.
const NO_SAINT = [
  '2026-12-30', // Nativity, Wed      (the next one)
  '2027-01-13', // Theophany, Wed
  '2027-02-08', // Meeting, Mon
  '2028-08-22', // Dormition, Tue
  '2026-09-11', // Nativity of the Theotokos, Fri evening
  '2027-09-20', // Elevation, Mon
  '2027-11-24', // Entry, Wed
];

const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();

/** The Troparia section as [leading hymns…, doxology, closing hymn], by position. */
async function troparia(date, translation) {
  const q = `/api/service?date=${date}${translation ? `&translation=${translation}` : ''}`;
  const res = await get(q);
  assert.equal(res.status, 200, `${q} -> ${res.status}`);
  const blocks = res.json.blocks.filter(b => b.section === 'Troparia' && b.type !== 'rubric');
  const doxIdx = blocks.findIndex(b => /Glory to the Father/.test(b.text || ''));
  assert.ok(doxIdx > 0, `${q}: no Glory doxology after a leading troparion`);
  const hymns = blocks.filter(b => b.type === 'hymn');
  return {
    q,
    doxology: blocks[doxIdx],
    lead: blocks.slice(0, doxIdx).filter(b => b.type === 'hymn'),
    after: blocks.slice(doxIdx + 1).filter(b => b.type === 'hymn'),
    hymns,
  };
}

describe('GL-044: weekday leavetaking Vespers troparia close on the Feast', () => {
  for (const date of NO_SAINT) {
    for (const tr of TRANSLATIONS) {
      it(`INV-1 ${date} ${tr || 'base'}: Feast / Glory… now and ever… / the SAME Feast troparion`, async () => {
        const t = await troparia(date, tr);
        assert.match(norm(t.doxology.text), /now and ever/i,
          `${t.q}: the doxology must be the joined "Glory… now and ever…"`);
        assert.equal(t.lead.length, 1, `${t.q}: one troparion before the doxology`);
        assert.equal(t.after.length, 1, `${t.q}: exactly one hymn after the doxology`);
        assert.equal(norm(t.after[0].text), norm(t.lead[0].text),
          `${t.q}: the hymn after "Glory… now and ever…" must be the feast troparion that led ` +
          `(got "${norm(t.after[0].text).slice(0, 50)}…")`);
      });
    }
  }

  it('INV-2 with a saint (2026-08-12, St Tikhon): Saint / Glory… now and ever… / Feast', async () => {
    for (const tr of TRANSLATIONS) {
      const t = await troparia('2026-08-12', tr);
      assert.equal(t.after.length, 1, `${t.q}: one hymn after the doxology`);
      assert.notEqual(norm(t.after[0].text), norm(t.lead[0].text),
        `${t.q}: the saint leads and the feast closes; they must differ`);
      assert.match(norm(t.after[0].text), /^Thou wast Transfigured on the Mount/,
        `${t.q}: the Transfiguration troparion closes`);
    }
  });

  // SCOPE, not correctness: the 2026-12-17 ruling covers a LEAVETAKING. An
  // ordinary weekday afterfeast evening with no saint (2026-12-28, Afterfeast
  // of the Nativity) shares the code path and still closes on the Dismissal
  // Theotokion; whether that is right is unruled. If a ruling extends the
  // feast-twice shape to the afterfeast, change this invariant with it.
  it('INV-4 scope: a weekday AFTERFEAST evening (2026-12-28) does not repeat the feast', async () => {
    for (const tr of TRANSLATIONS) {
      const t = await troparia('2026-12-28', tr);
      assert.equal(t.after.length, 1, `${t.q}: one hymn after the doxology`);
      assert.notEqual(norm(t.after[0].text), norm(t.lead[0].text),
        `${t.q}: the feast-twice shape reached a non-leavetaking afterfeast evening`);
    }
  });

  it('INV-3 Saturday evening (2027-09-11) unchanged: Resurrectional / … / the Feast', async () => {
    for (const tr of TRANSLATIONS) {
      const sat = await troparia('2027-09-11', tr);
      const weekday = await troparia('2026-09-11', tr); // same feast, weekday: lead = the feast
      assert.notEqual(norm(sat.lead[0].text), norm(weekday.lead[0].text),
        `${sat.q}: a resurrectional troparion leads, not the feast`);
      assert.equal(norm(sat.after[0].text), norm(weekday.lead[0].text),
        `${sat.q}: the feast troparion closes`);
    }
  });
});
