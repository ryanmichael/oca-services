'use strict';

/**
 * Feature contract: every variable block names where its text came from
 * (GL-134).
 *
 * Filling the Antiochian layers (GL-128) and the oracle (GL-130) pair a hymn
 * with the SLOT in our render it belongs to. That slot is the block's source
 * address, `src` (server-lib/sources/src-address.js):
 *   { kind: 'node', file: '<path under variable-sources/>', path: [...] }
 *   { kind: 'row',  table: 'stichera' | 'troparia' | 'general_menaion' | 'blocks', ...positional key }
 *   { kind: 'code', file, name }   a hymn written into a module (not layerable)
 *
 * Checked on six dates of OCA (public) text: a Sunday, a Great Feast, a
 * Lenten weekday, a Saturday, a Pentecostarion Sunday and a leavetaking, in
 * Vespers, the Vigil, Matins and the Liturgy:
 *   - every VARIABLE block carries `src`. "Variable" is decided without `src`:
 *     a hymn, psalm verse or book-supplied response whose text is not one of
 *     the fixed texts (test/_shared/src-resolve.js isVariableBlock);
 *   - every `src` resolves to the block's text, read straight from the JSON
 *     file on disk or the oca.db row — not through the code that assigned it
 *     (base render, before any register conversion). The few stated
 *     derivations (verse marker, melody note, cue, Bright-Week tail, the
 *     koinonikon pair) are listed in matchesSource;
 *   - addresses at fixed POSITIONS name the right book and slot.
 *
 * `src` is metadata only: scripts/src-strip-snapshot.js shows a year render
 * with it stripped is byte-identical to one from before it existed.
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3180);  // unique across the suite — enforced by test/contracts/port-ledger.test.js
let serverProcess;

const { resolveSrc, matchesSource, isVariableBlock, norm } = require('../_shared/src-resolve.js');
const { DatabaseSync } = require('node:sqlite');

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, json });
      });
    }).on('error', reject);
  });
}

const dayBefore = (iso) => new Date(Date.parse(`${iso}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);

// The evening service is asked for by its civil date (the eve).
const CASES = [
  { date: '2026-10-25', what: 'a Sunday' },
  { date: '2026-12-25', what: 'a Great Feast (the Nativity)' },
  { date: '2026-03-11', what: 'a Lenten weekday' },
  { date: '2026-11-07', what: 'a Saturday' },
  { date: '2026-05-17', what: 'a Pentecostarion Sunday (the Blind Man)' },
  { date: '2026-11-25', what: 'a leavetaking (the Entry of the Theotokos)' },
];
const ROUTES = [
  { service: 'vespers', route: (c) => `/api/service?date=${dayBefore(c.date)}` },
  { service: 'vigil',   route: (c) => `/api/vigil?date=${dayBefore(c.date)}` },
  { service: 'matins',  route: (c) => `/api/matins?date=${c.date}` },
  { service: 'liturgy', route: (c) => `/api/liturgy?date=${c.date}` },
];

const renders = [];   // { c, service, blocks }
const cache = new Map();
async function render(url) {
  if (!cache.has(url)) {
    const r = await get(url);
    cache.set(url, r.status === 200 && Array.isArray(r.json?.blocks) ? r.json.blocks : null);
  }
  return cache.get(url);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe',
  });
  const deadline = Date.now() + 20000;
  let up = false;
  while (Date.now() < deadline) {
    try { await get('/healthz'); up = true; break; } catch (_) { await new Promise((r) => setTimeout(r, 300)); }
  }
  if (!up) throw new Error('server did not start');
  for (const c of CASES) {
    for (const r of ROUTES) {
      const blocks = await render(r.route(c));
      if (blocks) renders.push({ c, service: r.service, blocks });
    }
  }
});

after(() => { serverProcess?.kill(); });

describe('every variable block carries a source address that resolves to its text', () => {
  it('renders every service the six dates appoint, each with variable blocks', () => {
    const got = (s) => renders.filter(r => r.service === s);
    // Vespers and Matins every day; the Liturgy every day but the Lenten
    // weekday; a Vigil on the Nativity's eve at least.
    assert.equal(got('vespers').length, 6, 'six Vespers');
    assert.equal(got('matins').length, 6, 'six Matins');
    assert.ok(got('liturgy').length >= 5, `Liturgy on the non-Lenten dates (got ${got('liturgy').length})`);
    assert.ok(got('vigil').some(r => r.c.date === '2026-12-25'), 'the Nativity Vigil');
    for (const r of renders) {
      const n = r.blocks.filter(isVariableBlock).length;
      assert.ok(n >= 5, `${r.service} for ${r.c.what} (${r.c.date}) has only ${n} variable blocks — the check would be vacuous`);
    }
  });

  for (const c of CASES) {
    it(`${c.what} (${c.date}): no variable block without src, every src resolves`, () => {
      const missing = [];
      const wrong = [];
      for (const r of renders.filter(x => x.c === c)) {
        for (const b of r.blocks) {
          if (isVariableBlock(b) && !b.src) missing.push(`${r.service} ${b.id} [${b.section}]: ${norm(b.text).slice(0, 60)}`);
          if (!b.src) continue;
          const text = resolveSrc(b.src);
          if (!matchesSource(b.text, text)) {
            wrong.push(`${r.service} ${b.id} [${b.section}] ${JSON.stringify(b.src)}\n      block: ${norm(b.text).slice(0, 70)}\n      src:   ${text === undefined ? '(names nothing)' : norm(typeof text === 'string' ? text : JSON.stringify(text)).slice(0, 70)}`);
          }
        }
      }
      assert.deepEqual(missing, [], `variable blocks with no src:\n  ${missing.join('\n  ')}`);
      assert.deepEqual(wrong, [], `src that does not resolve to the block's text:\n  ${wrong.join('\n  ')}`);
    });
  }
});

describe('addresses at fixed positions name the right book and slot', () => {
  const blocksOf = (service, date) => renders.find(r => r.service === service && r.c.date === date)?.blocks || [];
  const byId = (blocks, id) => blocks.find(b => b.id === id);
  let db;
  before(() => { db = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'), { readOnly: true }); });
  after(() => db?.close());

  it('Saturday-evening Vespers: the first Lord-I-Call sticheron is the tone\'s first resurrectional sticheron', () => {
    const b = byId(blocksOf('vespers', '2026-10-25'), 'lic-hymn-v10');
    assert.ok(b, 'lic-hymn-v10 rendered');
    assert.equal(b.src.kind, 'node');
    assert.equal(b.src.file, 'octoechos.json');
    assert.match(b.src.path[0], /^tone[1-8]$/);
    assert.deepEqual(b.src.path.slice(1), ['saturday', 'vespers', 'lordICall', 'resurrectional', 'hymns', 0]);
  });

  it('Saturday-evening Vespers: the Glory troparion is the Sunday saint\'s own troparia row', () => {
    const b = byId(blocksOf('vespers', '2026-10-25'), 'troparion-glory');
    assert.ok(b, 'troparion-glory rendered');
    assert.equal(b.src.kind, 'row');
    assert.equal(b.src.table, 'troparia');
    assert.equal(b.src.type, 'troparion');
    const comm = db.prepare('SELECT month, day FROM commemorations WHERE id = ?').get(b.src.commemoration);
    assert.deepEqual([comm.month, comm.day], [10, 25], 'a commemoration of 10-25');
  });

  it('the Nativity Liturgy: the first troparion and the kontakion are the feast file\'s', () => {
    const lit = blocksOf('liturgy', '2026-12-25');
    for (const id of ['trop-0', 'kont-0']) {
      const b = byId(lit, id);
      assert.ok(b, `${id} rendered`);
      assert.equal(b.src.kind, 'node', id);
      assert.equal(b.src.file, 'great-feast-variants.json', id);
    }
  });

  it('the Lenten weekday: the Lord-I-Call stichera come from the Triodion\'s stored day', () => {
    const lic = blocksOf('vespers', '2026-03-11').filter(b => b.section === 'Lord, I Have Cried' && b.type === 'hymn' && b.source === 'triodion');
    assert.ok(lic.length >= 3, `Triodion stichera rendered (got ${lic.length})`);
    for (const b of lic) {
      assert.equal(b.src.kind, 'row', b.id);
      assert.equal(b.src.table, 'blocks', b.id);
      assert.equal(b.src.section, 'lordICall', b.id);
    }
  });
});
