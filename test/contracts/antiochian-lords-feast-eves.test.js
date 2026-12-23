/**
 * Contract (GL-088): the Antiochian rule for the Eves of the Nativity and
 * Theophany.
 *
 * AOCANA (projects/antiochian-liturgy/research/other-services.md §12, from the
 * Archdiocese's Nativity / Theophany instructions 2021-2027): an Eve on
 * Monday-Friday has the Vesperal Liturgy of St Basil. An Eve on Saturday or
 * Sunday has NO Vesperal Liturgy: that morning's Liturgy is the day's own (St
 * John Chrysostom), the evening is Great Vespers with all the readings, and St
 * Basil's Liturgy moves to the feast. The Guide posts the feast's Liturgy
 * variables for both Liturgies ("4 Nativity Read BASIL" / "… Read JOHN"); the
 * converter files them `<date>.basil.json` / `<date>.john.json`.
 *
 *   EVE-1  The day rule (calendar/liturgy-day.js getLordsFeastEveForm,
 *          getLiturgyVariant with the jurisdiction), weekday and weekend Eves
 *          of 2027-2030 for antiochian; the base keeps its old answers.
 *   EVE-2  The Liturgy route: the Antiochian 2028-12-24 (a Sunday) is
 *          Chrysostom and its feast is Basil, by the Anaphora and the
 *          dismissal's saint; base and Tyler unchanged; weekday Eves unchanged.
 *   EVE-3  The day list and the Vesperal Liturgy route: Antiochian weekday
 *          Eves list and serve the Vesperal Liturgy (no plain Liturgy); weekend
 *          Eves serve neither the Vesperal Liturgy nor list it, and list the
 *          Liturgy.
 *   EVE-4  The Guide's files: the day's Liturgy reads its own file
 *          (`.basil` / `.john`) before `<date>.json` and never the other's; a
 *          file that names the other Liturgy is refused (`other-liturgy`).
 *
 * Synthetic text only (projects/antiochian-liturgy/CLAUDE.md). The propers
 * store is a temp dir; nothing here reads or writes local-sources/.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs   = require('node:fs');
const os   = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const { getLordsFeastEveForm, getLiturgyVariant, EVE_BASIL_TRANSFERS } =
  require(path.join(ROOT, 'calendar', 'liturgy-day'));
const { findJurisdictionPropers, LOCAL_DIR } =
  require(path.join(ROOT, 'server-lib', 'overlays', 'jurisdiction-propers'));

const JUR = 'antiochian';
const D = (s) => new Date(`${s}T12:00:00Z`);
const ENV_KEYS = ['JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
const S = (tag) => `GL088 SYNTHETIC ${tag}`;

// Weekday and weekend Eves, 2027-2030 (the next weekend Eves are 2028-12-24,
// a Sunday, and 2030-01-05, a Saturday).
const EVES = [
  { eve: '2027-01-05', feast: '2027-01-06', kind: 'theophany', dow: 'tuesday',   weekend: false },
  { eve: '2027-12-24', feast: '2027-12-25', kind: 'nativity',  dow: 'friday',    weekend: false },
  { eve: '2028-01-05', feast: '2028-01-06', kind: 'theophany', dow: 'wednesday', weekend: false },
  { eve: '2028-12-24', feast: '2028-12-25', kind: 'nativity',  dow: 'sunday',    weekend: true },
  { eve: '2030-01-05', feast: '2030-01-06', kind: 'theophany', dow: 'saturday',  weekend: true },
];

describe('EVE-1: the day rule (GL-088)', () => {
  it('only antiochian keeps the weekend-Eve transfer', () => {
    assert.deepEqual([...EVE_BASIL_TRANSFERS], [JUR]);
  });

  for (const e of EVES) {
    it(`${e.eve} (${e.dow}) and ${e.feast}`, () => {
      const form = e.weekend ? 'greatVespersWithReadings' : 'vesperalLiturgy';
      assert.deepEqual(getLordsFeastEveForm(D(e.eve), 'new', { jurisdiction: JUR }),
        { feast: e.kind, day: 'eve', eveDow: e.dow, form });
      assert.deepEqual(getLordsFeastEveForm(D(e.feast), 'new', { jurisdiction: JUR }),
        { feast: e.kind, day: 'feast', eveDow: e.dow, form });
      // Antiochian: Basil on a weekday Eve, else on the feast.
      assert.equal(getLiturgyVariant(D(e.eve), 'new', { jurisdiction: JUR }), e.weekend ? 'chrysostom' : 'basil');
      assert.equal(getLiturgyVariant(D(e.feast), 'new', { jurisdiction: JUR }), e.weekend ? 'basil' : 'chrysostom');
      // The base: no form decided for a weekend Eve, and Basil stays on the
      // Eve whatever its weekday, as before GL-088 (features/nativity-eve-services.md).
      assert.equal(getLordsFeastEveForm(D(e.eve), 'new').form, e.weekend ? null : 'vesperalLiturgy');
      for (const j of [null, 'oca']) {
        assert.equal(getLiturgyVariant(D(e.eve), 'new', { jurisdiction: j }), 'basil');
        assert.equal(getLiturgyVariant(D(e.feast), 'new', { jurisdiction: j }), 'chrysostom');
      }
      assert.equal(getLiturgyVariant(D(e.eve)), 'basil');
      assert.equal(getLiturgyVariant(D(e.feast)), 'chrysostom');
    });
  }

  it('other days are not Eves, and keep their Liturgy', () => {
    // The 24th, 25th, 5th and 6th of other months too: the Transfiguration
    // (08-06, its 5th a Saturday in 2028) must never take Theophany's rule.
    for (const s of ['2028-12-23', '2028-12-26', '2030-01-04', '2030-01-07', '2028-03-25',
                     '2028-06-24', '2028-11-24', '2028-08-05', '2028-08-06', '2030-10-05', '2030-10-06']) {
      assert.equal(getLordsFeastEveForm(D(s), 'new', { jurisdiction: JUR }), null, s);
    }
    assert.equal(getLiturgyVariant(D('2028-08-06'), 'new', { jurisdiction: JUR }), 'chrysostom');
    assert.equal(getLiturgyVariant(D('2028-06-24'), 'new', { jurisdiction: JUR }), 'chrysostom');
    assert.equal(getLiturgyVariant(D('2028-12-26'), 'new', { jurisdiction: JUR }), 'chrysostom');
    assert.equal(getLiturgyVariant(D('2028-12-31'), 'new', { jurisdiction: JUR }), 'chrysostom');   // a Sunday
    assert.equal(getLiturgyVariant(D('2029-01-01'), 'new', { jurisdiction: JUR }), 'basil');        // St Basil's day
  });

  it('Old Style: the Eve is the civil day before the feast, by its own weekday', () => {
    // Nativity OS 2029 = civil 2029-01-07 (Sunday); its Eve, civil 01-06, is a Saturday.
    assert.deepEqual(getLordsFeastEveForm(D('2029-01-07'), 'old', { jurisdiction: JUR }),
      { feast: 'nativity', day: 'feast', eveDow: 'saturday', form: 'greatVespersWithReadings' });
    assert.equal(getLiturgyVariant(D('2029-01-06'), 'old', { jurisdiction: JUR }), 'chrysostom');
    assert.equal(getLiturgyVariant(D('2029-01-07'), 'old', { jurisdiction: JUR }), 'basil');
    assert.equal(getLiturgyVariant(D('2029-01-06'), 'old'), 'basil');
  });
});

// ── In process: the routes ───────────────────────────────────────────────────

describe('EVE-2..4: the routes, in process (GL-088)', () => {
  let ctx, dispatch, store, saved;

  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        setHeader() {}, getHeader() {}, writeHead(s) { status = s; },
        write(c) { chunks.push(String(c)); }, on() {}, once() {},
        end(body) {
          if (body !== undefined) chunks.push(String(body));
          const text = chunks.join('');
          let json = null; try { json = JSON.parse(text); } catch (_) {}
          resolve({ status, json, body: text });
        },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }
  const liturgy = async (date, translation) => {
    const r = await get(`/api/liturgy?date=${date}${translation ? `&translation=${translation}` : ''}`);
    assert.equal(r.status, 200, `${date} ${translation}: ${r.body.slice(0, 120)}`);
    return r.json;
  };
  /** The two Anaphora runs' texts (they differ between the Liturgies). */
  const anaphora = (j) => j.blocks.filter(b => b.section === 'Anaphora').map(b => b.text).join('\n');
  /** Whose Liturgy the dismissal names: the block in the Dismissal section. */
  const dismissalSaint = (j) => {
    const t = j.blocks.filter(b => b.section === 'Dismissal').map(b => b.text).join(' ');
    const basil = /Basil the Great, Archbishop of Caesarea/.test(t);
    const john  = /John Chrysostom, Archbishop of Constantinople/.test(t);
    assert.ok(basil !== john, 'the dismissal names exactly one Liturgy');
    return basil ? 'basil' : 'chrysostom';
  };
  const plant = (rel, data) => {
    const file = path.join(store, JUR, 'liturgy', rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  };
  const COMMUNION = 'Communion Hymn';
  const propers = (tag, extra = {}) => ({
    _source: `synthetic (GL-088 contract) ${tag}`, jurisdiction: JUR, service: 'liturgy', ...extra,
    sections: { [COMMUNION]: [{ id: `gl088-${tag}`, type: 'hymn', speaker: 'choir', text: S(tag) }] },
  });

  before(() => {
    saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
    store = fs.mkdtempSync(path.join(os.tmpdir(), 'gl088-store-'));
    for (const k of ENV_KEYS) delete process.env[k];
    Object.assign(process.env, { JURISDICTION_PROPERS_DIR: store, JURISDICTION_PUBLIC: JUR });
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    fs.rmSync(store, { recursive: true, force: true });
  });

  it('EVE-2: the Antiochian weekend Eve is Chrysostom, its feast Basil; base and Tyler unchanged', async () => {
    const basilDay = await liturgy('2029-01-01', JUR);            // St Basil's day: the Basil text
    const johnDay  = await liturgy('2028-12-31', JUR);            // a Sunday: the Chrysostom text
    assert.notEqual(anaphora(basilDay), anaphora(johnDay));
    assert.equal(dismissalSaint(basilDay), 'basil');
    assert.equal(dismissalSaint(johnDay), 'chrysostom');

    const eve = await liturgy('2028-12-24', JUR);
    const feast = await liturgy('2028-12-25', JUR);
    assert.match(eve.serviceName, /St\. John Chrysostom$/);
    assert.match(feast.serviceName, /St\. Basil the Great$/);
    assert.equal(anaphora(eve), anaphora(johnDay));
    assert.equal(anaphora(feast), anaphora(basilDay));
    assert.equal(dismissalSaint(eve), 'chrysostom');
    assert.equal(dismissalSaint(feast), 'basil');
    // The feast keeps its own hymn to the Theotokos, not "All of creation".
    const hymn = (j) => j.blocks.filter(b => b.section === 'Hymn to the Theotokos').map(b => b.text).join('\n');
    assert.equal(hymn(feast), hymn(await liturgy('2027-12-25', JUR)));

    // The base and Tyler (OCA): Basil stays on the Eve.
    for (const t of [null, 'st-john-damascus-tyler']) {
      assert.equal(dismissalSaint(await liturgy('2028-12-24', t)), 'basil', `${t} eve`);
      assert.equal(dismissalSaint(await liturgy('2028-12-25', t)), 'chrysostom', `${t} feast`);
    }
    // A weekday Eve is unchanged for Antiochian: Basil on the Eve, John on the feast.
    assert.equal(dismissalSaint(await liturgy('2027-12-24', JUR)), 'basil');
    assert.equal(dismissalSaint(await liturgy('2027-12-25', JUR)), 'chrysostom');
    assert.equal(dismissalSaint(await liturgy('2030-01-05', JUR)), 'chrysostom');
    assert.equal(dismissalSaint(await liturgy('2030-01-06', JUR)), 'basil');
  });

  it('EVE-3: the day list and /api/vesperal-liturgy follow the Eve\'s weekday', async () => {
    for (const e of EVES) {
      const days = await get(`/api/days?from=${e.eve}&to=${e.eve}&translation=${JUR}`);
      assert.equal(days.status, 200);
      const s = days.json[0].services;
      assert.equal(s.vesperalLiturgy, !e.weekend, `${e.eve} vesperalLiturgy`);
      assert.equal(s.liturgy, e.weekend, `${e.eve} liturgy`);
      const vl = await get(`/api/vesperal-liturgy?date=${e.eve}&translation=${JUR}`);
      assert.equal(vl.status, e.weekend ? 404 : 200, `${e.eve} /api/vesperal-liturgy`);
      if (!e.weekend) assert.equal(vl.json.vesperalLiturgyKind, e.kind);
    }
  });

  it('EVE-4: the feast reads the Guide file for the day\'s Liturgy, never the other\'s', async () => {
    for (const d of ['2027-12-25', '2028-12-25', '2028-12-24']) {
      for (const n of [`${d}.json`, `${d}.basil.json`, `${d}.john.json`]) {
        assert.ok(!fs.existsSync(path.join(LOCAL_DIR, JUR, 'liturgy', n)),
          `a local-sources file ${n} would shadow the store: move it aside to run this test`);
      }
    }
    const communion = (j) => j.blocks.filter(b => b.section === COMMUNION).map(b => b.text);
    plant('2028-12-25.basil.json', propers('basil-feast', { date: '2028-12-25', liturgy: 'basil' }));
    plant('2028-12-25.john.json',  propers('john-feast',  { date: '2028-12-25', liturgy: 'chrysostom' }));
    plant('2027-12-25.basil.json', propers('basil-2027',  { date: '2027-12-25', liturgy: 'basil' }));
    plant('2027-12-25.john.json',  propers('john-2027',   { date: '2027-12-25', liturgy: 'chrysostom' }));
    plant('2027-12-25.json',       propers('plain-2027',  { date: '2027-12-25' }));

    // 2028: Basil moved to the feast, so the BASIL file.
    let j = await liturgy('2028-12-25', JUR);
    assert.equal(j.jurisdictionPropers.status, 'store');
    assert.deepEqual(communion(j), [S('basil-feast')]);
    // 2027: a weekday Eve, so the feast is Chrysostom: the JOHN file, before the plain one.
    j = await liturgy('2027-12-25', JUR);
    assert.deepEqual(communion(j), [S('john-2027')]);
    fs.rmSync(path.join(store, JUR, 'liturgy', '2027-12-25.john.json'));
    j = await liturgy('2027-12-25', JUR);
    assert.deepEqual(communion(j), [S('plain-2027')], 'no JOHN file: the plain one, never the BASIL file');
    fs.rmSync(path.join(store, JUR, 'liturgy', '2027-12-25.json'));
    j = await liturgy('2027-12-25', JUR);
    assert.equal(j.jurisdictionPropers.status, 'no-file', 'the BASIL file is never read on a Chrysostom day');
    assert.equal(j.jurisdictionPropers.applied, false);

    // A plain file that says it is for the other Liturgy is refused.
    plant('2028-12-24.json', propers('basil-on-a-john-day', { date: '2028-12-24', liturgy: 'basil' }));
    j = await liturgy('2028-12-24', JUR);
    assert.equal(j.jurisdictionPropers.status, 'other-liturgy');
    assert.ok(!communion(j).includes(S('basil-on-a-john-day')));
    assert.equal(dismissalSaint(j), 'chrysostom');
    // Without a liturgy named (other routes), the plain file is read as before.
    assert.equal(findJurisdictionPropers(JUR, 'liturgy', '2028-12-24').status, 'store');
    assert.equal(findJurisdictionPropers(JUR, 'liturgy', '2028-12-24', { liturgy: 'gregory' }).status, 'invalid');
  });
});

// ── The converter names the two files, and says which is read ───────────────

describe('EVE-4: the converter files a feast\'s BASIL and JOHN variables apart (GL-088)', () => {
  const { greatFeast } = require('../fixtures/antiochian/read-files');
  const CONVERT = path.join(ROOT, 'scripts', 'antiochian-convert.js');

  it('`… Read BASIL` / `… Read JOHN` land as <date>.basil / .john and are read; other variants wait', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl088-convert-'));
    try {
      const out = path.join(dir, 'out');
      const run = (name) => {
        const file = path.join(dir, name);
        fs.writeFileSync(file, greatFeast());
        fs.writeFileSync(`${file}.headers`, 'HTTP/1.1 200 OK\r\nETag: "0xSYNTH"\r\nLast-Modified: Thu, 07 Jan 1999 10:00:00 GMT\r\n');
        const r = spawnSync(process.execPath, [CONVERT, file, '--date', '2028-12-25', '--out', out], { encoding: 'utf8' });
        assert.equal(r.status, 0, r.stderr);
        return r.stdout;
      };
      const liturgyDir = path.join(out, JUR, 'liturgy');
      let o = run('4 Nativity Read BASIL.rtf');
      assert.match(o, /variant "basil": read for 2028-12-25 when that day serves the Liturgy of St Basil/);
      assert.equal(JSON.parse(fs.readFileSync(path.join(liturgyDir, '2028-12-25.basil.json'), 'utf8')).liturgy, 'basil');
      o = run('4 Nativity Read JOHN.rtf');
      assert.match(o, /variant "john": read for 2028-12-25 when that day serves the Liturgy of St John Chrysostom/);
      assert.equal(JSON.parse(fs.readFileSync(path.join(liturgyDir, '2028-12-25.john.json'), 'utf8')).liturgy, 'chrysostom');
      o = run('4 Nativity Bilingual Read BASIL.rtf');
      assert.match(o, /variant "basil\.bilingual": not read for 2028-12-25 until renamed/);
      o = run('Dec 25 2028 READ.rtf');
      assert.doesNotMatch(o, /variant/);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
