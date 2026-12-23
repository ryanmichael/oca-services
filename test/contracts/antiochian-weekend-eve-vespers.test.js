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
