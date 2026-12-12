/**
 * Feature contract: Vespers Assembly
 * Spec: features/vespers-assembly.md
 *
 * One test per INV-* invariant. These are the contract every Vespers
 * response must satisfy — date-shift, civil-eve key mapping, Glory/Now
 * splits, Theotokion tones, Triodion-vs-Menaion ownership. The four
 * structural bugs fixed under commits aef1f6f / a3b0e8c / 3156bb0 /
 * 8139b3f / 4a68d1f all passed `npm test`; these tests close that gap.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3094); // distinct from sunday-kontakia (3096), confess-first (3097), patron (3098), smoke (3099), dev (3000)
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

function blocksIn(blocks, section) {
  return blocks.filter(b => b.section === section);
}

function hasDoxology(blocks, regex) {
  return blocks.some(b => b.type === 'doxology' && regex.test(b.text || ''));
}

function findHymnByLabel(blocks, labelRe) {
  return blocks.find(b => b.type === 'hymn' && labelRe.test(b.label || ''));
}

// ── Contract tests ────────────────────────────────────────────────────────

describe('Feature contract: Vespers Assembly', () => {

  // INV-1 — Vespers date-shift.
  it('INV-1: API ?date=X serves Vespers for the next liturgical day (date-shift)', async () => {
    const { json } = await get('/api/service?date=2026-06-17');
    assert.equal(json.date, '2026-06-17', 'response.date is the civil-eve date');
    assert.equal(json.vespersDate, '2026-06-18',
      'response.vespersDate is the next liturgical day (the calendar entry consulted)');
  });

  // INV-2 — Weekday evening prokeimenon by civil-eve, not liturgical day.
  it('INV-2: weekday prokeimenon is keyed by civil-eve day (VESPERS_SUNG_EVE), not liturgical', async () => {
    // Wed civil eve (Jun 17) → Thursday liturgical → Wednesday-eve prokeimenon:
    // Tone 5 "Save me, O God" (Ps 53). Bug shape was rendering Thursday-eve
    // ("My help comes from the Lord" Tone 6) instead.
    const { json } = await get('/api/service?date=2026-06-17');
    const prok = blocksIn(json.blocks, 'Evening Prokeimenon');
    const refrain = prok.find(b => b.type === 'hymn');
    assert.ok(refrain, 'Evening Prokeimenon section must include a hymn block (refrain)');
    assert.equal(refrain.tone, 5, `Wednesday-eve prokeimenon must be Tone 5; got ${refrain.tone}`);
    assert.match(refrain.text || '', /save me, o god/i,
      'Wednesday-eve prokeimenon refrain must be "Save me, O God…" (Ps 53)');
  });

  // INV-3 — Weekday LIC: separate Glory + Theotokion, not collapsed.
  it('INV-3: weekday LIC with Menaion Glory renders separate Glory + Now + Theotokion (not collapsed)', async () => {
    // Jun 17, Leontius of Tripoli — simple-rank weekday saint with a doxastichon.
    const { json } = await get('/api/service?date=2026-06-17');
    const lic = blocksIn(json.blocks, 'Lord, I Have Cried');

    // Separate "Glory" (not the combined "Glory ... now and ever").
    const hasSeparateGlory = hasDoxology(lic, /^Glory to the Father, and to the Son, and to the Holy Spirit\.$/);
    assert.ok(hasSeparateGlory, 'LIC must contain a separate "Glory" doxology (not collapsed Glory+Now)');

    // Separate "Now and ever".
    const hasSeparateNow = hasDoxology(lic, /^Now and ever and unto ages of ages\. Amen\.$/);
    assert.ok(hasSeparateNow, 'LIC must contain a separate "Now and ever" doxology');

    // A Theotokion hymn must follow.
    const theotokion = findHymnByLabel(lic, /theotokion/i);
    assert.ok(theotokion, 'LIC must contain a hymn labeled "Theotokion" after the Now-and-ever doxology');
  });

  // INV-4 — Weekday Aposticha Theotokion in tone of Glory.
  it('INV-4: weekday Aposticha Theotokion tone matches the Menaion Glory tone', async () => {
    // Jun 17: Leontius doxastichon is Tone 4. Theotokion must also be Tone 4.
    // Bug shape: Theotokion was Tone 1 (week tone) instead.
    const { json } = await get('/api/service?date=2026-06-17');
    const apost = blocksIn(json.blocks, 'Aposticha');

    // Find Glory hymn (post-Glory-doxology) and Theotokion hymn.
    const gloryIdx = apost.findIndex(b =>
      b.type === 'doxology' &&
      /^Glory to the Father/i.test(b.text || '') &&
      !/now and ever/i.test(b.text || '')
    );
    assert.ok(gloryIdx >= 0, 'Aposticha must have a separate Glory doxology');
    const gloryHymn = apost.slice(gloryIdx + 1).find(b => b.type === 'hymn');
    const theotokion = apost.slice(gloryIdx + 1).find(b =>
      b.type === 'hymn' && /theotokion/i.test(b.label || '')
    );
    assert.ok(gloryHymn,  'Aposticha must have a Glory hymn (Menaion doxastichon)');
    assert.ok(theotokion, 'Aposticha must have a Theotokion hymn at Now-and-ever');
    assert.equal(theotokion.tone, gloryHymn.tone,
      `Theotokion tone (${theotokion.tone}) must match Glory tone (${gloryHymn.tone})`);
  });

  // INV-5 — Weekday Troparia: leading saint troparion + trailing Theotokion.
  it('INV-5: weekday Troparia leads with saint troparion (no leading Glory) + ends with Theotokion in troparion tone', async () => {
    // Jun 17: Leontius troparion T4. Bug shape was [Glory] → [troparion] → end
    // (leading Glory, no trailing Theotokion).
    const { json } = await get('/api/service?date=2026-06-17');
    const trop = blocksIn(json.blocks, 'Troparia');

    // First contentful block must be a hymn, not a doxology.
    const first = trop.find(b => b.type === 'hymn' || b.type === 'doxology' || b.type === 'rubric');
    assert.ok(first, 'Troparia section must contain content');
    assert.equal(first.type, 'hymn',
      `Troparia must lead with a hymn (saint troparion), not a ${first.type}`);

    // Trailing "Glory… now and ever" + Theotokion present. One troparion, so
    // nothing is sung at the Glory and the two are said as one verse (bare
    // "Now and ever" was the 2026-12-09 defect; troparia-glory-before-now).
    const hasNow = hasDoxology(trop, /^Glory to the Father.*now and ever/is);
    assert.ok(hasNow, 'Troparia must contain a trailing "Glory… now and ever" doxology');

    const theotokion = findHymnByLabel(trop, /theotokion/i);
    assert.ok(theotokion, 'Troparia must end with a Theotokion hymn');

    // Theotokion tone matches the saint's troparion tone.
    assert.equal(theotokion.tone, first.tone,
      `Troparia Theotokion tone (${theotokion.tone}) must match leading troparion tone (${first.tone})`);
  });

  // INV-6 — Vigil-rank: troparion sung thrice, no Theotokion.
  it('INV-6: vigil-rank feast Troparia is sung thrice with NO trailing Theotokion', async () => {
    // Jan 29 = Thu eve → Jan 30 Three Hierarchs (vigil rank).
    const { json } = await get('/api/service?date=2026-01-29');
    assert.equal(json.serviceType, 'all-night-vigil');
    const trop = blocksIn(json.blocks, 'Troparia');

    // Must start with the "sung thrice" rubric.
    const rubric = trop.find(b => b.type === 'rubric');
    assert.ok(rubric, 'Vigil-rank Troparia must include a rubric block');
    assert.match(rubric.text || '', /sung thrice/i,
      'Vigil-rank Troparia rubric must say "sung thrice"');

    // Exactly three hymns, all the same troparion.
    const hymns = trop.filter(b => b.type === 'hymn');
    assert.equal(hymns.length, 3, `Expected 3 hymn blocks (sung thrice); got ${hymns.length}`);
    assert.equal(hymns[0].text, hymns[1].text);
    assert.equal(hymns[1].text, hymns[2].text);

    // No Theotokion hymn — repeatThrice filters position:'now' slots.
    const theotokion = findHymnByLabel(trop, /theotokion/i);
    assert.equal(theotokion, undefined,
      'Vigil-rank Troparia must NOT have a trailing Theotokion (repeatThrice drops position:now)');
  });

  // INV-7 — Lenten Saturday: Triodion wins, no duplicate Glory.
  it('INV-8: multi-saint Sunday — principal aposticha doxastikon is sung at the Glory (not a bare resurrectional Theotokion)', async () => {
    // 2026-07-25 civil eve → 7-26 St. Jacob Netsvetov (Sunday, Tone 7). July 26
    // carries several commemorations with their own LIC stichera, so the
    // multi-saint combiner runs. Regression guard (surfaced 2026-07-25): that
    // combiner dropped the Aposticha entirely, collapsing the Glory to a bare
    // resurrectional Theotokion. St. Jacob's doxastikon ("O Father Jacob…",
    // Tone 2) must be sung at the Aposticha Glory, followed by its Theotokion.
    const { json } = await get('/api/service?date=2026-07-25');
    const apost = blocksIn(json.blocks, 'Aposticha');

    const gloryIdx = apost.findIndex(b =>
      b.type === 'doxology' &&
      /^Glory to the Father/i.test(b.text || '') &&
      !/now and ever/i.test(b.text || '')
    );
    assert.ok(gloryIdx >= 0, 'Aposticha must have a separate Glory doxology');
    const gloryHymn = apost.slice(gloryIdx + 1).find(b => b.type === 'hymn');
    assert.ok(gloryHymn, 'Aposticha must have a Glory hymn after the Glory doxology');
    assert.match(gloryHymn.text || '', /O Father Jacob/,
      `Aposticha Glory must be St. Jacob's doxastikon, got: ${(gloryHymn.text || '').slice(0, 50)}`);
    assert.equal(gloryHymn.source, 'menaion',
      `Aposticha Glory must be menaion-sourced, got source=${gloryHymn.source}`);

    const theotokion = apost.slice(gloryIdx + 1).find(b =>
      b.type === 'hymn' && /theotokion/i.test(b.label || '')
    );
    assert.ok(theotokion, 'Aposticha must retain a Theotokion at Now-and-ever');
    assert.equal(theotokion.tone, gloryHymn.tone,
      `Aposticha Theotokion tone (${theotokion.tone}) must match the doxastikon tone (${gloryHymn.tone})`);
  });

  it('INV-7: Lenten Saturday with Triodion Glory renders exactly one Glory block (Menaion injection skips)', async () => {
    // Feb 27 = St Theodore Saturday Vespers (sung Fri eve). Triodion ships
    // Theodore troparion at position:'glory' in the spec. Bug shape was the
    // Menaion injection splicing a second position:'glory' on top, producing
    // two consecutive Glory blocks with duplicated id `troparion-glory`.
    const { json } = await get('/api/service?date=2026-02-27');
    const trop = blocksIn(json.blocks, 'Troparia');

    // Exactly one separate "Glory" doxology.
    const glories = trop.filter(b =>
      b.type === 'doxology' &&
      /^Glory to the Father, and to the Son, and to the Holy Spirit\.$/.test(b.text || '')
    );
    assert.equal(glories.length, 1,
      `Lenten Saturday Troparia must have exactly one Glory doxology; got ${glories.length}`);

    // No duplicate ids.
    const ids = trop.map(b => b.id);
    const dups = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.deepEqual(dups, [],
      `Lenten Saturday Troparia must have no duplicate block ids; dup ids: ${dups.join(', ')}`);
  });

  // INV-10 — Friday evening is a weekday Daily Vespers, not Sunday Great Vespers.
  //
  // The liturgical-SATURDAY entry (Vespers sung Friday evening) used to be
  // built by the Sunday Great Vespers generator, a leftover from before the
  // date-shift. Every ordinary Friday evening — ordinary time, pre-Lent and the
  // Pentecostarion — rendered resurrectional stichera, the Entrance, "Blessed
  // is the man", "The Lord is King" Tone 6, Psalm 92 aposticha verses and the
  // "Who rose from the dead" dismissal. Found 2026-11-29; it passed every
  // existing check because each block was well-formed and correctly labelled.
  //
  // Asserted by POSITION: the block at each id, compared with the source text
  // that belongs there. Falsified 2026-11-29 by restoring the old Saturday
  // dispatch in calendar/entry.js — every assertion below fails.
  const octoechos  = require(path.join(__dirname, '..', '..', 'variable-sources', 'octoechos.json'));
  const prokeimena = require(path.join(__dirname, '..', '..', 'variable-sources', 'prokeimena.json'));
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const FRIDAY_EVENINGS = {
    '2026-11-27': 'ordinaryTime',
    '2026-02-06': 'preLenten',
    '2026-05-08': 'pentecostarion',
  };

  it('INV-10: Friday evening renders Daily Vespers on the Friday-evening Octoechos', async () => {
    for (const [date, season] of Object.entries(FRIDAY_EVENINGS)) {
      const { json } = await get(`/api/service?date=${date}`);
      const at = id => json.blocks.find(b => b.id === id);
      const tag = `${date} (${season})`;

      assert.equal(json.season, season, `precondition: ${tag} season`);
      assert.equal(json.serviceType, 'dailyVespers', `${tag}: serviceType`);
      assert.ok(!json.blocks.some(b => b.section === 'The Entrance'), `${tag}: no Entrance at Daily Vespers`);

      // Lord, I Call: the first three stichera are the Friday-evening Octoechos
      // (martyrs / departed), in order — not the Saturday-evening resurrectional.
      const friLic = octoechos[`tone${json.tone}`].friday.vespers.lordICall.hymns;
      ['lic-hymn-v6', 'lic-hymn-v5', 'lic-hymn-v4'].forEach((id, i) => {
        assert.equal(norm(at(id)?.text), norm(friLic[i].text),
          `${tag}: ${id} must be Friday-evening Octoechos sticheron ${i + 1}`);
      });

      // Prokeimenon: Friday evening's, Tone 7.
      assert.match(at('prok-announce')?.text || '', /Tone 7\b/, `${tag}: prokeimenon tone`);
      assert.equal(at('prok-refrain')?.text, prokeimena.weekday.friday.refrain, `${tag}: prokeimenon refrain`);

      // Kathisma 18 read — not the "Blessed is the man" antiphon.
      assert.ok(at('k18-rubric'), `${tag}: Kathisma 18 is appointed`);
      assert.ok(!blocksIn(json.blocks, 'Kathisma').some(b => /^Blessed is the man/i.test(b.text || '')),
        `${tag}: "Blessed is the man" belongs to Saturday evening`);

      // Aposticha verses: Ps 122, not Ps 92.
      assert.match(at('apost-verse-1')?.text || '', /To Thee I lift up mine eyes/, `${tag}: aposticha verse 1`);

      // Weekday dismissal, not the resurrectional one.
      assert.doesNotMatch(at('dis-proper')?.text || '', /rose from the dead/i, `${tag}: dismissal`);
    }
  });

  // INV-11 — the Saturday stichera split still fires where it belongs.
  //
  // INV-10's fix re-keyed `isSaturdayInjection` (server-lib/assemble/for-date.js)
  // from the day of the week to the shape of the leading Octoechos slot. The
  // Lenten Soul Saturday leads with `.saturday.vespers.lordICall.martyrs`, not
  // `.resurrectional`; a first draft of that gate matched only the latter and
  // the 03-06 service silently lost both "For the Martyrs" stichera.
  it('INV-11: Lenten Soul Saturday keeps its Octoechos martyrs stichera at Lord, I Call', async () => {
    const { json } = await get('/api/service?date=2026-03-06');
    const at = id => json.blocks.find(b => b.id === id);
    assert.equal(json.season, 'greatLent', 'precondition: 03-06 is in Lent');
    for (const id of ['lic-hymn-v6', 'lic-hymn-v5']) {
      assert.match(at(id)?.label || '', /For the Martyrs/, `03-06 ${id} must be an Octoechos martyrs sticheron`);
    }
  });

  // INV-12 — great evening prokeimena sound on the EVENING of the feast.
  //
  // prokeimena.json `great.*._note`: "Sung on the evenings of 14 September,
  // 6 January, Holy Ascension, and 6 August" / "25 December and Thomas
  // Sunday". The API date is the civil evening, so the feast's evening is the
  // API date of the feast itself (content from feast+1). Until 2026-11-29
  // nothing routed 1-06 / 8-06 / 9-14 / 12-25, and Thomas Sunday and the
  // Ascension carried theirs on the feast's own calendar entry — i.e. at the
  // eve's vigil (04-18, 05-20) — while the feast evening got the daily one.
  // Fixed in calendar/entry.js attachGreatEveningProkeimenon. Falsified
  // 2026-11-29: reverting entry.js + pentecostarion.js to the old code fails
  // every FEAST_EVENINGS date and the 04-18 / 05-20 vigils; dropping the
  // hook's `dow !== 'sunday'` guard (the Saturday exception) fails 2029-01-06
  // and 2027-12-25.
  const FEAST_EVENINGS = {
    '2026-01-06': 'ourGodIsInHeaven',   // Theophany
    '2026-04-19': 'whoIsSoGreat',       // Thomas Sunday
    '2026-05-21': 'ourGodIsInHeaven',   // Ascension
    '2026-08-06': 'ourGodIsInHeaven',   // Transfiguration
    '2026-09-14': 'ourGodIsInHeaven',   // Elevation of the Cross
    '2026-12-25': 'whoIsSoGreat',       // Nativity
    '2029-01-05': 'ourGodIsInHeaven',   // Theophany on a SATURDAY: sung the previous evening
  };
  // The eve's vigil keeps its ordinary prokeimenon; so does a Saturday
  // evening, which belongs to the Sunday.
  const VIGIL_EVES = {
    '2026-04-18': prokeimena.weekday.saturdayGreatVespers,  // Thomas Sunday vigil
    '2026-05-20': prokeimena.weekday.wednesday,             // Ascension vigil
    '2029-01-06': prokeimena.weekday.saturdayGreatVespers,  // Theophany (Sat) evening
    '2027-12-25': prokeimena.weekday.saturdayGreatVespers,  // Nativity on a Saturday
  };

  it('INV-12: great evening prokeimena render on the feast\'s own evening, not its eve', async () => {
    for (const [date, key] of Object.entries(FEAST_EVENINGS)) {
      const { json } = await get(`/api/service?date=${date}`);
      const at = id => json.blocks.find(b => b.id === id);
      assert.match(at('prok-announce')?.text || '', /^The great prokeimenon in Tone 7\./,
        `${date}: prok-announce must announce the great prokeimenon`);
      assert.equal(at('prok-refrain')?.text, prokeimena.great[key].refrain, `${date}: prok-refrain must be great.${key}`);
      assert.equal(at('prok-refrain-final')?.text, prokeimena.great[key].refrain, `${date}: great prokeimenon closes with the refrain`);
    }
    for (const [date, prok] of Object.entries(VIGIL_EVES)) {
      const { json } = await get(`/api/service?date=${date}`);
      const at = id => json.blocks.find(b => b.id === id);
      assert.doesNotMatch(at('prok-announce')?.text || '', /great/i, `${date}: no great prokeimenon`);
      assert.equal(at('prok-refrain')?.text, prok.refrain, `${date}: ordinary prokeimenon of the evening`);
    }
  });
});
