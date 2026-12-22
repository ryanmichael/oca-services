'use strict';

/**
 * Feature contract: the Eve of the Theophany — Royal Hours + Vespers with the
 * Liturgy of St Basil and the Great Blessing of Waters
 * (features/nativity-eve-services.md, "Theophany Eve").
 *
 * Built 2026-12-22 from the OCA service texts
 * reference/oca-service-texts/2026-0105-texts-royalhours-tt.docx,
 * 2026-0105-texts-vesplit-tt.docx and 2025-0106-texts-grtblesswaters-tt.docx.
 * Asserted by TEXT and POSITION on /api/royal-hours, /api/vesperal-liturgy and
 * /api/days, base and Tyler.
 *
 *   INV-1 2027-01-05 (a Tuesday): the day list has the Royal Hours and the
 *         Vesperal Liturgy and no separate Divine Liturgy row.
 *   INV-2 The Royal Hours sing the Theophany propers at every Hour: the
 *         forefeast troparion, the stichera with the two Jordan verses, the
 *         prokeimenon, the three readings (Acts and Titus announced as such),
 *         the forefeast kontakion; the Hours' psalms are the OCA file's.
 *   INV-3 The Ninth Hour's single "Glory… now and ever…" before the
 *         canonarch's "With thy hand, O Baptist".
 *   INV-4 The Vesperal Liturgy: the four Lord-I-Call stichera each twice, Glory/
 *         Now by Byzas; thirteen lessons with the Tone 5 troparion after the
 *         third and the Tone 6 after the sixth; Epistle 1 Corinthians, Alleluia
 *         Tone 6, Gospel Luke 3.
 *   INV-5 The Great Blessing of Waters comes right after the prayer behind the
 *         ambo and before "Blessed be the Name": stichera, three Isaiah lessons,
 *         prokeimenon, Epistle, Alleluia, Gospel, the troparion, the closing
 *         sticheron, troparion, kontakion.
 *   INV-6 When the 5th is a Saturday or Sunday the Royal Hours move to the
 *         Friday (2030-01-04, 2031-01-03) and there is no Vesperal Liturgy.
 *   INV-7 The Nativity's Royal Hours and Vesperal Liturgy carry no Theophany
 *         text, and no Blessing of Waters.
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
const PORT = offsetPort(3250); // distinct: enforced by test/contracts/port-ledger.test.js
const TYLER = '&translation=st-john-damascus-tyler';
const TRANSLATIONS = ['', TYLER];
const EVE = '2027-01-05';

let serverProcess;
function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json });
      });
    }).on('error', reject);
  });
}
async function blocks(api, date, q) {
  const r = await get(`/api/${api}?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/${api} ${date}${q}: ${r.status}`);
  return r.json.blocks;
}
async function day(date, q) {
  const r = await get(`/api/days?from=${date}&to=${date}${q}`);
  assert.equal(r.status, 200);
  return (Array.isArray(r.json) ? r.json : r.json.days)[0].services;
}
const who = (q) => q ? 'Tyler' : 'base';
const at = (bs, id) => bs.findIndex(b => b.id === id);
const byId = (bs, id) => bs.find(b => b.id === id);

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

describe('Eve of the Theophany: Royal Hours, Vesperal Liturgy, Great Blessing of Waters', () => {
  it('INV-1: the day list has the Royal Hours and the Vesperal Liturgy, and no separate Liturgy', async () => {
    for (const q of TRANSLATIONS) {
      const s = await day(EVE, q);
      assert.equal(s.royalHours, true, `${who(q)}: royalHours`);
      assert.equal(s.vesperalLiturgy, true, `${who(q)}: vesperalLiturgy`);
      assert.equal(s.liturgy, false, `${who(q)}: no second Liturgy row`);
    }
  });

  it('INV-2: every Hour sings the Theophany propers, in order', async () => {
    const HOURS = [
      ['fi', [5, 22, 26], /^Today the nature of the waters is sanctified:/, 4, /^The Lord thundered in the heavens/,
        'the Prophecy of Isaiah (35:1-10)', 'the Acts of the Holy Apostles (13:25-33)', 'Matthew (3:1-11)'],
      ['th', [28, 41, 50], /^The Prophet above all prophets in honor,/, 6, /^The waters saw Thee, O God;/,
        'the Prophecy of Isaiah (1:16-20)', 'the Acts of the Holy Apostles (19:1-8)', 'Mark (1:1-8)'],
      ['si', [73, 76, 90], /^“O Prophet,” the Lord now says to John,/, 4, /^Thy way was through the sea,/,
        'the Prophecy of Isaiah (12:3-6)', 'the Epistle of the Holy Apostle Paul to the Romans (6:3-11)', 'Mark (1:9-15)'],
      ['ni', [92, 113, 85], /^What wonder, to look down in the river/, 3, /^The Lord is my light and my Savior;/,
        'the Prophecy of Isaiah (49:8-15)', 'the Epistle of the Holy Apostle Paul to Titus (2:11-14; 3:4-7)', 'Matthew (3:13-17)'],
    ];
    for (const q of TRANSLATIONS) {
      const bs = await blocks('royal-hours', EVE, q);
      for (const [p, psalms, s1, prokTone, prok, proph, ep, gos] of HOURS) {
        const titles = bs.filter(b => b.id.startsWith(`${p}-ps`) && b.id.endsWith('-title')).map(b => b.text);
        assert.deepEqual(titles, psalms.map(n => `Psalm ${n}`), `${who(q)} ${p}: psalms`);
        const order = [`${p}-trop`, `${p}-theot`, `${p}-stich-0`, `${p}-stich-2-v`, `${p}-prok-refrain`,
          `${p}-proph-intro`, `${p}-ep-intro`, `${p}-gos-intro`, `${p}-kontakion`];
        const idx = order.map(id => at(bs, id));
        idx.forEach((i, k) => assert.ok(i >= 0, `${who(q)}: ${order[k]} present`));
        for (let k = 1; k < idx.length; k++) assert.ok(idx[k] > idx[k - 1], `${who(q)}: ${order[k - 1]} before ${order[k]}`);
        assert.match(byId(bs, `${p}-trop`).text, /^The River Jordan was turned back by the mantle of Elisha,/);
        assert.equal(byId(bs, `${p}-trop`).tone, 4);
        assert.match(byId(bs, `${p}-stich-0`).text, s1);
        assert.equal(byId(bs, `${p}-stich-2-v`).text, 'Therefore will I remember Thee, from the land of Jordan and Hermon.');
        assert.equal(byId(bs, `${p}-stich-3-v`).text, 'The waters saw Thee, O God; the waters saw Thee and were afraid.');
        assert.match(byId(bs, `${p}-prok-refrain`).text, prok);
        assert.equal(byId(bs, `${p}-prok-refrain`).tone, prokTone);
        assert.equal(byId(bs, `${p}-proph-intro`).text, `The Reading from ${proph}`);
        assert.equal(byId(bs, `${p}-ep-intro`).text, `The Reading from ${ep}`);
        assert.match(byId(bs, `${p}-gos-intro`).text, new RegExp(`${gos.replace(/[()]/g, '\\$&')}$`));
        assert.match(byId(bs, `${p}-kontakion`).text, /^Today the Lord enters the Jordan and cries out to John:/);
      }
    }
  });

  it('INV-3: the Ninth Hour sings one "Glory… now and ever…" before the canonarch\'s sticheron', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await blocks('royal-hours', EVE, q);
      const dox = at(bs, 'ni-stich-4-dox');
      assert.match(bs[dox].text, /Holy Spirit; now and ever, and unto ages of ages\. Amen\.$/);
      assert.equal(bs[dox + 1].id, 'ni-stich-4-rubric');
      assert.match(bs[dox + 2].text, /^With thy hand, O Baptist,/);
      assert.equal(bs[dox + 2].tone, 5);
      assert.equal(at(bs, 'ni-stich-5'), -1, `${who(q)}: no second Glory/Now sticheron`);
    }
  });

  it('INV-4: the Vesperal Liturgy sings the Theophany Lord-I-Call, thirteen lessons with two troparia, Epistle, Alleluia, Gospel', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await blocks('vesperal-liturgy', EVE, q);
      const lic = bs.filter(b => b.section === 'Lord, I Have Cried' && /^lic-hymn-v\d$/.test(b.id));
      assert.equal(lic.length, 8, `${who(q)}: 8 stichera`);
      const firsts = lic.map(b => b.text.split('\n')[0]);
      assert.deepEqual(firsts, ['Our Light that enlightens all', 'Our Light that enlightens all',
        'A servant baptized our Redeemer,', 'A servant baptized our Redeemer,',
        'The streams of the Jordan received Thee, their Source,', 'The streams of the Jordan received Thee, their Source,',
        'Wishing to save mankind that had gone astray,', 'Wishing to save mankind that had gone astray,']);
      assert.match(byId(bs, 'lic-glory-hymn').text, /^Thou didst bow Thy head before the Forerunner/);

      const labels = bs.filter(b => /^reading-\d+-label$/.test(b.id));
      assert.equal(labels.length, 13, `${who(q)}: thirteen lessons`);
      assert.equal(labels[0].text, 'Genesis (1:1-13)');
      assert.equal(labels[12].text, 'Isaiah (49:8-15)');
      // Troparion with verses after the 3rd and the 6th lesson, nowhere else.
      assert.ok(at(bs, 'rg1-trop') > at(bs, 'reading-3-text') && at(bs, 'rg1-trop') < at(bs, 'reading-4-label'));
      assert.ok(at(bs, 'rg2-trop') > at(bs, 'reading-6-text') && at(bs, 'rg2-trop') < at(bs, 'reading-7-label'));
      assert.equal(at(bs, 'rg3-trop'), -1);
      assert.match(byId(bs, 'rg1-trop').text, /^Thou, the Creator of the world,/);
      assert.equal(byId(bs, 'rg1-trop').tone, 5);
      assert.match(byId(bs, 'rg2-trop').text, /^Thou hast shone forth to tax collectors and sinners/);
      assert.equal(byId(bs, 'rg2-trop').tone, 6);

      assert.match(byId(bs, 'ep-prok').text, /The Lord is my light and my Savior; whom shall I fear\?$/);
      assert.equal(byId(bs, 'ep-announce').text, 'The Reading from 1 Corinthians (9:19-27).');
      assert.equal(byId(bs, 'all-text').tone, 6);
      assert.equal(byId(bs, 'gospel-label').text, 'The Holy Gospel (Luke 3:1-18)');
    }
  });

  it('INV-5: the Great Blessing of Waters follows the prayer behind the ambo, before "Blessed be the Name"', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await blocks('vesperal-liturgy', EVE, q);
      const amb = at(bs, 'prayer-ambon');
      assert.equal(bs[amb + 1].id, 'bw-rubric', `${who(q)}: the Blessing right after the prayer behind the ambo`);
      const bw = bs.filter(b => b.section === 'The Great Blessing of Waters');
      const last = at(bs, bw[bw.length - 1].id);
      assert.equal(bs[last + 1].id, 'bbn-text', `${who(q)}: "Blessed be the Name" right after the Blessing`);
      const order = ['bw-sticheron-0', 'bw-glory-now-hymn', 'bw-reading-1-label', 'bw-reading-3-text', 'bw-prok',
        'bw-ep-announce', 'bw-alleluia', 'bw-gospel-label', 'bw-prayers-rubric', 'bw-troparion',
        'bw-closing-sticheron', 'bw-troparion-2', 'bw-kontakion'];
      const idx = order.map(id => at(bs, id));
      idx.forEach((i, k) => assert.ok(i >= 0, `${who(q)}: ${order[k]} present`));
      for (let k = 1; k < idx.length; k++) assert.ok(idx[k] > idx[k - 1], `${who(q)}: ${order[k - 1]} before ${order[k]}`);
      assert.match(byId(bs, 'bw-sticheron-0').text, /^The voice of the Lord is upon the waters crying:/);
      assert.deepEqual(bs.filter(b => /^bw-reading-\d-label$/.test(b.id)).map(b => b.text),
        ['Isaiah (35:1-10)', 'Isaiah (55:1-13)', 'Isaiah (12:3-6)']);
      assert.equal(byId(bs, 'bw-ep-announce').text, 'The Reading from 1 Corinthians (10:1-4).');
      assert.equal(byId(bs, 'bw-gospel-label').text, 'The Holy Gospel (Mark 1:9-11)');
      assert.match(byId(bs, 'bw-troparion').text, /^When Thou, O Lord, wast baptized in the Jordan,/);
      assert.equal(byId(bs, 'bw-troparion').tone, 1);
      assert.match(byId(bs, 'bw-closing-sticheron').text, /^Let us the faithful praise the greatness of God’s plan for us\./);
      assert.match(byId(bs, 'bw-kontakion').text, /^Today Thou hast shone forth to the world, O Lord,/);
    }
  });

  it('INV-6: a weekend 5th moves the Royal Hours to the Friday and serves no Vesperal Liturgy', async () => {
    for (const [friday, eve] of [['2030-01-04', '2030-01-05'], ['2031-01-03', '2031-01-05']]) {
      for (const q of TRANSLATIONS) {
        const f = await day(friday, q), e = await day(eve, q);
        assert.equal(f.royalHours, true, `${who(q)} ${friday}: Royal Hours on the Friday`);
        assert.equal(e.royalHours, false, `${who(q)} ${eve}: none on the eve itself`);
        assert.equal(e.vesperalLiturgy, false, `${who(q)} ${eve}: no Vesperal Liturgy`);
        const bs = await blocks('royal-hours', friday, q);
        assert.match(byId(bs, 'fi-trop').text, /^The River Jordan was turned back/);
      }
      assert.equal((await get(`/api/vesperal-liturgy?date=${eve}`)).status, 404);
    }
  });

  it('INV-7: the Nativity Eve services carry no Theophany text and no Blessing of Waters', async () => {
    for (const q of TRANSLATIONS) {
      for (const api of ['royal-hours', 'vesperal-liturgy']) {
        const bs = await blocks(api, '2026-12-24', q);
        assert.ok(!bs.some(b => /Jordan|Baptist|Forerunner/.test(b.text || '')), `${who(q)} ${api}: no Theophany text`);
        assert.ok(!bs.some(b => b.id.startsWith('bw-')), `${who(q)} ${api}: no Blessing of Waters`);
      }
    }
  });
});
