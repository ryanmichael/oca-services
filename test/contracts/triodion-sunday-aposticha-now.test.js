/**
 * Feature contract: the Aposticha "Now and ever" of the Publican and Prodigal
 * Sundays is the day's, not 2026's
 *
 * GL-047 (2026-12-18). The `triodion.*` DB rows were scraped in 2026, when the
 * Publican fell on 02-01 (Forefeast of the Meeting) and the Prodigal on 02-08
 * (its Afterfeast). The generator sang their Now rows every year, so every
 * Publican eve sang the Meeting's Forefeast hymn and every Prodigal eve "The
 * Ancient of Days", including the Sunday Leavetaking of the Meeting
 * (2025-02-08, 2031-02-08), which sings "He Who is borne on high".
 *
 *   - Leavetaking (02-09): Resurrection ×4 / Glory Triodion / Now "He Who is
 *     borne on high", Tone 8 (reference/scrape/2025-02-09.docx), the hymn the
 *     feast itself sings at its Aposticha Glory.
 *   - Outside the Meeting's days: the Octoechos Aposticha Theotokion in the
 *     tone of the Triodion Glory, not the week's (2024-02-25.docx Publican
 *     Tone 5; 2024-03-03.docx and 2025-02-16.docx Prodigal Tone 6, the latter
 *     in a Tone 1 week).
 *   - Afterfeast 02-04 (Prodigal 2029): the day's feast hymn "The holy Virgin
 *     brought…" (2024-02-04.docx), the Forefeast's Now of 2026.
 *   - 2026 itself (02-01, 02-08) must not move.
 *
 * Every check reads POSITION: the hymn right after the Aposticha's "Now and
 * ever" doxology, compared by TEXT with the hymn it must be, never by label.
 *
 * Run: node --test test/contracts/triodion-sunday-aposticha-now.test.js
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3189);
const OCTOECHOS = require(path.join(ROOT, 'variable-sources', 'octoechos.json'));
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
const norm = (t) => String(t || '').replace(/\/\//g, '').replace(/\s+/g, ' ').trim();

/**
 * The Aposticha by position: the hymn after the "Glory" doxology and the hymn
 * after the "Now and ever" doxology that follows it.
 */
async function aposticha(date, translation) {
  const q = `/api/service?date=${date}${translation ? `&translation=${translation}` : ''}`;
  const res = await get(q);
  assert.equal(res.status, 200, `${q} -> ${res.status}`);
  const blocks = res.json.blocks.filter(b => b.section === 'Aposticha' && b.type !== 'rubric');
  const gloryIdx = blocks.findIndex(b => b.type === 'doxology' && /Glory to the Father/.test(b.text || ''));
  assert.ok(gloryIdx > 0, `${q}: no Aposticha "Glory" doxology`);
  assert.doesNotMatch(blocks[gloryIdx].text, /now and ever/i, `${q}: the Glory must stand alone, not "Glory… now and ever…"`);
  const glory = blocks[gloryIdx + 1];
  assert.equal(glory?.type, 'hymn', `${q}: a hymn must follow the Glory`);
  const nowIdx = blocks.findIndex((b, i) => i > gloryIdx && b.type === 'doxology' && /now and ever/i.test(b.text || ''));
  assert.ok(nowIdx > gloryIdx + 1, `${q}: no "Now and ever" after the Glory hymn`);
  const now = blocks[nowIdx + 1];
  assert.equal(now?.type, 'hymn', `${q}: a hymn must follow "Now and ever"`);
  assert.equal(nowIdx + 2, blocks.length, `${q}: the Now hymn must close the Aposticha`);
  return { q, glory, now };
}

/** The hymn a feast's Aposticha sings at its (joined) "Glory… now and ever". */
async function feastDoxastikon(date, translation) {
  const q = `/api/service?date=${date}${translation ? `&translation=${translation}` : ''}`;
  const res = await get(q);
  assert.equal(res.status, 200, `${q} -> ${res.status}`);
  const blocks = res.json.blocks.filter(b => b.section === 'Aposticha' && b.type !== 'rubric');
  const i = blocks.findIndex(b => b.type === 'doxology' && /Glory to the Father/.test(b.text || ''));
  assert.ok(i > 0 && blocks[i + 1]?.type === 'hymn', `${q}: no hymn after the Aposticha Glory`);
  return { q, hymn: blocks[i + 1] };
}

describe('GL-047: Publican / Prodigal Aposticha "Now and ever" is the day\'s', () => {
  // The Meeting's own Aposticha Glory, sung on its eve (2026-02-01 evening).
  for (const tr of TRANSLATIONS) {
    for (const date of ['2025-02-08', '2031-02-08']) {
      it(`INV-1 ${date} ${tr || 'base'}: Sunday Leavetaking of the Meeting, Now = the feast's own doxastikon, Tone 8`, async () => {
        const feast = await feastDoxastikon('2026-02-01', tr);
        const a = await aposticha(date, tr);
        assert.match(norm(feast.hymn.text), /^He Who is borne on high/i,
          `${feast.q}: the feast's Aposticha Glory is "He Who is borne on high" (precondition)`);
        assert.equal(norm(a.now.text), norm(feast.hymn.text),
          `${a.q}: the hymn after "Now and ever" must be the feast's doxastikon ` +
          `(got "${norm(a.now.text).slice(0, 50)}…")`);
        assert.equal(a.now.tone, 8, `${a.q}: Now tone`);
      });
    }

    // Week tone ≠ Glory tone on the first two: the Theotokion follows the Glory.
    for (const [date, gloryTone] of [
      ['2029-01-27', 5], // Publican, week Tone 1
      ['2028-02-12', 6], // Prodigal, week Tone 1
      ['2027-02-20', 5], // Publican, the next one
      ['2027-02-27', 6], // Prodigal, the next one
    ]) {
      it(`INV-2 ${date} ${tr || 'base'}: outside the Meeting, Now = Octoechos Aposticha Theotokion in the Glory's tone (${gloryTone})`, async () => {
        const a = await aposticha(date, tr);
        assert.equal(a.glory.tone, gloryTone, `${a.q}: Triodion Glory tone (precondition)`);
        const want = OCTOECHOS[`tone${gloryTone}`].saturday.vespers.aposticha.theotokion.text;
        assert.equal(norm(a.now.text), norm(want),
          `${a.q}: the hymn after "Now and ever" must be the Tone ${gloryTone} Aposticha Theotokion ` +
          `(got "${norm(a.now.text).slice(0, 50)}…")`);
        assert.equal(a.now.tone, gloryTone, `${a.q}: Now tone follows the Glory`);
      });
    }

    it(`INV-3 2029-02-03 ${tr || 'base'}: Prodigal on 02-04, Now = the day's feast hymn "The holy Virgin brought…"`, async () => {
      const a = await aposticha('2029-02-03', tr);
      assert.match(norm(a.now.text), /^The holy Virgin brought the Holy One to the priest/,
        `${a.q}: got "${norm(a.now.text).slice(0, 50)}…"`);
      assert.equal(a.now.tone, 2, `${a.q}: Now tone`);
    });

    // 2026: the scrape year (2026-02-01.docx, 2026-02-08.docx).
    for (const [date, head, tone] of [
      ['2026-01-31', /^The holy Virgin brought the Holy One to the priest/, 2],
      ['2026-02-07', /^The Ancient of Days, as a Child in the flesh/, 5],
    ]) {
      it(`INV-4 ${date} ${tr || 'base'}: the 2026 Meeting Sundays keep their Now`, async () => {
        const a = await aposticha(date, tr);
        assert.match(norm(a.now.text), head, `${a.q}: got "${norm(a.now.text).slice(0, 50)}…"`);
        assert.equal(a.now.tone, tone, `${a.q}: Now tone`);
      });
    }

    // 02-05..02-07 are unruled (GL-051): those evenings keep the stored
    // triodion.<litKey>.vespers.aposticha.now row, NOT the Octoechos
    // Theotokion the rule gives outside the Meeting's days. 2028-02-05 eve =
    // Publican on Menaion 02-06. Without the MEETING_UNRULED guard in
    // calendar/generators/pre-lent.js this slot becomes the Tone 5 Theotokion.
    it(`INV-5 2028-02-05 ${tr || 'base'}: Meeting 02-06 (unruled, GL-051), Now = the stored row, Tone 2`, async () => {
      const a = await aposticha('2028-02-05', tr);
      assert.equal(a.glory.tone, 5, `${a.q}: Publican Triodion Glory tone (precondition)`);
      assert.equal(norm(a.now.text), norm(STORED_PUBLICAN_NOW),
        `${a.q}: the hymn after "Now and ever" must be the stored Publican Now row ` +
        `(got "${norm(a.now.text).slice(0, 50)}…")`);
      assert.equal(a.now.tone, 2, `${a.q}: Now tone`);
    });
  }
});

// triodion.publicanPharisee.vespers.aposticha.now as stored (the 2026 scrape,
// reference/scrape/2026-02-01.docx), which the unruled 02-05..02-07 keep.
const STORED_PUBLICAN_NOW =
  'The holy Virgin brought the Holy One to the priest in the sacred Temple. ' +
  'Simeon, extending his arms, received Him with joy, and cried out: ' +
  '“Now, Master, let Thy servant depart in peace,// according to Thy word, O Lord!”';
