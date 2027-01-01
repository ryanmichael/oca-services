'use strict';

/**
 * Contract: the All-Night Vigil on the eves of the Nativity and Theophany is
 * Great Compline + Matins, not Great Vespers + Matins. Vespers was served that
 * morning with the Liturgy of St. Basil (OCA: "At Vigil on the evening of the
 * twenty-fourth, Great Compline is followed by Matins"). Caught 2026-12-22
 * against the Tyler packet ("Vigil: Great Compline & Matins",
 * docs/choir-packets/2026-12-17/pdf/_unclassified/Compline 12.24.26.pdf).
 * Asserted by POSITION on /api/vigil, base and Tyler.
 *
 *   INV-1 2026-12-24: the first half is Great Compline; no Great Vespers block
 *         (Psalm 103, Lord I Have Cried, the Entrance) is printed; Matins is
 *         the second half.
 *   INV-2 The order: Psalm 4 … Psalm 90, God Is With Us, "The day is over",
 *         the Creed, the Intercessions, the Trisagion prayers then the feast
 *         troparion, Psalms 50 and 101, the Trisagion prayers then the
 *         kontakion, Psalms 69 and 142, the Litya, the Aposticha, St. Symeon,
 *         the troparion thrice, the Blessing of Bread, then Matins.
 *   INV-3 Base = the OCA Great Compline text (2024-1225-texts-grtcomp-tt):
 *         four Litya stichera + Glory + Now, the Aposticha with its two verses
 *         before the 2nd and 3rd stichera; the Intercessions only as a rubric.
 *   INV-4 Tyler = the packet: its Intercessions with the patron line, the two
 *         Litya stichera the sheet prints (no Glory/Now), the Raphaela
 *         Aposticha, "looses the bonds of sin" (p9).
 *   INV-5 Theophany Eve 2027-01-05 is Great Compline with the Theophany texts.
 *   INV-6 When the feast falls on a Sunday or Monday (eve 2028-12-24 is a
 *         Sunday) the Vigil still opens with Great Vespers; so does any other
 *         vigil.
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
const PORT = offsetPort(3249); // distinct: enforced by test/contracts/port-ledger.test.js
const TYLER = '&translation=st-john-damascus-tyler';
const TRANSLATIONS = ['', TYLER];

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
async function vigil(date, q) {
  const r = await get(`/api/vigil?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/vigil ${date}${q}: ${r.status}`);
  return r.json.blocks;
}
const who = (q) => q ? 'Tyler' : 'base';
const at = (bs, id) => bs.findIndex(b => b.id === id);
const first = (bs, pred) => bs.findIndex(pred);
const half1 = (bs) => bs.slice(0, at(bs, 'vigil-title-2'));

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

describe('Great Compline at the Nativity and Theophany Vigils', () => {
  it('INV-1: 2026-12-24 opens with Great Compline, prints no Great Vespers, then Matins', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await vigil('2026-12-24', q);
      assert.equal(bs[0].id, 'vigil-title-1');
      assert.equal(bs[0].text, 'Great Compline', `${who(q)}: first half`);
      const m = at(bs, 'vigil-title-2');
      assert.ok(m > 0 && bs[m].text === 'Matins', `${who(q)}: Matins is the second half`);
      const h = half1(bs);
      assert.equal(h.filter(b => b.id.startsWith('gv-')).length, 0, `${who(q)}: no Great Vespers block`);
      assert.ok(!h.some(b => /^(Psalm 103|Lord, I Have Cried|Entrance|Gladsome Light)$/.test(b.section)),
        `${who(q)}: no Vespers section`);
      assert.ok(h.every(b => b.id === 'vigil-title-1' || b.id.startsWith('gc-')), `${who(q)}: one namespace`);
    }
  });

  it('INV-2: the parts in order, troparion after the Part I Trisagion, kontakion after Part II', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await vigil('2026-12-24', q);
      const order = [
        'gc-op-blessing', 'gc-p1-ps4', 'gc-p1-ps90', 'gc-gwu-refrain', 'gc-dio-0', 'gc-dio-cherubim',
        'gc-creed', bs.find(b => b.section === 'The Intercessions')?.id,
        'gc-p1-tri-our-father', 'gc-p1-troparion', 'gc-p1-lhm40', 'gc-p2-ps50', 'gc-p2-ps101',
        'gc-p2-tri-our-father', 'gc-p2-kontakion', 'gc-p2-lhm40', 'gc-p3-ps69', 'gc-p3-ps142',
        'gc-litya-hymn-0', 'gc-litya-lit-opening', 'gc-apost-hymn-0', 'gc-nunc-dimittis',
        'gc-troparion-1-1', 'gc-troparion-1-3', 'gc-bob-prayer', 'gc-vigil-to-matins', 'vigil-title-2',
      ];
      const idx = order.map(id => at(bs, id));
      idx.forEach((i, k) => assert.ok(i >= 0, `${who(q)}: ${order[k]} present`));
      for (let k = 1; k < idx.length; k++) {
        assert.ok(idx[k] > idx[k - 1], `${who(q)}: ${order[k - 1]} before ${order[k]}`);
      }
      // The hymn sits right after the "Amen" of its Trisagion prayers.
      for (const [pfx, hymn, re] of [['p1', 'gc-p1-troparion', /^Thy Nativity, O Christ our God/],
                                     ['p2', 'gc-p2-kontakion', /^Today the Virgin gives birth to the Transcendent One/]]) {
        const i = at(bs, hymn);
        assert.equal(bs[i - 1].id, `gc-${pfx}-tri-amen`, `${who(q)}: ${hymn} follows the Trisagion prayers`);
        assert.match(bs[i].text, re);
      }
      assert.equal(bs[at(bs, 'gc-p1-troparion')].tone, 4);
      assert.equal(bs[at(bs, 'gc-p2-kontakion')].tone, 3);
      // The Litya litany follows the last Litya hymn, and the Aposticha the litany.
      const lastHymn = bs.map((b, i) => [b, i]).filter(([b]) => b.section === 'The Litya' && b.type === 'hymn').pop()[1];
      assert.equal(bs[lastHymn + 1].id, 'gc-litya-lit-opening', `${who(q)}: litany after the Litya hymns`);
      assert.equal(bs[at(bs, 'gc-litya-lit-bow-amen') + 1].id, 'gc-apost-hymn-0', `${who(q)}: Aposticha after the Litya`);
      assert.equal(bs[at(bs, 'vigil-title-2') + 1].section, 'Six Psalms', `${who(q)}: Matins opens at the Six Psalms`);
    }
  });

  it('INV-3: base prints the OCA text; the Intercessions are a rubric', async () => {
    const bs = await vigil('2026-12-24', '');
    const lit = bs.filter(b => b.section === 'The Litya' && b.type === 'hymn');
    assert.deepEqual(lit.map(b => b.tone), [1, 1, 1, 1, 5, 6]);
    assert.match(lit[0].text, /^Make merry, O heaven and earth, as the Prophets foretold!/);
    assert.match(lit[4].text, /^The Wise Men, kings from Persia,/);
    assert.match(lit[5].text, /^All the Angels in heaven make merry and dance today\./);
    const ap = bs.filter(b => b.section === 'Aposticha');
    assert.deepEqual(ap.map(b => b.id.replace(/^gc-/, '')), ['apost-hymn-0', 'apost-verse-1', 'apost-hymn-1', 'apost-verse-2',
      'apost-hymn-2', 'apost-glory-label', 'apost-glory-hymn', 'apost-now-label', 'apost-now-hymn']);
    assert.match(ap[0].text, /^A great and wondrous mystery unfolds today\./);
    assert.match(ap[1].text, /^V\. The Lord said to my Lord: “Sit at My right hand/);
    assert.match(ap[3].text, /^V\. Out of the womb before the morning star have I begotten Thee\./);
    assert.match(ap[6].text, /^Sing, O Jerusalem!/);
    assert.match(ap[8].text, /^Thou hast dwelt in a cave, O Christ our God,/);
    assert.deepEqual(ap.filter(b => b.type === 'hymn').map(b => b.tone), [2, 3, 3, 4, 4]);
    const int = bs.filter(b => b.section === 'The Intercessions');
    assert.equal(int.length, 1);
    assert.equal(int[0].type, 'rubric');
    assert.ok(!half1(bs).some(b => /John of Damascus/.test(b.text || '')), 'base: no Tyler patron line');
    assert.ok(half1(bs).filter(b => b.type === 'hymn').every(b => b.provenance === 'OCA'), 'base: every hymn OCA');
  });

  it('INV-4: Tyler prints the packet: its Intercessions, two Litya stichera, the Raphaela Aposticha', async () => {
    const bs = await vigil('2026-12-24', TYLER);
    const int = bs.filter(b => b.section === 'The Intercessions');
    assert.equal(int.length, 9);
    assert.match(int[0].text, /^All holy Lady Theotokos, intercede for us sinners!/);
    assert.equal(int[5].text, 'O holy father John of Damascus, intercede for us sinners.');
    assert.equal(int[8].text, 'O God, cleanse us sinners and have mercy on us.');
    const lit = bs.filter(b => b.section === 'The Litya' && b.type === 'hymn');
    assert.equal(lit.length, 2, 'Tyler: the two stichera the sheet prints, no Glory/Now');
    assert.match(lit[0].text, /^Let heaven and earth rejoice prophetically!/);
    assert.match(lit[1].text, /^Heaven and earth are united today, for Christ is born!/);
    assert.ok(lit.every(b => b.tone === 1 && b.provenance === 'raphaela'));
    const ap = bs.filter(b => b.section === 'Aposticha');
    const hymns = ap.filter(b => b.type === 'hymn');
    assert.deepEqual(hymns.map(b => b.tone), [2, 3, 3, 4, 4]);
    assert.match(hymns[0].text, /^A great and marvelous wonder has come to pass this day:/);
    assert.match(hymns[3].text, /looses the bonds of sin\./, 'p9 reads "bonds"');
    assert.match(hymns[4].text, /^You have come to dwell in a cave, O Christ our God,/);
    assert.equal(ap[1].text, 'V. The Lord said unto my Lord: Sit at my right hand, until I make Your enemies Your footstool.');
  });

  it('INV-5: Theophany Eve 2027-01-05 is Great Compline with the Theophany texts', async () => {
    for (const q of TRANSLATIONS) {
      const bs = await vigil('2027-01-05', q);
      assert.equal(bs[0].text, 'Great Compline', `${who(q)}: first half`);
      assert.match(bs[at(bs, 'gc-p1-troparion')].text, /^When Thou, O Lord, wast baptized in the Jordan,/);
      assert.match(bs[at(bs, 'gc-p2-kontakion')].text, /^Today Thou hast shone forth to the world, O Lord,/);
      assert.match(bs[at(bs, 'gc-litya-hymn-0')].text, /^He Who covers Himself with light as with a garment/);
      const gn = at(bs, 'gc-apost-glory-now-label');
      assert.ok(gn > 0, `${who(q)}: one Glory… now and ever… at the Aposticha`);
      // Tyler sings its own sheet's translation (packet 2026-12-31, Compline p.8).
      assert.match(bs[gn + 1].text, q ? /^Seeing the sun that came from a Virgin/ : /^When the Son Who was born of a Virgin/);
      assert.equal(bs[gn + 1].tone, 6);
      assert.ok(!bs.some(b => /Thy Nativity, O Christ our God/.test(b.text || '') && b.id.startsWith('gc-')),
        `${who(q)}: no Nativity text`);
    }
  });

  it('INV-6: a Sunday eve (2028-12-24) and any other vigil still open with Great Vespers', async () => {
    // 2026-11-20 (the Entry): a Great-Feast vigil in the base; Tyler serves
    // that eve as Great Vespers alone (404 here), so it is checked in the base.
    for (const [date, q] of [['2028-12-24', ''], ['2028-12-24', TYLER], ['2026-11-20', '']]) {
      {
        const bs = await vigil(date, q);
        assert.equal(bs[0].text, 'Great Vespers', `${who(q)} ${date}: first half`);
        assert.ok(!bs.some(b => b.id.startsWith('gc-')), `${who(q)} ${date}: no Compline block`);
      }
    }
  });
});
