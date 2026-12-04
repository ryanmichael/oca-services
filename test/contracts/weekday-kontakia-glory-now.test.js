/**
 * Feature contract: on a weekday the "Glory… Now and ever…" is sung among the
 * kontakia, and the Beatitudes with no troparia end at "Rejoice…"
 *
 * Spec: features/weekday-kontakia-glory-now.md
 *
 * Heard at St John of Damascus, Tyler, 2026-12-04 (his feast, a Friday): the
 * page closed the Beatitudes with Glory/Now and printed the troparion and
 * kontakion bare; the choir sang the Beatitudes through to "Rejoice" and the
 * Glory/Now among the kontakia.
 *
 * Assertions are POSITIONAL — where a doxology sits relative to the hymns —
 * never a check that an id or label exists.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const PORT = 3159; // distinct: 3158 was the last taken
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

const GLORY = /^Glory to the Father/i;
const NOW   = /now and ever/i;
const BEATITUDE = /^(Blessed are|Rejoice)/i;
const THEOTOKION_K = /Protect(ion|ress) of Christians/i;

/**
 * The weekday kontakia shape, by position. Returns a reason string, else null.
 *   … Glory → [rubric] → day kontakion → Now → [rubric] → Theotokion-Kontakion (last)
 */
function weekdayShape(bl) {
  const k = bl.filter(b => b.section === 'Kontakia' && !/^pre-tris/.test(b.id));
  const hymns = k.filter(b => b.type === 'hymn');
  if (hymns.length < 2) return `only ${hymns.length} kontakion hymn(s)`;
  const last = hymns[hymns.length - 1];
  if (!THEOTOKION_K.test(last.text)) return `last kontakion is not the Theotokion: "${last.text.slice(0, 50)}"`;
  const dayK = hymns[hymns.length - 2];
  // The doxology governing a hymn is the nearest doxology before it, with
  // only rubrics between.
  const governing = (h) => {
    for (let i = k.indexOf(h) - 1; i >= 0; i--) {
      if (k[i].type === 'doxology') return k[i];
      if (k[i].type !== 'rubric') return null;
    }
    return null;
  };
  const g = governing(dayK);
  if (!g || !GLORY.test(g.text) || NOW.test(g.text)) return `the day's kontakion is not under a bare "Glory…" (${g ? g.text : 'none'})`;
  const n = governing(last);
  if (!n || !NOW.test(n.text) || GLORY.test(n.text)) return `the Theotokion is not under "Now and ever…" (${n ? n.text : 'none'})`;
  return null;
}

describe('Feature contract: weekday Glory/Now among the kontakia', () => {
  it('INV-1 — Beatitudes with no troparia end at "Rejoice…": nothing doxological after the last Beatitude', async () => {
    for (const q of ['', TYLER]) {
      const bl = await liturgy('2026-12-04', q);
      const third = bl.filter(b => b.section === 'Third Antiphon');
      assert.ok(!third.some(b => b.type === 'hymn' && b.id !== 'beat-open'),
        `precondition: 12-04 has no Beatitude troparia (${q || 'base'})`);
      const lastBeat = third.map(b => BEATITUDE.test(b.text || '')).lastIndexOf(true);
      assert.ok(lastBeat >= 0, 'Beatitudes present');
      assert.match(third[lastBeat].text, /^Rejoice/i, 'the last Beatitude is "Rejoice…"');
      const after = third.slice(lastBeat + 1).filter(b => GLORY.test(b.text || '') || NOW.test(b.text || ''));
      assert.deepEqual(after.map(b => b.text), [], `no Glory/Now after "Rejoice" (${q || 'base'})`);
    }
  });

  it('INV-2 — Beatitudes WITH troparia keep Glory → Trinity troparion and Now → Theotokion (Sunday)', async () => {
    const third = (await liturgy('2026-12-06', TYLER)).filter(b => b.section === 'Third Antiphon');
    const gi = third.findIndex(b => b.type === 'doxology' && GLORY.test(b.text));
    const ni = third.findIndex(b => b.type === 'doxology' && NOW.test(b.text) && !GLORY.test(b.text));
    assert.ok(gi >= 0 && ni > gi, 'Glory then Now present on a Sunday with troparia');
    assert.equal(third[gi + 1].type, 'hymn', 'a troparion is sung under the Glory');
    assert.equal(third[ni + 1].type, 'hymn', 'the Theotokion is sung under the Now');
  });

  it('INV-3 — weekday kontakia: Glory before the day\'s kontakion, Now before the closing Theotokion', async () => {
    for (const [date, q] of [['2026-12-01', ''], ['2026-12-04', TYLER], ['2026-12-01', TYLER], ['2027-10-30', '']]) {
      assert.equal(weekdayShape(await liturgy(date, q)), null, `${date} ${q || 'base'}`);
    }
  });

  it('INV-4 — on his own feast the patron\'s kontakion appears exactly once', async () => {
    const bl = await liturgy('2026-12-04', TYLER);
    const john = bl.filter(b => b.section === 'Kontakia' && b.type === 'hymn' && /illustrious hymnographer/i.test(b.text));
    assert.equal(john.length, 1);
  });

  it('INV-5 — the Pentecostarion is left alone: no connector on a Paschaltide weekday', async () => {
    const bl = await liturgy('2027-05-03', TYLER);
    const dox = bl.filter(b => b.section === 'Kontakia' && b.type === 'doxology');
    assert.deepEqual(dox.map(b => b.text), []);
  });
});
