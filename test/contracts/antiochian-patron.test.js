'use strict';

// Contract (GL-065): the temple patron's two slots in a jurisdiction's propers
// (server-lib/overlays/jurisdiction-patron.js).
//
//   INV-1  A parish overlay that extends `antiochian` and sets its `temple`
//          sings the patron's troparion IN the Guide's slot (the last of the
//          Troparia, directly before the Kontakia), and the dismissal names
//          the patron in the placeholder's clause.
//   INV-2  Plain `antiochian` (no parish, ruling 2026-12-21) sings no patron
//          troparion and prints no rubric about one; the dismissal drops the
//          placeholder's clause and nothing else.
//   INV-3  Where the Guide prints "Do NOT sing" (a great feast of the Lord,
//          of the Theotokos, Thomas Sunday) the parish sings no patron
//          troparion; the dismissal still names him (the Guide prints the
//          placeholder on those days too).
//   INV-4  The troparion text: the parish's own, else the Guide's file for the
//          patron's day (this year's, else last year's), only an apolytikion
//          whose rubric names him; none found leaves the Guide's rubric.
//   INV-5  Not filled on the patron's own day when the rubric is conditional
//          ("only if … is not the patron"), nor when the same text is already
//          sung; a Vespers file is dated by its eve.
//   INV-6  Every measured dismissal shape is placed; an unplaceable one is
//          left as printed (strict: throws).
//
// End to end where it matters: synthetic Guide RTFs (the fixture builders of
// test/fixtures/antiochian/read-files.js, made-up words only) go through the
// real converter, into a private store, out through /api/liturgy in process.
// Nothing here reads local-sources/ (licensed texts).

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');

const ROOT  = path.resolve(__dirname, '..', '..');
const TMP   = fs.mkdtempSync(path.join(os.tmpdir(), 'gl065-'));
const STORE = path.join(TMP, 'store');
// Read per request by the propers loader.
process.env.JURISDICTION_PROPERS_DIR = STORE;
process.env.JURISDICTION_PUBLIC = 'antiochian';

const { toPropers } = require(path.join(ROOT, 'scripts', 'antiochian-convert'));
const { fillPatronSlots, omitPatron, namePatron, pickPatronTroparion, civilDate } =
  require(path.join(ROOT, 'server-lib', 'overlays', 'jurisdiction-patron'));
const { registerInMemoryOverlay, clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
const { invalidateOverlayRubrics } = require(path.join(ROOT, 'server-lib', 'overlays', 'rubrics'));
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));
const { applyServicePropers } = require(path.join(ROOT, 'server-lib', 'overlays', 'jurisdiction-propers'));
const { run, doc, TITLE, SMALL, H, C, P, LI, SPK, READINGS, COPYRIGHT } =
  require('../fixtures/antiochian/read-files');

const SUNDAY   = '2027-01-10';   // an ordinary Sunday
const THOMAS   = '2027-05-09';   // Thomas Sunday (Pascha 2027-05-02)
const LORD     = '2027-08-06';   // the Transfiguration
const THEOTOKOS = '2027-08-15';  // the Dormition, a Sunday in 2027

const PARISH  = 'test-gl065-parish';
const PATRON  = 'Synthetic Patron';
const OWN_TROP = 'GL065 SYNTHETIC parish patron troparion';
const NOW_SING = 'Now sing the synthetic hymn of the patron of this place.';
const DO_NOT   = 'Do NOT sing the synthetic hymn of the patron of this place today.';

// The dismissal clause shape of 39 of the 2026 Guide READ files: the whole
// clause italic, between semicolons. Words made up.
const DISMISSAL = [
  H('THE DISMISSAL'),
  SPK('Priest', run('May delta, through the prayers of alpha; of beta; '),
    run('of Saint N., the patron placeholder words;', '\\i'), run(' of gamma; and of all the saints.')),
  SPK('Choir', run('Amen.')),
];
const NAMED   = 'May delta, through the prayers of alpha; of beta; of Saint Synthetic, the patron placeholder words; of gamma; and of all the saints.';
const OMITTED = 'May delta, through the prayers of alpha; of beta; of gamma; and of all the saints.';

const sunday = (title, rubric) => doc(
  TITLE(title), C('Tone 4 / Eothinon 7'), C('Synthetic Sunday'), SMALL('Synthetic commemoration'),
  H('RESURRECTIONAL APOLYTIKION IN TONE FOUR'), P('GL065 resurrection words'),
  H('APOLYTIKION OF THE SECOND THING IN TONE TWO'), P('GL065 day words'),
  LI(rubric),
  H('KONTAKION OF THE THIRD THING IN TONE THREE'), P('GL065 kontakion words'),
  ...READINGS(), ...DISMISSAL, ...COPYRIGHT);

const feast = (title) => doc(
  TITLE(title), C('The Synthetic Feast'),
  H('APOLYTIKION OF THE SYNTHETIC FEAST IN THE GRAVE TONE'), P('GL065 feast apolytikion words'),
  LI(DO_NOT),
  H('KONTAKION OF THE SYNTHETIC FEAST IN TONE SEVEN'), P('GL065 feast kontakion words'),
  ...READINGS(), ...DISMISSAL, ...COPYRIGHT);

function store(propers) {
  const dir = path.join(STORE, 'antiochian', propers.service || 'liturgy');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${propers.date}.json`), JSON.stringify(propers));
  return propers;
}

const FILES = {};
function writeStore() {
  FILES.sunday = store(toPropers(sunday('Divine Liturgy Variables on Sunday, January 10, 2027', NOW_SING),
    'Jan 10 2027 READ.rtf', {}));
  FILES.thomas = store(toPropers(sunday('Divine Liturgy Variables on Thomas Sunday, May 9, 2027', DO_NOT),
    'May 09 2027 READ.rtf', {}));
  FILES.lord = store(toPropers(feast('Divine Liturgy Variables on August 6'), 'Aug 06 READ.rtf', { year: 2027 }));
  FILES.theotokos = store(toPropers(feast('Divine Liturgy Variables on August 15'), 'Aug 15 READ.rtf', { year: 2027 }));
}

function registerParish(temple) {
  registerInMemoryOverlay(PARISH, {
    manifest: { name: 'GL-065 synthetic parish', kind: 'parish', extends: ['antiochian'], rubrics: { temple } },
    data: {},
  });
  invalidateOverlayCascade(PARISH); invalidateOverlayRubrics(PARISH);
}

const TEMPLE = { naturalKey: '05-05/synthetic', title: PATRON, dismissalName: 'Saint Synthetic',
                 troparion: { tone: 3, text: OWN_TROP } };

after(() => {
  clearInMemoryOverlay(PARISH); invalidateOverlayCascade(PARISH); invalidateOverlayRubrics(PARISH);
  fs.rmSync(TMP, { recursive: true, force: true });
});

const section = (blocks, s) => blocks.filter(b => b.section === s);
const dismissalLine = (blocks) => section(blocks, 'Dismissal').find(b => /^May delta/.test(b.text || ''));

describe('the temple patron in the Guide\'s propers (GL-065)', () => {
  let ctx, dispatch;
  before(() => {
    writeStore();
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
    registerParish(TEMPLE);   // boot() may reset in-memory overlays: register after it
  });

  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        headersSent: false,
        setHeader() {}, getHeader() {}, removeHeader() {},
        writeHead(s) { status = s; this.headersSent = true; },
        write(c) { chunks.push(String(c)); },
        on() {}, once() {},
        end(body) { if (body != null) chunks.push(String(body)); resolve({ status, body: chunks.join('') }); },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }
  async function liturgy(date, translation) {
    const r = await get(`/api/liturgy?date=${date}&translation=${translation}`);
    assert.equal(r.status, 200, `${date} ${translation} -> ${r.status}: ${r.body.slice(0, 200)}`);
    const json = JSON.parse(r.body);
    assert.ok(json.jurisdictionPropers?.applied, `${date}: the synthetic propers file applied`);
    return json;
  }

  it('the converter carries both slots (precondition)', () => {
    const trop = FILES.sunday.sections.Troparia;
    assert.equal(trop[trop.length - 1].slot, 'patron', 'the Guide prints the patron rubric last');
    assert.equal(FILES.sunday.patron.troparion, true);
    for (const f of [FILES.thomas, FILES.lord, FILES.theotokos]) {
      assert.equal(f.patron.troparion, false, `${f.date}: "Do NOT sing" read`);
      assert.ok(!f.sections.Troparia.some(b => b.slot), `${f.date}: no slot`);
    }
    for (const f of Object.values(FILES)) assert.equal(f.patron.dismissal, true, `${f.date}: dismissal slot`);
  });

  it('INV-1: a parish with a patron sings his troparion in the slot, and names him in the dismissal', async () => {
    const { blocks, jurisdictionPropers } = await liturgy(SUNDAY, PARISH);
    const ids = blocks.map(b => b.id);
    const trop = section(blocks, 'Troparia');
    assert.deepEqual(trop.map(b => b.text), [
      'Resurrectional Apolytikion, Tone 4:', 'GL065 resurrection words',
      'Apolytikion of the Second Thing, Tone 2:', 'GL065 day words',
      `Apolytikion of the Patron of the Temple, ${PATRON}, Tone 3:`, OWN_TROP,
    ], 'the patron troparion is last of the Troparia, after the day\'s');
    const at = ids.indexOf('j-trop-patron');
    assert.equal(blocks[at].type, 'hymn');
    assert.equal(blocks[at].role, 'patron');
    assert.equal(blocks[at].tone, 3);
    assert.equal(blocks[at].source, 'temple-patron', 'the parish\'s text is not credited to the Guide');
    assert.equal(blocks[at]._source, 'parish overlay (temple.troparion)');
    assert.equal(blocks[at + 1].section, 'Kontakia', 'the Kontakia follow it directly');
    assert.ok(!blocks.some(b => b.slot === 'patron'), 'no unfilled slot left');
    assert.ok(!blocks.some(b => b.text === NOW_SING), 'the Guide\'s rubric is replaced, not kept');

    const line = dismissalLine(blocks);
    assert.equal(line.text, NAMED);
    assert.equal(line.patronSlot, 'filled');
    assert.ok(!('slots' in line));
    assert.deepEqual(jurisdictionPropers.patron, { troparion: 'filled', from: 'overlay', dismissal: 'filled' });
  });

  it('INV-2: plain antiochian (no parish) sings no patron troparion and omits the dismissal clause', async () => {
    const { blocks, jurisdictionPropers } = await liturgy(SUNDAY, 'antiochian');
    const trop = section(blocks, 'Troparia');
    assert.deepEqual(trop.map(b => b.text), [
      'Resurrectional Apolytikion, Tone 4:', 'GL065 resurrection words',
      'Apolytikion of the Second Thing, Tone 2:', 'GL065 day words',
    ], 'the day\'s troparia only: no patron hymn, no patron rubric');
    const last = blocks.indexOf(trop[trop.length - 1]);
    assert.equal(blocks[last + 1].section, 'Kontakia');
    assert.ok(!blocks.some(b => b.slot || b.role === 'patron' || /patron/i.test(b.text || '')),
      'nothing about a patron is printed anywhere');
    const line = dismissalLine(blocks);
    assert.equal(line.text, OMITTED, 'the placeholder clause and one separator go; nothing else changes');
    assert.equal(line.patronSlot, 'omitted');
    assert.deepEqual(jurisdictionPropers.patron, { troparion: 'no-patron', dismissal: 'omitted' });
  });

  for (const [what, date, apolytikion] of [
    ['a great feast of the Lord', LORD, 'GL065 feast apolytikion words'],
    ['a great feast of the Theotokos', THEOTOKOS, 'GL065 feast apolytikion words'],
    ['Thomas Sunday', THOMAS, 'GL065 day words'],
  ]) {
    it(`INV-3: ${what}: the Guide's "Do NOT sing" holds for a parish with a patron`, async () => {
      const { blocks, jurisdictionPropers } = await liturgy(date, PARISH);
      const trop = section(blocks, 'Troparia');
      assert.ok(trop.length >= 2);
      assert.ok(!trop.some(b => b.role === 'patron' || b.text === OWN_TROP || /Patron of the Temple/.test(b.text)),
        'no patron troparion and no patron rubric');
      assert.equal(trop[trop.length - 1].text, apolytikion, 'the day\'s own apolytikion closes the Troparia');
      assert.equal(jurisdictionPropers.patron.troparion, 'suppressed');
      assert.equal(dismissalLine(blocks).text, NAMED, 'the dismissal still names the patron');
    });
  }

  it('INV-3: a slot in a file that also says "Do NOT sing" is not filled', () => {
    const blocks = [{ id: 'j-trop-patron', section: 'Troparia', type: 'rubric', text: NOW_SING, slot: 'patron' }];
    const r = fillPatronSlots(blocks, { patron: { troparion: false } }, { rubrics: { temple: TEMPLE }, service: 'liturgy', date: SUNDAY, env: {} });
    assert.deepEqual(r.blocks, []);
    assert.equal(r.report.troparion, 'suppressed');
  });
});

// ── Unit level: the troparion's source, the conditions, the dismissal shapes ──

const slotted = (rubric = NOW_SING) => [
  { id: 'j-trop-rubric-0', section: 'Troparia', type: 'rubric', text: 'Apolytikion of the Day, Tone 1:' },
  { id: 'j-trop-0', section: 'Troparia', type: 'hymn', text: 'GL065 day words', role: 'proper' },
  { id: 'j-trop-patron', section: 'Troparia', type: 'rubric', text: rubric, slot: 'patron', source: 'antiochian-propers' },
  { id: 'j-kont-0', section: 'Kontakia', type: 'hymn', text: 'GL065 kontakion words' },
];
const FILE = { jurisdiction: 'antiochian', date: '2027-01-10', patron: { troparion: true, dismissal: false } };

function guideStore(files) {
  const dir = fs.mkdtempSync(path.join(TMP, 'guide-'));
  for (const f of files) {
    fs.mkdirSync(path.join(dir, 'antiochian', 'liturgy'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'antiochian', 'liturgy', `${f.date}.json`), JSON.stringify(f));
  }
  return { JURISDICTION_PUBLIC: 'antiochian', JURISDICTION_PROPERS_DIR: dir };
}
const patronDay = (date, troparia) => ({
  _source: `SYNTHETIC Guide file ${date}`, jurisdiction: 'antiochian', service: 'liturgy', date,
  sections: { Troparia: troparia },
});
const GUIDE_TROP = 'GL065 SYNTHETIC Guide apolytikion of the patron';
// The feast's rubric shares only a rank ("Holy") and a short word ("of") with
// the patron's title, and a Glory line stands under the patron's rubric: only
// the patron's own hymn may be picked.
const ofPatron = [
  { id: 'r0', type: 'rubric', text: 'Apolytikion of the Holy Feast, Tone 1:' },
  { id: 'h0', type: 'hymn', text: 'GL065 feast words', role: 'proper', tone: 1 },
  { id: 'r1', type: 'rubric', text: 'Apolytikion of St. Synthetic, Tone 5:' },
  { id: 'h1', type: 'hymn', text: GUIDE_TROP, role: 'proper', tone: 5 },
  { id: 'd1', type: 'doxology', text: 'GL065 Glory placeholder' },
];
const GUIDE_TEMPLE = { naturalKey: '05-05/synthetic', title: 'Holy Great-martyr Synthetic of Ur' };
const fill = (blocks, temple, opts = {}) => fillPatronSlots(blocks, FILE,
  { rubrics: temple ? { temple } : {}, service: 'liturgy', date: '2027-01-10', jurisdiction: 'antiochian', env: {}, ...opts });

describe('the patron troparion: source and conditions (GL-065)', () => {
  it('INV-4: no parish text: the Guide\'s file for his day, the apolytikion that names him', () => {
    const env = guideStore([patronDay('2027-05-05', ofPatron)]);
    const r = fill(slotted(), GUIDE_TEMPLE, { env });
    assert.deepEqual(r.blocks.map(b => b.id), ['j-trop-rubric-0', 'j-trop-0', 'j-trop-patron-rubric', 'j-trop-patron', 'j-kont-0']);
    const h = r.blocks[3];
    assert.equal(h.text, GUIDE_TROP);
    assert.equal(h.tone, 5);
    assert.equal(h.source, 'antiochian-propers', 'credited to the Guide (stampPropers)');
    assert.equal(h._source, 'SYNTHETIC Guide file 2027-05-05');
    assert.equal(r.blocks[2].text, 'Apolytikion of the Patron of the Temple, Holy Great-martyr Synthetic of Ur, Tone 5:');
    assert.deepEqual(r.report, { troparion: 'filled', from: 'guide', guideDate: '2027-05-05', dismissal: 'no-slot' });
  });

  it('INV-4: last year\'s file when this year\'s is not in the store', () => {
    const env = guideStore([patronDay('2026-05-05', ofPatron)]);
    const r = fill(slotted(), GUIDE_TEMPLE, { env });
    assert.equal(r.report.guideDate, '2026-05-05');
    assert.equal(r.blocks[3].text, GUIDE_TROP);
  });

  it('INV-4: the parish\'s own text wins over the Guide\'s', () => {
    const env = guideStore([patronDay('2027-05-05', ofPatron)]);
    const r = fill(slotted(), { ...GUIDE_TEMPLE, troparion: { text: OWN_TROP, tone: 2, _source: 'GL065 parish book' } }, { env });
    assert.equal(r.blocks[3].text, OWN_TROP);
    assert.equal(r.blocks[3]._source, 'GL065 parish book');
    assert.deepEqual(r.report, { troparion: 'filled', from: 'overlay', dismissal: 'no-slot' });
  });

  it('INV-4: a hymn that names its own document keeps it', () => {
    const own = ofPatron.map(e => (e.id === 'h1' ? { ...e, _source: 'GL065 second document' } : e));
    const env = guideStore([patronDay('2027-05-05', own)]);
    assert.equal(fill(slotted(), GUIDE_TEMPLE, { env }).blocks[3]._source, 'GL065 second document');
  });

  it('INV-4: an old-calendar patron\'s day is thirteen days later on the civil calendar', () => {
    assert.equal(civilDate(2027, 5, 5, 'new'), '2027-05-05');
    assert.equal(civilDate(2027, 5, 5, 'old'), '2027-05-18');
    const env = guideStore([patronDay('2027-05-18', ofPatron)]);
    assert.equal(fill(slotted(), GUIDE_TEMPLE, { env, style: 'old' }).report.guideDate, '2027-05-18');
    assert.equal(fill(slotted(), GUIDE_TEMPLE, { env }).report.troparion, 'no-text');
  });

  it('INV-4: no text of his own and no day to look up: the Guide\'s rubric stays', () => {
    const r = fill(slotted(), { title: PATRON }, { env: guideStore([]) });
    assert.equal(r.report.troparion, 'no-text');
    assert.equal(r.blocks[2].text, NOW_SING);
    assert.equal(pickPatronTroparion({ sections: {} }, GUIDE_TEMPLE), null, 'a file with no Troparia');
    assert.equal(pickPatronTroparion(null, GUIDE_TEMPLE), null, 'no file');
  });

  it('INV-4: no apolytikion names him (an afterfeast day): the Guide\'s rubric stays', () => {
    const env = guideStore([patronDay('2027-05-05', ofPatron.slice(0, 2))]);
    const r = fill(slotted(), GUIDE_TEMPLE, { env });
    assert.deepEqual(r.blocks.map(b => b.id), slotted().map(b => b.id));
    assert.equal(r.blocks[2].text, NOW_SING);
    assert.equal(r.report.troparion, 'no-text');
    assert.equal(pickPatronTroparion(patronDay('x', ofPatron.slice(0, 2)), GUIDE_TEMPLE), null);
  });

  it('INV-4: two apolytikia name him: not guessed', () => {
    const twice = [...ofPatron, { id: 'r2', type: 'rubric', text: 'Apolytikion for St. Synthetic too, Tone 2:' },
      { id: 'h2', type: 'hymn', text: 'GL065 other', role: 'proper' }];
    assert.equal(pickPatronTroparion(patronDay('x', twice), GUIDE_TEMPLE), null);
  });

  it('INV-5: on his own day a conditional rubric ("only if … is not the patron") sings nothing more', () => {
    const cond = 'Now sing the synthetic hymn of the patron of this place, only if St. Synthetic is not the patron.';
    const own = fill(slotted(cond), TEMPLE, { date: '2027-05-05' });
    assert.ok(!own.blocks.some(b => b.slot || b.role === 'patron'));
    assert.equal(own.report.troparion, 'own-day');
    const other = fill(slotted(cond), TEMPLE, { date: '2027-05-06' });
    assert.equal(other.report.troparion, 'filled', 'another day: filled');
    const plain = fill(slotted(), TEMPLE, { date: '2027-05-05' });
    assert.equal(plain.report.troparion, 'filled', 'an unconditional rubric is filled even on his day');
  });

  it('INV-5: a Vespers file is dated by its eve: the patron\'s day is the next day', () => {
    const cond = 'Now sing the synthetic hymn of the patron of this place only if St. Synthetic is not the patron.';
    assert.equal(fill(slotted(cond), TEMPLE, { service: 'vespers', date: '2027-05-04' }).report.troparion, 'own-day');
    assert.equal(fill(slotted(cond), TEMPLE, { service: 'liturgy', date: '2027-05-04' }).report.troparion, 'filled');
  });

  it('INV-5: a text already among the day\'s troparia is not sung twice', () => {
    const r = fill(slotted(), { ...TEMPLE, troparion: { text: 'GL065  day words', tone: 1 } });
    assert.equal(r.report.troparion, 'already-sung');
    assert.deepEqual(r.blocks.map(b => b.id), ['j-trop-rubric-0', 'j-trop-0', 'j-kont-0']);
    const k = fill(slotted(), { ...TEMPLE, troparion: { text: 'GL065 kontakion words', tone: 1 } });
    assert.equal(k.report.troparion, 'filled', 'the same words in ANOTHER section do not count');
  });

  it('INV-5: an old-calendar parish keeps its patron\'s day thirteen days later (the route\'s style)', () => {
    const OLD = 'test-gl065-old-style';
    registerInMemoryOverlay(OLD, { manifest: { name: 'GL-065 old style', kind: 'parish', style: 'old',
      extends: ['antiochian'], rubrics: { temple: TEMPLE } }, data: {} });
    invalidateOverlayRubrics(OLD);
    try {
      const cond = 'Now sing the synthetic hymn of the patron of this place only if St. Synthetic is not the patron.';
      const day = (date) => ({ jurisdiction: 'antiochian', service: 'liturgy', date, _source: 'SYNTHETIC',
        patron: { troparion: true, dismissal: false },
        sections: { Troparia: [{ id: 'j-trop-0', type: 'hymn', text: 'GL065 day words' },
          { id: 'j-trop-patron', type: 'rubric', text: cond, slot: 'patron' }] } });
      const env = guideStore([day('2027-05-18'), day('2027-05-05'), { ...day('2027-05-06'), patron: undefined,
        sections: { Troparia: [{ id: 'j-trop-0', type: 'hymn', text: 'GL065 day words' }] } }]);
      const base = [{ id: 't', section: 'Troparia', type: 'hymn', text: 'base' }];
      const at = (translation, date) => applyServicePropers(base, { translation, service: 'liturgy', date, env })
        .jurisdictionPropers;
      assert.equal(at(OLD, '2027-05-18').patron.troparion, 'own-day');
      assert.equal(at(OLD, '2027-05-05').patron.troparion, 'filled');
      assert.equal(at(PARISH, '2027-05-05').patron.troparion, 'own-day', 'new calendar: its own date');
      const plain = at(PARISH, '2027-05-06');
      assert.ok(plain.applied && !('patron' in plain), 'a file with no slot and no patron rubric reports nothing');
    } finally {
      clearInMemoryOverlay(OLD); invalidateOverlayRubrics(OLD);
    }
  });

  it('the slots are filled whatever the file says (or does not) about the rubric', () => {
    const noField = { jurisdiction: 'antiochian', date: '2027-01-10' };
    const t = fillPatronSlots(slotted(), noField, { rubrics: { temple: TEMPLE }, env: {} });
    assert.equal(t.report.troparion, 'filled', 'a troparion slot in a file with no `patron` field');
    const dis = [{ id: 'd', section: 'Dismissal', type: 'prayer', text: 'of alpha; of Saint N. (patron note); of beta.',
      slots: [{ name: 'patron', text: 'patron note' }] }];
    const d = fillPatronSlots(dis, noField, { rubrics: {}, env: {} });
    assert.equal(d.report.dismissal, 'omitted', 'a dismissal slot in a file with no `patron` field');
    const named = fillPatronSlots(dis, noField, { rubrics: { temple: { title: PATRON } }, env: {} });
    assert.equal(named.blocks[0].text, 'of alpha; of Synthetic Patron; of beta.', 'no dismissalName: the title');
    const none = fillPatronSlots([{ id: 'x', section: 'Troparia', type: 'hymn', text: 'w' }],
      { ...noField, patron: { troparion: false, dismissal: false } }, { rubrics: {}, env: {} });
    assert.deepEqual(none.report, { troparion: 'suppressed', dismissal: 'no-slot' },
      '"Do NOT sing" with no slot is still reported');
  });

  it('a file with no slot and no patron rubric is left alone, the same array', () => {
    const blocks = [{ id: 'x', section: 'Troparia', type: 'hymn', text: 'GL065 words' }];
    const r = fillPatronSlots(blocks, { jurisdiction: 'antiochian' }, { rubrics: { temple: TEMPLE } });
    assert.equal(r.blocks, blocks);
    assert.equal(r.report, null);
  });
});

describe('the dismissal placeholder: every measured shape (GL-065)', () => {
  // [shape, line, slot text, omitted, named]. Made-up words in the Guide's
  // punctuation; "Saint N." / "N." is the placeholder itself.
  const SHAPES = [
    ['whole clause italic', 'of alpha; of Saint N., the patron words; of beta.', 'of Saint N., the patron words',
      'of alpha; of beta.', 'of alpha; of Saint X, the patron words; of beta.'],
    ['italic run carries its ";"', 'of alpha; of Saint N., the patron words; of beta; of gamma.', 'of Saint N., the patron words;',
      'of alpha; of beta; of gamma.', 'of alpha; of Saint X, the patron words; of beta; of gamma.'],
    ['note in brackets', 'of alpha; of Saint N. (patron note); of beta.', 'patron note',
      'of alpha; of beta.', 'of alpha; of Saint X; of beta.'],
    ['bare N.', 'of alpha; of N. (patron note); of beta.', 'patron note',
      'of alpha; of beta.', 'of alpha; of Saint X; of beta.'],
    ['clause in brackets', 'of alpha; (of Saint N., the patron words;) of beta.', 'of Saint N., the patron words',
      'of alpha; of beta.', 'of alpha; of Saint X, the patron words; of beta.'],
    ['after a dash', 'whom we keep today—of Saint N., the patron words; of beta.', 'of Saint N., the patron words',
      'whom we keep today—of beta.', 'whom we keep today—of Saint X, the patron words; of beta.'],
  ];
  for (const [shape, line, slot, omitted, named] of SHAPES) {
    it(`INV-6: ${shape}`, () => {
      assert.equal(omitPatron(line, slot), omitted);
      assert.equal(namePatron(line, slot, 'Saint X'), named);
    });
  }

  it('INV-6: a clause bracketed before its separator is bracketed too; a note in brackets is not', () => {
    const line = 'of alpha; (of Saint N., the patron words); of beta.';
    assert.equal(omitPatron(line, 'of Saint N., the patron words'), 'of alpha; of beta.');
    assert.equal(namePatron(line, 'of Saint N., the patron words', 'Saint X'), 'of alpha; of Saint X, the patron words; of beta.');
    const note = 'of alpha; of Saint N. (patron note); of beta.';
    assert.equal(namePatron(note, 'patron note', 'Saint X'), 'of alpha; of Saint X; of beta.');
  });

  it('INV-6: an unplaceable placeholder is left as printed; strict throws', (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const blocks = [{ id: 'j-dis-0', section: 'Dismissal', type: 'prayer', text: 'Through zeta and (patron note) and eta.',
      slots: [{ name: 'patron', text: 'patron note' }] }];
    const r = fillPatronSlots(blocks, FILE, { rubrics: {}, env: {} });
    assert.equal(r.blocks[0], blocks[0]);
    assert.equal(r.report.dismissal, 'unplaced');
    assert.equal(warn.mock.callCount(), 1);
    assert.throws(() => fillPatronSlots(blocks, FILE, { rubrics: {}, env: {}, strict: true }), /could not be placed/);
    assert.equal(namePatron('of alpha; of the patron words; of beta.', 'of the patron words', 'X'), null,
      'no "N." in the clause: not named');
    assert.equal(namePatron('Through zeta and (patron note) and eta.', 'patron note', 'X'), null, 'no separators');
    for (const line of ['of alpha; of Saint N. (patron note) and eta.', 'Through Saint N. (patron note); of beta.']) {
      assert.equal(omitPatron(line, 'patron note'), null, `one separator only: ${line}`);
      assert.equal(namePatron(line, 'patron note', 'X'), null, `one separator only: ${line}`);
    }
    const far = 'of alpha; of beta; of gamma; of delta; of epsilon.';
    assert.equal(omitPatron(far, 'not in this line, Saint N.'), null, 'the slot\'s words are not in the line');
    assert.equal(namePatron(far, 'not in this line, Saint N.', 'X'), null);
  });

  it('INV-6: one unplaced line makes the report "unplaced", whatever the next did', (t) => {
    t.mock.method(console, 'warn', () => {});
    const slot = [{ name: 'patron', text: 'patron note' }];
    const blocks = [
      { id: 'a', section: 'Dismissal', type: 'prayer', text: 'Through zeta and (patron note) and eta.', slots: slot },
      { id: 'b', section: 'Dismissal', type: 'prayer', text: 'of alpha; of Saint N. (patron note); of beta.', slots: slot },
    ];
    const r = fillPatronSlots(blocks, FILE, { rubrics: {}, env: {} });
    assert.equal(r.blocks[1].text, 'of alpha; of beta.');
    assert.equal(r.report.dismissal, 'unplaced');
  });
});
