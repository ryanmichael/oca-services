'use strict';

/**
 * Feature contract: the Coming-church interest beacon.
 * Spec: features/church-list.md (INV-23)
 *
 * Choosing a church we can't serve yet sends GET/POST /api/interest?church=<id>.
 * It is count-only: 204, nothing stored, one log line for a Coming id and none
 * for anything else. The value arrives from anyone on the internet, so it must
 * never reach a log as sent.
 *
 * These read the server's real stdout and stderr, not a mock logger.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3168); // distinct: see sibling contract tests for the port ledger
const BASE = `http://localhost:${PORT}`;

const MARKER = 'HOSTILE-c0ffee-91d7';
const INTEREST_LINE = /^\[interest\] church=(.*)$/;

let serverProcess;
let out = '';   // stdout + stderr since boot

async function waitForServer(maxMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { if ((await fetch(`${BASE}/api/translations`)).ok) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`server did not start on :${PORT}`);
}

/** Send one beacon; return the response and every log line it caused. */
async function beacon(query, { method = 'GET' } = {}) {
  const mark = out.length;
  const res = await fetch(`${BASE}/api/interest${query}`, { method, body: method === 'POST' ? 'ignored' : undefined });
  const body = await res.text();
  await new Promise(r => setTimeout(r, 150)); // let the child's output arrive
  const lines = out.slice(mark).split('\n').filter(Boolean);
  return { res, body, lines, interest: lines.filter(l => INTEREST_LINE.test(l)) };
}

function assertSilent204(r, what) {
  assert.equal(r.res.status, 204, `${what}: status ${r.res.status}`);
  assert.equal(r.body, '', `${what}: has a body`);
  assert.equal(r.res.headers.get('set-cookie'), null, `${what}: sets a cookie`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT,
    // Info-level logging stays on, so the request logger's own line is part of
    // what is checked for a leaked value.
    env: { ...process.env, PORT: String(PORT), LOG_LEVEL: 'info' },
    stdio: 'pipe',
  });
  serverProcess.stdout.on('data', d => { out += d; });
  serverProcess.stderr.on('data', d => { out += d; });
  await waitForServer();
});

after(() => { if (serverProcess) serverProcess.kill(); });

describe('Interest beacon', () => {

  it('INV-23: a Coming church → 204 and exactly one [interest] line, by GET or by beacon POST', async () => {
    // FALSIFIED BY: removing the console.log in api-interest.js.
    const coming = require('../../server-lib/overlays/churches').getChurches()
      .filter(c => c.readiness === 'coming').map(c => c.id);
    assert.ok(coming.includes('antiochian'), 'antiochian is not Coming');
    for (const id of coming) {
      const r = await beacon(`?church=${id}`);
      assertSilent204(r, id);
      assert.deepEqual(r.interest, [`[interest] church=${id}`], `${id}: wrong log lines`);
    }
    const p = await beacon('?church=serbian', { method: 'POST' });
    assertSilent204(p, 'POST serbian');
    assert.deepEqual(p.interest, ['[interest] church=serbian']);
  });

  it('INV-23: a ready church, an unknown id or no id → 204 and no line', async () => {
    // FALSIFIED BY: logging every value that arrives.
    for (const q of ['?church=oca', '?church=rocor', '?church=oca-myrrhbearers', '?church=hapgood',
                     '?church=nowhere', '?church=', '', '?church=antiochianX', '?church=ANTIOCHIAN',
                     '?church=antiochian%20', '?other=antiochian']) {
      const r = await beacon(q);
      assertSilent204(r, q || '(no query)');
      assert.deepEqual(r.interest, [], `${q}: logged ${JSON.stringify(r.interest)}`);
    }
  });

  it('INV-23: a hostile value never reaches stdout or stderr', async () => {
    // FALSIFIED BY: logging the raw value (`church=${church}`) for a known id
    // prefix, or for every value.
    const hostile = [
      `antiochian\n[interest] church=${MARKER}`,
      `<script>${MARKER}</script>`,
      `${MARKER}`,
      `antiochian${MARKER}`,
      `../../${MARKER}`,
    ];
    for (const v of hostile) {
      for (const method of ['GET', 'POST']) {
        const r = await beacon(`?church=${encodeURIComponent(v)}`, { method });
        assertSilent204(r, `${method} ${JSON.stringify(v)}`);
        assert.deepEqual(r.interest, [], `${method} ${JSON.stringify(v)}: logged an interest line`);
      }
    }
    // Duplicate parameters: the first wins, and still only by exact match.
    const dup = await beacon(`?church=${MARKER}&church=antiochian`);
    assert.deepEqual(dup.interest, []);
    assert.ok(!out.includes(MARKER), 'a value sent to /api/interest appears in the server output');
    assert.ok(out.includes('"path":"/api/interest"'), 'the probe is blind: the request logger never wrote a line');
  });
});
