'use strict';

/**
 * Contract (GL-098): Antiochian Forgiveness Vespers (Cheesefare Sunday
 * evening) renders in the order the Guide prints it, on the REAL Vespers
 * render of that evening, by POSITION (the neighbours of each part, not its
 * label):
 *
 *   1. The Evening Prokeimenon is the Great Prokeimenon (the Guide's, marked
 *      `great`), after the base's "Let us attend" exchange, and no Old
 *      Testament lesson is left (the base renders Clean Monday's lessons).
 *   2. The Lenten Aposticha stand where the base's stood: after the Litany of
 *      Completion, before the Song of Simeon; no OCA Aposticha block is left.
 *   3. The Lenten troparia follow the Song of Simeon and the Trisagion
 *      prayers, St Ephrem's prayer follows them, and the Dismissal follows
 *      that: the base's Litany of Fervent Supplication is gone (the Guide
 *      prints none). The base has no troparia or St Ephrem this evening, so
 *      the file places them (GL-149).
 *   4. The rite of mutual forgiveness follows the Dismissal's LAST block and
 *      ends the service: its rubrics, the theotokion sung during the
 *      exchange, the priest's blessing, in printed order.
 *   5. An ordinary Lenten Sunday evening gets 3 without 4.
 *   6. The OCA and Tyler renders of the evening are untouched.
 *
 * The file is the converter's own output for a synthetic Guide file
 * (test/fixtures/antiochian/vesp-files.js), so the converter and the render
 * are checked together. Synthetic text only; a private store in a temp dir
 * stands in for the licensed files, nothing here reads local-sources/.
 *
 * Not built (no source): the change of vestments at the prokeimenon. No Guide
 * Forgiveness file 2018-2026 prints it (projects/antiochian-liturgy/notes/
 * GL-098.md).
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
const { FORGIVENESS_SECTION, EPHREM_SECTION } = require('../../scripts/lib/antiochian-vespers');
const { getLiturgicalKey } = require('../../calendar/seasons');
const { lentenSunday } = require('../fixtures/antiochian/vesp-files');

const PORT  = offsetPort(3016); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl098-forgiveness-'));
// Forgiveness Sunday 2030 (civil evening), and the next Sunday evening. A far
// year, so a real Guide file converted into a checkout's local-sources/
// (read before the store) never meets this test.
const FORGIVENESS = '2030-03-10';
const LENT_1      = '2030-03-17';
const FERVENT     = 'Litany of Fervent Supplication';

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

async function service(date, q = '') {
  const r = await get(`/api/service?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/service ${date}${q}: ${r.status}`);
  return r.json;
}

/** Section names in render order, one per run of blocks. */
const sequence = (blocks) => blocks.reduce((a, b) => (a[a.length - 1] === b.section ? a : [...a, b.section]), []);
const first = (blocks, s) => blocks.findIndex(b => b.section === s);
const last  = (blocks, s) => blocks.findLastIndex(b => b.section === s);

function writeVespers(date, rtf) {
  const [y, m, d] = date.split('-');
  const month = ['Jan', 'Feb', 'Mar', 'Apr'][+m - 1];
  const file = toPropers(rtf, `${month} ${d} ${y} VESP.rtf`);
  assert.equal(file.date, date);
  const dir = path.join(STORE, JUR, 'vespers');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${date}.json`), JSON.stringify(file));
}

before(async () => {
  assert.equal(getLiturgicalKey(new Date(`${FORGIVENESS}T12:00:00Z`)), 'triodion.forgivenessSunday');
  for (const d of [FORGIVENESS, LENT_1]) {
    assert.ok(!fs.existsSync(path.join(ROOT, 'local-sources', JUR, 'vespers', `${d}.json`)),
      `a real local-sources file for ${d} would be read before this test's store`);
  }
  writeVespers(FORGIVENESS, lentenSunday({ forgiveness: true }));
  writeVespers(LENT_1, lentenSunday());
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, stdio: 'pipe',
    env: { ...process.env, PORT: String(PORT), JURISDICTION_PROPERS_DIR: STORE, JURISDICTION_PUBLIC: JUR },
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

describe('Antiochian Forgiveness Vespers (GL-098)', () => {
  let base, ant, rep;
  before(async () => {
    base = (await service(FORGIVENESS)).blocks;
    const json = await service(FORGIVENESS, `&translation=${JUR}`);
    ant = json.blocks;
    rep = json.jurisdictionPropers;
  });

  it('INV-0: the file applied whole from the store: nothing skipped, kept or placed amiss', () => {
    assert.equal(rep.status, 'store');
    assert.deepEqual(rep.skipped, []);
    assert.deepEqual(rep.missingKeeps, []);
    assert.equal(rep.notPlaced, undefined);
    assert.deepEqual(rep.inserted.map(i => [i.section, i.after]), [
      ['Troparia', 'Nunc Dimittis'], [EPHREM_SECTION, 'Troparia'], [FORGIVENESS_SECTION, 'Dismissal']]);
  });

  it('INV-1: the Great Prokeimenon after the base\'s exchange, and no Old Testament lesson left', () => {
    // The probe can fail: the base renders lessons this evening.
    assert.ok(base.some(b => /^lesson-/.test(b.id)), 'the base render has lessons');
    assert.ok(!ant.some(b => /^lesson-/.test(b.id)), 'no lesson in the Antiochian render');
    const prok = ant.filter(b => b.section === 'Evening Prokeimenon');
    assert.deepEqual(prok.slice(0, 3).map(b => b.id), ['prok-intro', 'prok-response', 'j-prok-rubric']);
    assert.equal(prok[2].great, true);
    assert.deepEqual(prok.filter(b => b.type === 'verse').map(b => b.speaker), ['deacon', 'deacon', 'deacon', 'deacon']);
    // Where the base put its prokeimenon: after Gladsome Light, before "Vouchsafe".
    assert.equal(ant[first(ant, 'Evening Prokeimenon') - 1].section, 'Gladsome Light');
    assert.equal(ant[last(ant, 'Evening Prokeimenon') + 1].section, 'Vouchsafe, O Lord');
  });

  it('INV-2: the Lenten Aposticha where the base\'s stood, none of the OCA\'s left', () => {
    const a = first(ant, 'Aposticha');
    assert.equal(ant[a].id, 'j-apo-rubric-0');
    assert.equal(ant[a - 1].id, base[last(base, 'Litany of Completion')].id, 'after the Litany of Completion');
    assert.equal(ant[last(ant, 'Aposticha') + 1].id, 'nunc-dimittis', 'before the Song of Simeon');
    assert.ok(!ant.some(b => /^apost-/.test(b.id)));
    assert.ok(ant.filter(b => b.section === 'Aposticha').every(b => b.source === `${JUR}-propers`));
  });

  it('INV-3: Song of Simeon → Lenten troparia → St Ephrem → Dismissal; no Fervent Supplication', () => {
    assert.ok(base.some(b => b.section === FERVENT), 'the base render has the litany');
    assert.ok(!ant.some(b => b.section === FERVENT));
    const nd = last(ant, 'Nunc Dimittis');
    assert.equal(ant[nd].id, base[last(base, 'Nunc Dimittis')].id, 'the Trisagion prayers end the Song of Simeon');
    assert.equal(ant[nd + 1].section, 'Troparia');
    assert.equal(ant[nd + 1].id, 'j-trop-rubric-0');
    assert.equal(ant[last(ant, 'Troparia') + 1].section, EPHREM_SECTION);
    assert.equal(ant[last(ant, EPHREM_SECTION) + 1].id, 'dis-wisdom', 'the Dismissal follows St Ephrem');
    // Every other section in the base's order: only these moved.
    const expected = sequence(base).filter(s => s !== FERVENT);
    expected.splice(expected.indexOf('Nunc Dimittis') + 1, 0, 'Troparia', EPHREM_SECTION);
    expected.push(FORGIVENESS_SECTION);
    assert.deepEqual(sequence(ant), expected);
  });

  it('INV-4: the rite of forgiveness after the Dismissal\'s last block, ending the service, in printed order', () => {
    const rite = ant.filter(b => b.section === FORGIVENESS_SECTION);
    const at = first(ant, FORGIVENESS_SECTION);
    assert.equal(last(ant, 'Dismissal'), at - 1, 'directly after the Dismissal\'s last block');
    assert.equal(ant[at - 1].id, 'j-dis-1', 'the dismissal\'s Amen');
    assert.equal(at + rite.length, ant.length, 'nothing after the rite');
    assert.deepEqual(rite.map(b => [b.type, b.speaker, b.role || null]), [
      ['rubric', null, null],             // the exchange begins, as the choir sings
      ['rubric', null, null],             // "Theotokion, Tone 2:"
      ['hymn', 'choir', 'theotokion'],
      ['rubric', null, null],             // when the exchange is done
      ['prayer', 'priest', null],         // the blessing
      ['response', 'choir', null]]);
    assert.equal(rite[2].tone, 2);
    assert.ok(rite.every(b => b.source === `${JUR}-propers`));
  });

  it('INV-5: an ordinary Lenten Sunday evening: troparia and St Ephrem placed, no rite', async () => {
    const json = await service(LENT_1, `&translation=${JUR}`);
    const bs = json.blocks;
    assert.equal(json.jurisdictionPropers.status, 'store');
    assert.deepEqual(json.jurisdictionPropers.skipped, []);
    const seq = sequence(bs);
    assert.deepEqual(seq.slice(seq.indexOf('Nunc Dimittis')), ['Nunc Dimittis', 'Troparia', EPHREM_SECTION, 'Dismissal']);
    assert.ok(!bs.some(b => b.section === FORGIVENESS_SECTION));
  });

  it('INV-6: the OCA and Tyler renders of the evening are untouched', async () => {
    for (const q of ['', '&translation=st-john-damascus-tyler']) {
      const bs = (await service(FORGIVENESS, q)).blocks;
      assert.ok(!bs.some(b => /^j-/.test(String(b.id))), `no Antiochian block (${q || 'base'})`);
      assert.ok(bs.some(b => b.section === FERVENT) && !bs.some(b => b.section === FORGIVENESS_SECTION), q || 'base');
    }
  });

  it('INV-7: the service page shows the rite after the dismissal', async () => {
    const r = await get(`/service?date=${FORGIVENESS}&translation=${JUR}`);
    assert.equal(r.status, 200);
    const dis = r.body.indexOf('May chi, through psi.');
    const rite = r.body.indexOf('forgiveness blessing words');
    assert.ok(dis > 0 && rite > dis, 'the blessing follows the dismissal on the page');
    assert.ok(r.body.indexOf('ephrem prayer words') < dis);
  });
});
