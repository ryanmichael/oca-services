'use strict';

/**
 * Contract (GL-081): the Antiochian Orthros structure rules, asserted by
 * POSITION on the `antiochian` render of /api/matins (and the Matins half of
 * /api/vigil), with the OCA base and Tyler as the control that must not move.
 *
 * Rules (projects/antiochian-liturgy/RESEARCH-all-services.md "Orthros";
 * research/other-services.md §4; the Antiochian typikon [S1]). Spec:
 * features/antiochian-orthros-structure.md.
 *   1. No Psalter kathismata: the kathisma hymns follow the troparia together,
 *      no psalms, no Little Litany between them (matins.omitPsalterKathismata).
 *   2. Canon = katavasiae only, ode by ode, with the Magnificat before Ode 9;
 *      no irmoi, no canon troparia (matins.canonKatavasiaeOnly).
 *   3. Sunday Praises with a saint: 8 = 4 Resurrection + 4 saint, on the eight
 *      Octoechos verses (matins.laudsFourPlusFour). A saint with 3 keeps the base.
 *   4. The Great Doxology is sung on a weekday feast ("Daily" Orthros, Aug 1),
 *      in the tone of the Doxastikon (matins.greatDoxologyInDoxastikonTone).
 *   5. The Sunday troparion after the Doxology goes by tone block: tones 1–4
 *      "Today salvation", 5–8 "Having risen", by the tone of the WEEK
 *      (matins.troparionAfterDoxologyByToneBlock). The base alternates odd/even.
 *
 * Reads no licensed text: every hymn here is the base's (OCA) text, compared
 * by block id, source address and position.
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
const MATINS_FIXED = require(path.join(ROOT, 'fixed-texts', 'matins-fixed.json'));

const PORT = offsetPort(3081); // distinct: enforced by test/contracts/port-ledger.test.js
const ANT   = '&translation=antiochian';
const TYLER = '&translation=st-john-damascus-tyler';

const SUN_T7   = '2027-01-10'; // Sunday, tone 7 week; a katavasia in every ode; Doxastikon tone 6
const SUN_T2   = '2027-01-31'; // Sunday, tone 2 week
const SAINT4   = '2027-01-17'; // Sunday, St Anthony: the Menaion's own Praises, 4 stichera (one a repeat)
const SAINT3   = '2027-12-12'; // Sunday, St Spyridon: the Menaion's own Praises, only 3
const WEEKDAY  = '2027-01-07'; // Thursday: two Psalter kathismata, two sessional hymns
const AUG1     = '2026-08-01'; // Saturday "Daily" Orthros of the Procession of the Cross (the sheet's own example)
const VIGIL    = '2027-12-24'; // /api/vigil: Nativity Eve, one of the two vigils the Antiochian usage keeps (GL-091)
const WEEKDAY_SAINT = '2027-01-20'; // Wednesday, St Euthymius: the Menaion's own Praises (4), no Resurrection to pair
const TRANSFIG_SUN  = '2028-08-06'; // Sunday, the Transfiguration: a Great Feast of the Lord displaces the Resurrection
const fs = require('node:fs');

const TODAY_SALVATION = MATINS_FIXED.troparionAfterDoxology.todaySalvation.text;
const HAVING_RISEN    = MATINS_FIXED.troparionAfterDoxology.havingRisen.text;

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

async function matins(date, q = '') {
  const r = await get(`/api/matins?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/matins ${date}${q}: ${r.status}`);
  return r.json;
}

const isPsalter = (b) => /^k\d+-/.test(b.id) || /^kathisma-\d+-rubric$/.test(b.id);
const isKathismaLitany = (b) => /^ll-\d+-/.test(b.id);
const idx = (bs, id) => bs.findIndex(b => b.id === id);
/** Section names in render order, consecutive runs collapsed. */
const sectionRuns = (bs) => bs.reduce((a, b) => (a[a.length - 1] === b.section ? a : [...a, b.section]), []);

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

describe('Antiochian Orthros structure (GL-081)', () => {
  it('INV-0: the five knobs are registry booleans, default off; the antiochian manifest turns them on', () => {
    const KNOBS = [
      ['omitMatinsPsalterKathismata', 'matins.omitPsalterKathismata'],
      ['matinsCanonKatavasiaeOnly', 'matins.canonKatavasiaeOnly'],
      ['laudsFourPlusFour', 'matins.laudsFourPlusFour'],
      ['greatDoxologyInDoxastikonTone', 'matins.greatDoxologyInDoxastikonTone'],
      ['troparionAfterDoxologyByToneBlock', 'matins.troparionAfterDoxologyByToneBlock'],
    ];
    const ant = getOverlayRubrics('antiochian');
    for (const [id, ns] of KNOBS) {
      const r = REGISTRY.rubrics[id];
      assert.ok(r, `${id} missing from the registry`);
      assert.equal(r.type, 'boolean');
      assert.equal(r.default, false, `${id}: the OCA default must stay off`);
      assert.equal(r.namespace, ns);
      assert.ok(r.appliesTo.includes('matins'));
      const leaf = ns.split('.')[1];
      assert.equal(ant.matins?.[leaf], true, `antiochian sets ${ns}`);
      assert.equal(getOverlayRubrics('st-john-damascus-tyler').matins?.[leaf], undefined, `Tyler leaves ${ns} unset`);
    }
  });

  it('INV-0b: the antiochian overlay declares the Menaion text source and the five Matins knobs once each, wherever they are declared', () => {
    // A second "rubrics" key would parse silently: JSON keeps the last one and
    // the other block's keys vanish (GL-133 owns menaion.textSource). Since
    // GL-147 the knobs may sit in manifest.json or rubrics/<namespace>.json;
    // the loader refuses any key declared twice and folds the rest.
    const { manifest: m, errors } = readOverlayManifest('antiochian');
    assert.deepEqual(errors, [], 'no key declared twice, no broken fragment');
    assert.equal(m.rubrics?.menaion?.textSource, 'antiochian', 'menaion.textSource (GL-133) survives');
    for (const k of ['omitPsalterKathismata', 'canonKatavasiaeOnly', 'laudsFourPlusFour',
      'greatDoxologyInDoxastikonTone', 'troparionAfterDoxologyByToneBlock']) {
      assert.equal(m.rubrics?.matins?.[k], true, `rubrics.matins.${k}`);
    }
  });

  it('INV-1: no Psalter kathismata — the kathisma hymns follow the troparia together; the base reads the psalms', async () => {
    for (const date of [SUN_T7, WEEKDAY]) {
      const ant = (await matins(date, ANT)).blocks;
      assert.ok(!ant.some(isPsalter), `${date}: no Psalter kathisma`);
      assert.ok(!ant.some(isKathismaLitany), `${date}: no Little Litany after a kathisma`);
      // Position: the sessional hymns sit straight after the last troparion, in order.
      const lastTrop = ant.map(b => b.section).lastIndexOf('Troparia');
      const sed = ant.filter(b => /^sedalen-\d+$/.test(b.id));
      assert.ok(sed.length >= 1, `${date}: the kathisma hymns are kept`);
      assert.deepEqual(ant.slice(lastTrop + 1, lastTrop + 1 + sed.length).map(b => b.id),
        sed.map((_, k) => `sedalen-${k}`), `${date}: kathisma hymns follow the troparia with nothing between`);
      for (const q of ['', TYLER]) {
        const bs = (await matins(date, q)).blocks;
        assert.ok(bs.some(isPsalter), `control${q} ${date}: the base reads the Psalter`);
        assert.ok(bs.some(isKathismaLitany), `control${q} ${date}: and the Little Litany after it`);
        // The same hymns, same ids, in both renders.
        assert.deepEqual(bs.filter(b => /^sedalen-\d+$/.test(b.id)).map(b => b.text), sed.map(b => b.text));
      }
    }
    // Sunday: hymns, then the Polyeleos, as before.
    const ant = (await matins(SUN_T7, ANT)).blocks;
    assert.deepEqual(sectionRuns(ant).slice(sectionRuns(ant).indexOf('Troparia'), sectionRuns(ant).indexOf('Troparia') + 4),
      ['Troparia', 'Kathisma 1', 'Kathisma 2', 'Polyeleios']);
  });

  it('INV-2: the canon is its katavasiae ode by ode — no irmoi, no troparia; litanies, kontakion and Magnificat in place', async () => {
    const ant = (await matins(SUN_T7, ANT)).blocks;
    const odeIds = ant.filter(b => /^canon-ode\d/.test(b.id)).map(b => b.id);
    assert.deepEqual(odeIds, [1, 3, 4, 5, 6, 7, 8, 9].map(n => `canon-ode${n}-katav`),
      'one katavasia per ode, in ode order, and nothing else of the canon');
    for (const b of ant.filter(b => /-katav$/.test(b.id))) {
      assert.equal(b.type, 'hymn'); assert.equal(b.label, 'Katavasia'); assert.ok(b.src, `${b.id} carries its source`);
    }
    const at = (id) => { const i = idx(ant, id); assert.ok(i >= 0, `${id} present`); return i; };
    // Little Litany after Ode 3, 6, 9; kontakion after Ode 6; Magnificat between Ode 8 and Ode 9.
    assert.ok(at('canon-ode3-katav') < at('canon-ll3-opening') && at('canon-ll3-opening') < at('canon-ode4-katav'));
    assert.ok(at('canon-ode6-katav') < at('canon-ll6-opening') && at('canon-ll6-opening') < at('canon-kontakion')
      && at('canon-kontakion') < at('canon-ode7-katav'));
    assert.ok(at('canon-ode8-katav') < at('mag-refrain-0') && at('mag-refrain-final') < at('canon-ode9-katav'));
    assert.ok(at('canon-ode9-katav') < at('canon-ll9-opening'));
    // Same katavasia texts as the base, which sings them after its irmoi and troparia.
    const base = (await matins(SUN_T7)).blocks;
    assert.ok(base.some(b => /-irmos$/.test(b.id)) && base.some(b => /^canon-ode\d-trop-/.test(b.id)),
      'control: the base sings irmoi and troparia');
    assert.deepEqual(ant.filter(b => /-katav$/.test(b.id)).map(b => b.text),
      base.filter(b => /-katav$/.test(b.id)).map(b => b.text));
  });

  it('INV-2b: an ode with no katavasia in our sources keeps its place with a placeholder', async () => {
    const ant = (await matins(SAINT4, ANT)).blocks;
    const odeIds = ant.filter(b => /^canon-ode\d/.test(b.id)).map(b => b.id.replace(/-missing$/, ''));
    assert.deepEqual(odeIds, [1, 3, 4, 5, 6, 7, 8, 9].map(n => `canon-ode${n}-katav`));
    const missing = ant.filter(b => /-katav-missing$/.test(b.id));
    assert.ok(missing.length > 0, 'the fixture date lacks some katavasiae');
    for (const b of missing) assert.equal(b.type, 'rubric');
  });

  it('INV-3: Sunday Praises with a saint are 4 Resurrection + 4 saint on the eight Octoechos verses', async () => {
    const ant  = (await matins(SAINT4, ANT)).blocks;
    const base = (await matins(SAINT4)).blocks;
    const hymns = ant.filter(b => /^lauds-hymn-\d$/.test(b.id));
    const verses = ant.filter(b => /^lauds-verse-\d$/.test(b.id));
    assert.equal(hymns.length, 8);
    assert.deepEqual(ant.filter(b => /^lauds-(hymn|verse)-\d$/.test(b.id)).map(b => b.id),
      [0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => [`lauds-verse-${i}`, `lauds-hymn-${i}`]), 'verse, then its sticheron');
    const week = (await matins(SAINT4, ANT)).tone;
    hymns.slice(0, 4).forEach((b, i) => {
      assert.equal(b.src?.file, 'octoechos.json', `slot ${i + 1} is the Resurrection`);
      assert.deepEqual(b.src.path, [`tone${week}`, 'sunday', 'matins', 'laudsStichera', i]);
    });
    verses.forEach((b, i) => assert.deepEqual(b.src?.path, [`tone${week}`, 'sunday', 'matins', 'laudsStichera', i, 'verse']));
    // Slots 5–8: the saint's four, in the base's order (the base sings them alone).
    const saint = base.filter(b => /^lauds-hymn-\d$/.test(b.id));
    assert.equal(saint.length, 4);
    assert.deepEqual(hymns.slice(4).map(b => [b.text, b.src.file]), saint.map(b => [b.text, b.src.file]));
    assert.match(saint[0].src.file, /^menaion\//);
    // The Glory and Now are untouched.
    const tail = (bs) => bs.filter(b => b.section === 'Lauds' && !/^lauds-(hymn|verse)-/.test(b.id));
    assert.deepEqual(tail(ant), tail(base));
  });

  it('INV-3b: no 4+4 where it is not sourced — a saint with 3, an Octoechos Sunday, the base and Tyler', async () => {
    const lauds = async (d, q) => (await matins(d, q)).blocks.filter(b => b.section === 'Lauds');
    assert.deepEqual(await lauds(SAINT3, ANT), await lauds(SAINT3), 'a saint with 3: base Praises kept');
    assert.deepEqual(await lauds(SUN_T7, ANT), await lauds(SUN_T7), 'Resurrection Praises: unchanged');
    // A Pentecostarion Sunday whose base Praises are a saint's four (2026-05-10,
    // the Samaritan Woman): the season has its own Praises, so no 4 + 4.
    assert.match((await lauds('2026-05-10')).find(b => b.id === 'lauds-hymn-0').src.file, /^menaion\//);
    assert.deepEqual(await lauds('2026-05-10', ANT), await lauds('2026-05-10'), 'Pentecostarion: base Praises kept');
    assert.equal((await lauds(SAINT4, TYLER)).filter(b => /^lauds-hymn-/.test(b.id)).length, 4, 'Tyler: base Praises');
  });

  it('INV-3c: no 4+4 on a weekday saint or on a Sunday Great Feast of the Lord — the base Praises, slot by slot', async () => {
    // Each fixture has Praises the 4+4 rule would otherwise rewrite: the
    // Menaion's own, four or more. Compared by position (id, source address, text).
    const slots = async (d, q) => (await matins(d, q)).blocks
      .filter(b => b.section === 'Lauds')
      .map(b => [b.id, b.src?.file ?? null, JSON.stringify(b.src?.path ?? null), b.text]);
    for (const [date, why] of [[WEEKDAY_SAINT, 'weekday saint'], [TRANSFIG_SUN, 'Transfiguration on a Sunday']]) {
      const base = await slots(date);
      const hymns = base.filter(([id]) => /^lauds-hymn-\d$/.test(id));
      assert.ok(hymns.length >= 4, `${date} (${why}): the fixture has at least 4 Praises stichera`);
      assert.ok(hymns.every(([, file]) => /^menaion\//.test(file || '')), `${date} (${why}): the base Praises are the Menaion's`);
      assert.ok(!hymns.some(([, file]) => file === 'octoechos.json'), `${date}: no Resurrection sticheron in the base`);
      assert.deepEqual(await slots(date, ANT), base, `${date} (${why}): antiochian keeps the base Praises`);
    }
  });

  it('INV-4: a "Daily" Orthros on a feast sings the Great Doxology, in the tone of the Doxastikon', async () => {
    for (const date of [AUG1, SUN_T7]) {
      const bs = (await matins(date, ANT)).blocks;
      assert.ok(!bs.some(b => b.id === 'small-doxology'), `${date}: no Small Doxology`);
      const gd = idx(bs, 'great-doxology');
      const dox = bs.find(b => b.id === 'lauds-doxastikon');
      assert.ok(gd > idx(bs, 'lauds-doxastikon'), `${date}: the Great Doxology follows the Praises' Glory`);
      assert.equal(bs[gd - 1].id, 'glory-shown-light');
      assert.equal(bs[gd].tone, dox.tone, `${date}: Great Doxology in the Doxastikon's tone (${dox.tone})`);
      const ctl = (await matins(date)).blocks.find(b => b.id === 'great-doxology');
      assert.equal(ctl.tone, undefined, `control ${date}: the base gives the Doxology no tone`);
    }
  });

  it('INV-5: the Sunday troparion after the Doxology goes by tone block of the week (1–4 / 5–8)', async () => {
    const trop = async (d, q) => {
      const bs = (await matins(d, q)).blocks;
      const i = idx(bs, 'trop-after-dox');
      assert.equal(bs[i - 1].id, 'great-doxology-trisagion', `${d}${q}: straight after the Doxology's Trisagion`);
      return bs[i].text;
    };
    assert.equal((await matins(SUN_T7, ANT)).tone, 7);
    assert.equal(await trop(SUN_T7, ANT), HAVING_RISEN, 'tone 7: "Having risen"');
    assert.equal(await trop(SUN_T7), TODAY_SALVATION, 'control: the base sings "Today salvation" in odd tone 7');
    assert.equal((await matins(SUN_T2, ANT)).tone, 2);
    assert.equal(await trop(SUN_T2, ANT), TODAY_SALVATION, 'tone 2: "Today salvation"');
    assert.equal(await trop(SUN_T2), HAVING_RISEN, 'control: the base sings "Having risen" in even tone 2');
    assert.equal(await trop(SUN_T2, TYLER), HAVING_RISEN, 'control: Tyler too');
    // The tone of the WEEK, not the Menaion file's own tone, which the base
    // reads: on these two Sundays the two fall in different blocks.
    //   2027-11-07: week tone 3, Menaion tone 8 → "Today salvation"
    //   2027-08-08: week tone 6, Menaion tone 1 → "Having risen"
    assert.equal((await matins('2027-11-07', ANT)).tone, 3);
    assert.equal(await trop('2027-11-07', ANT), TODAY_SALVATION, 'week tone 3: "Today salvation"');
    assert.equal((await matins('2027-08-08', ANT)).tone, 6);
    assert.equal(await trop('2027-08-08', ANT), HAVING_RISEN, 'week tone 6: "Having risen"');
  });

  it('INV-6: the Matins half of an Antiochian Vigil follows the same rules', async () => {
    const r = await get(`/api/vigil?date=${VIGIL}${ANT}`);
    assert.equal(r.status, 200);
    const bs = r.json.blocks.filter(b => /^mt-/.test(b.id)).map(b => ({ ...b, id: b.id.slice(3) }));
    assert.ok(bs.length > 0, 'the vigil has a Matins half');
    assert.ok(!bs.some(isPsalter) && !bs.some(isKathismaLitany), 'no Psalter kathisma');
    assert.ok(!bs.some(b => /-irmos\d?$/.test(b.id) || /^canon-ode\d-trop-/.test(b.id)), 'no irmoi or canon troparia');
    const ctl = (await get(`/api/vigil?date=${VIGIL}`)).json.blocks.map(b => ({ ...b, id: b.id.replace(/^mt-/, '') }));
    assert.ok(ctl.some(b => /-irmos\d?$/.test(b.id)), 'control: the base vigil sings the irmoi');
  });
});
