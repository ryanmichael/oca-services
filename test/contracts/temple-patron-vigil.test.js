'use strict';

/**
 * Feature contract: a temple keeps its patron at vigil rank.
 *
 * St John of Damascus is six-stichera in the general calendar, so the eve of
 * 12-04 rendered an ordinary weekday DAILY VESPERS — no Litya, no Entrance,
 * three stichera. The parish whose temple he is serves "GV w/Litya for
 * Patronal Feast (St John of Damascus)" (choir blast 2026-11-11), which is the
 * ordinary rule: a temple keeps its own patron with vigil rank.
 *
 * Before this there was only a DOWNGRADE path — `opts.skipVigil`, by which a
 * menaionServiceSet lets a parish render a vigil-rank feast as Daily Vespers.
 * `opts.elevateVigil` is its mirror, and is only ever set from
 * `rubrics.temple`, so no other parish's 12-04 moves.
 *
 * SCOPE, STATED. This fixes the SHAPE only. Whether the patron should also
 * become the day's PRINCIPAL — he is not; Greatmartyr Barbara shares 12-04 and
 * leads — is deliberately NOT decided here. Forcing it via principalOverrides
 * was tried and reverted: it relabelled all five of Barbara's stichera as
 * John's. The director has not yet sent the music for this feast ("Music for
 * the two above feasts will be posted soon"), so there is no oracle for the
 * content split. Shape now, content when the packet arrives.
 *
 * DECIDED 2026-11-30, when the packet came (docs/choir-packets/2026-11-30):
 * the patron IS principal on his own day and the other saints are dropped
 * ("follow Connie" — her Lord-I-Call is St John ×6, no Barbara). The
 * relabelling seen with principalOverrides was a DATA mis-key: Barbara's four
 * Lambertsen stichera sat on John's row (2471); they now live on 2470.
 * See features/patron-of-temple.md INV-6. INV-4 below keeps its original
 * guard — no label may lie about the text — under the decided content.
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3143); // unique across the suite — enforced by port-ledger.test.js
const TYLER = '&translation=st-john-damascus-tyler';
const PATRON_EVE = '/api/service?date=2026-12-03&service=vespers';   // eve of 12-04
const PLAIN_EVE  = '/api/service?date=2026-12-01&service=vespers';   // ordinary weekday

function get(u) {
  return new Promise((res, rej) => {
    http.get(`http://localhost:${PORT}${u}`, (r) => {
      let d = ''; r.on('data', c => d += c);
      r.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (_) {} res(j); });
    }).on('error', rej);
  });
}
async function waitForServer(maxMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    try { await get('/'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
  }
  throw new Error('server did not start');
}
let serverProcess;
before(async () => {
  serverProcess = spawn('node', ['server.js'],
    { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
  await waitForServer();
});
after(() => { if (serverProcess) serverProcess.kill(); });

const litya = (bs) => bs.filter(b => /litya/i.test((b.id || '') + (b.section || ''))).length;
const hasEntrance = (bs) => bs.some(b => /Entrance/i.test(b.section || ''));

describe('Feature contract: the temple patron is kept at vigil rank', () => {

  it('INV-1: the patron\'s eve is Great Vespers WITH a Litya, for the parish', async () => {
    // FALSIFIED BY: dropping `opts.elevateVigil` from the branch in
    // calendar/entry.js — the Litya count goes to 0 and the Entrance vanishes.
    const bs = (await get(PATRON_EVE + TYLER)).blocks;
    assert.ok(litya(bs) > 0, 'the patronal feast must have a Litya');
    assert.ok(hasEntrance(bs), 'and an Entrance, i.e. Great Vespers not Daily');
  });

  it('INV-2: the OCA base is untouched on the same date', async () => {
    // The elevation is PARISH-scoped by construction: it is read from
    // rubrics.temple, which only a parish overlay carries. A global change here
    // would move 12-04 for every parish that does not have him as patron.
    const bs = (await get(PATRON_EVE)).blocks;
    assert.equal(litya(bs), 0, 'base must stay Daily Vespers');
    assert.ok(!hasEntrance(bs));
  });

  it('INV-3: an ordinary weekday eve is NOT elevated for the parish', async () => {
    // Guards the guard: if the date comparison were broken open — always true —
    // INV-1 would pass while every weekday became a vigil. 12-01 is an
    // ordinary December weekday for this parish.
    const bs = (await get(PLAIN_EVE + TYLER)).blocks;
    assert.equal(litya(bs), 0, 'only the patron\'s own day is elevated');
  });

  it('INV-4: the patron alone at Lord-I-Call, and no label lies about its text', async () => {
    // Was "both saints keep their own labels" while the content split was
    // undecided. Decided 2026-11-30 (packet + user): the patron's day is his.
    // The original guard stays: forcing the principal once relabelled
    // Barbara's hymns as John's, so assert each hymn's TEXT, not its label.
    const bs = (await get(PATRON_EVE + TYLER)).blocks;
    const hymns = bs.filter(b => /^lic-hymn-v\d+$/.test(b.id));
    assert.ok(hymns.length >= 6, `Great Vespers widens Lord-I-Call (got ${hymns.length})`);
    for (const h of hymns) {
      assert.doesNotMatch(h.text || '', /Barbara|Juliana/, `another saint's hymn on the patron's day: ${(h.text || '').slice(0, 60)}`);
      assert.match(h.label || '', /John/, 'and it says whose it is');
    }
  });

  it('INV-5: the patronal eve is Great Vespers ALONE — dismissal, no Matins, no vigil row', async () => {
    // The elevation gives the eve VIGIL rank, and a vigil-rank eve hands over
    // to Matins unless the parish lists the day in greatVespersAloneOn. Tyler
    // serves "Great Vespers w/litya for Patronal Feast Day" with no Matins
    // (rector's schedule 2026-12-01; choir site "Great Vespers w/Litya 12/3"),
    // so 12-4 is listed. Before that, the eve ended "Matins follows
    // immediately" with no dismissal and was titled "All-Night Vigil".
    // FALSIFIED BY: removing 12-4 from Tyler's parish_rubrics
    // greatVespersAloneOn, or dropping the servedAlone check in for-date.js's
    // serviceTitle.
    const r = await get(PATRON_EVE + TYLER);
    const bs = r.blocks;
    assert.ok(!bs.some(b => b.id === 'vigil-to-matins'), 'no hand-over to Matins');
    assert.equal(bs.at(-1).id, 'dis-amen', 'ends with the Vespers dismissal');
    assert.ok(bs.some(b => b.id === 'dis-proper'), 'Vespers dismissal present');
    assert.ok(bs.some(b => b.id === 'bob-psalm33'), 'Blessing of the Loaves kept');
    // "Great Vespers w/Litya" is how the parish names it; the title says so
    // because the page prints a Litya section (added 2026-12-03).
    assert.ok(bs.some(b => b.section === 'The Litya'), 'the Litya is served');
    assert.equal(r.serviceName, 'Great Vespers with Litya', 'titled as served, not "All-Night Vigil"');

    const days = await get(`/api/days?from=2026-12-03&to=2026-12-03${TYLER}`);
    assert.equal(days[0].services.greatVespers, true, 'day list: Great Vespers row');
    assert.ok(!days[0].services.allNightVigil, 'day list: no vigil row');
    assert.equal(days[0].vespersLitya, true, 'day list: the row is named "with Litya"');
  });
});
