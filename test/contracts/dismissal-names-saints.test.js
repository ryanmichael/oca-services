/**
 * Feature contract: the dismissal asks SAINTS for their prayers.
 *
 * "…through the prayers of His most pure Mother; of N.; and of all the saints"
 * took the day's first three calendar titles as they stood, so on about 76
 * evenings a year it asked a feast to pray: "of Eve of the Nativity of our
 * Lord" (heard 2026-12-23), "of Sunday after Nativity" at the Liturgy. The
 * Nativity itself had no festal opening. The audit passed throughout.
 *
 * Assertions read the names in the priest's sentence, on every service that
 * has one, for the whole year.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { offsetPort } = require('../_shared/port-offset.js');
const { saintNames } = require('../../server-lib/sources/dismissal-spec.js');
const PORT = offsetPort(3201);
let server;
const get = async (p) => { const r = await fetch(`http://localhost:${PORT}${p}`); return r.ok ? r.json() : null; };

before(async () => {
  server = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'), env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try { await fetch(`http://localhost:${PORT}/healthz`); return; } catch (_) { await new Promise(r => setTimeout(r, 300)); }
  }
  throw new Error('server did not start');
});
after(() => server?.kill());

const TYLER = '&translation=st-john-damascus-tyler';
const proper = (json) => (json?.blocks || []).filter(b => /dis-proper$/.test(b.id)).map(b => b.text);
const names = (text) => (text.split('most pure Mother')[1] || '').split('; and of all the saints')[0]
  .split('; ').map(s => s.replace(/^of /, '').trim()).filter(Boolean);
// Independent of the filter's own patterns: words no saint's name opens with.
const FEAST = /^(the )?(forefeast|afterfeast|postfeast|leavetaking|midfeast|eve of|feast of|memorial|begin|church new year|(second|third) day of|\S+ (sunday|saturday) of|sunday|saturday|(the )?(nativity|theophany|circumcision|meeting|entry|protection) of our)/i;

describe('The dismissal names saints, not feasts', () => {
  it('INV-1: no feast, eve or calendar day is asked to pray, any service, all of 2026', async () => {
    const dates = [];
    for (let d = new Date(Date.UTC(2026, 0, 1)); d.getUTCFullYear() === 2026; d.setUTCDate(d.getUTCDate() + 1)) dates.push(d.toISOString().slice(0, 10));
    const jobs = ['service', 'liturgy', 'matins', 'vigil'].flatMap(s => dates.map(d => `/api/${s}?date=${d}`));
    const bad = []; let seen = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let url; (url = jobs.pop());) for (const t of proper(await get(url))) {
        seen++;
        for (const n of names(t)) if (FEAST.test(n)) bad.push(`${url}: ${n}`);
      }
    }));
    assert.ok(seen > 900, `the sweep must read real dismissals, read ${seen}`);
    assert.deepEqual(bad, []);
  });

  it('INV-2: 12-24 Daily Vespers keeps St Eugenia and the patrons of the day', async () => {
    for (const x of ['', TYLER]) {
      const [t] = proper(await get(`/api/service?date=2026-12-23${x}`));
      assert.doesNotMatch(t, /Eve of/);
      assert.match(t, /Apostles; our father among the saints Nicholas .*; of Nun-Martyr Eugenia of Rome; /);
    }
  });

  it('INV-3: the Nativity vigil and Liturgy use the printed Nativity dismissal', async () => {
    const OPEN = 'May He Who was born in a cavern and lay in a manger for our salvation, Christ our true God, through the prayers of His most pure Mother; ';
    const END = 'and of all the saints, have mercy on us and save us, forasmuch as He is good and loveth mankind.';
    for (const x of ['', TYLER]) {
      assert.equal(proper(await get(`/api/vigil?date=2026-12-24${x}`)).at(-1), OPEN + END);
      assert.equal(proper(await get(`/api/liturgy?date=2026-12-25${x}`))[0],
        `${OPEN}of our father among the saints John Chrysostom, Archbishop of Constantinople; of the holy and righteous ancestors of God, Joachim and Anna; ${END}`);
    }
  });

  it('INV-4: a feast OF a saint keeps the saint; a day named for people keeps the people', () => {
    const keep = ['Nativity of the Holy Glorious Prophet, Forerunner and Baptist, John', 'Nativity of Saint Nicholas the Wonderworker',
      'Dormition of the Righteous Anna, the Mother of the Most Holy Theotokos', 'Dormition Righteous Anna, Mother of Theotokos',
      'Conception of the Most Holy Theotokos by Saint Anna', 'Veneration of the Precious Chains of the Holy and All-Glorious Apostle Peter',
      'Martyr Longinus the Centurion, who stood at the Cross of the Lord', 'Venerable Lazarus the Iconographer, of Constantinople'];
    assert.deepEqual(saintNames(keep), keep);
    assert.deepEqual(saintNames(['Church New Year; Ven. Simeon the Stylite (The Elder)', 'Procession of the Lifegiving Cross; 7 Maccabean Martyrs',
      '2nd Sunday of Great Lent: St Gregory Palamas']), ['Ven. Simeon the Stylite (The Elder)', '7 Maccabean Martyrs', 'St Gregory Palamas']);
    assert.deepEqual(saintNames(['Synaxis of the Most-Holy Theotokos', 'Synaxis of the Most Holy Mother of God']), []);
    assert.deepEqual(saintNames(['Sunday of the Forefathers', 'Commemoration of the Holy Righteous David the King',
      'Saturday of Cheesefare Commemoration of all our God-bearing Fathers', 'Synaxis of All Saints of Alaska']),
    ['the Forefathers', 'the Holy Righteous David the King', 'all our God-bearing Fathers', 'All Saints of Alaska']);
  });
});
