/**
 * Feature contract: weekday Vespers and Liturgy inside the Forefeast of the
 * Nativity (12-20..12-23), and the troparion order at a feast window's
 * weekday Liturgy.
 *
 * Found 2026-12-12 (roadmap item 2). Every weekday evening of the Forefeast
 * sang the ordinary weekday service with the Menaion grafted on:
 *  - Lord I Call: 3 Octoechos + 3 Menaion, where the OCA texts print 3
 *    Forefeast + 3 of the saint, no Octoechos;
 *  - Aposticha: the Octoechos, where the texts print the Forefeast's own with
 *    the Habakkuk verses ("God shall come from Teman…");
 *  - Troparia: the Forefeast, then a Dismissal Theotokion — the saint absent;
 *  - the scraper had filed each day's troparia and kontakia as the last
 *    Aposticha stichera (ledger audit/forefeast-nativity-aposticha-miskey-deleted.json).
 * And at the Liturgy of every feast-window weekday with a co-commemorated
 * saint (8-13, 9-20, 9-21, 11-22, 12-20..23) the saint's troparion came BEFORE
 * the window's; every OCA text prints the window first (9-13's Founding is
 * the one exception, and leads).
 * `audit:date` passed 0/0/0 throughout.
 *
 * Oracles: reference/scrape/2024-12-20, -21, -23 (weekday OCA texts);
 * 2024-08-13, 2024-09-13, 2026-09-20 for the Liturgy order. 12-22 has no
 * weekday OCA text in reference/: only its troparia are asserted
 * (Raphaela, December 22).
 *
 * Assertions read TEXT and POSITION, never the label (memory
 * feedback_assert_structure_not_labels). Markers accept the OCA and the
 * Raphaela wording where Tyler renders the latter.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3178);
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
const norm = t => String(t || '').replace(/\s+/g, ' ');
const text = (bs, id) => norm(bs.find(b => b.id === id)?.text);
const has  = (bs, id) => bs.some(b => b.id === id);
// Lord I Call hymns in SUNG order (the renderer counts verses down: v6 first).
function licHymns(bs) {
  return bs.filter(b => /^lic-hymn-v\d+$/.test(b.id))
    .sort((a, b) => Number(b.id.slice(10)) - Number(a.id.slice(10)))
    .map(b => norm(b.text));
}
const apostVerses = bs => bs.filter(b => /^apost-verse-\d+$/.test(b.id)).map(b => norm(b.text));
// Liturgy troparia / kontakia texts in order.
const seq = (bs, re) => bs.filter(b => re.test(b.id)).map(b => norm(b.text));

const FOREFEAST_TROP = /Prepare, O Bethlehem, for Eden has been opened/;
const FOREFEAST_KONT_3 = /Today the Virgin comes to the cave/;
const FOREFEAST_KONT_2 = /holds the earth in the hollow of (His|his) hand/;
const TEMAN   = /God shall come from Teman/;
const AWE     = /I have heard what Thou hast done/;

// 12-21 (sung 2026-12-20, Sunday evening)
const LIC21_FF = [/prophet cried in the Spirit/, /womb, (O )?all-blameless Theotokos/, /heifer bearing a (F|f)atted (C|c)alf/];
const JULIANA_LIC = [/robe of salvation/, /wounded and cast into the fire/, /Like the sun, thou wast/];
const JULIANA_TROP = /Juliana|All-blameless bride/;
// 12-23 (sung 2026-12-22, Tuesday evening)
const LIC23_FF = [/uprightness of mind/, /sound the cymbals/, /Prepare thyself, O Bethlehem/];
const CRETE_LIC = [/sacred laudations/, /Theod[uú]lus/, /ten passion-bearers/];
const CRETE_TROP = /Crete/;
// 12-20 (sung 2027-12-19, Sunday evening)
const LIC20_FF = [/celebrate,?( people,)? the (Forefeast|Prefeast)/i, /celebrate,?( people,)? the (Forefeast|Prefeast)/i, /Listen, (O )?heaven/];
const IGNATIUS_LIC = [/fittingly called the bearer of God/, /wounded with perfect love/, /crucified with Christ/];

for (const [name, extra] of [['base', ''], ['Tyler', TYLER]]) {
  describe(`Weekday Forefeast of the Nativity — ${name}`, () => {
    it('INV-1 12-21 Lord I Call: 3 Forefeast + 3 St Juliana, no Octoechos; one "Glory… now and ever…" Forefeast Tone 6', async () => {
      const bs = await vespers('2026-12-20', extra);
      const h = licHymns(bs);
      assert.equal(h.length, 6, 'six stichera');
      LIC21_FF.forEach((re, i) => assert.match(h[i], re, `hymn ${i + 1} is the Forefeast`));
      JULIANA_LIC.forEach((re, i) => assert.match(h[3 + i], re, `hymn ${i + 4} is St Juliana`));
      assert.match(text(bs, 'lic-glory-hymn'), /Triumph,? (O )?Zion/);
      assert.ok(!has(bs, 'lic-now-hymn'), 'the Forefeast doxastikon takes the Now as well — no Theotokion');
    });

    it('INV-2 12-21 Aposticha: the Forefeast\'s own, Habakkuk verses; "Glory… now and ever…" O unwedded Virgin', async () => {
      const bs = await vespers('2026-12-20', extra);
      assert.match(text(bs, 'apost-idiomelon'), /prophecy of all the prophets/);
      assert.match(text(bs, 'apost-hymn-1'), /honorable Bethlehem/);
      assert.match(text(bs, 'apost-hymn-2'), /Word of the Father, by whom all things/);
      const v = apostVerses(bs);
      assert.match(v[0], TEMAN); assert.match(v[1], AWE);
      assert.match(text(bs, 'apost-glory-hymn'), /(O u|U)nwedded Virgin/);
      assert.ok(!has(bs, 'apost-now-hymn'), 'one combined doxology');
    });

    it('INV-3 12-21 Troparia: St Juliana, then "Glory… now and ever…" the Forefeast — no Dismissal Theotokion', async () => {
      const bs = await vespers('2026-12-20', extra);
      assert.match(text(bs, 'troparion-1'), JULIANA_TROP);
      assert.match(text(bs, 'troparion-now'), FOREFEAST_TROP);
    });

    it('INV-4 12-23: Lord I Call 3 Forefeast + 3 Ten Martyrs; Aposticha Forefeast with Habakkuk; Glory/Now; troparia', async () => {
      const bs = await vespers('2026-12-22', extra);
      const h = licHymns(bs);
      assert.equal(h.length, 6, 'six stichera');
      LIC23_FF.forEach((re, i) => assert.match(h[i], re, `hymn ${i + 1} is the Forefeast`));
      CRETE_LIC.forEach((re, i) => assert.match(h[3 + i], re, `hymn ${i + 4} is the Ten Martyrs`));
      assert.match(text(bs, 'lic-glory-hymn'), /pre-festal day the feast of the martyrs/);
      assert.match(text(bs, 'lic-now-hymn'), /Make ready, O Bethlehem, for Eden is opened/);
      assert.match(text(bs, 'apost-idiomelon'), /infinite (W|w)isdom of God/);
      const v = apostVerses(bs);
      assert.match(v[0], TEMAN); assert.match(v[1], AWE);
      assert.match(text(bs, 'apost-glory-hymn'), /Today Crete celebrates/);
      assert.match(text(bs, 'apost-now-hymn'), /time of our salvation draws near/);
      assert.match(text(bs, 'troparion-1'), CRETE_TROP);
      assert.match(text(bs, 'troparion-now'), FOREFEAST_TROP);
    });

    it('INV-5 12-20 on a weekday (2027): 3 Forefeast + 3 St Ignatius; both Glorys Ignatius; both Nows the Forefeast', async () => {
      const bs = await vespers('2027-12-19', extra);
      const h = licHymns(bs);
      assert.equal(h.length, 6, 'six stichera');
      LIC20_FF.forEach((re, i) => assert.match(h[i], re, `hymn ${i + 1} is the Forefeast`));
      IGNATIUS_LIC.forEach((re, i) => assert.match(h[3 + i], re, `hymn ${i + 4} is St Ignatius`));
      assert.match(text(bs, 'lic-glory-hymn'), /(E|By e)mbracing Christ as (thy|your) love/);
      assert.match(text(bs, 'lic-now-hymn'), /Bethlehem, receive the indwelling of God/);
      assert.match(text(bs, 'apost-idiomelon'), /time of our salvation is at hand/);
      assert.match(text(bs, 'apost-glory-hymn'), /blessed Ignatius, thy soul was strong/);
      assert.match(text(bs, 'apost-now-hymn'), /celebrate,?( people,)? the (Forefeast|Prefeast)/i);
      assert.match(text(bs, 'troparion-1'), /ways of the Apostles/);
      assert.match(text(bs, 'troparion-now'), FOREFEAST_TROP);
    });

    it('INV-6 12-22 Troparia: St Anastasia, then the Forefeast', async () => {
      const bs = await vespers('2026-12-21', extra);
      assert.match(text(bs, 'troparion-1'), /Martyr|Anastasia/);
      assert.match(text(bs, 'troparion-now'), FOREFEAST_TROP);
    });

    it('INV-7 Liturgy 12-21 and 12-23: troparia Forefeast then saint; kontakia saint then Forefeast', async () => {
      for (const [d, saintTrop, ffKont] of [['2026-12-21', JULIANA_TROP, FOREFEAST_KONT_2], ['2026-12-23', CRETE_TROP, FOREFEAST_KONT_3]]) {
        const bs = await liturgy(d, extra);
        const t = seq(bs, /^trop-\d+$/), k = seq(bs, /^kont-\d+$/);
        // Tyler sings its patron after these (Patron of the Temple): position, not count.
        assert.ok(t.length >= 2, `${d} at least two troparia`);
        assert.match(t[0], FOREFEAST_TROP, `${d} the Forefeast leads`);
        assert.match(t[1], saintTrop, `${d} the saint follows`);
        assert.match(k[k.length - 1], ffKont, `${d} the Forefeast kontakion at "Now and ever…"`);
        assert.ok(k.slice(0, -1).some(x => !ffKont.test(x)), `${d} the saint's kontakion precedes it`);
      }
    });

    // ── 2026-12-17: the Eve (12-24) is the Forefeast's last day ─────────────
    // Titled "Eve of the Nativity of our Lord", it matched none of the window
    // tests: Daily Vespers sang 3 Octoechos + the Eve's three stichera FUSED
    // into one hymn (stichera 9549) — Eugenia's third dropped — an Octoechos
    // Theotokion after the Glory, the Octoechos Aposticha, and the Eve's
    // troparion then a Dismissal Theotokion with Eugenia absent. Oracle:
    // Raphaela's December 24, the director's correction to the 12-23 sheet
    // (docs/choir-packets/2026-12-17/pdf/_correction/December 24.doc); the
    // parish's troparion sheet p.7. Two weekday years: Wed 2026, Thu 2027.
    const EVE_LIC = [/completely perfect|all-perfect God/, /pre-?eternal God incarnate|Virgin Mother beheld the eternal God/,
                     /pure one heard the magi|pure handmaid became afraid/];
    const EUGENIA_LIC = [/Forsaking the beauty of the world/, /adorn(ed)? (thy|your)self with teaching/, /Creator of righteousness/];
    const EVE_TROP = /Mary was of David's seed/;
    const EUGENIA_TROP = name === 'Tyler' ? /^Your holy martyrs, O Lord/ : /Inspired by the Divine Spirit/;
    // Tyler sings the weekday service on this evening instead: INV-11.
    if (name === 'base') it('INV-9 12-24 Daily Vespers: 3 Eve + 3 Eugenia, "Glory… now and ever…" T2; Eve Aposticha; Eugenia then the Eve', async () => {
      for (const d of ['2026-12-23', '2027-12-23']) {
        const bs = await vespers(d, extra);
        const lic = bs.filter(b => /^lic-hymn-v\d+$/.test(b.id));
        assert.ok(!lic.some(b => b.source === 'octoechos'), `${d}: no Octoechos at Lord I Call`);
        const h = licHymns(bs);
        assert.equal(h.length, 6, `${d}: six stichera`);
        EVE_LIC.forEach((re, i) => assert.match(h[i], re, `${d}: hymn ${i + 1} is the Eve's`));
        EUGENIA_LIC.forEach((re, i) => assert.match(h[3 + i], re, `${d}: hymn ${i + 4} is St Eugenia's`));
        assert.ok(h.every(t => t.length < 700), `${d}: no fused stichera`);
        assert.match(text(bs, 'lic-glory-hymn'), /time of our salvation (hath drawn nigh|draws near)/, d);
        assert.equal(bs.find(b => b.id === 'lic-glory-hymn').tone, 2, `${d}: Tone 2`);
        assert.ok(!has(bs, 'lic-now-hymn'), `${d}: the Glory takes the Now — no Theotokion`);

        assert.match(text(bs, 'apost-idiomelon'), /kings of the east have come/, d);
        assert.match(text(bs, 'apost-hymn-1'), /Virgin said to the wise men/, d);
        assert.match(text(bs, 'apost-hymn-2'), /In mine arms I bear Thee|I support You in my arms/, d);
        const v = apostVerses(bs);
        assert.match(v[0], TEMAN, d); assert.match(v[1], AWE, d);
        assert.match(text(bs, 'apost-glory-hymn'), /^Celebrate, Zion!/, d);
        assert.ok(!has(bs, 'apost-now-hymn'), `${d}: one combined doxology`);

        const tr = bs.filter(b => b.section === 'Troparia' && b.type === 'hymn').map(b => norm(b.text));
        assert.equal(tr.length, 2, `${d}: two troparia, no Dismissal Theotokion — ${tr.map(t => t.slice(0, 25)).join(' | ')}`);
        assert.match(tr[0], EUGENIA_TROP, `${d}: Eugenia first`);
        assert.match(tr[1], EVE_TROP, `${d}: the Eve at "Glory… now and ever…"`);
      }
    });

    // ── 2026-12-23, heard in church ─────────────────────────────────────────
    // Tyler sang the weekday Octoechos to the Apostles + St Eugenia, with the
    // weekday Theotokia, and no Nativity stichera (Ryan, after the service).
    // That is the director's sheet (daily-vespers-2026-12-23.pdf pp.2, 4-6);
    // her correction replaced only p.3. INV-9 asserted the Forefeast's set for
    // Tyler too, so the suite was green on the wrong service. Rubric
    // vespers.weekdayOctoechosOn, features/weekday-octoechos-on.md.
    const NATIVITY_HYMN = /all-perfect God|completely perfect|Virgin Mother beheld|pure handmaid|time of our salvation|kings of the east|said to the wise men|I support You in my arms|Celebrate, Zion/;
    if (name === 'Tyler') it('INV-11 12-24 Daily Vespers, Tyler: 3 Octoechos + 3 Eugenia, weekday Theotokia, Octoechos Aposticha; no Nativity stichera', async () => {
      const SHEET = {
        lic: [/^O glorious apostles: soldiers, who fought/, /^Spreading out the net of faith/, /^Today, let us praise in song the twelve apostles/],
        licNow: /^Having thee as our hope and intercession, O Theotokos/,
        apost: [/^O Christ: by the Holy Spirit/, /^The Holy Spirit lifted up thy disciples/, /^O ye martyrs of the Lord/],
        apostNow: /^Deliver us from danger, O Theotokos/,
      };
      // 2026 is the Wednesday the sheet is for; 2027 (Thursday) sings that
      // evening's Octoechos in the same shape.
      for (const [d, sheet] of [['2026-12-23', SHEET], ['2027-12-23', null]]) {
        const bs = await vespers(d, extra);
        const lic = bs.filter(b => /^lic-hymn-v\d+$/.test(b.id))
          .sort((a, b) => Number(b.id.slice(10)) - Number(a.id.slice(10)));
        assert.equal(lic.length, 6, `${d}: six stichera`);
        assert.deepEqual(lic.map(b => b.source), ['octoechos', 'octoechos', 'octoechos', 'menaion', 'menaion', 'menaion'], d);
        EUGENIA_LIC.forEach((re, i) => {
          assert.match(norm(lic[3 + i].text), re, `${d}: hymn ${i + 4} is St Eugenia's`);
          assert.match(lic[3 + i].label, /Eugenia/, `${d}: and is named for her`);
        });
        // The one hymn after "Glory… now and ever…", whichever slot id holds it.
        const closing = (sec) => bs.filter(b => b.section === sec && b.type === 'hymn' && /-(glory|now)-hymn$/.test(b.id));
        const licEnd = closing('Lord, I Have Cried'), apEnd = closing('Aposticha');
        assert.equal(licEnd.length, 1, `${d}: one combined doxology at Lord I Call`);
        assert.equal(apEnd.length, 1, `${d}: one combined doxology at the Aposticha`);
        assert.equal(licEnd[0].source, 'octoechos', d); assert.equal(apEnd[0].source, 'octoechos', d);
        const ap = ['apost-idiomelon', 'apost-hymn-1', 'apost-hymn-2'].map(id => bs.find(b => b.id === id));
        assert.ok(ap.every(b => b?.source === 'octoechos'), `${d}: three Octoechos Aposticha`);
        assert.ok(!apostVerses(bs).some(v => TEMAN.test(v) || AWE.test(v)), `${d}: weekday verses, not Habakkuk`);
        for (const b of [...lic, ...ap, ...licEnd, ...apEnd]) assert.doesNotMatch(norm(b.text), NATIVITY_HYMN, `${d} ${b.id}`);
        if (sheet) {
          sheet.lic.forEach((re, i) => assert.match(norm(lic[i].text), re, `${d}: hymn ${i + 1}`));
          sheet.apost.forEach((re, i) => assert.match(norm(ap[i].text), re, `${d}: aposticha ${i + 1}`));
          assert.match(norm(licEnd[0].text), sheet.licNow, d);
          assert.match(norm(apEnd[0].text), sheet.apostNow, d);
          assert.deepEqual([lic[0].tone, licEnd[0].tone, ap[0].tone, apEnd[0].tone], [4, 4, 4, 4], `${d}: all Tone 4`);
        }
        const tr = bs.filter(b => b.section === 'Troparia' && b.type === 'hymn').map(b => norm(b.text));
        assert.equal(tr.length, 2, `${d}: two troparia`);
        assert.match(tr[0], EUGENIA_TROP, d); assert.match(tr[1], EVE_TROP, d);
      }
    });

    it('INV-10 Liturgy 12-24 (weekday): troparia the Eve then Eugenia; kontakia Eugenia then the Eve', async () => {
      const bs = await liturgy('2026-12-24', extra);
      const t = seq(bs, /^trop-\d+$/), k = seq(bs, /^kont-\d+$/);
      assert.match(t[0], EVE_TROP); assert.match(t[1], EUGENIA_TROP);
      assert.match(k[k.length - 1], FOREFEAST_KONT_3, 'the Eve\'s kontakion at "Now and ever…"');
      assert.match(k[k.length - 2], /Fleeing from the passing glory/, 'Eugenia\'s kontakion before it');
    });

    it('INV-8 Liturgy, other windows: 8-13 Feast before St Tikhon; 9-13 the Founding before the Forefeast', async () => {
      const t13 = seq(await liturgy('2027-08-13', extra), /^trop-\d+$/);
      assert.match(t13[0], /Thou wast transfigured on the Mount/i);
      assert.match(t13[1], /From thy youth thou didst love Christ/);
      const t913 = seq(await liturgy('2027-09-13', extra), /^trop-\d+$/);
      assert.match(t913[0], /beauty of the holy dwelling place/);
      assert.match(t913[1], /life-creating Cross/);
    });
  });
}
