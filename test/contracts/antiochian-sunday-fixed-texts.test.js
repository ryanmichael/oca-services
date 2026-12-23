/**
 * Feature contract: an Antiochian ordinary Sunday's antiphon refrains,
 * entrance hymn and communion hymn take the Guide's wording from the private
 * roots (GL-151), and the builder that writes them reads the Guide archive
 * the way it says it does.
 *
 * The refrains are fixed-text keys (typical-antiphon-1.refrain / gloryRefrain,
 * typical-antiphon-2.refrain), so the private FIXED root (GL-058) reaches them
 * already. The entrance and communion hymns are not: the Liturgy spec builder
 * read them from module-level copies of variable-sources/liturgy-defaults.json
 * and daily-propers.json. GL-151's hook reads both through the stack's
 * variable-source cascade (liturgy-from-orthocal.js), so the private
 * VARIABLE-source root (GL-119) reaches them.
 *
 *   INV-1  Ordinary Sunday, translation=antiochian, synthetic private files:
 *          the sentinels land in blocks a1-r0, a1-grefrain, a2-r0 (First and
 *          Second Antiphon), entrance-hymn (Entrance Hymn) and ch-text
 *          (Communion Hymn), at the positions those blocks hold with empty
 *          roots, in no other block, with the block count unchanged; the two
 *          hymns are credited to the jurisdiction and tagged as the stack's
 *          own. FALSIFIED BY: reading LITURGY_DEFAULTS / COMMUNION_HYMNS
 *          directly again in liturgy-from-orthocal.js.
 *   INV-2  The base render, translation=oca and the Tyler parish keep the base
 *          text with the same files present.
 *   INV-3  Only the ordinary Sunday form changes: a weekday keeps its own
 *          entrance hymn and koinonikon; a Pentecostarion Sunday keeps the
 *          Paschal entrance hymn and its own koinonikon; a feast of the
 *          Theotokos on a Sunday (Dormition 2027) sings the Sunday entrance
 *          hymn (the Guide's) and keeps its feast koinonikon.
 *   INV-4  The builder (scripts/antiochian/sunday-fixed-texts.js), on
 *          synthetic Guide RTFs: takes each section from its heading only; the
 *          Second Antiphon's ordinary Sunday refrain, never a feast's; "O
 *          only-begotten Son" only when printed in full (a cue is counted and
 *          left); the NEWEST file by upload time wins and every wording is
 *          reported by file name and count; the report never quotes a text;
 *          an existing private file keeps the keys the builder does not own.
 *
 * Synthetic placeholders only: no licensed text in this file, ever
 * (projects/antiochian-liturgy/CLAUDE.md). The builder's selectors match
 * OCA-base phrases (Psalm 148:1, "risen from the dead"), which the fixtures
 * use with made-up words around them. In process (boot + dispatch), no port.
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const req = (...p) => require(path.join(ROOT, ...p));
const { invalidateOverlayCascade } = req('server-lib', 'overlays', 'cascade');
const { invalidateVariableSourceOverlay } = req('server-lib', 'sources', 'variable-source-overlay');
const builder = req('scripts', 'antiochian', 'sunday-fixed-texts');
const { doc, H, P, I, REFRAIN, VERSE, run, ROW, ARABIC } = req('test', 'fixtures', 'antiochian', 'read-files');

const ENV_KEYS = ['PRIVATE_FIXED_TEXTS_DIR', 'PRIVATE_VARIABLE_SOURCES_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
const SENTINEL = (tag) => `GL151 SYNTHETIC PLACEHOLDER ${tag}`;
const SENT_RE = /GL151 SYNTHETIC/;
const TYLER = 'st-john-damascus-tyler';

// An ordinary Sunday with no second koinonikon, refrains-only under antiochian.
const SUNDAY = '/api/liturgy?date=2027-10-24&format=json';
const WEEKDAY = '/api/liturgy?date=2027-10-25&format=json';          // Monday
const PENTECOSTARION = '/api/liturgy?date=2027-05-09&format=json';   // Thomas Sunday
const DORMITION = '/api/liturgy?date=2027-08-15&format=json';        // a Sunday in 2027

function plant(dir, id, rel, data) {
  const abs = path.join(dir, id, ...rel.split('/'));
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, JSON.stringify(data));
}

describe('Antiochian Sunday refrains, entrance and communion hymns from the private roots (GL-151)', () => {
  let ctx, dispatch, tmp, fixedDir, vsDir, savedEnv;

  function reset() {
    for (const id of ['antiochian', 'antiochian-aocana', 'oca', TYLER]) invalidateOverlayCascade(id);
    invalidateVariableSourceOverlay();
  }
  before(() => {
    savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl151-'));
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
  });
  after(() => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k];
    }
    reset();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  beforeEach(() => {
    // Fresh, empty roots for every case: a developer's real private files never reach a probe.
    fixedDir = fs.mkdtempSync(path.join(tmp, 'fixed-'));
    vsDir = fs.mkdtempSync(path.join(tmp, 'vs-'));
    for (const k of ENV_KEYS) delete process.env[k];
    Object.assign(process.env, { PRIVATE_FIXED_TEXTS_DIR: fixedDir, PRIVATE_VARIABLE_SOURCES_DIR: vsDir });
    reset();
  });

  function get(url) {
    return new Promise((resolve, reject) => {
      let status = 0; const chunks = [];
      const res = {
        setHeader() {}, getHeader() {}, removeHeader() {},
        writeHead(s) { status = s; },
        write(c) { chunks.push(String(c)); },
        on() {}, once() {},
        end(body) { if (body != null) chunks.push(String(body)); resolve({ status, body: chunks.join('') }); },
      };
      try { dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
    });
  }
  async function render(url, translation) {
    const u = translation ? `${url}&translation=${translation}` : url;
    const r = await get(u);
    assert.equal(r.status, 200, `${u} -> ${r.status}: ${r.body.slice(0, 200)}`);
    const j = JSON.parse(r.body);
    assert.ok(!['local', 'store'].includes(j.jurisdictionPropers?.status),
      `${u}: a jurisdiction propers file applies to this date; re-point the probe to a date without one`);
    return j.blocks;
  }
  function plantAll() {
    plant(fixedDir, 'antiochian', 'liturgy-fixed.json', {
      'typical-antiphon-1': { refrain: SENTINEL('a1'), gloryRefrain: SENTINEL('a1 glory'), _guide: { refrain: 'synthetic.rtf' } },
      'typical-antiphon-2': { refrain: SENTINEL('a2') },
    });
    plant(vsDir, 'antiochian', 'liturgy-defaults.json', { entranceHymn: { resurrection: SENTINEL('entrance'), _guide: { resurrection: 'synthetic.rtf' } } });
    plant(vsDir, 'antiochian', 'daily-propers.json', { communionHymns: { sunday: SENTINEL('koinonikon') } });
    reset();
  }
  /** Each sentinel's block: id, section, and its index in the render. */
  function sentinels(blocks) {
    return blocks.map((b, i) => ({ i, id: b.id, section: b.section, text: b.text, b }))
      .filter(x => SENT_RE.test(x.text || ''));
  }

  it('INV-1: an ordinary Sunday takes all five from the private roots, each in its own block and position', async () => {
    const empty = await render(SUNDAY, 'antiochian');
    // The probe can fail: with empty roots, no sentinel anywhere.
    assert.deepEqual(sentinels(empty).map(x => x.id), []);
    const idx = (id) => { const i = empty.findIndex(b => b.id === id); assert.ok(i >= 0, `no block '${id}' with empty roots; re-point`); return i; };

    plantAll();
    const got = await render(SUNDAY, 'antiochian');
    assert.equal(got.length, empty.length, 'block count changed');
    const at = Object.fromEntries(sentinels(got).map(x => [x.id, x]));
    const expect = {
      'a1-r0':       ['First Antiphon', SENTINEL('a1')],
      'a1-grefrain': ['First Antiphon', SENTINEL('a1 glory')],
      'a2-r0':       ['Second Antiphon', SENTINEL('a2')],
      'entrance-hymn': ['Entrance Hymn', SENTINEL('entrance')],
      'ch-text':     ['Communion Hymn', SENTINEL('koinonikon')],
    };
    assert.deepEqual(Object.keys(at).sort(), Object.keys(expect).sort(), 'sentinels landed in other blocks');
    for (const [id, [section, text]] of Object.entries(expect)) {
      assert.equal(at[id].i, idx(id), `${id} moved`);
      assert.equal(at[id].section, section, `${id} changed section`);
      assert.equal(at[id].text, text, `${id} carries the wrong key`);
    }
    // Everything else is as it was.
    const changed = got.map((b, j) => (b.text !== empty[j].text && !SENT_RE.test(b.text) ? b.id : null)).filter(Boolean);
    assert.deepEqual(changed, [], 'other blocks changed text');
    // The two hymns: the stack's own text, credited to the jurisdiction.
    for (const [id, file] of [['entrance-hymn', 'liturgy-defaults.json'], ['ch-text', 'daily-propers.json']]) {
      const b = at[id].b;
      assert.equal(b.source, 'parish', `${id}: source`);
      assert.equal(b.sourceRef, `antiochian/${file}`, `${id}: sourceRef`);
      assert.equal(b.attribution, 'antiochian', `${id}: not credited to the jurisdiction`);
    }
    assert.equal(empty[idx('entrance-hymn')].source, 'liturgy-defaults', 'empty roots: the base table');
    assert.equal(empty[idx('ch-text')].source, 'daily-propers', 'empty roots: the base table');
    assert.ok(!empty[idx('entrance-hymn')].attribution && !empty[idx('ch-text')].attribution, 'empty roots: no credit');
  });

  it('INV-2: the base render, translation=oca and the Tyler parish keep the base text', async () => {
    const before = {};
    for (const t of [null, 'oca', TYLER]) before[t] = await render(SUNDAY, t);
    plantAll();
    for (const t of [null, 'oca', TYLER]) {
      const got = await render(SUNDAY, t);
      assert.deepEqual(sentinels(got).map(x => x.id), [], `${t || 'base'}: a sentinel reached it`);
      assert.deepEqual(got.map(b => [b.id, b.text, b.source]), before[t].map(b => [b.id, b.text, b.source]),
        `${t || 'base'}: the render changed`);
    }
  });

  it('INV-3: only the ordinary Sunday form changes (weekday, Pentecostarion Sunday, a Theotokos feast on Sunday)', async () => {
    const empty = {};
    for (const u of [WEEKDAY, PENTECOSTARION, DORMITION]) empty[u] = await render(u, 'antiochian');
    plantAll();

    // A weekday: its own entrance hymn and koinonikon; the refrains are the
    // typical antiphons' (a weekday sings them, with the psalm verses).
    const wk = await render(WEEKDAY, 'antiochian');
    for (const id of ['entrance-hymn', 'ch-text']) {
      const i = wk.findIndex(b => b.id === id);
      assert.ok(i >= 0, `weekday: no ${id}`);
      assert.equal(wk[i].text, empty[WEEKDAY][i].text, `weekday: ${id} changed`);
    }

    // Thomas Sunday: the Paschal entrance hymn and its own koinonikon stay.
    const pt = await render(PENTECOSTARION, 'antiochian');
    for (const id of ['entrance-hymn', 'ch-text']) {
      const i = pt.findIndex(b => b.id === id);
      assert.ok(i >= 0, `Pentecostarion Sunday: no ${id}`);
      assert.equal(pt[i].text, empty[PENTECOSTARION][i].text, `Pentecostarion Sunday: ${id} changed`);
      assert.notEqual(pt[i].source, 'parish', `Pentecostarion Sunday: ${id} came from the stack`);
    }

    // Dormition on a Sunday: the Sunday entrance hymn (the Guide prints the
    // ordinary Sunday eisodikon on such days), the feast's koinonikon.
    const dm = await render(DORMITION, 'antiochian');
    const ent = dm.find(b => b.id === 'entrance-hymn');
    const ch = dm.findIndex(b => b.id === 'ch-text');
    assert.equal(ent && ent.text, SENTINEL('entrance'), 'Dormition Sunday: the Sunday entrance hymn is the Guide\'s');
    assert.equal(dm[ch].text, empty[DORMITION][ch].text, 'Dormition Sunday: the feast koinonikon changed');
    assert.ok(!SENT_RE.test(dm[ch].text));
  });
});

// ── The builder, on synthetic Guide files ─────────────────────────────────────

const { execFileSync } = require('node:child_process');
const { para, C } = req('test', 'fixtures', 'antiochian', 'read-files');

const PS148 = 'Praise the Lord from the heavens';    // the selector's OCA-base phrase
const RISEN = 'risen from the dead';                  // ditto
const CUE = 'Glory… Both now… O only begotten Son, synthetic words…';   // a cue's shape, made-up words
const LONG_OBS = `O only-begotten Son ${'synthetic '.repeat(30)}save us.`;
const LONG_VERSE = `Synthetic verse ${'words '.repeat(30)}end.`;

/** A synthetic Liturgy (READ) file printing the sections given. */
function readFile({ pre, a1, a1extra = [], a2, obs = CUE, a2extra = [], ent, koin, koin2, ainoi, heading = H } = {}) {
  return Buffer.from(doc(
    ...(pre ? [P(pre)] : []),
    heading('RESURRECTIONAL APOLYTIKION IN TONE ONE'), P('zeta words'),
    ...(a1 ? [heading('THE FIRST ANTIPHON'), VERSE(1, 'verse words'), ...a1extra, REFRAIN(run(a1)), P('Glory placeholder (Refrain)')] : []),
    ...(a2 ? [heading('THE SECOND ANTIPHON'), VERSE(1, 'verse words'), ...a2extra, REFRAIN(run(a2)), ...(obs ? [P(obs)] : [])] : []),
    ...(ent ? [heading('THE EISODIKON (ENTRANCE HYMN) OF ORDINARY SUNDAYS'), P(ent), I('Now sing the made-up hymns.')] : []),
    ...(ainoi ? [heading('AINOI (PRAISES) IN TONE ONE'), P(ainoi)] : []),
    ...(koin ? [heading('KOINONIKON (COMMUNION HYMN) OF THE SYNTHETIC FEAST IN TONE EIGHT'), P(koin)] : []),
    ...(koin2 ? [heading('KOINONIKON (COMMUNION HYMN) FOR A SECOND SYNTHETIC THING IN TONE EIGHT'), P(koin2)] : []),
  ), 'latin1');
}
const ALL = {
  a1: 'Synthetic first refrain.', a2: `Synthetic O Son, Who art ${RISEN}; alpha.`,
  ent: 'Synthetic come words.', koin: `${PS148}. Synthetic highest.`,
};
const FIXTURE_TEXTS = /Synthetic (first refrain|O Son|come words|highest|odd|old)|synthetic old/;

describe('sunday-fixed-texts builder (GL-151), synthetic Guide files', () => {
  it('INV-4a: each section comes from its own heading; a feast refrain, a cue and the Ainoi are not taken', () => {
    const s = builder.sectionsOf(readFile({ ...ALL, pre: 'A title line before any heading.', ainoi: `Synthetic breath. ${PS148}, synthetic.` }));
    assert.equal(s['antiphon1-refrain'].text, 'Synthetic first refrain.');
    assert.equal(s['antiphon2-refrain-sunday'].text, `Synthetic O Son, Who art ${RISEN}; alpha.`);
    assert.deepEqual(s['only-begotten-son'], { cue: true }, 'the Guide\'s cue is not the hymn');
    assert.equal(s['eisodikon-sunday'].text, 'Synthetic come words.', 'the first line, not the italic rubric');
    assert.equal(s['koinonikon-sunday'].text, `${PS148}. Synthetic highest.`, 'the koinonikon heading, not the Ainoi');

    const feast = builder.sectionsOf(readFile({ a2: 'Synthetic O Son, Who wast made up; beta.' }));
    assert.equal(feast['antiphon2-refrain-sunday'], undefined, 'a feast refrain is not the Sunday refrain');
    const ainoiOnly = builder.sectionsOf(readFile({ ainoi: `${PS148}. Synthetic.` }));
    assert.equal(ainoiOnly['koinonikon-sunday'], undefined, 'Psalm 148:1 under the Ainoi is not the koinonikon');
    const two = builder.sectionsOf(readFile({ koin: `${PS148}, first.`, koin2: `${PS148}, second.` }));
    assert.equal(two['koinonikon-sunday'].text, `${PS148}, first.`, 'the first printing in a file');
  });

  it('INV-4a2: "O only-begotten Son" in full only; a long verse or a short line is not it; no line, no cue', () => {
    const full = builder.sectionsOf(readFile({ a2: `Synthetic ${RISEN}.`, obs: `Glory… Both now… ${LONG_OBS}` }));
    assert.equal(full['only-begotten-son'].text, LONG_OBS, 'printed in full: taken, without the doxology cue');
    const verse = builder.sectionsOf(readFile({ a2: `Synthetic ${RISEN}.`, a2extra: [P(LONG_VERSE)] }));
    assert.deepEqual(verse['only-begotten-son'], { cue: true }, 'a long psalm verse is not the hymn');
    const short = builder.sectionsOf(readFile({ a2: `Synthetic ${RISEN}.`, obs: 'O only-begotten Son, synthetic.' }));
    assert.deepEqual(short['only-begotten-son'], { cue: true }, 'a short line is a cue');
    const none = builder.sectionsOf(readFile({ a2: `Synthetic ${RISEN}.`, obs: null }));
    assert.equal(none['only-begotten-son'], undefined, 'not printed at all: not even a cue');
  });

  it('INV-4a3: a heading is centred upper case with a word; a left line, a centred number or mixed-case line are body', () => {
    const centredOnly = builder.sectionsOf(readFile({ ...ALL, heading: C }));
    assert.equal(centredOnly['antiphon1-refrain'].text, 'Synthetic first refrain.', 'centred, not underlined: still a heading');
    const left = builder.sectionsOf(readFile({ ...ALL, heading: P }));
    assert.deepEqual(Object.keys(left), [], 'a left-aligned capital line is not a heading');
    // Centred body lines before the refrain: a heading would end the group there.
    for (const line of ['12.', 'Synthetic CAPS in a centred line']) {
      const s = builder.sectionsOf(readFile({ ...ALL, a1extra: [C(line)] }));
      assert.equal(s['antiphon1-refrain']?.text, 'Synthetic first refrain.', `"${line}" was taken for a heading`);
    }
  });

  it('INV-4b: bilingual files: the English column only, and no Arabic paragraph', () => {
    const rows = Buffer.from(doc(H('THE FIRST ANTIPHON'),
      ROW('Synthetic verse.', run('Refrain: Synthetic right column.')),
      ROW('Refrain: Synthetic left column.', ARABIC)), 'latin1');
    assert.equal(builder.sectionsOf(rows)['antiphon1-refrain'].text, 'Synthetic left column.');
    const arabic = Buffer.from(doc(H('THE EISODIKON (ENTRANCE HYMN) OF ORDINARY SUNDAYS'),
      para('qr', `{\\f1 ${ARABIC}}`), P('Synthetic come words.')), 'latin1');
    assert.equal(builder.sectionsOf(arabic)['eisodikon-sunday'].text, 'Synthetic come words.');
  });

  it('INV-4c: the newest file by upload time wins; every wording is reported by file and count, never quoted', () => {
    const mk = (rel, time, text) => ({ rel, time, sections: { 'antiphon1-refrain': { text } } });
    const found = [
      mk('2020/Jan 05 2020 READ.rtf', Date.UTC(2020, 0, 1), 'Synthetic old wording.'),
      mk('2021/Jan 03 2021 READ.rtf', Date.UTC(2021, 0, 1), 'Synthetic old wording.'),
      // Named later, uploaded earlier: upload time decides, not the name.
      mk('2026/Zzz READ.rtf', Date.UTC(2019, 0, 1), 'Synthetic odd wording.'),
      mk('2022/Jan 02 2022 READ.rtf', Date.UTC(2022, 0, 1), 'synthetic old wording'),
    ];
    const r = builder.choose(found, { 'antiphon1-refrain': 'Synthetic base wording.' })['antiphon1-refrain'];
    assert.equal(r.chosen.file, '2022/Jan 02 2022 READ.rtf');
    assert.equal(r.chosen.text, 'synthetic old wording');
    assert.equal(r.files, 4);
    assert.deepEqual(r.variants.map(v => [v.count, v.newest, v.vsChosen]), [
      [2, '2021/Jan 03 2021 READ.rtf', 'punctuation or case only'],
      [1, '2026/Zzz READ.rtf', 'words differ'],
      [1, '2022/Jan 02 2022 READ.rtf', 'identical'],
    ]);
    assert.equal(r.vsBase, 'words differ');
    const text = builder.report({ 'antiphon1-refrain': r });
    assert.match(text, /4 files, 3 wording\(s\); newest 2022\/Jan 02 2022 READ\.rtf/);
    assert.doesNotMatch(text, FIXTURE_TEXTS, 'the report quotes a text');

    // Same upload time: the later file name wins, whatever the input order.
    const tie = builder.choose([mk('2026/B READ.rtf', 5, 'b'), mk('2026/A READ.rtf', 5, 'a')])['antiphon1-refrain'];
    assert.equal(tie.chosen.file, '2026/B READ.rtf');

    // A cue counts as a cue, not as a printing.
    const obs = (rel, v) => ({ rel, time: 1, sections: { 'only-begotten-son': v } });
    const c = builder.choose([obs('x/1 READ.rtf', { cue: true }), obs('x/2 READ.rtf', { cue: true }), obs('x/3 READ.rtf', { text: 'T' })])['only-begotten-son'];
    assert.equal(c.cues, 2);
    assert.equal(c.files, 1);
  });

  it('INV-4d: upload time comes from the sidecar, else the name, else the year', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl151-time-'));
    const rel = '2025/Mar 01 READ.rtf';
    const at = (name) => path.join(dir, name);
    try {
      fs.writeFileSync(`${at('a.rtf')}.headers`, 'HTTP/1.1 200 OK\nLast-Modified: Tue, 27 Oct 2026 22:03:20 GMT\n');
      assert.equal(builder.fileTime(at('a.rtf'), rel), Date.parse('Tue, 27 Oct 2026 22:03:20 GMT'));
      fs.writeFileSync(`${at('b.rtf')}.headers`, 'HTTP/1.1 200 OK\nETag: x\n');
      assert.equal(builder.fileTime(at('b.rtf'), rel), Date.UTC(2025, 2, 1), 'no Last-Modified: the name');
      fs.writeFileSync(`${at('c.rtf')}.headers`, 'Last-Modified: not a date\n');
      assert.equal(builder.fileTime(at('c.rtf'), rel), Date.UTC(2025, 2, 1), 'a bad date: the name');
      fs.writeFileSync(`${at('d.rtf')}.meta.json`, JSON.stringify({ lastModified: 'Wed, 01 Jul 2026 00:00:00 GMT' }));
      assert.equal(builder.fileTime(at('d.rtf'), rel), Date.UTC(2026, 6, 1), 'the meta sidecar');
      fs.writeFileSync(`${at('e.rtf')}.meta.json`, JSON.stringify({ etag: 'x' }));
      assert.equal(builder.fileTime(at('e.rtf'), rel), Date.UTC(2025, 2, 1), 'a meta sidecar without the time: the name');
      fs.writeFileSync(`${at('f.rtf')}.meta.json`, JSON.stringify({ lastModified: 'never' }));
      assert.equal(builder.fileTime(at('f.rtf'), rel), Date.UTC(2025, 2, 1), 'a bad meta time: the name');
      assert.equal(builder.fileTime(at('none.rtf'), rel), Date.UTC(2025, 2, 1));
      assert.equal(builder.nameTime('2019/04-07-2019 Bilingual READ.rtf'), Date.UTC(2019, 3, 7));
      assert.equal(builder.nameTime('2024/June 16 2024 READ.rtf'), Date.UTC(2024, 5, 16));
      assert.equal(builder.nameTime('2026/Pascha Apodosis READ.rtf'), Date.UTC(2026, 0, 1));
      assert.equal(builder.nameTime('2026/Theophany 2 READ.rtf'), Date.UTC(2026, 0, 1), 'a word that is not a month');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('INV-4e: the files it writes: its keys with a citation, foreign keys kept, an unprinted section left as it was', () => {
    const found = [{ rel: '2026/Jan 01 READ.rtf', time: 1, sections: {
      'antiphon1-refrain': { text: 'S1' }, 'antiphon2-refrain-sunday': { text: 'S2' },
      'only-begotten-son': { cue: true }, 'eisodikon-sunday': { text: 'S3' }, 'koinonikon-sunday': { text: 'S4' } } }];
    const result = builder.choose(found);
    const existing = {
      [builder.OUT_FILES.fixed]: { 'great-litany': { x: 'kept' }, 'only-begotten-son': 'kept too', _guide: { 'only-begotten-son': 'an earlier citation' },
        'typical-antiphon-1': { glory: 'kept three' }, 'typical-antiphon-2': null },
      [builder.OUT_FILES['daily-propers']]: null,
    };
    const files = builder.layerFiles(result, existing);
    assert.deepEqual(files.fixed['typical-antiphon-1'], { glory: 'kept three', refrain: 'S1', gloryRefrain: 'S1' });
    assert.deepEqual(files.fixed['typical-antiphon-2'], { refrain: 'S2' }, 'only the Sunday refrain; a null parent replaced');
    assert.deepEqual(files.fixed['great-litany'], { x: 'kept' }, 'a key the builder does not own is kept');
    assert.equal(files.fixed['only-begotten-son'], 'kept too', 'a cue only: the key is left as it was');
    assert.deepEqual(Object.keys(files.fixed._guide).sort(),
      ['only-begotten-son', 'typical-antiphon-1.gloryRefrain', 'typical-antiphon-1.refrain', 'typical-antiphon-2.refrain'],
      'its citations, and the earlier one of a key it left');
    assert.match(files.fixed._guide['typical-antiphon-1.refrain'], /^2026\/Jan 01 READ\.rtf /);
    assert.deepEqual(files['liturgy-defaults'].entranceHymn, { resurrection: 'S3' }, 'the weekday entrance hymn is not touched');
    assert.deepEqual(files['daily-propers'].communionHymns, { sunday: 'S4' });
    assert.equal(existing[builder.OUT_FILES.fixed]['typical-antiphon-1'].refrain, undefined, 'the input is not mutated');
  });

  it('INV-4f: which files are Liturgy files', () => {
    for (const n of ['Jan 03 2027 READ.rtf', 'Mar 25 Vesperal LIT.rtf', '2-Theophany-Vesperal-LIT.rtf',
      '03-04-2018 Tone 6 Eothinon 6 Variables FINAL.rtf', 'Jan 06 Bilingual Read BASIL.rtf']) {
      assert.ok(builder.isLiturgyFile(n), n);
    }
    for (const n of ['Jan 03 2027 ORTHROS.rtf', 'Aug 05 LITART.rtf', 'Aug 05 LITIA.rtf', 'Mar 09 2026 PRESAN.rtf',
      'Presanctified Liturgy.rtf', 'Jan 03 2027 READ.pdf', 'Raphael VIGIL.rtf', 'Jan 02 2027 VESP.rtf']) {
      assert.ok(!builder.isLiturgyFile(n), n);
    }
  });

  it('INV-4g: the CLI: newest Liturgy file wins, dry run writes nothing, the report quotes no text, exit codes', () => {
    const tmpd = fs.mkdtempSync(path.join(os.tmpdir(), 'gl151-cli-'));
    const script = path.join(ROOT, 'scripts', 'antiochian', 'sunday-fixed-texts.js');
    const cli = (args, env = {}) => {
      try { return { code: 0, out: execFileSync(process.execPath, [script, ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ...env } }) }; }
      catch (e) { return { code: e.status, out: `${e.stdout}${e.stderr}` }; }
    };
    const put = (dir, rel, buf, lastModified) => {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), buf);
      if (lastModified) fs.writeFileSync(`${path.join(dir, rel)}.headers`, `Last-Modified: ${lastModified}\n`);
    };
    try {
      const corpus = path.join(tmpd, 'guide-raw');
      put(corpus, '2026/Jan 04 2026 READ.rtf', readFile(ALL), 'Mon, 05 Jan 2026 00:00:00 GMT');
      put(corpus, '2025/Jan 05 2025 READ.rtf', readFile({ ...ALL, a1: 'Synthetic old refrain.' }), 'Mon, 06 Jan 2025 00:00:00 GMT');
      // Newer, but an Orthros file: never read.
      put(corpus, '2026/Jan 04 2026 ORTHROS.rtf', readFile({ a1: 'Synthetic odd refrain.' }), 'Fri, 01 Jan 2027 00:00:00 GMT');
      fs.mkdirSync(path.join(corpus, 'notes'));
      const out = path.join(tmpd, 'local-sources');

      const dry = cli(['--dir', corpus, '--out', out, '--dry-run']);
      assert.equal(dry.code, 0, dry.out);
      assert.match(dry.out, /First Antiphon refrain: 2 files, 2 wording\(s\); newest 2026\/Jan 04 2026 READ\.rtf/);
      assert.match(dry.out, /O only-begotten Son": printed in full in NO file \(a cue only, in 2 files\)/);
      assert.doesNotMatch(dry.out, FIXTURE_TEXTS, 'the CLI printed a text');
      assert.ok(!fs.existsSync(out), 'a dry run wrote something');

      fs.mkdirSync(path.join(out, 'fixed-texts', 'antiochian'), { recursive: true });
      fs.writeFileSync(path.join(out, builder.OUT_FILES.fixed), JSON.stringify({ 'great-litany': { x: 'kept' } }));
      const real = cli(['--dir', corpus, '--out', out]);
      assert.equal(real.code, 0, real.out);
      const read = (k) => JSON.parse(fs.readFileSync(path.join(out, builder.OUT_FILES[k]), 'utf8'));
      assert.equal(read('fixed')['typical-antiphon-1'].refrain, 'Synthetic first refrain.');
      assert.deepEqual(read('fixed')['great-litany'], { x: 'kept' });
      assert.equal(read('liturgy-defaults').entranceHymn.resurrection, 'Synthetic come words.');
      assert.equal(read('daily-propers').communionHymns.sunday, `${PS148}. Synthetic highest.`);
      assert.doesNotMatch(real.out, FIXTURE_TEXTS, 'the CLI printed a text');

      // A section printed nowhere: its file is not written, and the run says so (exit 1).
      const thin = path.join(tmpd, 'thin');
      put(thin, '2026/Jan 04 2026 READ.rtf', readFile({ ...ALL, koin: null }));
      const out2 = path.join(tmpd, 'out2');
      const r2 = cli(['--dir', thin, '--out', out2]);
      assert.equal(r2.code, 1, r2.out);
      assert.match(r2.out, /skip variable-sources\/antiochian\/daily-propers\.json: nothing to write/);
      assert.ok(!fs.existsSync(path.join(out2, builder.OUT_FILES['daily-propers'])));
      assert.ok(fs.existsSync(path.join(out2, builder.OUT_FILES.fixed)));

      assert.equal(cli(['--dir', path.join(tmpd, 'missing'), '--out', out2, '--dry-run']).code, 2, 'no corpus: exit 2');
      const byEnv = cli(['--out', out2, '--dry-run'], { ANTIOCHIAN_GUIDE_RAW: thin });
      assert.match(byEnv.out, new RegExp(`corpus: ${thin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: 1 Liturgy files read`), 'ANTIOCHIAN_GUIDE_RAW names the corpus');
    } finally { fs.rmSync(tmpd, { recursive: true, force: true }); }
  });
});
