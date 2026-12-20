/**
 * Feature contract: a saint or feast found by search opens a service of that
 * feast, and one the week list really has a row for.
 *
 * Until 2026-12-19 the route sent the Vespers of the feast's own evening,
 * which is the NEXT day's, or a service type no row carries. Of 316 results
 * 127 opened nothing and 170 opened the following day's Vespers.
 *
 *   INV-1  Whatever day a feast falls on, in either calendar and for a parish,
 *          the result names a row getServiceRows() (app.js) shows as available
 *          on that date. FALSIFIED BY: sending the catalog key `allNightVigil`.
 *   INV-2  Vespers is always the evening BEFORE the feast, never its own.
 *          FALSIFIED BY: looking Vespers up on the feast's date.
 *   INV-3  On the feast itself last night is not offered: its own day opens. A
 *          feast wholly past opens as it was kept, from the eve.
 *   INV-4  A day with a special service of its own opens that, not plain Daily
 *          Vespers the night before: the Eve of the Nativity, Holy Week, Pascha,
 *          the Day of the Spirit. FALSIFIED BY: ranking dailyVespers first.
 *   INV-5  The visitor's `today` decides, within a day of the server's; the
 *          client sends it.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { boot, dispatch } = require(path.join(ROOT, 'server-lib'));
const { feastService } = require(path.join(ROOT, 'server-lib', 'search', 'feast-service'));

const DAY_MS = 24 * 60 * 60 * 1000;
const plus = (s, n) => new Date(Date.parse(`${s}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const VESPERS = new Set(['vigil', 'greatVespers', 'dailyVespers']);

// The shipped row builder, sliced out as weekday-vigil-service-row.test.js does.
const APP = fs.readFileSync(path.join(ROOT, 'public', 'scripts', 'app.js'), 'utf8');
const slice = (from, to) => {
  const a = APP.indexOf(from), b = APP.indexOf(to, a);
  assert.ok(a !== -1 && b > a, `${from} not found — did app.js get restructured?`);
  return APP.slice(a, b);
};
// eslint-disable-next-line no-eval
const getServiceRows = eval(`(${slice('function getServiceRows(day)', 'function shouldShowDay')})`);

let ctx;
function get(url) {
  return new Promise((resolve, reject) => {
    const res = { setHeader() {}, writeHead() {}, on() {}, once() {}, end: (b) => resolve(JSON.parse(String(b))) };
    try { dispatch({ url, method: 'GET', headers: { host: 'localhost' }, socket: {} }, res, ctx); }
    catch (e) { reject(e); }
  });
}

describe('search: a feast opens its own service', () => {
  before(() => { ctx = boot(); });
  afterEach(() => mock.timers.reset());

  const CALENDARS = [
    ['new', '', { style: 'new' }],
    ['old', '&style=old', { style: 'old' }],
    ['Tyler', '&translation=st-john-damascus-tyler', { style: 'new', translation: 'st-john-damascus-tyler' }],
  ];
  for (const [name, params, { style, translation }] of CALENDARS) {
    it(`INV-1, INV-2: every day of 2027, ${name}: a listed row, and Vespers only on the eve`, async () => {
      const opts = { style, sources: ctx.sources, rubrics: translation ? ctx.getOverlayRubrics(translation) : null };
      const days = new Map((await get(`/api/days?from=2026-12-31&to=2027-12-31${params}`)).map(d => [d.date, d]));
      const bad = [];
      const seen = new Set();
      // From the eve (Vespers still ahead) and from the day itself (eve past).
      for (let feast = '2027-01-01'; feast <= '2027-12-31'; feast = plus(feast, 1)) {
        for (const today of [plus(feast, -1), feast]) {
          const s = feastService(feast, today, ctx, opts);
          if (!s) { bad.push(`${feast} from ${today}: nothing`); continue; }
          seen.add(s.svcType);
          const row = getServiceRows(days.get(s.dateStr)).find(r => r.key === s.svcType && r.available);
          if (!row) bad.push(`${feast} from ${today}: no ${s.svcType} row on ${s.dateStr}`);
          if (VESPERS.has(s.svcType) && s.dateStr !== plus(feast, -1)) bad.push(`${feast}: ${s.svcType} on ${s.dateStr}`);
          if (s.dateStr < today) bad.push(`${feast} from ${today}: opens ${s.dateStr}, already past`);
        }
      }
      assert.deepEqual(bad, []);
      for (const t of ['vigil', 'greatVespers', 'dailyVespers', 'liturgy']) assert.ok(seen.has(t), `the year never exercised ${t}`);
    });
  }

  it('INV-3: on the feast itself the day opens, not last night', () => {
    const on = (today) => feastService('2027-12-06', today, ctx, { sources: ctx.sources });
    assert.equal(on('2027-12-05').dateStr, '2027-12-05');
    assert.ok(VESPERS.has(on('2027-12-05').svcType));
    assert.deepEqual(on('2027-12-06'), { dateStr: '2027-12-06', svcType: 'liturgy' });
    assert.deepEqual(on('2027-12-20'), on('2027-12-05'), 'a past feast opens from its eve');
  });

  it('INV-4: the days with a special service of their own, 2027', () => {
    const at = (d) => feastService(d, '2027-01-01', ctx, { sources: ctx.sources });
    for (const [feast, dateStr, svcType] of [
      ['2027-04-26', '2027-04-25', 'bridegroomMatins'],   // Holy Monday
      ['2027-04-29', '2027-04-28', 'bridegroomMatins'],   // Great Thursday
      ['2027-04-30', '2027-04-29', 'passionGospels'],     // Great Friday
      ['2027-05-01', '2027-04-30', 'lamentations'],       // Great Saturday
      ['2027-05-02', '2027-05-02', 'paschaCollection'],   // Pascha
      ['2027-06-21', '2027-06-20', 'kneelingVespers'],    // Day of the Holy Spirit
      ['2027-12-24', '2027-12-24', 'vesperalLiturgy'],    // Eve of the Nativity
      ['2027-12-25', '2027-12-24', 'vigil'],              // the Nativity
    ]) assert.deepEqual(at(feast), { dateStr, svcType }, feast);
  });

  it('INV-5: the visitor\'s evening counts, not UTC; a wild date is ignored', async () => {
    // 9 p.m. on December 5 in Texas is already December 6 in UTC.
    const ask = async (extra) => {
      mock.timers.enable({ apis: ['Date'], now: new Date('2027-12-06T03:00:00Z') });
      const { saints } = await get(`/api/search?q=Archbishop%20of%20Myra${extra}`);
      mock.timers.reset();
      return saints.find(s => /Wonderworker, Archbishop of Myra/.test(s.title));
    };
    assert.equal((await ask('&today=2027-12-05')).dateStr, '2027-12-05');
    assert.equal((await ask('')).dateStr, '2027-12-06');
    assert.equal((await ask('&today=2020-01-01')).feastDate, '2027-12-06');
    assert.equal((await ask('&today=nonsense')).feastDate, '2027-12-06');
    assert.match(slice('async function fetchSearch(query)', '\n}\n'), /&today=\$\{todayStr\(\)\}/);
  });
});
