/**
 * Feature contract: choosing between a hymn row's label and its slot's
 * Spec: features/hymn-label-choice.md
 *
 * The rule lives in assemblers/_shared/hymn-label.js and is used by both
 * lord-i-call.js and aposticha.js. Before 2026-08-29 the two had separate,
 * partial copies and neither recognised the bare-descriptor label family.
 *
 * Run: node --test test/contracts/hymn-label-choice.test.js
 *      npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const {
  labelSubject, preferRowLabel, isFeastWindowTitle, preferRowLabelInFeastWindow,
} = require('../../assemblers/_shared/hymn-label');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3102); // distinct: sunday-kontakia 3096, vigil-rank 3100, beatitudes-feast-blend 3101
let serverProcess;
const TYLER = 'st-john-damascus-tyler';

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

/** Hymn blocks of a section, in order. */
function hymnsIn(blocks, sectionRe) {
  return blocks.filter(b => b.type === 'hymn' && sectionRe.test(b.section || ''));
}

describe('Feature contract: hymn label choice (row label vs slot label)', () => {

  it('INV-1: 8-29 Lord-I-Call labels track the SUBJECT of each hymn, not the principal', async () => {
    // reference/orders/2026-0830-order-services.txt: 4 Resurrection, 3 of the
    // Forerunner, 3 of the Saints. All seven menaion hymns printed under
    // "Saint Alexander, Patriarch of Constantinople" before this rule.
    const { json } = await get(`/api/service?date=2026-08-29&translation=${TYLER}`);
    const hs = hymnsIn(json.blocks, /Lord, I/);

    // Anchor on the TEXT so the assertion cannot pass on a relabelled wrong hymn.
    const forerunner = hs.find(b => /Incited by her (?:iniquitous|evil) mother/.test(b.text || ''));
    const hierarch   = hs.find(b => /(?:O all-blessed|Most blessed) Alexander/.test(b.text || ''));
    assert.ok(forerunner, 'expected the Forerunner sticheron "Incited by her iniquitous mother"');
    assert.ok(hierarch,   'expected the hierarch sticheron "O all-blessed Alexander"');

    assert.match(forerunner.label || '', /forerunner/i,
      `Forerunner hymn must not be labelled for the hierarchs; got: ${forerunner.label}`);
    assert.doesNotMatch(forerunner.label || '', /Alexander/,
      `Forerunner hymn must not name Alexander; got: ${forerunner.label}`);
    assert.doesNotMatch(hierarch.label || '', /forerunner/i,
      `hierarch hymn must not be labelled for the Forerunner; got: ${hierarch.label}`);
  });

  it('INV-2: 8-29 the Aposticha Glory is the Forerunner, not the principal hierarch', async () => {
    // The order appoints "Glory... Forerunner, Tone 4" on the Aposticha.
    const { json } = await get(`/api/service?date=2026-08-29&translation=${TYLER}`);
    const glory = hymnsIn(json.blocks, /Aposticha/)
      .find(b => /Herod celebrated an (?:unseemly|unfitting) birthday/.test(b.text || ''));
    assert.ok(glory, 'expected the Aposticha Glory "Herod celebrated an unseemly birthday"');
    assert.match(glory.label || '', /forerunner/i,
      `expected a Forerunner label on the Aposticha Glory; got: ${glory.label}`);
  });

  it('INV-3: a bare descriptor never displaces the principal\'s own title', async () => {
    // 2026-07-21 (Vespers for 07-22): the slot mixes Mary Magdalene's
    // stichera with a hieromartyr's. Hers must keep her NAME — a bare
    // descriptor is correct but strictly less informative, and handing it to
    // the principal's own hymns is the downgrade this rule exists to avoid.
    //
    // Re-pointed 2026-11-29 from 10-16 (Hosea + "the venerable martyr"): that
    // mixed slot only existed because Friday evening was wrongly built as
    // Great Vespers, which took six Menaion stichera. As Daily Vespers it sings
    // 3 Octoechos + 3 of the principal — the shape St John's packets show.
    const { json } = await get(`/api/service?date=2026-07-21&translation=${TYLER}`);
    const hs = hymnsIn(json.blocks, /Lord, I/);
    const labels = hs.map(b => b.label || '');
    assert.ok(labels.some(l => /Mary Magdalene/.test(l)),
      `expected Mary Magdalene's own hymns to keep her name; got: ${labels.join(' | ')}`);
    assert.ok(labels.some(l => /^the hieromartyr$/i.test(l.trim())),
      `expected the other saint's hymns to carry their own descriptor; got: ${labels.join(' | ')}`);
  });

  it('INV-4: the Aposticha "Now and ever" keeps its structural label against a mis-keyed row', async () => {
    // 2026-11-27: stichera row 9466 is plainly a Theotokion ("Thou art mine aid
    // and protection, O all-immaculate one") but carries the mis-keyed label
    // "the venerable martyr". The Now slot's heading is structural.
    const { json } = await get(`/api/service?date=2026-11-27&translation=${TYLER}`);
    const now = hymnsIn(json.blocks, /Aposticha/)
      .find(b => /Thou art mine aid and protection/.test(b.text || ''));
    assert.ok(now, 'expected the Theotokion "Thou art mine aid and protection"');
    assert.doesNotMatch(now.label || '', /venerable martyr/i,
      `a mis-keyed row descriptor must not print over the Theotokion; got: ${now.label}`);
  });

  it('INV-5: an explicit "(for X)" label still wins at "Now and ever"', async () => {
    // 2026-08-16 legitimately sings the Dormition's sticheron at Now-and-ever
    // while the Glory is the Image's. Narrowing INV-4 must not cost this.
    const { json } = await get(`/api/service?date=2026-08-15&translation=${TYLER}`);
    const labels = hymnsIn(json.blocks, /Aposticha/).map(b => b.label || '');
    assert.ok(labels.some(l => /Dormition/i.test(l)),
      `expected the Dormition named at Now-and-ever; got: ${labels.join(' | ')}`);
    assert.ok(labels.some(l => /Image/i.test(l)),
      `expected the Image named at the Glory; got: ${labels.join(' | ')}`);
  });

  it('INV-6: labelSubject reads both label forms, and rejects slot markers', () => {
    assert.equal(labelSubject('(for the Image)'), 'the image');
    assert.equal(labelSubject('(for the Dormition, by the Emperor Leo the Wise)'), 'the dormition');
    assert.equal(labelSubject('the holy forerunner'), 'the holy forerunner');
    assert.equal(labelSubject('the venerable one'), 'the venerable one');
    // "Glory" is a slot marker, not a subject — admitting it would make every
    // slot holding a Glory row look mixed.
    assert.equal(labelSubject('Glory'), null);
    assert.equal(labelSubject('Theotokion'), null);
    assert.equal(labelSubject(''), null);
    assert.equal(labelSubject(null), null);
  });

  it('INV-7: preferRowLabel keeps the slot title for the slot\'s own subject', () => {
    // Same subject → the title is more informative.
    assert.equal(preferRowLabel('the holy prophet', 'Prophet Hosea'), 'Prophet Hosea');
    assert.equal(preferRowLabel('the holy martyrs', '33 Holy Martyrs of Melitene'),
      '33 Holy Martyrs of Melitene');
    // Containment: "feast" is inside "Afterfeast".
    assert.equal(preferRowLabel('the feast', 'Afterfeast of the Elevation of the Cross'),
      'Afterfeast of the Elevation of the Cross');
    // Different subject → the descriptor is the only true thing available.
    assert.equal(preferRowLabel('the venerable martyr', 'Prophet Hosea'), 'the venerable martyr');
    assert.equal(preferRowLabel('the holy forerunner', 'Saint Alexander, Patriarch of Constantinople'),
      'the holy forerunner');
    // No content words at all can never outrank a title.
    assert.equal(preferRowLabel('the venerable one', 'Venerable Euthymius the New'),
      'Venerable Euthymius the New');
    // Genre words are not subjects: two labels sharing "stichera" are not the
    // same subject (2026-03-25 collapsed to a bare "Stichera" without this).
    assert.equal(preferRowLabel('24 stichera by Simeon the Translator', 'Stichera'),
      '24 stichera by Simeon the Translator');
  });

  it('INV-8: a merged multi-saint slot attributes each sticheron to its own saint', async () => {
    // Witness moved from 2026-10-04 to 2026-07-12 on 2026-10-03.
    //
    // 10-04 was a merge only because the assembler gave Ven. Paul the Simple
    // slots the published order never appointed; now that the split is appointed
    // from the order he is not sung there at all, so the date no longer
    // exercises a merge. 07-12 is the real article and the case the merge was
    // written for: the order reads "3 stichera of the Martyrs, Tone 1 / 3
    // stichera of Ven. Michael, Tone 5", and both saints genuinely share.
    //
    // The bug this guards: neither label is in the "(for X)" form labelSubject
    // parses, so both reduced to null, the slot read as un-mixed, and the second
    // saint's hymns printed under the first saint's name. Mixed slots are now
    // decided on commemorationId — the structure — with label parsing as a
    // fallback only.
    const r = await get('/api/service?date=2026-07-11');
    const menaion = (r.json.blocks || []).filter(
      b => b.section === 'Lord, I Have Cried' && b.type === 'hymn' && b.source === 'menaion');
    assert.ok(menaion.length >= 6, 'precondition: the merged slot is present');

    const michael = menaion.filter(b => /O venerable father|brightness of heartfelt/.test(b.text || ''));
    assert.ok(michael.length >= 2, `precondition: Ven. Michael's stichera render, got ${michael.length}`);
    for (const b of michael) {
      assert.match(b.label || '', /Michael/,
        `Ven. Michael's sticheron must carry his own name, got "${b.label}"`);
    }

    const martyrs = menaion.filter(b => /Proclus/.test(b.text || ''));
    for (const b of martyrs) {
      assert.match(b.label || '', /Proclus|Martyrs/,
        `the Martyrs' sticheron must carry their name, got "${b.label}"`);
    }

    // The order appoints "Glory… Ven. Michael, Tone 6", and the right TEXT is
    // sung there.
    //
    // ⚠️ KNOWN DEFECT, not asserted here: that Glory currently renders under the
    // label "Martyrs Proclus and Hilary of Ancyra" — correct text, wrong saint's
    // name. Pre-existing and unrelated to the appointed-split change; asserting
    // it here would block an unrelated commit, so it is recorded instead. A
    // second one on the same date: Ven. Michael's first two stichera are
    // byte-identical, where the order appoints three distinct.
    const glory = menaion.find(b => b.tone === 6);
    assert.ok(glory, 'precondition: the Tone 6 Glory renders');
    assert.match(glory.text || '', /Michael/,
      "the Glory's text must be Ven. Michael's, per the order");
  });

  it('INV-9: on a multi-saint Sunday the Glory follows its OWN saint', async () => {
    // 2026-07-12 appoints "Glory… Ven. Michael, Tone 6" while the principal is
    // the Martyrs Proclus and Hilary. The Glory slot took the PRINCIPAL's title
    // unconditionally, so Michael's doxastikon printed under the Martyrs' name —
    // right text, wrong saint. Confirmed against the parish booklet
    // (docs/7-11 and 7-12) and reference/orders/2026-0712-order-services.txt.
    const r = await get('/api/service?date=2026-07-11');
    const lic = (r.json.blocks || []).filter(b => b.section === 'Lord, I Have Cried');
    const gi = lic.findIndex(b => b.type === 'doxology' && /^Glory to the Father/.test(b.text || ''));
    assert.ok(gi !== -1, 'precondition: a Glory doxology renders');
    const glory = lic.slice(gi + 1).find(b => b.type === 'hymn');
    assert.ok(glory, 'precondition: a Glory hymn renders');

    assert.match(glory.text || '', /Michael/, 'precondition: the text is Ven. Michael\'s');
    assert.match(glory.label || '', /Michael/,
      `the Glory must carry Ven. Michael's name, got "${glory.label}"`);
    assert.ok(!/Proclus|Hilary/i.test(glory.label || ''),
      `the Glory must not be attributed to the Martyrs, got "${glory.label}"`);
  });

  it('INV-10: a Glory owned by the principal is unchanged', async () => {
    // The regression INV-9 would most plausibly cause. On 2026-10-04 the Glory
    // IS the principal's (Hierotheus), and must keep his full title.
    const r = await get('/api/service?date=2026-10-03');
    const lic = (r.json.blocks || []).filter(b => b.section === 'Lord, I Have Cried');
    const gi = lic.findIndex(b => b.type === 'doxology' && /^Glory to the Father/.test(b.text || ''));
    const glory = lic.slice(gi + 1).find(b => b.type === 'hymn');
    assert.ok(glory, 'precondition: a Glory hymn renders');
    assert.match(glory.label || '', /Hierotheus/, `expected the principal's title, got "${glory.label}"`);
  });

  // ── Feast-window slots (2026-12-13) ───────────────────────────────────────
  // On an Afterfeast / Forefeast / Leavetaking day the Menaion row is the
  // feast's commemoration and hosts the co-celebrated saint's hymns too. The
  // slot is single-subject, so INV-1's "mixed" rule never fired and the feast's
  // title printed over the saint's stichera and Glory. Anchored on hymn TEXT.

  /** Lord-I-Call hymns of a date, and the Glory hymn (first hymn after it). */
  async function licOf(date) {
    const r = await get(`/api/service?date=${date}`);
    const lic = (r.json.blocks || []).filter(b => b.section === 'Lord, I Have Cried');
    const gi = lic.findIndex(b => b.type === 'doxology' && /^Glory to the Father/.test(b.text || ''));
    return {
      stichera: lic.slice(0, gi === -1 ? lic.length : gi).filter(b => b.type === 'hymn'),
      glory: gi === -1 ? null : lic.slice(gi + 1).find(b => b.type === 'hymn'),
    };
  }

  it('INV-11: a feast-window slot names the saint on his own stichera', async () => {
    // 2026-01-12 eve (liturgical 1-13): Martyrs Hermylus and Stratonicus.
    const jan = await licOf('2026-01-12');
    const hermylus = jan.stichera.filter(b => /Hermylus/.test(b.text || ''));
    assert.ok(hermylus.length >= 2, 'precondition: the Hermylus stichera render');
    for (const b of hermylus) {
      assert.match(b.label || '', /Hermylus/, `expected Hermylus, got "${b.label}"`);
    }
    // 2026-08-20 eve (liturgical 8-21): the Apostle Thaddeus.
    const aug = await licOf('2026-08-20');
    const thaddeus = aug.stichera.filter(b => /Thaddeus/.test(b.text || ''));
    assert.equal(thaddeus.length, 3, 'precondition: the three Thaddeus stichera render');
    for (const b of thaddeus) {
      assert.match(b.label || '', /Thaddeus/, `expected Thaddeus, got "${b.label}"`);
      assert.doesNotMatch(b.label || '', /Afterfeast/);
    }
  });

  it('INV-12: a feast-window Glory with an explicit "(for X)" label names its saint', async () => {
    const { glory } = await licOf('2026-01-12');
    assert.ok(glory, 'precondition: a Glory hymn renders');
    assert.match(glory.text || '', /^Thou didst study the law of the Lord/,
      'precondition: the Glory is the Holy Fathers\' doxastikon');
    assert.match(glory.label || '', /Sinai and Raithu/, `got "${glory.label}"`);
  });

  it('INV-13: a feast-window Glory prints whose hymn it is — the feast\'s title or the saint', async () => {
    // These Glory rows carried the day's saint's bare descriptor by scrape
    // bleed until migration 2026-12-13-feast-window-glory-labels.sql. The
    // renderer must not let a bare descriptor win here (INV-15 holds that
    // rule as a unit case); the stored labels are now guarded by
    // hymn-label-hygiene.test.js. Anchored on TEXT.
    //
    // 2026-01-08 was first listed here as a FEAST doxastikon. Its text
    // commemorates "the martyr Polyeuctus": it is the saint's Glory, and now
    // names him.
    for (const [date, incipit, label] of [
      ['2026-09-16', /^Exalted today, the Tree of life/, /^Afterfeast of the Elevation of the Cross/],
      ['2026-12-29', /Glory to God in the highest/, /^Afterfeast of the Nativity of our Lord/],
      ['2026-01-08', /^The hosts of the angels today/, /Polyeuctus/],
      ['2026-08-11', /^We honou?r (thee|you), Maximus/, /Maximus/],
    ]) {
      const { glory } = await licOf(date);
      assert.ok(glory && incipit.test(glory.text || ''), `precondition: ${date} Glory is the expected hymn`);
      assert.match(glory.label || '', label, `${date}: got "${glory.label}"`);
    }
  });

  it('INV-14: a Leavetaking keeps its title over "(for the Feast…)" rows', async () => {
    // "Leavetaking" shares no word with "feast", so preferRowLabel alone would
    // print "(for the Feast, by John the Monk)" on every one of these.
    const { stichera, glory } = await licOf('2026-01-13');
    const menaion = [...stichera, glory].filter(b => b && b.source === 'menaion');
    assert.ok(menaion.length >= 3, 'precondition: the Leavetaking stichera render');
    for (const b of menaion) {
      assert.match(b.label || '', /^Leavetaking of the Theophany/, `got "${b.label}"`);
    }
  });

  it('INV-15: the feast-window helpers', () => {
    assert.ok(isFeastWindowTitle('Afterfeast of the Dormition of the Mother of God'));
    assert.ok(isFeastWindowTitle('Forefeast of the Theophany of our Lord'));
    assert.ok(isFeastWindowTitle('Leavetaking of the Transfiguration of our Lord'));
    assert.ok(!isFeastWindowTitle('Martyr Mamas of Caesarea in Cappadocia'));
    assert.ok(!isFeastWindowTitle('The Dormition of the Mother of God'));

    const AF = 'Afterfeast of the Theophany of our Lord and Savior Jesus Christ';
    const LT = 'Leavetaking of the Theophany of our Lord and Savior Jesus Christ';
    // A saint's descriptor wins on a numbered sticheron…
    assert.equal(preferRowLabelInFeastWindow('the venerable George', AF), 'the venerable George');
    // …but not at the Glory, where only the explicit form may.
    assert.equal(preferRowLabelInFeastWindow('the holy martyr', AF, { explicitOnly: true }), AF);
    assert.equal(preferRowLabelInFeastWindow('(for St. Gregory)', AF, { explicitOnly: true }), '(for St. Gregory)');
    // The feast's own rows keep the title, under any feast-window prefix.
    assert.equal(preferRowLabelInFeastWindow('(for the Feast, by John the Monk)', LT), LT);
    assert.equal(preferRowLabelInFeastWindow('the feast', LT), LT);
    // No label, or a label naming no subject, keeps the title.
    assert.equal(preferRowLabelInFeastWindow(null, AF), AF);
    assert.equal(preferRowLabelInFeastWindow('Glory', AF), AF);
  });
});
