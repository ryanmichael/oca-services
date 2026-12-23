'use strict';

/**
 * Contract (GL-082): Orthros runs into the Divine Liturgy
 * (`rubrics.matins.endsIntoLiturgy`), asserted by POSITION on /api/matins and
 * the Matins half of /api/vigil, both ways: the `antiochian` overlay turns it
 * on; the OCA base and Tyler keep the full ending.
 *
 * Rule: the Guide's Sunday, Festal and Daily Orthros end after the troparion
 * that follows the Great Doxology, with no closing litanies and no dismissal
 * (projects/antiochian-liturgy/RESEARCH-all-services.md "Orthros" [S4]).
 * Spec: features/antiochian-orthros-into-liturgy.md.
 *   1. Great Doxology Orthros (Sunday, weekday feast, "Daily" Orthros with a
 *      feast): the render ENDS at `trop-after-dox`. No Litany of Fervent
 *      Supplication (`al-*`), no Morning Litany (`ml-*`), no Dismissal (`dis-*`).
 *   2. The veneration after the Doxology (14 September) stays: the render ends
 *      at its closing rubric.
 *   3. A Small Doxology Matins is untouched (no Liturgy follows a Lenten
 *      weekday's Matins in this order).
 *   4. The Matins half of a Vigil is untouched: its dismissal is the whole
 *      vigil's only one.
 *
 * Tyler's own Matins-into-Liturgy (ruled 2026-12-17: no dismissal) waits on the
 * litanies question; the contract pins that Tyler is NOT switched on here.
 *
 * Reads no licensed text: block ids and positions only.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const { getOverlayRubrics } = require('../../server-lib/overlays/rubrics');
const { readOverlayManifest } = require('../../server-lib/overlays/manifest');
const REGISTRY = require(path.join(ROOT, 'data', 'rubric-registry.json'));

const PORT = offsetPort(3246); // distinct: enforced by test/contracts/port-ledger.test.js
const ANT   = '&translation=antiochian';
const TYLER = '&translation=st-john-damascus-tyler';

const SUNDAY     = '2027-01-10'; // Sunday after Theophany: Great Doxology, Sunday troparion after it
const FEAST_WKDY = '2027-01-07'; // Thursday, Synaxis of the Forerunner: Great Doxology on a weekday
const DAILY_AUG1 = '2026-08-01'; // Saturday "Daily" Orthros of the Procession of the Cross (Great Doxology)
const CROSS      = '2027-09-14'; // Tuesday, the Elevation: veneration stichera after the Doxology
const SMALL_DOX  = '2027-01-12'; // Tuesday: Small Doxology, Aposticha, Dismissal
const VIGIL      = '2027-12-24'; // /api/vigil: Nativity Eve, one of the two vigils the Antiochian usage keeps (GL-091)

const CLOSING = /^(al|ml|dis)-/;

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

async function ids(service, date, q = '') {
  const r = await get(`/api/${service}?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/${service} ${date}${q}: ${r.status}`);
  return r.json.blocks.map(b => b.id);
}

/** The base's closing order after the troparion: Augmented Litany → Morning Litany → Dismissal. */
function assertFullEnding(bs, from, label) {
  const tail = bs.slice(from + 1);
  const firstAl = tail.findIndex(id => /^al-/.test(id));
  const firstMl = tail.findIndex(id => /^ml-/.test(id));
  const firstDis = tail.findIndex(id => /^dis-/.test(id));
  assert.ok(firstAl >= 0 && firstMl > firstAl && firstDis > firstMl,
    `${label}: Augmented Litany, then Morning Litany, then Dismissal after the troparion`);
  assert.equal(bs[bs.length - 1], 'dis-amen', `${label}: ends at the dismissal`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, stdio: 'pipe', env: { ...process.env, PORT: String(PORT) },
  });
  const start = Date.now();
  while (Date.now() - start < 30000) {
    try { if ((await get('/healthz')).status === 200) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
});
after(() => { if (serverProcess) serverProcess.kill(); });

describe('Orthros runs into the Liturgy (GL-082)', () => {
  it('INV-0: the knob is a registry boolean, default off; antiochian sets it, Tyler and the base do not', () => {
    const r = REGISTRY.rubrics.matinsEndsIntoLiturgy;
    assert.ok(r, 'matinsEndsIntoLiturgy missing from the registry');
    assert.equal(r.type, 'boolean');
    assert.equal(r.default, false, 'the OCA default keeps the full ending');
    assert.equal(r.namespace, 'matins.endsIntoLiturgy');
    assert.deepEqual(r.appliesTo, ['matins']);
    assert.equal(getOverlayRubrics('antiochian').matins?.endsIntoLiturgy, true);
    assert.equal(getOverlayRubrics('st-john-damascus-tyler').matins?.endsIntoLiturgy, undefined,
      'Tyler waits on its own ruling (the litanies question)');
    // Declared once, wherever (manifest.json or rubrics/matins.json, GL-147),
    // beside the GL-081 knobs: a key twice refuses the overlay, never last-wins.
    const { manifest: m, errors } = readOverlayManifest('antiochian');
    assert.deepEqual(errors, [], 'no key declared twice, no broken fragment');
    assert.equal(m.rubrics?.matins?.endsIntoLiturgy, true);
    assert.equal(m.rubrics?.matins?.laudsFourPlusFour, true, 'the GL-081 knobs survive beside it');
  });

  it('INV-1: a Great Doxology Orthros ends at the troparion after it — Sunday, weekday feast, "Daily" Orthros', async () => {
    for (const date of [SUNDAY, FEAST_WKDY, DAILY_AUG1]) {
      const ant = await ids('matins', date, ANT);
      const dox = ant.indexOf('great-doxology-trisagion');
      assert.ok(dox >= 0, `${date}: the Great Doxology is sung`);
      assert.deepEqual(ant.slice(dox), ['great-doxology-trisagion', 'trop-after-dox'],
        `${date}: the troparion follows the Doxology and is the last block`);
      assert.ok(!ant.some(id => CLOSING.test(id)), `${date}: no closing litany and no dismissal anywhere`);

      // Control: the base and Tyler keep the whole ending, same date.
      for (const q of ['', TYLER]) {
        const bs = await ids('matins', date, q);
        assertFullEnding(bs, bs.indexOf('trop-after-dox'), `control${q || ' base'} ${date}`);
      }
    }
  });

  it('INV-2: the veneration after the Doxology stays; Orthros ends at its closing rubric', async () => {
    const ant = await ids('matins', CROSS, ANT);
    const trop = ant.indexOf('trop-after-dox');
    assert.ok(trop >= 0 && ant.indexOf('ven-0') > trop, 'veneration stichera follow the troparion');
    assert.equal(ant[ant.length - 1], 'ven-closing', 'the veneration is the last thing in Orthros');
    assert.ok(!ant.some(id => CLOSING.test(id)));
    const base = await ids('matins', CROSS);
    assertFullEnding(base, base.indexOf('ven-closing'), 'control base 09-14');
  });

  it('INV-3: a Small Doxology Matins keeps its litanies and dismissal', async () => {
    const ant = await ids('matins', SMALL_DOX, ANT);
    assert.ok(ant.includes('small-doxology') && !ant.includes('great-doxology'), `${SMALL_DOX} is a Small Doxology day`);
    const base = await ids('matins', SMALL_DOX);
    const tail = (bs) => bs.slice(bs.indexOf('small-doxology'));
    assert.deepEqual(tail(ant), tail(base), 'same ending as the base, block for block');
    assert.ok(ant.includes('ml-opening') && ant.includes('al-opening'));
    assert.equal(ant[ant.length - 1], 'dis-amen');
  });

  it('INV-4: the Matins half of a Vigil keeps its litanies and the dismissal', async () => {
    const ant = (await ids('vigil', VIGIL, ANT)).map(id => id.replace(/^mt-/, ''));
    const trop = ant.lastIndexOf('trop-after-dox');
    assert.ok(trop >= 0, 'the vigil Matins sings the Great Doxology and its troparion');
    assertFullEnding(ant, trop, 'antiochian vigil');
  });
});
