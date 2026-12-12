/**
 * Feature contract: the Vespers Troparia's "Glory" is never dropped
 *
 * Spec: features/troparia-glory-before-now.md
 *
 * Caught in church, Tyler, 2026-12-09 (Daily Vespers, Martyrs Menas,
 * Hermogenes and Eugraphus): the page printed "Now and ever…" between the
 * saint's troparion and the Dismissal Theotokion, and the choir sang "Glory to
 * the Father… now and ever…". The choir was right. With one troparion there is
 * nothing at the Glory, so "Glory… now and ever" is said as one verse. The
 * Aposticha had the same defect a week earlier (aposticha-glory-before-now).
 *
 * Before the fix 229 of 365 evenings (2026-12..2027-11) printed the Now alone:
 * every weekday Daily Vespers, the afterfeast/forefeast weekday evenings, Bright
 * Week, and the Soul Saturday eve.
 *
 * The assertion is POSITIONAL, not a label check: walking the Troparia's
 * doxology blocks in order, "Glory to the Father" must be said exactly once
 * at or before the block that says "now and ever". The id `trop-now-label` was
 * right before the fix; its text and what preceded it were wrong.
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
const PORT = offsetPort(3164); // distinct: see sibling contract tests for the port ledger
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

const troparia = async (date, q = '') => {
  const d = (await get(`/api/service?date=${date}${q}`)).json;
  return { serviceType: d.serviceType, tr: d.blocks.filter(b => b.section === 'Troparia') };
};

const GLORY = /^Glory to the Father/i;
const NOW = /now and ever/i;

/**
 * The positional rule. Returns a reason string on violation, else null.
 * A section with no "now and ever" (a Vigil's feast troparion thrice) passes.
 */
function gloryOnceBeforeNow(tr) {
  const dox = tr.filter(b => b.type === 'doxology');
  const nowIdx = dox.findIndex(b => NOW.test(b.text));
  if (nowIdx < 0) return null;
  const glories = dox.slice(0, nowIdx + 1).filter(b => GLORY.test(b.text)).length;
  if (glories === 0) return `"${dox[nowIdx].text}" with no "Glory to the Father" before it`;
  if (glories > 1) return `"Glory to the Father" said ${glories} times before "now and ever"`;
  return null;
}

function addDays(iso, n) {
  return new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
}

describe('Feature contract: Troparia "Glory" before "Now and ever"', () => {
  it('INV-1: 2026-12-09 eve (the night it was caught) says "Glory… now and ever" over the Theotokion, base and Tyler', async () => {
    for (const q of ['', TYLER]) {
      const { serviceType, tr } = await troparia('2026-12-09', q);
      assert.equal(serviceType, 'dailyVespers', `serviceType ${q || 'base'}`);
      const hymns = tr.filter(b => b.type === 'hymn');
      assert.equal(hymns.length, 2, 'saint, then Theotokion');
      assert.match(hymns[0].text, /fiery ragings/);
      const i = tr.findIndex(b => b.id === 'trop-now-label');
      assert.equal(i, 1, 'the Glory/Now verse sits between the two hymns');
      assert.match(tr[i].text, /^Glory to the Father.*now and ever/is, `label text ${q || 'base'}`);
      assert.match(tr[i + 1].text, /^O Pure Theotokos and gate of eternal life/);
      assert.ok(!tr.some(b => b.id === 'trop-glory-label'), 'no separate Glory line');
    }
  });

  it('INV-2: an afterfeast weekday sings the saint, then "Glory… now and ever", then the Feast', async () => {
    const { tr } = await troparia('2027-01-10');
    const i = tr.findIndex(b => b.id === 'trop-now-label');
    assert.match(tr[i].text, /^Glory to the Father.*now and ever/is);
    assert.match(tr[i + 1].label, /Afterfeast of the Theophany/);
  });

  it('INV-3: a Saturday eve with the saint at the Glory is unchanged — Glory, saint, then "Now and ever" alone', async () => {
    for (const q of ['', TYLER]) {
      const { tr } = await troparia('2026-12-12', q);
      const g = tr.findIndex(b => b.id === 'trop-glory-label');
      const n = tr.findIndex(b => b.id === 'trop-now-label');
      assert.ok(g > 0 && n === g + 2, `${q || 'base'}: Resurrection, Glory, saint, Now`);
      assert.equal(tr[n].text, 'Now and ever and unto ages of ages. Amen.', 'Now stays Now alone');
    }
  });

  it('INV-4: every evening of the year says "Glory" exactly once at or before "now and ever", base and Tyler', async () => {
    const bad = [];
    for (let i = 0; i < 365; i++) {
      const date = addDays('2026-12-01', i);
      for (const q of ['', TYLER]) {
        const { tr } = await troparia(date, q);
        const why = gloryOnceBeforeNow(tr);
        if (why) bad.push(`${date} ${q ? 'Tyler' : 'base'}: ${why}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  it('INV-5: the rule itself can fail — the pre-fix shape and a doubled Glory are both rejected', () => {
    const preFix = [
      { id: 'troparion-1', type: 'hymn', text: 'Having slain the fiery ragings' },
      { id: 'trop-now-label', type: 'doxology', text: 'Now and ever and unto ages of ages. Amen.' },
      { id: 'troparion-now', type: 'hymn', text: 'O Pure Theotokos' },
    ];
    assert.notEqual(gloryOnceBeforeNow(preFix), null);
    const doubled = [
      { id: 'trop-glory-label', type: 'doxology', text: 'Glory to the Father, and to the Son, and to the Holy Spirit.' },
      { id: 'troparion-glory', type: 'hymn', text: 'x' },
      { id: 'trop-now-label', type: 'doxology', text: 'Glory to the Father, and to the Son, and to the Holy Spirit, now and ever and unto ages of ages. Amen.' },
    ];
    assert.notEqual(gloryOnceBeforeNow(doubled), null);
  });
});
