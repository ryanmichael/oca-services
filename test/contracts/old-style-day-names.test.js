/**
 * Feature contract: an Old Calendar visitor sees the Old Calendar's feast names.
 *
 * Until 2026-12-19 the services were Old Style but the names beside them were
 * not: getDayLabel() asked for the Great Feast without a style, and five
 * callers read the day's commemorations on the civil month-day. So 2027-01-06,
 * the Eve of the Nativity on the Old Calendar, was headed "The Baptism of
 * Christ (Theophany)", and January 7 "Afterfeast of the Theophany".
 *
 *   INV-1  A fixed Great Feast names its Old Style day, 13 days later than on
 *          the New Calendar, and no other. FALSIFIED BY: getGreatFeastKey(d)
 *          with no style in day-label.js.
 *   INV-2  The fixed saints of an Old Style day are those the New Calendar
 *          lists 13 days earlier. FALSIFIED BY: the civil month-day.
 *   INV-3  Movable days stay on the civil date: a Pascha-keyed commemoration
 *          is listed on the same date in both calendars. FALSIFIED BY: passing
 *          the shifted date as `date` in getMenaionDayListOn().
 *   INV-4  The weekday-registered Sundays (the Forefathers, the Fathers) are
 *          listed on the Sunday the services sing them, in both calendars.
 *          Until 2026-12-19 the New Style list kept them on a fixed date:
 *          the Forefathers stood on Monday 2027-12-13.
 *          FALSIFIED BY: dropping `weekday` in getMenaionDayListOn().
 *          The day list NAMES that Sunday (`sundayName`) in place of its number;
 *          every other Sunday keeps its number. FALSIFIED BY: dropping the
 *          sundayName label in api-days.js.
 *   INV-5  Every route that names the day agrees: Vespers, Vigil, Liturgy,
 *          Typika, choir-prep, the dashboard.
 *   INV-6  New Style is the default and is not shifted.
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
const { openDb } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite'));
const { MOVABLE_COMMEMORATIONS } = require(path.join(ROOT, 'server-lib', 'sources', 'movable-commemorations'));
const { nextOccurrence } = require(path.join(ROOT, 'server-lib', 'search', 'next-occurrence'));

const DAY_MS = 24 * 60 * 60 * 1000;
const plus = (s, n) => new Date(Date.parse(`${s}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

// The fixed Great Feasts by Menaion month-day, and a word of each label. Typed
// out here, not read from FIXED_GREAT_FEASTS, so the test has its own opinion.
const FEASTS = {
  '01-01': /Circumcision/,    '01-06': /Theophany/,       '02-02': /Meeting/,
  '03-25': /Annunciation/,    '08-06': /Transfiguration/, '08-15': /Dormition/,
  '09-08': /Nativity of the (Most Holy )?Theotokos/,
  '09-14': /Exaltation|Elevation/, '11-21': /Entry of the Theotokos/,
  '12-25': /Nativity of Christ/,
};

let server, base, oldDays, newDays, paschal;

const get = async (url) => {
  const res = await fetch(base + url);
  assert.equal(res.status, 200, `${url} → ${res.status}`);
  return res.json();
};

describe('Old Style day names', () => {
  before(async () => {
    const ctx = boot();
    server = http.createServer((req, res) => dispatch(req, res, ctx));
    await new Promise(ok => server.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${server.address().port}`;
    const byDate = (list) => new Map(list.map(d => [d.date, d]));
    oldDays = byDate(await get('/api/days?from=2027-01-01&to=2027-12-31&style=old'));
    newDays = byDate(await get('/api/days?from=2026-12-01&to=2027-12-31'));
    const db = openDb();
    paschal = new Set(db.prepare('SELECT title FROM commemorations WHERE pascha_offset IS NOT NULL')
      .all().map(r => r.title));
    db.close();
    assert.ok(paschal.size > 30, `only ${paschal.size} Pascha-keyed titles`);
  });
  after(() => new Promise(ok => { server.closeAllConnections(); server.close(ok); }));

  it('INV-1: the reported days, and every fixed Great Feast of the year', () => {
    assert.equal(oldDays.get('2027-01-06').feast, 'Eve of the Nativity of our Lord');
    assert.doesNotMatch(String(oldDays.get('2027-01-06').liturgicalLabel), /Theophany/);
    assert.equal(oldDays.get('2027-01-07').liturgicalLabel, 'The Nativity of Christ');
    assert.match(oldDays.get('2027-01-07').feast, /^The Nativity of our Lord/);
    assert.match(oldDays.get('2027-01-19').liturgicalLabel, /Theophany/);

    let named = 0;
    for (const [date, day] of oldDays) {
      const want = FEASTS[plus(date, -13).slice(5)];
      if (want) { named++; assert.match(String(day.liturgicalLabel), want, date); continue; }
      // On any other day, none of the fixed feasts' labels.
      for (const re of Object.values(FEASTS)) {
        assert.doesNotMatch(String(day.liturgicalLabel), re, `${date} is no fixed feast`);
      }
    }
    assert.equal(named, Object.keys(FEASTS).length);
  });

  it('INV-2: the fixed saints are the New Calendar\'s of 13 days earlier', () => {
    const registered = new Set(MOVABLE_COMMEMORATIONS.map(e => e.title));
    const fixed = (d) => d.commemorations.filter(t => !paschal.has(t) && !registered.has(t));
    let compared = 0;
    for (const [date, day] of oldDays) {
      const same = newDays.get(plus(date, -13));
      assert.deepEqual(fixed(day), fixed(same), `${date} against ${same.date}`);
      if (fixed(day).length) compared++;
    }
    assert.ok(compared > 350, `only ${compared} days had saints to compare`);
  });

  it('INV-3: Pascha-keyed days are listed on the same civil date in both calendars', () => {
    const movable = (d) => d.commemorations.filter(t => paschal.has(t));
    let seen = 0;
    for (const [date, day] of oldDays) {
      // A fixed Great Feast admits no movable row (relocatePaschal).
      if (FEASTS[date.slice(5)] || FEASTS[plus(date, -13).slice(5)]) continue;
      assert.deepEqual(movable(day), movable(newDays.get(date)), date);
      seen += movable(day).length;
    }
    assert.ok(seen > 30, `only ${seen} movable commemorations seen`);
    assert.equal(oldDays.get('2027-05-02').feast, 'HOLY PASCHA: The Resurrection of Our Lord');
    assert.equal(oldDays.get('2027-04-24').liturgicalLabel, 'Lazarus Saturday');
    assert.match(oldDays.get('2027-06-20').liturgicalLabel, /Pentecost/);
  });

  it('INV-4: the registered Sundays are listed on their own Sunday only, in both calendars', async () => {
    for (const [style, shift] of [['new', 0], ['old', -13]]) {
      const days = await get(`/api/days?from=2026-01-01&to=2028-12-31&style=${style}`);
      const named = new Set(MOVABLE_COMMEMORATIONS.map(e => e.sundayName));
      assert.equal(named.size, MOVABLE_COMMEMORATIONS.length, 'every registered Sunday has its own name');
      for (const d of days) {
        if (!named.has(d.liturgicalLabel)) continue;
        assert.equal(d.dayOfWeek, 'sunday', `${d.liturgicalLabel} on ${d.date} (${style})`);
      }
      assert.ok(days.filter(d => /^\d+\w* Sunday after Pentecost$/.test(d.liturgicalLabel || '')).length > 60,
        `numbered Sundays kept (${style})`);
      for (const e of MOVABLE_COMMEMORATIONS) {
        const on   = days.filter(d => d.commemorations.includes(e.title)).map(d => d.date);
        const want = days.filter(d => {
          const [, m, day] = plus(d.date, shift).split('-').map(Number);
          return d.dayOfWeek === 'sunday' && m === e.window.month && day >= e.window.from && day <= e.window.to;
        }).map(d => d.date);
        assert.ok(want.length >= 2, `${e.title} (${style}): ${want}`);
        assert.deepEqual(on, want, `${e.title} (${style})`);
        for (const date of want) {
          assert.equal(days.find(d => d.date === date).liturgicalLabel, e.sundayName, `${date} (${style})`);
        }
      }
    }
    for (const e of MOVABLE_COMMEMORATIONS) {
      const on = [...oldDays.values()].filter(d => d.commemorations.includes(e.title)).map(d => d.date);
      const want = nextOccurrence({ month: e.fixed[0], day: e.fixed[1], title: e.title }, '2027-01-01', 'old');
      assert.deepEqual(on, [want], e.title);
      assert.equal(oldDays.get(want).dayOfWeek, 'sunday', e.title);
    }
  });

  it('INV-5: every route that names the day agrees', async () => {
    const NATIVITY = 'The Nativity of Christ';
    const q = 'style=old&format=json';
    // Vespers and the Vigil on January 6 begin January 7.
    for (const url of [
      `/api/service?date=2027-01-06&${q}`,
      `/api/vigil?date=2027-01-06&${q}`,
      `/api/liturgy?date=2027-01-07&${q}`,
      `/api/typika?date=2027-01-07&${q}`,
      `/api/choir-prep?date=2027-01-07&${q}`,
    ]) {
      const body = await get(url);
      assert.equal(body.liturgicalLabel, NATIVITY, url);
      const titles = (body.commemorations || []).map(c => c.title || c);
      assert.doesNotMatch(titles.join('; '), /Theophany/, url);
      if (!url.startsWith('/api/vigil')) assert.match(titles.join('; '), /Nativity of our Lord/, url);
    }
    // Lenten Vespers carries no ranked list and falls back to the day list.
    const lent = await get(`/api/service?date=2027-04-07&${q}`);
    assert.deepEqual(lent.commemorations.map(c => c.title), oldDays.get('2027-04-08').commemorations);
    const dash = await get('/api/dashboard?year=2027&style=old');
    for (const d of dash) assert.equal(d.feast, oldDays.get(d.date).feast, `dashboard ${d.date}`);
  });

  it('INV-6: New Style is the default, and unshifted', async () => {
    for (const style of ['', '&style=new']) {
      const [eve, day] = await get(`/api/days?from=2027-01-06&to=2027-01-07${style}`);
      assert.match(eve.liturgicalLabel, /Theophany/);
      assert.match(day.feast, /^Afterfeast of the Theophany/);
    }
    assert.equal((await get('/api/liturgy?date=2026-12-25')).liturgicalLabel, 'The Nativity of Christ');
  });
});
