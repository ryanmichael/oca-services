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
 * 2026-12-11: INV-9..INV-13, the Old Testament lessons, the Liturgy troparia
 * order, the kontakion's leading note and the Fathers' Liturgy propers.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3175);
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
const CAVE_NOW     = /O cave, make ready, for the ewe lamb/i;   // Tyler: "O Cave… ewe lamb" (sheet, 2026-12-17)
const PROPHETS     = /Rejoice,? (O )?honored Prophets/i;          // Tyler: "Rejoice, honored prophets" (sheet)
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

// ── 2026-12-11: the rest of the order ────────────────────────────────────────
// The stichera were right after 2026-12-10; the 2026-1220 order still read
// against our render as: no Old Testament lessons, the Forefeast troparion
// ahead of the Fathers', the Fathers' kontakion opening with oca.org's
// appointment note "(For when the Sunday before the Nativity falls on
// December 20-24)", the Tone-of-the-week prokeimenon and alleluia, and one
// koinonikon. Falsified against fa7defe: INV-9..INV-12 fail in both
// translations, INV-13 fails for the base.
const GEN_14   = /when Abram heard that his brother was taken captive/;
const DEUT_1   = /I have set the land before you/;
const DEUT_10  = /heaven of heavens is the LORD/;
const PROK     = /Blessed art Thou, O Lord God of our fathers/i;
const ALLELUIA = /We have heard with our ears, O God/;
const KOIN_2   = /Rejoice in the Lord, O (ye|you) righteous/;

function otTexts(bs) {
  const i = bs.findIndex(b => b.section === 'Old Testament Readings');
  const j = bs.findIndex(b => b.section === 'Evening Prokeimenon');
  assert.ok(i > j && j >= 0, 'the lessons follow the evening prokeimenon');
  return bs.filter(b => b.section === 'Old Testament Readings' && /^ot-\d+-text$/.test(b.id)).map(b => b.text);
}

for (const [name, extra] of [['base', ''], ['Tyler', TYLER]]) {
  describe(`Holy Fathers — the order beyond the stichera — ${name}`, () => {
    it('INV-9 Great Vespers: Gen 14:14-20, Deut 1:8-11,15-17, Deut 10:14-21, in that order (2026 and 2027)', async () => {
      for (const d of ['2026-12-19', '2027-12-18']) {
        const t = otTexts(await vespers(d, extra));
        assert.equal(t.length, 3, `${d}: three lessons`);
        assert.match(t[0], GEN_14, d); assert.match(t[1], DEUT_1, d); assert.match(t[2], DEUT_10, d);
      }
    });

    it('INV-10 Liturgy 12-20 troparia: Resurrection, then the Fathers, then the Forefeast', async () => {
      const tr = (await liturgy('2026-12-20', extra)).filter(b => /^trop-\d+$/.test(b.id)).map(b => b.text);
      const f = tr.findIndex(t => FATHERS_TROP.test(t));
      const ff = tr.findIndex(t => FOREFEAST_TROP.test(t));
      assert.ok(f > 0 && ff > f, `Fathers at ${f}, Forefeast at ${ff}`);
      assert.equal(ff, tr.length - 1, 'the Forefeast is last');
    });

    // Tyler sings the OCA engraved sheet ("Rejoice, O Bethlehem! Prepare
    // yourself…", variant sunday-before-nativity-kontakion/oca-music, 2026-12-17).
    const FATHERS_KONT_OPEN = name === 'Tyler' ? /^Rejoice, O Bethlehem! Prepare yourself/ : /^Be glad, O Bethlehem/;
    it('INV-11 the Fathers\' kontakion is sung from its first word', async () => {
      const ks = (await liturgy('2026-12-20', extra)).filter(b => /^kont-\d+$/.test(b.id)).map(b => b.text);
      assert.ok(ks.some(t => FATHERS_KONT_OPEN.test(t)), ks.map(t => t.slice(0, 50)).join(' | '));
      assert.ok(!ks.some(t => /^\s*\(/.test(t)), 'no hymn opens with a parenthetical note');
    });

    // ── 2026-12-17: no Resurrection kontakion ─────────────────────────────────
    // Every order in hand prints only "Glory… Fathers / Now and ever…
    // Forefeast" (2024-1222, 2025-1221, 2026-1220) or "Glory… now and ever…
    // Fathers" (2022-1218); Tyler's 12-20 packet sings the same two. We sang
    // the Octoechos kontakion first. Position, not label: nothing is sung
    // unconnected before the Glory except Tyler's patron (patron-of-temple),
    // and no kontakion comes from the Octoechos.
    it('INV-14 Liturgy kontakia: no Resurrection kontakion; Glory… the Fathers (2026 and 2027)', async () => {
      for (const d of ['2026-12-20', '2027-12-19']) {
        const k = (await liturgy(d, extra)).filter(b => /^kont-(conn-)?\d+$/.test(b.id));
        const hymns = k.filter(b => /^kont-\d+$/.test(b.id));
        assert.ok(!hymns.some(b => b.source === 'octoechos'),
          `${d}: no Octoechos kontakion — ${hymns.map(b => (b.text || '').slice(0, 30)).join(' | ')}`);
        const firstConn = k.findIndex(b => /^kont-conn-/.test(b.id));
        assert.ok(firstConn >= 0, `${d}: a connector`);
        const unconnected = k.slice(0, firstConn);
        if (name === 'Tyler') {
          assert.ok(unconnected.every(b => /illustrious hymnographer/.test(b.text || '')),
            `${d}: only the patron before the Glory — ${unconnected.map(b => (b.text || '').slice(0, 30)).join(' | ')}`);
        } else {
          assert.equal(unconnected.length, 0, `${d}: nothing before the Glory`);
        }
        assert.match(k[firstConn].text, /^Glory/, d);
        assert.match(k[firstConn + 1].text, FATHERS_KONT_OPEN, `${d}: the Fathers at the Glory`);
      }
      const k20 = (await liturgy('2026-12-20', extra)).filter(b => /^kont-(conn-)?\d+$/.test(b.id));
      assert.match(k20[k20.length - 1].text, /^Today the Virgin comes to the cave/, '2026: the Forefeast closes');
      assert.match(k20[k20.length - 2].text, /^Now and ever/, '2026: at "Now and ever…"');
    });

    it('INV-12 prokeimenon, alleluia and both koinonika are the Fathers\' (2026 and 2027)', async () => {
      for (const d of ['2026-12-20', '2027-12-19']) {
        const bs = await liturgy(d, extra);
        const sec = re => bs.filter(b => re.test(b.section || '')).map(b => b.text || '').join('\n');
        assert.match(sec(/^Prokeimenon$/), PROK, d);
        assert.doesNotMatch(sec(/^Prokeimenon$/), /how magnified|Let Thy mercy/, `${d}: not the Sunday prokeimenon`);
        assert.match(sec(/^Alleluia$/), ALLELUIA, d);
        const ch = sec(/^Communion Hymn$/);
        assert.match(ch, /Praise the Lord from the heavens/, d);
        assert.match(ch, KOIN_2, `${d}: the prescribed second koinonikon`);
      }
    });

    it('INV-13 Forefathers 12-13: no troparion or kontakion opens with "(The Original Melody)"', async () => {
      const bs = await liturgy('2026-12-13', extra);
      const tk = bs.filter(b => /^(trop|kont)-\d+$/.test(b.id)).map(b => b.text);
      assert.ok(tk.length >= 4);
      assert.ok(!tk.some(t => /^\s*\((The )?Original Melody\)/i.test(t)), tk.map(t => t.slice(0, 30)).join(' | '));
    });
  });
}

// ── 2026-12-17: Tyler sings Connie's 12-19 sheets (review P1, P3, P4, P6) ────
// The words and tones as docs/choir-packets/2026-12-17 prints them, carried in
// reference/raphaela/parish-pairs.json "12-20" and the eve-nativity-troparion
// variant. The base keeps the OCA rows, so it is asserted unchanged beside.
// Falsified: with the "12-20" pairs removed, the Tyler assertions fail.
describe('Tyler sings the 12-19 sheets; the base keeps the OCA text', () => {
  it('INV-15 Great Vespers 12-19, Lord I Call: Forefeast #2/#3, Daniel at Glory, "O Cave" without its O\'s at Now', async () => {
    const t = await vespers('2026-12-19', TYLER), b = await vespers('2026-12-19');
    assert.match(text(t, 'lic-hymn-v5'), /The passionless One is bound fast/);
    assert.match(text(t, 'lic-hymn-v5'), /a manger takes the place of the throne of fire/);
    assert.match(text(t, 'lic-hymn-v4'), /the Virgin lays You in the manger/);
    assert.match(text(t, 'lic-glory-hymn'), /when he saw You, O Lord/);
    const now = text(t, 'lic-now-hymn');
    assert.match(now, /^O Cave, make ready/); assert.match(now, /\nManger, receive Him/);
    assert.match(now, /\nye magi from Persia/); assert.match(now, /\nmy Deliverer and my God\?$/);
    assert.match(text(b, 'lic-hymn-v5'), /Though without passions/);
    assert.match(text(b, 'lic-glory-hymn'), /beheld Thee, O Lord/);
    assert.match(text(b, 'lic-now-hymn'), /O manger, receive Him/);
  });

  it('INV-16 Great Vespers 12-19, Aposticha: Glory Tone 8 "Rejoice, honored prophets"; Now "O cave… O Bethlehem"', async () => {
    const t = await vespers('2026-12-19', TYLER), b = await vespers('2026-12-19');
    const g = t.find(x => x.id === 'apost-glory-hymn');
    assert.equal(g.tone, 8, 'the sheet\'s Tone 8');
    assert.match(g.text, /^Rejoice, honored prophets/); assert.match(g.text, /They became indeed/);
    const n = text(t, 'apost-now-hymn');
    assert.match(n, /Prepare yourself, O cave,/); assert.match(n, /O Bethlehem, land of Judah/);
    assert.match(n, /O you mountains/); assert.doesNotMatch(n, /cavern/);
    const bg = b.find(x => x.id === 'apost-glory-hymn');
    assert.equal(bg.tone, 2, 'the base keeps the OCA order\'s Tone 2');
    assert.match(bg.text, /^Rejoice, O honored Prophets/);
  });

  it('INV-17 the Eve troparion ends as the parish sheet: Vespers 12-23, Liturgy 12-24', async () => {
    for (const [bs, slot] of [[await vespers('2026-12-23', TYLER), 'troparion-now'], [await liturgy('2026-12-24', TYLER), 'trop-0']]) {
      assert.match(text(bs, slot), /Christ is born to raise up again what fell in former times, His image\.$/);
    }
    assert.match(text(await vespers('2026-12-23'), 'troparion-now'), /raising up the image that fell of old/);
  });
});
