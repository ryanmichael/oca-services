/**
 * Feature contract: the Eve of the Nativity — Royal Hours + Vespers with the
 * Liturgy of St Basil (features/nativity-eve-services.md).
 *
 * Built 2026-12-11 from the OCA service texts
 * reference/oca-service-texts/2024-1224-texts-royalhours-tt.docx and
 * 2025-1224-texts-vesplit-tt.docx; Tyler serves both on the morning of 12-24.
 * The same two builders serve Great Friday / Holy Saturday: INV-6/7 pin that
 * those days are unchanged apart from the Royal Hours stichera now preceding
 * the prokeimenon (the order both Nativity sources print).
 *
 * Assertions read TEXT and POSITION, never the label.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3177);
let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, body: data, json });
      });
    }).on('error', reject);
  });
}

async function waitForServer(maxMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try { await get('/'); return; } catch (_) {
      await new Promise(r => setTimeout(r, 300));
    }
  }
  throw new Error(`Server did not start within ${maxMs}ms`);
}

before(async () => {
  serverProcess = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  await waitForServer();
});

after(() => { if (serverProcess) serverProcess.kill(); });

const cal = require('../../calendar-rules');
const TYLER = '&translation=st-john-damascus-tyler';
const D = (s) => new Date(s + 'T12:00:00Z');

async function svc(path, date, extra = '') {
  const r = await get(`/api/${path}?date=${date}${extra}`);
  assert.equal(r.status, 200, `${path} ${date} status`);
  return r.json;
}
const idx = (bs, pred) => bs.findIndex(pred);
const sectionsOf = (bs, prefix) => {
  const out = [];
  for (const b of bs) if (b.section.startsWith(prefix) && out[out.length - 1] !== b.section) out.push(b.section);
  return out;
};

describe('Nativity Eve — which days', () => {
  it('INV-1 Royal Hours + Vesperal on a weekday 24th; Royal Hours alone on the Friday before a weekend 24th; Theophany Eve is its own kind', () => {
    assert.equal(cal.getRoyalHoursKind(D('2026-12-24')), 'nativity');
    assert.equal(cal.getVesperalLiturgyKind(D('2026-12-24')), 'nativity');
    assert.equal(cal.getRoyalHoursKind(D('2028-12-22')), 'nativity', '24th is a Sunday → Friday the 22nd');
    assert.equal(cal.getVesperalLiturgyKind(D('2028-12-22')), null);
    assert.equal(cal.getRoyalHoursKind(D('2028-12-24')), null);
    assert.equal(cal.getVesperalLiturgyKind(D('2028-12-24')), null);
    assert.equal(cal.getRoyalHoursKind(D('2026-12-23')), null);
    assert.equal(cal.getRoyalHoursKind(D('2027-01-05')), 'theophany', 'Theophany Eve: test/contracts/theophany-eve-services.test.js');
    assert.equal(cal.getRoyalHoursKind(D('2026-04-10')), 'greatFriday');
    assert.equal(cal.getVesperalLiturgyKind(D('2026-04-11')), 'holySaturday');
  });

  it('INV-2 the 12-24 day lists Royal Hours and the Vesperal Liturgy, and no second Liturgy', async () => {
    const r = await get('/api/days?from=2026-12-24&to=2026-12-24' + TYLER);
    const day = (r.json.days || r.json)[0];
    assert.equal(day.services.royalHours, true);
    assert.equal(day.services.vesperalLiturgy, true);
    assert.equal(day.services.liturgy, false);
  });
});

describe('Royal Hours of the Nativity', () => {
  it('INV-3 each Hour: Psalms → troparion → stichera → prokeimenon → readings, with the Nativity psalms', async () => {
    const j = await svc('royal-hours', '2026-12-24');
    assert.equal(j.royalHoursKind, 'nativity');
    const bs = j.blocks;
    const PS = { 'First Hour': [5, 44, 45], 'Third Hour': [66, 86, 50], 'Sixth Hour': [71, 131, 90], 'Ninth Hour': [109, 110, 85] };
    for (const [h, ps] of Object.entries(PS)) {
      assert.deepEqual(sectionsOf(bs, h).slice(0, 5).map(s => s.split(' — ')[1]),
        ['Psalms', 'Troparia', 'Stichera', 'Prokeimenon', 'Readings'], h);
      const heads = bs.filter(b => b.section === `${h} — Psalms` && b.type === 'rubric').map(b => b.text);
      assert.deepEqual(heads, ps.map(n => `Psalm ${n}`), h);
      const trop = bs.find(b => b.section === `${h} — Troparia` && b.type === 'hymn');
      assert.match(trop.text, /^Mary was of David’s seed/);
      assert.equal(trop.tone, 4);
      const kont = bs.find(b => b.section === `${h} — Kontakion`);
      assert.match(kont.text, /^Today the Virgin comes to the cave/);
    }
  });

  it('INV-4 stichera, prokeimena and readings are the Nativity set', async () => {
    const bs = (await svc('royal-hours', '2026-12-24')).blocks;
    const st = (h) => bs.filter(b => b.section === `${h} — Stichera` && b.type === 'hymn');
    const first = st('First Hour');
    assert.equal(first.length, 6, 'three stichera, each sung twice');
    assert.match(first[0].text, /^Make ready, O Bethlehem!/); assert.equal(first[0].tone, 8);
    assert.equal(first[1].text, first[0].text);
    assert.match(first[4].text, /^Joseph said to the Virgin/);
    const ninth = st('Ninth Hour');
    assert.match(ninth[ninth.length - 1].text, /^Today He Who holds the whole creation in His hand/);
    assert.match(bs.find(b => b.id === 'fi-prok-refrain').text, /Thou art my Son, this day have I begotten Thee/);
    assert.match(bs.find(b => b.id === 'ni-prok-refrain').text, /Zion is my mother/);
    assert.match(bs.find(b => b.id === 'fi-proph-intro').text, /Micah \(5:2-4\)/);
    assert.match(bs.find(b => b.id === 'fi-prophecy').text, /^But thou, Beth-lehem Ephratah/);
    assert.match(bs.find(b => b.id === 'ni-gos-intro').text, /Matthew \(2:13-23\)/);
    assert.ok(idx(bs, b => b.id === 'typika-kontakion') > idx(bs, b => b.id === 'ni-lhm40'), 'Typika after the Ninth Hour');
  });

  it('INV-5 Great Friday keeps its own texts; only the stichera moved ahead of the prokeimenon', async () => {
    const j = await svc('royal-hours', '2026-04-10');
    assert.equal(j.royalHoursKind, 'greatFriday');
    assert.equal(j.blocks.length, 129);
    assert.deepEqual(sectionsOf(j.blocks, 'First Hour').slice(0, 5).map(s => s.split(' — ')[1]),
      ['Psalms', 'Troparia', 'Stichera', 'Prokeimenon', 'Readings']);
    assert.ok(j.blocks.some(b => /^Thus saith the Lord to the Jews/.test(b.text)));
  });
});

describe('Vespers with the Liturgy of St Basil — Eve of the Nativity', () => {
  it('INV-6 Vespers: 8 stichera (four, each twice) then Cassia under ONE Glory/Now; the day\'s prokeimenon; 8 readings with two troparia', async () => {
    const j = await svc('vesperal-liturgy', '2026-12-24');
    assert.equal(j.vesperalLiturgyKind, 'nativity');
    const bs = j.blocks;
    const lic = bs.filter(b => /^lic-hymn-v\d$/.test(b.id));
    assert.equal(lic.length, 8);
    assert.match(lic[0].text, /^Come, let us greatly rejoice in the Lord/);
    assert.match(lic[7].text, /^What shall we offer Thee, O Christ/);
    const g = idx(bs, b => b.id === 'lic-glory');
    assert.match(bs[g].text, /Holy Spirit, now and ever/);
    assert.match(bs[g + 1].text, /^When Augustus ruled alone upon the earth/);
    assert.equal(idx(bs, b => b.id === 'lic-now'), -1);
    const gl = idx(bs, b => b.section === 'Gladsome Light');
    const pk = idx(bs, b => b.id === 'prok-refrain');
    const r1 = idx(bs, b => b.id === 'reading-1-label');
    assert.ok(gl < pk && pk < r1, 'prokeimenon of the day between Gladsome Light and the first reading');
    assert.match(bs[pk].text, /My help/, 'Thursday evening');
    const order = bs.filter(b => /^reading-\d-label$|^rg\d-trop$/.test(b.id)).map(b => b.id);
    assert.deepEqual(order, ['reading-1-label', 'reading-2-label', 'reading-3-label', 'rg1-trop',
      'reading-4-label', 'reading-5-label', 'reading-6-label', 'rg2-trop', 'reading-7-label', 'reading-8-label']);
    assert.match(bs.find(b => b.id === 'rg1-trop').text, /^In the secrecy of a cave Thou wast born/);
    assert.match(bs.find(b => b.id === 'rg2-trop').text, /^From a virgin Thou didst rise, O Christ/);
    assert.match(bs.find(b => b.id === 'reading-1-text').text, /^In the beginning God created/);
  });

  it('INV-7 Liturgy: Trisagion (not the baptismal hymn), Alleluia, Luke 2, "All of creation", the feast hymns after the dismissal', async () => {
    const bs = (await svc('vesperal-liturgy', '2026-12-24')).blocks;
    assert.equal(idx(bs, b => b.id === 'baptismal-hymn'), -1);
    assert.ok(idx(bs, b => b.section === 'Trisagion') > idx(bs, b => b.id === 'reading-8-text'));
    const t0 = idx(bs, b => b.section === 'Trisagion'), p0 = idx(bs, b => b.id === 'ep-prok');
    assert.equal(bs.slice(t0, p0).filter(b => /^Peace be unto all/.test(b.text)).length, 1,
      'ONE "Peace be unto all" between the Trisagion and the prokeimenon');
    assert.match(bs.find(b => b.id === 'ep-prok').text, /Thou art My Son/);
    assert.ok(idx(bs, b => b.id === 'all-text') > idx(bs, b => b.id === 'ep-text'));
    assert.match(bs.find(b => b.id === 'gospel-text').text, /^And it came to pass in those days, that there went out a decree/);
    assert.ok(bs.some(b => b.id === 'cherubic-part1') && !bs.some(b => /Let all mortal flesh/i.test(b.text)));
    assert.match(bs.find(b => b.id === 'megalynarion').text, /^All of creation rejoices in thee/);
    assert.match(bs.find(b => b.id === 'communion-hymn').text, /^Praise the Lord from the heavens/);
    const dis = idx(bs, b => b.id === 'dis-proper');
    const ft = idx(bs, b => b.id === 'feast-troparion');
    assert.ok(dis > 0 && ft > dis);
    assert.match(bs[ft].text, /^Thy Nativity, O Christ our God/);
    assert.match(bs.find(b => b.id === 'feast-kontakion').text, /^Today the Virgin gives birth to the Transcendent One/);
  });

  it('INV-8 Tyler: the parish layer reaches it (trilingual Trisagion, "Establish, O God")', async () => {
    const bs = (await svc('vesperal-liturgy', '2026-12-24', TYLER)).blocks;
    assert.ok(bs.some(b => /^Svyatyi Bozhe/.test(b.text)));
    assert.match(bs.find(b => b.id === 'dis-preserve').text, /^Establish, O God/);
  });

  it('INV-9 Holy Saturday keeps its own service', async () => {
    const j = await svc('vesperal-liturgy', '2026-04-11');
    assert.equal(j.vesperalLiturgyKind, 'holySaturday');
    const bs = j.blocks;
    assert.ok(bs.some(b => b.section === 'Fifteenth Reading'));
    assert.ok(bs.some(b => b.id === 'baptismal-hymn'));
    assert.ok(bs.some(b => b.section === 'Let All Mortal Flesh Keep Silence'));
    assert.match(bs.find(b => b.id === 'megalynarion').text, /^Do not lament Me, O Mother/);
    assert.equal(idx(bs, b => b.id === 'all-text'), -1);
  });
});
