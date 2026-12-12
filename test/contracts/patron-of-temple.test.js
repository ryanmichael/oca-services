/**
 * Feature contract: Patron of Temple
 * Spec: features/patron-of-temple.md
 *
 * One test per INV-* invariant. If you change patron-of-temple behavior,
 * update both the feature file (behavior table + INV list) and these tests
 * in the same commit.
 *
 * Run: node --test test/contracts/patron-of-temple.test.js
 *      npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3098); // distinct from smoke (3099) and dev (3000)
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
  serverProcess.stderr.on('data', (d) => {
    const msg = d.toString();
    if (msg.includes('Error') && !msg.includes('EADDRINUSE')) {
      console.error('[server stderr]', msg);
    }
  });
  await waitForServer();
});

after(() => { if (serverProcess) serverProcess.kill(); });

// ── Helpers ───────────────────────────────────────────────────────────────

const TYLER = 'st-john-damascus-tyler';
const PATRON_TITLE = 'Venerable John of Damascus';

/** Return the ordered list of "label" rubric blocks within a section. */
function rubricLabelsIn(blocks, section) {
  return blocks
    .filter(b => b.section === section && /^(Troparion|Kontakion) of /.test(b.text || ''))
    .map(b => b.text);
}

function hymnBlocksIn(blocks, section) {
  return blocks.filter(b => b.section === section && b.type === 'hymn');
}

function findGloryIndex(blocks, section) {
  return blocks.findIndex(b => b.section === section && /^Glory to the Father/.test(b.text || ''));
}

function findNowIndex(blocks, section) {
  return blocks.findIndex(b => b.section === section && /^Now and ever/.test(b.text || ''));
}

// ── Contract tests ────────────────────────────────────────────────────────

describe('Feature contract: Patron of Temple', () => {

  it('INV-1: Sunday troparia order is Resurrection → Patron → Saint', async () => {
    // 2026-06-21 — Martyr Julian of Tarsus (OCA principal; simple-rank).
    const { json } = await get(`/api/liturgy?date=2026-06-21&translation=${TYLER}`);
    const labels = rubricLabelsIn(json.blocks, 'Troparia');

    const resIdx    = labels.findIndex(l => /Troparion of the Resurrection/.test(l));
    const patronIdx = labels.findIndex(l => l.includes(`Patron of the Temple, ${PATRON_TITLE}`));
    const saintIdx  = labels.findIndex(l => /Martyr Julian of Tarsus/.test(l));

    assert.ok(resIdx >= 0,    'expected Resurrection troparion rubric');
    assert.ok(patronIdx >= 0, 'expected Patron-of-Temple troparion rubric');
    assert.ok(saintIdx >= 0,  'expected day-saint troparion rubric');
    assert.ok(resIdx < patronIdx, `Resurrection (${resIdx}) must precede Patron (${patronIdx})`);
    assert.ok(patronIdx < saintIdx, `Patron (${patronIdx}) must precede Saint (${saintIdx})`);
  });

  it('INV-2: simple-rank Sunday — the day-saint kontakion takes Glory; patron kontakion above without connector; Now is Theotokion-Kontakion', async () => {
    // 2026-06-21 — Martyr Julian of Tarsus, no cocelebrated overlay.
    //
    // This assertion was inverted until 2026-08-29 (patron at Glory, saint
    // above). `reference/orders/2026-0621-order-services.txt` — the order for
    // this very fixture date — reads:
    //
    //   Kontakion of the Resurrection, Tone 2
    //   Kontakion of the Church (if of Patron Saint)
    //   Glory… Kontakion of St. Julian, Tone 2
    //   Now and ever… Kontakion of the Church (if of Theotokos), or
    //     "Steadfast Protectress…", Tone 6
    //
    // Archive-wide: 101 orders print the Church kontakion before the Glory,
    // 17 print it AT the Glory, and all 17 of those have no other day
    // kontakion competing for the slot.
    const { json } = await get(`/api/liturgy?date=2026-06-21&translation=${TYLER}`);
    const ks = json.blocks.filter(b => b.section === 'Kontakia');

    const gloryIdx = findGloryIndex(ks, 'Kontakia');
    const nowIdx   = findNowIndex(ks, 'Kontakia');
    assert.ok(gloryIdx >= 0, 'expected Glory connector in Kontakia');
    assert.ok(nowIdx > gloryIdx, 'expected Now connector after Glory in Kontakia');

    // Block immediately AFTER the Glory connector is the day-saint kontakion.
    const afterGloryLabel = ks[gloryIdx + 1]?.text || '';
    assert.match(afterGloryLabel, /Kontakion of Martyr Julian of Tarsus/,
      `expected Julian kontakion at Glory slot; got: ${afterGloryLabel}`);

    // Block immediately AFTER the Now connector is the Theotokion-Kontakion rubric label.
    const afterNowLabel = ks[nowIdx + 1]?.text || '';
    assert.match(afterNowLabel, /Kontakion-Theotokion/,
      `expected Kontakion-Theotokion at Now slot; got: ${afterNowLabel}`);

    // The patron kontakion appears BEFORE the Glory connector — read but not
    // Glory-tagged — and AFTER the Resurrection kontakion.
    const beforeGlory = ks.slice(0, gloryIdx).map(b => b.text || '');
    const patronIdx = beforeGlory.findIndex(t =>
      t.includes(`Kontakion of the Patron of the Temple, ${PATRON_TITLE}`));
    const resIdx    = beforeGlory.findIndex(t => /Kontakion of the Resurrection/.test(t));
    assert.ok(patronIdx >= 0, `expected patron kontakion above Glory; got: ${beforeGlory.join(' | ')}`);
    assert.ok(resIdx >= 0 && resIdx < patronIdx,
      `Resurrection kontakion (${resIdx}) must precede the patron (${patronIdx})`);
  });

  it('INV-3: principal-feast Sunday (cocelebrated overlay) — saint kontakion takes Glory; patron kontakion dropped', async () => {
    // 2026-06-14 — Synaxis of All Saints of North America (has cocelebrated-overlay entry).
    const { json } = await get(`/api/liturgy?date=2026-06-14&translation=${TYLER}`);
    const ks = json.blocks.filter(b => b.section === 'Kontakia');

    const gloryIdx = findGloryIndex(ks, 'Kontakia');
    const nowIdx   = findNowIndex(ks, 'Kontakia');
    assert.ok(gloryIdx >= 0, 'expected Glory in Kontakia');
    assert.ok(nowIdx > gloryIdx, 'expected Now after Glory');

    const afterGloryLabel = ks[gloryIdx + 1]?.text || '';
    assert.match(afterGloryLabel, /Saints of North America/,
      `expected NA-Saints kontakion at Glory; got: ${afterGloryLabel}`);

    // Patron kontakion must NOT appear anywhere in Kontakia section.
    const patronInKontakia = ks.find(b => /Patron of the Temple, Venerable John of Damascus/.test(b.text || ''));
    assert.equal(patronInKontakia, undefined,
      'patron kontakion must be dropped on a principal-feast Sunday');

    // Theotokion-Kontakion still closes.
    const afterNowLabel = ks[nowIdx + 1]?.text || '';
    assert.match(afterNowLabel, /Kontakion-Theotokion/, 'expected Theotokion-Kontakion at Now slot');
  });

  it('INV-4: feastOnly Sunday — patron logic skipped entirely (no patron troparion or kontakion)', async () => {
    // 2026-04-12 — Pascha. feastOnly: true; feast claims all hymn slots.
    const { json } = await get(`/api/liturgy?date=2026-04-12&translation=${TYLER}`);
    if (!json || !Array.isArray(json.blocks)) {
      // Pascha may route through a paschal-specific endpoint; if /api/liturgy
      // returns no blocks, the contract is vacuously satisfied for THIS route.
      // Document via assertion message rather than silently passing.
      assert.fail('Pascha /api/liturgy returned no blocks; reconsider INV-4 fixture date');
    }
    const hasPatronAnywhere = json.blocks.some(b =>
      /Patron of the Temple, Venerable John of Damascus/.test(b.text || ''));
    assert.equal(hasPatronAnywhere, false,
      'patron troparion/kontakion must not appear on a feastOnly day');
  });

  it('INV-5: no parish overlay — no patron blocks (baseline regression check)', async () => {
    // 2026-06-21 — same simple-rank date, but no translation overlay.
    const { json } = await get('/api/liturgy?date=2026-06-21');
    const hasPatronAnywhere = json.blocks.some(b =>
      /Patron of the Temple/.test(b.text || ''));
    assert.equal(hasPatronAnywhere, false,
      'no parish overlay should yield no patron-of-temple blocks');
  });

  // INV-6 — the patron's OWN feast. Tyler's 12-03 Great Vespers / 12-04 Liturgy
  // (11-30 packet): the OCA calendar ranks Hotovitzky and Barbara ahead of St
  // John, and before this invariant the parish sang Barbara at Lord I Call and
  // Hotovitzky's troparion. Asserted by POSITION and TEXT, not by label: the
  // labels said "Venerable John of Damascus" over Barbara's hymns once already.
  const OTHER_SAINTS = /Barbara|Juliana|Hotovitzky|Alexander|fiery temptations/;
  const JOHN_TROPARION = /^Thou wast a holy instrument/;

  it('INV-6a: patron day Great Vespers — Lord I Call, Aposticha and troparion are the patron\'s alone', async () => {
    const { json } = await get(`/api/service?date=2026-12-03&translation=${TYLER}`);
    const principal = (json.commemorations || []).find(c => c.isPrincipal);
    assert.equal(principal?.title, PATRON_TITLE, 'patron must be principal on his own feast');
    assert.equal(json.commemorations[0]?.title, PATRON_TITLE, 'and the header leads with him');

    const lic = hymnBlocksIn(json.blocks, 'Lord, I Have Cried');
    assert.ok(lic.length >= 3, `expected the patron's Lord I Call stichera, got ${lic.length}`);
    for (const b of lic) {
      assert.doesNotMatch(b.text, OTHER_SAINTS, `another saint's sticheron at Lord I Call: ${b.text.slice(0, 60)}`);
    }

    const apost = json.blocks.filter(b => b.section === 'Aposticha');
    const apostHymns = apost.filter(b => b.type === 'hymn');
    assert.ok(apostHymns.length >= 3, 'patron day must keep an Aposticha');
    // The verse before the 2nd sticheron is the General Menaion's own, not Ps. 122.
    const secondIdx = apost.indexOf(apostHymns[1]);
    assert.match(apost[secondIdx - 1]?.text || '', /Precious in the sight of the Lord/);

    const trop = hymnBlocksIn(json.blocks, 'Troparia');
    assert.ok(trop.length > 0 && trop.every(b => JOHN_TROPARION.test(b.text)),
      'Vespers troparia must be the patron\'s alone');
  });

  it('INV-6b: patron day weekday Liturgy — patron troparion and kontakion only', async () => {
    const { json } = await get(`/api/liturgy?date=2026-12-04&translation=${TYLER}`);
    // The header (Hotovitzky in bold over St John until 2026-11-30).
    assert.equal(json.commemorations[0]?.title, PATRON_TITLE, 'Liturgy header leads with the patron');
    assert.equal(json.commemorations.filter(c => c.isPrincipal).length, 1);
    assert.ok(json.commemorations[0].isPrincipal, 'and only he is principal');
    const trop = hymnBlocksIn(json.blocks, 'Troparia');
    const kont = hymnBlocksIn(json.blocks, 'Kontakia');
    assert.equal(trop.length, 1, 'one troparion: the patron\'s');
    assert.match(trop[0].text, JOHN_TROPARION);
    // Since 2026-12-04 a weekday closes with "Now and ever…" + the
    // Kontakion-Theotokion (features/weekday-kontakia-glory-now.md); it is not
    // another saint's kontakion, so it is set aside here.
    const saintKont = kont.filter(b => !/Protect(ion|ress) of Christians/i.test(b.text));
    assert.equal(saintKont.length, 1, 'one saint\'s kontakion: the patron\'s (weekday — it used to be lost)');
    assert.match(saintKont[0].text, /hymnographer, John/);
    for (const b of [...trop, ...saintKont]) assert.doesNotMatch(b.text, OTHER_SAINTS);
  });

  it('INV-6c: patron-day logic is parish-only — the OCA base keeps its own principal', async () => {
    const { json } = await get('/api/liturgy?date=2026-12-04');
    assert.match(json.commemorations[0]?.title || '', /Hotovitzky/, 'base header keeps the calendar order');
    const trop = hymnBlocksIn(json.blocks, 'Troparia');
    assert.ok(trop.some(b => /fiery temptations/.test(b.text)),
      'base Liturgy 12-04 must still sing Hotovitzky (the patron rule must not leak)');
  });

  // INV-6e — Tyler's patronal texts as the choir sings them (11-30 packet,
  // menaionServiceSet 12-4 + Tyler datePropers / seasonal-communion-hymns).
  // Asserted by position: what precedes and follows each hymn.
  it('INV-6e: Tyler patronal Vespers sings the booklet: LIC on 6, Litya with Glory/Now, Aposticha Glory/Now without Theotokion', async () => {
    const { json } = await get(`/api/service?date=2026-12-03&translation=${TYLER}`);
    const lic = hymnBlocksIn(json.blocks, 'Lord, I Have Cried');
    const firsts = lic.map(b => b.text.split(/[,\n]/)[0]);
    assert.deepEqual(firsts.slice(0, 6), ['O most wise father John', 'O most wise father John',
      'O glorious father John', 'O glorious father John', 'Come', 'Come'], 'LIC "on 6": three texts, twice each');
    assert.match(lic[6]?.text || '', /^Preserving within thee the original image/, 'Tone 6 Glory follows the six');
    // Now: "the standard one from Great Vespers" (director, 2026-11-30) — the
    // Saturday Dogmatikon in the WEEK's tone, not the Glory's (Tone 6).
    assert.equal(lic.length, 8, 'six stichera, the Glory, then the Now');
    const licAll = json.blocks.filter(b => b.section === 'Lord, I Have Cried');
    const nowIdx = licAll.indexOf(lic[7]);
    assert.match(licAll[nowIdx - 1]?.text || '', /^Now and ever/, 'its own "Now and ever…"');
    assert.equal(lic[7].tone, json.tone, 'in the week\'s tone');
    assert.match(lic[7].text, /^Let us praise the Virgin Mary/, 'Tone 1 Dogmatikon in 2026');

    const litya = json.blocks.filter(b => b.section === 'The Litya' && (b.type === 'hymn' || b.type === 'doxology'));
    const lityaHymns = litya.filter(b => b.type === 'hymn');
    assert.equal(lityaHymns.length, 3);
    const lityaDox = litya.findIndex(b => b.type === 'doxology');
    assert.match(litya[lityaDox]?.text || '', /now and ever/i, 'Glory… now and ever before the third');
    assert.match(litya[lityaDox + 1]?.text || '', /^Submitting to the command of Christ/);

    const ap = json.blocks.filter(b => b.section === 'Aposticha');
    assert.match(ap.find(b => b.type === 'hymn')?.text || '', /^Thy festival, O God-bearer/);
    const gIdx = ap.findIndex(b => b.type === 'doxology');
    assert.match(ap[gIdx]?.text || '', /now and ever/i, 'Aposticha Glory takes the Now');
    assert.match(ap[gIdx + 1]?.text || '', /^O venerable father/);
    assert.equal(ap.slice(gIdx + 2).filter(b => b.type === 'hymn').length, 0, 'no Theotokion after it');
  });

  it('INV-6f: Tyler patronal Liturgy — Tone 4 prokeimenon, "Rejoice in the Lord", St John at Communion (that day only)', async () => {
    const { json } = await get(`/api/liturgy?date=2026-12-04&translation=${TYLER}`);
    const prok = hymnBlocksIn(json.blocks, 'Prokeimenon');
    assert.equal(prok[0]?.tone, 4);
    assert.match(prok[0]?.text || '', /^God is wondrous in His saints/);
    // The hymns sung while the clergy commune follow the Communion Prayer at
    // Tyler since 2026-12-04, in their own section
    // (features/communion-hymns-after-prayer.md).
    const commHymns = (bl) => [...hymnBlocksIn(bl, 'Communion Hymn'), ...hymnBlocksIn(bl, 'While the Clergy Commune')];
    const comm = commHymns(json.blocks).map(b => b.text);
    assert.match(comm[0] || '', /^Rejoice in the Lord, O you righteous/);
    assert.equal(comm.filter(t => /^O most blessed God-bearer John,/.test(t)).length, 2, 'first sticheron twice');
    assert.ok(!comm.some(t => /^Rejoice, Isaiah/.test(t)), 'the Nativity-Fast set yields on the patronal day');
    // ...and only that day: the narrowest range wins, the season still holds around it.
    const next = await get(`/api/liturgy?date=2026-12-06&translation=${TYLER}`);
    assert.ok(commHymns(next.json.blocks).some(b => /^Rejoice, Isaiah/.test(b.text)),
      '12-06 keeps the Nativity-Fast stichera');
  });

  it('INV-6g: the day list heads the patron\'s day with the patron (parish only)', async () => {
    const tyler = await get(`/api/days?from=2026-12-04&to=2026-12-04&translation=${TYLER}`);
    assert.equal(tyler.json[0].feast, PATRON_TITLE);
    assert.equal(tyler.json[0].commemorations[0], PATRON_TITLE);
    const base = await get('/api/days?from=2026-12-04&to=2026-12-04&translation=oca');
    assert.notEqual(base.json[0].feast, PATRON_TITLE, 'the OCA base keeps its own principal');
  });

  it('INV-6d: a feast window keeps the day from the patron', () => {
    const { applyTemplePrincipal } = require('../../server-lib/sources/menaion-principal');
    const temple = { commemorationId: 2, naturalKey: '12-4/x' };
    const saint  = { id: 1, title: 'Some Saint' };
    const patron = { id: 2, title: 'Patron' };
    const window = { id: 3, title: 'Afterfeast of the Entry' };
    assert.equal(applyTemplePrincipal(12, 4, [saint, patron], saint, temple), patron, 'patron leads on his day');
    assert.equal(applyTemplePrincipal(12, 5, [saint, patron], saint, temple), saint, 'only on his day');
    assert.equal(applyTemplePrincipal(12, 4, [window, saint, patron], window, temple), window, 'feast window wins');
    assert.equal(applyTemplePrincipal(12, 4, [window, saint, patron], saint, temple), saint, 'a window anywhere in the day wins');
  });
});
