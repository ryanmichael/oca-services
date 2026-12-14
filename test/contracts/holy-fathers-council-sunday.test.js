/**
 * Feature contract: Holy Fathers of an Ecumenical Council — Sunday propers
 * Spec: features/holy-fathers-council-sunday.md
 *
 * One test per INV-* invariant. Assertions are POSITIONAL and read the TEXT,
 * never the label: the 2026-10-10 render carried six stichera labelled
 * "Commemoration of the Holy Fathers of the Seventh Ecumenical Council" whose
 * words were Apostle Philip's and Theophanes of Nicea's, and every structural
 * rule passed 0 high / 0 medium on it. See memory
 * feedback_assert_structure_not_labels.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3113); // distinct: 3112 was the last taken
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

async function vespers(date, extra = '') {
  const r = await get(`/api/service?date=${date}${extra}`);
  assert.equal(r.status, 200, `${date} status`);
  return r.json.blocks;
}
async function liturgy(date, extra = '') {
  const r = await get(`/api/liturgy?date=${date}${extra}`);
  assert.equal(r.status, 200, `${date} status`);
  return r.json.blocks;
}

// Saturday evening before the Sunday of the Holy Fathers of the 7th Council.
// The commemoration is movable (the Sunday between Oct 11 and 17), which is
// precisely why it was mis-keyed.
const FATHERS_EVE     = '2026-10-10';
const FATHERS_SUNDAY  = '2026-10-11';
const TYLER = '&parish=st-john-damascus-tyler&translation=st-john-damascus-tyler';
// "the toggle is off" is stated EXPLICITLY, not borrowed from whatever the
// parish currently has stored. Tyler held includeSecondKoinonikon=0 when these
// were written and returned it to unset on 2026-10-17, which silently changed
// what INV-6/INV-6b were testing — INV-6 would have kept passing for the wrong
// reason and INV-6b broke. The rubric's semantics are the subject here, so the
// state belongs in the request.
const TYLER_NO_2ND = `${TYLER}&secondKoinonikon=hide`;

const lic       = bs => bs.filter(b => b.section === 'Lord, I Have Cried');
const licHymns  = bs => lic(bs).filter(b => b.type === 'hymn');
const aposticha = bs => bs.filter(b => b.section === 'Aposticha');

describe('Holy Fathers of an Ecumenical Council — Sunday propers', () => {
  it('INV-1: Lord I Call is 4 of the Resurrection then 6 of the Fathers, and nothing else', async () => {
    const hymns = licHymns(await vespers(FATHERS_EVE));
    // 4 resurrectional + 6 Fathers + Glory + Theotokion
    assert.equal(hymns.length, 12);
    const numbered = hymns.slice(0, 10);
    assert.ok(numbered.slice(0, 4).every(h => h.tone === 2), 'first four are the week tone');
    const fathers = numbered.slice(4);
    assert.equal(fathers.length, 6);
    assert.ok(fathers.every(h => h.tone === 6), 'the Fathers block is Tone 6 throughout');
    // Read the WORDS, not the label: an apostle's hymn once sat in slot 10.
    assert.ok(
      fathers.every(h => /\bFathers\b|\bcouncils?\b|\bArius\b/i.test(h.text)),
      'every sticheron in the Fathers block is actually about the Fathers:\n' +
        fathers.map(h => '  ' + h.text.slice(0, 60)).join('\n')
    );
    assert.ok(!fathers.some(h => /Philip|Theophanes/i.test(h.text)), 'no neighbouring saint bleeds in');
  });

  it('INV-2: the Lord-I-Call Glory is the Fathers, and Now-and-ever the Dogmatikon', async () => {
    const hymns = licHymns(await vespers(FATHERS_EVE));
    const glory = hymns[10];
    const now   = hymns[11];
    assert.match(glory.text, /^Today let us praise the mystical trumpets of the Spirit/);
    assert.equal(glory.tone, 6);
    assert.match(now.text, /^The shadow of the Law passed when grace came/);
    assert.equal(now.tone, 2, 'the Dogmatikon stays in the week tone');
  });

  it('INV-3: the Aposticha has its own Glory of the Fathers, and the Theotokion follows the GLORY tone', async () => {
    const bs = aposticha(await vespers(FATHERS_EVE));
    const hymns = bs.filter(b => b.type === 'hymn');
    const glory = hymns[hymns.length - 2];
    const theo  = hymns[hymns.length - 1];
    assert.match(glory.text, /^Come, all Orthodox Churches/);
    assert.equal(glory.tone, 4);
    assert.match(theo.text, /^Look on the entreaties of thy servants/);
    assert.equal(theo.tone, 4, 'Theotokion takes the Glory tone, not the week tone (2)');
    // Glory and Now-and-ever are announced separately, not collapsed into one.
    const dox = bs.filter(b => b.type === 'doxology');
    assert.equal(dox.length, 2, 'Glory… and Now and ever… are two announcements');
  });

  it('INV-4: dismissal troparia are Resurrection / Glory Fathers T8 / Now Theotokion T8', async () => {
    const t = (await vespers(FATHERS_EVE)).filter(b => b.section === 'Troparia');
    const hymns = t.filter(b => b.type === 'hymn');
    assert.equal(hymns.length, 3);
    assert.equal(hymns[0].tone, 2);
    assert.match(hymns[0].text, /^When Thou didst descend to death/);
    assert.equal(hymns[1].tone, 8);
    assert.match(hymns[1].text, /established the Holy Fathers as luminaries|established the holy fathers as lights/i);
    assert.equal(hymns[2].tone, 8, 'the dismissal Theotokion follows the Glory tone');
    assert.match(hymns[2].text, /^For our sake Thou wast born of the Virgin/);
  });

  it('INV-5: the adjacent fixed-date martyrs do not carry the Fathers’ stichera', async () => {
    // 10-12 evening draws its content from 10-13 (Carpus & Papylus), which held
    // a byte-identical copy of the Fathers' set until 2026-10-08.
    const hymns = licHymns(await vespers('2026-10-12'));
    assert.ok(
      !hymns.some(h => /seven honorable councils|mystical trumpets of the Spirit/i.test(h.text)),
      'the Fathers’ hymns must not be sung for the martyrs of 10-13'
    );
  });

  it('INV-6: an OCA-prescribed second koinonikon renders even with the parish toggle off', async () => {
    const hymns = (await liturgy(FATHERS_SUNDAY, TYLER_NO_2ND))
      .filter(b => b.section === 'Communion Hymn' && b.type === 'hymn');
    assert.equal(hymns.length, 2, 'both communion verses the order prints');
    assert.match(hymns[0].text, /^Praise the Lord from the heavens/);
    assert.match(hymns[1].text, /^Rejoice in the Lord, O ye righteous/);
  });

  it('INV-6b: the same parish on an ordinary Sunday still sings ONE verse', async () => {
    const hymns = (await liturgy('2026-10-18', TYLER_NO_2ND))
      .filter(b => b.section === 'Communion Hymn' && b.type === 'hymn');
    assert.equal(hymns.length, 1, 'includeSecondKoinonikon still governs the optional verse');
  });

  // The Liturgy's propers come from orthocal's feast list, so they resolved in
  // any year even while the Vespers did not (closed 2026-12-13, INV-8..12).
  it('INV-7: the Liturgy resolves the Fathers in years when the Sunday is NOT 10-11', async () => {
    for (const d of ['2025-10-12', '2027-10-17']) {
      const bs = await liturgy(d);
      const comm = bs.filter(b => b.section === 'Communion Hymn' && b.type === 'hymn');
      assert.equal(comm.length, 2, `${d}: both prescribed communion verses`);
      assert.match(comm[1].text, /^Rejoice in the Lord, O ye righteous/, `${d}: the Fathers' verse`);
      const pk = bs.filter(b => b.section === 'Prokeimenon' && b.type === 'hymn');
      assert.ok(
        pk.some(h => /^Blessed art Thou, O Lord, the God of our fathers/.test(h.text)),
        `${d}: the Fathers' prokeimenon`
      );
    }
  });

  // ── The Vespers follows the Sunday (2026-12-13) ────────────────────────────
  // The Fathers' row is stored on 10-11. Until 2026-12-13 every fixed-date
  // reader served it on 10-11 in any year: 2027-10-16, the eve of the real
  // Sunday (10-17), sang no Fathers, and Sunday evening 2027-10-10 (Daily
  // Vespers of Monday 10-11) sang all of them. The weekday registry
  // (server-lib/sources/movable-commemorations.js) now moves the row onto the
  // Sunday in 10-11..17. Every year below is a different weekday for 10-11,
  // and includes both ends of the window (2026 → 10-11, 2027 → 10-17).
  // Orders: reference/orders/2022-1016, 2024-1013, 2025-1012, 2026-1011.
  //   Saturday eve  → Sunday
  const EVES = [
    ['2025-10-11', '2025-10-12'],
    ['2026-10-10', '2026-10-11'],
    ['2027-10-16', '2027-10-17'],
    ['2028-10-14', '2028-10-15'],
    ['2029-10-13', '2029-10-14'],
  ];
  // The Saturday a week earlier, and the civil evening before a WEEKDAY 10-11
  // (2027: Sunday evening; 2028: Tuesday evening).
  const NOT_EVES = ['2025-10-04', '2027-10-09', '2027-10-10', '2028-10-07', '2028-10-10', '2029-10-06'];
  const FATHERS_TEXT = /seven honorable councils|mystical trumpets of the Spirit|Come, all Orthodox Churches|established the Holy Fathers as luminaries|thrice-blessed Fathers|expelled the vicious heretics/i;

  it('INV-8: the eve of the Sunday in 10-11..17 sings the Fathers at Lord I Call, by position', async () => {
    for (const [eve] of EVES) {
      const hymns = licHymns(await vespers(eve));
      assert.equal(hymns.length, 12, `${eve}: 4 + 6 + Glory + Now`);
      const fathers = hymns.slice(4, 10);
      assert.ok(fathers.every(h => h.tone === 6), `${eve}: slots 5-10 are the Fathers' Tone 6`);
      assert.match(fathers[0].text, /^The seven honorable councils/, `${eve}: slot 5`);
      assert.match(fathers[5].text, /^In your wisdom, O venerable Fathers/, `${eve}: slot 10`);
      assert.match(hymns[10].text, /^Today let us praise the mystical trumpets of the Spirit/, `${eve}: the Glory`);
      assert.ok(!hymns.slice(0, 4).some(h => FATHERS_TEXT.test(h.text)), `${eve}: slots 1-4 stay Resurrection`);
    }
  });

  it('INV-9: the same eves keep the Fathers at the Aposticha Glory and the dismissal troparion', async () => {
    for (const [eve] of EVES) {
      const bs = await vespers(eve);
      const ap = aposticha(bs).filter(b => b.type === 'hymn');
      assert.match(ap[ap.length - 2].text, /^Come, all Orthodox Churches/, `${eve}: Aposticha Glory`);
      const tr = bs.filter(b => b.section === 'Troparia' && b.type === 'hymn');
      assert.equal(tr.length, 3, `${eve}: Resurrection / Fathers / Theotokion`);
      assert.match(tr[1].text, /established the Holy Fathers as luminaries/i, `${eve}: Glory… the Fathers' troparion`);
    }
  });

  it('INV-10: no other evening sings the Fathers — the week before, and a weekday 10-11', async () => {
    for (const d of NOT_EVES) {
      const hit = (await vespers(d)).find(b => b.type === 'hymn' && FATHERS_TEXT.test(b.text || ''));
      assert.ok(!hit, `${d}: no Fathers' hymn, found ${hit && hit.section}: ${hit && hit.text.slice(0, 50)}`);
    }
  });

  it('INV-11: the Liturgy troparion and kontakion follow the Sunday too', async () => {
    // Every order prints "Troparion of the Resurrection / Troparion of the
    // Fathers / … Glory… Kontakion of the Fathers"; the day's own saint is not
    // sung (2022 Longinus, 2024 Carpus, 2025 Probus). Hosea sang on 2027-10-17,
    // and Monday 2027-10-11 sang the Fathers.
    const t17 = (await liturgy('2027-10-17')).filter(b => /Troparia|Kontakia/.test(b.section) && b.type === 'hymn');
    assert.ok(t17.some(h => /established the Holy Fathers as luminaries/i.test(h.text)), '2027-10-17: Fathers troparion');
    assert.ok(t17.some(h => /^The Son, Who shone forth ineffably from the Father/.test(h.text)), '2027-10-17: Fathers kontakion');
    assert.ok(!t17.some(h => /Hosea/.test(h.text)), '2027-10-17: no Hosea');
    const t11 = (await liturgy('2027-10-11')).filter(b => /Troparia|Kontakia/.test(b.section) && b.type === 'hymn');
    assert.ok(!t11.some(h => FATHERS_TEXT.test(h.text) || /^The Son, Who shone forth ineffably/.test(h.text)),
      '2027-10-11 (Monday): no Fathers');
  });

  it('INV-12: Tyler’s parish text for the Fathers follows them to 2027-10-17', async () => {
    // Tyler's Raphaela layer (reference/raphaela/parish-pairs.json "10-11") and
    // its kontakion pick (fathers-council-kontakion) name the Fathers by their
    // STORED month-day, 10-11. Both must reach the Sunday they move to.
    for (const [eve, sunday] of [['2026-10-10', '2026-10-11'], ['2027-10-16', '2027-10-17']]) {
      const f = licHymns(await vespers(eve, TYLER)).slice(4, 10);
      assert.match(f[1].text, /^The book of the law worthily honored the seventh day/, `${eve}: Tyler slot 6 (packet #2)`);
      assert.match(f[5].text, /^You expelled the vicious heretics/, `${eve}: Tyler slot 10 (packet #6)`);
      const ap = aposticha(await vespers(eve, TYLER)).filter(b => b.type === 'hymn');
      assert.match(ap[ap.length - 2].text, /^Come, all Orthodox Churches!/, `${eve}: Tyler Aposticha Glory (Raphaela)`);
      const k = (await liturgy(sunday, TYLER)).filter(b => b.section === 'Kontakia' && b.type === 'hymn');
      assert.ok(k.some(h => /^The apostles' preaching and the fathers' doctrines/.test(h.text)), `${sunday}: Tyler kontakion pick`);
    }
  });


  it('INV-13: the eve reads the Fathers’ three Old Testament lessons after the prokeimenon', async () => {
    // Every order: "Old Testament Readings / Genesis 14:14-20 / Deuteronomy
    // 1:8-11, 15-17 / Deuteronomy 10:14-21", between the Saturday prokeimenon
    // and the Augmented Litany. They rendered in no year before 2026-12-13.
    for (const [eve] of EVES) {
      const bs = await vespers(eve);
      const first = bs.findIndex(b => b.section === 'Old Testament Readings');
      assert.ok(first > 0, `${eve}: lessons present`);
      assert.equal(bs[first - 1].section, 'Evening Prokeimenon', `${eve}: right after the prokeimenon`);
      const cites = bs.filter(b => b.section === 'Old Testament Readings' && b.type === 'rubric'
        && /^(Genesis|Deuteronomy) \d/.test(b.text)).map(b => b.text);
      assert.deepEqual(cites, ['Genesis 14:14-20', 'Deuteronomy 1:8-11, 15-17', 'Deuteronomy 10:14-21'], `${eve}: in order`);
      assert.match(bs.find(b => b.section === 'Old Testament Readings' && b.type === 'prayer').text,
        /^And when Abram heard that his brother was taken captive/, `${eve}: the text, not just the citation`);
    }
    for (const d of NOT_EVES) {
      assert.ok(!(await vespers(d)).some(b => /^Genesis 14:14-20$/.test(b.text || '')), `${d}: no Fathers' lessons`);
    }
  });

});
