/**
 * Feature contract: Sunday of the Holy Forefathers (movable, Dec 11–17)
 *
 * Found 2026-12-10 against the choir packet docs/choir-packets/2026-12-10.
 * The Forefathers live on a FIXED row (12-13), and their scraped texts were
 * keyed onto whatever fixed saint the Sunday fell on — Herman (2026-12-13 ←
 * 2024-12-13 scrape), Eleutherius (12-15 ← 2024), Thyrsos (12-14 ← 2025).
 * Result: the Forefathers' Vespers sang St Herman's stichera under the
 * Forefathers' name, their troparion never claimed "Now and ever", their
 * Liturgy sang the Tone-of-the-week prokeimenon, and in 2027 the Forefathers
 * would have been sung on MONDAY 12-13. `audit:date` passed 0/0/0 throughout.
 *
 * Oracles: reference/orders/2026-1213-order-services.txt (with Herman) and
 * 2025-1214 (alone); texts reference/scrape/2025-12-14.docx, 2024-12-13.docx.
 *
 * Assertions read TEXT and POSITION, never the label (memory
 * feedback_assert_structure_not_labels).
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3172);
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

// Text markers, from the OCA texts.
const FF_LIC     = /celebrate the Forefathers|holy Youths|godly Youths|Holy Youths/i;
const HERMAN_LIC = /venerable Herman/i;
// Either wording: Tyler sings the OCA engraved sheets ("Through faith…", "You did not
// worship…") since 2026-12-11 — forefathers-herman-tyler-1213.test.js pins the words.
const FF_TROP    = /(By|Through) faith Thou didst justify the Forefathers/;
const FF_APOST   = /Come all who love the feast/;
const FF_KONT    = /(Thou didst|You did) not worship the graven image/;
const HERMAN_TROP = /Herman of Alaska|North Star/i;
const HERMAN_KONT = /eternal light of Christ/;

for (const [name, extra] of [['base', ''], ['Tyler', TYLER]]) {
  describe(`2026 Forefathers with St Herman — ${name}`, () => {
    it('INV-1 Lord I Call: 3 Resurrection, 4 Forefathers, 3 Herman; Glory Herman, Now Dogmatikon', async () => {
      const bs = await vespers('2026-12-12', extra);
      const h = licHymns(bs);
      assert.equal(h.length, 10, 'ten stichera');
      assert.ok(h.slice(0, 3).every(t => !FF_LIC.test(t) && !HERMAN_LIC.test(t)), 'first three are the Resurrection');
      assert.ok(h.slice(3, 7).every(t => FF_LIC.test(t)), `4–7 are the Forefathers: ${h.slice(3, 7).map(t => t.slice(0, 40))}`);
      assert.ok(h.slice(7).every(t => HERMAN_LIC.test(t)), '8–10 are St Herman');
      assert.match(text(bs, 'lic-glory-hymn'), /Thou didst send forth Thine Apostles/, 'Glory is Herman\'s T5 doxastikon');
      assert.doesNotMatch(text(bs, 'lic-now-hymn'), /Forefathers/, 'Now is the Dogmatikon');
    });

    it('INV-2 Aposticha: Glory St Herman, Now the Forefathers\' Glory', async () => {
      const bs = await vespers('2026-12-12', extra);
      assert.match(text(bs, 'apost-glory-hymn'), /Holy Father,\s+we remember today/);
      assert.match(text(bs, 'apost-now-hymn'), FF_APOST);
    });

    it('INV-3 Troparia: Glory St Herman, Now and ever the Forefathers', async () => {
      const bs = await vespers('2026-12-12', extra);
      assert.match(text(bs, 'troparion-glory'), HERMAN_TROP);
      assert.match(text(bs, 'troparion-now'), FF_TROP);
    });

    it('INV-4 Vespers paremias: St Herman\'s three Wisdom readings', async () => {
      const bs = await vespers('2026-12-12', extra);
      // Wisdom 3:1-9, 5:15-6:3, 4:7-15, in that order (OCA order 2026-1213).
      assert.match(text(bs, 'ot-1-text'), /souls of the righteous are in the hand/);
      assert.match(text(bs, 'ot-2-text'), /righteous live for evermore/);
      assert.match(text(bs, 'ot-3-text'), /righteous be prevented with death/);
    });

    it('INV-5 Liturgy: troparia Res → Forefathers → Herman; kontakia Glory Herman, Now Forefathers', async () => {
      const bs = await liturgy('2026-12-13', extra);
      const trop = bs.filter(b => /^trop-\d+$/.test(b.id)).map(b => b.text);
      const iFF = trop.findIndex(t => FF_TROP.test(t));
      const iH  = trop.findIndex(t => HERMAN_TROP.test(t));
      assert.ok(iFF > 0 && iH > iFF, `Forefathers then Herman after the Resurrection: ${iFF}, ${iH}`);
      // Connectors and hymns only — each hymn is preceded by its own rubric line.
      const k = bs.filter(b => /^kont-(conn-)?\d+$/.test(b.id));
      const iHk = k.findIndex(b => HERMAN_KONT.test(b.text || ''));
      const iFk = k.findIndex(b => FF_KONT.test(b.text || ''));
      assert.ok(iHk > 0 && /^Glory/.test(k[iHk - 1].text), 'Herman\'s kontakion follows "Glory…"');
      assert.ok(iFk === k.length - 1 && /^Now and ever/.test(k[iFk - 1].text), 'the Forefathers\' kontakion closes at "Now and ever…"');
    });

    it('INV-6 Liturgy propers: Forefathers T4 replaces the Sunday pair; Herman\'s beside it; two koinonika', async () => {
      const bs = await liturgy('2026-12-13', extra);
      assert.match(text(bs, 'prok-refrain'), /Blessed art Thou, O Lord God of our fathers/i);
      assert.match(text(bs, 'prok-2-refrain'), /Precious in the sight of the Lord/);
      assert.match(text(bs, 'all-v0'), /Moses and Aaron/);
      assert.match(text(bs, 'all-2-v0'), /Blessed is the man who fears the Lord/);
      assert.match(text(bs, 'ch-text'), /Praise the Lord from the heavens/);
      assert.match(text(bs, 'ch-2-text'), /Rejoice in the Lord/);
    });
  });
}

describe('Tyler sings Connie\'s prokeimenon wording', () => {
  it('INV-7 "for ever" and "thou art righteous in all things"', async () => {
    const bs = await liturgy('2026-12-13', TYLER);
    assert.match(text(bs, 'prok-refrain'), /for ever/);
    assert.match(text(bs, 'prok-verse'), /righteous in all things/);
  });
});

describe('The Forefathers move with the Sunday', () => {
  it('INV-8 2025 (alone, Sunday 12-14): "Glory… now and ever…" Forefathers troparion; no stray saint at Glory', async () => {
    const bs = await vespers('2025-12-13');
    assert.equal(licHymns(bs).filter(t => FF_LIC.test(t)).length, 4);
    assert.match(text(bs, 'apost-glory-hymn'), FF_APOST);
    assert.doesNotMatch(text(bs, 'apost-now-hymn'), FF_APOST, 'the Glory is not repeated at Now');
    assert.equal(bs.find(b => b.id === 'troparion-glory'), undefined, 'no separate Glory troparion');
    assert.match(text(bs, 'troparion-now'), FF_TROP);
    const lit = await liturgy('2025-12-14');
    assert.match(text(lit, 'prok-refrain'), /God of our fathers/i);
    assert.match(text(lit, 'ch-2-text'), /Rejoice in the Lord/);
  });

  it('INV-9 2027 (Sunday 12-12): present; Monday 12-13: absent', async () => {
    const eve = await vespers('2027-12-11');
    assert.equal(licHymns(eve).filter(t => FF_LIC.test(t)).length, 4);
    assert.match(text(eve, 'troparion-now'), FF_TROP);
    assert.match(text(await liturgy('2027-12-12'), 'prok-refrain'), /God of our fathers/i);

    const monEve = await vespers('2027-12-12');
    assert.doesNotMatch(all(monEve), /Forefathers/, 'Sunday-evening Vespers for Monday 12-13');
    const mon = await liturgy('2027-12-13');
    assert.doesNotMatch(all(mon), FF_TROP);
    assert.doesNotMatch(text(mon, 'prok-refrain'), /God of our fathers/i);
  });

  // 2026-12-17 (from the 12-17 packet review): no Resurrection kontakion.
  // Every Forefathers order prints "Glory… now and ever… Kontakion of the
  // Forefathers" alone (2022-1211, 2023-1217, 2024-1215, 2025-1214) or
  // "Glory… Herman / Now and ever… Forefathers" (2026-1213). We sang the
  // Octoechos kontakion first, and when it went the lone Forefathers'
  // kontakion lost its connector. Position: the Forefathers' kontakion is
  // last, under a combined "Glory… Now and ever…", and nothing from the
  // Octoechos is sung.
  it('INV-11 Liturgy kontakia: no Resurrection kontakion; "Glory… now and ever…" Forefathers (2025, 2026, 2027)', async () => {
    for (const [d, extra] of [['2025-12-14', ''], ['2026-12-13', ''], ['2027-12-12', ''],
                              ['2026-12-13', TYLER], ['2027-12-12', TYLER]]) {
      const tag = `${d}${extra ? ' Tyler' : ''}`;
      const k = (await liturgy(d, extra)).filter(b => /^kont-(conn-)?\d+$/.test(b.id));
      const hymns = k.filter(b => /^kont-\d+$/.test(b.id));
      assert.ok(!hymns.some(b => b.source === 'octoechos'),
        `${tag}: no Octoechos kontakion — ${hymns.map(b => (b.text || '').slice(0, 30)).join(' | ')}`);
      assert.match(k[k.length - 1].text, FF_KONT, `${tag}: the Forefathers close`);
      assert.match(k[k.length - 2].text, /Now and ever/, `${tag}: at "Now and ever…"`);
      if (!extra && d !== '2026-12-13') {
        assert.equal(hymns.length, 1, `${tag}: the Forefathers alone`);
        assert.match(k[0].text, /^Glory to the Father.*Now and ever/s, `${tag}: one combined connector`);
      }
    }
  });

  it('INV-10 weekday 12-14 and 12-15 saints sing no Forefathers stichera', async () => {
    for (const d of ['2026-12-13', '2026-12-14', '2025-12-15']) {
      const bs = await vespers(d);
      assert.ok(!licHymns(bs).some(t => FF_LIC.test(t)), `${d} eve`);
      assert.doesNotMatch(text(bs, 'apost-glory-hymn'), FF_APOST, `${d} eve`);
    }
  });
});

describe('Forefathers Sunday Liturgy reads ONE Gospel', () => {
  // The OCA order 2026-1213 appoints "Luke 14:16-24 (from the 26th Sunday) and
  // (24) Luke 6:17-23" (St Herman). The parish reads one Gospel on Sundays
  // ("We read 1 gospel on sundays", 2026-12-10), so the saint's Gospel stays
  // behind the includeSecondGospel opt-in, as on every other saint's Sunday.
  it('INV-G1 2026-12-13 reads the Sunday Gospel only', async () => {
    for (const x of ['', TYLER]) {
      const bs = await liturgy('2026-12-13', x);
      assert.match(text(bs, 'gos-ref'), /Luke 14\.16-24/);
      assert.equal(bs.findIndex(b => b.id === 'gos-2-ref'), -1, 'no second Gospel');
    }
  });

  it('INV-G2 the opt-in still reaches St Herman\'s Gospel', async () => {
    const bs = await liturgy('2026-12-13', '&secondGospel=show');
    assert.match(text(bs, 'gos-ref'), /Luke 14\.16-24/);
    assert.match(text(bs, 'gos-2-ref'), /Luke 6\.17-23/);
  });
});
