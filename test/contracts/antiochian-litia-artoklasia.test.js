'use strict';

/**
 * Contract (GL-076): the Antiochian Litia and Artoklasia are ONE block after
 * the head-bowing prayer and before the Aposticha, asserted by POSITION and by
 * COUNT on the `antiochian` render, with the OCA base and Tyler as controls.
 *
 * Rules (projects/antiochian-liturgy/research/other-services.md §1):
 *   1. One block, after the head-bowing prayer that ends the Litany of
 *      Completion and before the Aposticha. No Blessing of Bread after the
 *      Troparia (the OCA order's second part).
 *   2. "Rejoice, O Virgin" ONCE (the OCA sings it thrice), Tone 5.
 *   3. The Psalm 33 "Rich men" verse as a troparion in Tone 7: the clergy
 *      once, the choir twice.
 *   4. Which evenings: the days the render already has a Litya (now in the
 *      Antiochian shape), plus any evening the Guide posts a Litia file for
 *      (`antiochian/litia/<civil evening>.json`, the Sundays the Archdiocese
 *      allows). A file replaces the block whole, or inserts it before the
 *      Aposticha when the evening has none.
 *   Knob: vespers.litiaArtoklasia (registry boolean, default off; on in the
 *   antiochian manifest).
 *
 * Synthetic text only. A private store in a temp dir stands in for the
 * licensed files; nothing here reads local-sources/.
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
const { getOverlayRubrics } = require('../../server-lib/overlays/rubrics');
const { readOverlayManifest } = require('../../server-lib/overlays/manifest');
const { applyLitiaPropers, applyServicePropers, LITIA_SECTION } =
  require('../../server-lib/overlays/jurisdiction-propers');
const REGISTRY = require(path.join(ROOT, 'data', 'rubric-registry.json'));

const PORT  = offsetPort(3226); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';
const ANT   = '&translation=antiochian';
const TYLER = '&translation=st-john-damascus-tyler';
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl076-propers-'));
const SRC   = 'synthetic (GL-076 contract)';

// Civil evenings (the API date).
const VIGIL   = '2027-12-05';  // eve of St Nicholas: All-Night Vigil with a Litya, no file (the OCA and Tyler controls)
// The Antiochian usage keeps a vigil on St Raphael's eve and Nativity Eve only
// (vespers.allNightVigilOnlyOn, GL-091), so its Litya-in-a-vigil case is St
// Raphael's: Saturday 2027-11-06, the eve Friday the 5th.
const ANT_VIGIL = '2027-11-05';
const FEAST   = '2027-08-05';  // eve of the Transfiguration: Litya, and a synthetic Litia file
const SAT     = '2027-01-09';  // plain Saturday Great Vespers: no Litya; a synthetic Litia file
const SAT_BARE = '2027-01-16'; // plain Saturday Great Vespers, no file: stays without a Litia
const ALONE   = '2026-12-18';  // Ignatius moved to Saturday: Great Vespers with Litya, served alone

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

async function blocksOf(route, date, q = '') {
  const r = await get(`/api/${route}?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/${route} ${date}${q}: ${r.status}`);
  return r.json.blocks;
}

/** The ordered list of sections, each once per run. */
const runs = (bs) => bs.reduce((a, b) => (a.at(-1) === b.section ? a : [...a, b.section]), []);
const inSection = (bs, s) => bs.filter(b => b.section === s);

/** The block is one contiguous run, directly after the head-bowing prayer's
 *  Amen and directly before the first Aposticha block. Returns its blocks. */
function assertPlaced(bs, label) {
  const at = bs.findIndex(b => b.section === LITIA_SECTION);
  assert.ok(at > 0, `${label}: no '${LITIA_SECTION}' block`);
  const order = runs(bs);
  assert.equal(order.filter(s => s === LITIA_SECTION).length, 1, `${label}: one block, not split`);
  assert.equal(bs[at - 1].id, 'el-bow-amen', `${label}: directly after the head-bowing prayer`);
  assert.equal(bs[at - 1].section, 'Litany of Completion', `${label}: …which ends the Litany of Completion`);
  const block = inSection(bs, LITIA_SECTION);
  assert.equal(bs[at + block.length].section, 'Aposticha', `${label}: directly before the Aposticha`);
  assert.ok(!order.includes('The Litya'), `${label}: no separate OCA Litya`);
  assert.ok(!order.includes('Blessing of Bread'), `${label}: no Blessing of Bread after the Troparia`);
  assert.ok(!bs.some(b => /^bob-/.test(b.id)), `${label}: no OCA Blessing of Bread blocks anywhere`);
  return block;
}

/** The Artoklasia inside the block: Rejoice once (Tone 5), the prayer, the
 *  "Rich men" troparion thrice in Tone 7 (clergy, choir, choir), in that order,
 *  closing the block. */
function assertArtoklasia(block, label) {
  const rejoice = block.filter(b => b.type === 'hymn' && /^Rejoice, O Virgin/.test(b.text));
  assert.equal(rejoice.length, 1, `${label}: "Rejoice, O Virgin" once, not thrice`);
  assert.equal(rejoice[0].tone, 5, `${label}: Rejoice in Tone 5`);
  const rich = block.filter(b => b.type === 'hymn' && /^Rich men have turned poor/.test(b.text));
  assert.equal(rich.length, 3, `${label}: the Ps 33 troparion three times`);
  assert.deepEqual(rich.map(b => b.speaker), ['priest', 'choir', 'choir'], `${label}: clergy once, choir twice`);
  assert.ok(rich.every(b => b.tone === 7), `${label}: Tone 7`);
  assert.equal(new Set(rich.map(b => b.text)).size, 1, `${label}: the same verse each time`);
  const ids = block.map(b => b.id);
  const iRejoice = ids.indexOf(rejoice[0].id);
  const iPrayer = ids.indexOf('art-prayer');
  assert.ok(iRejoice >= 0 && iPrayer > iRejoice, `${label}: the prayer over the loaves after Rejoice`);
  assert.ok(ids.indexOf(rich[0].id) > iPrayer, `${label}: the troparion after the prayer`);
  assert.deepEqual(ids.slice(-3), rich.map(b => b.id), `${label}: the troparion closes the block`);
  // The Litia comes first: every litya-* block precedes the Artoklasia.
  const lastLitya = ids.reduce((m, id, i) => (id.startsWith('litya-') ? i : m), -1);
  assert.ok(lastLitya >= 0 && lastLitya < ids.indexOf('art-rejoice-rubric'), `${label}: the Litia, then the Artoklasia`);
}

function writeLitia(date, entries) {
  const dir = path.join(STORE, JUR, 'litia');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${date}.json`), JSON.stringify({
    _source: SRC, jurisdiction: JUR, service: 'litia', date,
    placement: { section: LITIA_SECTION, before: 'Aposticha', placed: false },
    sections: { [LITIA_SECTION]: entries },
  }));
}

const synthetic = (tag) => [
  { id: `j-lit-${tag}-1`, type: 'hymn', speaker: 'choir', tone: 1, text: `Synthetic litia sticheron ${tag}; Thee we praise.` },
  { id: `j-lit-${tag}-2`, type: 'prayer', speaker: 'deacon', text: `Synthetic litia petition ${tag}.` },
  { id: `j-lit-${tag}-3`, type: 'hymn', speaker: 'choir', tone: 7, text: `Synthetic artoklasia troparion ${tag}.` },
];

before(async () => {
  writeLitia(FEAST, synthetic('feast'));
  writeLitia(SAT, synthetic('sat'));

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

describe('Antiochian Litia and Artoklasia (GL-076)', () => {
  it('INV-0: the knob is a registry boolean, default off; the antiochian overlay turns it on, declared once', () => {
    const r = REGISTRY.rubrics.litiaArtoklasia;
    assert.ok(r, 'litiaArtoklasia missing from the registry');
    assert.equal(r.type, 'boolean');
    assert.equal(r.default, false, 'the OCA default must stay off');
    assert.equal(r.namespace, 'vespers.litiaArtoklasia');
    // GL-147: manifest.json or rubrics/<namespace>.json; a key declared twice is refused.
    assert.deepEqual(readOverlayManifest(JUR).errors, [], 'no key declared twice, no broken fragment');
    const rub = getOverlayRubrics(JUR);
    assert.equal(rub.vespers?.litiaArtoklasia, true);
    assert.equal(rub.vespers?.omitSaturdayKathisma, true, 'GL-075 knobs kept beside it');
    assert.equal(rub.menaion?.textSource, 'antiochian', 'GL-133 Menaion layer kept beside it');
    assert.equal(getOverlayRubrics('st-john-damascus-tyler').vespers?.litiaArtoklasia, undefined);
  });

  it('INV-1: a Litya day with no file: one block before the Aposticha, the Artoklasia counts, nothing after the Troparia', async () => {
    const bs = await blocksOf('service', ANT_VIGIL, ANT);
    const block = assertPlaced(bs, `${ANT_VIGIL} antiochian`);
    assertArtoklasia(block, `${ANT_VIGIL} antiochian`);
    // The vigil still hands over to Matins, under a heading that is not the bread's.
    const order = runs(bs);
    assert.equal(order.at(-1), 'Vigil Blessing');
    assert.equal(order.at(-2), 'Troparia');
    assert.equal(bs.at(-1).id, 'vigil-to-matins');
  });

  it('INV-2: the Vigil route and the served-alone Great Vespers take the same shape', async () => {
    const vigil = await blocksOf('vigil', ANT_VIGIL, ANT);
    const vespersHalf = vigil.filter(b => b.section === LITIA_SECTION);
    assert.ok(vespersHalf.length > 0, 'the Vigil carries the block');
    const service = inSection(await blocksOf('service', ANT_VIGIL, ANT), LITIA_SECTION);
    assert.deepEqual(vespersHalf.map(b => b.text), service.map(b => b.text), 'same block, same text');
    assert.ok(!vigil.some(b => b.section === 'Blessing of Bread' || b.section === 'The Litya'));

    const alone = await blocksOf('service', ALONE, ANT);
    assertArtoklasia(assertPlaced(alone, `${ALONE} antiochian`), `${ALONE} antiochian`);
    assert.equal(runs(alone).at(-1), 'Dismissal', 'served alone: the Vespers dismissal');
  });

  it('INV-3: the controls do not move: base and Tyler keep the OCA Litya before the Aposticha and the Blessing of Bread after the Troparia', async () => {
    for (const q of ['', TYLER]) {
      const bs = await blocksOf('service', VIGIL, q);
      const order = runs(bs);
      assert.ok(!order.includes(LITIA_SECTION), `${q || 'base'}: no Antiochian block`);
      assert.equal(order[order.indexOf('Aposticha') - 1], 'The Litya', `${q || 'base'}: Litya before the Aposticha`);
      assert.equal(order[order.indexOf('Troparia') + 1], 'Blessing of Bread', `${q || 'base'}: Blessing after the Troparia`);
      assert.ok(bs.some(b => b.id === 'bob-psalm33'));
      assert.ok(!bs.some(b => b.id.startsWith('art-')));
    }
  });

  it('INV-4: a Guide file on a Litya day replaces the whole block in place', async () => {
    const bs = await blocksOf('service', FEAST, ANT);
    const block = assertPlaced(bs, `${FEAST} antiochian+file`);
    assert.deepEqual(block.map(b => b.id), synthetic('feast').map(e => e.id), 'exactly the file\'s entries, in order');
    assert.ok(block.every(b => b.source === `${JUR}-propers` && b.attribution === JUR), 'credited to the file');
    assert.ok(!bs.some(b => /^(art-|litya-)/.test(b.id)), 'no base Litia or Artoklasia left behind');
    const r = await get(`/api/service?date=${FEAST}${ANT}`);
    assert.equal(r.json.jurisdictionPropers?.litia?.mode, 'replaced');
  });

  it('INV-5: a Guide file on an evening with no Litya inserts the block after the head-bowing prayer, before the Aposticha', async () => {
    const before = await blocksOf('service', SAT_BARE, ANT);
    assert.ok(!runs(before).includes(LITIA_SECTION), `${SAT_BARE}: no file, no Litia`);

    const bs = await blocksOf('service', SAT, ANT);
    const block = assertPlaced(bs, `${SAT} antiochian+file`);
    assert.deepEqual(block.map(b => b.id), synthetic('sat').map(e => e.id));
    const r = await get(`/api/service?date=${SAT}${ANT}`);
    assert.equal(r.json.jurisdictionPropers?.litia?.mode, 'inserted');
    assert.equal(r.json.jurisdictionPropers?.litia?.before, 'Aposticha');
    assert.ok(r.json.attribution, 'the response carries the attribution notice');

    // The file is the jurisdiction's: it never reaches another render.
    const base = await blocksOf('service', SAT, '');
    assert.ok(!runs(base).includes(LITIA_SECTION), 'base: a jurisdiction file never reaches the OCA render');
    const tyler = await blocksOf('service', SAT, TYLER);
    assert.ok(!runs(tyler).includes(LITIA_SECTION), 'Tyler: never reaches the parish render');
  });

  it('INV-6: the same evening on the service page and in the you/your register', async () => {
    const page = await get(`/service?date=${SAT}${ANT}`);
    assert.equal(page.status, 200);
    const iLitia = page.body.indexOf('Synthetic litia sticheron sat');
    const iBow = page.body.indexOf('Blessed and glorified be the might of Thy Kingdom');
    const apost = (await blocksOf('service', SAT, ANT)).find(b => b.section === 'Aposticha' && b.type === 'hymn');
    const iApost = page.body.indexOf(apost.text.slice(0, 40));
    assert.ok(iBow > 0 && iLitia > iBow, 'page: after the head-bowing prayer');
    assert.ok(iApost > iLitia, 'page: before the Aposticha');

    const yy = await blocksOf('service', SAT, `${ANT}&pronoun=yy`);
    const hymn = yy.find(b => b.id === 'j-lit-sat-1');
    assert.ok(hymn, 'yy: the block is there');
    assert.ok(!/\bThee\b/.test(hymn.text), 'yy: the file\'s text is in the service\'s register');
  });

  it('INV-7: placement rules, unit level: knob off, a parish that serves the Litya only on its own days, no Aposticha', () => {
    const base = [
      { id: 'el-bow-amen', section: 'Litany of Completion' },
      { id: 'apost-1', section: 'Aposticha' },
    ];
    const file = { _source: SRC, jurisdiction: JUR, sections: { [LITIA_SECTION]: synthetic('u') } };
    const on = { vespers: { litiaArtoklasia: true } };

    const ins = applyLitiaPropers(base, file, on, { strict: true });
    assert.deepEqual(ins.blocks.map(b => b.id), ['el-bow-amen', 'j-lit-u-1', 'j-lit-u-2', 'j-lit-u-3', 'apost-1']);
    assert.equal(ins.report.mode, 'inserted');

    const off = applyLitiaPropers(base, file, {}, { strict: true });
    assert.equal(off.blocks, base, 'knob off: the same array, untouched');
    assert.match(off.report.why, /litiaArtoklasia is off/);

    for (const policy of ['greatFeastsOnly', 'never']) {
      const r = applyLitiaPropers(base, file, { vespers: { litiaArtoklasia: true, servesLitya: policy } });
      assert.equal(r.blocks, base, `${policy}: an optional Litia is not added`);
      assert.ok(r.report.skipped);
    }
    // …but a day that has its own block still takes the file's text.
    const withBlock = [base[0], { id: 'art-prayer', section: LITIA_SECTION }, base[1]];
    const rep = applyLitiaPropers(withBlock, file, { vespers: { litiaArtoklasia: true, servesLitya: 'never' } });
    assert.equal(rep.report.mode, 'replaced');
    assert.deepEqual(rep.blocks.map(b => b.id), ['el-bow-amen', 'j-lit-u-1', 'j-lit-u-2', 'j-lit-u-3', 'apost-1']);

    const noApost = applyLitiaPropers([base[0]], file, on);
    assert.ok(noApost.report.skipped && /no 'Aposticha'/.test(noApost.report.why));
    assert.throws(() => applyLitiaPropers(base,
      { ...file, sections: { [LITIA_SECTION]: [{ keep: 'nope' }] } }, on, { strict: true }), /keep names no base block/);
  });

  it('INV-8: only Vespers reads a Litia file, and the hook does not mutate its input', () => {
    const env = { JURISDICTION_PROPERS_DIR: STORE, JURISDICTION_PUBLIC: JUR };
    const bs = [{ id: 'el-bow-amen', section: 'Litany of Completion' }, { id: 'apost-1', section: 'Aposticha' }];
    // Matins never reads a Litia file.
    const m = applyServicePropers(bs, { translation: JUR, service: 'matins', date: SAT, env });
    assert.equal(m.blocks, bs);
    // Vespers with the file: a new array with the insert, reported.
    const v = applyServicePropers(bs, { translation: JUR, service: 'vespers', date: SAT, env });
    assert.notEqual(v.blocks, bs);
    assert.equal(v.jurisdictionPropers.litia.mode, 'inserted');
    assert.deepEqual(bs.map(b => b.id), ['el-bow-amen', 'apost-1'], 'the input is not mutated');
  });
});
