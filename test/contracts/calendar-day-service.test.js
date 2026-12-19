/**
 * Feature contract: the calendar page offers every day that has a service, and
 * opens one the week list shows.
 *
 * Until 2026-12-19 a day counted as served only if it had Great or Daily
 * Vespers. An All-Night Vigil is neither, so 22 vigil days of 2027 (and Great
 * Thursday and Great Saturday) read "NO SERVICE" and could not be tapped.
 *
 *   INV-1  For every day of the year, in either calendar and for a parish: the
 *          day opens an available row, or the week list has none either.
 *          FALSIFIED BY: asking for greatVespers || dailyVespers.
 *   INV-2  A vigil day opens the Vigil; other days keep their evening Vespers.
 *   INV-3  Great Thursday and Great Saturday open their own services.
 *   INV-4  The day box and the list row both take the key from calendarService().
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { boot, dispatch } = require(path.join(ROOT, 'server-lib'));

const APP = fs.readFileSync(path.join(ROOT, 'public', 'scripts', 'app.js'), 'utf8');
const slice = (from, to) => {
  const a = APP.indexOf(from), b = APP.indexOf(to, a);
  assert.ok(a !== -1 && b > a, `${from} not found — did app.js get restructured?`);
  return APP.slice(a, b);
};
// The shipped functions, sliced out as weekday-vigil-service-row.test.js does.
const { getServiceRows, calendarService } = new Function(`
  ${slice('function getServiceRows(day)', 'function shouldShowDay')}
  ${slice('function calendarService(day)', 'function renderWeek')}
  return { getServiceRows, calendarService };`)();

let ctx;
const days = (params) => new Promise((resolve, reject) => {
  const res = { setHeader() {}, writeHead() {}, on() {}, once() {}, end: (b) => resolve(JSON.parse(String(b))) };
  const url = `/api/days?from=2027-01-01&to=2027-12-31${params}`;
  try { dispatch({ url, method: 'GET', headers: { host: 'localhost' }, socket: {} }, res, ctx); }
  catch (e) { reject(e); }
});

describe('calendar page: the service a day opens', () => {
  before(() => { ctx = boot(); });

  for (const [name, params] of [['new', ''], ['old', '&style=old'], ['Tyler', '&translation=st-john-damascus-tyler']]) {
    it(`INV-1, INV-2: every day of 2027, ${name}`, async () => {
      const year = await days(params);
      assert.equal(year.length, 365);
      const bad = [];
      let vigils = 0;
      for (const d of year) {
        const rows = getServiceRows(d).filter(r => r.available).map(r => r.key);
        const key = calendarService(d);
        if (rows.length ? !rows.includes(key) : key !== null) bad.push(`${d.date}: ${key} of [${rows}]`);
        if (d.services.allNightVigil) { vigils++; if (key !== 'vigil') bad.push(`${d.date}: vigil day opens ${key}`); }
        else if (d.services.greatVespers) { if (key !== 'greatVespers') bad.push(`${d.date}: opens ${key}`); }
        else if (d.services.dailyVespers && key !== 'dailyVespers') bad.push(`${d.date}: opens ${key}`);
      }
      assert.deepEqual(bad, []);
      assert.ok(vigils > 10, `only ${vigils} vigils in the year`);
    });
  }

  it('INV-3: Great Thursday and Great Saturday 2027; no day, no service', async () => {
    const at = new Map((await days('')).map(d => [d.date, calendarService(d)]));
    assert.equal(at.get('2027-04-29'), 'passionGospels');
    assert.equal(at.get('2027-05-01'), 'vesperalLiturgy');
    assert.equal(calendarService(null), null);
  });

  it('INV-4: the day box and the list row both ask calendarService()', () => {
    const src = slice('function renderWeek(sunday)', '/** The Date button');
    assert.equal(src.match(/calendarService\(/g).length, 3);   // has one? · day box · list row
    assert.doesNotMatch(src, /services\??\.(greatVespers|dailyVespers|allNightVigil)/);
  });
});
