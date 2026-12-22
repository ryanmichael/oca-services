/**
 * Feature contract: a Pauline epistle to a PERSON is announced without the
 * article — "to Timothy", "to Titus", "to Philemon" — and one to a church
 * keeps it — "to the Corinthians".
 *
 * Source: OCA's Sluzhebnik (St Tikhon's Seminary Press,
 * reference/sluzhebnik_sts_3liturgies.pdf), Liturgy of St Basil, p. 114:
 * "(If Corinthians or Timothy) ...the first (or second) Epistle of the holy
 * Apostle Paul to (the) ___". The bracketed article is there for the
 * Corinthians and not for Timothy.
 *
 * announceEpistleBook() (server-lib/sources/liturgy-from-orthocal.js) put
 * "to the" before every addressee, so the Liturgy read "to the Timothy" on
 * ~50 days a year. The Theophany Royal Hours had the same fault and was fixed
 * on its own (royal-hours-theophany-fixed.json `announce`, 8ea62e3).
 *
 * POSITIONAL: the reader's announcement lines in the Epistle Reading, in
 * order — not block ids. 2027-01-11 reads a church epistle and a personal one
 * on the same day, so a fix that drops the article everywhere fails too.
 * No Philemon reading falls in data/orthocal/ (2025–2029); it shares the rule.
 *
 * Fails on the pre-fix render (5a6d529): "…Paul to the Timothy."
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3250); // unique across the suite — enforced by port-ledger.test.js
const TYLER = 'st-john-damascus-tyler';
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
    try { await get('/healthz'); return; } catch (_) {
      await new Promise(r => setTimeout(r, 300));
    }
  }
  throw new Error(`Server did not start on :${PORT} within ${maxMs}ms`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  serverProcess.stderr.on('data', (d) => {
    const msg = d.toString();
    if (msg.includes('Error') && !msg.includes('EADDRINUSE')) console.error('[server stderr]', msg);
  });
  await waitForServer();
});

after(() => { if (serverProcess) serverProcess.kill(); });

/** The reader's "The reading from …" lines in the Epistle Reading, in order. */
async function epistleAnnouncements(date, translation) {
  const q = translation ? `&translation=${translation}` : '';
  const { status, json } = await get(`/api/liturgy?date=${date}${q}`);
  assert.equal(status, 200, `/api/liturgy ${date} ${translation || 'base'}`);
  return json.blocks
    .filter(b => b.section === 'Epistle Reading' && b.speaker === 'reader'
      && /^The reading from /.test(b.text || ''))
    .map(b => b.text);
}

const PAUL = 'The reading from the Epistle of the Holy Apostle Paul to';

describe('Epistle announcement: a letter to a person takes no article', () => {
  it('INV-1: 1 Timothy (Sunday of Zacchaeus 2027-02-07) — "to Timothy", base and Tyler', async () => {
    for (const tr of [null, TYLER]) {
      assert.deepEqual(await epistleAnnouncements('2027-02-07', tr),
        [`${PAUL} Timothy.`], tr || 'base');
    }
  });

  it('INV-2: Titus (weekday 2027-01-14) — "to Titus"', async () => {
    assert.deepEqual(await epistleAnnouncements('2027-01-14'), [`${PAUL} Titus.`]);
  });

  it('INV-3: a church keeps the article beside a person (2027-01-11: 2 Corinthians, then 2 Timothy)', async () => {
    assert.deepEqual(await epistleAnnouncements('2027-01-11'),
      [`${PAUL} the Corinthians.`, `${PAUL} Timothy.`]);
  });
});
