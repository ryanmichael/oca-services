/**
 * Feature contract: the Sunday before the Theophany (01-03) and the Theophany,
 * against the Tyler choir packet of 2026-12-31 and the OCA order for 2027-01-03.
 *
 * Found 2027-01-01. Great Vespers of 2027-01-02 sang St Gordius, whom the order
 * sets aside, and no Forefeast sticheron; its Glory was a martyr's hymn under
 * the Prophet's name; its Aposticha closed with the Octoechos Theotokion. The
 * Liturgy had no kontakion of the Prophet and the Tone 6 alleluia for Tone 8.
 * The Theophany Liturgy sang another translation of its own troparion and
 * kontakion, and Matins put a Glory/Now sessional hymn after the wrong Kathisma
 * and dropped two more.
 *
 * Oracles: reference/orders/2027-0103-order-services.txt;
 * docs/choir-packets/2026-12-31/review.md.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3202);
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

const TYLER = '&translation=st-john-damascus-tyler';
const blocksOf = async (url) => {
  const { json } = await get(url);
  const b = json?.blocks || json?.services?.flatMap(s => s.blocks) || json;
  assert.ok(Array.isArray(b), `no blocks from ${url}`);
  return b;
};
const text = (b, id) => (b.find(x => x.id === id) || {}).text || '';
const tone = (b, id) => (b.find(x => x.id === id) || {}).tone;
const all = (b) => b.map(x => x.text || '').join('\n');

describe('Sunday before the Theophany (2027-01-03)', () => {
  for (const [who, q] of [['base', ''], ['Tyler', TYLER]]) {
    it(`INV-1 Lord I Call: 3 Forefeast T6, 3 Prophet T8, Glory Forefeast T4 (${who})`, async () => {
      const b = await blocksOf(`/api/service?date=2027-01-02${q}`);
      const want = [['v6', 6, /^Behold the Enlightenment of the faithful/], ['v5', 6, /^O Lord, Thy Forerunner cried out/],
        ['v4', 6, /^O faithful, let us assemble in spirit/], ['v3', 8, /^Beholding the words/],
        ['v2', 8, /^Thou wast an angel on earth/], ['v1', 8, /^O Lord, I set before Thee Thy Prophet/]];
      for (const [v, t, re] of want) {
        assert.match(text(b, `lic-hymn-${v}`), re);
        assert.equal(tone(b, `lic-hymn-${v}`), t);
      }
      assert.match(text(b, 'lic-glory-hymn'), /^Oh, the marvelous wonder! He Who baptizes/);
      assert.equal(tone(b, 'lic-glory-hymn'), 4);
      assert.doesNotMatch(all(b.filter(x => /^(lic|apost|trop)/.test(x.id))), /Gordius|O wise martyr/);
    });
    it(`INV-2 Aposticha: one Glory/Now, the Forefeast's T5 (${who})`, async () => {
      const b = await blocksOf(`/api/service?date=2027-01-02${q}`);
      assert.match(text(b, 'apost-glory-hymn'), /^Christ our God is coming to be baptized/);
      assert.equal(tone(b, 'apost-glory-hymn'), 5);
      assert.equal(b.some(x => x.id === 'apost-now-hymn'), false);
    });
    it(`INV-3 Liturgy: the Prophet's kontakion at the Glory, no troparion; alleluia T8 (${who})`, async () => {
      const b = await blocksOf(`/api/liturgy?date=2027-01-03&format=json${q}`);
      const k = b.findIndex(x => /^Endowed with the gift of prophecy, O Malachi/.test(x.text || ''));
      assert.ok(k > 0);
      assert.match(b[k - 2].text, /^Glory to the Father[^.]*Spirit\.$/);
      assert.doesNotMatch(all(b), /We celebrate the memory\s+of Thy prophet Malachi/);
      assert.equal(tone(b, 'all-text'), 8);
    });
  }
  it('INV-4 a weekday 01-03 keeps its own set: Malachi and Gordius, no Sunday rows', async () => {
    const { getMenaionRanked, getSticheraDay } = require('../../server-lib/sources/menaion');
    for (const day of [getMenaionRanked(1, 3, { weekday: 1, date: '2028-01-03' }).all, getSticheraDay(1, 3)]) {
      const rows = day.flatMap(c => c.stichera);
      assert.equal(rows.some(s => s.groupRole === 'sunday-set'), false);
      assert.ok(rows.some(s => /O passion-bearing Gordius/.test(s.text)));
    }
  });
  it('INV-5 the same propers every year: 2026-01-04, and the Eve itself, 2025-01-05', async () => {
    for (const d of ['2026-01-04', '2025-01-05']) {
      const b = await blocksOf(`/api/liturgy?date=${d}&format=json`);
      assert.equal(tone(b, 'all-text'), 8, d);
      assert.match(text(b, 'prok-refrain'), /^O Lord, save Thy people/, d);
    }
  });
});

describe('The Theophany (2027-01-06)', () => {
  it('INV-6 the OCA troparion and kontakion, in every parish', async () => {
    for (const q of ['', TYLER]) {
      const b = await blocksOf(`/api/liturgy?date=2027-01-06&format=json${q}`);
      assert.match(text(b, 'trop-0'), /bore witness to Thee/);
      assert.match(text(b, 'kont-0'), /^Today Thou hast shone forth to the world, O Lord/);
      assert.doesNotMatch(all(b), /bare witness to Thee|Today Thou hast appeared to the world/);
    }
  });
  it('INV-7 four sessional hymns, each Glory/Now after its own Kathisma', async () => {
    const b = await blocksOf('/api/vigil?date=2027-01-05&format=json');
    assert.deepEqual(b.filter(x => /^mt-sedalen-/.test(x.id) && x.type === 'hymn').map(x => [x.section, x.tone]),
      [['Kathisma 1', 3], ['Kathisma 1', 4], ['Kathisma 2', 5], ['Kathisma 2', 4]]);
  });
  it('INV-8 the Blessing of Waters follows the Tyler Liturgy, before "Blessed be the Name"; not the base', async () => {
    const t = await blocksOf(`/api/liturgy?date=2027-01-06&format=json${TYLER}`);
    const at = (id) => t.findIndex(x => x.id === id);
    const order = ['prayer-ambon', 'bw-rubric', 'bw-gospel-text', 'bw-plunge-rubric', 'bw-troparion',
      'bw-troparion-2', 'bw-kontakion-glory-now', 'bw-kontakion', 'bw-closing-sticheron'].map(at);
    assert.ok(order.every(i => i > 0), String(order));
    assert.deepEqual(order, [...order].sort((x, y) => x - y));
    assert.ok(t.findIndex(x => /^Blessed be the Name of the Lord/i.test(x.text || '')) > order.at(-1));
    const base = await blocksOf('/api/liturgy?date=2027-01-06&format=json');
    assert.equal(base.some(x => x.id.startsWith('bw-')), false);
  });
  it('INV-9 Tyler: three Third Antiphon verses, no refrain before "Only-begotten Son", six Praises', async () => {
    const t = await blocksOf(`/api/liturgy?date=2027-01-06&format=json${TYLER}`);
    assert.equal(t.filter(x => /^a3-v/.test(x.id)).length, 3);
    assert.equal(t[t.findIndex(x => x.id === 'a2-glory') + 1].id, 'only-begotten-son');
    const v = await blocksOf(`/api/vigil?date=2027-01-05&format=json${TYLER}`);
    assert.equal(v.filter(x => /^mt-lauds-hymn-/.test(x.id)).length, 6);
    assert.equal(v.filter(x => /^mt-lauds-opening-/.test(x.id)).length, 2);
    assert.match(text(v, 'gc-litya-now-hymn'), /^Christ is baptized\./);
  });
});
