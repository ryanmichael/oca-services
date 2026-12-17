/**
 * Feature contract: St George's hymns stay with St George, not with Thursday
 * of Thomas week (GL-002)
 *
 * In 2026 Pascha fell on April 12, so St George (04-23) fell on Thursday of
 * Thomas week (Pascha + 11). The OCA service texts for that date print the
 * Pentecostarion and St George's Menaion service together, and the whole file
 * was loaded into `blocks` under the MOVABLE key
 * `pentecostarion.week.2.thursday`. The weekday Pentecostarion generator asks
 * that key for the Lord-I-Call Glory, so every later year sang St George's
 * doxastikon "As a tiller of the earth" on Thursday of Thomas week: 2027-05-12
 * eve, three weeks after his day. In 2026 his own commemoration's Glory
 * overrode it with the same text, so the scrape year never showed it.
 *
 * Fixed by storage/migrations/2026-12-15-pentecostarion-week2-thursday-st-george.sql
 * (38 rows; ledger audit/pentecostarion-week2-thursday-george-removed.json).
 * The data-side drift guard is `npm run audit:movable-projection`, bucket
 * `menaion-in-movable`.
 *
 * Assertions read the Glory by POSITION: the hymn between the "Glory to the
 * Father…" doxology and the "Now and ever…" doxology at Lord I Call. Not the
 * label: the leaked Glory carried no label at all.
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
const PORT = offsetPort(3192);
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
 * The Lord-I-Call hymns sung at or after "Glory to the Father…": the Glory
 * slot, or the joined Glory-and-Now slot when the day has no doxastikon.
 */
function gloryAndAfter(blocks) {
  const lic = blocks.filter(b => b.section === 'Lord, I Have Cried');
  const i = lic.findIndex(b => b.type === 'doxology' && /^Glory to the Father/i.test(b.text || ''));
  if (i < 0) return null;
  return lic.slice(i + 1).filter(b => b.type === 'hymn');
}

/** The distinct Glory slot: one hymn between "Glory…" and "Now and ever…". */
function glorySlot(blocks) {
  const lic = blocks.filter(b => b.section === 'Lord, I Have Cried');
  const i = lic.findIndex(b => b.type === 'doxology'
    && /^Glory to the Father/i.test(b.text || '') && !/now and ever/i.test(b.text || ''));
  if (i < 0) return { error: 'no distinct "Glory to the Father…" doxology at Lord I Call' };
  const between = [];
  let j = i + 1;
  for (; j < lic.length && lic[j].type !== 'doxology'; j++) between.push(lic[j]);
  const hymns = between.filter(b => b.type === 'hymn');
  if (hymns.length !== 1) return { error: `${hymns.length} hymns between Glory and Now-and-ever, want 1` };
  if (!lic[j] || !/^Now and ever/i.test(lic[j].text || '')) {
    return { error: 'the Glory hymn is not followed by the "Now and ever…" doxology' };
  }
  return { hymn: hymns[0] };
}

// Thursday of Thomas week in years St George is NOT on it (the API date is
// the civil evening before). 2027: George is a Lenten Friday (04-23);
// 2028: Thomas Sunday; 2029: Monday of the Myrrhbearers' week… none of them
// puts him on Pascha + 11.
const THOMAS_THURSDAY_EVES = ['2027-05-12', '2028-04-26', '2029-04-18'];

const TILLER = /As a tiller of the earth/i;

describe('Feature contract: St George\'s hymns stay with St George (GL-002)', () => {
  for (const edition of EDITIONS) {
    const tag = edition ? 'Tyler' : 'base';

    it(`INV-1 (${tag}): Thursday of Thomas week sings no St George hymn at or after the Lord-I-Call Glory`, async () => {
      const failures = [];
      for (const date of THOMAS_THURSDAY_EVES) {
        const blocks = await vespers(date, edition);
        const tail = gloryAndAfter(blocks);
        if (!tail) { failures.push(`${date}: no "Glory to the Father…" at Lord I Call`); continue; }
        if (tail.length === 0) failures.push(`${date}: nothing sung after "Glory to the Father…"`);
        for (const h of tail) {
          if (TILLER.test(h.text || '') || /George/.test(h.text || '')) {
            failures.push(`${date}: ${h.id} sings St George — "${String(h.text).slice(0, 60)}"`);
          }
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });

    it(`INV-2 (${tag}): no hymn anywhere in those Vespers names St George`, async () => {
      const failures = [];
      for (const date of THOMAS_THURSDAY_EVES) {
        for (const b of await vespers(date, edition)) {
          if (b.type === 'hymn' && /George/.test(b.text || '')) {
            failures.push(`${date}: ${b.id} (${b.section}) — "${String(b.text).slice(0, 60)}"`);
          }
        }
      }
      assert.deepEqual(failures, [], failures.join('\n'));
    });

    it(`INV-3 (${tag}): St George's own eve (2026-04-22) still sings his Tone-6 doxastikon in the Glory slot`, async () => {
      const slot = glorySlot(await vespers('2026-04-22', edition));
      assert.ok(!slot.error, `2026-04-22: ${slot.error}`);
      assert.equal(slot.hymn.tone, 6, `Glory is Tone ${slot.hymn.tone}, want 6`);
      assert.match(String(slot.hymn.text || '').trim(), TILLER,
        `Glory is "${String(slot.hymn.text || '').slice(0, 60)}"`);
    });
  }
});
