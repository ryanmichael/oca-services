/**
 * Feature contract: the co-commemoration the OCA order names at the Vespers
 * Glory inside a Great Feast's window, on 01-04 (Synaxis of the Seventy
 * Apostles, Forefeast of the Theophany) and 08-16 (the Image Not-Made-by-Hands,
 * Afterfeast of the Dormition). GL-014 / audit D21.
 *
 * Before: both Saturday eves (2026-01-03, 2026-08-15) sang
 *   Resurrectional / "Glory… now and ever…" / Feast
 * with no saint at all, and the weekday eves (2027-01-03, 2027-08-15) sang
 *   Feast / Dismissal Theotokion.
 *
 * Oracles:
 *  - reference/orders/2026-0104-order-services.txt, "Or, if Great Vespers
 *    alone is served": Resurrectional Troparion, Tone 5 / Glory… Troparion of
 *    the Apostles, Tone 3 / Now and ever… Troparion of the Forefeast, Tone 4.
 *    Liturgy: Resurrection / Forefeast / (Church) / Apostles; kontakia
 *    Glory… Apostles / Now and ever… Forefeast.
 *  - reference/orders/2026-0816-order-services.txt: Resurrectional, Tone 2 /
 *    Glory… Troparion of the Image, Tone 2 / Now and ever… Feast, Tone 1.
 *    Liturgy: Resurrection / Image / Feast.
 *  - reference/scrape/2024-01-04 and 2024-08-16 (weekday OCA texts): Vespers
 *    "saint / Glory… now and ever… Feast"; Liturgy "Forefeast, Apostles" and
 *    "Image, Dormition".
 *
 * 08-16's Liturgy already took the Image's hymns from
 * cocelebrated-overlays.json; the map entry must not add them a second time
 * (INV-5 — the first cut of this fix printed the troparion twice).
 *
 * Assertions read TEXT and POSITION in the Troparia section, never the label.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3184);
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
async function blocks(kind, date, extra = '') {
  const r = await get(`/api/${kind}?date=${date}${extra}`);
  assert.equal(r.status, 200, `${kind} ${date} status`);
  return r.json.blocks;
}
const norm = t => String(t || '').replace(/\s+/g, ' ').trim();

// The Vespers Troparia section as a compact sequence: each hymn becomes its
// matching marker name (or '?'), each doxology GLORY / NOW / GLORY+NOW.
function tropariaShape(bs, markers) {
  return bs.filter(b => b.section === 'Troparia' && (b.type === 'hymn' || b.type === 'doxology'))
    .map(b => {
      const t = norm(b.text);
      if (b.type === 'doxology') {
        const glory = /^Glory to the Father/.test(t);
        const now   = /now and ever/i.test(t);
        return glory && now ? 'GLORY+NOW' : glory ? 'GLORY' : now ? 'NOW' : `DOX(${t.slice(0, 20)})`;
      }
      const hit = Object.entries(markers).find(([, re]) => re.test(t));
      return hit ? hit[0] : `?(${t.slice(0, 30)})`;
    });
}

// Liturgy troparia / kontakia hymn texts in order.
const seq = (bs, re) => bs.filter(b => re.test(b.id) && b.type === 'hymn').map(b => norm(b.text));

const APOSTLES_TROP = /Holy apostles of the Seventy/i;
const APOSTLES_KONT = /let us praise with hymns the choir of the seventy/i;
const FOREFEAST_TROP = /Prepare, O Zebulon/;
const FOREFEAST_KONT = /Today the Lord enters the Jordan/;
const IMAGE_TROP = /(venerate|bow down before) Thy most pure image/i;
const DORMITION_TROP = /In giving birth thou didst preserve thy virginity/i;

const M_0104 = { APOSTLES: APOSTLES_TROP, FOREFEAST: FOREFEAST_TROP };
const M_0816 = { IMAGE: IMAGE_TROP, FEAST: DORMITION_TROP };

for (const [name, extra] of [['base', ''], ['Tyler', TYLER]]) {
  describe(`Feast-window co-commemoration at the Vespers Glory — ${name}`, () => {
    it('INV-1 2026-01-03 (Sat eve): Resurrection / Glory… Apostles / Now and ever… Forefeast', async () => {
      const bs = await blocks('service', '2026-01-03', extra);
      const shape = tropariaShape(bs, { ...M_0104, RES: /praise and worship the Word, coeternal/ });
      assert.deepEqual(shape, ['RES', 'GLORY', 'APOSTLES', 'NOW', 'FOREFEAST'], shape.join(' / '));
    });

    it('INV-2 2026-08-15 (Sat eve): Resurrection / Glory… Image / Now and ever… Dormition', async () => {
      const bs = await blocks('service', '2026-08-15', extra);
      const shape = tropariaShape(bs, { ...M_0816, RES: /When Thou didst descend to death, O Life Immortal/ });
      assert.deepEqual(shape, ['RES', 'GLORY', 'IMAGE', 'NOW', 'FEAST'], shape.join(' / '));
    });

    it('INV-3 weekday eves 2027-01-03 / 2027-08-15: saint / Glory… now and ever… Feast (no Dismissal Theotokion)', async () => {
      const a = tropariaShape(await blocks('service', '2027-01-03', extra), M_0104);
      assert.deepEqual(a, ['APOSTLES', 'GLORY+NOW', 'FOREFEAST'], a.join(' / '));
      const b = tropariaShape(await blocks('service', '2027-08-15', extra), M_0816);
      assert.deepEqual(b, ['IMAGE', 'GLORY+NOW', 'FEAST'], b.join(' / '));
    });

    it('INV-4 01-04 Liturgy: Apostles troparion AFTER the Forefeast; kontakia Apostles then Forefeast last', async () => {
      for (const d of ['2026-01-04', '2027-01-04']) {
        const bs = await blocks('liturgy', d, extra);
        const trop = seq(bs, /^trop-\d+$/);
        const ff = trop.findIndex(t => FOREFEAST_TROP.test(t));
        const ap = trop.findIndex(t => APOSTLES_TROP.test(t));
        assert.ok(ff >= 0 && ap > ff, `${d} troparia: Forefeast ${ff}, Apostles ${ap}`);
        assert.equal(trop.filter(t => APOSTLES_TROP.test(t)).length, 1, `${d}: Apostles troparion once`);
        const kont = seq(bs, /^kont-\d+$/);
        const kAp = kont.findIndex(t => APOSTLES_KONT.test(t));
        assert.ok(kAp >= 0, `${d}: Apostles kontakion present`);
        assert.ok(FOREFEAST_KONT.test(kont[kont.length - 1]), `${d}: Forefeast kontakion last`);
        assert.equal(kAp, kont.length - 2, `${d}: Apostles kontakion at the Glory, just before the Forefeast`);
      }
    });

    it('INV-5 08-16 Liturgy: the Image troparion once, ahead of the Dormition; its kontakion once', async () => {
      for (const d of ['2026-08-16', '2027-08-16']) {
        const bs = await blocks('liturgy', d, extra);
        const trop = seq(bs, /^trop-\d+$/);
        assert.equal(trop.filter(t => IMAGE_TROP.test(t)).length, 1, `${d}: Image troparion once`);
        const im = trop.findIndex(t => IMAGE_TROP.test(t));
        const fe = trop.findIndex(t => DORMITION_TROP.test(t));
        assert.ok(im >= 0 && fe > im, `${d}: Image ${im} before Dormition ${fe}`);
        const kont = seq(bs, /^kont-\d+$/);
        assert.equal(kont.filter(t => /Word of the Father/.test(t)).length, 1, `${d}: Image kontakion once`);
      }
    });
  });
}
