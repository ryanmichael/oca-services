'use strict';

/**
 * Contract (GL-062): the Antiochian Sunday Divine Liturgy's structure rules,
 * asserted by POSITION on the `antiochian` render, with the OCA base of the
 * same date as the control that shows each probe can fail.
 *
 * Rules (projects/antiochian-liturgy/RESEARCH-parity.md, 49/49 Guide Sundays
 * of 2026; confirmed for the Archdiocese default by the GL-033 ruling of
 * 2026-12-21):
 *   INV-1  No Beatitudes. Not one Beatitude verse anywhere in the Liturgy, on
 *          an ordinary Sunday with or without a propers file, on a ranked
 *          saint's Sunday, on a Theotokos feast and in the Pentecostarion.
 *   INV-2  Antiphons are refrains only: the First and Second Antiphons carry
 *          no psalm verse, only their refrains (and the Glory and the
 *          Only-begotten Son); the Third Antiphon is ONE hymn, the
 *          resurrectional troparion of the tone, the same hymn the Troparia
 *          open with. With a file it is the file's own words; without one the
 *          base's (rubric antiphons.sundayRefrainsOnly).
 *   INV-3  Exactly ONE kontakion, after the troparia, directly before the
 *          litany that leads to the Trisagion. The base's resurrectional
 *          kontakion is gone.
 *   INV-4  Troparia in order: Resurrection, feast or season, the day's saint,
 *          then the parish patron. While no parish names one the patron
 *          slot is REMOVED (GL-065, ruling 2026-12-21): no patron block at
 *          all, the saint's apolytikion closes the Troparia and the next
 *          block opens the Kontakia. On a Theotokos feast ("Do NOT sing")
 *          there is no slot either.
 *   INV-5  One Epistle and one Gospel. On a ranked saint's Sunday where the
 *          OCA reads two Epistles: the file's (saint's) prokeimenon and
 *          Epistle, then the Alleluia, then the file's (Sunday) Gospel.
 *
 * The propers files are made the way the real ones are: a synthetic Guide
 * RTF (every word made up, test/fixtures/antiochian/read-files.js builders)
 * run through scripts/antiochian-convert.js, written to a private store in a
 * temp dir, applied by /api/liturgy. Nothing here reads local-sources/.
 *
 * FALSIFIED (2026-12-21), each restored after:
 *   - the knob taken out of the antiochian rubrics (now rubrics/antiphons.json,
 *     GL-147): INV-1 and INV-2 fail
 *     (the plain Sunday sings the Typika psalms and the Beatitudes).
 *   - liturgy-from-orthocal.js not marking the resurrectional troparion: the
 *     knob falls back to the Beatitudes; INV-1 and INV-2 fail.
 *   - the converter not writing the ordinary Sunday's Third Antiphon: INV-2
 *     fails (the Third Antiphon is the OCA wording of the troparion).
 *   - the converter keeping the base kontakia beside its own: INV-3 fails.
 *   - the converter putting the patron slot before the troparia: INV-4 fails.
 *   (2026-12-22, after GL-065 removes the slot when no patron is named:)
 *   - the converter emitting the saint's apolytikion before the season's:
 *     INV-4 fails ("troparia order").
 *   - jurisdiction-patron.js keeping the empty slot when no parish names a
 *     patron: INV-4 fails ("a patron block in a render with no patron").
 *   - the converter keeping the base's second Epistle: INV-5 fails.
 *   - applyJurisdictionPropers appending a section's new blocks at the end
 *     of the service instead of in its place: INV-1, 2, 3 and 5 fail.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const { toPropers } = require('../../scripts/antiochian-convert');
const {
  doc, TITLE, C, SMALL, H, P, LI, READINGS, DISMISSAL, COPYRIGHT, greatFeast,
} = require('../fixtures/antiochian/read-files');
const FIXED = require(path.join(ROOT, 'fixed-texts', 'liturgy-fixed.json'));

const PORT  = offsetPort(3062); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl062-propers-'));

// Sundays of 2027 (a year no demo file covers).
const ORD       = '2027-01-24';  // ordinary Sunday: OCA has 3 kontakia, Typika + Beatitudes
const SAINT     = '2027-01-17';  // St Anthony: OCA reads TWO Epistles
const PLAIN     = '2027-01-31';  // ordinary Sunday, no file: the knob alone
const DORMITION = '2027-08-15';  // Theotokos feast on a Sunday: patron "Do NOT"
const PASCHAL   = '2027-05-16';  // Pentecostarion Sunday: OCA Paschal antiphons + Beatitudes

const S = (s) => `GL062 SYNTHETIC ${s}`;

/** A Guide READ file for an ordinary (or a saint's) Sunday: no antiphons,
 *  three apolytikia, the patron rubric, one kontakion, one Epistle, one Gospel. */
const sundayRtf = (tag) => doc(
  TITLE('Divine Liturgy Variables on Sunday'), C('Tone 1 / Eothinon 1'), C('Synthetic Sunday'),
  SMALL('Synthetic commemoration'),
  H('RESURRECTIONAL APOLYTIKION IN TONE ONE'), P(S(`${tag} resurrectional apolytikion`)),
  H('APOLYTIKION OF THE SYNTHETIC SEASON IN TONE FOUR'), P(S(`${tag} season apolytikion`)),
  H('APOLYTIKION OF ST. NOBODY IN TONE EIGHT'), P(S(`${tag} saint apolytikion`)),
  LI('Now sing the synthetic hymn of the patron of this place.'),
  H('KONTAKION OF THE SYNTHETIC SEASON IN TONE TWO'), P(S(`${tag} kontakion`)),
  ...READINGS(), ...DISMISSAL, ...COPYRIGHT);

const FILES = {
  [ORD]:       toPropers(sundayRtf('ord'), 'Jan 24 2027 READ.rtf'),
  [SAINT]:     toPropers(sundayRtf('saint'), 'Jan 17 2027 READ.rtf'),
  [DORMITION]: toPropers(greatFeast(), 'Aug 15 2027 READ.rtf'),
  [PASCHAL]:   toPropers(greatFeast(), 'May 16 2027 READ.rtf'),
};

let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json });
      });
    }).on('error', reject);
  });
}

const cache = new Map();
async function liturgy(date, translation = null) {
  const key = `${date}|${translation}`;
  if (!cache.has(key)) {
    const r = await get(`/api/liturgy?date=${date}${translation ? `&translation=${translation}` : ''}`);
    assert.equal(r.status, 200, `/api/liturgy ${key}: ${r.status}`);
    cache.set(key, r.json);
  }
  return cache.get(key);
}
const ant = (date) => liturgy(date, JUR);
const oca = (date) => liturgy(date);

const inSection = (bs, name) => bs.filter(b => b.section === name);
const firstAt   = (bs, name) => bs.findIndex(b => b.section === name);
const lastAt    = (bs, name) => bs.map(b => b.section).lastIndexOf(name);
const hymns     = (bs, name) => inSection(bs, name).filter(b => b.type === 'hymn');

/** The antiphons in service order: each section between the Great Litany and
 *  the Little Entrance, as [section, [block types]]. */
function antiphonRun(bs) {
  const from = lastAt(bs, 'Great Litany') + 1, to = firstAt(bs, 'Little Entrance');
  assert.ok(from > 0 && to > from, 'no Great Litany .. Little Entrance span');
  const out = [];
  for (const b of bs.slice(from, to)) {
    if (!out.length || out[out.length - 1][0] !== b.section) out.push([b.section, []]);
    out[out.length - 1][1].push(b.type);
  }
  return out;
}

// "In Thy Kingdom…" and the ten Beatitudes; not the Glory / Now and ever
// stichoi after them, which every service sings elsewhere.
const BEATITUDE_VERSES = FIXED.beatitudes.verses.slice(0, 11);
const isBeatitudeVerse = (b) => BEATITUDE_VERSES.includes(b.text);

before(async () => {
  const dir = path.join(STORE, JUR, 'liturgy');
  fs.mkdirSync(dir, { recursive: true });
  for (const [date, file] of Object.entries(FILES)) {
    assert.equal(file.date, date, 'the converter takes the date from the file name');
    fs.writeFileSync(path.join(dir, `${date}.json`), JSON.stringify(file));
  }
  serverProcess = spawn('node', ['server.js'], {
    cwd: ROOT, stdio: 'pipe',
    env: { ...process.env, PORT: String(PORT), JURISDICTION_PROPERS_DIR: STORE, JURISDICTION_PUBLIC: JUR },
  });
  const start = Date.now();
  while (Date.now() - start < 30000) {
    try { if ((await get('/healthz')).status === 200) return; } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`server on :${PORT} did not start`);
});

after(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE, { recursive: true, force: true });
});

describe('Antiochian Sunday Liturgy structure (GL-062)', () => {
  it('the files under test applied, and the plain Sunday has none', async () => {
    for (const date of Object.keys(FILES)) {
      const r = await ant(date);
      assert.equal(r.jurisdictionPropers?.applied, true, `${date}: file not applied`);
      assert.deepEqual(r.jurisdictionPropers.skipped, [], `${date}: a section had no base`);
      assert.deepEqual(r.jurisdictionPropers.missingKeeps, [], `${date}: a keep named no block`);
    }
    const { corpus, ...plain } = (await ant(PLAIN)).jurisdictionPropers;
    assert.deepEqual(plain, { jurisdiction: JUR, status: 'no-file', applied: false });
    assert.equal(corpus?.gate?.pass, false, 'no scorecard: not served from the corpus (GL-131)');
  });

  it('INV-1: no Beatitudes on any Sunday, with or without a file', async () => {
    for (const date of [ORD, SAINT, PLAIN, DORMITION, PASCHAL]) {
      // Control: the OCA sings the Beatitudes as the Third Antiphon that day.
      const base = (await oca(date)).blocks;
      const baseThird = inSection(base, 'Third Antiphon');
      assert.ok(baseThird.filter(isBeatitudeVerse).length >= 10, `${date}: OCA control has no Beatitudes`);

      const bs = (await ant(date)).blocks;
      assert.deepEqual(bs.filter(isBeatitudeVerse).map(b => b.id), [], `${date}: Beatitude verses sung`);
      // The base's troparia between the verses are gone with them.
      const beatTroparia = baseThird.filter(b => b.type === 'hymn').map(b => b.text);
      assert.ok(!bs.some(b => b.section === 'Third Antiphon' && beatTroparia.includes(b.text)),
        `${date}: a Beatitude troparion survives in the Third Antiphon`);
      // In its place: the Third Antiphon, between the second Little Litany and the Entrance.
      const run = antiphonRun(bs).map(([s]) => s);
      assert.deepEqual(run.slice(-2), ['Little Litany', 'Third Antiphon'], `${date}: ${run.join(' > ')}`);
    }
  });

  it('INV-2: the antiphons are refrains only; the Third is the resurrectional troparion of the tone', async () => {
    const a1 = FIXED['typical-antiphon-1'], a2 = FIXED['typical-antiphon-2'];
    for (const [date, own] of [[ORD, S('ord resurrectional apolytikion')],
                               [SAINT, S('saint resurrectional apolytikion')], [PLAIN, null]]) {
      // Control: the OCA sings the Typika psalms that day.
      const baseRun = antiphonRun((await oca(date)).blocks);
      assert.ok(baseRun[0][1].filter(t => t === 'verse').length >= 5, `${date}: OCA control has no psalm verses`);

      const r = await ant(date);
      const bs = r.blocks;
      const litany = ['prayer', 'response', 'prayer', 'prayer', 'response', 'prayer', 'response'];
      assert.deepEqual(antiphonRun(bs), [
        ['First Antiphon', ['response', 'doxology', 'response']],
        ['Little Litany', litany],
        ['Second Antiphon', ['response', 'doxology', 'hymn']],
        ['Little Litany', litany],
        ['Third Antiphon', ['rubric', 'hymn']],
      ], `${date}: antiphon shape`);
      const first = inSection(bs, 'First Antiphon'), second = inSection(bs, 'Second Antiphon');
      assert.deepEqual([first[0].text, first[2].text], [a1.refrain, a1.gloryRefrain], `${date}: First Antiphon refrains`);
      assert.equal(second[0].text, a2.refrain, `${date}: the Sunday refrain of the Second Antiphon`);
      assert.equal(second[2].text, FIXED['only-begotten-son'], `${date}: Only-begotten Son closes the Second`);

      // The Third Antiphon's one hymn IS the troparia's first: the resurrectional.
      const [third] = hymns(bs, 'Third Antiphon');
      const [res] = hymns(bs, 'Troparia');
      assert.equal(third.text, res.text, `${date}: Third Antiphon is not the Troparia's first hymn`);
      if (own) {
        assert.equal(third.text, own, `${date}: the Third Antiphon is not the file's own words`);
      } else {
        const baseRes = hymns((await oca(date)).blocks, 'Troparia')[0];
        assert.match(inSection((await oca(date)).blocks, 'Troparia')[0].text, /^Troparion of the Resurrection, Tone \d:$/);
        assert.equal(third.text, baseRes.text, `${date}: not the resurrectional troparion`);
        assert.equal(third.tone, r.tone, `${date}: not in the tone of the week`);
      }
    }
  });

  it('INV-3: exactly one kontakion, after the troparia, straight before the Trisagion litany', async () => {
    for (const [date, own] of [[ORD, S('ord kontakion')], [SAINT, S('saint kontakion')],
                               [DORMITION, 'feast kontakion words']]) {
      const base = (await oca(date)).blocks;
      const baseKont = hymns(base, 'Kontakia');
      if (date !== DORMITION) {
        assert.ok(baseKont.length >= 3, `${date}: OCA control has ${baseKont.length} kontakia`);
      }

      const bs = (await ant(date)).blocks;
      const kont = bs.filter(b => b.section === 'Kontakia' && b.type === 'hymn');
      assert.equal(kont.length, 1, `${date}: ${kont.length} kontakia`);
      assert.equal(kont[0].text, own, `${date}: not the file's kontakion`);
      const at = bs.indexOf(kont[0]);
      assert.ok(at > lastAt(bs, 'Troparia'), `${date}: the kontakion is not after the troparia`);
      // Between the troparia and it: only its heading.
      assert.deepEqual(bs.slice(lastAt(bs, 'Troparia') + 1, at).map(b => b.type), ['rubric'], `${date}`);
      // After it: the litany before the Trisagion (the base's, kept), then the Trisagion.
      const next = bs.slice(at + 1, firstAt(bs, 'Trisagion'));
      assert.ok(next.length && next.every(b => /^pre-tris-/.test(b.id)), `${date}: ${next.map(b => b.id)}`);
      // The OCA's own kontakia (the resurrectional first) are gone from their
      // place. (A feast's Dismissal Troparia repeat theirs at the end: not
      // this rule's span.)
      const toTrisagion = bs.slice(0, firstAt(bs, 'Trisagion'));
      for (const k of baseKont) assert.ok(!toTrisagion.some(b => b.text === k.text), `${date}: OCA ${k.id} survives`);
    }
  });

  it('INV-4: troparia Resurrection, season, saint, then straight to the kontakion (no patron named: slot removed); none on a Theotokos feast', async () => {
    for (const tag of ['ord', 'saint']) {
      const date = tag === 'ord' ? ORD : SAINT;
      const bs = (await ant(date)).blocks;
      const trop = inSection(bs, 'Troparia');
      assert.deepEqual(trop.filter(b => b.type === 'hymn').map(b => b.text),
        [S(`${tag} resurrectional apolytikion`), S(`${tag} season apolytikion`), S(`${tag} saint apolytikion`)],
        `${date}: troparia order`);
      // No parish names a patron, so GL-065 removes the slot: no block
      // anywhere is the patron's, neither the Guide's rubric nor a filled hymn.
      assert.ok(!bs.some(b => b.slot === 'patron' || b.role === 'patron'),
        `${date}: a patron block in a render with no patron`);
      // The saint's apolytikion closes the Troparia, and the very next block
      // opens the Kontakia.
      const lastTrop = lastAt(bs, 'Troparia');
      assert.equal(bs[lastTrop].type, 'hymn', `${date}: the Troparia do not end with a hymn`);
      assert.equal(bs[lastTrop].text, S(`${tag} saint apolytikion`), `${date}: the Troparia do not end with the saint`);
      assert.equal(bs[lastTrop + 1]?.section, 'Kontakia', `${date}: the block after the Troparia is not the Kontakia`);
      // OCA control: its Troparia hold the OCA's own hymns, none of the file's.
      const baseTrop = hymns((await oca(date)).blocks, 'Troparia').map(b => b.text);
      assert.ok(baseTrop.length >= 2 && !baseTrop.includes(S(`${tag} season apolytikion`)));
    }
    const feastBs = (await ant(DORMITION)).blocks;
    const feast = inSection(feastBs, 'Troparia');
    assert.deepEqual(feast.filter(b => b.type === 'hymn').map(b => b.text), ['feast apolytikion words']);
    assert.ok(!feastBs.some(b => b.slot === 'patron' || b.role === 'patron'), 'a patron block on a Theotokos feast');
  });

  it('INV-5: one Epistle and one Gospel; a ranked saint keeps his prokeimenon and Epistle, the Sunday its Gospel', async () => {
    const announcements = (bs, section) => inSection(bs, section)
      .filter(b => /^The reading (from|of)\b/.test(b.text || '')).length;
    // Control: on St Anthony's Sunday the OCA reads two Epistles.
    const base = (await oca(SAINT)).blocks;
    assert.equal(announcements(base, 'Epistle Reading'), 2, 'OCA control: two Epistles');
    const baseProk = hymns(base, 'Prokeimenon')[0].text;

    for (const date of [ORD, SAINT]) {
      const bs = (await ant(date)).blocks;
      assert.equal(announcements(bs, 'Epistle Reading'), 1, `${date}: Epistles`);
      assert.equal(announcements(bs, 'Gospel Reading'), 1, `${date}: Gospels`);
      assert.equal(inSection(bs, 'Epistle Reading').filter(b => b.type === 'rubric').length, 1, `${date}: Epistle citations`);
      assert.equal(inSection(bs, 'Gospel Reading').filter(b => b.type === 'rubric').length, 1, `${date}: Gospel citations`);
      // In order: the file's prokeimenon, its Epistle, the Alleluia, its Gospel.
      const at = (text) => bs.findIndex(b => b.text === text);
      // The readings' words are the KJV's (GL-152): found by id, labelled, sourced to the KJV.
      const prok = at('refrain words'), ep = bs.findIndex(b => b.id === 'j-ep-text'), gos = bs.findIndex(b => b.id === 'j-gos-text');
      for (const i of [ep, gos]) {
        assert.ok(i > 0 && bs[i].label === 'King James Version' && /^King James Version \(public domain\)/.test(bs[i]._source || ''),
          `${date}: reading ${i} is the KJV, labelled and sourced`);
      }
      assert.ok(prok > 0 && ep > prok && firstAt(bs, 'Alleluia') > ep && gos > lastAt(bs, 'Alleluia'),
        `${date}: prokeimenon ${prok}, epistle ${ep}, alleluia ${firstAt(bs, 'Alleluia')}, gospel ${gos}`);
      assert.equal(bs[prok].section, 'Prokeimenon');
      assert.ok(!bs.some(b => b.text === baseProk), `${date}: the OCA prokeimenon survives`);
    }
  });
});

// ── The converter, on its own (no server) ─────────────────────────────────────

describe('the converter writes the ordinary Sunday\'s Third Antiphon (GL-062)', () => {
  it('a Sunday file with no antiphons: the Third is its resurrectional apolytikion, heading and hymn', () => {
    const f = FILES[ORD];
    assert.deepEqual(f.thirdAntiphon, { from: 'the resurrectional apolytikion' });
    const third = f.sections['Third Antiphon'];
    assert.deepEqual(third.map(e => e.type), ['rubric', 'hymn']);
    assert.equal(third[1].text, S('ord resurrectional apolytikion'));
    assert.equal(third[1].text, f.sections.Troparia.find(e => e.role === 'resurrection').text);
    assert.ok(!('First Antiphon' in f.sections) && !('Second Antiphon' in f.sections),
      'the First and Second stay the base\'s refrains');
  });

  it('printed antiphons win; a weekday file and a partly printed one get none', () => {
    assert.deepEqual(FILES[DORMITION].thirdAntiphon, { from: 'printed' });
    const weekday = toPropers(sundayRtf('weekday'), 'Jan 21 2027 READ.rtf');   // a Thursday
    assert.deepEqual(weekday.thirdAntiphon, { from: null });
    assert.ok(!('Third Antiphon' in weekday.sections));
    // A file that prints only a First Antiphon (a Paschal shape) is not an
    // ordinary Sunday: its Third Antiphon is not guessed.
    const partial = toPropers(doc(
      TITLE('Divine Liturgy Variables'), H('THE FIRST ANTIPHON'), P('a verse'),
      H('RESURRECTIONAL APOLYTIKION IN TONE ONE'), P('resurrection words'),
      H('KONTAKION OF PASCHA IN TONE EIGHT'), P('kontakion words'),
      ...READINGS(), ...DISMISSAL, ...COPYRIGHT), 'May 16 2027 READ.rtf');
    assert.deepEqual(partial.thirdAntiphon, { from: null });
    // A Sunday file whose apolytikia hold no resurrectional one (a feast
    // file filed for a year it falls on a Sunday): nothing to sing, so none.
    const noRes = toPropers(doc(
      TITLE('Divine Liturgy Variables'), H('APOLYTIKION OF ST. NOBODY IN TONE FOUR'), P('saint words'),
      H('KONTAKION OF ST. NOBODY IN TONE EIGHT'), P('kontakion words'),
      ...READINGS(), ...DISMISSAL, ...COPYRIGHT), 'Jan 24 2027 READ.rtf');
    assert.deepEqual(noRes.thirdAntiphon, { from: null });
    assert.ok(!('Third Antiphon' in noRes.sections));
  });
});

// ── The assembler knob, on synthetic days (no server) ─────────────────────────

describe('antiphons.sundayRefrainsOnly in the assembler (GL-062)', () => {
  const assembleLiturgy = require('../../assemblers/liturgy');
  const { _litRefrainAntiphon1, _litRefrainAntiphon2, _litResurrectionalThirdAntiphon } =
    require('../../assemblers/liturgy-parts/antiphons');
  const KNOB = { antiphons: { sundayRefrainsOnly: true } };
  const RES = { resurrection: true, rubric: 'Synthetic resurrection rubric:', text: S('resurrection'), tone: 3 };
  const day = (dayOfWeek, troparia = [RES, { rubric: 'Saint:', text: S('saint'), tone: 4 }]) =>
    ({ dayOfWeek, liturgy: { troparia, kontakia: [{ text: S('kontakion'), tone: 2 }] } });
  const ids = (bs, re = /Antiphon|Little Litany/) => bs.filter(b => re.test(b.section)).map(b => b.id);
  const knobWarnings = (bs) => (bs._warnings || []).filter(w => /sundayRefrainsOnly/.test(w.detail || ''));

  it('a Sunday: refrains, then the resurrectional troparion; a weekday with the same spec keeps the Typika and Beatitudes', () => {
    const sun = assembleLiturgy(day('sunday'), FIXED, {}, { rubrics: KNOB });
    assert.deepEqual(ids(sun).filter(id => !/-ll-/.test(id)),
      ['a1-r0', 'a1-glory', 'a1-grefrain', 'a2-r0', 'a2-glory', 'only-begotten-son', 'a3-rubric', 'a3-trop']);
    const third = sun.find(b => b.id === 'a3-trop');
    assert.deepEqual([third.section, third.type, third.text, third.tone], ['Third Antiphon', 'hymn', S('resurrection'), 3]);
    // Not a Sunday: the knob does nothing, even with a resurrection-tagged
    // troparion in the spec, and says nothing.
    const sat = assembleLiturgy(day('saturday'), FIXED, {}, { rubrics: KNOB });
    assert.ok(ids(sat).includes('a1-v0') && ids(sat).includes('beat-open'), 'Saturday lost the Typika or Beatitudes');
    assert.deepEqual(knobWarnings(sat), []);
    // No knob: the OCA's.
    const off = assembleLiturgy(day('sunday'), FIXED, {}, { rubrics: {} });
    assert.ok(ids(off).includes('a1-v0') && ids(off).includes('beat-open'));
  });

  it('a Sunday with no resurrectional troparion keeps the Typika and Beatitudes, and warns', () => {
    const bs = assembleLiturgy(day('sunday', [{ rubric: 'Feast:', text: S('feast'), tone: 1 }]), FIXED, {}, { rubrics: KNOB });
    assert.ok(ids(bs).includes('a1-v0') && ids(bs).includes('beat-open'));
    assert.equal(knobWarnings(bs).length, 1);
  });

  it('with gloryAfterLittleLitany the doxology moves to the end of the first Little Litany', () => {
    const rubrics = { antiphons: { sundayRefrainsOnly: true, gloryAfterLittleLitany: true } };
    const bs = assembleLiturgy(day('sunday'), FIXED, {}, { rubrics });
    assert.deepEqual(ids(bs, /First Antiphon/), ['a1-r0']);
    const ll = bs.filter(b => b.id.startsWith('ant1-ll-'));
    assert.equal(ll[ll.length - 1].id, 'ant1-ll-glory');
    assert.equal(ll[ll.length - 1].text, FIXED['antiphon-glory']);
    // A fixed-text set without that doxology moves nothing.
    const bare = { ...FIXED }; delete bare['antiphon-glory'];
    assert.ok(!ids(assembleLiturgy(day('sunday'), bare, {}, { rubrics })).includes('ant1-ll-glory'));
  });

  it('the parts follow the fixed text they are given', () => {
    const t1 = (a, opts) => _litRefrainAntiphon1({ 'typical-antiphon-1': a }, opts);
    assert.deepEqual(t1(undefined), []);
    assert.deepEqual(t1({ glory: 'G' }), [], 'no refrain, no First Antiphon');
    assert.deepEqual(t1({ refrain: 'R' }).map(b => [b.type, b.text]), [['response', 'R']], 'no glory: the refrain alone');
    assert.deepEqual(t1({ refrain: 'R', glory: 'G' }).map(b => b.text), ['R', 'G', 'R'], 'the refrain closes the glory');
    assert.deepEqual(t1({ refrain: 'R', glory: 'G', gloryRefrain: 'GR' }).map(b => b.text), ['R', 'G', 'GR']);
    const t2 = (a) => _litRefrainAntiphon2({ 'typical-antiphon-2': a });
    assert.deepEqual(t2(undefined), []);
    assert.deepEqual(t2({ glory: 'G' }), []);
    assert.deepEqual(t2({ refrain: 'R' }).map(b => b.text), ['R']);
    assert.deepEqual(t2({ refrain: 'R', glory: 'G' }).map(b => b.text), ['R', 'G']);
    assert.deepEqual(_litResurrectionalThirdAntiphon({ text: 'T', tone: 5 }).map(b => [b.id, b.type]), [['a3-trop', 'hymn']]);
  });
});
