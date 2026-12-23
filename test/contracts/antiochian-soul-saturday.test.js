'use strict';

/**
 * Contract (GL-097): the Antiochian Soul Saturdays.
 *
 *   1. Friday evening: the memorial Trisagion at the kollyva ends Vespers.
 *      The Guide's Soul Saturday eve file prints it after the Vespers, with
 *      the evening's only dismissal (research/other-services.md §2, §18). The
 *      converter writes it as the section 'Trisagion for the Departed' with
 *      `placement: { before: 'Dismissal' }` and an empty `Dismissal`
 *      (scripts/lib/antiochian-vespers.js), so the route (GL-149 placement)
 *      puts it in the base Dismissal's place. Asserted by the NEIGHBOURS on a
 *      real render, on both 2027 eves the Guide prints it for (Meatfare
 *      Saturday and the Saturday before Pentecost), on the API and the
 *      service page.
 *   2. Saturday Orthros: Kathisma 17, the Evlogitaria of the departed and the
 *      Little Litany for the departed, after the first kathisma hymns, though
 *      the other Psalter kathismata are omitted (rubric
 *      matins.soulSaturdayKathisma17, research/other-services.md §4). Only on
 *      a Saturday of the departed (calendar/seasons.js isMemorialSaturday);
 *      the base and Tyler renders are untouched.
 *
 * Synthetic text only: the Vespers file is the converter's output for the
 * synthetic fixture (test/fixtures/antiochian/vesp-files.js soulSaturdayEve),
 * in a temp store; nothing here reads local-sources/.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const { toPropers } = require('../../scripts/antiochian-convert');
const { MEMORIAL_SECTION } = require('../../scripts/lib/antiochian-vespers');
const { soulSaturdayEve } = require('../fixtures/antiochian/vesp-files');
const { isMemorialSaturday } = require('../../calendar/seasons');
const assembleMatins = require('../../assemblers/matins');
const { getOverlayRubrics } = require('../../server-lib/overlays/rubrics');
const REGISTRY = require('../../data/rubric-registry.json');

const PORT  = offsetPort(3272); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';
const ANT   = '&translation=antiochian';
const TYLER = '&translation=st-john-damascus-tyler';
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl097-propers-'));
// A private fixed root holding one synthetic Panikhida text for antiochian:
// the Matins parts for the departed must come through the cascade.
const PRIVATE = path.join(STORE, 'private-fixed');
const PRIVATE_REFRAIN = 'Synthetic departed refrain (GL-097).';

// Friday evenings before a Saturday of the departed, 2027 (Pascha May 2):
// Meatfare Saturday (Pascha − 57) and the Saturday before Pentecost (+ 48).
const EVES = ['2027-03-05', '2027-06-18'];
// Saturday mornings of the departed, 2027: Meatfare, Lent 2, 3, 4, Pentecost.
const SOUL_SATS = ['2027-03-06', '2027-03-27', '2027-04-03', '2027-04-10', '2027-06-19'];
// Saturdays that are not: Lent 1 (St Theodore), an ordinary Saturday, Lent 5,
// and Lent 3 of 2022, the Annunciation's leave-taking (the Guide's Orthros of
// that day prints no Kathisma 17).
const NOT_SOUL_SATS = ['2027-03-20', '2027-01-16', '2027-04-17', '2022-03-26'];

let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json, body });
      });
    }).on('error', reject);
  });
}

async function blocksOf(route, date, q) {
  const r = await get(`/api/${route}?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/${route} ${date}${q}: ${r.status}`);
  return r.json.blocks;
}

/** The synthetic eve, converted, keyed on `date`. */
function eveFile(date) {
  const f = toPropers(soulSaturdayEve(), 'Feb 12 1999 VESP.rtf');
  return { ...f, date, _source: 'synthetic (GL-097 contract)' };
}
function writeEve(date) {
  const dir = path.join(STORE, JUR, 'vespers');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${date}.json`), JSON.stringify(eveFile(date)));
}
const removeEve = (date) => fs.rmSync(path.join(STORE, JUR, 'vespers', `${date}.json`), { force: true });

before(async () => {
  fs.mkdirSync(path.join(PRIVATE, JUR), { recursive: true });
  fs.writeFileSync(path.join(PRIVATE, JUR, 'panikhida-fixed.json'),
    JSON.stringify({ evlogitaria: { refrain: PRIVATE_REFRAIN } }));
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, stdio: 'pipe',
    env: { ...process.env, PORT: String(PORT), JURISDICTION_PROPERS_DIR: STORE, JURISDICTION_PUBLIC: JUR,
      PRIVATE_FIXED_TEXTS_DIR: PRIVATE },
  });
  const start = Date.now();
  while (Date.now() - start < 30000) {
    try { if ((await get('/healthz')).status === 200) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
});
after(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE, { recursive: true, force: true });
});

// The variable sections the file replaces in place (not the memorial's business).
const REPLACED = new Set(['Lord, I Have Cried', 'Evening Prokeimenon', 'Aposticha', 'Troparia']);

describe('Antiochian Soul Saturday eve: the memorial at the kollyva (GL-097)', () => {
  for (const date of EVES) {
    it(`INV-1 ${date}: the memorial stands last, where the base Dismissal stood; no second dismissal; every other block keeps its order`, async () => {
      removeEve(date);
      const r0 = await blocksOf('service', date, ANT);
      const firstDis = r0.findIndex(b => b.section === 'Dismissal');
      assert.ok(firstDis > 0, 'the no-file render ends with the base Dismissal');
      assert.ok(r0.slice(firstDis).every(b => b.section === 'Dismissal'), 'the base Dismissal is last');
      // The section before the base Dismissal (the Troparia, or the Fervent
      // Litany where the base sings it after them): its LAST block in the new
      // render, since the file may replace that section too.
      const prevSection = r0[firstDis - 1].section;

      writeEve(date);
      try {
        const res = await get(`/api/service?date=${date}${ANT}`);
        assert.equal(res.status, 200);
        const r1 = res.json.blocks;
        const mem = eveFile(date).sections[MEMORIAL_SECTION].map(e => e.id);
        const at = r1.findIndex(b => b.id === mem[0]);
        assert.ok(at > 0, 'the memorial is in the render');
        assert.equal(r1[at - 1].id, r1.findLast(b => b.section === prevSection).id,
          `directly after the last block of '${prevSection}', the section before the base Dismissal`);
        assert.deepEqual(r1.slice(at).map(b => b.id), mem, 'contiguous, in printed order, and last');
        assert.ok(r1.slice(at).every(b => b.section === MEMORIAL_SECTION && b.source === 'antiochian-propers'));
        assert.ok(!r1.some(b => b.section === 'Dismissal'), 'the memorial\'s dismissal is the only one');
        // Nothing else moved: the blocks outside the swapped sections, in order.
        const rest = (bs) => bs.filter(b => !REPLACED.has(b.section) && b.section !== 'Dismissal'
          && b.section !== MEMORIAL_SECTION).map(b => b.id);
        assert.deepEqual(rest(r1), rest(r0));
        const rep = res.json.jurisdictionPropers;
        assert.deepEqual(rep.inserted, [{ section: MEMORIAL_SECTION, before: 'Dismissal', blocks: mem.length }]);
        assert.ok(!rep.skipped.includes(MEMORIAL_SECTION));

        // The service page: the memorial's words after the Vespers troparion.
        const page = await get(`/service?date=${date}${ANT}`);
        assert.equal(page.status, 200);
        const iTrop = page.body.indexOf('souls apolytikion words');
        const iMem = page.body.indexOf('first memorial troparion');
        const iEnd = page.body.indexOf('May omega, through alpha.');
        assert.ok(iTrop > 0 && iMem > iTrop && iEnd > iMem, 'page: troparion, then the memorial, then its dismissal');
      } finally {
        removeEve(date);
      }
    });
  }

  it('INV-2: the file never reaches the base or Tyler render', async () => {
    const date = EVES[0];
    writeEve(date);
    try {
      for (const q of ['', TYLER]) {
        const bs = await blocksOf('service', date, q);
        assert.ok(!bs.some(b => b.section === MEMORIAL_SECTION), `${q || 'base'}: no memorial section`);
        assert.ok(bs.some(b => b.section === 'Dismissal'), `${q || 'base'}: its own Dismissal`);
      }
    } finally {
      removeEve(date);
    }
  });
});

/** Ids of the Kathisma 17 reading and the parts for the departed, by position. */
function amomosRun(blocks) {
  const k17 = blocks.findIndex(b => b.id === 'k17-rubric');
  const ev = blocks.findIndex(b => b.section === 'Evlogitaria for the Departed');
  const litEnd = blocks.findIndex(b => b.id === 'departed-lit-amen');
  return { k17, ev, litEnd };
}

describe('Antiochian Soul Saturday Orthros: Kathisma 17 and the Evlogitaria (GL-097)', () => {
  it('INV-3: the knob is a registry boolean, default off; antiochian turns it on, Tyler does not', () => {
    const r = REGISTRY.rubrics.matinsSoulSaturdayKathisma17;
    assert.ok(r, 'in the registry');
    assert.equal(r.type, 'boolean');
    assert.equal(r.default, false, 'the OCA default stays off');
    assert.equal(r.namespace, 'matins.soulSaturdayKathisma17');
    assert.deepEqual(r.appliesTo, ['matins']);
    assert.equal(getOverlayRubrics('antiochian').matins?.soulSaturdayKathisma17, true);
    assert.equal(getOverlayRubrics('st-john-damascus-tyler').matins?.soulSaturdayKathisma17, undefined);
  });

  it('INV-4: the date rule: the five Saturdays of the departed, not the Annunciation or its leave-taking', () => {
    const d = (s) => new Date(`${s}T00:00:00Z`);
    for (const s of [...SOUL_SATS, '2026-02-14', '2026-03-07', '2026-03-14', '2026-03-21', '2026-05-30', '2022-03-19', '2022-04-02']) {
      assert.equal(isMemorialSaturday(d(s)), true, s);
    }
    for (const s of [...NOT_SOUL_SATS, '2023-03-25', '2027-03-05', '2027-03-07', '2027-06-20']) {
      assert.equal(isMemorialSaturday(d(s)), false, s);
    }
  });

  for (const date of SOUL_SATS) {
    it(`INV-5 ${date}: after the troparia (and any first kathisma hymns) come Kathisma 17, the Evlogitaria and the litany for the departed, before Psalm 50`, async () => {
      const bs = await blocksOf('matins', date, ANT);
      const ids = bs.map(b => b.id);
      const { k17, ev, litEnd } = amomosRun(bs);
      assert.ok(k17 > 0, 'Kathisma 17 is read');
      assert.ok(!ids.some(id => /^k16-/.test(id)), 'the other Psalter kathisma stays omitted');
      const prev = bs[k17 - 1];
      assert.ok(prev.id === 'sedalen-0' || bs.findLastIndex(b => b.section === 'Troparia') === k17 - 1,
        `directly after the troparia or the first kathisma hymns (${prev.id})`);
      // The reading, then the Evlogitaria, then the litany, contiguous.
      assert.ok(bs.slice(k17, ev).every(b => /^k17-/.test(b.id)), 'Kathisma 17 runs up to the Evlogitaria');
      assert.ok(ev > k17 && litEnd > ev);
      assert.ok(bs.slice(ev, litEnd + 1).every(b => /^departed-(evlog|lit)-/.test(b.id)));
      assert.ok(ids.indexOf('departed-lit-open') > ids.indexOf('departed-evlog-all'), 'the litany follows the Evlogitaria');
      assert.equal(bs[ids.indexOf('departed-lit-prayer')].label, 'Prayer for the Departed');
      assert.equal(bs[ids.indexOf('departed-evlog-ref-0')].text, PRIVATE_REFRAIN, 'the texts come through the antiochian cascade');
      const next = bs[litEnd + 1];
      assert.ok(next.id === 'sedalen-1' || next.id === 'ps50', `then the second kathisma hymns or Psalm 50 (${next.id})`);
      assert.ok(!ids.some(id => /^ll-1-/.test(id)), 'no plain Little Litany after it');
    });
  }

  for (const date of NOT_SOUL_SATS) {
    it(`INV-6 ${date}: not a Saturday of the departed: no Kathisma 17, no parts for the departed`, async () => {
      const bs = await blocksOf('matins', date, ANT);
      assert.ok(!bs.some(b => /^k17-|^departed-/.test(b.id)), date);
    });
  }

  it('INV-7: base and Tyler unchanged on a Soul Saturday: Kathisma 17 with its plain Little Litany, no parts for the departed', async () => {
    for (const q of ['', TYLER]) {
      const bs = await blocksOf('matins', SOUL_SATS[0], q);
      const ids = bs.map(b => b.id);
      assert.ok(!ids.some(id => /^departed-/.test(id)), `${q || 'base'}: none`);
      const lastK17 = ids.findLastIndex(id => /^k17-/.test(id));
      assert.ok(lastK17 > 0 && ids[lastK17 + 1] === 'll-1-opening', `${q || 'base'}: the Little Litany after Kathisma 17`);
    }
  });
});

describe('the knob in the assembler (GL-097)', () => {
  const vespersFixed = require('../../fixed-texts/vespers-fixed.json');
  const matinsFixed = require('../../fixed-texts/matins-fixed.json');
  const panikhidaFixed = require('../../fixed-texts/panikhida-fixed.json');
  const day = (date) => ({
    date, dayOfWeek: 'saturday', liturgicalContext: { season: 'preLenten', tone: 1 },
    matins: { isSunday: false, useSmallDoxology: true, kathismaCount: 2, kathismaNumbers: [16, 17],
      sedalion: [{ text: 'Synthetic sessional one.', tone: 1 }, { text: 'Synthetic sessional two.', tone: 2 }] },
  });
  const run = (date, matins, opts = {}) => assembleMatins(day(date), matinsFixed, vespersFixed, {},
    { rubrics: { matins }, panikhidaFixed, ...opts }).map(b => b.id);

  it('INV-8: Psalter kathismata kept (knob alone): Kathisma 16 and its Little Litany as before; after Kathisma 17 the parts for the departed in the Little Litany\'s place', () => {
    const off = run('2027-03-06', {});
    const on = run('2027-03-06', { soulSaturdayKathisma17: true });
    const k16 = (ids) => ids.slice(ids.indexOf('k16-rubric'), ids.indexOf('sedalen-0') + 1);
    assert.deepEqual(k16(on), k16(off), 'Kathisma 16, its Little Litany and hymns unchanged');
    const after17 = on.slice(on.findLastIndex(id => /^k17-/.test(id)) + 1, on.indexOf('sedalen-1'));
    assert.equal(after17[0], 'departed-evlog-ref-0');
    assert.equal(after17[after17.length - 1], 'departed-lit-amen');
    assert.ok(!on.some(id => /^ll-1-/.test(id)) && off.includes('ll-1-opening'));
    assert.deepEqual(run('2027-03-13', { soulSaturdayKathisma17: true }), run('2027-03-13', {}), 'not on another Saturday');
  });

  it('INV-9: Psalter kathismata omitted: the first hymns, Kathisma 17 and the parts for the departed, the second hymns', () => {
    const on = run('2027-03-06', { omitPsalterKathismata: true, soulSaturdayKathisma17: true });
    const i = (id) => on.indexOf(id);
    assert.ok(i('sedalen-0') >= 0 && i('sedalen-0') + 1 === i('k17-rubric'));
    assert.ok(i('departed-lit-amen') + 1 === i('sedalen-1'));
    assert.ok(!on.some(id => /^k16-|^ll-/.test(id)));
    assert.ok(!run('2027-03-06', { omitPsalterKathismata: true }).some(id => /^k17-|^departed-/.test(id)), 'off: as before');
    // A spec with no kathisma numbers (no schedule): the hymns only, no crash.
    const bare = day('2027-03-06'); delete bare.matins.kathismaNumbers;
    const ids = assembleMatins(bare, matinsFixed, vespersFixed, {},
      { rubrics: { matins: { omitPsalterKathismata: true, soulSaturdayKathisma17: true } }, panikhidaFixed }).map(b => b.id);
    assert.deepEqual(ids.filter(id => /^sedalen-|^k17-|^departed-/.test(id)), ['sedalen-0', 'sedalen-1']);
  });

  it('INV-10: no panikhida texts passed: a plain error, never a half-rendered Matins', () => {
    assert.throws(() => run('2027-03-06', { soulSaturdayKathisma17: true }, { panikhidaFixed: undefined }),
      /matins\.soulSaturdayKathisma17: no panikhida fixed texts/);
    assert.doesNotThrow(() => run('2027-03-13', { soulSaturdayKathisma17: true }, { panikhidaFixed: undefined }),
      'another Saturday needs none');
  });
});
