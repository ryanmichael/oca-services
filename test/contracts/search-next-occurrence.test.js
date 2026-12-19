/**
 * Feature contract: /api/search dates a saint or feast on its NEXT occurrence,
 * in the visitor's own calendar.
 *
 * Until 2026-12-19 the route stamped every row `2026-MM-DD`: on that day
 * "Nicholas" answered 2026-02-03, 2026-02-04, … all past, and a movable row
 * (the Sunday of Orthodoxy) would have kept its 2026 date for ever. The client
 * also left out the texts and calendar-style parameters every other call sends,
 * so an Old Calendar visitor got New Calendar dates.
 *
 *   INV-1  Every result falls on or after today and within a year, on its own
 *          month-day; a Sunday feast opens on its Saturday eve. Whatever the
 *          year. FALSIFIED BY: a hard-coded year.
 *   INV-2  The label carries the year when, and only when, it is not this one.
 *   INV-3  A movable row (pascha_offset, or the weekday registry) is dated
 *          where the services sing it, not on the month-day it was scraped on.
 *          FALSIFIED BY: dating by month/day.
 *   INV-4  February 29 waits for the next leap year; a feast today is today.
 *   INV-5  Style reaches both the date and the calendar entry, from ?style= or
 *          from the texts' own calendar. FALSIFIED BY: dropping `style` from
 *          nextOccurrence() or from getCalendarEntry().
 *   INV-6  Results run soonest first, and the 40-row cut drops the furthest.
 *   INV-7  The client's fetchSearch sends translationParam() and styleParam().
 *
 * "Today" is always set here, never read from the clock.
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
const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));
const { nextOccurrence } = require(path.join(ROOT, 'server-lib', 'search', 'next-occurrence'));
const { getMenaionRanked } = require(path.join(ROOT, 'server-lib', 'sources', 'menaion'));
const { getCalendarEntry } = require(path.join(ROOT, 'server-lib', 'sources', 'calendar'));
const { MOVABLE_COMMEMORATIONS } = require(path.join(ROOT, 'server-lib', 'sources', 'movable-commemorations'));

const DAY_MS = 24 * 60 * 60 * 1000;
const plus = (s, n) => new Date(Date.parse(`${s}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const dow = (s) => new Date(`${s}T12:00:00Z`).getUTCDay();

let ctx, rows;

/** /api/search as it answers on the day `today`. */
async function search(today, query) {
  mock.timers.enable({ apis: ['Date'], now: new Date(`${today}T15:00:00Z`) });
  const body = await new Promise((resolve, reject) => {
    const res = { setHeader() {}, writeHead() {}, on() {}, once() {}, end: (b) => resolve(String(b)) };
    try { dispatch({ url: `/api/search?${query}`, method: 'GET', headers: { host: 'localhost' }, socket: {} }, res, ctx); }
    catch (e) { reject(e); }
  });
  mock.timers.reset();
  return JSON.parse(body).saints;
}

describe('search: saints and feasts on their next occurrence', () => {
  before(() => {
    ctx = boot();
    const db = openDb();
    rows = db.prepare('SELECT id, month, day, title, pascha_offset FROM commemorations').all();
    db.close();
  });
  afterEach(() => mock.timers.reset());

  it('INV-1: never past, within a year, on its own month-day, Sunday → Saturday eve', async () => {
    const own = new Map(rows.filter(r => /nicholas/i.test(r.title))
      .map(r => [r.title, `${String(r.month).padStart(2, '0')}-${String(r.day).padStart(2, '0')}`]));
    for (const today of ['2026-12-19', '2027-07-01', '2031-01-01']) {
      const saints = await search(today, 'q=Nicholas');
      assert.ok(saints.length >= 10, `${today}: the probe found ${saints.length} rows`);
      let shifted = 0;
      for (const s of saints) {
        assert.ok(s.feastDate >= today && s.feastDate <= plus(today, 366), `${today}: ${s.title} → ${s.feastDate}`);
        assert.equal(s.feastDate.slice(5), own.get(s.title), s.title);
        const sunday = dow(s.feastDate) === 0;
        shifted += sunday;
        assert.equal(s.dateStr, sunday ? plus(s.feastDate, -1) : s.feastDate, `${today}: ${s.title}`);
      }
      assert.ok(shifted > 0, `${today}: no Sunday feast exercised the shift`);
    }
  });

  it('INV-2: the label has the year only when it is another year', async () => {
    const saints = await search('2026-12-19', 'q=Nicholas');
    const labelOf = (re) => saints.find(s => re.test(s.title)).displayDate;
    assert.equal(labelOf(/Monk of Bulgaria/), 'December 24');
    assert.equal(labelOf(/Enlightener of Japan/), 'February 3, 2027');
    // A Sunday feast is labelled with the feast, though it opens on the eve.
    assert.equal(labelOf(/Salos/), 'February 28, 2027');
  });

  it('INV-3: a movable row is dated where the services sing it', async () => {
    const movable = rows.filter(r => r.pascha_offset != null
      || MOVABLE_COMMEMORATIONS.some(e => e.title === r.title));
    assert.ok(movable.length > 40, `only ${movable.length} movable rows`);
    let moved = 0;
    for (const r of movable) {
      const date = nextOccurrence(r, '2026-12-28');   // all of them land in 2027
      const [, m, d] = date.split('-').map(Number);
      const sung = getMenaionRanked(m, d, { date, weekday: dow(date) });
      assert.ok(sung.all.some(c => c.id === r.id), `${r.title}: dated ${date}, but not sung there`);
      if (m !== r.month || d !== r.day) moved++;
    }
    assert.ok(moved > 40, `only ${moved} rows left their scraped month-day`);

    // Through the route: Orthodoxy Sunday 2027 is 03-21, not the stored 03-01.
    const [hit] = await search('2026-12-19', 'q=Sunday%20of%20Orthodoxy');
    assert.deepEqual([hit.feastDate, hit.dateStr], ['2027-03-21', '2027-03-20']);
  });

  it('INV-4: Feb 29 waits for a leap year; today counts', () => {
    const leap = { month: 2, day: 29, title: 'x', pascha_offset: null };
    assert.equal(nextOccurrence(leap, '2026-12-19'), '2028-02-29');
    assert.equal(nextOccurrence(leap, '2028-02-29'), '2028-02-29');
    assert.equal(nextOccurrence(leap, '2028-03-01'), '2032-02-29');
    assert.equal(nextOccurrence(leap, '2026-12-19', 'old'), '2028-03-13');
    const fixed = { month: 12, day: 19, title: 'x', pascha_offset: null };
    assert.equal(nextOccurrence(fixed, '2026-12-19'), '2026-12-19');
    assert.equal(nextOccurrence(fixed, '2026-12-20'), '2027-12-19');
    // Old Style December 25 is January 7, in the civil year after its own.
    const nativity = { month: 12, day: 25, title: 'x', pascha_offset: null };
    assert.equal(nextOccurrence(nativity, '2027-01-05', 'old'), '2027-01-07');
    // Pascha does not move with the style.
    const pascha = { month: 4, day: 12, title: 'x', pascha_offset: 0 };
    assert.equal(nextOccurrence(pascha, '2026-12-19', 'old'), '2027-05-02');
  });

  it('INV-5: the calendar style governs the date and the service', async () => {
    const myra = (list) => list.find(s => /Archbishop of Myra in Lycia/.test(s.title));
    const type = (date, style) => getCalendarEntry(date, style).vespers.serviceType;
    const today = '2026-12-10';
    const date  = '2026-12-19';   // December 6, Old Style
    assert.notEqual(type(date, 'old'), type(date, 'new'), 'the probe date must tell the styles apart');

    assert.equal(myra(await search(today, 'q=Nicholas')).feastDate, '2027-12-06');
    for (const params of ['style=old', 'translation=serbian']) {
      const s = myra(await search(today, `q=Nicholas&${params}`));
      assert.equal(s.feastDate, date, params);
      assert.equal(s.svcType, type(date, 'old'), params);
    }
  });

  it('INV-6: soonest first, and the cut drops the furthest', async () => {
    const today = '2026-12-19';
    const saints = await search(today, 'q=John');
    const dates = saints.map(s => s.feastDate);
    assert.deepEqual(dates, [...dates].sort());
    assert.equal(saints.length, 40);
    const all = [...new Set(rows.filter(r => /john/i.test(r.title)).map(r => nextOccurrence(r, today)))].sort();
    assert.equal(dates[0], all[0]);
    assert.ok(dates.at(-1) < all.at(-1), 'the probe query must overflow the cut');
  });

  it('INV-7: the client sends the texts and the calendar style', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'public', 'scripts', 'app.js'), 'utf8');
    const start = src.indexOf('async function fetchSearch(query)');
    const end = src.indexOf('\n}\n', start);
    assert.ok(start !== -1 && end > start, 'fetchSearch not found — did app.js get restructured?');
    let asked = null;
    const fetchSearch = new Function('fetch', 'translationParam', 'styleParam',
      `return (${src.slice(start, end + 2)})`)(
      async (url) => { asked = url; return { ok: true, json: async () => ({}) }; },
      () => '&translation=serbian', () => '&style=old');
    await fetchSearch('St Nicholas');
    const q = new URL(asked, 'http://localhost').searchParams;
    assert.deepEqual([q.get('q'), q.get('translation'), q.get('style')], ['St Nicholas', 'serbian', 'old']);
  });
});
