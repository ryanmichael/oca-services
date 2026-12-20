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
 *   INV-2  A vigil day's box opens the Vigil and Pascha's the Pascha service;
 *          other days keep their evening Vespers.
 *   INV-3  Great Thursday and Great Saturday open their own services.
 *   INV-4  A list row NAMES the day's feast, so it opens `feastService` from
 *          /api/days: a row the week list has, and Vespers only on the eve.
 *          "The Nativity of Christ" used to open the Vespers of December 26.
 *          FALSIFIED BY: giving the row the day box's service.
 *   INV-5  renderWeek() wires the boxes and the rows that way, and the client
 *          sends its own date.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after, mock } = require('node:test');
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
  const url = `/api/days?from=2026-12-31&to=2027-12-31${params}`;
  try { dispatch({ url, method: 'GET', headers: { host: 'localhost' }, socket: {} }, res, ctx); }
  catch (e) { reject(e); }
});

describe('calendar page: the service a day opens', () => {
  // A fixed today, outside the year under test: on its own day a feast opens
  // that day's Liturgy (search-feast-service.test.js, INV-3).
  before(() => { ctx = boot(); mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-19T15:00:00Z') }); });
  after(() => mock.timers.reset());

  for (const [name, params] of [['new', ''], ['old', '&style=old'], ['Tyler', '&translation=st-john-damascus-tyler']]) {
    it(`INV-1, INV-2, INV-4: every day of 2027, ${name}`, async () => {
      const year = await days(params);
      assert.equal(year.length, 366);
      const listed = new Map(year.map(d => [d.date, getServiceRows(d).filter(r => r.available).map(r => r.key)]));
      const bad = [];
      let vigils = 0;
      for (const d of year) {
        const rows = listed.get(d.date);
        const key = calendarService(d);
        if (rows.length ? !rows.includes(key) : key !== null) bad.push(`${d.date}: ${key} of [${rows}]`);
        if (d.services.paschaCollection) { if (key !== 'paschaCollection') bad.push(`${d.date}: Pascha opens ${key}`); }
        else if (d.services.allNightVigil) { vigils++; if (key !== 'vigil') bad.push(`${d.date}: vigil day opens ${key}`); }
        else if (d.services.greatVespers) { if (key !== 'greatVespers') bad.push(`${d.date}: opens ${key}`); }
        else if (d.services.dailyVespers && key !== 'dailyVespers') bad.push(`${d.date}: opens ${key}`);
      }
      year.slice(1).forEach((d, i) => {
        const f = d.feastService, eve = year[i].date;
        if (!f || !(listed.get(f.dateStr) || []).includes(f.svcType)) bad.push(`${d.date}: feast row ${JSON.stringify(f)}`);
        else if (/vigil|Vespers$/.test(f.svcType) && f.svcType !== 'burialVespers' && f.dateStr !== eve) bad.push(`${d.date}: feast row opens the next day's ${f.svcType}`);
      });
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

  it('INV-4: the Nativity row opens its own Vigil, the Eve its Vesperal Liturgy', async () => {
    const at = new Map((await days('')).map(d => [d.date, d.feastService]));
    assert.deepEqual(at.get('2027-12-25'), { dateStr: '2027-12-24', svcType: 'vigil' });
    assert.deepEqual(at.get('2027-12-24'), { dateStr: '2027-12-24', svcType: 'vesperalLiturgy' });
    assert.deepEqual(at.get('2027-05-02'), { dateStr: '2027-05-02', svcType: 'paschaCollection' });
  });

  it('INV-5: boxes ask calendarService(), rows take day.feastService, the client sends today', () => {
    const src = slice('function renderWeek(sunday)', '/** The Date button');
    const list = src.indexOf('weekFeasts.map(');
    assert.equal(src.slice(0, list).match(/calendarService\(/g).length, 2);   // has one? · day box
    assert.match(src.slice(list), /dayObj\.feastService/);
    assert.doesNotMatch(src.slice(list), /calendarService\(/);
    assert.doesNotMatch(src, /services\??\.(greatVespers|dailyVespers|allNightVigil)/);
    assert.match(slice('async function fetchDays(from, to)', '\n}\n'), /&today=\$\{todayStr\(\)\}/);
  });
});
