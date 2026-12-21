/**
 * Feature contract: the Presanctified and Kneeling Vespers pages follow the
 * visitor's calendar, as the day list that offers them does.
 *
 * Until 2026-12-21 /api/presanctified decided the day by the New Calendar
 * only. A Great Feast on a Lenten weekday takes the day from the Presanctified
 * Liturgy, so an Old Calendar visitor tapping Presanctified on 2026-03-25 (the
 * New Calendar Annunciation, their ordinary Lenten Wednesday) got "not served
 * on this date", while 2027-04-07 and 2028-04-07 (their Annunciation) served
 * it. /api/kneeling-vespers assembled with the New Calendar too; Pentecost is
 * the same day in both and nothing in it differs yet, so INV-3 only holds the
 * two calendars to one answer.
 *
 *   INV-1  For every day of Lent and Holy Week 2026-2030, in both calendars:
 *          /api/presanctified serves the day exactly when /api/days offers it.
 *          FALSIFIED BY: isPresanctifiedDay(d) with no style in the route.
 *   INV-2  The three days above, by name.
 *   INV-3  Kneeling Vespers opens on Pentecost in both calendars and is
 *          refused the day after.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { boot, dispatch } = require(path.join(ROOT, 'server-lib'));

let server, base;
const get = async (url) => {
  const res = await fetch(base + url);
  return { status: res.status, body: await res.json() };
};

describe('Old Calendar: the Presanctified and Kneeling Vespers pages', () => {
  before(async () => {
    const ctx = boot();
    server = http.createServer((req, res) => dispatch(req, res, ctx));
    await new Promise(ok => server.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => new Promise(ok => { server.closeAllConnections(); server.close(ok); }));

  it('INV-1: the page serves Presanctified exactly when the day list offers it', async () => {
    const bad = [];
    let offered = 0;
    for (const year of [2026, 2027, 2028, 2029, 2030]) {
      for (const style of ['new', 'old']) {
        const days = (await get(`/api/days?from=${year}-02-10&to=${year}-05-10&style=${style}`)).body;
        for (const d of days.filter(d => d.dayOfWeek === 'wednesday' || d.dayOfWeek === 'friday' ||
                                         d.services.presanctified)) {
          const { status } = await get(`/api/presanctified?date=${d.date}&style=${style}&format=json`);
          if (d.services.presanctified) offered++;
          if ((status === 200) !== !!d.services.presanctified) {
            bad.push(`${style} ${d.date}: list ${d.services.presanctified ? 'offers' : 'does not offer'} it, page ${status}`);
          }
        }
      }
    }
    assert.deepEqual(bad, []);
    assert.ok(offered > 120, `only ${offered} Presanctified days offered`);
  });

  it('INV-2: the Annunciation takes the day in its own calendar only', async () => {
    const status = async (date, style) =>
      (await get(`/api/presanctified?date=${date}&style=${style}&format=json`)).status;
    assert.equal(await status('2026-03-25', 'new'), 404, 'New Calendar Annunciation');
    assert.equal(await status('2026-03-25', 'old'), 200, 'Old Calendar Lenten Wednesday');
    assert.equal(await status('2027-04-07', 'old'), 404, 'Old Calendar Annunciation 2027');
    assert.equal(await status('2028-04-07', 'old'), 404, 'Old Calendar Annunciation 2028');
    assert.equal(await status('2027-04-07', 'new'), 200, 'New Calendar Lenten Wednesday');
    const { body } = await get('/api/presanctified?date=2026-03-25&style=old&format=json');
    assert.ok(body.blocks.length > 50, `${body.blocks.length} blocks`);
    assert.doesNotMatch(String(body.liturgicalLabel), /Annunciation/);
  });

  it('INV-3: Kneeling Vespers is Pentecost evening in both calendars', async () => {
    for (const style of ['new', 'old']) {
      const kv = await get(`/api/kneeling-vespers?date=2027-06-20&style=${style}&format=json`);
      assert.equal(kv.status, 200, style);
      assert.match(kv.body.liturgicalLabel, /Pentecost/, style);
      assert.equal((await get(`/api/kneeling-vespers?date=2027-06-21&style=${style}&format=json`)).status, 404, style);
    }
    const [a, b] = await Promise.all(['new', 'old'].map(s =>
      get(`/api/kneeling-vespers?date=2027-06-20&style=${s}&format=json`)));
    assert.deepEqual(a.body.blocks, b.body.blocks, 'Pentecost reads the same in both calendars');
  });
});
