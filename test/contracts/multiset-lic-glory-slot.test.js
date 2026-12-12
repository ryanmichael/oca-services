/**
 * Feature contract: the Glory slot of a multi-set Lord-I-Call block (N17)
 *
 * A St Sergius Menaion day for a simple saint prints the saint's stichera, then
 * "Glory… now and ever…: Theotokion", then "Other Theotokia" and a
 * Stavrotheotokion. The parser tagged the extras `alternative-set` /
 * `stavrotheotokion` and the assembler skips them, but order=0, the doxastikon
 * slot, was never tagged. It held the day's Theotokion on 18 of the 65
 * commemorations with this shape, so 17 evenings of 2026 sang a Theotokion
 * under "Glory to the Father…" credited to the saint, then a second Theotokion
 * under "Now and ever…". audit:date was 0/0/0 on all of them.
 *
 * Fix (data only, 2026-11-30): the 18 rows moved to a free order and were
 * tagged `alternative-set`, the 12-02 Zephaniah precedent (8448fef). Ledger:
 * audit/multiset-lic-glory-triage.json. The weekday branch in for-date.js then
 * renders one combined "Glory… now and ever…" over a single Theotokion.
 *
 * Asserts POSITION: what follows the Glory, how many doxologies, how many
 * hymns after them. A label check would pass every one of these dates broken,
 * because each mis-keyed row carried the saint's own label.
 *
 * Falsified 2026-11-30 by swapping in the pre-fix DB: all three fail (INV-1
 * first on 02-04 eve; the whole-year render had all 17 eves split Glory / Now
 * with the Theotokion under Glory). Restored DB byte-identical afterwards.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3153); // distinct: 3152 was the last taken
const VARIANTS = { base: '', tyler: '&translation=st-john-damascus-tyler' };
let serverProcess;

const LEDGER = JSON.parse(fs.readFileSync(path.join(ROOT, 'audit', 'multiset-lic-glory-triage.json'), 'utf8'));
const MISKEYED = LEDGER.rows.filter(r => r.verdict === 'theotokion');

// Civil evenings of 2026 that sang one of the 18 rows at the Glory before the
// fix (measured by a whole-year render, base and Tyler). comm 1083 (05-31) is
// not here: in 2026 that evening is Pentecost and the Menaion is not read.
const EVES = [
  '2026-02-04', '2026-02-06', '2026-05-19', '2026-05-21', '2026-05-22', '2026-05-26',
  '2026-05-29', '2026-06-02', '2026-06-04', '2026-06-09', '2026-06-19', '2026-06-26',
  '2026-11-25', '2026-12-01', '2026-12-15', '2026-12-17', '2026-12-18',
];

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

const norm = (s) => (s || '').replace(/[\s*\/]+/g, ' ').trim();
const lic = async (date, q) =>
  (await get(`/api/service?service=vespers&date=${date}${q}`)).json.blocks
    .filter(b => b.section === 'Lord, I Have Cried');

function openDb() {
  const { DatabaseSync } = require('node:sqlite');
  return new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'), { readOnly: true });
}

describe('Multi-set Lord-I-Call: no Theotokion in the Glory slot (N17)', () => {
  it('INV-1: each affected eve ends Lord-I-Call on ONE "Glory… now and ever…" and ONE hymn, never a mis-keyed row', async () => {
    const db = openDb();
    const texts = MISKEYED.map(r => norm(db.prepare('SELECT text FROM stichera WHERE id = ?').get(r.id).text));
    db.close();
    for (const date of EVES) {
      for (const [v, q] of Object.entries(VARIANTS)) {
        const blocks = await lic(date, q);
        const dox = blocks.filter(b => b.type === 'doxology');
        assert.equal(dox.length, 1, `${date} ${v}: one doxology, not a split Glory / Now`);
        assert.match(dox[0].text, /^Glory to the Father.*now and ever/is, `${date} ${v}: carrying both halves`);
        const tail = blocks.slice(blocks.indexOf(dox[0]) + 1).filter(b => b.type === 'hymn');
        assert.equal(tail.length, 1, `${date} ${v}: exactly one hymn after the doxology`);
        for (const b of blocks.filter(x => x.type === 'hymn')) {
          const t = norm(b.text);
          assert.ok(!texts.some(m => t.startsWith(m.slice(0, 60))),
            `${date} ${v}: Lord-I-Call sings a re-keyed Theotokion — "${t.slice(0, 60)}"`);
        }
      }
    }
  });

  it('INV-2: the 18 re-keyed rows stay out of order=0 and stay tagged (reverting one fails here and in D26)', () => {
    const db = openDb();
    for (const r of MISKEYED) {
      const row = db.prepare('SELECT "order" AS ord, group_role AS role FROM stichera WHERE id = ?').get(r.id);
      assert.ok(row, `stichera #${r.id} still exists (tag, never delete)`);
      assert.equal(row.ord, r.fix.to.order, `#${r.id} order`);
      assert.equal(row.role, 'alternative-set', `#${r.id} group_role`);
    }
    db.close();
    const rule = require(path.join(ROOT, 'audit', 'rules', 'D-structure', 'D26-multiset-lic-glory-triaged.js'));
    assert.deepEqual(rule.check().map(f => f.message), [], 'D26 reports nothing');
  });

  it('INV-3: the ledger covers the whole population it was built from', () => {
    // A ledger "doxastikon" entry whose row has since left order=0 is stale;
    // a "theotokion" entry must point at a row that is no longer at order=0.
    const db = openDb();
    for (const r of LEDGER.rows) {
      const row = db.prepare('SELECT "order" AS ord, group_role AS role, commemoration_id AS cid FROM stichera WHERE id = ?').get(r.id);
      assert.ok(row, `ledger row #${r.id} exists`);
      assert.equal(row.cid, r.commemorationId, `#${r.id} commemoration`);
      if (r.verdict === 'doxastikon') assert.ok(row.ord === 0 && row.role == null, `#${r.id} is still the untagged Glory`);
      else assert.notEqual(row.ord, 0, `#${r.id} left the Glory slot`);
    }
    db.close();
  });
});
