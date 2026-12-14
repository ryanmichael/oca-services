/**
 * Feature contract: the Sunday after the Nativity — the Holy Righteous David
 * the King, Joseph the Betrothed and James the Brother of the Lord (movable,
 * the Sunday of Dec 26-31).
 *
 * Found 2026-12-13, ahead of the 12-26 vigil. Same class as the Forefathers
 * and the Sunday before the Nativity (movable-commemorations.js), both ways:
 *  - The Righteous Ones' row (fixed 12-27) held the 2024-12-27 WEEKDAY set:
 *    Sunday 2026-12-27 sang St Stephen and Ven. Theodore under their name, and
 *    no Feast stichera.
 *  - Their Sunday set was keyed onto the Afterfeast of 12-28 and 12-29: every
 *    weekday 12-28/12-29 sang "Let us celebrate the memory of the God-fearing
 *    David and James" at the Glory and their troparion at the Aposticha.
 *  - The Liturgy sang no Feast troparion, "Protection of Christians" at "Now
 *    and ever…", one prokeimenon, alleluia and koinonikon, "It is truly
 *    meet", and St Stephen's Acts.
 *
 * Oracles: reference/orders/2026-1227 (and 2023-1231, 2024-1229, 2025-1228);
 * texts reference/scrape/2025-12-28.docx, 2024-12-29.docx, 2024-12-27.docx.
 *
 * Assertions read TEXT, TONE and POSITION — which hymn lands on which verse
 * and which slot — never the label (memory feedback_assert_structure_not_labels).
 * Text markers are register-agnostic so Tyler's Raphaela wording passes too.
 *
 * Falsified 2026-12-13 against the pre-fix code and DB (commit 70527ec): see
 * the commit message for which invariants failed.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3179);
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
const block = (bs, id) => bs.find(b => b.id === id) || null;
const text = (bs, id) => (block(bs, id)?.text || '');
// Lord I Call hymns in SUNG order: the hymn after verse 10 first, verse 1 last.
function licHymns(bs) {
  return bs.filter(b => /^lic-hymn-v\d+$/.test(b.id))
    .sort((a, b) => Number(b.id.slice(10)) - Number(a.id.slice(10)));
}
// Liturgy troparia in sung order, and the kontakion each doxology connector
// introduces ("Glory…" / "Now and ever…").
const tropTexts = (bs) => bs.filter(b => /^trop-\d+$/.test(b.id)).map(b => b.text || '');
function kontakionAfter(bs, connectorRe) {
  const i = bs.findIndex(b => /^kont-conn-\d+$/.test(b.id) && connectorRe.test(b.text || ''));
  if (i < 0) return null;
  return bs.slice(i + 1).find(b => /^kont-\d+$/.test(b.id)) || null;
}
const GLORY_CONN = /^Glory to the Father/;
const NOW_CONN   = /^Now and ever/;

// Text markers (OCA text 2025-12-28; Raphaela / modern wording where Tyler differs).
const FEAST_LIC  = /greatly rejoice in the Lord|Lord Jesus was born of the holy Virgin|kingdom|What shall we offer/i;
const DAVID      = /praise King David/i;
const JOSEPH     = /Joseph the Betrothed clearly saw/i;
const JAMES      = /praise the brother of the Lord/i;
const RIGHTEOUS_GLORY = /celebrate the memory of the God-fearing David and James/i;
const APOST_GLORY = /Nativity became the commemoration of priests/i;
const APOST_NOW   = /Today the Invisible Nature is joined to mortal men/i;
const RIGHTEOUS_TROP = /proclaim the wonders? to David/i;
const FEAST_TROP  = /Nativity, O Christ our God,?\s+has shone/i;
const RIGHTEOUS_KONT = /godly David is filled with/i;
const FEAST_KONT  = /the Virgin gives birth to the Transcendent One/i;
const STEPHEN     = /Stephen|torrent of stones|signs, wonders, and heavenly preaching|crowned with a royal diadem|Theodore|pangs of solitude/i;
const PROTECTION  = /Protection of Christians|Steadfast Protectress/i;

function assertLicShape(bs, resTone) {
  const h = licHymns(bs);
  assert.equal(h.length, 10, 'ten stichera at Lord I Call');
  const t = h.map(b => b.text || '');
  for (const i of [0, 1, 2]) {
    assert.ok(!FEAST_LIC.test(t[i]) && !DAVID.test(t[i]) && !JOSEPH.test(t[i]) && !JAMES.test(t[i]),
      `verse ${10 - i}: a Resurrection sticheron, got "${t[i].slice(0, 50)}"`);
    assert.equal(h[i].tone, resTone, `verse ${10 - i}: Resurrection tone ${resTone}`);
  }
  for (const i of [3, 4, 5, 6]) {
    assert.match(t[i], FEAST_LIC, `verse ${10 - i}: a Feast sticheron`);
    assert.equal(h[i].tone, 2, `verse ${10 - i}: Feast, Tone 2`);
  }
  assert.match(t[7], DAVID,  'verse 3: King David');
  assert.match(t[8], JOSEPH, 'verse 2: St Joseph');
  assert.match(t[9], JAMES,  'verse 1: St James');
  for (const i of [7, 8, 9]) assert.equal(h[i].tone, 1, `verse ${10 - i}: Righteous Ones, Tone 1`);
  assert.match(text(bs, 'lic-glory-hymn'), RIGHTEOUS_GLORY, 'Glory… the Righteous Ones');
  assert.equal(block(bs, 'lic-glory-hymn').tone, 6, 'Glory… Tone 6');
  const now = text(bs, 'lic-now-hymn');
  assert.ok(now && !FEAST_LIC.test(now) && !RIGHTEOUS_GLORY.test(now),
    `Now and ever… the Dogmatikon, got "${now.slice(0, 50)}"`);
  assert.equal(block(bs, 'lic-now-hymn').tone, resTone, 'Dogmatikon in the tone of the week');
}

for (const [name, extra] of [['base', ''], ['Tyler', TYLER]]) {
  describe(`2026 Sunday after the Nativity, 12-27 — ${name}`, () => {
    it('INV-1 Lord I Call: 3 Resurrection T5, 4 Feast T2, David/Joseph/James T1; Glory Righteous T6, Now Dogmatikon', async () => {
      const bs = await vespers('2026-12-26', extra);
      assertLicShape(bs, 5);
      assert.ok(!bs.some(b => /^(lic|apost)-/.test(b.id) && STEPHEN.test(b.text || '')),
        'no St Stephen or Ven. Theodore at Vespers');
    });

    it('INV-2 Aposticha: Resurrection; Glory Righteous T6; Now Feast T6', async () => {
      const bs = await vespers('2026-12-26', extra);
      assert.match(text(bs, 'apost-glory-hymn'), APOST_GLORY);
      assert.equal(block(bs, 'apost-glory-hymn').tone, 6);
      assert.match(text(bs, 'apost-now-hymn'), APOST_NOW);
      assert.equal(block(bs, 'apost-now-hymn').tone, 6);
    });

    it('INV-3 Troparia: Resurrection / Glory… Righteous Ones T2 / Now and ever… Feast T4', async () => {
      const bs = await vespers('2026-12-26', extra);
      assert.match(text(bs, 'troparion-glory'), RIGHTEOUS_TROP);
      assert.match(text(bs, 'troparion-now'), FEAST_TROP);
      assert.equal(block(bs, 'troparion-now').tone, 4);
    });

    it('INV-4 Liturgy troparia: Resurrection first, the Feast second, the Righteous Ones last', async () => {
      const t = tropTexts(await liturgy('2026-12-27', extra));
      assert.ok(t.length >= 3, 'at least three troparia');
      assert.ok(!FEAST_TROP.test(t[0]) && !RIGHTEOUS_TROP.test(t[0]), 'first: the Resurrection');
      assert.match(t[1], FEAST_TROP, 'second: the Feast');
      assert.match(t[t.length - 1], RIGHTEOUS_TROP, 'last: the Righteous Ones');
      assert.ok(!t.some(x => STEPHEN.test(x)), 'no St Stephen');
    });

    it('INV-5 Liturgy kontakia: Glory… Righteous Ones, Now and ever… Feast; no Resurrection kontakion or Theotokion', async () => {
      const bs = await liturgy('2026-12-27', extra);
      assert.match(kontakionAfter(bs, GLORY_CONN)?.text || '', RIGHTEOUS_KONT, 'Glory… the Righteous Ones');
      assert.match(kontakionAfter(bs, NOW_CONN)?.text || '', FEAST_KONT, 'Now and ever… the Feast');
      const k = bs.filter(b => /^kont-\d+$/.test(b.id)).map(b => b.text || '');
      assert.ok(!k.some(x => PROTECTION.test(x)), 'no Kontakion-Theotokion');
      // Tone 5's Resurrection kontakion: "Thou didst descend into hell, O my Savior".
      assert.ok(!k.some(x => /descend into hell, O my Savior/i.test(x)), 'no Resurrection kontakion');
    });

    it('INV-6 Liturgy readings: Galatians 1:11-19 and Matthew 2:13-23 only (no St Stephen)', async () => {
      const bs = await liturgy('2026-12-27', extra);
      assert.match(text(bs, 'ep-ref'), /Galatians 1\.11-19/);
      assert.equal(block(bs, 'ep-2-ref'), null, 'no second Epistle');
      assert.match(text(bs, 'gos-ref'), /Matthew 2\.13-23/);
      assert.ok(!bs.some(b => /^(ep|gos)-/.test(b.id) && /Acts 6|Matthew 21/.test(b.text || '')));
    });

    it('INV-7 Liturgy propers: second prokeimenon and alleluia T4, the Feast megalynarion, two koinonika', async () => {
      const bs = await liturgy('2026-12-27', extra);
      assert.match(text(bs, 'prok-2-refrain'), /(wonderful|wondrous) in His saints/i);
      assert.equal(block(bs, 'prok-2-refrain').tone, 4);
      assert.match(text(bs, 'all-2-v0'), /Remember, O Lord, David/);
      assert.match(text(bs, 'megalynarion'), /^Magnify, O my soul[\s\S]*strange/);
      assert.match(text(bs, 'ch-text'), /Praise the Lord from the heavens/);
      assert.match(text(bs, 'ch-2-text'), /Rejoice in the Lord, O (ye|you) righteous/);
    });
  });

  describe(`2027 Sunday after the Nativity, 12-26 — ${name}`, () => {
    it('INV-8 Lord I Call on the eve (12-25): 3 Resurrection T2, 4 Feast, 3 Righteous; Aposticha Glory Righteous', async () => {
      const bs = await vespers('2027-12-25', extra);
      assertLicShape(bs, 2);
      assert.match(text(bs, 'apost-glory-hymn'), APOST_GLORY);
    });

    it('INV-9 Liturgy 12-26: Resurrection / Feast / Righteous; Glory Righteous, Now Feast', async () => {
      const bs = await liturgy('2027-12-26', extra);
      const t = tropTexts(bs);
      assert.match(t[1], FEAST_TROP, 'second: the Feast');
      assert.match(t[t.length - 1], RIGHTEOUS_TROP, 'last: the Righteous Ones');
      assert.match(kontakionAfter(bs, GLORY_CONN)?.text || '', RIGHTEOUS_KONT);
      assert.match(kontakionAfter(bs, NOW_CONN)?.text || '', FEAST_KONT);
    });
  });

  describe(`Weekdays keep their own days — ${name}`, () => {
    // Civil evenings: 2026-12-27 → Monday 12-28; 2027-12-27 → Tuesday 12-28;
    // 2027-12-28 → Wednesday 12-29.
    for (const eve of ['2026-12-27', '2027-12-27', '2027-12-28']) {
      it(`INV-10 Daily Vespers ${eve}: no Righteous Ones' hymn; verses 3-1 keep the Feast stichera`, async () => {
        const bs = await vespers(eve, extra);
        const sung = bs.filter(b => /^(lic|apost)-.*hymn|^apost-idiomelon$/.test(b.id)).map(b => b.text || '');
        assert.ok(!sung.some(x => RIGHTEOUS_GLORY.test(x) || RIGHTEOUS_TROP.test(x) || APOST_GLORY.test(x)),
          'no Righteous Ones at a weekday Vespers');
        const h = licHymns(bs);
        assert.equal(h.length, 6, 'six stichera at Daily Vespers');
        assert.ok(h.slice(3).every(b => FEAST_LIC.test(b.text || '')), 'verses 3-1: the Feast');
      });
    }

    it('INV-11 Daily Vespers 2027-12-26 (for Monday 12-27): St Stephen, not the Righteous Ones', async () => {
      const bs = await vespers('2027-12-26', extra);
      const h = licHymns(bs);
      assert.ok(h.slice(3).every(b => STEPHEN.test(b.text || '')), 'verses 3-1: St Stephen');
      assert.ok(!bs.some(b => /^troparion/.test(b.id) && RIGHTEOUS_TROP.test(b.text || '')), 'no Righteous troparion');
      assert.match(text(bs, 'troparion-1'), /crowned with a royal diadem/i, 'St Stephen\'s troparion');
    });

    it('INV-12 Liturgy 2027-12-27 (Monday): St Stephen\'s troparion, not the Righteous Ones\'', async () => {
      const t = tropTexts(await liturgy('2027-12-27', extra));
      assert.ok(t.some(x => /crowned with a royal diadem/i.test(x)), 'St Stephen');
      assert.ok(!t.some(x => RIGHTEOUS_TROP.test(x)), 'no Righteous Ones');
    });
  });
}
