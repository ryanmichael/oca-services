'use strict';

/**
 * Contract (GL-095): the Antiochian Great Compline with the Great Canon of
 * St Andrew, one ORDER file per night of the first week of Great Lent,
 * converted from the Guide's service file and that night's quarter
 * (scripts/lib/antiochian-compline.js) and served by /api/order/greatCompline
 * (GL-148). Pinned BY POSITION, for 2027 (Clean Monday 2027-03-15):
 *
 *   GC-1  The date: Clean Monday to Thursday, from Pascha (Pascha less 48
 *         days is a Monday, every year); --date of another evening, a
 *         Monday quarter keyed to a Tuesday, a year with no year: refused.
 *   GC-2  The canon: Ode One … Ode Nine of THAT night's quarter, in order,
 *         directly after the Little Doxology and before what the service
 *         file prints after it; the Guide's canon rubric gone. The weekday
 *         troparia: Monday and Wednesday keep the Tone 2 set, Tuesday and
 *         Thursday the Tone 8 set, never both.
 *   GC-3  The Gospel: exactly one, that night's, where "Priest reads the
 *         Gospel" stands, in the KJV's words for its reference (Monday's
 *         misprinted reference read as the text it is); no Guide word and no
 *         other night's Gospel; the other weeks' "no Gospel" branch gone.
 *   GC-4  The position check fails a wrong night's quarter, a canon placed
 *         anywhere else, a split canon, two Gospels or another night's.
 *   GC-5  Refusals: a quarter missing an ode, odes out of order, a quarter
 *         titled for another night, a missing anchor rubric, a Gospel that is
 *         not its reference, no service file. The CLI writes no file then.
 *   GC-6  Served: with the four files in a temporary store, the route answers
 *         200 with stillOca [] on the four evenings, the day list offers it
 *         those four and not the Friday or the Monday after, OCA and Tyler
 *         get 404 other-jurisdiction.
 *   GC-7  corpus-run and antiochian-check know the kind: the quarter is a
 *         COMPLINE file, the service file alone is none, the leak check
 *         finds the four printed Gospels in the service file and fails a
 *         converter that keeps one.
 *
 * Synthetic text only (test/fixtures/antiochian/compline-files.js).
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const { toPropers } = require(path.join(ROOT, 'scripts', 'antiochian-convert'));
const { checkPropers } = require(path.join(ROOT, 'scripts', 'antiochian-check'));
const C = require(path.join(ROOT, 'scripts', 'lib', 'antiochian-compline'));
const { calculatePascha } = require(path.join(ROOT, 'calendar', 'computus'));
const { kindOf, scriptureLeak } = require(path.join(ROOT, 'scripts', 'antiochian', 'corpus-run'));
const { readRtf } = require(path.join(ROOT, 'scripts', 'lib', 'rtf-paragraphs'));
const F = require('../fixtures/antiochian/compline-files');

const YEAR = 2027;
const DATES = { monday: '2027-03-15', tuesday: '2027-03-16', wednesday: '2027-03-17', thursday: '2027-03-18' };
const REFS = { monday: ['LUK', '21:8-36'], tuesday: ['MAT', '6:1-13'], wednesday: ['MRK', '11:22-26, Matthew 7:7-8'], thursday: ['MAT', '7:7-11'] };

const service = (opts) => ({ rtf: F.serviceFile(opts), name: F.SERVICE_NAME });
const convert = (night, { year = YEAR, date, svc = service(), quarter = {} } = {}) =>
  toPropers(F.quarterFile(night, quarter), F.QUARTER_NAME[night], { year, ...(date ? { date } : {}), service: svc });
const names = (o) => o.sections.map(s => s.name);
const blocksOf = (o) => o.sections.flatMap(s => s.blocks.map(b => ({ ...b, section: s.name })));
const texts = (o) => blocksOf(o).map(b => b.text).join('\n');
const clone = (x) => JSON.parse(JSON.stringify(x));

describe('Antiochian Great Compline: the converter (GL-095)', () => {
  it('GC-1: keyed by the first-week evening, from Pascha; other evenings refused', () => {
    for (const n of F.NIGHTS) assert.equal(convert(n).date, DATES[n]);
    assert.equal(convert('monday', { year: 2026 }).date, '2026-02-23');
    assert.equal(convert('thursday', { date: '2027-03-18' }).date, '2027-03-18');
    // Pascha less 48 days is Clean Monday, a Monday, for every year the computus serves.
    for (let y = 2020; y <= 2040; y++) {
      const cm = C.cleanMonday(y);
      const p = calculatePascha(y);
      assert.equal(cm.getUTCDay(), 1, `${y}: not a Monday`);
      assert.equal((Date.UTC(p.getUTCFullYear(), p.getUTCMonth(), p.getUTCDate()) - cm.getTime()) / 86400000, 48, `${y}`);
    }
    assert.throws(() => convert('monday', { year: null, date: '2027-03-22' }), /not the Monday of the first week/);
    assert.throws(() => convert('monday', { year: null, date: '2027-03-16' }), /not the Monday of the first week/);
    assert.throws(() => convert('monday', { year: null }), /carries no year/);
    assert.throws(() => toPropers(F.quarterFile('monday'), '2-Repentance-Canon-MONDAY.rtf', { year: YEAR, service: service() }),
      /quarter 2 is not the Monday quarter/);
    assert.throws(() => toPropers(F.serviceFile(), F.SERVICE_NAME, { year: YEAR }), /convert a night's quarter/);
    assert.equal(C.nightOfName('Bilingual_Canon_Part_3_Wednesday'), 'wednesday');
  });

  it('GC-2: Ode One … Ode Nine of THAT night\'s quarter, directly after the Little Doxology', () => {
    for (const n of F.NIGHTS) {
      const o = convert(n);
      const q = F.NIGHTS.indexOf(n) + 1;
      const ns = names(o);
      const ld = ns.indexOf('The Little Doxology');
      assert.ok(ld > 0, 'a Little Doxology section');
      // By position: the quarter's sections, then what the service printed after the rubric.
      assert.deepEqual(ns.slice(ld + 1, ld + 14), ['The Great Canon', 'Ode One', 'Ode Two', 'Ode Three', 'Ode Four', 'Ode Five',
        'Ode Six', 'Kontakion of the Great Canon', 'Ode Seven', 'Ode Eight', 'Ode Nine', 'Heirmos of the Ninth Ode', C.AFTER_CANON], n);
      assert.ok(o.sections.slice(ld + 1, ld + 13).every(s => s.canon && s.canon.quarter === q), `${n}: every canon section is quarter ${q}`);
      assert.deepEqual(o.sections.filter(s => s.canon && s.kind === 'ode').map(s => s.canon.ode), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
      // The trisagion the service prints after the canon rubric opens the section after the canon.
      assert.equal(o.sections[ld + 13].blocks[0].text, F.S('trisagion after the canon'));
      // The Little Doxology ends with its own last line: the Guide's canon rubric is gone.
      assert.equal(o.sections[ld].blocks.at(-1).text, F.S('little doxology two'));
      assert.ok(!/Great Canon/.test(o.sections.filter(s => !s.canon).flatMap(s => s.blocks).map(b => b.text).join(' ')), 'the canon rubric is dropped');
      // Only this night's troparia; every other quarter's text is absent.
      const all = texts(o);
      for (const m of F.NIGHTS.map((_, i) => i + 1).filter(x => x !== q)) assert.ok(!all.includes(`Q${m} `), `${n}: quarter ${m}'s text`);
      const canonHymns = blocksOf(o).filter(b => b.section.startsWith('Ode ') && b.type === 'hymn');
      assert.ok(canonHymns.length === 36 && canonHymns.every(b => b.tone === 6 && b.text.includes(`Q${q} `)), `${n}: the troparia, Tone 6`);
      // The weekday troparia, by night.
      const trop = o.sections.find(s => s.name === 'Troparia');
      const mw = n === 'monday' || n === 'wednesday';
      assert.equal(trop.blocks[0].text, F.S(mw ? 'MW troparion one' : 'TT troparion one'));
      assert.ok(trop.blocks.filter(b => b.type === 'hymn').every(b => b.tone === (mw ? 2 : 8)));
      assert.ok(!all.includes(mw ? 'TT troparion' : 'MW troparion'), `${n}: the other nights' troparia`);
      assert.ok(!/On (Mondays|Tuesdays) and/.test(all), 'the weekday rubrics are dropped');
      if (!mw) assert.equal(trop.blocks[1].type, 'verse', 'the italic line between two troparia is a verse');
      assert.deepEqual(C.checkGreatCompline(o), []);
    }
  });

  it('GC-3: one Gospel, that night\'s, in the KJV\'s words, where the priest reads it', () => {
    for (const n of F.NIGHTS) {
      const o = convert(n);
      const [book, ref] = REFS[n];
      const g = o.sections.find(s => s.name === C.GOSPEL_SECTION);
      const at = g.blocks.findIndex(b => b.text === 'Priest reads the Gospel');
      assert.ok(at >= 0);
      assert.deepEqual(g.blocks.slice(at + 1, at + 3).map(b => b.id), ['gospel-title', 'gospel-text'], 'directly after the rubric');
      assert.equal(g.blocks[at + 3].text, F.S('glory after the gospel'), 'and before the answer');
      const text = g.blocks[at + 2];
      assert.equal(text.text, F.kjv(book, ref), `${n}: the KJV's words`);
      assert.equal(text.label, 'King James Version');
      assert.deepEqual(o.scripture.readings.map(r => [r.book, r.ref]), [[book, ref]]);
      assert.ok(g.blocks[at + 1].text.startsWith(`${n[0].toUpperCase()}${n.slice(1)} Night`));
      const all = texts(o);
      assert.ok(!all.includes(F.GUIDE_MARK), `${n}: a Guide word survives`);
      for (const m of F.NIGHTS.filter(x => x !== n)) {
        assert.ok(!all.includes(F.kjv(...REFS[m])), `${n}: ${m}'s Gospel`);
        assert.ok(!new RegExp(`^${m} night`, 'im').test(all), `${n}: ${m}'s heading`);
      }
      assert.equal(blocksOf(o).filter(b => b.label === 'King James Version').length, 1);
      assert.ok(!all.includes(F.S('other weeks glory')) && !all.includes(F.S('skip past the Gospel')), 'the no-Gospel branch is dropped');
      assert.ok(g.blocks.some(b => b.text === `The reading from the holy gospel according to St. ${{ LUK: 'Luke', MAT: 'Matthew', MRK: 'Mark' }[book]}.`),
        'the announcement names the evangelist');
    }
    const mon = convert('monday').scripture.readings[0];
    assert.deepEqual([mon.ref, mon.printedRef], ['21:8-36', 'Luke 8:21-36'], 'the misprint is recorded');
  });

  it('GC-4: the position check fails the wrong quarter, a canon elsewhere, two or another night\'s Gospel', () => {
    const mon = convert('monday');
    const tue = convert('tuesday');
    const ld = names(mon).indexOf('The Little Doxology');
    const canonOf = (o) => o.sections.filter(s => s.canon);
    assert.deepEqual(C.checkGreatCompline(mon), []);
    // Tuesday's quarter in Monday's service.
    const wrong = clone(mon);
    wrong.sections.splice(ld + 1, canonOf(mon).length, ...clone(canonOf(tue)));
    assert.match(C.checkGreatCompline(wrong).join(), /not the Monday quarter/);
    // The canon moved after the next section, and before the Little Doxology.
    const later = clone(mon);
    const moved = later.sections.splice(ld + 1, canonOf(mon).length);
    later.sections.splice(ld + 2, 0, ...moved);
    assert.match(C.checkGreatCompline(later).join(), /not directly after the Little Doxology/);
    const earlier = clone(mon);
    earlier.sections.splice(ld, 0, ...earlier.sections.splice(ld + 1, canonOf(mon).length));
    assert.match(C.checkGreatCompline(earlier).join(), /not directly after the Little Doxology/);
    // A canon split in two.
    const split = clone(mon);
    const [ode9] = split.sections.splice(ld + 11, 1);
    split.sections.splice(ld + 13, 0, ode9);
    assert.match(C.checkGreatCompline(split).join(), /split|not followed/);
    // An ode missing.
    const short = clone(mon);
    short.sections.splice(ld + 5, 1);
    assert.match(C.checkGreatCompline(short).join(), /odes are 1, 2, 3, 5, 6/);
    // Two Gospels; another night's heading.
    const two = clone(mon);
    const g = two.sections.find(s => s.name === C.GOSPEL_SECTION);
    g.blocks.push({ ...g.blocks.find(b => b.id === 'gospel-text'), id: 'gospel-text-2' });
    assert.match(C.checkGreatCompline(two).join(), /2 Gospel texts/);
    const other = clone(mon);
    other.sections.find(s => s.name === C.GOSPEL_SECTION).blocks.find(b => b.id === 'gospel-title').text = 'Tuesday Night – Matthew 6:1-13';
    assert.match(C.checkGreatCompline(other).join(), /not Monday night's.*other nights' Gospels/);
    // A file keyed to another evening.
    assert.match(C.checkGreatCompline({ ...clone(mon), date: '2027-03-16' }).join(), /not Monday of the first week/);
    // antiochian-check runs the same rule.
    assert.deepEqual(checkPropers(mon).errors, []);
    assert.match(checkPropers(wrong).errors.join(), /not the Monday quarter/);
    assert.deepEqual(checkPropers(mon).uncovered, [], 'every block inline: no shared part, no psalm reference');
  });

  it('GC-5: a quarter missing an ode or out of order, a missing anchor, a wrong Gospel: refused', () => {
    const NO_FIVE = ['ONE', 'TWO', 'THREE', 'FOUR', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
    assert.throws(() => convert('monday', { quarter: { odes: NO_FIVE } }), /missing 5/);
    assert.throws(() => convert('monday', { quarter: { odes: ['ONE', 'THREE', 'TWO', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'] } }), /out of order/);
    assert.throws(() => convert('monday', { quarter: { title: 'tuesday' } }), /title is Tuesday's/);
    assert.throws(() => convert('monday', { svc: service({ omit: ['canonRubric'] }) }), /"canon" is printed 0 times/);
    assert.throws(() => convert('monday', { svc: service({ omit: ['noGospel'] }) }), /"noGospel" is printed 0 times/);
    assert.throws(() => convert('monday', { svc: service({ omit: ['readsGospel'] }) }), /"readsGospel" is printed 0 times/);
    assert.throws(() => convert('monday', { svc: service({ omit: ['tuesdayGospel'] }) }), /Monday to Thursday expected/);
    assert.throws(() => convert('tuesday', { svc: service({ gospelWords: { tuesday: F.kjv('LUK', '21:8-36') } }) }),
      /the printed text is not Matthew 6:1-13/);
    assert.throws(() => convert('monday', { svc: null }), /no Great Compline service file/);
  });

  it('GC-5: the CLI writes the night\'s order file, and none for a quarter missing an ode', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl095-cli-'));
    try {
      const guide = path.join(tmp, 'guide');
      fs.mkdirSync(guide);
      fs.writeFileSync(path.join(guide, F.SERVICE_NAME), F.serviceFile());
      fs.writeFileSync(path.join(guide, F.QUARTER_NAME.monday), F.quarterFile('monday'));
      fs.writeFileSync(path.join(guide, F.QUARTER_NAME.tuesday), F.quarterFile('tuesday', { odes: ['ONE', 'TWO', 'THREE', 'FOUR', 'SIX', 'SEVEN', 'EIGHT', 'NINE'] }));
      const out = path.join(tmp, 'out');
      const cli = (q) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), path.join(guide, q),
        '--year', String(YEAR), '--out', out, '--no-provenance'], { encoding: 'utf8' });
      const ok = cli(F.QUARTER_NAME.monday);
      assert.equal(ok.status, 0, ok.stderr);
      const file = path.join(out, 'antiochian', 'order', 'greatCompline', `${DATES.monday}.json`);
      const written = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.deepEqual(C.checkGreatCompline(written), []);
      assert.match(written._source, /Bilingual Great Compline\.rtf \+ 1-Repentance-Canon-MONDAY\.rtf/);
      const bad = cli(F.QUARTER_NAME.tuesday);
      assert.equal(bad.status, 1);
      assert.match(bad.stderr, /missing 5/);
      assert.ok(!fs.existsSync(path.join(out, 'antiochian', 'order', 'greatCompline', `${DATES.tuesday}.json`)), 'no file for a broken quarter');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('Antiochian Great Compline: served (GL-095)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl095-store-'));
  const ENV_KEYS = ['JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
  const saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
  let dispatch, ctx;
  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        setHeader() {}, getHeader() {}, writeHead(s) { status = s; },
        write(c) { chunks.push(String(c)); }, on() {}, once() {},
        end(body) {
          if (body !== undefined) chunks.push(String(body));
          let json = null; try { json = JSON.parse(chunks.join('')); } catch (_) {}
          resolve({ status, json });
        },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }

  before(() => {
    for (const n of F.NIGHTS) {
      const o = convert(n);
      const f = path.join(tmp, 'antiochian', 'order', 'greatCompline', `${o.date}.json`);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, JSON.stringify(o));
    }
    Object.assign(process.env, { JURISDICTION_PROPERS_DIR: tmp, JURISDICTION_PUBLIC: 'antiochian' });
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
  });
  after(() => {
    for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('GC-6: 200 with stillOca [] on the four evenings; the canon after the Little Doxology in the render', async () => {
    for (const n of F.NIGHTS) {
      const r = await get(`/api/order/greatCompline?date=${DATES[n]}&translation=antiochian`);
      assert.equal(r.status, 200, JSON.stringify(r.json).slice(0, 200));
      assert.deepEqual(r.json.jurisdictionOrder.stillOca, []);
      assert.equal(r.json.jurisdictionOrder.status, 'store');
      assert.ok(r.json.blocks.every(b => !b.stillOca));
      const runs = r.json.blocks.reduce((a, b) => (a[a.length - 1] === b.section ? a : [...a, b.section]), []);
      const ld = runs.indexOf('The Little Doxology');
      assert.deepEqual([runs[ld + 1], runs[ld + 2], runs[ld + 11], runs[ld + 13]], ['The Great Canon', 'Ode One', 'Ode Nine', C.AFTER_CANON]);
      assert.equal(r.json.blocks.filter(b => b.label === 'King James Version').length, 1);
    }
  });

  it('GC-6: the day list offers it on the four nights only; OCA and Tyler get other-jurisdiction', async () => {
    const days = await get('/api/days?from=2027-03-14&to=2027-03-22&translation=antiochian');
    assert.deepEqual(days.json.map(d => [d.date, !!d.services.greatCompline]), [
      ['2027-03-14', false], ['2027-03-15', true], ['2027-03-16', true], ['2027-03-17', true],
      ['2027-03-18', true], ['2027-03-19', false], ['2027-03-20', false], ['2027-03-21', false], ['2027-03-22', false]]);
    for (const t of ['oca', 'st-john-damascus-tyler']) {
      const r = await get(`/api/order/greatCompline?date=${DATES.monday}&translation=${t}`);
      assert.deepEqual([r.status, r.json.status], [404, 'other-jurisdiction'], t);
      const d = await get(`/api/days?from=2027-03-15&to=2027-03-15&translation=${t}`);
      assert.ok(!('greatCompline' in d.json[0].services) && !('orderServices' in d.json[0]), t);
    }
  });
});

describe('Antiochian Great Compline: corpus-run and the leak check (GL-095)', () => {
  it('GC-7: the quarter is a COMPLINE file; the service file alone is none', () => {
    for (const n of Object.values(F.QUARTER_NAME)) assert.equal(kindOf(n), 'COMPLINE');
    assert.equal(kindOf('Bilingual_Canon_Part_3_Wednesday.rtf'), 'COMPLINE');
    assert.equal(kindOf(F.SERVICE_NAME), null);
    assert.equal(kindOf('Little Compline Fifth MON.rtf'), 'LCOMPLINE', 'Little Compline is its own kind (GL-096)');
  });

  it('GC-7: the leak check finds the four printed Gospels, passes the converter, fails one that keeps a Gospel', () => {
    const svc = F.serviceFile();
    const o = convert('wednesday');
    const clean = scriptureLeak(Buffer.from(svc, 'latin1'), o, readRtf, { alsoPrinted: [Buffer.from(F.quarterFile('wednesday'), 'latin1')] });
    assert.deepEqual(clean, { paragraphs: 4, leaked: 0 });
    const leaky = clone(o);
    leaky.sections.find(s => s.name === C.GOSPEL_SECTION).blocks.find(b => b.id === 'gospel-text').text =
      `${F.GUIDE_MARK} ${F.GOSPELS.monday.words()}`;   // Monday's printed paragraph, kept
    assert.ok(scriptureLeak(Buffer.from(svc, 'latin1'), leaky, readRtf).leaked > 0);
  });
});

describe('Antiochian Great Compline: how the Guide\'s lines are read (GL-095)', () => {
  const tue = convert('tuesday');
  const sec = (o, name) => o.sections.find(s => s.name === name);
  const shape = (b) => [b.type, b.speaker, b.tone ?? null, b.label ?? null, b.n ?? null];
  const byText = (o, t) => blocksOf(o).find(b => b.text === t);

  it('GC-8: speakers, doxologies, rubrics and the choirs, as printed', () => {
    const op = sec(tue, 'Opening').blocks;
    assert.deepEqual(op.slice(1, 6).map(b => [b.type, b.speaker]),
      [['prayer', 'priest'], ['response', 'people'], ['response', 'choir'], ['prayer', 'reader'], ['prayer', 'priest']],
      'Priest, People, Choir, Reader, Clergy (the priest)');
    assert.deepEqual(shape(byText(tue, F.S('reader prayer'))), ['prayer', null, null, null, null], 'a plain line: no speaker');
    assert.equal(byText(tue, 'Glory to the Father, synthetic short doxology. Amen.').type, 'doxology', 'a plain Glory is the doxology');
    assert.deepEqual(blocksOf(tue).filter(b => b.text === F.LONG_GLORY).map(b => b.type), ['prayer', 'doxology'],
      'a long plain line that begins so is not; a long italic one is');
    for (const t of ['(thrice)', F.S('centred plain rubric'), '* * *', '(A centred bold parenthesis, synthetic)']) {
      assert.equal(byText(tue, t).type, 'rubric', t);
    }
    assert.deepEqual(shape(byText(tue, F.S('psalm four'))), ['prayer', 'reader', null, null, null], 'a psalm is the reader\'s');
    assert.equal(sec(tue, 'Psalm 4').blocks.length, 1, 'a centred bold "PSALM 4" is a heading');
    assert.ok(blocksOf(tue).every(b => b.text.trim()), 'no empty block');
    assert.ok(!/used with permission|Copyright/.test(texts(tue)), 'the notice is no block');
    assert.deepEqual(tue._notice.split('\n'), ['Copyright synthetic, nobody.', 'Portions of the synthetic texts are used with permission.']);
  });

  it('GC-8: the tone and the hymns: a TONE line, a rubric that says it is chanted, a reader\'s line ends it', () => {
    const g = sec(tue, 'God Is with Us').blocks;
    assert.deepEqual(g.slice(1, 4).map(shape), [['verse', 'choir', 6, 'Right', 1], ['verse', 'choir', 6, 'Left', 2],
      ['verse', 'choir', 6, 'Right', 3]], '"N. Right:" and "Verse N: Right:" under TONE 6');
    assert.deepEqual(shape(byText(tue, F.S('evening troparion'))), ['hymn', 'choir', 6, 'Left', null],
      'after "we chant": a hymn, in the tone already set');
    assert.deepEqual(shape(g.find(b => b.label === 'Right' && b.type === 'doxology')), ['doxology', 'choir', null, 'Right', null], '"Right: Glory …"');
    assert.deepEqual(shape(byText(tue, F.S('evening troparion plain'))), ['hymn', 'choir', 6, null, null]);
    assert.equal(byText(tue, F.S('italic rubric among the troparia')).type, 'rubric', 'an italic line among these troparia is a rubric');
    assert.deepEqual(shape(byText(tue, F.S('evening troparion after'))), ['hymn', 'choir', 6, null, null],
      'a hymn that says "sing … in Tone 3" sets no tone: only a rubric does');
    assert.deepEqual(shape(byText(tue, F.S('plain after a rubric'))), ['prayer', null, null, null, null], 'a rubric that is not about the chant');
    assert.deepEqual(shape(byText(tue, F.S('angels verse'))), ['verse', 'choir', 5, 'Right, Left', 1], '"sing … in Tone 5"');
    assert.deepEqual(shape(byText(tue, F.S('lord of hosts'))), ['hymn', 'choir', 6, null, null], 'a bold left line is no heading');
    assert.deepEqual(shape(byText(tue, F.S('prayer after the reader'))), ['prayer', null, null, null, null], 'the reader\'s line ends the chanting');
    assert.deepEqual(shape(byText(tue, F.S('after the troparia'))), ['prayer', null, null, null, null], 'the weekday set ends at its theotokion');
    assert.deepEqual(['rubric', 'rubric'], [byText(tue, F.S('TT list rubric')).type, byText(tue, F.S('TT centred rubric')).type],
      'among the troparia, only a plain italic line is a verse');
    assert.deepEqual(shape(byText(tue, F.S('TT troparion one'))), ['hymn', 'choir', 8, null, null], 'and the plain lines are the troparia');
    assert.equal(byText(tue, F.S('Q2 kontakion')).tone, 8, 'the kontakion takes its heading\'s tone');
  });

  it('GC-8: the Theotokia: the tone and melody of the heading or the line under it; names kept unique', () => {
    assert.deepEqual(names(tue).slice(-3), ['Theotokion, Tone 2', 'Theotokion, Tone 1', 'Theotokion, Tone 1 (2)']);
    const two = byText(tue, F.S('theotokion two'));
    assert.deepEqual([two.type, two.tone, two.melody], ['hymn', 2, 'Synthetic melody A']);
    const one = byText(tue, F.S('theotokion one'));
    assert.deepEqual([one.type, one.tone, one.melody], ['hymn', 1, 'Synthetic melody B']);
    assert.ok(!('melody' in byText(tue, F.S('rubric under the melody'))), 'a melody goes to the next hymn only');
    assert.ok(!('melody' in byText(tue, F.S('theotokion one again'))));
    assert.ok(!blocksOf(tue).some(b => /\*\*/.test(b.text)), 'the melody line is no block');
    assert.equal(byText(tue, F.S('wisdom stand upright for (N.) the bishop')).speaker, 'priest', 'only the announcement\'s (N.) is filled');
    assert.equal(sec(tue, 'The Blessing').blocks[0].text, F.S('the blessing rubric'), 'what follows the Gospels starts The Blessing');
    assert.deepEqual(C._parts.sectionize([{ text: 'x', italic: false }]).map(s => s.name), ['Opening']);
    const toned = C._parts.sectionize([{ heading: { kind: 'tone', tone: 6 } }, { text: '1. Right: x', italic: false }]);
    assert.deepEqual(toned.map(s => [s.name, s.blocks.map(b => [b.type, b.tone])]), [['Opening', [['verse', 6]]]],
      'a TONE line first opens the Opening, and its tone holds');
  });
});

describe('Antiochian Great Compline: shapes refused, and the edges placed (GL-095)', () => {
  const svc = (v, omit = []) => service({ v, omit });
  it('GC-9: the service: unknown headings, misplaced or missing rubrics, a heading with nothing under it', () => {
    assert.throws(() => convert('monday', { svc: svc(['unknownHeading']) }), /unknown heading "THE SYNTHETIC UNHEARD-OF PART"/);
    assert.throws(() => convert('monday', { svc: svc(['unknownFirst']) }), /unknown heading "THE SYNTHETIC UNHEARD-OF OPENING"/);
    assert.throws(() => convert('monday', { svc: svc(['unknownBold']) }), /unknown heading "SYNTHETIC BOLD UNKNOWN"/);
    assert.throws(() => convert('monday', { svc: svc(['badTone']) }), /unknown heading "TONE NINE"/);
    assert.throws(() => convert('tuesday', { svc: svc(['bothNowLast']) }), /no "Both now" and theotokion/);
    assert.throws(() => convert('monday', { svc: svc(['emptySection']) }), /"Psalm 6" is empty/);
    assert.throws(() => convert('monday', { svc: svc(['canonOutside']) }), /not in the Little Doxology/);
    assert.throws(() => convert('monday', { svc: svc([], ['littleDoxology']) }), /no "THE LITTLE DOXOLOGY"/);
    assert.throws(() => convert('monday', { svc: svc(['swapSets']) }), /Tuesday and Thursday troparia before/);
    assert.throws(() => convert('tuesday', { svc: svc([], ['bothNow']) }), /no "Both now" and theotokion/);
    assert.throws(() => convert('monday', { svc: svc(['noTone']) }), /names no tone/);
    assert.throws(() => convert('monday', { svc: svc(['emptyMW']) }), /troparia are empty/);
    assert.throws(() => convert('monday', { svc: svc(['gospelsEarly']) }), /before "Priest reads the Gospel"/);
    assert.throws(() => convert('monday', { svc: svc(['emptyNight']) }), /no Gospel text under Tuesday night/);
    assert.throws(() => convert('monday', { svc: svc(['italicBetween']) }), /between the Gospels of Monday and Tuesday/);
    // An earlier "Priest reads the Gospel" is not the Gospel's (the anchor is looked for after the Gospel rubric).
    assert.deepEqual(C.checkGreatCompline(convert('monday', { svc: svc(['readsEarly']) })), []);
    // Nothing after the Gospels, or a heading right after them: no section "The Blessing".
    assert.ok(!names(convert('monday', { svc: svc(['endAfterGospels']) })).includes('The Blessing'));
    assert.ok(!names(convert('monday', { svc: svc(['headingAfterGospels']) })).includes('The Blessing'));
    assert.throws(() => C.gospelRef('PSALM 50'), /no Gospel book and reference/);
  });

  it('GC-9: the quarter: no ode, a heading before Ode One, no title, no tone, a part that is not the canon\'s, an empty ode', () => {
    assert.throws(() => convert('monday', { quarter: { odes: [] } }), /no "ODE ONE"/);
    assert.throws(() => convert('monday', { quarter: { v: ['kontakionFirst'] } }), /"Kontakion of the Great Canon" before Ode One/);
    assert.throws(() => convert('monday', { quarter: { title: null } }), /no "<night> in the First Week of Great Lent" title/);
    assert.throws(() => convert('monday', { quarter: { v: ['noCanonTitle'] } }), /no title naming the Great Canon/);
    assert.throws(() => convert('monday', { quarter: { v: ['noTone'] } }), /its title names no tone/);
    assert.throws(() => convert('monday', { quarter: { v: ['strayHeading'] } }), /"Psalm 4" is not a part of a canon/);
    assert.throws(() => convert('monday', { quarter: { v: ['emptyOde'] } }), /"Ode Three" has no troparia/);
  });

  it('GC-9: names and dates', () => {
    assert.throws(() => C.nightOfName('Repentance-Canon'), /names one night/);
    assert.throws(() => C.nightOfName('Repentance-Canon-MONDAY-TUESDAY'), /names one night/);
    assert.throws(() => C.nightOfName('Bilingual_Canon_Part_2_Monday'), /quarter 2 is not the Monday quarter/);
    assert.equal(C.nightOfName('Bilingual_Canon_Part_1_Monday'), 'monday');
    assert.equal(C.nightOfName('Repentance-Canon-THURSDAY'), 'thursday', 'a name with no number');
    assert.throws(() => C.complineDate('monday', { date: '2027-3-15' }), /not the Monday of the first week/);
    assert.throws(() => C.complineDate('monday', { date: '2027-03-15', year: 2026 }), /not the Monday of the first week/);
    assert.equal(C.complineDate('monday', { date: '2027-03-15', year: 2027 }), '2027-03-15');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl095-beside-'));
    try {
      const q = path.join(tmp, F.QUARTER_NAME.monday);
      fs.writeFileSync(q, '');
      assert.equal(C.serviceFileBeside(q), null);
      fs.writeFileSync(path.join(tmp, 'Bilingual Great Compline.rtf.headers'), '');
      fs.writeFileSync(path.join(tmp, 'Bilingual Great Compline.pdf'), '');
      assert.equal(C.serviceFileBeside(q), null, 'a sidecar or a PDF is no service file');
      fs.writeFileSync(path.join(tmp, F.SERVICE_NAME), '');
      assert.equal(C.serviceFileBeside(q), path.join(tmp, F.SERVICE_NAME));
      fs.writeFileSync(path.join(tmp, 'Great Compline.rtf'), '');
      assert.throws(() => C.serviceFileBeside(q), /2 Great Compline service files/);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('GC-9: the position check\'s other rules', () => {
    const mon = convert('monday');
    const ld = names(mon).indexOf('The Little Doxology');
    const err = (edit) => { const o = clone(mon); edit(o); return C.checkGreatCompline(o).join('; '); };
    assert.match(err(o => { o.night = 'friday'; }), /no night/);
    assert.match(err(o => { o.date = null; }), /null is not Monday/);
    assert.match(err(o => { o.sections[ld].name = 'Another Name'; }), /no Little Doxology/);
    assert.match(err(o => { o.sections = o.sections.filter(s => !s.canon); }), /no canon/);
    assert.equal(err(o => { o.sections[ld + 13].name = 'Another Name'; }), 'the canon is not followed by "Trisagion Prayers"');
    assert.match(err(o => { o.sections = o.sections.filter((s, i) => i <= ld || s.canon); }), /not followed by/);
    assert.match(err(o => { const [s] = o.sections.splice(ld + 11, 1); o.sections.splice(ld + 13, 0, s); }), /the canon is split/);
    assert.equal(err(o => { o.sections.push({ name: 'Ode One', kind: 'part', blocks: [] }); }), '1 ode sections outside the canon');
    assert.equal(err(o => {
      const g = o.sections.find(s => s.name === C.GOSPEL_SECTION);
      o.sections[0].blocks.push(...g.blocks.splice(g.blocks.findIndex(b => b.id === 'gospel-text'), 1));
    }), 'the Gospel text is not in the Gospel section');
    assert.equal(err(o => { o.scripture.readings = []; }), '0 readings recorded (one expected)');
    assert.equal(err(o => { delete o.scripture; }), '0 readings recorded (one expected)');
    assert.equal(err(o => { const g = o.sections.find(s => s.name === C.GOSPEL_SECTION); g.blocks = g.blocks.filter(b => b.id !== 'gospel-title'); }),
      'the Gospel is not Monday night\'s');
    assert.match(err(o => { o.sections[0].blocks.push({ part: 'smallLitany' }); }), /a shared part or psalm/);
    assert.match(err(o => { o.sections[0].blocks.push({ psalm: 4 }); }), /a shared part or psalm/);
  });
});

describe('Antiochian Great Compline: antiochian-check and the CLI on order files (GL-095)', () => {
  const mon = () => convert('monday');
  it('GC-10: antiochian-check: an order file\'s fields, blocks and ids', () => {
    const ok = checkPropers(mon());
    assert.deepEqual([ok.errors, ok.warnings, ok.uncovered], [[], ['no ETag / Last-Modified for the Guide file it was converted from'], []]);
    assert.ok(ok.covered.includes('Ode One') && ok.covered.includes(C.GOSPEL_SECTION) && ok.covered.length === mon().sections.length);
    const edit = (f) => { const o = mon(); f(o); return checkPropers(o); };
    assert.deepEqual(edit(o => { o._input = { etag: 'e', lastModified: 'l' }; }).warnings, []);
    assert.equal(edit(o => { o._input = { etag: 'e' }; }).warnings.length, 1);
    assert.equal(edit(o => { o._input = { lastModified: 'l' }; }).warnings.length, 1);
    assert.equal(edit(o => { o._input = null; }).warnings.length, 1);
    assert.deepEqual(edit(o => { delete o._input; }).warnings, [], 'a hand-written file says nothing of a download');
    assert.match(edit(o => { o.date = '2027-3-15'; }).errors.join(), /"date" is not YYYY-MM-DD or null/);
    assert.match(edit(o => { delete o.jurisdiction; }).errors.join(), /no "jurisdiction"/);
    assert.match(edit(o => { delete o.service; }).errors.join(), /no "service"/);
    assert.match(edit(o => { delete o._source; }).errors.join(), /no "_source"/);
    assert.match(edit(o => { o.sections[0].blocks[0].text = ' '; }).errors.join(), /Opening\[0\]: no "text"/);
    assert.match(edit(o => { o.sections[0].blocks[0].type = ''; }).errors.join(), /Opening\[0\]: no "type"/);
    assert.match(edit(o => { delete o.sections[0].blocks[0].id; }).errors.join(), /Opening\[0\]: no "id"/);
    assert.match(edit(o => { o.sections[0].blocks[0].id = 7; }).errors.join(), /Opening\[0\]: no "id"/);
    assert.match(edit(o => { o.sections[0].blocks[1].id = o.sections[0].blocks[0].id; }).errors.join(), /duplicate id/);
    const noIds = edit(o => { delete o.sections[0].blocks[0].id; delete o.sections[0].blocks[1].id; });
    assert.deepEqual(noIds.errors, ['Opening[0]: no "id"', 'Opening[1]: no "id"'], 'two blocks without an id are not duplicates');
    const parts = edit(o => { o.sections[0].blocks.push({ part: 'smallLitany' }, { psalm: 4 }); o.sections.push({ name: 'Only Parts', blocks: [{ part: 'ourFather' }] }); });
    assert.deepEqual(parts.uncovered, ['Opening: part smallLitany', 'Opening: psalm 4', 'Only Parts: part ourFather']);
    assert.ok(!parts.covered.includes('Only Parts') && !parts.errors.some(e => /no "(id|text|type)"/.test(e)), 'a part is no inline block');
    assert.deepEqual(edit(o => { o.sections.push({ name: 'Empty', blocks: [] }); }).warnings.slice(-1), [`section ${mon().sections.length + 1} (Empty): empty`]);
    // A dateless order (another service: no position rule of its own).
    const dateless = { _source: 's', jurisdiction: 'antiochian', service: 'holyUnction', date: null, sections: [{ name: 'A', blocks: [{ id: 'a', type: 'rubric', text: 't' }] }] };
    assert.deepEqual(checkPropers(dateless).errors, []);
    assert.match(checkPropers({ ...dateless, sections: [{ name: 'A', blocks: [{ part: 'nope' }] }] }).errors.join(), /unknown part/);
    assert.deepEqual(checkPropers(null).errors, ['no "sections" object'], 'not an order file');
  });

  it('GC-10: the CLI reads --service from anywhere', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl095-svc-'));
    try {
      fs.mkdirSync(path.join(tmp, 'q')); fs.mkdirSync(path.join(tmp, 's'));
      const q = path.join(tmp, 'q', F.QUARTER_NAME.thursday);
      fs.writeFileSync(q, F.quarterFile('thursday'));
      fs.writeFileSync(path.join(tmp, 's', 'Other Great Compline.rtf'), F.serviceFile());
      const cli = (...extra) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian-convert.js'), q,
        '--year', String(YEAR), '--out', path.join(tmp, 'out'), '--no-provenance', ...extra], { encoding: 'utf8' });
      const none = cli();
      assert.equal(none.status, 1);
      assert.match(none.stderr, /no Great Compline service file/);
      const ok = cli('--service', path.join(tmp, 's', 'Other Great Compline.rtf'));
      assert.equal(ok.status, 0, ok.stderr);
      assert.match(ok.stdout, /thursday of the first week: quarter 4 .* Gospel: MAT 7:7-11/s);
      const written = JSON.parse(fs.readFileSync(path.join(tmp, 'out', 'antiochian', 'order', 'greatCompline', `${DATES.thursday}.json`), 'utf8'));
      assert.deepEqual([written._input.unrecorded, written._service.unrecorded], [true, true], 'both files\' provenance');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});

describe('Antiochian Great Compline: corpus-run and compline-check on a synthetic corpus (GL-095)', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl095-corpus-'));
  const full = path.join(tmp, 'full'), lonely = path.join(tmp, 'lonely'), bare = path.join(tmp, 'bare');
  before(() => {
    fs.mkdirSync(path.join(full, String(YEAR)), { recursive: true });
    fs.writeFileSync(path.join(full, String(YEAR), F.SERVICE_NAME), F.serviceFile());
    for (const n of F.NIGHTS) fs.writeFileSync(path.join(full, String(YEAR), F.QUARTER_NAME[n]), F.quarterFile(n));
    fs.writeFileSync(path.join(full, String(YEAR), 'Bilingual_Canon_Part_1_Monday.rtf'), F.quarterFile('monday'));
    fs.mkdirSync(path.join(lonely, String(YEAR)), { recursive: true });
    fs.writeFileSync(path.join(lonely, String(YEAR), F.QUARTER_NAME.monday), F.quarterFile('monday'));
    fs.mkdirSync(path.join(bare, String(YEAR)), { recursive: true });
  });
  after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const node = (script, args, env = {}) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'antiochian', script), ...args],
    { encoding: 'utf8', env: { ...process.env, JURISDICTION_PROPERS_DIR: '', JURISDICTION_PUBLIC: '', ANTIOCHIAN_GUIDE_RAW: '', ...env } });

  it('GC-11: corpus-run converts the quarters with the folder\'s service file, and fails one without', () => {
    const r = node('corpus-run.js', ['--dir', full, '--kind', 'COMPLINE', '--year', String(YEAR)]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /COMPLINE: 5\/5 converted and checked \(bilingual 1\/1, english 4\/4\)/);
    assert.match(r.stdout, /0\/5 converted .*COMPLINE files hold the Guide's reading text \(0 8-word runs; 20 Guide reading paragraphs found in 5 files\)/);
    const l = node('corpus-run.js', ['--dir', lonely, '--kind', 'COMPLINE']);
    assert.equal(l.status, 1);
    assert.match(l.stdout, /COMPLINE: 0\/1 .*no Great Compline service file in the folder/s);
    // A heading names a night's Gospel; a plain line that reads so does not start a reading.
    const { guideReadingParagraphs } = require(path.join(ROOT, 'scripts', 'antiochian', 'corpus-run'));
    const { doc, P, H } = require('../fixtures/antiochian/read-files');
    const long = Array.from({ length: 25 }, (_, i) => `w${i}`).join(' ');
    assert.equal(guideReadingParagraphs(Buffer.from(doc(H('MONDAY NIGHT – LUKE 1:1-2'), P(long)), 'latin1'), readRtf).readings.length, 1);
    assert.equal(guideReadingParagraphs(Buffer.from(doc(P('MONDAY NIGHT – LUKE 1:1-2'), P(long)), 'latin1'), readRtf).readings.length, 0);
  });

  it('GC-11: compline-check: positions and the route on the synthetic corpus; its usage errors', () => {
    const ok = node('compline-check.js', ['--dir', full, '--year', String(YEAR)]);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /1-Repentance-Canon-MONDAY\.rtf → 2027-03-15 \(monday\): Little Doxology = section 7; canon = sections 8-19, quarter 1/);
    assert.match(ok.stdout, /2027-03-18 antiochian: 200 \(\d+ blocks, stillOca 0, blocks flagged 0, store\)/);
    assert.match(ok.stdout, /- 2027-03-18: yes\n- 2027-03-19: no/);
    assert.match(ok.stdout, /all checks hold/);
    assert.ok(!/Bilingual_Canon/.test(ok.stdout), 'the English quarters only');
    const bi = node('compline-check.js', ['--year', String(YEAR), '--bilingual'], { ANTIOCHIAN_GUIDE_RAW: full });
    assert.equal(bi.status, 0, bi.stdout + bi.stderr);
    assert.match(bi.stdout, /Bilingual_Canon_Part_1_Monday\.rtf → 2027-03-15/);
    const noYear = node('compline-check.js', ['--dir', full]);
    assert.deepEqual([noYear.status, /pass --year/.test(noYear.stderr)], [2, true], 'no --year');
    const noSuch = node('compline-check.js', ['--dir', full, '--year', '2031']);
    assert.deepEqual([noSuch.status, /^compline-check: no \/.*2031\n/.test(noSuch.stderr)], [2, true], 'no such year');
    // Neither --dir nor ANTIOCHIAN_GUIDE_RAW: the main checkout's corpus.
    const main = node('compline-check.js', ['--year', '2031']);
    assert.match(main.stderr, /local-sources\/antiochian\/guide-raw\/2031/);
    assert.equal(node('compline-check.js', ['--dir', bare, '--year', String(YEAR)]).status, 2, 'no quarter');
    const l = node('compline-check.js', ['--dir', lonely, '--year', String(YEAR)]);
    assert.equal(l.status, 1);
    assert.match(l.stdout, /FAIL 1-Repentance-Canon-MONDAY\.rtf: no service file beside it/);
  });
});
