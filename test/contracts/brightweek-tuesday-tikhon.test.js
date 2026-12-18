/**
 * Feature contract: Bright Tuesday sings Bright Tuesday, not 2026's St Tikhon
 * (GL-042)
 *
 * St Tikhon of Moscow's repose (04-07) fell on Holy Tuesday in 2026, so the
 * OCA moved his service to Bright Tuesday, 2026-04-14. That date's service
 * texts print Bright Tuesday and St Tikhon together. The whole file was loaded
 * into `blocks` under the MOVABLE key `brightWeek.tuesday`, which the Bright
 * Week generator reads for Lord I Call's 6 stichera and Glory. So every later
 * Bright Tuesday sang 3 Resurrection stichera, 3 of Tikhon's and his doxastikon
 * "Thou didst appear as a light, O God-bearing Father": 2027-05-03 eve,
 * 2028-04-17 eve.
 *
 * Fixed by storage/migrations/2026-12-17-brightweek-tuesday-st-tikhon.sql
 * (26 rows out, ledger audit/brightweek-tuesday-tikhon-removed.json; Tone 3
 * Resurrection stichera 4–6 and the Doxastichon in, from the OCA 2026-05-03
 * texts). The data-side drift guard is `npm run audit:movable-projection`,
 * bucket `named-saint-in-movable`.
 *
 * The target is the shape every saint-free Bright Week evening has (Monday,
 * Wednesday, Thursday, Saturday): the Octoechos Resurrection stichera 1–6 of
 * the day's tone on verses 6–1, the 7th (the Doxastichon) at "Glory", the
 * Dogmatikon at "now and ever". Assertions read POSITIONS: the six hymns after
 * the six numbered verses, and the one hymn between the "Glory to the
 * Father…" and "Now and ever…" doxologies.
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
const PORT = offsetPort(3185);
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

const TYLER = 'st-john-damascus-tyler';
const EDITIONS = [null, TYLER];

async function vespers(date, translation) {
  const q = translation ? `&translation=${translation}` : '';
  const res = await get(`/api/service?date=${date}${q}`);
  assert.equal(res.status, 200, `${date}: /api/service returned ${res.status}`);
  return res.json?.blocks || [];
}

/**
 * Lord I Call by position: the hymn after each numbered verse (6)…(1), and
 * the single hymn between "Glory to the Father…" and "Now and ever…".
 */
function lordICall(blocks) {
  const lic = blocks.filter(b => b.section === 'Lord, I Have Cried');
  const stichera = [];
  for (let i = 0; i < lic.length; i++) {
    if (lic[i].type !== 'verse' || !/^V\. \([1-6]\)/.test(lic[i].text || '')) continue;
    const next = lic[i + 1];
    stichera.push(next && next.type === 'hymn' ? next : null);
  }
  const g = lic.findIndex(b => b.type === 'doxology'
    && /^Glory to the Father/i.test(b.text || '') && !/now and ever/i.test(b.text || ''));
  let glory = null;
  let gloryError = null;
  if (g < 0) gloryError = 'no distinct "Glory to the Father…" doxology at Lord I Call';
  else {
    const between = [];
    let j = g + 1;
    for (; j < lic.length && lic[j].type !== 'doxology'; j++) between.push(lic[j]);
    const hymns = between.filter(b => b.type === 'hymn');
    if (hymns.length !== 1) gloryError = `${hymns.length} hymns between Glory and Now-and-ever, want 1`;
    else if (!lic[j] || !/^Now and ever/i.test(lic[j].text || '')) gloryError = 'Glory hymn not followed by "Now and ever…"';
    else glory = hymns[0];
  }
  return { stichera, glory, gloryError };
}

// Bright Tuesday eves (API date = the civil evening before) in years St Tikhon
// is not transferred onto Bright Week: Pascha 2027-05-02, 2028-04-16.
const BRIGHT_TUESDAY_EVES = ['2027-05-03', '2028-04-17'];

// Tone 3 Octoechos Resurrection stichera 1–6 and the Doxastichon, as the OCA
// prints them (variable-sources/octoechos.json tone3.saturday.vespers.lordICall).
const TONE3_STICHERA = [
  /^By Thy Cross, O Christ our Savior/,
  /^All has been enlightened by Thy Resurrection/,
  /^I glorify the power of the Father and the Son/,
  /^We bow down in worship before Thy precious Cross/,
  /^We praise the Savior incarnate of the Virgin/,
  /^Christ descended to hell proclaiming the glad tidings/,
];
const TONE3_DOXASTICHON = /^Standing unworthily in Thy most pure house/;

describe('Feature contract: Bright Tuesday sings no 2026 St Tikhon (GL-042)', () => {
  for (const edition of EDITIONS) {
    const tag = edition ? 'Tyler' : 'base';

    it(`INV-1 (${tag}): no hymn in Bright Tuesday Vespers names St Tikhon`, async () => {
      const failures = [];
      for (const date of BRIGHT_TUESDAY_EVES) {
        for (const b of await vespers(date, edition)) {
          if (b.type === 'hymn' && (/Tikhon/.test(b.text || '') || /Tikhon/.test(b.label || ''))) {
            failures.push(`${date}: ${b.id} (${b.section}) — "${String(b.text).slice(0, 60)}"`);
          }
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });

    it(`INV-2 (${tag}): verses (6)…(1) each carry the Tone 3 Resurrection sticheron in Octoechos order`, async () => {
      const failures = [];
      for (const date of BRIGHT_TUESDAY_EVES) {
        const { stichera } = lordICall(await vespers(date, edition));
        if (stichera.length !== 6) { failures.push(`${date}: ${stichera.length} numbered verses (6)…(1), want 6`); continue; }
        stichera.forEach((h, k) => {
          const text = String(h?.text || '').trim();
          if (!h) failures.push(`${date}: no hymn after verse ${6 - k}`);
          else if (!TONE3_STICHERA[k].test(text)) failures.push(`${date}: sticheron ${k + 1} is "${text.slice(0, 50)}"`);
          else if (h.tone !== 3) failures.push(`${date}: sticheron ${k + 1} is Tone ${h.tone}, want 3`);
        });
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });

    it(`INV-3 (${tag}): the Glory slot holds the Tone 3 Resurrectional Doxastichon`, async () => {
      const failures = [];
      for (const date of BRIGHT_TUESDAY_EVES) {
        const { glory, gloryError } = lordICall(await vespers(date, edition));
        if (gloryError) { failures.push(`${date}: ${gloryError}`); continue; }
        const text = String(glory.text || '').trim();
        if (!TONE3_DOXASTICHON.test(text)) failures.push(`${date}: Glory is "${text.slice(0, 60)}"`);
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });
  }
});
