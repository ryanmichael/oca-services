'use strict';

/**
 * Contract (GL-153): the Antiochian Great Vespers WITH THE READINGS on a
 * weekend Eve of the Nativity or Theophany.
 *
 * AOCANA (projects/antiochian-liturgy/research/other-services.md §12; GL-088,
 * calendar/liturgy-day.js getLordsFeastEveForm): an Eve on Saturday or Sunday
 * has no Vesperal Liturgy, and its evening is Great Vespers with all the
 * readings. The Guide posts that service as "2 Nativity VESP" / "2-Theophany
 * VESP" (and "2-Theophany Great VESPERS", a second edition), named with no
 * date. The VESP converter reads it:
 *
 *   WEV-1  The converter: the lessons in printed order (each series, then the
 *          troparion, its refrain, the stichoi each followed by the refrain,
 *          Glory and the troparion whole), the Epistle and the Gospel with the
 *          lines around them; every lesson's words are the KING JAMES
 *          VERSION's for its printed reference (GL-152), none of the Guide's;
 *          the Evening Prokeimenon deleted (the Guide prints none); the three
 *          sections and the Aposticha placed (GL-149). Baruch 3:36-4:4, as
 *          the Guide numbers it, is read as the KJV's 3:35-4:4.
 *   WEV-2  The date: only the civil evening of a Saturday or Sunday Eve of
 *          the feast the file names. A weekday Eve (the Vesperal Liturgy's
 *          evening), a day that is no Eve and the other feast's Eve stop the
 *          run. A named file takes --year for that year's Eve.
 *   WEV-3  The shape: what the converter refuses rather than guesses.
 *   WEV-4  The render: /api/service for antiochian on 2028-12-24 (a Sunday
 *          Eve) and 2030-01-05 (a Saturday Eve), by POSITION: the lessons
 *          directly after O Gladsome Light, the Epistle and Gospel after them,
 *          then the base's Litany of Fervent Supplication; no prokeimenon;
 *          the Aposticha directly before the Song of Simeon. The OCA and Tyler
 *          renders of those evenings take nothing from the file.
 *
 * Synthetic text only (projects/antiochian-liturgy/CLAUDE.md): the fixture's
 * words are made up; its REFERENCES are real, and the KJV is public domain.
 * The propers store is a temp dir; nothing here reads or writes local-sources/.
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
const { toPropers, weekendEveDate } = require('../../scripts/antiochian-convert');
const { checkPropers } = require('../../scripts/antiochian-check');
const { OT_SECTION, EPISTLE_SECTION, GOSPEL_SECTION } = require('../../scripts/lib/antiochian-vespers');
const { parseRef, versesOf, LABEL } = require('../../scripts/lib/kjv');
const { weekendEve, feastEve } = require('../fixtures/antiochian/vesp-files');

const PORT  = offsetPort(3073); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';
const TYLER = 'st-john-damascus-tyler';
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl153-weekend-eve-'));
const NATIVITY_EVE  = '2028-12-24';   // a Sunday
const THEOPHANY_EVE = '2030-01-05';   // a Saturday
const NO_PROV = { input: { unrecorded: true } };

const nativity  = () => toPropers(weekendEve(), '2 Nativity VESP.rtf', { date: NATIVITY_EVE, ...NO_PROV });
const theophany = (o = {}) => toPropers(weekendEve({ feast: 'theophany', ...o }), '2-Theophany VESP.rtf', { date: THEOPHANY_EVE, ...NO_PROV });
const kjv = (book, ref) => versesOf(parseRef(ref, book)).map(v => v.text).join(' ');
const ids = (blocks) => blocks.map(b => b.id || `keep ${b.keep}`);

// ── WEV-1: the converter ──────────────────────────────────────────────────────

describe('WEV-1: the converter reads the weekend-Eve Great Vespers (GL-153)', () => {
  it('sections, their placement, and the file passes antiochian-check', () => {
    const f = nativity();
    assert.deepEqual(Object.keys(f.sections), ['Lord, I Have Cried', 'Evening Prokeimenon', OT_SECTION,
      EPISTLE_SECTION, GOSPEL_SECTION, 'Aposticha', 'Troparia', 'Dismissal']);
    assert.deepEqual(f.sections['Evening Prokeimenon'], [], 'the Guide prints no prokeimenon: the base\'s is deleted');
    assert.deepEqual(f.placement, [
      { section: OT_SECTION, after: 'Gladsome Light' }, { section: EPISTLE_SECTION, after: OT_SECTION },
      { section: GOSPEL_SECTION, after: EPISTLE_SECTION }, { section: 'Aposticha', before: 'Nunc Dimittis' }]);
    assert.deepEqual(f.eve, { feast: 'nativity', eveDow: 'sunday', form: 'greatVespersWithReadings' });
    assert.equal(f.date, NATIVITY_EVE);
    assert.equal(f.servedFor, '2028-12-25');
    assert.deepEqual(checkPropers(f).errors, []);
    // "The Holy Entrance" is the fixed Entrance, recorded and placed nowhere.
    assert.ok(f.fixed.entrance, 'the Entrance');
  });

  it('the lessons in printed order: series, troparion and refrain, each stichos then the refrain, Glory and the troparion', () => {
    const ot = nativity().sections[OT_SECTION];
    const lessonIds = (n) => [`j-ot-${n}-before-0`, `j-ot-${n}-title`, `j-ot-${n}-after-0`, `j-ot-${n}-ref`, `j-ot-${n}-text`];
    assert.deepEqual(ids(ot), [
      ...lessonIds(1), ...lessonIds(2),
      'j-ot-hymn-rubric-1', 'j-ot-hymn-1-0', 'j-ot-hymn-1-1',
      'j-ot-hymn-rubric-2', 'j-ot-hymn-2-0', 'j-ot-hymn-2-0-refrain', 'j-ot-hymn-2-1', 'j-ot-hymn-2-1-refrain',
      'j-ot-hymn-rubric-3', 'j-ot-hymn-3-0', 'j-ot-hymn-3-1',
      ...lessonIds(3),
      'j-ot-hymn-rubric-5', 'j-ot-hymn-5-0', 'j-ot-hymn-5-1',
      'j-ot-hymn-rubric-6', 'j-ot-hymn-6-0', 'j-ot-hymn-6-0-refrain',
      'j-ot-hymn-rubric-7', 'j-ot-hymn-7-0', 'j-ot-hymn-7-1',
      ...lessonIds(4)]);
    const by = Object.fromEntries(ot.map(b => [b.id, b]));
    // The troparion, then ITS refrain; each stichos (its "+" and "(Refrain)" off) then that refrain.
    assert.deepEqual([by['j-ot-hymn-1-0'].text, by['j-ot-hymn-1-0'].role], ['eve troparion one words', 'troparion']);
    assert.deepEqual([by['j-ot-hymn-1-1'].text, by['j-ot-hymn-1-1'].role], ['eve refrain one words', 'refrain']);
    assert.deepEqual([by['j-ot-hymn-2-0'].type, by['j-ot-hymn-2-0'].text], ['verse', 'first stichos words']);
    assert.equal(by['j-ot-hymn-2-0-refrain'].text, 'eve refrain one words');
    assert.equal(by['j-ot-hymn-2-1-refrain'].text, 'eve refrain one words');
    assert.equal(by['j-ot-hymn-3-0'].type, 'doxology');
    assert.equal(by['j-ot-hymn-3-1'].text, 'eve troparion one whole words');
    // The second troparion: "(Refrain) …words" printed after it; its stichos takes THAT refrain.
    assert.equal(by['j-ot-hymn-5-1'].text, '…eve refrain two words');
    assert.equal(by['j-ot-hymn-6-0-refrain'].text, '…eve refrain two words');
    assert.equal(by['j-ot-hymn-5-0'].tone, 5);
    assert.equal(by['j-ot-hymn-rubric-6'].text, 'Stichoi from Psalm 92, Tone 5:');
    // Each lesson: Wisdom, the title (its label), Let us attend, the reference, the KJV.
    assert.deepEqual([by['j-ot-1-title'].text, by['j-ot-1-title'].label, by['j-ot-1-ref'].text],
      ['The reading from Genesis.', 'The First Reading', '1:1-3']);
    assert.deepEqual([by['j-ot-1-before-0'].speaker, by['j-ot-1-after-0'].speaker], ['deacon', 'deacon']);
  });

  it('every lesson\'s words are the KJV\'s for its printed reference; none of the Guide\'s words is kept', () => {
    for (const [f, want] of [
      [nativity(), [['GEN', '1:1-3'], ['BAR', '3:35-4:4'], ['MIC', '4:6-7, 5:2-4'], ['ISA', '9:6-7'], ['HEB', '1:1-3'], ['LUK', '2:1-3']]],
      [theophany(), [['GEN', '1:1-3'], ['EXO', '15:22-16:1'], ['2KI', '2:6-8'], ['1KI', '18:30-32'], ['1CO', '9:19-21'], ['LUK', '3:1-3']]],
    ]) {
      const texts = [...f.sections[OT_SECTION], ...f.sections[EPISTLE_SECTION], ...f.sections[GOSPEL_SECTION]]
        .filter(b => /-text$/.test(b.id));
      assert.deepEqual(texts.map(b => b.text), want.map(([book, ref]) => kjv(book, ref)));
      for (const b of texts) {
        assert.equal(b.label, LABEL);
        assert.equal(b.translation, LABEL);
        assert.match(b._source, /^King James Version \(public domain\)/);
      }
      assert.deepEqual(f.scripture.readings.map(r => r.book), want.map(([book]) => book));
      assert.equal(f.scripture.translation, LABEL);
      assert.doesNotMatch(JSON.stringify(f), /GUIDE/, 'a word of the Guide\'s lessons');
    }
  });

  it('Baruch 3:36-4:4 (the Guide\'s numbering) is the KJV\'s 3:35-4:4: the lesson keeps its first verse', () => {
    const f = nativity();
    const bar = f.sections[OT_SECTION].find(b => b.id === 'j-ot-2-text');
    assert.equal(bar.text, kjv('BAR', '3:35-4:4'));
    assert.ok(bar.text.startsWith(versesOf(parseRef('3:35', 'BAR'))[0].text));
    assert.equal(f.sections[OT_SECTION].find(b => b.id === 'j-ot-2-ref').text, 'Baruch 3:36-4:4', 'the printed reference stays');
    assert.deepEqual(f.scripture.readings[1], { section: OT_SECTION, book: 'BAR', ref: 'Baruch 3:35-4:4', verses: 7, printedRef: 'Baruch 3:36-4:4' });
    // The same lection the OCA reads that evening (data/orthocal 2026-12-24, Vespers).
    const oca = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'orthocal', '2026-12-24.json'), 'utf8'))
      .readings.find(r => r.source === 'Vespers' && /Baruch/.test(r.display));
    assert.deepEqual(oca.passage.map(v => `${v.chapter}:${v.verse}`), versesOf(parseRef('3:35-4:4', 'BAR')).map(v => `${v.c}:${v.v}`));
  });

  it('the Epistle and the Gospel: the lines before, between and after, in printed order', () => {
    const f = nativity();
    const ep = f.sections[EPISTLE_SECTION], gos = f.sections[GOSPEL_SECTION];
    assert.deepEqual(ep.map(b => [b.id, b.speaker]), [
      ['j-ep-before-0', 'deacon'], ['j-ep-before-1', 'reader'], ['j-ep-before-2', 'deacon'],
      ['j-ep-title', 'reader'], ['j-ep-after-0', 'deacon'], ['j-ep-ref', null], ['j-ep-text', 'reader'],
      ['j-ep-end-0', 'priest'], ['j-ep-end-1', 'choir']]);
    assert.equal(ep[1].text, 'epistle prokeimenon words');
    assert.equal(ep[3].text, 'The reading from the Epistle of St. Paul to the Hebrews.');
    assert.equal(ep[5].text, '1:1-3');
    assert.deepEqual(gos.map(b => [b.id, b.speaker]), [
      ['j-gos-before-0', 'deacon'], ['j-gos-before-1', 'priest'], ['j-gos-before-2', 'choir'],
      ['j-gos-title', 'priest'], ['j-gos-after-0', 'choir'], ['j-gos-after-1', 'deacon'], ['j-gos-ref', null],
      ['j-gos-text', 'priest'], ['j-gos-end-0', 'choir']]);
  });

  it('the second edition ("… SERIES OF OLD TESTAMENT PASSAGES", "THE ENTRANCE") reads the same', () => {
    const a = theophany();
    const b = toPropers(weekendEve({ feast: 'theophany', series: true, entrance: 'THE ENTRANCE' }),
      '2-Theophany Great VESPERS.rtf', { date: THEOPHANY_EVE, ...NO_PROV });
    const strip = (f) => Object.fromEntries(Object.entries(f.sections).map(([k, bs]) => [k, bs.map(x => ({ ...x, label: undefined }))]));
    assert.deepEqual(strip(b), strip(a));
  });

  it('a feast eve\'s ordinary Vespers lessons are read as before (no Epistle/Gospel: not this form)', () => {
    const f = toPropers(feastEve(), 'Oct 25 1999 VESP.rtf', NO_PROV);
    assert.equal(f.eve, undefined);
    assert.equal(f.scripture, undefined);
    assert.ok(f.sections['Evening Prokeimenon'].length);
    assert.ok(f.sections['Old Testament Readings'].some(b => b.text === 'first reading body\nfirst reading body more'));
    assert.equal(f.placement, undefined);
  });
});

// ── WEV-2: the date ───────────────────────────────────────────────────────────

describe('WEV-2: only a weekend Eve of the feast the file names', () => {
  it('a weekday Eve is the Vesperal Liturgy\'s evening: refused', () => {
    assert.throws(() => toPropers(weekendEve(), '2 Nativity VESP.rtf', { date: '2027-12-24', ...NO_PROV }),
      /the Eve 2027-12-24 is a Friday: on a weekday Eve the Vesperal Liturgy serves that evening/);
    assert.throws(() => toPropers(weekendEve({ feast: 'theophany' }), '2-Theophany VESP.rtf', { date: '2029-01-05', ...NO_PROV }),
      /the Eve 2029-01-05 is a Friday/);
  });

  it('a day that is no Eve, and the other feast\'s Eve, are refused', () => {
    for (const date of ['2028-12-23', '2028-12-25', '2030-01-06', '2030-01-04']) {
      assert.throws(() => toPropers(weekendEve(), '2 Nativity VESP.rtf', { date, ...NO_PROV }),
        /is not the Eve of the Nativity or Theophany/, date);
    }
    assert.throws(() => toPropers(weekendEve(), '2 Nativity VESP.rtf', { date: THEOPHANY_EVE, ...NO_PROV }),
      /the title names nativity, not the theophany its date 2030-01-05 is the Eve of/);
    assert.throws(() => toPropers(weekendEve({ feast: 'theophany' }), '2-Theophany VESP.rtf', { date: NATIVITY_EVE, ...NO_PROV }),
      /the title names theophany, not the nativity/);
  });

  it('a named file takes --year for that year\'s Eve; an undated "Dec 24" file its year', () => {
    assert.equal(toPropers(weekendEve(), '2 Nativity VESP.rtf', { year: 2028, ...NO_PROV }).date, NATIVITY_EVE);
    assert.equal(toPropers(weekendEve({ feast: 'theophany' }), '2-Theophany VESP.rtf', { year: 2030, ...NO_PROV }).date, THEOPHANY_EVE);
    assert.equal(toPropers(weekendEve(), 'Dec 24 Bilingual VESP.rtf', { year: 2028, ...NO_PROV }).date, NATIVITY_EVE);
    assert.throws(() => toPropers(weekendEve(), '2 Nativity VESP.rtf', { year: 2027, ...NO_PROV }), /2027-12-24 is a Friday/);
    // Without a date or year, a named file still asks for one.
    assert.throws(() => toPropers(weekendEve(), '2 Nativity VESP.rtf', NO_PROV), /carries no date: pass --date/);
  });

  it('corpus-run\'s date: the first weekend Eve from the folder\'s year, for a Lord\'s-feast Eve name only', () => {
    assert.equal(weekendEveDate('2 Nativity VESP.rtf', 2026), NATIVITY_EVE);
    assert.equal(weekendEveDate('Dec 24 Bilingual VESP.rtf', 2026), NATIVITY_EVE);
    assert.equal(weekendEveDate('2-Theophany Great VESPERS.rtf', 2026), THEOPHANY_EVE);
    assert.equal(weekendEveDate('Jan 05 Bilingual VESP.rtf', 2026), THEOPHANY_EVE);
    assert.equal(weekendEveDate('2 Nativity VESP.rtf', 2029), '2033-12-24', 'Monday 2029 … Friday 2032, then Saturday 2033');
    for (const other of ['Dec 23 2026 VESP.rtf', 'Jan 06 VESP.rtf', '2 Nativity Vesp LIT.rtf', '4 Nativity Read BASIL.rtf',
      'Dec 24 2033 VESP.rtf', 'Ascension Bilingual Great Vespers FINAL.rtf']) {
      assert.equal(weekendEveDate(other, 2026), null, other);
    }
  });
});

// ── WEV-3: the shape ──────────────────────────────────────────────────────────

describe('WEV-3: what the converter refuses', () => {
  const rtf = (fn) => fn(weekendEve().toString());
  const convert = (text) => toPropers(text, '2 Nativity VESP.rtf', { date: NATIVITY_EVE, ...NO_PROV });
  const cut = (from, to) => (s) => {
    const a = s.indexOf(from), b = s.indexOf(to, a);
    assert.ok(a > 0 && b > a, `${from} … ${to}`);
    return s.slice(0, a) + s.slice(b);
  };

  it('an Epistle with no Gospel, or a Gospel with no Epistle', () => {
    assert.throws(() => convert(rtf(cut('THE GOSPEL', 'THE LITANY OF FERVENT'))), /missing: the Gospel after the Epistle/);
    assert.throws(() => convert(rtf(cut('THE EPISTLE', 'THE GOSPEL'))), /missing: the Epistle before the Gospel/);
  });

  it('stichoi with no troparion before them', () => {
    // The first troparion and its lines cut: the stichoi heading follows the lessons.
    assert.throws(() => convert(rtf(cut('TROPARION IN TONE SIX', 'STICHOI FROM PSALM 86'))),
      /"STICHOI FROM PSALM 86 IN TONE SIX" not after a troparion among the lessons/);
  });

  it('the lessons and the Epistle not in one run', () => {
    const s = rtf((x) => x.replace('THE EPISTLE', 'THE EVENING PRAYER}\\par\\pard\\plain \\ltrpar\\qc\\li0\\ri0\\widctlpar\\fs24 {\\ul THE EPISTLE'));
    assert.throws(() => convert(s), /not in one run|this shape is not built/);
  });

  it('a lesson whose reference the KJV store cannot read stops the run (never the Guide\'s words)', () => {
    const s = rtf((x) => x.replace('The reading from the Prophecy of Isaiah. (9:6-7)', 'The reading from the Wisdom of Solomon. (3:1-9)'));
    assert.throws(() => convert(s), /Old Testament reading 4: reference "3:1-9": no book/);
  });

  it('a troparion after the last lessons', () => {
    const s = rtf((x) => x.replace('THE EPISTLE', 'TROPARION IN TONE ONE}\\par\\pard\\plain \\ltrpar\\ql\\li0\\ri0\\widctlpar\\fs24 {stray troparion words}\\par\\pard\\plain \\ltrpar\\qc\\li0\\ri0\\widctlpar\\fs24 {\\ul THE EPISTLE'));
    assert.throws(() => convert(s), /a troparion after the last lessons/);
  });
});

// ── WEV-4: the render ─────────────────────────────────────────────────────────

let serverProcess;

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${PORT}${urlPath}`, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(body); } catch (_) {}
        resolve({ status: res.statusCode, json, body });
      });
    }).on('error', reject);
  });
}

async function service(date, q = '') {
  const r = await get(`/api/service?date=${date}${q}`);
  assert.equal(r.status, 200, `/api/service ${date}${q}: ${r.status}`);
  return r.json;
}

const first = (blocks, s) => blocks.findIndex(b => b.section === s);
const last  = (blocks, s) => blocks.findLastIndex(b => b.section === s);

describe('WEV-4: the render of a weekend Eve (GL-153)', () => {
  before(async () => {
    for (const d of [NATIVITY_EVE, THEOPHANY_EVE]) {
      assert.ok(!fs.existsSync(path.join(ROOT, 'local-sources', JUR, 'vespers', `${d}.json`)),
        `a real local-sources file for ${d} would be read before this test's store`);
    }
    const dir = path.join(STORE, JUR, 'vespers');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${NATIVITY_EVE}.json`), JSON.stringify(nativity()));
    fs.writeFileSync(path.join(dir, `${THEOPHANY_EVE}.json`), JSON.stringify(theophany()));
    serverProcess = spawn('node', ['server.js'], {
      cwd: ROOT, stdio: 'pipe',
      env: { ...process.env, PORT: String(PORT), JURISDICTION_PROPERS_DIR: STORE, JURISDICTION_PUBLIC: JUR },
    });
    const start = Date.now();
    while (Date.now() - start < 30000) {
      try { if ((await get('/healthz')).status === 200) return; } catch (_) {}
      await new Promise(r => setTimeout(r, 300));
    }
    throw new Error('server did not start');
  });
  after(() => {
    if (serverProcess) serverProcess.kill();
    fs.rmSync(STORE, { recursive: true, force: true });
  });

  for (const date of [NATIVITY_EVE, THEOPHANY_EVE]) {
    it(`${date}: lessons after O Gladsome Light, the Epistle and Gospel after them, no prokeimenon, the Aposticha before St Simeon`, async () => {
      const base = (await service(date)).blocks;
      const json = await service(date, `&translation=${JUR}`);
      const ant = json.blocks, rep = json.jurisdictionPropers;
      assert.equal(rep.status, 'store');
      assert.deepEqual(rep.missingKeeps, []);
      assert.equal(rep.notPlaced, undefined);
      assert.deepEqual(rep.inserted.map(i => i.section), [OT_SECTION, EPISTLE_SECTION, GOSPEL_SECTION, 'Aposticha']);
      // The base evening: no lessons, no Epistle or Gospel, no Aposticha; a prokeimenon after O Gladsome Light.
      for (const s of [OT_SECTION, EPISTLE_SECTION, GOSPEL_SECTION, 'Aposticha']) assert.equal(first(base, s), -1, `base ${s}`);
      const baseAfterLight = base[last(base, 'Gladsome Light') + 1].section;
      assert.equal(baseAfterLight, 'Evening Prokeimenon');
      const baseAfterProk = base[last(base, 'Evening Prokeimenon') + 1].section;
      // Antiochian: O Gladsome Light | lessons | Epistle | Gospel | what followed the base's prokeimenon.
      assert.equal(first(ant, 'Evening Prokeimenon'), -1, 'no prokeimenon');
      assert.equal(first(ant, OT_SECTION), last(ant, 'Gladsome Light') + 1);
      assert.equal(first(ant, EPISTLE_SECTION), last(ant, OT_SECTION) + 1);
      assert.equal(first(ant, GOSPEL_SECTION), last(ant, EPISTLE_SECTION) + 1);
      assert.equal(ant[last(ant, GOSPEL_SECTION) + 1].section, baseAfterProk);
      assert.equal(last(ant, 'Aposticha') + 1, first(ant, 'Nunc Dimittis'));
      assert.ok(first(ant, 'Aposticha') > last(ant, 'Litany of Completion'));
      // The lessons' words: the KJV, credited to it, inside the jurisdiction's blocks.
      const texts = ant.filter(b => [OT_SECTION, EPISTLE_SECTION, GOSPEL_SECTION].includes(b.section) && /-text$/.test(b.id));
      assert.equal(texts.length, 6);
      for (const b of texts) assert.equal(b.translation, LABEL);
      // Everything before the Entrance is the base's, block for block.
      const upTo = (bs) => bs.slice(0, first(bs, 'Lord, I Have Cried')).map(b => b.id);
      assert.deepEqual(upTo(ant), upTo(base));
    });

    it(`${date}: the OCA and Tyler renders take nothing from the file`, async () => {
      for (const q of ['', `&translation=${TYLER}`]) {
        const json = await service(date, q);
        assert.equal(json.jurisdictionPropers ?? null, null, q || 'base');
        for (const s of [OT_SECTION, EPISTLE_SECTION, GOSPEL_SECTION]) assert.equal(first(json.blocks, s), -1, `${q || 'base'} ${s}`);
        assert.ok(first(json.blocks, 'Evening Prokeimenon') >= 0, `${q || 'base'} prokeimenon`);
        assert.ok(!json.blocks.some(b => String(b.source || '').endsWith('-propers')), `${q || 'base'} no propers block`);
      }
    });
  }
});

// ── WEV-5: the line readers, the date options, the KJV names, corpus-run ─────
// (each guard the converter adds, broken one at a time by
// scripts/falsify-guards.js, fails one of these)

describe('WEV-5: what each part of the weekend-Eve file may hold', () => {
  const { run, P, I, SPK, VERSE, GLORY, H } = require('../fixtures/antiochian/read-files');
  const convert = (text, o = {}) => toPropers(text, '2 Nativity VESP.rtf', { date: NATIVITY_EVE, ...NO_PROV, ...o });
  const swap = (from, to) => {
    const src = weekendEve().toString();
    assert.ok(src.includes(from), 'the fixture holds the part');
    return src.replace(from, to);
  };
  const GOSPEL_TITLE = SPK('Priest', run('The reading from the Holy Gospel according to St. Luke. (2:1-3)'));
  // The fixture's made-up lesson words (test/fixtures/antiochian/vesp-files.js weekendEve).
  const BODY = (w) => `GUIDE ${w} lesson alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho`;
  const gospelOf = (text) => convert(text).sections[GOSPEL_SECTION];
  /** The fixture with its whole Gospel replaced by these paragraphs. */
  const gospel = (...paras) => {
    const src = weekendEve().toString();
    const a = src.indexOf(H('THE GOSPEL')), b = src.indexOf(H('THE LITANY OF FERVENT SUPPLICATION'));
    assert.ok(a > 0 && b > a);
    return src.slice(0, a) + H('THE GOSPEL') + paras.join('') + src.slice(b);
  };

  it('the troparion: a refrain with no words, or a deacon\'s line, stops the run', () => {
    assert.throws(() => convert(swap(P('Refrain: eve refrain one words'), P('Refrain:'))), /a refrain with no words under "TROPARION IN TONE SIX"/);
    assert.throws(() => convert(swap(P('Refrain: eve refrain one words'), `${SPK('Deacon', run('deacon words'))}${P('Refrain: eve refrain one words')}`)),
      /the deacon's line under "TROPARION IN TONE SIX": this shape is not built/);
  });

  it('a troparion printed without its refrain: the stichoi after it have none to sing (never the one before)', () => {
    assert.throws(() => convert(swap(P('(Refrain) …eve refrain two words'), '')),
      /missing: the refrain the verses under "STICHOI FROM PSALM 92 IN TONE FIVE" call for/);
  });

  it('the stichoi: "+" lines (also in italics), a numbered Verse, a rubric kept out, anything else refused', () => {
    const f = convert(swap(P('+ second stichos words (Refrain)'),
      `${I('(a rubric for the stichoi)')}${I('+ italic stichos words (Refrain)')}${VERSE(3, 'numbered stichos words (Refrain)')}${P('+ unrefrained stichos words')}`));
    const ot = f.sections[OT_SECTION];
    const at = (t) => ot.findIndex(b => b.text === t);
    for (const t of ['italic stichos words', 'numbered stichos words', 'unrefrained stichos words']) {
      assert.equal(ot[at(t)].type, 'verse', t);
    }
    assert.equal(ot[at('italic stichos words') + 1].role, 'refrain');
    assert.equal(ot[at('numbered stichos words') + 1].role, 'refrain');
    // No "(Refrain)": no refrain after it; the Glory troparion follows.
    assert.equal(ot[at('unrefrained stichos words') + 1].type, 'rubric');
    assert.ok(!ot.some(b => /a rubric for the stichoi/.test(b.text)));
    assert.ok(f.instructions.some(i => i.text === '(a rubric for the stichoi)'));
    assert.throws(() => convert(swap(P('+ second stichos words (Refrain)'), P('a plain line words'))),
      /the stichoi: a line that is not a "\+" verse under "STICHOI FROM PSALM 86 IN TONE SIX"/);
  });

  it('the Gospel: a title with no speaker and its reference on the next line; a rubric beside it kept out', () => {
    const g = gospelOf(swap(GOSPEL_TITLE,
      `${I('The reading from the Gospel is the priest\'s (a rubric before the title).')}${P('The reading from the Holy Gospel according to St. Luke.')}${P('(2:1-3)')}${I('(a rubric after the title)')}`));
    const by = Object.fromEntries(g.map(b => [b.id, b]));
    // (the title's closing stop goes when the reference is joined to it, as for the Old Testament lessons)
    assert.deepEqual([by['j-gos-title'].text, by['j-gos-title'].speaker, by['j-gos-ref'].text],
      ['The reading from the Holy Gospel according to St. Luke', 'priest', '2:1-3']);
    assert.equal(by['j-gos-text'].text, kjv('LUK', '2:1-3'));
    assert.deepEqual(g.filter(b => /-before-/.test(b.id)).map(b => b.speaker), ['deacon', 'priest', 'choir']);
    assert.ok(!g.some(b => /a rubric/.test(b.text)));
  });

  it('the Gospel: a lesson printed with no speaker is the lesson; its reference only straight after the title', () => {
    const g = gospelOf(swap(SPK('Priest', run(BODY('gospel'))), P(BODY('gospel'))));
    assert.equal(g.find(b => b.id === 'j-gos-text').text, kjv('LUK', '2:1-3'));
    // A title with no reference, then a line, then "(ref)": not its reference; the run stops.
    const noRef = 'The reading from the Holy Gospel according to St. Luke.';
    assert.throws(() => convert(swap(GOSPEL_TITLE, `${SPK('Priest', run(noRef))}${SPK('Choir', run('glory words'))}${P('(2:1-3)')}`)),
      /the Gospel: no \(reference\) in its title/);
    // … or straight after the lesson.
    assert.throws(() => convert(gospel(SPK('Priest', run(noRef)), SPK('Priest', run('lesson words')), P('(2:1-3)'), SPK('Choir', run('glory words')))),
      /the Gospel: no \(reference\) in its title/);
  });

  it('the Gospel read by its title\'s speaker: a deacon\'s title, the deacon\'s lesson', () => {
    const g = convert(gospel(SPK('Deacon', run('The reading from the Holy Gospel according to St. Luke. (2:1-3)')),
      SPK('Choir', run('glory words')), SPK('Deacon', run('lesson words')), SPK('Choir', run('glory words')))).sections[GOSPEL_SECTION];
    assert.deepEqual(g.map(b => [b.id, b.speaker]), [['j-gos-title', 'deacon'], ['j-gos-after-0', 'choir'], ['j-gos-ref', null],
      ['j-gos-text', 'deacon'], ['j-gos-end-0', 'choir']]);
  });

  it('the Gospel: a line no Gospel has stops the run', () => {
    assert.throws(() => convert(swap(GOSPEL_TITLE, `${P('a line before the title')}${GOSPEL_TITLE}`)),
      /the Gospel: a line before "The reading from" that is not a speaker's/);
    assert.throws(() => convert(swap(GOSPEL_TITLE, `${GOSPEL_TITLE}${GLORY('Glory placeholder.')}`)),
      /the Gospel: a doxology line where no such line belongs/);
    assert.throws(() => convert(swap(SPK('Priest', run(BODY('gospel'))), `${SPK('Priest', run(BODY('gospel')))}${GLORY('Glory placeholder.')}`)),
      /the Gospel: a doxology line where no such line belongs/);
    // A plain line after the answer that closes the Gospel.
    const src = weekendEve().toString();
    const close = src.lastIndexOf(SPK('Choir', run('glory to thee words')));
    const after = src.slice(0, close) + SPK('Choir', run('glory to thee words')) + P('a stray line') + src.slice(close + SPK('Choir', run('glory to thee words')).length);
    assert.throws(() => convert(after), /the Gospel: a text line where no such line belongs/);
  });

  it('the lessons: one with no body, two series with no troparion between, an APOLYTIKION among them', () => {
    assert.throws(() => convert(swap(SPK('Reader', run(BODY('second'))), SPK('Deacon', run('more deacon words')))),
      /missing: Old Testament reading 2/);
    assert.throws(() => convert(swap(H('TROPARION IN TONE SIX'), `${H('THE OLD TESTAMENT READINGS')}${H('TROPARION IN TONE SIX')}`)),
      /a second readings: this shape is not built/);
    // Only the lessons may come again after a troparion.
    assert.throws(() => convert(swap(H('STICHOI FROM PSALM 92 IN TONE FIVE'), `${H('"LORD, I HAVE CRIED" IN TONE TWO')}${P('second lic words')}${H('STICHOI FROM PSALM 92 IN TONE FIVE')}`)),
      /a second lordICall: this shape is not built/);
    assert.throws(() => convert(swap(H('THE EPISTLE'), `${H('APOLYTIKION OF THE SYNTHETIC FEAST IN TONE ONE')}${P('stray apolytikion words')}${H('THE EPISTLE')}`)),
      /not in one run/);
  });

  it('a printed prokeimenon is the evening\'s; an empty one stops the run', () => {
    const f = convert(swap(H('THE OLD TESTAMENT READINGS'), `${H('PROKEIMENON IN TONE SIX')}${I('eve refrain words (thrice)')}${VERSE(1, 'eve prokeimenon verse (Refrain)')}${H('THE OLD TESTAMENT READINGS')}`));
    assert.ok(f.sections['Evening Prokeimenon'].some(b => b.text === 'eve refrain words'));
    assert.throws(() => convert(swap(H('THE OLD TESTAMENT READINGS'), `${H('PROKEIMENON IN TONE SIX')}${H('THE OLD TESTAMENT READINGS')}`)),
      /missing: the prokeimenon/);
  });

  it('no lessons, and a title naming both feasts, stop the run', () => {
    const src = weekendEve().toString();
    const a = src.indexOf('THE OLD TESTAMENT READINGS'), b = src.indexOf('THE EPISTLE');
    assert.throws(() => convert(src.slice(0, a) + src.slice(b)), /missing: the Old Testament readings/);
    assert.throws(() => convert(swap('The Synthetic Nativity of Nobody', 'The Synthetic Nativity and Theophany of Nobody')),
      /the title names nativity and theophany, not the nativity/);
  });

  it('the date options: --date wins over --year; --year is read only for a named Vespers file of a Lord\'s-feast Eve', () => {
    assert.equal(convert(weekendEve(), { year: 2030 }).date, NATIVITY_EVE);
    assert.throws(() => toPropers(weekendEve(), '9 Synthetic Feast VESP.rtf', { year: 2028, ...NO_PROV }), /carries no date: pass --date/);
    assert.throws(() => toPropers(weekendEve(), '3 Nativity ORTHROS.rtf', { year: 2028, ...NO_PROV }), /carries no date: pass --date/);
    assert.throws(() => toPropers(weekendEve(), 'Dec 24 2028 VESP.rtf', { year: 2027, ...NO_PROV }), /--year 2027 disagrees with the file name/);
    // "Great VESPERS" is a Vespers file name only for a Lord's-feast Eve.
    assert.throws(() => toPropers(weekendEve(), 'Ascension Bilingual Great VESPERS FINAL.rtf', { date: NATIVITY_EVE, ...NO_PROV }),
      /is not a Divine Liturgy Variables \(READ\), Vespers \(VESP\)/);
  });
});

describe('WEV-6: the KJV names the Guide gives Old Testament lessons', () => {
  const { bookOfTitle, bookOfName, kjvReading } = require('../../scripts/lib/kjv');
  it('titles: the Septuagint\'s four Books of Kings, the prophets, "Joshua the Son of Nun"; no number, no book', () => {
    const cases = [['The reading from the First Book of Kings.', '1SA'], ['The reading from the Second Book of Kings.', '2SA'],
      ['The reading from the Third Book of Kings.', '1KI'], ['The reading from the Fourth Book of Kings.', '2KI'],
      ['The reading from the Prophecy of Isaiah.', 'ISA'], ['The reading from the book of Judges.', 'JDG'],
      ['The reading from Joshua the Son of Nun.', 'JOS'], ['The Reading from Exodus', 'EXO'],
      ['The reading from Kings.', null], ['The reading from Samuel.', null], ['The reading from the Wisdom of Solomon.', null]];
    for (const [t, b] of cases) assert.equal(bookOfTitle(t), b, t);
    assert.equal(kjvReading('The reading from the Fourth Book of Kings.', '2:6-8').book, '2KI');
  });
  it('inline names: KJV "I/II Kings", the Septuagint\'s "3/4 Kings"; no such number, no book', () => {
    for (const [n, b] of [['I Kings', '1KI'], ['2 Kings', '2KI'], ['III Kings', '1KI'], ['4 Kings', '2KI'], ['IV Kings', '2KI'],
      ['Baruch', 'BAR'], ['Gen', 'GEN'], ['John', 'JHN'], ['Job', 'JOB'], ['4 Luke', null], ['Kings', null]]) {
      assert.equal(bookOfName(n), b, n);
    }
  });
  it('a reference naming another book than its title stops, except Baruch read as Jeremiah\'s prophecy', () => {
    assert.equal(kjvReading('The reading from the Prophecy of Jeremiah', 'Baruch 4:1-2').book, 'BAR');
    assert.throws(() => kjvReading('The reading from Genesis.', 'Baruch 4:1'), /names another book than its title/);
    assert.throws(() => kjvReading('The reading from the Prophecy of Jeremiah', 'Isaiah 9:6'), /names another book than its title/);
  });
});

describe('WEV-7: corpus-run runs a weekend-Eve file for its next weekend Eve, and checks its readings', () => {
  const { spawnSync } = require('node:child_process');
  const { saturdayGreat } = require('../fixtures/antiochian/vesp-files');
  it('the date, the line that says so, the leak check, and a converter from before GL-153', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl153-corpus-'));
    for (const y of ['1999', '2026']) fs.mkdirSync(path.join(dir, y));
    fs.writeFileSync(path.join(dir, '1999', 'Jan 09 1999 VESP.rtf'), saturdayGreat(), 'latin1');
    fs.writeFileSync(path.join(dir, '2026', '2 Nativity VESP.rtf'), weekendEve(), 'latin1');
    const runIt = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian', 'corpus-run.js'), '--dir', dir, '--kind', 'VESP', ...args],
      { encoding: 'utf8' });
    let r = runIt();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /- VESP: 2\/2 converted and checked/);
    assert.match(r.stdout, /- run for the next weekend Eve of the Nativity or Theophany \(GL-153\): 1 file\(s\): 2026\/2 Nativity VESP\.rtf → 2028-12-24\n/);
    assert.match(r.stdout, /- scripture \(GL-152\): 0\/1 converted READ\/ORTHROS\/VESP files hold the Guide's reading text \(0 8-word runs; 7 Guide reading paragraphs found in 1 files\)/);
    r = runIt('--year', '1999');
    assert.equal(r.status, 0);
    assert.ok(!/next weekend Eve|scripture/.test(r.stdout), r.stdout);
    // A converter that keeps the Guide's words is caught on this file too.
    const stub = path.join(dir, 'leaky-convert.js');
    fs.writeFileSync(stub, `const real = require(${JSON.stringify(path.join(ROOT, 'scripts', 'antiochian-convert.js'))});
const { readRtf } = require(${JSON.stringify(path.join(ROOT, 'scripts', 'lib', 'rtf-paragraphs.js'))});
module.exports = { provenance: real.provenance, weekendEveDate: real.weekendEveDate, toPropers(buf, name, opts) {
  const p = real.toPropers(buf, name, opts);
  p.notes.push({ heading: 'leak', lines: readRtf(buf).map(x => x.text) });
  return p;
} };
`);
    r = runIt('--converter', stub, '--year', '2026');
    assert.equal(r.status, 1, 'a leak fails the run');
    assert.match(r.stdout, /- scripture \(GL-152\): 1\/1 converted READ\/ORTHROS\/VESP files hold the Guide's reading text \([1-9]\d* 8-word runs;/);
    // A converter with no weekendEveDate gets the folder's year, as before GL-153.
    const old = path.join(dir, 'old-convert.js');
    fs.writeFileSync(old, `const real = require(${JSON.stringify(path.join(ROOT, 'scripts', 'antiochian-convert.js'))});
module.exports = { provenance: real.provenance, toPropers: real.toPropers };
`);
    r = runIt('--converter', old, '--year', '2026');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /the Eve 2026-12-24 is a Thursday/);
    assert.ok(!/next weekend Eve/.test(r.stdout));
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
