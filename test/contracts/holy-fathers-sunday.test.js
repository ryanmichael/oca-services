/**
 * Feature contract: Sunday before the Nativity — the Holy Fathers (movable, Dec 18–23)
 *
 * Found 2026-12-10, a side session of the Forefathers fix (forefathers-sunday).
 * Same class, both directions:
 *  - The Fathers' stichera, scraped from the 2024-12-22 OCA text, sat on the
 *    FIXED Forefeast of 12-22: every weekday 12-22 sang "Daniel, the man of
 *    desires" at the Glory and the Fathers' troparion at the Aposticha.
 *  - Their own row (12-20) held the 2024-12-20 WEEKDAY set: Sunday 2026-12-20
 *    sang St Ignatius and St John of Kronstadt under the Fathers' name, a
 *    weekday 12-20 sang the Fathers' troparion, and in 2027 (Sunday 12-19) the
 *    Fathers had no Sunday at all.
 * `audit:date` passed 0/0/0 throughout.
 *
 * Oracles: reference/orders/2026-1220, 2024-1222, 2025-1221, 2022-1218
 * (Dec 18: before the Forefeast); texts reference/scrape/2024-12-22.docx.
 *
 * Assertions read TEXT and POSITION, never the label (memory
 * feedback_assert_structure_not_labels).
 *
 * Falsified against the pre-fix DB and code: 10 of 12 fail. INV-4 (both
 * translations) passes there BY DESIGN — it guards the registry change itself,
 * which first added St John of Kronstadt to the 12-20 Liturgy (orthocal lists
 * him as a feast; the movable-principal co-commemoration rule picked him up).
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PORT = 3175;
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
const vespers = (d, x) => blocks('service', d, x);
const liturgy = (d, x) => blocks('liturgy', d, x);
const text = (bs, id) => (bs.find(b => b.id === id)?.text || '');
const all  = (bs) => bs.map(b => b.text || '').join('\n');
// Lord I Call hymns in SUNG order (the renderer counts verses down: v10 first).
function licHymns(bs) {
  return bs.filter(b => /^lic-hymn-v\d+$/.test(b.id))
    .sort((a, b) => Number(b.id.slice(10)) - Number(a.id.slice(10)))
    .map(b => b.text);
}

// Text markers, from the OCA text of 2024-12-22 (Raphaela's wording where Tyler differs).
const FATHERS_LIC  = /memory of the Ancestors|glory of the divine communion|Adorned with the glory|three Youths, wise in God/i;
const FOREFEAST_T6 = /never-setting Sun|upborne on the shoulders|up-borne on the shoulders|Word of God without beginning/i;
const DANIEL_GLORY = /Daniel, the man of desires/;
const CAVE_NOW     = /O cave, make ready, for the Ewe Lamb/;
const PROPHETS     = /Rejoice,? O? honored Prophets/i;
const SALVATION    = /time of our salvation/i;
const FATHERS_TROP = /Great are the accomplishments of faith/;
const FOREFEAST_TROP = /Prepare, O Bethlehem, for Eden has been opened/;
const IGNATIUS     = /Ignatius|bearer of God|God-bearer/;
const KRONSTADT    = /Kronstadt/;

for (const [name, extra] of [['base', ''], ['Tyler', TYLER]]) {
  describe(`2026 Holy Fathers, Sunday 12-20 (inside the Forefeast) — ${name}`, () => {
    it('INV-1 Lord I Call: 4 Resurrection, 3 Forefeast (Tone 6), 3 Fathers; Glory Fathers, Now Forefeast', async () => {
      const bs = await vespers('2026-12-19', extra);
      const h = licHymns(bs);
      assert.equal(h.length, 10, 'ten stichera');
      assert.ok(h.slice(0, 4).every(t => !FATHERS_LIC.test(t) && !FOREFEAST_T6.test(t)), 'first four are the Resurrection');
      assert.ok(h.slice(4, 7).every(t => FOREFEAST_T6.test(t)), `5–7 are the Forefeast: ${h.slice(4, 7).map(t => t.slice(0, 40))}`);
      assert.ok(h.slice(7).every(t => FATHERS_LIC.test(t)), `8–10 are the Fathers: ${h.slice(7).map(t => t.slice(0, 40))}`);
      assert.ok(!h.some(t => IGNATIUS.test(t) || KRONSTADT.test(t)), 'no St Ignatius or St John of Kronstadt');
      assert.match(text(bs, 'lic-glory-hymn'), DANIEL_GLORY);
      assert.match(text(bs, 'lic-now-hymn'), CAVE_NOW, 'Now and ever… Forefeast, Tone 6 — not the Dogmatikon');
    });

    it('INV-2 Aposticha: Glory the Fathers (Cyprian), Now the Forefeast (Cyprian)', async () => {
      const bs = await vespers('2026-12-19', extra);
      assert.match(text(bs, 'apost-glory-hymn'), PROPHETS);
      assert.match(text(bs, 'apost-now-hymn'), SALVATION);
    });

    it('INV-3 Troparia: Glory the Fathers, Now and ever the Forefeast; no footnote digit', async () => {
      const bs = await vespers('2026-12-19', extra);
      assert.match(text(bs, 'troparion-glory'), FATHERS_TROP);
      assert.doesNotMatch(text(bs, 'troparion-glory'), /waters,1/);
      assert.match(text(bs, 'troparion-now'), FOREFEAST_TROP);
    });

    it('INV-4 Liturgy 12-20: the Fathers\' troparion, no St John of Kronstadt', async () => {
      const bs = await liturgy('2026-12-20', extra);
      const tk = bs.filter(b => /^(trop|kont)-\d+$/.test(b.id)).map(b => b.text).join('\n');
      assert.match(tk, FATHERS_TROP);
      assert.doesNotMatch(tk, KRONSTADT, '2026-1220 prints Resurrection / Fathers / Forefeast');
    });
  });
}

describe('The Holy Fathers move with the Sunday', () => {
  it('INV-5 2027 (Sunday 12-19, before the Forefeast): Fathers alone; Dogmatikon and Theotokia at Now', async () => {
    const bs = await vespers('2027-12-18');
    const h = licHymns(bs);
    assert.equal(h.filter(t => FATHERS_LIC.test(t)).length, 3, 'the Fathers\' three');
    assert.ok(!h.some(t => FOREFEAST_T6.test(t)), 'no Forefeast stichera before 12-20 (2022-1218)');
    // The dismissal still names the day's saints; the hymns are the Fathers'.
    const hymns = bs.filter(b => /^(lic-|apost-|troparion)/.test(b.id)).map(b => b.text || '').join('\n');
    assert.doesNotMatch(hymns, /Boniface|Aglai/, 'the day\'s saint is displaced');
    assert.match(text(bs, 'lic-glory-hymn'), DANIEL_GLORY);
    assert.doesNotMatch(text(bs, 'lic-now-hymn'), CAVE_NOW);
    assert.match(text(bs, 'apost-glory-hymn'), PROPHETS);
    assert.doesNotMatch(text(bs, 'apost-now-hymn'), SALVATION);
    assert.match(text(bs, 'troparion-glory'), FATHERS_TROP);
    assert.doesNotMatch(text(bs, 'troparion-now'), FOREFEAST_TROP);
    const lit = await liturgy('2027-12-19');
    assert.match(lit.filter(b => /^trop-\d+$/.test(b.id)).map(b => b.text).join('\n'), FATHERS_TROP);
  });

  it('INV-6 weekday 12-22 sings its own Forefeast, and no Fathers', async () => {
    for (const d of ['2026-12-21', '2027-12-21']) {
      const bs = await vespers(d);
      const h = licHymns(bs);
      assert.ok(h.some(t => /never-setting Sun/.test(t)), `${d} eve keeps 12-22's Forefeast stichera`);
      assert.ok(!h.some(t => FATHERS_LIC.test(t)), `${d} eve: no Fathers stichera`);
      for (const id of ['lic-glory-hymn', 'apost-glory-hymn']) {
        assert.doesNotMatch(text(bs, id), DANIEL_GLORY, `${d} ${id}`);
        assert.doesNotMatch(text(bs, id), FATHERS_TROP, `${d} ${id}`);
        assert.doesNotMatch(text(bs, id), PROPHETS, `${d} ${id}`);
      }
    }
  });

  it('INV-7 weekday 12-20 (2027, Monday): St Ignatius, and no Fathers', async () => {
    const eve = await vespers('2027-12-19');
    assert.ok(licHymns(eve).some(t => IGNATIUS.test(t)), 'St Ignatius\' stichera');
    assert.doesNotMatch(all(eve), FATHERS_TROP);
    assert.doesNotMatch(all(eve), DANIEL_GLORY);
    assert.doesNotMatch(all(await liturgy('2027-12-20')), FATHERS_TROP);
  });

  it('INV-8 drift: no stichera scraped from a movable Sunday sit off its row, nor the reverse', () => {
    const { validateMovableScrapeProjection } = require('../../server-lib/overlays/drift');
    const origWarn = console.warn; const origLog = console.log;
    const seen = [];
    console.warn = (m) => seen.push(m); console.log = () => {};
    try {
      const r = validateMovableScrapeProjection();
      assert.equal(r.warnings, 0, seen.join('\n'));
    } finally { console.warn = origWarn; console.log = origLog; }
  });
});
