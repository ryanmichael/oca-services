/**
 * Feature contract: a Triodion Sunday's Resurrection hymns are in THIS year's tone
 *
 * The `blocks` rows for the Triodion and Lenten Sundays (triodion.*,
 * lent.sunday.N) are one year's OCA service texts (2026-02-01..03-29). Their
 * "for the Resurrection" stichera and Resurrection troparion are in 2026's tone.
 * Until 2026-12-03 every one of those Sundays in 2027 sang them four tones off.
 * Cross Sunday 2027 is tone 3, yet it sang tone-7 Resurrection stichera at Lord I
 * Call and the Aposticha, plus the tone-7 troparion, all over a tone-3 Dogmatikon.
 * The pre-Lent Sundays also sang ONE Aposticha sticheron three times.
 *
 * The Resurrection hymns now come from octoechos.json in the week's tone. That
 * file is the same OCA translation: the 2026 rows match it hymn for hymn in
 * 2026's tone, up to punctuation.
 *
 * POSITIONAL: the Aposticha stichera before the first doxology are the four
 * Octoechos Resurrection Aposticha of the week's tone, in order. On Lenten
 * Sundays the first Troparion is the Octoechos Resurrection troparion of that
 * tone, and the first six Lord I Call stichera (the Resurrection ones) are in
 * that tone.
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
const PORT = offsetPort(3157); // distinct: see sibling contract tests for the port ledger
const TYLER = '&translation=st-john-damascus-tyler';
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

// Saturday-evening date → [Sunday, 2027 tone, is a Lenten Sunday]
const SUNDAY_EVES = {
  '2027-02-20': ['Publican & Pharisee', 5, false],
  '2027-02-27': ['Prodigal Son',        6, false],
  '2027-03-06': ['Meatfare',            7, false],
  '2027-03-13': ['Forgiveness',         8, false],
  '2027-03-20': ['Orthodoxy',           1, true],
  '2027-03-27': ['Gregory Palamas',     2, true],
  '2027-04-03': ['Cross',               3, true],
  '2027-04-10': ['John Climacus',       4, true],
  '2027-04-17': ['Mary of Egypt',       5, true],
};

const norm = s => (s || '').replace(/[\/’'“”"\-]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Positional rule for the Aposticha. Returns a reason string, else null. */
function apostichaIsOctoechos(ap, tone, compareText) {
  const firstDox = ap.findIndex(b => b.type === 'doxology');
  const stichera = ap.slice(0, firstDox < 0 ? ap.length : firstDox).filter(b => b.type === 'hymn');
  const want = OCTOECHOS[`tone${tone}`].saturday.vespers.aposticha.hymns;
  if (stichera.length !== 4) return `${stichera.length} stichera before Glory, want 4`;
  for (let i = 0; i < 4; i++) {
    if (stichera[i].tone !== tone) return `sticheron ${i + 1} is tone ${stichera[i].tone}, want ${tone}`;
    if (compareText && norm(stichera[i].text).slice(0, 60) !== norm(want[i].text).slice(0, 60)) {
      return `sticheron ${i + 1} "${stichera[i].text.slice(0, 40)}" is not Octoechos tone ${tone} #${i + 1}`;
    }
  }
  if (new Set(stichera.map(s => s.text)).size !== 4) return 'a sticheron is repeated';
  return null;
}

describe('Feature contract: Triodion Sunday Resurrection hymns follow the year\'s tone', () => {
  it('INV-1: the four Aposticha stichera are the Octoechos Resurrection Aposticha of the week\'s tone, in order (base); right tone, none repeated (Tyler)', async () => {
    for (const [date, [name, tone]] of Object.entries(SUNDAY_EVES)) {
      for (const q of ['', TYLER]) {
        const d = (await get(`/api/service?date=${date}${q}`)).json;
        const ap = d.blocks.filter(b => b.section === 'Aposticha');
        assert.equal(apostichaIsOctoechos(ap, tone, !q), null, `${date} ${name} ${q ? 'Tyler' : 'base'}`);
      }
    }
  });

  it('INV-2: on a Lenten Sunday eve the first troparion and the first six Lord I Call stichera are in the week\'s tone', async () => {
    for (const [date, [name, tone, lenten]] of Object.entries(SUNDAY_EVES)) {
      if (!lenten) continue;
      for (const q of ['', TYLER]) {
        const tag = `${date} ${name} ${q ? 'Tyler' : 'base'}`;
        const d = (await get(`/api/service?date=${date}${q}`)).json;
        const trop = d.blocks.filter(b => b.section === 'Troparia' && b.type === 'hymn');
        assert.equal(trop[0].tone, tone, `${tag}: first troparion tone`);
        if (!q) {
          assert.equal(norm(trop[0].text).slice(0, 50),
            norm(OCTOECHOS[`tone${tone}`].saturday.vespers.troparion.text).slice(0, 50), `${tag}: Octoechos troparion`);
        }
        const lic = d.blocks.filter(b => b.section === 'Lord, I Have Cried' && b.type === 'hymn' && /^lic-hymn-v/.test(b.id));
        // Every Lenten Sunday opens Lord I Call with at least six Resurrection
        // stichera (6 or 7, then 3 or 4 Triodion). By position, the first six
        // are in the week's tone.
        assert.equal(lic.length, 10, `${tag}: 10 stichera at Lord I Call`);
        for (const b of lic.slice(0, 6)) assert.equal(b.tone, tone, `${tag}: ${b.id} tone`);
      }
    }
  });

  it('INV-3: the rule itself can fail — the pre-fix shape (2026 tone, one sticheron ×3) is rejected', () => {
    const t1 = OCTOECHOS.tone1.saturday.vespers.aposticha.hymns[0].text;
    const preFix = [
      { type: 'hymn', tone: 1, text: t1 }, { type: 'verse', text: 'V.' },
      { type: 'hymn', tone: 1, text: t1 }, { type: 'verse', text: 'V.' },
      { type: 'hymn', tone: 1, text: t1 },
      { type: 'doxology', text: 'Glory' },
      { type: 'hymn', tone: 5, text: 'The weight of my transgressions' },
    ];
    assert.notEqual(apostichaIsOctoechos(preFix, 5, true), null);
  });
});
