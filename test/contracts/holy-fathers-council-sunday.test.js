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

// ── The First Six Councils follow their Sunday too (GL-001, 2026-12-15) ─────
// Comm 1450 ("Fathers of the First Six Councils") is stored on 07-19, beside
// St Seraphim. Their Sunday is the one between July 13 and 19 (orders
// reference/orders/2022-0717, 2023-0716, 2024-0714, 2025-0713, 2026-0719;
// orthocal 2027-07-18, 2028-07-16, 2029-07-15). Before 2026-12-15 every
// fixed-date reader served them on 07-19 in any year: 2027-07-17, the eve of
// the real Sunday, sang Martyr Emilian with no Fathers, the 2027-07-18 Liturgy
// sang Emilian's troparion and kontakion, and the eve of Monday 2027-07-19
// read the Fathers' lessons for St Seraphim. Only 3 numbered Lord-I-Call
// stichera + the Glory and the Aposticha Glory are held for these Fathers, so
// the day's saint fills slots 8-10 — the shape 2026-07-19 already had.
describe('Fathers of the First Six Councils — the Sunday of July 13-19', () => {
  const SIX_EVES = [
    ['2025-07-12', '2025-07-13'],
    ['2026-07-18', '2026-07-19'],
    ['2027-07-17', '2027-07-18'],
    ['2028-07-15', '2028-07-16'],
  ];
  // Civil evenings before a WEEKDAY 07-19 (2025 Saturday, 2027 Monday, 2028
  // Wednesday), and Saturdays a week before the Sunday.
  const SIX_NOT_EVES = ['2025-07-18', '2027-07-18', '2028-07-18', '2027-07-10', '2026-07-11'];
  const SIX_TEXT = /Thou wast begotten from the Father before the Morning Star|O honored Fathers, you skillfully stitched|Macedónians and Nestórians|Today let us praise the mystical trumpets|Thou art most glorious, O Christ our God/;
  const SIX_LESSONS = ['Genesis 14:14-20', 'Deuteronomy 1:8-11, 15-17', 'Deuteronomy 10:14-21'];
  const lessons = bs => bs.filter(b => b.section === 'Old Testament Readings' && b.type === 'rubric'
    && /^[A-Z][A-Za-z ]+ \d+:\d/.test(b.text)).map(b => b.text);

  it('INV-14: the eve sings the Fathers’ three stichera straight after the Resurrection, and their Glory', async () => {
    // Slots 5-7 when the day's saint has stichera to fill 8-10 (2026 Seraphim,
    // 2027 Emilian, 2028 Athenogenes); slots 8-10 when it has none (2025-07-13:
    // seven Resurrection stichera fill the gap). The orders want 6 of the
    // Fathers; only 3 are held — a source gap, not this ticket's.
    for (const [eve] of SIX_EVES) {
      for (const q of ['', TYLER]) {
        const tag = `${eve}${q && ' (Tyler)'}`;
        const hymns = licHymns(await vespers(eve, q));
        assert.equal(hymns.length, 12, `${tag}: 10 + Glory + Now`);
        const k = hymns.findIndex(h => /^Thou wast begotten from the Father before the Morning Star/.test(h.text));
        assert.ok(k === 4 || k === 7, `${tag}: the Fathers' first sticheron at slot 5 or 8, got ${k + 1}`);
        assert.ok(hymns.slice(0, k).every(h => /^Resurrection/.test(h.label || '') && !SIX_TEXT.test(h.text)),
          `${tag}: every slot before the Fathers is the Resurrection`);
        const f = hymns.slice(k, k + 3);
        assert.ok(f.every(h => h.tone === 6), `${tag}: the Fathers' block is Tone 6`);
        assert.match(f[1].text, /^O honored Fathers, you skillfully stitched/, `${tag}: Fathers #2`);
        assert.match(f[2].text, /^The Macedónians and Nestórians/, `${tag}: Fathers #3`);
        assert.ok(!hymns.slice(k + 3, 10).some(h => SIX_TEXT.test(h.text)), `${tag}: the rest is the day's saint`);
        assert.match(hymns[10].text, /^Today let us praise the mystical trumpets of the Spirit/, `${tag}: the Glory`);
        assert.equal(hymns[10].tone, 6, `${tag}: Glory Tone 6`);
      }
    }
  });

  it('INV-15: the eve keeps the Fathers at the Aposticha Glory, the troparion, and their three lessons', async () => {
    for (const [eve] of SIX_EVES) {
      const bs = await vespers(eve);
      const ap = aposticha(bs).filter(b => b.type === 'hymn');
      assert.match(ap[ap.length - 2].text, /^Thou art most glorious, O Christ our God, Who hast established/, `${eve}: Aposticha Glory`);
      assert.equal(ap[ap.length - 2].tone, 8);
      const tr = bs.filter(b => b.section === 'Troparia' && b.type === 'hymn');
      assert.equal(tr.length, 3, `${eve}: Resurrection / Fathers / Theotokion`);
      assert.match(tr[1].text, /^Thou art most glorious, O Christ our God/, `${eve}: Glory… the Fathers' troparion`);
      assert.deepEqual(lessons(bs), SIX_LESSONS, `${eve}: the Fathers' lessons, in order`);
      assert.match(bs.find(b => b.section === 'Old Testament Readings' && b.type === 'prayer').text,
        /^And when Abram heard that his brother was taken captive/, `${eve}: the text, not just the citation`);
    }
  });

  it('INV-16: no other evening sings the Fathers; a weekday 07-19 eve reads St Seraphim’s lessons', async () => {
    for (const d of SIX_NOT_EVES) {
      const bs = await vespers(d);
      const hit = bs.find(b => b.type === 'hymn' && SIX_TEXT.test(b.text || ''));
      assert.ok(!hit, `${d}: no Fathers' hymn, found ${hit && hit.section}: ${hit && hit.text.slice(0, 50)}`);
      assert.ok(!lessons(bs).some(c => SIX_LESSONS.includes(c)), `${d}: no Fathers' lessons`);
    }
    for (const d of ['2025-07-18', '2027-07-18', '2028-07-18']) {
      const bs = await vespers(d);
      assert.deepEqual(lessons(bs),
        ['Wisdom of Solomon 3:1-9', 'Wisdom of Solomon 5:15-6:3', 'Wisdom of Solomon 4:7-15'], `${d}: Seraphim's lessons`);
      assert.ok(licHymns(bs).some(h => /Saróv/.test(h.text)), `${d}: St Seraphim keeps 07-19`);
    }
  });

  it('INV-17: the Liturgy sings Resurrection / Fathers troparia and kontakia on the Sunday, and only them', async () => {
    // Every order 2022-0717 … 2026-0719: "Troparion of the Resurrection /
    // Troparion of the Fathers / Kontakion of the Resurrection / Glory… Fathers
    // / Now and ever… Protection". St Seraphim is bracketed in 2026.
    for (const [, sunday] of SIX_EVES) {
      const bs = await liturgy(sunday);
      const tr = bs.filter(b => b.section === 'Troparia' && b.type === 'hymn');
      const ko = bs.filter(b => b.section === 'Kontakia' && b.type === 'hymn');
      assert.equal(tr.length, 2, `${sunday}: two troparia`);
      assert.match(tr[1].text, /^Thou art most glorious, O Christ our God/, `${sunday}: troparion 2 is the Fathers'`);
      assert.equal(ko.length, 3, `${sunday}: three kontakia`);
      assert.match(ko[1].text, /^The preaching of the Apostles and the dog/, `${sunday}: Glory… the Fathers' kontakion`);
      assert.match(ko[2].text, /^Protection of Christians/, `${sunday}: Now and ever… Protection`);
    }
    const mon = (await liturgy('2027-07-19')).filter(b => /Troparia|Kontakia/.test(b.section) && b.type === 'hymn');
    assert.ok(!mon.some(h => SIX_TEXT.test(h.text) || /^The preaching of the Apostles/.test(h.text)), '2027-07-19 (Monday): no Fathers');
    assert.ok(mon.some(h => /venerable Seraphim/.test(h.text)), '2027-07-19: St Seraphim');
  });
});

// ── Sunday Matins (GL-037, 2026-12-18) ───────────────────────────────────────
// Matins never read the movable registry: 2026-07-19 sang St Seraphim's
// troparion three times at "God is the Lord", 2026-10-11 the Resurrection
// alone, 2027-10-17 St Andrew of Crete. Every order in hand (July 2022-0717 …
// 2026-0719; October 2022-1016, 2024-1013, 2025-1012, 2026-1011) prints:
//   "God is the Lord…", Tone of the week
//   Resurrectional Troparion (2x) / Glory… Fathers, Tone 8 /
//   Now and ever… Resurrectional Dismissal Theotokion, Tone 8
//   [After the Third Ode: Kontakion of the Resurrection]
//   After the Sixth Ode: Kontakion of the Fathers, Tone 8 (July) / Tone 6 (October)
describe('Holy Fathers — Sunday Matins', () => {
  async function matins(date, extra = '') {
    const r = await get(`/api/matins?date=${date}${extra}`);
    assert.equal(r.status, 200, `${date} matins status`);
    return r.json.blocks;
  }
  // [Sunday, the Fathers' troparion opening, the Fathers' kontakion opening, kontakion tone]
  const JULY_TROP = /^Thou art most glorious, O Christ our God,\s+Thou hast established the Fathers/;
  const JULY_KONT = /^The preaching of the Apostles and the dog/;
  const OCT_TROP  = /^Most glorious art Thou, O Christ our God,\s+Who hast established the Holy Fathers/;
  const OCT_KONT  = /^The Son, Who shone forth ineffably from the Father/;
  const SUNDAYS = [
    ...['2025-07-13', '2026-07-19', '2027-07-18', '2028-07-16', '2029-07-15'].map(d => [d, JULY_TROP, JULY_KONT, 8]),
    ...['2025-10-12', '2026-10-11', '2027-10-17', '2028-10-15', '2029-10-14'].map(d => [d, OCT_TROP, OCT_KONT, 6]),
  ];
  const FATHERS_ANY = new RegExp([JULY_TROP, JULY_KONT, OCT_TROP, OCT_KONT].map(r => r.source.slice(1)).join('|'));

  // The kontakion standing right after the Little Litany of ode `n`.
  function kontakionAfterOde(bs, n) {
    const i = bs.findIndex((b, k) => b.section === 'Kontakion' && b.type === 'hymn'
      && bs[k - 1]?.section === `Little Litany (after Ode ${n})`);
    return i === -1 ? null : bs[i];
  }

  it('INV-18: "God is the Lord" → Resurrection ×2 / Glory… the Fathers / Now… the Dismissal Theotokion in their tone', async () => {
    for (const [sunday, trop] of SUNDAYS) {
      for (const extra of ['', TYLER]) {
        const tag = `${sunday}${extra ? ' (Tyler)' : ''}`;
        const bs = await matins(sunday, extra);
        const gitl = bs.find(b => b.section === 'God is the Lord' && b.type === 'hymn');
        const tr = bs.filter(b => b.section === 'Troparia');
        assert.deepEqual(tr.map(b => b.type), ['hymn', 'hymn', 'doxology', 'hymn', 'doxology', 'hymn'], `${tag}: troparia shape`);
        const [r1, r2, glory, fathers, now, theo] = tr;
        assert.equal(r1.text, r2.text, `${tag}: the Resurrectional troparion twice`);
        assert.ok(!FATHERS_ANY.test(r1.text), `${tag}: slots 1-2 are the Resurrection`);
        assert.equal(gitl.tone, r1.tone, `${tag}: "God is the Lord" in the Resurrection tone`);
        assert.match(glory.text, /^Glory to the Father/, `${tag}: Glory…`);
        assert.match(fathers.text, trop, `${tag}: Glory… the Fathers' troparion`);
        assert.equal(fathers.tone, 8, `${tag}: the Fathers' troparion is Tone 8`);
        assert.match(now.text, /^Now and ever/, `${tag}: Now and ever…`);
        assert.match(theo.text, /^For our sake Thou wast born of the Virgin/, `${tag}: Tone 8 Dismissal Theotokion`);
        assert.equal(theo.tone, 8, `${tag}: the Theotokion follows the Glory tone`);
      }
    }
  });

  it('INV-19: the Resurrection kontakion after Ode 3, the Fathers’ after Ode 6; no fixed-date saint at Matins', async () => {
    for (const [sunday, , kont, kTone] of SUNDAYS) {
      for (const extra of ['', TYLER]) {
        const tag = `${sunday}${extra ? ' (Tyler)' : ''}`;
        const bs = await matins(sunday, extra);
        const k3 = kontakionAfterOde(bs, 3);
        const k6 = kontakionAfterOde(bs, 6);
        assert.ok(k3 && !FATHERS_ANY.test(k3.text), `${tag}: after Ode 3, the Resurrection kontakion`);
        assert.ok(k6, `${tag}: a kontakion after Ode 6`);
        assert.match(k6.text, kont, `${tag}: after Ode 6, the Fathers' kontakion`);
        assert.equal(k6.tone, kTone, `${tag}: Fathers' kontakion tone`);
        // St Seraphim (07-19), Martyr Emilian (07-18), St Andrew (10-17) and the
        // like had their own Matins files: none of their troparia remains.
        assert.ok(!bs.some(b => /From thy youth didst thou love Christ|Struggling first upon the mountain|Thy martyr Emilian/.test(b.text || '')),
          `${tag}: no fixed-date saint's troparion`);
      }
    }
  });

  it('INV-20: the fixed-date saints keep their weekday Matins; no other day sings the Fathers', async () => {
    const trop = async d => (await matins(d)).filter(b => b.section === 'Troparia' && b.type === 'hymn');
    for (const d of ['2027-07-19', '2028-07-19', '2029-07-19']) {
      assert.match((await trop(d))[0].text, /^From thy youth didst thou love Christ/, `${d}: St Seraphim keeps 07-19`);
    }
    for (const d of ['2026-10-17', '2028-10-17']) {
      assert.match((await trop(d))[0].text, /^Struggling first upon the mountain/, `${d}: St Andrew keeps 10-17`);
    }
    // The Saturday before each Sunday, a Sunday outside the window, and a
    // WEEKDAY 10-11 / 07-19 (2027-10-11 Monday sang the Fathers until GL-037).
    for (const d of ['2027-07-17', '2027-07-19', '2026-07-12', '2027-10-16', '2027-10-11', '2028-10-11', '2026-10-18']) {
      const hit = (await matins(d)).find(b => b.type === 'hymn' && FATHERS_ANY.test(b.text || ''));
      assert.ok(!hit, `${d}: no Fathers' hymn, found ${hit && hit.section}: ${hit && hit.text.slice(0, 50)}`);
    }
  });

  // Only the rows flagged `matinsGlory` take the Fathers' branch. The other
  // registered Sundays (the Forefathers', the Sunday before and the Sunday
  // after the Nativity) keep the Matins they sang before GL-037: one troparion
  // three times at "God is the Lord" (Glory / Now and ever between), no
  // registry troparion inserted at the Glory, no Dismissal Theotokion at Now.
  // That shape is NOT the orders' for those Sundays (they are not modelled at
  // Matins yet); a ticket that models them rewrites this invariant. Falsified
  // 2026-12-18 by widening matinsGloryEntryOn to find(e => true): 14 dates
  // 2025-2029 changed, these six among them.
  it('INV-21: the Forefathers\' and the Nativity Sundays do not take the Fathers\' Matins branch', async () => {
    const DATES = [
      ['2026-12-13', 'Forefathers'], ['2027-12-12', 'Forefathers'],
      ['2026-12-20', 'before the Nativity'], ['2027-12-19', 'before the Nativity'],
      ['2026-12-27', 'after the Nativity'], ['2027-12-26', 'after the Nativity'],
    ];
    for (const [d, what] of DATES) {
      for (const extra of ['', TYLER]) {
        const tag = `${d} (${what})${extra ? ' (Tyler)' : ''}`;
        const tr = (await matins(d, extra)).filter(b => b.section === 'Troparia');
        assert.deepEqual(tr.map(b => b.type), ['hymn', 'doxology', 'hymn', 'doxology', 'hymn'],
          `${tag}: troparia shape unchanged (no hymn inserted at the Glory)`);
        const [t1, glory, t2, now, t3] = tr;
        assert.match(glory.text, /^Glory to the Father/, `${tag}: Glory… in slot 2`);
        assert.match(now.text, /^Now and ever/, `${tag}: Now and ever… in slot 4`);
        assert.equal(t2.text, t1.text, `${tag}: the same troparion after the Glory`);
        assert.equal(t3.text, t1.text, `${tag}: the same troparion after Now and ever`);
      }
    }
  });
});
