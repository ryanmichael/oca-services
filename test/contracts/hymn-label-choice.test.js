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
  formatRowLabel, printedLabel,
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
    // 2026-11-21 (Great Vespers for 11-22): the slot mixes the Afterfeast of
    // the Entry's stichera (rows labelled "the feast") with the Apostle
    // Philemon's ("the holy apostle"). The Afterfeast's must keep its NAME — a
    // bare descriptor is correct but strictly less informative, and handing it
    // to the principal's own hymns is the downgrade this rule exists to avoid.
    //
    // Re-pointed 2026-11-29 from 10-16 (Hosea + "the venerable martyr"): that
    // mixed slot only existed because Friday evening was wrongly built as
    // Great Vespers, which took six Menaion stichera. As Daily Vespers it sings
    // 3 Octoechos + 3 of the principal — the shape St John's packets show.
    // Re-pointed 2026-12-17 from 07-21 (Mary Magdalene + "the hieromartyr")
    // for the same kind of reason: her three stichera were stored as ONE row
    // (8855), so her "3" was one hymn and Phocas filled the other two verses.
    // Split, the weekday sings 3 Octoechos + her 3, and no slot is mixed.
    const { json } = await get(`/api/service?date=2026-11-21&translation=${TYLER}`);
    const hs = hymnsIn(json.blocks, /Lord, I/);
    const labels = hs.map(b => b.label || '');
    assert.ok(labels.some(l => /Afterfeast of the Entry/.test(l)),
      `expected the Afterfeast's own hymns to keep its name; got: ${labels.join(' | ')}`);
    assert.ok(!labels.some(l => /^the feast$/i.test(l.trim())),
      `the principal's own rows ("the feast") must not print their bare descriptor; got: ${labels.join(' | ')}`);
    assert.ok(labels.some(l => /^the holy apostle$/i.test(l.trim())),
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

  // ── Printed form of a winning row label (2026-12-13) ──────────────────────
  // The rule above decides WHICH label prints; these decide how a row's own
  // label looks when it wins. The stored label is the scrape's header line
  // verbatim, melody incipit, genre word and composer included.

  it('INV-16: formatRowLabel prints the subject only, and leaves non-residue labels alone', () => {
    const cases = [
      // the five forms that printed raw in 2026–2027
      ['(for St. Gregory)(O venerable father)', 'For St. Gregory'],
      ['Idiomela(for the Founding)', 'For the Founding'],
      ['Idiomela (for the Feast, by Cosmas the Monk)', 'For the Feast'],
      ['(for St. Nicetas, by Theophanes)', 'For St. Nicetas'],
      ['(from the Menaion, for St. Eudocimus)', 'For St. Eudocimus'],
      ['(for the Apostles)(Thou hast given a sign)', 'For the Apostles'],
      // spacing, genre word after, rubric tail, unparenthesised, "to"
      ['(for the Forefeast) (On the third day)', 'For the Forefeast'],
      ['(for the Feast, by Patriarch Germanus) Idiomela', 'For the Feast'],
      ['(for the Martyrs, in the Tone of the week)', 'For the Martyrs'],
      ['For St. Eustathius (by Ephraim of Kayres)', 'For St. Eustathius'],
      ['from the Triodion, by Joseph', 'From the Triodion'],
      ['(to the Apostles, by Joseph) (When Thou didst appear)', 'To the Apostles'],
      // a book alone is the subject; a book plus a subject names the subject
      ['(from the Lenten Triodion) (The Paradise in Eden)', 'From the Lenten Triodion'],
      ['(from the Pentecostarion, for the Samaritan Woman)', 'For the Samaritan Woman'],
      ['(from the Octoechos; Prosomia of the Cross)', 'From the Octoechos'],
      // the one truncated label has no closing parenthesis
      ['(from the 2nd Canon of Pentecost, by John of', 'From the 2nd Canon of Pentecost'],
    ];
    for (const [raw, want] of cases) assert.equal(formatRowLabel(raw), want, raw);

    // Unchanged: bare descriptors and plain names already read right…
    for (const keep of ['the holy martyr Agathonicus', 'the venerable one', 'the holy martyrs',
      'St. Hilarion', 'Saint George', 'Theotokion', 'Glory']) {
      assert.equal(formatRowLabel(keep), keep, keep);
    }
    // …and a label that names no subject is not dressed up as a title.
    for (const keep of ['(With what crowns)', '(by Byzantius)', 'Automelon', '(St. Gregory)']) {
      assert.equal(formatRowLabel(keep), keep, keep);
    }
    assert.equal(formatRowLabel(null), null);
    assert.equal(formatRowLabel(undefined), undefined);
  });

  it('INV-17: printedLabel formats a winning row label and never a slot title', () => {
    const SLOT = 'Great Martyr Marina (Margaret) of Antioch';
    const ROW = '(for St. Gregory)(O venerable father)';
    assert.equal(printedLabel(ROW, ROW, SLOT), 'For St. Gregory', 'the row won');
    assert.equal(printedLabel(SLOT, ROW, SLOT), SLOT, 'the slot won: verbatim, parentheses and all');
    assert.equal(printedLabel(ROW, ROW, ROW), ROW, 'a slot titled with the raw string is still a slot title');
    assert.equal(printedLabel(ROW, ROW, null), 'For St. Gregory', 'no slot title: the row label printed');
    assert.equal(printedLabel(null, null, null), null);
  });

  /** Lord I Call + Aposticha hymn blocks of one rendered eve. */
  async function vespersHymns(date, query = '') {
    const r = await get(`/api/service?date=${date}${query}`);
    return (r.json.blocks || []).filter(b => b.type === 'hymn' && /Lord, I|Aposticha/.test(b.section || ''));
  }

  it('INV-18: 2026-01-09 eve — St Gregory of Nyssa\'s stichera and Glories print "For St. Gregory"', async () => {
    // Stored: "(for St. Gregory)(O venerable father)" ×3 and "(for St. Gregory)"
    // ×2. Anchored on TEXT: the three "O righteous father … Gregory" stichera,
    // the LIC Glory "O Gregory of Nyssa" and the Aposticha Glory
    // "O God-revealing Gregory" (Tyler sings the Raphaela text, without the "O").
    for (const q of ['', `&translation=${TYLER}&parish=${TYLER}`]) {
      const hs = await vespersHymns('2026-01-09', q);
      const greg = hs.filter(b => /^(?:O )?[Rr]ighteous [Ff]ather,[^:]*Gregory|^(?:O )?Gregory of Nyssa|^(?:O )?God-revealing Gregory/.test(b.text || ''));
      assert.equal(greg.length, 5, `precondition${q && ' (Tyler)'}: Gregory's 3 stichera + 2 Glories render`);
      for (const b of greg) assert.equal(b.label, 'For St. Gregory', `${b.id}${q && ' (Tyler)'}: "${b.label}"`);
      // The Octoechos rows around them keep their slot title.
      const oct = hs.filter(b => b.source === 'octoechos' && /^Putting on the shield of faith/.test(b.text || ''));
      assert.ok(oct.length === 1 && oct[0].label === 'Octoechos', 'Octoechos slot title unchanged');
    }
  });

  it('INV-19: 2027-09-12 eve — the Founding\'s idiomela and both Glories print "For the Founding"', async () => {
    // Stored: "Idiomela(for the Founding)" ×3, "(for the Founding, by John the
    // Monk)" at the LIC Glory, "(for the Founding, by Anatolius)" at the
    // Aposticha Glory — genre word and composer both go.
    const hs = await vespersHymns('2027-09-12');
    const founding = hs.filter(b => /^Dedication is to be honored|^Be dedicated anew|^O Christ, the pre-eternal Word, Thou hast set up Thy Church|^Celebrating the memory of the dedication|^We glorify Thee, O Lord, as we celebrate the dedication/.test(b.text || ''));
    assert.equal(founding.length, 5, 'precondition: 3 idiomela + 2 Glories of the Founding render');
    for (const b of founding) assert.equal(b.label, 'For the Founding', `${b.id}: "${b.label}"`);
    // The Aposticha "Now and ever" names the Forefeast through the narrow rule.
    const now = hs.find(b => /^The Cross of the Giver of life, a divine treasure/.test(b.text || ''));
    assert.ok(now, 'precondition: the Forefeast sticheron at "Now and ever"');
    assert.equal(now.label, 'For the Forefeast');
  });

  it('INV-20: a slot title is never reformatted, even one the formatter would rewrite', async () => {
    // 2026-09-14 eve: the Nicetas Glory "(for St. Nicetas, by Theophanes)" is a
    // ROW label that wins, and loses its composer.
    const sep = await vespersHymns('2026-09-14');
    const nicetas = sep.find(b => /^O light-giver of the martyrs, Nicetas/.test(b.text || ''));
    assert.ok(nicetas, 'precondition: Nicetas\' LIC Glory renders');
    assert.equal(nicetas.label, 'For St. Nicetas');

    // 2026-03-06 eve: the Octoechos martyrika's SLOT title is
    // "For the Martyrs (in the Tone of the week)". formatRowLabel would make it
    // "For the Martyrs" — so this fails if the formatter is applied to the
    // plain slot-title branch (falsified 2026-12-13); a title without
    // "for"/"from" could not show that. A slot title that wins THROUGH
    // printedLabel is guarded by INV-17: over 2026–2027 the only rendered one
    // the formatter would change is Tyler's 9-30 "(for St. Romanus)", a raw
    // row label copied upstream into the slot, which is not worth pinning.
    const SLOT = 'For the Martyrs (in the Tone of the week)';
    assert.notEqual(formatRowLabel(SLOT), SLOT, 'precondition: the formatter would rewrite this title');
    const mar = await vespersHymns('2026-03-06');
    const martyrika = mar.filter(b => b.source === 'octoechos' &&
      /^The passion-bearers quenched the fire|^Putting on the shield of faith/.test(b.text || ''));
    assert.equal(martyrika.length, 2, 'precondition: the two Octoechos martyrika render');
    for (const b of martyrika) assert.equal(b.label, SLOT, `${b.id}: "${b.label}"`);

    // 2026-08-05 eve: a slot title with its own parenthesis prints verbatim.
    const aug = await vespersHymns('2026-08-05');
    const TITLE = 'The Holy Transfiguration of our Lord God and Savior Jesus Christ (the Second “Feast of the Savior” in August)';
    const men = aug.filter(b => b.source === 'menaion');
    assert.ok(men.length >= 8, 'precondition: the Transfiguration stichera render');
    for (const b of men) assert.equal(b.label, TITLE, `${b.id}: "${b.label}"`);
  });
});
