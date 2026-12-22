'use strict';

/**
 * Contract (GL-075): the Antiochian Vespers structure rules, asserted by
 * POSITION on the `antiochian` render, with the OCA base and Tyler as the
 * control that must not move.
 *
 * Rules (projects/antiochian-liturgy/RESEARCH-all-services.md "Great and
 * Daily Vespers"; research/other-services.md §1-2):
 *   1. Saturday evening: the Great Litany goes straight to Lord, I Call — no
 *      "Blessed is the Man", no Little Litany (knob vespers.omitSaturdayKathisma).
 *      An All-Night Vigil keeps it (the Antiochian vigil sheet prints it).
 *   2. Weekdays: no read Kathisma (existing knob vespers.omitReadKathisma).
 *   3. Lord, I Call starts at verse 10 on Saturday evening, verse 6 on a
 *      weekday. The base already does; asserted here, and through a synthetic
 *      propers file that keeps the base's verse blocks (the stichera split
 *      itself is the file's: it carries the saint's rank).
 *   4. Aposticha end with a Theotokion in the tone of the saint's Glory. The
 *      base already does.
 *   5. Daily Vespers: when the day's Menaion holds six stichera the Octoechos
 *      drops out (knob lordICall.dailyMenaionUpToSix); with three, 3 + 3 stays.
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
const { getOverlayRubrics, mergeRubrics } = require('../../server-lib/overlays/rubrics');
const { readOverlayManifest } = require('../../server-lib/overlays/manifest');
const REGISTRY = require(path.join(ROOT, 'data', 'rubric-registry.json'));

const PORT  = offsetPort(3082); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';
const ANT   = '&translation=antiochian';
const TYLER = '&translation=st-john-damascus-tyler';
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl075-propers-'));
const SRC   = 'synthetic (GL-075 contract)';

// Civil evenings (the API date); the content is the next day's.
const SAT     = '2027-01-09';  // Saturday Great Vespers, tone 7; saint's Glory at the Aposticha
const VIGIL   = '2027-06-19';  // Saturday All-Night Vigil (eve of Pentecost)
const FRI_GV  = '2027-03-19';  // Friday-evening Great Vespers in Lent (content day Saturday)
const WEEKDAY = '2027-01-14';  // Thursday Daily Vespers; Aposticha Glory in tone 6
const THREE   = '2027-01-15';  // Friday Daily Vespers; the Menaion has 3 stichera
const SIX     = '2027-01-03';  // Sunday evening Daily Vespers; two commemorations, 3 + 3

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

/** The section that follows Vespers' Great Litany (the first Peace Litany). */
function afterGreatLitany(bs) {
  let i = bs.findIndex(b => b.section === 'The Peace Litany');
  assert.ok(i >= 0, 'no Great Litany');
  while (bs[i]?.section === 'The Peace Litany') i++;
  return bs[i]?.section;
}

const isReadKathisma = (b) => /^(gv-)?k\d+-/.test(b.id);
const section = (bs, name) => bs.filter(b => b.section === name);

/** Lord, I Call's numbered stichoi in order: [[verse, hymn-block], …]. Every
 *  `lic-verse-N` must be followed directly by its `lic-hymn-vN`. */
function licPairs(bs) {
  const lic = section(bs, 'Lord, I Have Cried');
  const out = [];
  lic.forEach((b, i) => {
    const m = /^lic-verse-(\d+)$/.exec(b.id);
    if (!m) return;
    const next = lic[i + 1];
    assert.equal(next?.id, `lic-hymn-v${m[1]}`, `verse ${m[1]} is not followed by its sticheron`);
    out.push([Number(m[1]), next]);
  });
  return out;
}

const countdown = (n) => Array.from({ length: n }, (_, i) => n - i);

function writePropers(date, sections) {
  const dir = path.join(STORE, JUR, 'vespers');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${date}.json`),
    JSON.stringify({ _source: SRC, jurisdiction: JUR, service: 'vespers', date, sections }));
}

/** A synthetic Lord, I Call that keeps the base's refrain, psalms and the
 *  stichoi from `top` down, and sets its own sticheron on each. */
function licFile(top, tone) {
  const out = [{ keep: 'lic-refrain' }, { keepPrefix: 'ps14' }];
  for (const v of countdown(top)) {
    out.push({ keep: `lic-verse-${v}` });
    out.push({ id: `lic-hymn-v${v}`, type: 'hymn', speaker: 'choir', tone, text: `Synthetic sticheron on verse ${v}.` });
  }
  return out;
}

before(async () => {
  // Two of the dates get a file; the rest must render with none.
  writePropers(SAT, {
    // The base has no Kathisma on an Antiochian Saturday, so a file's Kathisma
    // has nowhere to land: reported as skipped, never inserted.
    'Kathisma': [{ id: 'syn-kathisma', type: 'rubric', text: 'Synthetic kathisma.' }],
    'Lord, I Have Cried': licFile(10, 1),
    'Aposticha': [
      { id: 'syn-apost-1', type: 'hymn', speaker: 'choir', tone: 1, text: 'Synthetic aposticha sticheron.' },
      { keep: 'apost-glory-label' },
      { id: 'syn-apost-glory', type: 'hymn', speaker: 'choir', tone: 3, label: 'For the saint', text: 'Synthetic Glory.' },
      { keep: 'apost-now-label' },
      { id: 'syn-apost-now', type: 'hymn', speaker: 'choir', tone: 3, label: 'Theotokion', text: 'Synthetic Theotokion.' },
    ],
  });
  writePropers(WEEKDAY, { 'Lord, I Have Cried': licFile(6, 2) });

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

describe('Antiochian Vespers structure (GL-075)', () => {
  it('INV-0: the knobs are registry booleans, default off; the antiochian manifest turns on all three', () => {
    for (const [id, ns, applies] of [
      ['omitSaturdayKathisma', 'vespers.omitSaturdayKathisma', 'greatVespers'],
      ['omitReadKathisma', 'vespers.omitReadKathisma', 'vespers'],
      ['licDailyMenaionUpToSix', 'lordICall.dailyMenaionUpToSix', 'dailyVespers'],
    ]) {
      const r = REGISTRY.rubrics[id];
      assert.ok(r, `${id} missing from the registry`);
      assert.equal(r.type, 'boolean');
      assert.equal(r.default, false, `${id}: the OCA default must stay off`);
      assert.equal(r.namespace, ns);
      assert.ok(r.appliesTo.includes(applies));
    }
    const rub = getOverlayRubrics('antiochian');
    assert.equal(rub.vespers?.omitSaturdayKathisma, true);
    assert.equal(rub.vespers?.omitReadKathisma, true);
    assert.equal(rub.lordICall?.dailyMenaionUpToSix, true);
    assert.equal(getOverlayRubrics('oca').vespers?.omitSaturdayKathisma, undefined);
  });

  it('INV-0a: the antiochian overlay declares each knob once, beside GL-133\'s Menaion layer, wherever it is declared', () => {
    // JSON.parse keeps the LAST of two same-named keys, so a second "rubrics"
    // block would silently drop the first one's keys. Since GL-147 the knobs
    // may sit in manifest.json or in rubrics/<namespace>.json; the loader
    // refuses a key declared twice (in one file or across files) and folds
    // the rest, so assert no such error and the folded knobs.
    const { manifest, errors } = readOverlayManifest(JUR);
    assert.deepEqual(errors, [], 'no key declared twice, no broken fragment');
    const rub = manifest.rubrics;
    assert.equal(rub.menaion?.textSource, 'antiochian', 'GL-133: menaion.textSource');
    assert.equal(rub.vespers?.omitSaturdayKathisma, true);
    assert.equal(rub.vespers?.omitReadKathisma, true);
    assert.equal(rub.lordICall?.dailyMenaionUpToSix, true);
    // And the resolved chain carries all of them.
    const resolved = getOverlayRubrics(JUR);
    assert.equal(resolved.menaion?.textSource, 'antiochian');
    assert.equal(resolved.vespers?.omitSaturdayKathisma, true);
    assert.equal(resolved.lordICall?.dailyMenaionUpToSix, true);
  });

  it('INV-0b: a child overlay\'s namespace merges into its parent\'s instead of replacing it', () => {
    // A parish on top of `antiochian` that sets vespers.servesLitya must keep
    // the jurisdiction's vespers.omitSaturdayKathisma.
    const merged = mergeRubrics(
      { vespers: { omitSaturdayKathisma: true, omitReadKathisma: true }, omitCatechumensSeasons: ['a'] },
      { vespers: { servesLitya: 'never', omitReadKathisma: false }, omitCatechumensSeasons: ['b'] });
    assert.deepEqual(merged, {
      vespers: { omitSaturdayKathisma: true, omitReadKathisma: false, servesLitya: 'never' },
      omitCatechumensSeasons: ['b'],
    });
  });

  it('INV-1: Saturday evening goes from the Great Litany straight to Lord, I Call', async () => {
    const ant = (await service(SAT, ANT)).blocks;
    assert.equal(afterGreatLitany(ant), 'Lord, I Have Cried');
    assert.ok(!ant.some(b => b.section === 'Kathisma'), 'no Kathisma');
    assert.ok(!ant.some(b => b.section === 'Little Litany'), 'no Little Litany');
    // Control: OCA and Tyler sing "Blessed is the Man" and its Little Litany there.
    for (const q of ['', TYLER]) {
      const bs = (await service(SAT, q)).blocks;
      assert.equal(afterGreatLitany(bs), 'Kathisma', `control${q}`);
      assert.ok(bs.some(b => b.id === 'kathisma-heading'), `control${q}: "Blessed is the Man"`);
    }
  });

  it('INV-2: an All-Night Vigil on Saturday keeps "Blessed is the Man"', async () => {
    const r = await service(VIGIL, ANT);
    assert.equal(r.serviceType, 'all-night-vigil');
    assert.equal(afterGreatLitany(r.blocks), 'Kathisma');
    assert.ok(r.blocks.some(b => b.id === 'kathisma-heading'));
  });

  it('INV-2b: a Friday-evening Great Vespers keeps "Blessed is the Man" (the knob is Saturday evening only)', async () => {
    // The content day is Saturday; the Kathisma branch matches Saturday AND
    // Sunday content days, so the knob must check for Sunday itself.
    const r = await service(FRI_GV, ANT);
    assert.equal(r.serviceType, 'greatVespers');
    assert.equal(afterGreatLitany(r.blocks), 'Kathisma');
    assert.ok(r.blocks.some(b => b.id === 'kathisma-heading'), '"Blessed is the Man"');
  });

  it('INV-3: a weekday reads no Kathisma (Great Litany → Lord, I Call); the base still reads it', async () => {
    const ant = (await service(WEEKDAY, ANT)).blocks;
    assert.ok(!ant.some(isReadKathisma), 'no read Kathisma');
    assert.equal(afterGreatLitany(ant), 'Lord, I Have Cried');
    const base = (await service(WEEKDAY)).blocks;
    assert.ok(base.some(isReadKathisma), 'control: the base reads the Kathisma');
    assert.equal(afterGreatLitany(base), 'Kathisma');
  });

  it('INV-4: Lord, I Call starts at verse 10 on Saturday evening and at verse 6 on a weekday', async () => {
    const sat = licPairs((await service('2027-01-16', ANT)).blocks);   // no file: the base structure
    assert.deepEqual(sat.map(p => p[0]), countdown(10));
    const wk = licPairs((await service('2027-01-18', ANT)).blocks);
    assert.deepEqual(wk.map(p => p[0]), countdown(6));
  });

  it('INV-5: a propers file\'s stichera land on the base\'s stichoi, 10…1 on Saturday, 6…1 on a weekday', async () => {
    for (const [date, top] of [[SAT, 10], [WEEKDAY, 6]]) {
      const r = await service(date, ANT);
      const jp = r.jurisdictionPropers;
      assert.equal(jp?.source, SRC, `${date}: the synthetic file was applied`);
      assert.deepEqual(jp.missingKeeps, [], `${date}: every kept stichos exists in the base`);
      const pairs = licPairs(r.blocks);
      assert.deepEqual(pairs.map(p => p[0]), countdown(top));
      for (const [v, hymn] of pairs) assert.equal(hymn.text, `Synthetic sticheron on verse ${v}.`);
      // The file's Lord, I Call sits where the base's did: after the Great Litany.
      assert.equal(afterGreatLitany(r.blocks), 'Lord, I Have Cried');
    }
    const sat = (await service(SAT, ANT)).jurisdictionPropers;
    assert.deepEqual(sat.skipped, ['Kathisma'], 'a file\'s Kathisma has no Saturday slot to land in');
  });

  it('INV-6: the Aposticha end with a Theotokion in the tone of the saint\'s Glory', async () => {
    for (const date of ['2027-01-16', '2027-01-18', WEEKDAY]) {
      const ap = section((await service(date, ANT)).blocks, 'Aposticha');
      const ids = ap.map(b => b.id);
      const g = ids.indexOf('apost-glory-hymn');
      assert.ok(g >= 0, `${date}: the saint has an Aposticha Glory`);
      assert.deepEqual(ids.slice(g), ['apost-glory-hymn', 'apost-now-label', 'apost-now-hymn'],
        `${date}: Glory, then "Now and ever", then the Theotokion ends the section`);
      const now = ap[ap.length - 1];
      assert.match(now.label || '', /Theotokion/, `${date}: the last hymn is a Theotokion`);
      assert.equal(now.tone, ap[g].tone, `${date}: Theotokion in the Glory's tone`);
    }
    // Through a propers file: its Theotokion is the last block, after its Glory.
    const ap = section((await service(SAT, ANT)).blocks, 'Aposticha');
    assert.deepEqual(ap.slice(-3).map(b => b.id), ['syn-apost-glory', 'apost-now-label', 'syn-apost-now']);
  });

  it('INV-7: Daily Vespers — the Octoechos drops out when the Menaion has six', async () => {
    const lic = async (date, q) => licPairs((await service(date, q)).blocks).map(([v, h]) => [v, h.source]);
    assert.deepEqual(await lic(SIX, ANT), countdown(6).map(v => [v, 'menaion']), 'six of the saints');
    // Control: the OCA order's 3 + 3 for the same evening, for the base and Tyler.
    const split = [[6, 'octoechos'], [5, 'octoechos'], [4, 'octoechos'], [3, 'menaion'], [2, 'menaion'], [1, 'menaion']];
    assert.deepEqual(await lic(SIX, ''), split);
    assert.deepEqual(await lic(SIX, TYLER), split);
    // Fewer than six: 3 + 3 stays for Antiochians too. 2027-01-12 holds five
    // rows (3 + 2 for two commemorations); a 5 + 1 would follow the row count.
    assert.deepEqual(await lic(THREE, ANT), split);
    assert.deepEqual(await lic('2027-01-12', ANT), split);
  });
});
