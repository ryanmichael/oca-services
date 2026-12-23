/**
 * Contract: the day list and search offer the services an Antiochian parish
 * serves on each date, not the OCA's (GL-091).
 *
 *   INV-1  A vigil-rank eve the Antiochian usage does not keep as a vigil
 *          (Pentecost eve 2027) is GREAT VESPERS on its list, and every route
 *          agrees: /api/vigil refuses it and /api/service titles it Great
 *          Vespers, not "All-Night Vigil". The OCA and Tyler keep the vigil.
 *          (rubrics.vespers.allNightVigilOnlyOn, server-lib/sources/calendar.js)
 *   INV-2  The two vigils it does keep: St Raphael's eve (its calendar layer
 *          appoints the vigil; not a listed day) and Nativity Eve (listed).
 *   INV-3  A weekday Theophany Eve: Vespers was the Vesperal Liturgy's, so the
 *          evening offers neither a vigil nor a second Great Vespers.
 *   INV-4  Thanksgiving: the Antiochian list offers that day's Liturgy and no
 *          Akathist, on the Wednesday or the Thursday; the OCA keeps both days.
 *          Search still finds the Akathist, with no date to open.
 *   INV-5  Every row the Antiochian list names as a day's service
 *          (feastService) is one it offers on that date, through 2027.
 *   INV-6  Only the Antiochian year is cut to those two vigils: the OCA, Tyler
 *          and ROCOR years keep theirs (the knob is set by Antiochian alone).
 *
 * Run: node --test test/contracts/antiochian-day-list.test.js
 */

'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3266);  // unique across the suite — enforced by test/contracts/port-ledger.test.js

const get = (p) => new Promise((resolve, reject) => {
  http.get(`http://localhost:${PORT}${p}`, (res) => {
    let data = '';
    res.on('data', c => { data += c; });
    res.on('end', () => { let json = null; try { json = JSON.parse(data); } catch (_) {} resolve({ status: res.statusCode, json }); });
  }).on('error', reject);
});

const TR = { oca: '', tyler: '&translation=st-john-damascus-tyler', rocor: '&translation=rocor',
             antiochian: '&translation=antiochian' };

/** The services a day's row offers, as a sorted list of keys. */
async function offered(date, who) {
  const { json } = await get(`/api/days?from=${date}&to=${date}${TR[who]}`);
  return Object.entries(json[0].services).filter(([, v]) => v).map(([k]) => k).sort();
}

// The knob itself, on the calendar entry every route reads (no server).
describe('rubrics.vespers.allNightVigilOnlyOn on the calendar entry (GL-091)', () => {
  const { getCalendarEntry } = require('../../server-lib/sources/calendar');
  const ONLY = (days) => ({ vespers: { allNightVigilOnlyOn: days } });

  it('an empty list keeps every vigil, as no rubric does', () => {
    // Pentecost 2027: a vigil-rank day. A parish whose saved rubrics hold the
    // registry default ([]) must not lose its vigils.
    assert.equal(getCalendarEntry('2027-06-20', 'new', { rubrics: ONLY([]) }).vespers.servedAlone, undefined);
    assert.equal(getCalendarEntry('2027-06-20', 'new', { rubrics: ONLY(['12-25']) }).vespers.servedAlone, true);
  });

  it('a listed day is read on the parish\'s own reckoning (Old Style)', () => {
    // Old Style: the Nativity (12-25) is civil 7 January, so "12-25" keeps
    // the vigil on civil 2028-01-07, not on civil 12-25.
    const nativity = getCalendarEntry('2028-01-07', 'old', { rubrics: ONLY(['12-25']) }).vespers;
    assert.equal(nativity.serviceType, 'all-night-vigil');
    assert.equal(nativity.servedAlone, undefined);
  });

  it('a day with no vigil is left alone', () => {
    // Tuesday 2027-06-22: Daily Vespers. Only a vigil is turned into Great
    // Vespers alone; nothing else gains the flag.
    const plain = getCalendarEntry('2027-06-22', 'new', { rubrics: ONLY(['12-25']) });
    assert.notEqual(plain.vespers.serviceType, 'all-night-vigil');
    assert.equal(plain.vespers.servedAlone, undefined);
    // Wednesday 2027-01-06 evening (content 01-07): the day after Theophany is
    // no vigil, and no eveNotServed is stamped on it either.
    const after = getCalendarEntry('2027-01-07', 'new', { rubrics: ONLY(['12-25']) });
    assert.equal(after.vespers.eveNotServed, undefined);
  });
});

describe('Antiochian day list and search (GL-091)', () => {
  let proc;
  before(async () => {
    proc = spawn('node', ['server.js', '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) {
      try { await get('/healthz'); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
    }
    throw new Error('server did not start');
  });
  after(() => proc?.kill());

  it('INV-1: Pentecost eve 2027 is Great Vespers alone for Antiochian, on the list and on every route', async () => {
    const date = '2027-06-19';   // Saturday; Pentecost is 2027-06-20
    const ant = await offered(date, 'antiochian');
    assert.ok(ant.includes('greatVespers'), `antiochian offers Great Vespers: ${ant}`);
    assert.ok(!ant.includes('allNightVigil'), `antiochian offers no vigil: ${ant}`);
    for (const who of ['oca', 'tyler']) {
      const list = await offered(date, who);
      assert.ok(list.includes('allNightVigil') && !list.includes('greatVespers'), `${who} keeps the vigil: ${list}`);
    }
    // The routes read the same flag the list does.
    assert.equal((await get(`/api/vigil?date=${date}${TR.antiochian}`)).status, 404, 'antiochian /api/vigil');
    assert.equal((await get(`/api/vigil?date=${date}`)).status, 200, 'oca /api/vigil');
    const svc = await get(`/api/service?date=${date}&service=vespers${TR.antiochian}`);
    assert.equal(svc.status, 200);
    assert.match(svc.json.serviceName, /^Great Vespers/, 'antiochian Vespers title');
    const oca = await get(`/api/service?date=${date}&service=vespers`);
    assert.match(oca.json.serviceName, /^All-Night Vigil/, 'oca Vespers title');
  });

  it("INV-2: St Raphael's eve and Nativity Eve keep the vigil for Antiochian", async () => {
    // St Raphael: the Saturday before 8 November 2027 is the 6th, so the eve is
    // Friday the 5th. The OCA keeps no vigil then: the calendar layer's own.
    const raphael = '2027-11-05';
    assert.ok((await offered(raphael, 'antiochian')).includes('allNightVigil'), 'St Raphael vigil');
    assert.ok(!(await offered(raphael, 'oca')).includes('allNightVigil'), 'not an OCA vigil');
    assert.equal((await get(`/api/vigil?date=${raphael}${TR.antiochian}`)).status, 200);
    // Nativity Eve, a Friday in 2027: the listed day (12-25).
    const nativity = '2027-12-24';
    const list = await offered(nativity, 'antiochian');
    assert.ok(list.includes('allNightVigil') && !list.includes('greatVespers'), `Nativity Eve: ${list}`);
    assert.equal((await get(`/api/vigil?date=${nativity}${TR.antiochian}`)).status, 200);
  });

  it('INV-3: a weekday Theophany Eve offers the Vesperal Liturgy and no evening service after it', async () => {
    const date = '2027-01-05';   // Tuesday
    const ant = await offered(date, 'antiochian');
    assert.ok(ant.includes('vesperalLiturgy') && ant.includes('royalHours'), `antiochian: ${ant}`);
    assert.ok(!ant.includes('allNightVigil') && !ant.includes('greatVespers'), `antiochian: ${ant}`);
    const vigil = await get(`/api/vigil?date=${date}${TR.antiochian}`);
    assert.equal(vigil.status, 404);
    assert.match(vigil.json.error, /Vesperal Liturgy/, 'the refusal says why, not "Great Vespers alone"');
    assert.ok((await offered(date, 'oca')).includes('allNightVigil'), 'the OCA keeps its Great Compline vigil');
  });

  it('INV-4: Thanksgiving offers the Liturgy and no Akathist for Antiochian', async () => {
    for (const date of ['2027-11-24', '2027-11-25']) {   // Wednesday and Thanksgiving Day
      assert.ok(!(await offered(date, 'antiochian')).includes('akathistThanksgiving'), `antiochian ${date}`);
      assert.ok((await offered(date, 'oca')).includes('akathistThanksgiving'), `oca ${date}`);
    }
    assert.ok((await offered('2027-11-25', 'antiochian')).includes('liturgy'), 'Thanksgiving Day Liturgy');
    const hit = async (qs) => (await get(`/api/search?q=akathist&today=2026-12-22${qs}`)).json.services
      .find(s => s.key === 'akathistThanksgiving');
    assert.equal((await hit(TR.antiochian)).nextDate, null, 'antiochian: found, never dated');
    assert.equal((await hit('')).nextDate, '2027-11-24', 'oca: the Wednesday of Thanksgiving week');
  });

  it('INV-5: every Antiochian feastService names a service its list offers that date (2027)', async () => {
    const { json } = await get(`/api/days?from=2026-12-31&to=2027-12-31${TR.antiochian}`);
    const byDate = new Map(json.map(d => [d.date, d.services]));
    const ROW = { vigil: 'allNightVigil' };
    const bad = [];
    for (const d of json) {
      const f = d.feastService;
      if (!f || !byDate.has(f.dateStr)) continue;
      if (!byDate.get(f.dateStr)[ROW[f.svcType] || f.svcType]) bad.push(`${d.date} → ${f.dateStr} ${f.svcType}`);
    }
    assert.deepEqual(bad, []);
  });

  it('INV-6: only the Antiochian list loses vigils; OCA, Tyler and ROCOR keep the calendar\'s', async () => {
    const vigils = async (who) => (await get(`/api/days?from=2027-01-01&to=2027-12-31${TR[who]}`)).json
      .filter(d => d.services.allNightVigil).map(d => d.date);
    const oca = await vigils('oca');
    assert.ok(oca.length >= 15, `the OCA year has its vigils (${oca.length})`);
    // ROCOR keeps the Old Style, so its dates are its own; the knob leaves it
    // a vigil calendar (the year diff in GL-091's handoff is byte-identical).
    assert.ok((await vigils('rocor')).length >= 15, 'rocor keeps its vigils');
    const ant = await vigils('antiochian');
    assert.deepEqual(ant, ['2027-11-05', '2027-12-24'], 'antiochian: St Raphael and Nativity Eve only');
    // Tyler serves some eves as Great Vespers alone by its own picks
    // (greatVespersAloneOn): its vigils are a subset of the OCA's, never fewer
    // than it lists, and still include Pentecost.
    const tyler = await vigils('tyler');
    assert.ok(tyler.every(d => oca.includes(d)) && tyler.includes('2027-06-19'), `tyler: ${tyler}`);
  });
});
