/**
 * Contract (GL-094): the Antiochian Presanctified Liturgy.
 *
 * AOCANA (projects/antiochian-liturgy/research/other-services.md §6, the
 * Guide's Presanctified template and weekly PRESAN files):
 *   - Days: Lenten Wednesdays and Fridays, Holy Monday-Wednesday, and, on a
 *     Lenten weekday, the Thursday of the Great Canon, St Charalampos (10 Feb),
 *     the Finding of the Forerunner's Head (24 Feb), the Forty Martyrs (9 Mar)
 *     and St Mark (25 Apr).
 *   - Lord, I have cried: 10 stichera; 30 on the fifth Wednesday.
 *   - Kathisma 18; in the fifth week Mon 10, Tue 19, Wed 7, Thu 12, Fri 18.
 *   - "O Gladsome Light" is read.
 *   - No Prayer of St Ephrem after "Let my prayer arise".
 *
 *   PRES-1  The day rule (calendar/liturgy-day.js isPresanctifiedDay with the
 *           jurisdiction) and the fifth week's Kathisma, 2027-2060; the base
 *           and every other jurisdiction keep the base's days.
 *   PRES-2  The route and the day list serve the added days for antiochian
 *           only; the three rubrics hold BY POSITION on the antiochian render
 *           with no file, and the base and Tyler do not move.
 *   PRES-3  The converter (PRESAN): the counts, the refusals, the Kathisma held
 *           to the rule, and the lesson's words never kept.
 *   PRES-4  The template: its parts, and "Let my prayer arise" from it.
 *   PRES-5  A converted file in the store: its sections land by position;
 *           a saint's Epistle, Gospel and Koinonikon (GL-156) too.
 *
 * GL-157, the rest of the template's order (by its part headings):
 *   - no Aposticha, Song of Simeon or troparia;
 *   - the Litany of Fervent Supplication before the Catechumens;
 *   - the Litany for those preparing for Illumination after them, from the
 *     fourth Wednesday;
 *   - Psalm 50 and the Prayer of St Ephrem after "Now the Powers";
 *   - the Lenten post-communion hymn for "We have seen the true Light";
 *   - Psalms 33 and 144 after the Dismissal.
 *   PRES-7  The Illumination day rule, 2027-2060.
 *   PRES-8  The antiochian order BY POSITION with no file (base texts and
 *           placeholders); the base and Tyler keep theirs.
 *   PRES-9  The template's words: the litanies' answers from its markers, the
 *           parts found by heading and position, a converted file landing.
 *
 * Synthetic text only (projects/antiochian-liturgy/CLAUDE.md). The propers
 * store is a temp dir; nothing here reads or writes local-sources/.
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after: afterAll } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { offsetPort } = require('../_shared/port-offset.js');
const { isPresanctifiedDay, presanctifiedKathisma, PRESANCTIFIED_ADDED_DAYS, PRESANCTIFIED_FIFTH_WEEK_KATHISMATA,
  isIlluminationLitanyDay } = require(path.join(ROOT, 'calendar', 'liturgy-day'));
const { getLiturgicalSeason, getDayOfWeek, getWeekOfLent } = require(path.join(ROOT, 'calendar', 'seasons'));
const { getGreatFeastKey } = require(path.join(ROOT, 'calendar', 'fixed-feasts'));
const { toPropers } = require(path.join(ROOT, 'scripts', 'antiochian-convert'));
const { checkPropers } = require(path.join(ROOT, 'scripts', 'antiochian-check'));
const { letMyPrayerFromTemplate, templateSections, litanyResponses } =
  require(path.join(ROOT, 'scripts', 'lib', 'antiochian-presanctified'));
const { kjvReading, rewriteReadings, LABEL: KJV } = require(path.join(ROOT, 'scripts', 'lib', 'kjv'));
const { templateParts } = require(path.join(ROOT, 'scripts', 'antiochian', 'presanctified-template'));
const { getOverlayRubrics } = require(path.join(ROOT, 'server-lib', 'overlays', 'rubrics'));
const REGISTRY = require(path.join(ROOT, 'data', 'rubric-registry.json'));
const F = require('../fixtures/antiochian/presan-files');

const PORT  = offsetPort(3263); // distinct: enforced by test/contracts/port-ledger.test.js
const JUR   = 'antiochian';
const TYLER = 'st-john-damascus-tyler';
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), 'gl094-propers-'));
const D = (s) => new Date(`${s}T12:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);

// 2027: Clean Monday 15 Mar, Pascha 2 May.
const WED_1      = '2027-03-17';   // first Wednesday
const FIFTH_WED  = '2027-04-14';   // the fifth Wednesday: Kathisma 7
const GREAT_CANON = '2027-04-15';  // the Thursday of the Great Canon: antiochian only, Kathisma 12
const FIFTH_FRI  = '2027-04-16';
const FOURTH_TUE = '2027-04-06';   // not a Presanctified day; the Illumination litany not yet
const FOURTH_WED = '2027-04-07';   // the Illumination litany's first day
const SAINT_DAY  = '2028-03-09';   // the Forty Martyrs on the Thursday of the second week (Clean Monday 2028-02-28)

const template = () => ({ parts: templateParts(Buffer.from(F.template())).parts });
const TEMPLATE_KEYS = ['oLordIHaveCried', 'letMyPrayerArise', 'prayerOfStEphraimTheSyrian',
  'litanyOfFerventSupplication', 'litanyForTheCatechumens', 'litanyForThosePreparingForIllumination',
  'nowThePowersOfHeaven', 'psalm50', 'prayerOfStEphraimTheSyrian-2', 'psalm33', 'psalm33-2',
  'lentenPostCommunionHymn', 'dismissal', 'psalm33-3', 'psalm144'];
const convert = (opts, name, extra = {}) => toPropers(F.weekly(opts), name, { presanctifiedTemplate: null, ...extra });
const allStrings = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (v instanceof Object) Object.values(v).forEach(x => allStrings(x, out));
  return out;
};

// ── PRES-1 ───────────────────────────────────────────────────────────────────

describe('PRES-1: the day rule (GL-094)', () => {
  it('only antiochian adds days; its saints are the template\'s four', () => {
    assert.deepEqual(Object.keys(PRESANCTIFIED_ADDED_DAYS), [JUR]);
    assert.deepEqual([...PRESANCTIFIED_ADDED_DAYS.antiochian.saints].sort(), ['2-10', '2-24', '3-9', '4-25']);
  });

  it('pinned days: the added ones for antiochian only, the rest unchanged', () => {
    const cases = [
      // [date, base, antiochian, why]
      [WED_1, true, true, 'a Lenten Wednesday'],
      [FIFTH_FRI, true, true, 'a Lenten Friday'],
      [GREAT_CANON, false, true, 'the Thursday of the Great Canon'],
      ['2027-04-13', false, false, 'the fifth Tuesday'],
      ['2027-03-09', false, false, 'the Forty Martyrs in Cheesefare week: not Lent'],
      ['2028-03-09', false, true, 'the Forty Martyrs on the second Thursday'],
      ['2028-03-30', false, true, 'the Great Canon, 2028'],
      ['2031-02-24', false, true, 'the Finding of the Head on Clean Monday'],
      ['2024-04-25', false, true, 'St Mark on the sixth Thursday'],
      ['2029-02-24', false, false, 'the Finding of the Head on a Saturday'],
      ['2030-04-25', false, false, 'St Mark on Holy Thursday'],
      ['2027-04-26', true, true, 'Holy Monday'],
    ];
    for (const [date, base, ant, why] of cases) {
      assert.equal(isPresanctifiedDay(D(date), 'new'), base, `${date} base (${why})`);
      assert.equal(isPresanctifiedDay(D(date), 'new', { jurisdiction: JUR }), ant, `${date} antiochian (${why})`);
    }
  });

  it('2027-2060: antiochian = base + exactly the added Lenten weekdays; other jurisdictions = base', () => {
    const added = PRESANCTIFIED_ADDED_DAYS.antiochian;
    const addedSeen = new Set();
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2061, 0, 1); t += 864e5) {
      const d = new Date(t + 12 * 36e5);
      const base = isPresanctifiedDay(d, 'new');
      for (const j of [null, 'oca', 'rocor', 'nobody']) {
        assert.equal(isPresanctifiedDay(d, 'new', { jurisdiction: j }), base, `${iso(d)} ${j}`);
      }
      const dow = getDayOfWeek(d);
      const want = base || (getLiturgicalSeason(d) === 'greatLent' && !['saturday', 'sunday'].includes(dow)
        && !getGreatFeastKey(d, 'new')
        && (added.saints.has(`${d.getUTCMonth() + 1}-${d.getUTCDate()}`) || (dow === 'thursday' && getWeekOfLent(d) === 5)));
      if (want && !base) addedSeen.add(dow === 'thursday' && getWeekOfLent(d) === 5 ? 'greatCanon' : `${d.getUTCMonth() + 1}-${d.getUTCDate()}`);
      assert.equal(isPresanctifiedDay(d, 'new', { jurisdiction: JUR }), want, `${iso(d)} antiochian`);
    }
    // Every kind of added day falls in these years but St Charalampos: on the
    // New Calendar Clean Monday (Pascha - 48) is never before 15 February.
    assert.deepEqual([...addedSeen].sort(), ['2-24', '3-9', '4-25', 'greatCanon']);
  });

  it('the fifth week\'s Kathisma: the table when on, 18 otherwise', () => {
    assert.deepEqual(PRESANCTIFIED_FIFTH_WEEK_KATHISMATA, { monday: 10, tuesday: 19, wednesday: 7, thursday: 12, friday: 18 });
    const week5 = ['2027-04-12', '2027-04-13', '2027-04-14', '2027-04-15', '2027-04-16'];
    assert.deepEqual(week5.map(s => presanctifiedKathisma(D(s), { fifthWeek: true })), [10, 19, 7, 12, 18]);
    assert.deepEqual(week5.map(s => presanctifiedKathisma(D(s))), [18, 18, 18, 18, 18]);
    // The fourth and sixth weeks keep 18 with the knob on.
    assert.equal(presanctifiedKathisma(D('2027-04-07'), { fifthWeek: true }), 18);
    assert.equal(presanctifiedKathisma(D('2027-04-21'), { fifthWeek: true }), 18);
    // The fifth week's Saturday and Sunday are in no table: 18.
    assert.equal(presanctifiedKathisma(D('2027-04-17'), { fifthWeek: true }), 18);
    assert.equal(presanctifiedKathisma(D('2027-04-18'), { fifthWeek: true }), 18);
  });
});

// ── The server (PRES-2, PRES-5) ──────────────────────────────────────────────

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

async function render(date, translation = null) {
  const r = await get(`/api/presanctified?date=${date}${translation ? `&translation=${translation}` : ''}`);
  assert.equal(r.status, 200, `/api/presanctified ${date} ${translation}: ${r.status}`);
  return r.json.blocks;
}

/** The section names in render order, runs collapsed. */
const sections = (bs) => bs.reduce((out, b) => (out[out.length - 1] === b.section ? out : [...out, b.section]), []);
/** The section that follows the last block of `name`. */
const after = (bs, name) => {
  const last = bs.map(b => b.section).lastIndexOf(name);
  assert.ok(last >= 0, `no ${name}`);
  return bs[last + 1] && bs[last + 1].section;
};

/** A converted synthetic file, written into the temp store under its date. */
function store(propers) {
  const dir = path.join(STORE, JUR, 'presanctified');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${propers.date}.json`), JSON.stringify(propers));
}

before(async () => {
  store(convert({}, 'Mar 24 2027 PRESAN.rtf', { presanctifiedTemplate: template() }));
  store(convert({ penitential: true, kathisma: ['SEVENTH', 46] }, 'Apr 14 2027 PRESAN.rtf'));
  store(convert({}, 'Apr 07 2027 PRESAN.rtf', { presanctifiedTemplate: template() }));
  store(convert({ saint: true, usualKoinonikon: true }, 'Mar 09 2028 PRESAN.rtf'));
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
afterAll(() => {
  if (serverProcess) serverProcess.kill();
  fs.rmSync(STORE, { recursive: true, force: true });
});

// ── PRES-2 ───────────────────────────────────────────────────────────────────

describe('PRES-2: the route, the day list and the rubrics (GL-094)', () => {
  it('the knobs are registry booleans, default off; antiochian turns them all on, Tyler none', () => {
    const want = ['omitEphremAfterLetMyPrayer', 'gladsomeLightRead', 'fifthWeekKathismata',
      // GL-157
      'omitApostichaToTroparia', 'ferventSupplication', 'illuminationLitany', 'psalm50AfterNowThePowers',
      'lentenPostCommunionHymn', 'psalmsAfterDismissal'];
    for (const k of want) {
      const def = Object.values(REGISTRY.rubrics).find(r => r.namespace === `presanctified.${k}`);
      assert.ok(def, `registry: presanctified.${k}`);
      assert.equal(def.type, 'boolean');
      assert.equal(def.default, false);
      assert.deepEqual(def.appliesTo, ['presanctified']);
      assert.equal(getOverlayRubrics(JUR).presanctified[k], true, `antiochian ${k}`);
      assert.notEqual((getOverlayRubrics(TYLER).presanctified || {})[k], true, `Tyler ${k}`);
    }
  });

  it('the Great Canon Thursday: served for antiochian, 404 for the base and Tyler', async () => {
    assert.equal((await get(`/api/presanctified?date=${GREAT_CANON}`)).status, 404);
    assert.equal((await get(`/api/presanctified?date=${GREAT_CANON}&translation=${TYLER}`)).status, 404);
    assert.equal((await get(`/api/presanctified?date=${GREAT_CANON}&translation=${JUR}`)).status, 200);
  });

  it('the day list offers it on the same days the route serves', async () => {
    const days = async (t) => {
      const r = await get(`/api/days?from=${FIFTH_WED}&to=${FIFTH_FRI}${t ? `&translation=${t}` : ''}`);
      assert.equal(r.status, 200);
      const list = Array.isArray(r.json.days) ? r.json.days : Object.values(r.json.days || r.json);
      return list.map(d => d.services.presanctified);
    };
    assert.deepEqual(await days(null), [true, false, true]);
    assert.deepEqual(await days(TYLER), [true, false, true]);
    assert.deepEqual(await days(JUR), [true, true, true]);
  });

  it('no Prayer of St Ephrem after "Let my prayer arise" for antiochian; the base and Tyler keep it there', async () => {
    for (const date of [WED_1, FIFTH_FRI]) {
      const ant = await render(date, JUR);
      // GL-157 says it after "Now the Powers" instead (PRES-8).
      const lmpToNp = (bs) => sections(bs).slice(sections(bs).indexOf('Let My Prayer Arise'),
        sections(bs).indexOf('Now the Powers of Heaven'));
      assert.equal(lmpToNp(ant).includes('Prayer of St. Ephrem'), false, `${date} antiochian`);
      assert.notEqual(after(ant, 'Let My Prayer Arise'), 'Prayer of St. Ephrem');
      for (const t of [null, TYLER]) {
        const bs = await render(date, t);
        assert.equal(after(bs, 'Let My Prayer Arise'), 'Prayer of St. Ephrem', `${date} ${t || 'base'}`);
        assert.equal(bs.some(b => /^ephrem-np-/.test(b.id)), false, `${date} ${t || 'base'}: not again after "Now the Powers"`);
      }
    }
  });

  it('"O Gladsome Light" is read by the reader for antiochian, sung by the choir otherwise, after the Entrance', async () => {
    for (const [t, speaker] of [[JUR, 'reader'], [null, 'choir'], [TYLER, 'choir']]) {
      const bs = await render(WED_1, t);
      const at = bs.findIndex(b => b.id === 'gladsome-light');
      assert.ok(at > 0);
      assert.equal(bs[at - 1].section, 'The Entrance');
      assert.equal(bs[at].speaker, speaker, `${t || 'base'}`);
    }
  });

  it('the fifth week\'s Kathisma for antiochian (7 on the Wednesday, 12 on the Thursday), 18 otherwise', async () => {
    const kathisma = (bs) => {
      const i = bs.findIndex(b => b.section === 'Kathisma');
      assert.equal(bs[i - 1].section, 'The Peace Litany', 'the Kathisma follows the Great Litany');
      return bs[i].id;
    };
    assert.equal(kathisma(await render(FIFTH_WED, JUR)), 'k7-rubric');
    assert.equal(kathisma(await render(GREAT_CANON, JUR)), 'k12-rubric');
    assert.equal(kathisma(await render(FIFTH_FRI, JUR)), 'k18-rubric');
    assert.equal(kathisma(await render(WED_1, JUR)), 'k18-rubric');
    for (const t of [null, TYLER]) {
      assert.equal(kathisma(await render(FIFTH_WED, t)), 'k18-rubric', `${t || 'base'} fifth Wednesday`);
    }
  });
});

// ── PRES-3 ───────────────────────────────────────────────────────────────────

describe('PRES-3: the converter (GL-094)', () => {
  const wed = convert({}, 'Mar 17 2027 PRESAN.rtf');

  it('a weekday file: its four sections, checked clean', () => {
    assert.equal(wed.service, 'presanctified');
    assert.equal(wed.date, WED_1);
    assert.deepEqual(Object.keys(wed.sections), ['Lord, I Have Cried', 'Evening Prokeimenon', 'Dismissal']);
    assert.deepEqual(checkPropers(wed).errors, []);
    assert.deepEqual(wed.stichera, { count: 10, firstVerse: 10, penitential: false });
    assert.deepEqual(wed.gladsomeLight, { read: true });
    assert.deepEqual(convert({ plainReading: false }, 'Mar 17 2027 PRESAN.rtf').gladsomeLight, { read: false });
  });

  it('Lord, I have cried: Verse 10…1, each followed by its sticheron, after the base\'s refrain and psalms', () => {
    const lic = wed.sections['Lord, I Have Cried'];
    assert.deepEqual(lic.slice(1, 4), [{ keep: 'lic-refrain' }, { keep: 'ps140' }, { keep: 'ps141' }]);
    const verses = lic.map((b, i) => [b, i]).filter(([b]) => b.type === 'verse');
    assert.deepEqual(verses.map(([b]) => b.n), F.TEN);
    for (const [b, i] of verses) assert.equal(lic[i + 1].type, 'hymn', `verse ${b.n}`);
    // The Entrance's "Wisdom" printed after the theotokion stays the base's.
    assert.equal(lic.some(b => b.speaker === 'deacon'), false);
  });

  it('the fifth Wednesday: thirty stichera, ten before Verse 10', () => {
    const f = convert({ penitential: true, kathisma: ['SEVENTH', 46] }, 'Apr 14 2027 PRESAN.rtf');
    assert.deepEqual(f.stichera, { count: 30, firstVerse: 10, penitential: true });
    const lic = f.sections['Lord, I Have Cried'];
    assert.equal(lic.filter(b => b.type === 'hymn' && !b.role).length, 30);
    const v10 = lic.findIndex(b => b.type === 'verse' && b.n === 10);
    assert.equal(lic.slice(0, v10).filter(b => b.type === 'hymn').length, 10);
    assert.deepEqual(f.kathisma, { printed: 7, rule: 7 });
  });

  it('refuses a count the rule does not give', () => {
    assert.throws(() => convert({ verses: [9, 8, 7, 6, 5, 4, 3, 2, 1] }, 'Mar 17 2027 PRESAN.rtf'), /start at Verse 9, not 10/);
    assert.throws(() => convert({ penitential: true }, 'Mar 17 2027 PRESAN.rtf'), /before Verse 10 outside the fifth Wednesday/);
    assert.throws(() => convert({ penitential: true, verses: [10, 9, 8, 7, 6, 5, 4, 3, 2] }, 'Apr 14 2027 PRESAN.rtf'), /not Verse 10…1/);
    // Six on a fifth Friday: only the Guide's 2018-2020 editions print it.
    assert.throws(() => convert({ verses: [6, 5, 4, 3, 2, 1] }, 'Apr 16 2027 PRESAN.rtf'), /start at Verse 6, not 10/);
    assert.equal(convert({ verses: [6, 5, 4, 3, 2, 1] }, 'Apr 12 2019 PRESAN.rtf').stichera.count, 6);
    assert.throws(() => convert({ verses: [6, 5, 4, 3, 2, 1] }, 'Apr 10 2019 PRESAN.rtf'), /start at Verse 6/);   // a Wednesday
    assert.throws(() => convert({ verses: [8, 7, 6, 5, 4, 3, 2, 1] }, 'Apr 12 2019 PRESAN.rtf'), /start at Verse 8/); // 6 in week 5
  });

  it('holds the printed Kathisma to the rule', () => {
    assert.throws(() => convert({ kathisma: ['EIGHTEENTH', 119] }, 'Apr 14 2027 PRESAN.rtf', {}), /reads Kathisma 18; the rule gives 7/);
    assert.throws(() => convert({ kathisma: ['TWELFTH', 85] }, 'Mar 17 2027 PRESAN.rtf'), /reads Kathisma 12; the rule gives 18/);
    assert.deepEqual(convert({ kathisma: ['TWELFTH', 85] }, 'Apr 15 2027 PRESAN.rtf').kathisma, { printed: 12, rule: 12 });
  });

  it('the readings: printed announcements, title, reference and a placeholder; never the lesson\'s words', () => {
    const ot = wed.sections['Evening Prokeimenon'];
    assert.deepEqual(ot.filter(b => /-title$/.test(b.id)).map(b => b.text), ['The Reading from Genesis.', 'The Reading from Proverbs.']);
    assert.deepEqual(ot.filter(b => /-text$/.test(b.id)).map(b => b.text), ['[Genesis 1:1-5]', '[Proverbs 1:1-6]']);
    // Each reading: label, its announcements, the title, "attend", the reference, the placeholder.
    const at = (id) => ot.findIndex(b => b.id === id);
    assert.ok(at('j-ot-2-label') > at('j-ot-1-text'));
    assert.ok(at('j-ot-1-title') < at('j-ot-1-after-0') && at('j-ot-1-after-0') < at('j-ot-1-ref') && at('j-ot-1-ref') < at('j-ot-1-text'));
    assert.deepEqual(ot.filter(b => /^j-ot-1-before-/.test(b.id)).map(b => `${b.type}/${b.speaker}`),
      ['prayer/deacon', 'prayer/reader', 'verse/reader', 'prayer/deacon']);
    assert.deepEqual(ot.filter(b => /^j-ot-2-before-/.test(b.id)).map(b => b.speaker), ['reader', 'reader', 'priest', 'priest']);
    assert.deepEqual(ot.filter(b => /-after-/.test(b.id)).map(b => b.speaker), ['deacon', 'deacon']);
    assert.deepEqual(wed.readings.map(r => r.paragraphs), [2, 2]);
    for (const f of [wed, convert({ saint: true }, 'Mar 09 2028 PRESAN.rtf')]) {
      const held = allStrings({ ...f, _input: null }).join('\n');
      assert.doesNotMatch(held, /synthetic lesson \d words|epistle words never kept|gospel words never kept/);
    }
  });

  it('a rubric set upright among the announcements is an instruction, never a speaker\'s line', () => {
    const f = convert({ uprightRubric: true }, 'Mar 17 2027 PRESAN.rtf');
    const ot = f.sections['Evening Prokeimenon'];
    assert.equal(ot.some(b => /remain synthetic standing/.test(b.text || '')), false);
    assert.deepEqual(ot.filter(b => /^j-ot-2-before-/.test(b.id)).map(b => b.speaker), ['reader', 'reader', 'priest', 'priest']);
    assert.ok(f.instructions.some(i => /remain synthetic standing/.test(i.text)));
    // "Command!" (one word, no speaker) stays the reader's.
    assert.equal(ot.find(b => b.text === 'Synthetic command!').speaker, 'reader');
  });

  it('a saint\'s Epistle and Gospel (GL-156): the template\'s order, the KJV\'s words, placed after "Let my prayer arise"', () => {
    const f = convert({ saint: true, passages: true }, 'Mar 09 2028 PRESAN.rtf');
    const shape = (sec) => f.sections[sec].map(b => `${b.id}/${b.type}/${b.speaker}`);
    // THE EPISTLE: attend, the prokeimenon, wisdom; the reference and title;
    // attend; the lesson (one block: two printed paragraphs); peace, alleluia.
    assert.deepEqual(shape('Epistle Reading'), ['j-ep-label/rubric/null',
      'j-ep-before-0/prayer/deacon', 'j-ep-before-1/prayer/reader', 'j-ep-before-2/prayer/deacon',
      'j-ep-ref/rubric/null', 'j-ep-title/prayer/priest', 'j-ep-attend-0/prayer/deacon',
      'j-ep-text/prayer/reader', 'j-ep-after-0/prayer/priest', 'j-ep-after-1/response/choir']);
    // THE GOSPEL: wisdom, peace and its answer; the reference and title; the
    // glory and attend; the lesson the priest reads; the glory.
    assert.deepEqual(shape('Gospel Reading'), ['j-gos-label/rubric/null',
      'j-gos-before-0/prayer/deacon', 'j-gos-before-1/prayer/priest', 'j-gos-before-2/response/choir',
      'j-gos-ref/rubric/null', 'j-gos-title/prayer/priest', 'j-gos-attend-0/response/choir',
      'j-gos-attend-1/prayer/deacon', 'j-gos-text/prayer/priest', 'j-gos-after-0/response/choir']);
    const byId = (sec, id) => f.sections[sec].find(b => b.id === id);
    assert.equal(byId('Epistle Reading', 'j-ep-before-1').text, 'synthetic saint prokeimenon words');
    assert.equal(byId('Epistle Reading', 'j-ep-label').text, 'The Epistle (For the Synthetic Martyrs):');
    assert.deepEqual([byId('Epistle Reading', 'j-ep-ref').text, byId('Epistle Reading', 'j-ep-title').text],
      ['12:1-10', 'The reading from the Epistle of St. Paul to the Hebrews.']);
    assert.deepEqual([byId('Gospel Reading', 'j-gos-ref').text, byId('Gospel Reading', 'j-gos-title').text],
      ['20:1-16', 'The reading from the Holy Gospel according to St. Matthew.']);
    // The words: the King James Version's for the reference, tagged so.
    for (const [sec, id, title, ref] of [['Epistle Reading', 'j-ep-text', 'The reading from the Epistle of St. Paul to the Hebrews', '12:1-10'],
      ['Gospel Reading', 'j-gos-text', 'The reading from the Holy Gospel according to St. Matthew', '20:1-16']]) {
      const b = byId(sec, id), kjv = kjvReading(title, ref);
      assert.equal(b.text, kjv.text);
      assert.equal(b.translation, KJV);
      assert.match(b._source, /^King James Version \(public domain\)/);
    }
    assert.deepEqual(f.scripture, { translation: KJV, readings: [
      { section: 'Epistle Reading', book: 'HEB', ref: '12:1-10', verses: 10 },
      { section: 'Gospel Reading', book: 'MAT', ref: '20:1-16', verses: 16 }] });
    assert.deepEqual(f.placement, [{ section: 'Epistle Reading', after: 'Let My Prayer Arise' },
      { section: 'Gospel Reading', after: 'Epistle Reading' }]);
    // rewriteReadings reads the same sections and changes nothing.
    const again = JSON.parse(JSON.stringify(f));
    assert.deepEqual(rewriteReadings(again).errors, []);
    assert.deepEqual(again.sections, f.sections);
    // Instructions stay out of the text; the endnote is a note; the readings are the older heading's.
    assert.ok(f.instructions.some(i => i.text === 'A synthetic rubric at the Gospel.'));
    assert.deepEqual(f.notes.map(n => n.lines), [['synthetic endnote words']]);
    assert.equal(f.readings.length, 2, 'the older heading, THE OLD TESTAMENT PASSAGES');
    assert.deepEqual(f.unplaced, []);
    assert.deepEqual(checkPropers(f).errors, []);
    // A Gospel lesson labelled "Priest:" (as the real files print it) reads the same.
    const labelled = convert({ saint: true, gospelLesson: 'priest' }, 'Mar 09 2028 PRESAN.rtf');
    assert.deepEqual(labelled.sections['Gospel Reading'], f.sections['Gospel Reading']);
    // A title with no speaker is the one who reads it.
    const plainTitle = convert({ saint: true, epistleTitle: 'plain' }, 'Mar 09 2028 PRESAN.rtf');
    assert.equal(plainTitle.sections['Epistle Reading'].find(b => b.id === 'j-ep-title').speaker, 'reader');
    // A lesson with nothing after it: the section ends with the lesson.
    const last = convert({ saint: true, refuse: 'lessonLast' }, 'Mar 09 2028 PRESAN.rtf').sections['Gospel Reading'];
    assert.equal(last.at(-1).id, 'j-gos-text');
    // Unlabelled lines before the title: the reader's when first, else the last speaker's.
    const carried = convert({ saint: true, carry: true }, 'Mar 09 2028 PRESAN.rtf').sections['Epistle Reading'];
    assert.deepEqual(carried.filter(b => /^j-ep-before-/.test(b.id)).map(b => `${b.speaker}:${b.text}`),
      ['reader:Synthetic epistle first!', 'deacon:Synthetic epistle attend!', 'deacon:Synthetic epistle answer!',
        'reader:synthetic saint prokeimenon words', 'deacon:Synthetic epistle wisdom!']);
  });

  it('a saint\'s Koinonikon (GL-156): sung first, then the base\'s "O taste and see"; the usual one printed stays the base\'s', () => {
    const f = convert({ saint: true }, 'Mar 09 2028 PRESAN.rtf');
    assert.deepEqual(f.sections['Communion Hymn'], [
      { id: 'j-koin-rubric-0', type: 'rubric', speaker: null, text: 'The Koinonikon (Communion Hymn) for the Synthetic Martyrs, Tone 1:' },
      { id: 'j-koin-0-0', type: 'hymn', speaker: 'choir', text: 'synthetic koinonikon words' },
      { keep: 'ch-text' }]);
    const two = convert({ saint: true, usualKoinonikon: true }, 'Mar 09 2028 PRESAN.rtf');
    assert.deepEqual(two.sections['Communion Hymn'], f.sections['Communion Hymn']);
    assert.deepEqual(two.unplaced.map(u => [u.heading, u.blocks.map(b => b.text)]),
      [['The Koinonikon (Communion Hymn)', ['synthetic usual koinonikon words']]]);
    // No saint's day: the base's Communion Hymn is untouched.
    assert.equal(convert({}, 'Mar 17 2027 PRESAN.rtf').sections['Communion Hymn'], undefined);
  });

  it('the first Wednesday\'s Compline Gospel stays unplaced: its title and reference, never its words', () => {
    const f = convert({ compline: true }, 'Mar 17 2027 PRESAN.rtf');
    assert.deepEqual(f.unplaced.map(u => [u.heading, u.reading, u.title, u.ref]),
      [['The Wednesday Compline Gospel', 'gospel', 'The reading from the Holy Gospel according to St. Mark', '11:22-26 & Matt 7:7-8']]);
    assert.match(f.unplaced[0].why, /Great Compline/);
    assert.equal(f.sections['Gospel Reading'], undefined);
    assert.equal(f.placement, undefined);
    assert.equal(f.scripture, undefined);
    assert.doesNotMatch(allStrings({ ...f, _input: null }).join('\n'), /compline words never kept/);
    // No title printed: none kept, and nothing refused (it is not placed).
    const untitled = toPropers(F.weekly({ compline: true }).replace('The reading from the Holy Gospel according to St. Mark. (11:22-26 & Matt 7:7-8)',
      'Synthetic compline line.'), 'Mar 17 2027 PRESAN.rtf', { presanctifiedTemplate: null });
    assert.deepEqual(untitled.unplaced.map(u => [u.title, u.ref]), [[null, null]]);
  });

  it('a saint\'s readings refuse what they cannot place', () => {
    const conv = (opts, rtf = F.weekly({ saint: true, ...opts })) => () =>
      toPropers(rtf, 'Mar 09 2028 PRESAN.rtf', { presanctifiedTemplate: null });
    assert.throws(conv({}, F.weekly({ saint: true }).replace('synthetic epistle words never kept, a second paragraph',
      'The reading from the Epistle of St. Paul to the Romans. (1:1-2)')), /two titles under "THE EPISTLE/);
    assert.throws(conv({ refuse: 'noLesson' }), /missing: the lesson of the Epistle/);
    assert.throws(conv({}, F.weekly({ saint: true }).replace('The reading from the Holy Gospel according to St. Matthew. (20:1-16)',
      'Synthetic no title.')), /missing: the title and reference of the Gospel/);
    assert.throws(conv({ refuse: 'secondLesson' }), /the Epistle: a second lesson after the first/);
    assert.throws(conv({ refuse: 'twoEpistles' }), /two Epistles for the day/);
    assert.throws(conv({ refuse: 'twoKoinonika' }), /two saints' Koinonika/);
    // A reference the KJV cannot read stops the run: never the Guide's words.
    assert.throws(conv({}, F.weekly({ saint: true }).replace('(12:1-10)', '(12:1-10 & 13:1)')), /^Error: the Epistle: reference/);
  });

  it('a fifth-week file prints its opening: each fixed part kept, placed in no section', () => {
    const f = convert({ kathisma: ['TWELFTH', 85] }, 'Apr 15 2027 PRESAN.rtf');
    assert.deepEqual(Object.keys(f.fixed), ['psalm103', 'lampLightingPrayers', 'greatLitany', 'kathisma', 'littleLitany', 'entrance', 'phosHilaron']);
    assert.equal(f.fixed.kathisma.blocks.length, 2, 'both psalms, under one key');
    assert.ok(Object.values(f.fixed).every(x => x.placed === false));
  });

  it('the title block: the date, the tone and the day; refused without a Presanctified title', () => {
    assert.equal(wed.headerDate, WED_1);
    assert.equal(wed.tone, 8);
    assert.equal(wed.title, 'Tone 8; Synthetic Weekday in Great Lent');
    assert.deepEqual(wed.commemorations, ['Synthetic commemoration']);
    const untoned = convert({ toneLine: false }, 'Mar 17 2027 PRESAN.rtf');
    assert.equal(untoned.tone, null);
    assert.equal(untoned.title, 'Synthetic Weekday in Great Lent');
    assert.equal(convert({ date: 'Synthetic day' }, 'Mar 17 2027 PRESAN.rtf').headerDate, null);
    assert.equal(convert({ date: 'Smarch 17, 2027' }, 'Mar 17 2027 PRESAN.rtf').headerDate, null);
    assert.throws(() => convert({ title: 'Daily Vespers on' }, 'Mar 17 2027 PRESAN.rtf'), /no "Presanctified" title/);
    assert.throws(() => convert({ title: null, toneLine: null }, 'Mar 17 2027 PRESAN.rtf'), /no title block/);
  });

  it('refuses a file that lacks a part, or prints one the Presanctified has not', () => {
    const c = (opts, name = 'Mar 17 2027 PRESAN.rtf') => () => convert(opts, name);
    assert.throws(c({ theotokion: false }), /missing: the text under "THEOTOKION FROM THE MENAION IN TONE ONE"/);
    assert.throws(c({ readings: false }), /missing: the Old Testament readings/);
    assert.throws(c({ readings: 'empty' }), /missing: the Old Testament readings/);
    assert.throws(c({ dismissal: false }), /missing: the dismissal/);
    assert.throws(c({ dismissal: 'empty' }), /missing: the dismissal/);
    for (const h of ['APOSTICHA FROM THE TRIODION IN TONE ONE', 'APOLYTIKION OF THE SYNTHETIC DAY IN TONE ONE',
      'WEDNESDAY EVENING PROKEIMENON IN TONE FOUR']) {
      assert.throws(() => toPropers(F.weekly().replace('O GLADSOME LIGHT (Plain Reading)', h), 'Mar 17 2027 PRESAN.rtf',
        { presanctifiedTemplate: null }), /Aposticha, troparia or a prokeimenon heading in a Presanctified file/, h);
    }
    // Two Kathismata printed.
    assert.throws(() => toPropers(F.weekly({ kathisma: ['SEVENTH', 46] }).replace('THE LITTLE LITANY', 'TWELFTH KATHISMA, SECOND STASIS'),
      'Apr 14 2027 PRESAN.rtf', { presanctifiedTemplate: null }), /two Kathismata printed \(7, 12\)/);
    // The fifth Wednesday: a verse with no sticheron, or a count that is not thirty.
    assert.throws(c({ penitential: true, skipHymn: 5 }, 'Apr 14 2027 PRESAN.rtf'), /verse 5 has no sticheron after it/);
    assert.throws(c({ penitential: true, penitentialBefore: 9 }, 'Apr 14 2027 PRESAN.rtf'), /29 stichera on the fifth Wednesday, not 30/);
    // The old editions' short Fridays: 6 in the fifth week, 8 in the sixth, and on no other Friday.
    assert.equal(convert({ verses: [8, 7, 6, 5, 4, 3, 2, 1] }, 'Apr 19 2019 PRESAN.rtf').stichera.count, 8);
    assert.throws(c({ verses: [6, 5, 4, 3, 2, 1] }, 'Apr 05 2019 PRESAN.rtf'), /start at Verse 6, not 10/);   // the fourth Friday
    assert.throws(c({ verses: [8, 7, 6, 5, 4, 3, 2, 1] }, 'Apr 05 2019 PRESAN.rtf'), /start at Verse 8, not 10/);
  });

  it('an unlabelled line is the reader\'s when first, else the last speaker\'s', () => {
    const f = convert({ carry: true }, 'Mar 17 2027 PRESAN.rtf');
    const before = f.sections['Evening Prokeimenon'].filter(b => /^j-ot-1-before-/.test(b.id));
    assert.deepEqual(before.slice(0, 3).map(b => [b.text, b.speaker]),
      [['Synthetic first!', 'reader'], ['Synthetic prokeimenon call!', 'deacon'], ['Synthetic answer!', 'deacon']]);
  });

  it('the file\'s provenance fields: the notice, the input record, a transferred day\'s variant', () => {
    assert.match(wed._notice, /Copyright of nobody/);
    assert.equal(wed._input, null);
    assert.equal(wed.variant, null);
    assert.equal(convert({}, 'Mar 17 2027 PRESAN Tr.rtf').variant, 'transfer');
    assert.deepEqual(convert({}, 'Mar 17 2027 PRESAN.rtf', { input: { file: 'x.rtf' } })._input, { file: 'x.rtf' });
  });

  it('the kathisma heading names its number by ordinal; none otherwise', () => {
    const { kathismaNumber } = require(path.join(ROOT, 'scripts', 'lib', 'antiochian-presanctified'));
    assert.equal(kathismaNumber('TWELFTH KATHISMA, FIRST STASIS'), 12);
    assert.equal(kathismaNumber('THE KATHISMA'), null);
  });

  it('the readings refuse what they cannot place', () => {
    const bad = (from, to) => () => toPropers(F.weekly().replace(from, to), 'Mar 17 2027 PRESAN.rtf', { presanctifiedTemplate: null });
    assert.throws(bad('The Reading from Genesis. (1:1-5)', 'The Reading from Genesis.'), /no reference in The First Reading/);
    assert.throws(bad('Synthetic attend!', 'The Reading from Exodus. (2:1-3)'), /two titles in The First Reading/);
    assert.throws(bad('The First Reading', 'Synthetic first'), /a line before "The First Reading"/);
    assert.throws(bad('The Reading from Proverbs. (1:1-6)', 'Synthetic proverbs line'), /the title and reference of Old Testament reading 2/);
    assert.throws(bad('A rubric after the first reading.', 'Deacon: Synthetic early wisdom!'),
      /the deacon's line after the lesson of The First Reading/);
  });

  it('the Dismissal: the printed exchange, whole, with its patron slot', () => {
    const dis = wed.sections.Dismissal;
    assert.deepEqual(dis.map(b => b.speaker), ['priest', 'choir', 'priest', 'choir']);
    assert.equal(dis.some(b => b.keep), false);
    assert.equal(wed.patron.dismissal, true);
  });

  it('refuses a bilingual file (the English one of the same date is read)', () => {
    assert.throws(() => convert({}, 'Mar 17 2027 Bilingual PRESAN.rtf'), /bilingual Presanctified file: not built/);
  });
});

// ── PRES-4 ───────────────────────────────────────────────────────────────────

describe('PRES-4: the template (GL-094)', () => {
  it('splits the template into its parts, a repeated heading numbered', () => {
    const { parts } = templateParts(Buffer.from(F.template()));
    assert.deepEqual(parts.map(p => p.key),
      TEMPLATE_KEYS);
    assert.ok(parts.every(p => p.lines.every(l => !/^A rubric|^The priest moves/.test(l.text))), 'instructions are left out');
  });

  it('"Let my prayer arise": the priest\'s refrain first, the choir\'s refrain after each verse, the people\'s rubric', () => {
    const lmp = letMyPrayerFromTemplate(template());
    assert.deepEqual(lmp.map(b => `${b.type}/${b.speaker}`), [
      'rubric/null', 'hymn/priest',
      ...Array(5).fill(['verse/priest', 'hymn/choir']).flat(),
      'verse/priest', 'verse/priest', 'hymn/choir',
    ]);
    assert.throws(() => letMyPrayerFromTemplate({ parts: templateParts(Buffer.from(F.template({ choirRefrains: 3 }))).parts }),
      /choir's lines, not the verses and refrains/);
    assert.equal(letMyPrayerFromTemplate({ parts: [] }), null);
    assert.equal(letMyPrayerFromTemplate({}), null);
    // The people sing the refrain as the choir does; three priest's lines are too few.
    const part = (lines) => ({ parts: [{ key: 'letMyPrayerArise', lines }] });
    const said = (who, n) => Array.from({ length: n }, (_, i) => ({ speaker: who, text: `synthetic ${who} ${i}` }));
    const people = letMyPrayerFromTemplate(part([...said('priest', 6), ...said('people', 5)]));
    assert.deepEqual(people.filter(b => b.speaker === 'people').map(b => b.type), Array(5).fill('hymn'));
    assert.throws(() => letMyPrayerFromTemplate(part([...said('priest', 3), ...said('choir', 6)])), /3 priest's and 6 choir's lines/);
  });

  it('a weekly file takes it from the template; with none, the base\'s stays', () => {
    const f = convert({}, 'Mar 17 2027 PRESAN.rtf', { presanctifiedTemplate: template() });
    assert.deepEqual(f.letMyPrayer, { from: 'the Presanctified template' });
    assert.equal(f.sections['Let My Prayer Arise'][1].speaker, 'priest');
    const g = convert({}, 'Mar 17 2027 PRESAN.rtf');
    assert.equal('Let My Prayer Arise' in g.sections, false);
    assert.equal(g.letMyPrayer.from, null);
  });
});

// ── PRES-5 ───────────────────────────────────────────────────────────────────

describe('PRES-5: a converted file in the store (GL-094)', () => {
  it('its sections land in place: Lord, I have cried by position, "Let my prayer arise" from the template, no Ephrem', async () => {
    const bs = await render('2027-03-24', JUR);
    const lic = bs.filter(b => b.section === 'Lord, I Have Cried');
    assert.deepEqual(lic.slice(1, 4).map(b => b.id), ['lic-refrain', 'ps140', 'ps141']);
    const verses = lic.map((b, i) => [b, i]).filter(([b]) => b.type === 'verse');
    assert.deepEqual(verses.map(([b]) => b.n), F.TEN);
    for (const [b, i] of verses) assert.equal(lic[i + 1].type, 'hymn', `verse ${b.n}`);
    const lmp = bs.filter(b => b.section === 'Let My Prayer Arise');
    assert.equal(lmp[1].speaker, 'priest');
    assert.ok(lmp.every(b => b.source === `${JUR}-propers`), 'every block is the file\'s');
    assert.notEqual(after(bs, 'Let My Prayer Arise'), 'Prayer of St. Ephrem');
    assert.equal(bs.find(b => b.id === 'gladsome-light').speaker, 'reader');
    assert.doesNotMatch(bs.map(b => b.text || '').join('\n'), /synthetic lesson \d words/);
  });

  it('a saint\'s day (GL-156): the Epistle and Gospel right after "Let my prayer arise", the saint\'s Koinonikon before "O taste and see"', async () => {
    const bs = await render(SAINT_DAY, JUR);
    const plain = await render(WED_1, JUR);   // no file: the render's own order
    const ids = bs.map(b => b.id);
    // The neighbours: the last block of "Let my prayer arise", then the
    // Epistle's first block; the Gospel's last block, then the block that
    // follows "Let my prayer arise" in a render with no readings.
    const lmpLast = ids.lastIndexOf(bs.filter(b => b.section === 'Let My Prayer Arise').at(-1).id);
    assert.equal(ids[lmpLast + 1], 'j-ep-label');
    const ep = bs.filter(b => b.section === 'Epistle Reading').map(b => b.id);
    const gos = bs.filter(b => b.section === 'Gospel Reading').map(b => b.id);
    assert.deepEqual(ids.slice(lmpLast + 1, lmpLast + 1 + ep.length + gos.length), [...ep, ...gos]);
    const plainIds = plain.map(b => b.id);
    const plainNext = plainIds[plainIds.lastIndexOf(plain.filter(b => b.section === 'Let My Prayer Arise').at(-1).id) + 1];
    assert.equal(ids[lmpLast + 1 + ep.length + gos.length], plainNext);
    assert.equal(ids.indexOf('j-ep-text') + 1, ids.indexOf('j-ep-after-0'));
    assert.equal(bs.find(b => b.id === 'j-ep-text').text,
      kjvReading('The reading from the Epistle of St. Paul to the Hebrews', '12:1-10').text);
    assert.equal(bs.find(b => b.id === 'j-gos-text').text,
      kjvReading('The reading from the Holy Gospel according to St. Matthew', '20:1-16').text);
    assert.ok([...ep, ...gos].every(id => bs.find(b => b.id === id).source === `${JUR}-propers`));
    // The Communion Hymn: the saint's, then the base's own, between the same neighbours.
    const ch = bs.map((b, i) => [b, i]).filter(([b]) => b.section === 'Communion Hymn');
    assert.deepEqual(ch.map(([b]) => b.id), ['j-koin-rubric-0', 'j-koin-0-0', 'ch-text']);
    assert.equal(bs[ch[0][1] - 1].section, 'Communion Prayer');
    assert.equal(bs[ch.at(-1)[1] + 1].section, 'Post-Communion');
    assert.equal(bs.find(b => b.id === 'ch-text').text, plain.find(b => b.id === 'ch-text').text);
    // Every other block keeps the no-file render's order.
    const added = new Set([...ep, ...gos, 'j-koin-rubric-0', 'j-koin-0-0']);
    const rest = ids.filter(id => !added.has(id));
    assert.deepEqual(rest.filter(id => plainIds.includes(id)), plainIds.filter(id => rest.includes(id)));
    assert.doesNotMatch(bs.map(b => b.text || '').join('\n'), /words never kept/);
  });

  it('the fifth Wednesday\'s file: thirty stichera after Kathisma 7', async () => {
    const bs = await render(FIFTH_WED, JUR);
    assert.equal(bs.find(b => b.section === 'Kathisma').id, 'k7-rubric');
    assert.equal(bs.filter(b => b.section === 'Lord, I Have Cried' && b.type === 'hymn' && !b.role).length, 30);
  });
});

// ── PRES-6 ───────────────────────────────────────────────────────────────────

describe('PRES-6: the command lines (GL-094)', () => {
  const { spawnSync } = require('node:child_process');
  const { dailyWednesday } = require('../fixtures/antiochian/vesp-files');
  const { loadPresanctifiedTemplate, presanctifiedTemplatePath } = require(path.join(ROOT, 'scripts', 'lib', 'antiochian-presanctified'));
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gl094-cli-'));
  const node = (args, env = {}) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env } });

  it('antiochian-convert writes presanctified/<date>.json and says what the rubrics decide', () => {
    const dir = tmp(), out = tmp();
    const file = path.join(dir, 'Mar 17 2027 PRESAN.rtf');
    fs.writeFileSync(file, F.weekly());
    const r = node([path.join('scripts', 'antiochian-convert.js'), file, '--out', out, '--no-provenance', '--no-template']);
    assert.equal(r.status, 0, r.stderr);
    const written = JSON.parse(fs.readFileSync(path.join(out, JUR, 'presanctified', `${WED_1}.json`), 'utf8'));
    assert.equal(written.service, 'presanctified');
    assert.equal(written._input.file, 'Mar 17 2027 PRESAN.rtf');
    assert.match(r.stdout, /Lord, I have cried: 10 stichera\n/);
    assert.match(r.stdout, /Kathisma: not printed; the rule gives 18/);
    assert.match(r.stdout, /Let my prayer arise: the base's \(no template/);
    assert.match(r.stdout, /from the template: nothing; the base's: Litany of Fervent Supplication \(no template/);
    assert.doesNotMatch(r.stdout, /note: the header says/);
    fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(out, { recursive: true, force: true });
  });

  it('presanctified-template writes the newest template; --dry-run writes nothing; it refuses what it cannot read', () => {
    const corpus = tmp(), root = tmp(), out = path.join(root, 'local-sources');
    fs.mkdirSync(path.join(corpus, '2025')); fs.mkdirSync(path.join(corpus, '2026'));
    // The older year's template has too few refrains: choosing it would fail.
    fs.writeFileSync(path.join(corpus, '2025', 'Presanctified Liturgy.rtf'), F.template({ choirRefrains: 3 }));
    fs.writeFileSync(path.join(corpus, '2026', 'Presanctified Liturgy.rtf'), F.template());
    fs.writeFileSync(path.join(corpus, '2026', 'Presanctified Liturgy Bilingual.rtf'), 'not a template');
    const script = path.join('scripts', 'antiochian', 'presanctified-template.js');
    const target = path.join(out, 'antiochian', 'templates', 'presanctified.json');

    const dry = node([script, '--dir', corpus, '--out', out, '--dry-run']);
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /template: 2026\/Presanctified Liturgy\.rtf \(newest of 2\)/);
    assert.equal(fs.existsSync(target), false);

    const r = node([script, '--out', out], { ANTIOCHIAN_GUIDE_RAW: corpus });
    assert.equal(r.status, 0, r.stderr);
    const t = JSON.parse(fs.readFileSync(target, 'utf8'));
    assert.deepEqual(t.parts.map(p => p.key),
      TEMPLATE_KEYS);
    const lines = t.parts.flatMap(p => p.lines.map(l => l.text));
    assert.ok(lines.includes('A synthetic line on the Holy Transfiguration feast.'));
    assert.ok(lines.includes('A synthetic line on copyright law.'));
    assert.equal(lines.some(l => /Copyright of nobody|second credit line/.test(l)), false, 'the notice is left out');
    assert.equal(t._source, 'Antiochian Online Liturgical Guide, 2026/Presanctified Liturgy.rtf');
    assert.ok(letMyPrayerFromTemplate(t));
    // The converter reads it from a given path; an unreadable one throws; no root has one: null.
    assert.deepEqual(loadPresanctifiedTemplate(target), t);
    assert.equal(presanctifiedTemplatePath(null, [corpus, root]), target);
    assert.equal(loadPresanctifiedTemplate(null, [corpus]), null);
    fs.writeFileSync(path.join(out, 'bad.json'), '{');
    assert.throws(() => loadPresanctifiedTemplate(path.join(out, 'bad.json')), /cannot be read/);

    // No "Let my prayer arise": exit 1, nothing written. No template at all: exit 2.
    const none = tmp();
    fs.mkdirSync(path.join(none, '2026'));
    fs.writeFileSync(path.join(none, '2026', 'Presanctified Liturgy.rtf'), F.template().replace('LET MY PRAYER ARISE', 'A SYNTHETIC PART'));
    const out2 = tmp();
    const noLmp = node([script, '--dir', none, '--out', out2]);
    assert.equal(noLmp.status, 1);
    assert.match(noLmp.stdout, /no "Let my prayer arise" part: nothing written/);
    assert.equal(fs.existsSync(path.join(out2, 'antiochian')), false);
    fs.rmSync(path.join(none, '2026', 'Presanctified Liturgy.rtf'));
    assert.equal(node([script, '--dir', none, '--out', out2]).status, 2);
    assert.equal(node([script, '--dir', path.join(none, 'missing'), '--out', out2]).status, 2);
    for (const d of [corpus, root, none, out2]) fs.rmSync(d, { recursive: true, force: true });
  });

  it('corpus-run runs PRESAN files and checks their readings for the Guide\'s words', () => {
    const corpus = tmp();
    fs.mkdirSync(path.join(corpus, '2027'));
    // No rubric between the first lesson and "The Second Reading", and a long
    // second prokeimenon: the check must stop the lesson at the centred label.
    fs.writeFileSync(path.join(corpus, '2027', 'Mar 17 2027 PRESAN.rtf'), F.weekly({ rubricAfterFirst: false }));
    fs.writeFileSync(path.join(corpus, '2027', 'Mar 17 2027 Bilingual PRESAN.rtf'), F.weekly());
    fs.mkdirSync(path.join(corpus, '1999'));
    fs.writeFileSync(path.join(corpus, '1999', 'Jan 13 1999 VESP.rtf'), dailyWednesday());
    const r = node([path.join('scripts', 'antiochian', 'corpus-run.js'), '--dir', corpus]);
    assert.equal(r.status, 1, 'the bilingual file is refused');
    assert.match(r.stdout, /- PRESAN: 1\/2 converted and checked \(bilingual 0\/1, english 1\/1\)/);
    assert.match(r.stdout, /- VESP: 1\/1 converted and checked/);
    assert.match(r.stdout, /- scripture \(GL-152\): 0\/1 converted READ\/ORTHROS\/PRESAN files hold the Guide's reading text \(0 8-word runs; 4 Guide reading paragraphs found in 1 files\)/);
    fs.rmSync(corpus, { recursive: true, force: true });
    const { kindOf } = require(path.join(ROOT, 'scripts', 'antiochian', 'corpus-run'));
    assert.equal(kindOf('Mar 17 2027 PRESAN.rtf'), 'PRESAN');
    assert.equal(kindOf('Presanctified Liturgy.rtf'), null);
  });
});

// ── PRES-7 ───────────────────────────────────────────────────────────────────

describe('PRES-7: the Illumination litany\'s days (GL-157)', () => {
  it('pinned 2027: from the fourth Wednesday through Holy Week', () => {
    assert.equal(isIlluminationLitanyDay(D('2027-04-02')), false, 'third Friday');
    assert.equal(isIlluminationLitanyDay(D(FOURTH_TUE)), false, 'fourth Tuesday');
    assert.equal(isIlluminationLitanyDay(D(FOURTH_WED)), true, 'fourth Wednesday');
    assert.equal(isIlluminationLitanyDay(D('2027-04-09')), true, 'fourth Friday');
    assert.equal(isIlluminationLitanyDay(D(FIFTH_WED)), true, 'fifth Wednesday');
    assert.equal(isIlluminationLitanyDay(D('2027-04-28')), true, 'Holy Wednesday');
    assert.equal(isIlluminationLitanyDay(D('2027-05-05')), false, 'Bright Wednesday');
    assert.equal(isIlluminationLitanyDay(D('2027-01-13')), false, 'outside Lent');
  });

  it('2027-2060: on the Presanctified days, false through the fourth Tuesday, true from the fourth Wednesday', () => {
    for (let y = 2027; y <= 2060; y++) {
      let first = null;
      for (let d = new Date(Date.UTC(y, 1, 1, 12)); d.getUTCMonth() < 5; d = new Date(d.getTime() + 864e5)) {
        if (!isPresanctifiedDay(d, 'new', { jurisdiction: JUR })) continue;
        const on = isIlluminationLitanyDay(d);
        if (on && !first) first = d;
        if (first) assert.equal(on, true, `${iso(d)}: after the first day it stays on`);
      }
      assert.ok(first, `${y}`);
      assert.equal(getWeekOfLent(first), 4, `${y}: first ${iso(first)}`);
      assert.equal(getDayOfWeek(first), 'wednesday', `${y}: first ${iso(first)}`);
    }
  });
});

// ── PRES-8 ───────────────────────────────────────────────────────────────────

describe('PRES-8: the antiochian order, by position, with no file (GL-157)', () => {
  /** The sections from `from` up to (not including) `to`. */
  const between = (bs, from, to) => {
    const ss = sections(bs);
    const i = ss.indexOf(from), j = ss.indexOf(to);
    assert.ok(i >= 0 && j > i, `${from} … ${to}`);
    return ss.slice(i + 1, j);
  };

  it('after "Let my prayer arise": the Fervent Supplication, the Catechumens; no Aposticha, Simeon or troparia', async () => {
    const bs = await render(WED_1, JUR);
    assert.deepEqual(between(bs, 'Let My Prayer Arise', 'Litanies of the Faithful'),
      ['Litany of Fervent Supplication', 'Litany for the Catechumens']);
    for (const gone of ['Aposticha', 'Nunc Dimittis', 'Troparia']) assert.equal(sections(bs).includes(gone), false, gone);
    const fervent = bs.filter(b => b.section === 'Litany of Fervent Supplication');
    assert.ok(fervent.length > 4 && fervent.every(b => /^al-/.test(b.id)), 'the base\'s Fervent Supplication');
  });

  it('from the fourth Wednesday the Illumination litany follows the Catechumens (a placeholder with no file)', async () => {
    for (const date of [FIFTH_FRI, '2027-04-09']) {
      const bs = await render(date, JUR);
      assert.deepEqual(between(bs, 'Let My Prayer Arise', 'Litanies of the Faithful'),
        ['Litany of Fervent Supplication', 'Litany for the Catechumens', 'Litany for Those Preparing for Illumination'], date);
      const ill = bs.filter(b => b.section === 'Litany for Those Preparing for Illumination');
      assert.deepEqual(ill.map(b => b.id), ['illumination-litany-missing']);
      // The catechumens are still dismissed at the end of their own litany.
      assert.equal(bs[bs.indexOf(ill[0]) - 1].id, 'cat-dismissal');
    }
    // The third Friday: none.
    const third = await render('2027-04-02', JUR);
    assert.equal(sections(third).includes('Litany for Those Preparing for Illumination'), false);
  });

  it('after "Now the Powers": Psalm 50 (the priest\'s) and the Prayer of St Ephrem, then the Litany', async () => {
    const bs = await render(WED_1, JUR);
    assert.deepEqual(between(bs, 'Now the Powers of Heaven', 'The Lord\'s Prayer'),
      ['Psalm 50 at the Transfer of the Gifts', 'Prayer of St. Ephrem', 'Litany of Supplication']);
    const ps = bs.find(b => b.id === 'ps50-text');
    assert.equal(ps.section, 'Psalm 50 at the Transfer of the Gifts');
    assert.equal(ps.speaker, 'priest');
    assert.ok(ps.text.length > 500, 'the whole psalm');
    assert.deepEqual(bs.filter(b => b.section === 'Prayer of St. Ephrem').map(b => b.id), ['ephrem-np-rubric', 'ephrem-np-text']);
    // The fifth Wednesday's Kathisma 7 has its own "Psalm 50": two sections, two names.
    const fifth = await render(FIFTH_WED, JUR);
    assert.equal(sections(fifth).filter(x => x === 'Psalm 50').length, 1);
    assert.equal(sections(fifth).filter(x => x === 'Psalm 50 at the Transfer of the Gifts').length, 1);
  });

  it('the Lenten post-communion hymn in place of "We have seen the true Light"; Psalms 33 and 144 after the Dismissal', async () => {
    const bs = await render(WED_1, JUR);
    const at = bs.findIndex(b => b.id === 'pcb-priest');
    assert.equal(bs[at + 1].id, 'lenten-post-communion-hymn-missing');
    assert.equal(bs[at + 2].section, 'Litany of Thanksgiving');
    assert.equal(bs.some(b => b.id === 'pcb-response'), false);
    assert.deepEqual(sections(bs).slice(-3), ['Dismissal', 'Psalm 33', 'Psalm 144']);
    assert.equal(bs.find(b => b.id === 'ps144-text').section, 'Psalm 144');
  });

  it('the base and Tyler keep their order, every date', async () => {
    for (const date of [WED_1, FOURTH_WED, FIFTH_WED, FIFTH_FRI]) {
      for (const t of [null, TYLER]) {
        const bs = await render(date, t);
        const ss = sections(bs);
        const who = `${date} ${t || 'base'}`;
        assert.deepEqual(between(bs, 'Let My Prayer Arise', 'Litany for the Catechumens').slice(0, 3),
          ['Prayer of St. Ephrem', 'Aposticha', 'Nunc Dimittis'], who);
        assert.equal(after(bs, 'Litany for the Catechumens'), 'Litanies of the Faithful', who);
        assert.equal(after(bs, 'Now the Powers of Heaven'), 'Litany of Supplication', who);
        for (const none of ['Litany of Fervent Supplication', 'Litany for Those Preparing for Illumination',
          'Psalm 50 at the Transfer of the Gifts', 'Lenten Post-Communion Hymn', 'Psalm 144']) {
          assert.equal(ss.includes(none), false, `${who}: ${none}`);
        }
        assert.equal(bs[bs.findIndex(b => b.id === 'pcb-priest') + 1].id, 'pcb-response', who);
        assert.deepEqual(ss.slice(-2), ['Psalm 33', 'Dismissal'], who);
      }
    }
  });
});

// ── PRES-9 ───────────────────────────────────────────────────────────────────

describe('PRES-9: the template\'s words for the order (GL-157)', () => {
  const typed = (bs) => bs.map(b => `${b.speaker}/${b.type}`);

  it('the template keeps the choir\'s answers as markers after the line they follow', () => {
    const parts = template().parts;
    const fervent = parts.find(p => p.key === 'litanyOfFerventSupplication');
    assert.deepEqual(fervent.responses, [
      { after: 0, text: 'Synthetic mercy', thrice: false },
      { after: 2, text: 'Synthetic mercy', thrice: true },
    ]);
    assert.ok(parts.every(p => Array.isArray(p.responses)));
    assert.deepEqual(parts.find(p => p.key === 'letMyPrayerArise').responses, []);
  });

  it('a litany: each petition answered as the markers say, until the choir\'s own printed line', () => {
    const { sections: ss } = templateSections(template(), D(FOURTH_WED));
    const fervent = ss['Litany of Fervent Supplication'];
    assert.deepEqual(typed(fervent), [
      'deacon/prayer', 'choir/response', 'deacon/prayer', 'choir/response', 'deacon/prayer', 'choir/response',
      'deacon/prayer', 'choir/response', 'priest/prayer', 'choir/response']);
    const answers = fervent.filter((b, i) => i % 2 === 1 && i < 8).map(b => b.text);
    assert.deepEqual(answers, ['Synthetic mercy.', 'Synthetic mercy.',
      'Synthetic mercy. Synthetic mercy. Synthetic mercy.', 'Synthetic mercy. Synthetic mercy. Synthetic mercy.']);
    const ill = ss['Litany for Those Preparing for Illumination'];
    assert.deepEqual(typed(ill), [
      'deacon/prayer', 'choir/response', 'deacon/prayer', 'choir/response',
      'deacon/prayer', 'choir/response', 'priest/prayer', 'choir/response', 'deacon/prayer']);
    assert.equal(ill[5].text, 'To synthetic.', 'the bow is answered in print, not by the marker');
    assert.equal(ill[8].text, 'template illumination depart', 'no answer after the dismissal');
  });

  it('litanyResponses: a later marker re-answers the line it follows; a printed answer ends the run', () => {
    const L = (speaker) => ({ speaker, text: 'x' });
    const m1 = { after: 0, text: 'a', thrice: false }, m2 = { after: 1, text: 'b', thrice: true };
    assert.deepEqual(litanyResponses([L('deacon'), L('deacon'), L('deacon'), L('deacon'), L('choir'), L('deacon')], [m1, m2]),
      [m1, m2, m2, null, null, null]);
    // A deacon line followed by the choir's printed answer takes none.
    assert.deepEqual(litanyResponses([L('deacon'), L('deacon'), L('choir')], [m1]), [m1, null, null]);
    // A priest's line takes none.
    assert.deepEqual(litanyResponses([L('deacon'), L('priest')], [m1]), [m1, null]);
    // A marker after a line the choir answers in print, or after the priest's,
    // answers the petitions after it, not that line.
    assert.deepEqual(litanyResponses([L('deacon'), L('choir'), L('deacon')], [m1]), [null, null, null]);
    assert.deepEqual(litanyResponses([L('priest'), L('deacon')], [m1]), [null, m1]);
    assert.deepEqual(litanyResponses([L('deacon')], []), [null]);
  });

  it('each part found by heading and position: Psalm 50 without the choir\'s line, Ephrem after it, Psalm 33 after the Dismissal', () => {
    const { sections: ss, placed, skipped } = templateSections(template(), D(FOURTH_WED));
    assert.deepEqual(placed, ['Litany of Fervent Supplication', 'Litany for Those Preparing for Illumination',
      'Psalm 50 at the Transfer of the Gifts', 'Prayer of St. Ephrem', 'Lenten Post-Communion Hymn', 'Psalm 33', 'Psalm 144']);
    assert.deepEqual(skipped, []);
    assert.deepEqual(ss['Psalm 50 at the Transfer of the Gifts'].map(b => b.text), ['template psalm fifty words', 'template do good']);
    assert.deepEqual(ss['Prayer of St. Ephrem'].map(b => `${b.speaker}:${b.text}`),
      ['priest:template ephraim again', 'priest:template ephraim again two']);
    assert.deepEqual(ss['Psalm 33'].map(b => `${b.speaker}/${b.type}:${b.text}`), ['null/prayer:template psalm 33 at the end']);
    assert.deepEqual(typed(ss['Psalm 144']), ['null/prayer', 'priest/prayer']);
    assert.deepEqual(typed(ss['Lenten Post-Communion Hymn']), ['choir/hymn', 'priest/prayer']);
    const ids = Object.values(ss).flat().map(b => b.id);
    assert.equal(new Set(ids).size, ids.length, 'ids unique');
  });

  it('skips, with the reason: before the fourth Wednesday, a part not printed, no template; an old template throws', () => {
    const early = templateSections(template(), D(WED_1));
    assert.deepEqual(early.skipped, [{ section: 'Litany for Those Preparing for Illumination', why: 'not said on this day' }]);
    assert.equal('Litany for Those Preparing for Illumination' in early.sections, false);
    const fewer = templateSections({ parts: template().parts.filter(p => p.key !== 'psalm144' && p.key !== 'dismissal') }, D(FOURTH_WED));
    assert.deepEqual(fewer.skipped.map(x => `${x.section}: ${x.why}`),
      ['Psalm 33: the template prints no such part', 'Psalm 144: the template prints no such part']);
    const none = templateSections(null, D(FOURTH_WED));
    assert.equal(none.placed.length, 0);
    assert.equal(none.skipped.length, 7);
    assert.match(none.skipped[0].why, /^no template/);
    const old = { parts: template().parts.map(({ responses, ...p }) => p) };
    assert.throws(() => templateSections(old, D(FOURTH_WED)), /has no response markers: re-run/);
    // Only a litany needs the markers: the other parts read without them.
    const litanies = ['litanyOfFerventSupplication', 'litanyForThosePreparingForIllumination'];
    const mixed = { parts: template().parts.map(({ responses, ...p }) => (litanies.includes(p.key) ? { ...p, responses } : p)) };
    assert.equal(templateSections(mixed, D(FOURTH_WED)).placed.length, 7);
    // A part with no lines is skipped, never written as an empty section (which deletes the base's).
    const empty = { parts: template().parts.map(p => (p.key === 'psalm144' ? { ...p, lines: [] } : p)) };
    const e = templateSections(empty, D(FOURTH_WED));
    assert.equal('Psalm 144' in e.sections, false);
    assert.deepEqual(e.skipped, [{ section: 'Psalm 144', why: 'the template\'s part has no lines' }]);
    assert.equal(templateSections({}, D(FOURTH_WED)).skipped.length, 7, 'a template with no parts is none');
  });

  it('a converted file lands: the template\'s words in place of the base\'s and the placeholders', async () => {
    const bs = await render(FOURTH_WED, JUR);
    const ss = sections(bs);
    for (const name of ['Litany of Fervent Supplication', 'Litany for Those Preparing for Illumination',
      'Psalm 50 at the Transfer of the Gifts', 'Prayer of St. Ephrem', 'Lenten Post-Communion Hymn', 'Psalm 33', 'Psalm 144']) {
      const part = bs.filter(b => b.section === name);
      assert.ok(part.length, name);
      assert.ok(part.every(b => b.source === `${JUR}-propers`), `${name}: every block is the file's`);
      assert.equal(ss.filter(x => x === name).length, 1, `${name}: once`);
    }
    assert.equal(bs.some(b => /-missing$/.test(b.id) && /Illumination|Post-Communion/.test(b.section)), false, 'no placeholder left');
    // Still in the template's order.
    const sectionsOf = (from, to) => ss.slice(ss.indexOf(from) + 1, ss.indexOf(to));
    assert.deepEqual(sectionsOf('Let My Prayer Arise', 'Litanies of the Faithful'),
      ['Litany of Fervent Supplication', 'Litany for the Catechumens', 'Litany for Those Preparing for Illumination']);
    assert.deepEqual(sectionsOf('Now the Powers of Heaven', 'The Lord\'s Prayer'),
      ['Psalm 50 at the Transfer of the Gifts', 'Prayer of St. Ephrem', 'Litany of Supplication']);
    assert.equal(bs[bs.findIndex(b => b.id === 'pcb-priest') + 1].section, 'Lenten Post-Communion Hymn');
    assert.deepEqual(ss.slice(-3), ['Dismissal', 'Psalm 33', 'Psalm 144']);
    // The week-2 file has no Illumination litany, and the render none.
    const wk2 = await render('2027-03-24', JUR);
    assert.equal(sections(wk2).includes('Litany for Those Preparing for Illumination'), false);
    assert.ok(wk2.filter(b => b.section === 'Litany of Fervent Supplication').every(b => b.source === `${JUR}-propers`));
  });
});
