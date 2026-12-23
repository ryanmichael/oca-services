/**
 * Feature contract: the feast and Pentecostarion propers files reach a stack
 * through its overlays (GL-141, the GL-119 follow-up).
 *
 * These files used to be read once at module load (server-lib/sources/
 * propers.js) or with the plain loader (matins-spec.js), so no overlay,
 * committed or private, could reach them: Antiochian text aligned into
 * them (GL-128) would have been dropped without a word and the render
 * would have stayed OCA. They are now read through the path cascade
 * (variable-source-overlay.js loadVariableSourceJSON) for the request's
 * stack: propers.js propersFor(stack), matins-spec.js readVariableSource.
 *
 * Each probe plants ONE synthetic node in the private STORE root (a temp
 * JURISDICTION_PROPERS_DIR, listed in JURISDICTION_PUBLIC; never committed)
 * for the `antiochian` overlay, and renders base, Tyler and antiochian.
 *
 *   INV-1  pentecostarion-sunday-overrides.json, Liturgy: the Sunday of the
 *          Holy Fathers' Beatitudes (day 42; 2027-06-13). Only the planted
 *          troparion's block changes, at its slot, credited to the
 *          jurisdiction ("Antiochian Pentecostarion").
 *   INV-2  pentecostarion-sunday-overrides.json, Vespers: the Pentecost Lord
 *          I Call stichera (day 49; the evening of 2027-06-19), read by
 *          assemble/for-date.js. The sentinel is sung; block count unchanged.
 *   INV-3  great-feast-variants.json, Liturgy: the Transfiguration entrance
 *          hymn (2027-08-06). Only that block; "Antiochian feast propers".
 *   INV-4  festal-matins/pentecost.json: the post-Gospel sticheron of
 *          Pentecost Matins (2027-06-20). Only that block; "Antiochian
 *          festal Matins".
 *   INV-5  feast-canons/transfiguration.json: the afterfeast canon's Ode 1
 *          irmos at Matins of 2027-08-10 (Canon I merged with the saint's),
 *          for antiochian-aocana (the antiochian stack sings no canon there).
 *   INV-6  An overlay that fails the propers validation (data-validators.js)
 *          leaves the stack on the base tables, warns by file and key path,
 *          never the text, and the request still answers 200.
 *   INV-7  Every other propers file reaches its slot, credited: daily-propers
 *          (a Saturday prokeimenon verse), cocelebrated-overlays (01-01
 *          kontakion), liturgy-defaults (the Sunday entrance hymn),
 *          general-menaion-propers (a monastic saint's prokeimenon verse),
 *          menaion-aposticha-verses (the 06-24 aposticha verse, at Vespers).
 *   INV-8  The dismissal's weekday patron (daily-propers dayPatrons) reaches
 *          the Vespers, Matins and Vesperal Liturgy dismissals.
 *   INV-9  The day label (liturgical-day-labels, great-feast-variants label)
 *          reaches `liturgicalLabel` of Liturgy, Vespers, Typika,
 *          Presanctified, Kneeling Vespers and Bridegroom Matins.
 *   INV-10 The Kneeling Vespers propers (pentecostarion-sunday-overrides day
 *          49) reach /api/kneeling-vespers.
 *   INV-11 A COMMITTED overlay reaches propersFor too: Tyler's
 *          translations/st-john-damascus-tyler/daily-propers.json.
 *   INV-12 Matins reads a private copy of the cached merge: the Gospel
 *          enrichment (which writes `gospel.text` into the spec) leaves the
 *          cache as the file stands. FALSIFIED BY: dropping cloneTree.
 *
 * In every probe the base render and translation=st-john-damascus-tyler are
 * deep-equal before and after the plant.
 * FALSIFIED BY (each run, each failed): INV-1/3 reverting
 * liturgy-from-orthocal.js to the module-level propers tables; INV-2
 * reverting for-date.js to them; INV-4/5 reverting matins-spec.js's
 * readVariableSource to the plain loadJSON. The guards behind INV-7..11 were
 * broken one by one with scripts/falsify-guards.js (GL-141 handoff).
 *
 * Synthetic placeholders only: no licensed text in this file, ever. In
 * process (boot + dispatch), so no port is taken.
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
const { invalidateOctoechosOverlay } = req('server-lib', 'sources', 'octoechos-overlay');
const { invalidateTriodionOverlay } = req('server-lib', 'sources', 'triodion-overlay');
const { invalidateVariableSourceOverlay } = req('server-lib', 'sources', 'variable-source-overlay');

const ID = 'antiochian';
const TYLER = 'st-john-damascus-tyler';
const ENV_KEYS = ['PRIVATE_VARIABLE_SOURCES_DIR', 'PRIVATE_FIXED_TEXTS_DIR', 'JURISDICTION_PROPERS_DIR', 'JURISDICTION_PUBLIC'];
const SENTINEL = (tag) => `GL141 SYNTHETIC PLACEHOLDER ${tag}`;
const SENT_RE = /GL141 SYNTHETIC/;

const baseFile = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, 'variable-sources', ...rel.split('/')), 'utf8'));
const at = (obj, p) => p.reduce((c, k) => c?.[k], obj);
const nest = (p, leaf) => p.reduceRight((acc, k) => ({ [k]: acc }), leaf);

describe('feast and Pentecostarion propers reach the overlay stack (GL-141)', () => {
  let ctx, dispatch, tmp, store;

  function reset() {
    invalidateOctoechosOverlay();
    invalidateTriodionOverlay();
    invalidateVariableSourceOverlay();
  }
  const savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]));

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gl141-'));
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
    store = fs.mkdtempSync(path.join(tmp, 'store-'));
    for (const k of ENV_KEYS) delete process.env[k];
    // Empty local roots, so a developer's real private files never reach the
    // probe; the store is the temp dir, listed for the jurisdiction.
    Object.assign(process.env, {
      PRIVATE_VARIABLE_SOURCES_DIR: path.join(tmp, 'no-local-vs'),
      PRIVATE_FIXED_TEXTS_DIR: path.join(tmp, 'no-local-fixed'),
      JURISDICTION_PROPERS_DIR: store,
      JURISDICTION_PUBLIC: ID,
    });
    reset();
  });

  /** Writes a sparse overlay for `rel` into the store, for overlay `id`. */
  function plant(rel, data, id = ID) {
    const abs = path.join(store, 'variable-sources', id, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, JSON.stringify(data));
    reset();
  }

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
    return JSON.parse(r.body);
  }
  /** base, Tyler and jurisdiction (`id`) renders of `url`. */
  async function renderAll(url, id = ID) {
    return { base: await render(url), tyler: await render(url, TYLER), anti: await render(url, id) };
  }
  /** Index of the block whose src addresses `file` at `p` (field optional). */
  function findBlock(blocks, file, p, field) {
    const i = blocks.findIndex(b => b.src && b.src.file === file
      && JSON.stringify(b.src.path) === JSON.stringify(p) && (field === undefined || b.src.field === field));
    assert.ok(i >= 0, `no block addressed ${file} ${p.join('.')} in the render; re-point this probe`);
    return i;
  }
  /** `got` differs from `baseline` at block `i` only. Returns that block. */
  function onlyAt(got, baseline, i, label) {
    assert.equal(got.blocks.length, baseline.blocks.length, `${label}: block count changed`);
    assert.equal(got.blocks[i].id, baseline.blocks[i].id, `${label}: block '${baseline.blocks[i].id}' moved`);
    assert.equal(got.blocks[i].section, baseline.blocks[i].section, `${label}: block changed section`);
    const elsewhere = got.blocks.filter((b, j) => j !== i && SENT_RE.test(b.text || '')).map(b => b.id);
    assert.deepEqual(elsewhere, [], `${label}: a sentinel landed in [${elsewhere.join(', ')}]`);
    const changed = got.blocks.map((b, j) => (j !== i && b.text !== baseline.blocks[j].text ? b.id : null)).filter(Boolean);
    assert.deepEqual(changed, [], `${label}: other blocks changed text`);
    return got.blocks[i];
  }
  /** Plants (for overlay `id`), re-renders that stack, and checks its block
   *  at `p` alone took the sentinel, credited to the antiochian jurisdiction
   *  as `provenance`; base and Tyler unchanged. */
  async function probe({ url, file, p, field, overlay, tag, provenance, id = ID }) {
    const before = await renderAll(url, id);
    const i = findBlock(before.anti.blocks, file, p, field);
    assert.ok(!SENT_RE.test(before.anti.blocks[i].text), 'probe can fail: no sentinel before the plant');
    assert.equal(before.anti.blocks[i].attribution, undefined, 'probe can fail: no credit before the plant');

    plant(file, overlay, id);
    const after = await renderAll(url, id);
    const b = onlyAt(after.anti, before.anti, i, id);
    assert.ok(b.text.includes(SENTINEL(tag)), `${file} ${p.join('.')}: the private node did not reach the ${id} render`);
    assert.equal(b.attribution, 'antiochian', 'the private text is credited to the jurisdiction');
    assert.equal(b.provenance, provenance);
    assert.deepEqual(after.base, before.base, 'no translation: the base render is unchanged');
    assert.deepEqual(after.tyler, before.tyler, 'Tyler: the parish render is unchanged');
    return b;
  }

  it('INV-1: pentecostarion-sunday-overrides.json reaches the Liturgy (Holy Fathers Sunday Beatitudes)', async () => {
    const file = 'pentecostarion-sunday-overrides.json';
    const arrPath = ['42', 'beatitudesTroparia'];
    // Arrays replace whole: restate the list, one element's text changed.
    const arr = JSON.parse(JSON.stringify(at(baseFile(file), arrPath)));
    assert.ok(Array.isArray(arr) && arr.length > 0, `${file} ${arrPath.join('.')} moved; re-point this probe`);
    arr[0] = { ...arr[0], text: SENTINEL('pso-liturgy') };
    await probe({
      url: '/api/liturgy?date=2027-06-13&format=json', file, p: [...arrPath, 0],
      overlay: nest(arrPath, arr), tag: 'pso-liturgy', provenance: 'Antiochian Pentecostarion',
    });
  });

  it('INV-2: pentecostarion-sunday-overrides.json reaches Vespers (Pentecost Lord I Call)', async () => {
    const file = 'pentecostarion-sunday-overrides.json';
    const arrPath = ['49', 'vespers', 'lordICall', 'stichera'];
    const arr = JSON.parse(JSON.stringify(at(baseFile(file), arrPath)));
    assert.ok(Array.isArray(arr) && arr.length > 0, `${file} ${arrPath.join('.')} moved; re-point this probe`);
    const url = '/api/service?service=vespers&date=2027-06-19&format=json';
    const before = await renderAll(url);
    const baseText = arr[0].text;
    const i = before.anti.blocks.findIndex(b => b.text === baseText);
    assert.ok(i >= 0, 'the first Pentecost sticheron is not sung at Vespers of 2027-06-19; re-point this probe');
    assert.equal(before.anti.blocks[i].section, 'Lord, I Have Cried', 'the probe sticheron sits at Lord I Call');

    arr[0] = { ...arr[0], text: SENTINEL('pso-vespers') };
    plant(file, nest(arrPath, arr));
    const after = await renderAll(url);
    const b = onlyAt(after.anti, before.anti, i, ID);
    assert.equal(b.text, SENTINEL('pso-vespers'), 'the private sticheron is sung at its slot');
    assert.deepEqual(after.base, before.base, 'no translation: the base render is unchanged');
    assert.deepEqual(after.tyler, before.tyler, 'Tyler: the parish render is unchanged');
  });

  it('INV-3: great-feast-variants.json reaches the Liturgy (Transfiguration entrance hymn)', async () => {
    const p = ['transfiguration', 'entranceHymn'];
    await probe({
      url: '/api/liturgy?date=2027-08-06&format=json', file: 'great-feast-variants.json', p,
      overlay: nest(p, SENTINEL('gfv')), tag: 'gfv', provenance: 'Antiochian feast propers',
    });
  });

  it('INV-4: festal-matins/<feast>.json reaches Matins (Pentecost post-Gospel sticheron)', async () => {
    const p = ['postGospelSticheron'];
    await probe({
      url: '/api/matins?date=2027-06-20&format=json', file: 'festal-matins/pentecost.json', p,
      // Plus an unread null leaf: the copy Matins takes of the merge must
      // carry nulls (feast-canons/synaxis-na-saints.json has `tone: null`).
      overlay: { ...nest([...p, 'text'], SENTINEL('festal-matins')), gl141UnreadNull: null }, tag: 'festal-matins',
      provenance: 'Antiochian festal Matins',
    });
  });

  it('INV-5: feast-canons/<feast>.json reaches an afterfeast Matins canon (Transfiguration, Ode 1 irmos)', async () => {
    // On antiochian-aocana (the antiochian stack's parent, same jurisdiction):
    // the antiochian stack's own weekday Matins of 2027-08-10 has no canon.
    const p = ['ode1', 'irmos'];
    await probe({
      id: 'antiochian-aocana',
      url: '/api/matins?date=2027-08-10&format=json', file: 'feast-canons/transfiguration.json', p,
      overlay: nest(p, SENTINEL('feast-canon')), tag: 'feast-canon', provenance: 'Antiochian feast canons',
    });
  });

  it('INV-6: an overlay failing validation leaves the base tables and warns without the text', async (t) => {
    const url = '/api/liturgy?date=2027-08-06&format=json';
    const before = await render(url, ID);
    // entranceHymn must be a string for a feast of the Lord: a number fails it.
    plant('great-feast-variants.json', { transfiguration: { entranceHymn: 141, label: SENTINEL('bad') } });
    const warn = t.mock.method(console, 'warn', () => {});
    const got = await render(url, ID);
    assert.deepEqual(got.blocks.map(b => b.text), before.blocks.map(b => b.text), 'an invalid overlay leaves the base text');
    const lines = warn.mock.calls.map(c => c.arguments.join(' '));
    const hit = lines.find(l => /propers: .*great-feast-variants\.json.*fail validation/.test(l));
    assert.ok(hit, `no validation warning; got:\n${lines.join('\n')}`);
    assert.match(hit, /great-feast-variants\.transfiguration\.entranceHymn/, 'the warning names the key path');
    assert.ok(!lines.some(l => SENT_RE.test(l)), 'a warning quoted the overlay text');
  });
  // ── Each remaining propers file, at one slot ──────────────────────────────
  const SLOTS = [
    { file: 'daily-propers.json', url: '/api/liturgy?date=2027-01-02&format=json',
      p: ['weekdayProkeimena', 'saturday', 'verse'], provenance: 'Antiochian Liturgy propers' },
    { file: 'cocelebrated-overlays.json', url: '/api/liturgy?date=2027-01-01&format=json',
      p: ['1-1', 'kontakion'], leaf: 'text', provenance: 'Antiochian feast propers' },
    { file: 'liturgy-defaults.json', url: '/api/liturgy?date=2027-01-03&format=json',
      p: ['entranceHymn', 'resurrection'], provenance: 'Antiochian Liturgy propers' },
    { file: 'general-menaion-propers.json', url: '/api/liturgy?date=2027-01-11&format=json',
      p: ['monastic', 'prokeimenon', 'verse'], provenance: 'Antiochian General Menaion' },
    { file: 'menaion-aposticha-verses.json', url: '/api/service?service=vespers&date=2027-06-23&format=json',
      p: ['6-24', 'apostichaVerses', 0], provenance: 'Antiochian Menaion', array: true },
  ];
  for (const slot of SLOTS) {
    it(`INV-7: ${slot.file} reaches its slot (${slot.p.join('.')})`, async () => {
      const tag = slot.file.replace(/\.json$/, '');
      let overlay;
      if (slot.array) {
        // Arrays replace whole: restate the list, one element changed.
        const arrPath = slot.p.slice(0, -1);
        const arr = JSON.parse(JSON.stringify(at(baseFile(slot.file), arrPath)));
        assert.ok(Array.isArray(arr), `${slot.file} ${arrPath.join('.')} moved; re-point this probe`);
        arr[slot.p[slot.p.length - 1]] = SENTINEL(tag);
        overlay = nest(arrPath, arr);
      } else {
        const leafPath = slot.leaf ? [...slot.p, slot.leaf] : slot.p;
        assert.equal(typeof at(baseFile(slot.file), leafPath), 'string', `${slot.file} ${leafPath.join('.')} moved; re-point this probe`);
        overlay = nest(leafPath, SENTINEL(tag));
      }
      await probe({ url: slot.url, file: slot.file, p: slot.p, overlay, tag, provenance: slot.provenance });
    });
  }

  /** Blocks of `r` whose text carries the sentinel `tag`. */
  const carrying = (r, tag) => r.blocks.filter(b => (b.text || '').includes(SENTINEL(tag)));

  it('INV-8: the weekday patron reaches the Vespers, Matins and Vesperal Liturgy dismissals', async () => {
    const urls = [
      '/api/service?service=vespers&date=2027-01-04&format=json',   // Monday evening: Tuesday's Vespers
      '/api/matins?date=2027-01-05&format=json',                    // Tuesday Matins
      '/api/vesperal-liturgy?date=2027-12-24&format=json',          // Nativity Eve, a Friday
    ];
    const before = [];
    for (const u of urls) before.push(await renderAll(u));
    plant('daily-propers.json', { dayPatrons: { tuesday: SENTINEL('patron'), friday: SENTINEL('patron') } });
    for (const [n, u] of urls.entries()) {
      const after = await renderAll(u);
      const hits = carrying(after.anti, 'patron');
      assert.ok(hits.length >= 1, `${u}: the overlay's day patron is not in the antiochian dismissal`);
      assert.ok(hits.every(b => /dismiss/i.test(`${b.section} ${b.id}`)), `${u}: the patron landed outside the dismissal: ${hits.map(b => b.id)}`);
      assert.equal(after.anti.blocks.length, before[n].anti.blocks.length, `${u}: block count changed`);
      assert.deepEqual(after.base, before[n].base, `${u}: the base render is unchanged`);
      assert.deepEqual(after.tyler, before[n].tyler, `${u}: the Tyler render is unchanged`);
    }
  });

  it('INV-9: the day label reaches liturgicalLabel on Liturgy, Vespers, Typika, Presanctified, Kneeling Vespers, Bridegroom Matins', async () => {
    const cases = [
      { url: '/api/liturgy?date=2027-06-13&format=json', tag: 'label-pent' },
      { url: '/api/service?service=vespers&date=2027-06-12&format=json', tag: 'label-pent' },
      { url: '/api/typika?date=2027-06-13&format=json', tag: 'label-pent' },
      { url: '/api/presanctified?date=2027-04-26&format=json', tag: 'label-hw' },
      { url: '/api/kneeling-vespers?date=2027-06-20&format=json', tag: 'label-feast' },
      { url: '/api/bridegroom-matins?date=2027-04-25&format=json', tag: 'label-night' },   // Palm Sunday evening
    ];
    const before = [];
    for (const c of cases) before.push(await renderAll(c.url));
    for (const [n, c] of cases.entries()) {
      assert.ok(before[n].anti.liturgicalLabel && !SENT_RE.test(before[n].anti.liturgicalLabel), `${c.url}: probe can fail`);
    }
    plant('liturgical-day-labels.json', {
      pentecostarionFeasts: { 'pentecostarion.week.7.sunday': SENTINEL('label-pent') },
      holyWeek: { monday: SENTINEL('label-hw') },
      bridegroomMatinsNights: { monday: SENTINEL('label-night') },
    });
    plant('great-feast-variants.json', { pentecost: { label: SENTINEL('label-feast') } });
    for (const [n, c] of cases.entries()) {
      const after = await renderAll(c.url);
      assert.equal(after.anti.liturgicalLabel, SENTINEL(c.tag), `${c.url}: the overlay's label did not reach liturgicalLabel`);
      assert.equal(after.base.liturgicalLabel, before[n].base.liturgicalLabel, `${c.url}: base label changed`);
      assert.equal(after.tyler.liturgicalLabel, before[n].tyler.liturgicalLabel, `${c.url}: Tyler label changed`);
    }
  });

  it('INV-10: the Kneeling Vespers propers (day 49) reach /api/kneeling-vespers', async () => {
    const url = '/api/kneeling-vespers?date=2027-06-20&format=json';
    const before = await renderAll(url);
    plant('pentecostarion-sunday-overrides.json',
      { 49: { kneelingVespers: { prokeimenon: { refrain: SENTINEL('kneeling') } } } });
    const after = await renderAll(url);
    assert.ok(carrying(after.anti, 'kneeling').length >= 1, 'the overlay prokeimenon is not sung');
    assert.equal(after.anti.blocks.length, before.anti.blocks.length, 'block count changed');
    assert.deepEqual(after.base, before.base, 'the base render is unchanged');
    assert.deepEqual(after.tyler, before.tyler, 'the Tyler render is unchanged');
  });

  it('INV-11: a committed overlay reaches propersFor (Tyler daily-propers)', () => {
    const { propersFor } = req('server-lib', 'sources', 'propers');
    const committed = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'variable-sources', 'translations', TYLER, 'daily-propers.json'), 'utf8'));
    const verse = committed.sundayProkeimena?.['1']?.verse;
    assert.equal(typeof verse, 'string', "Tyler's daily-propers overlay moved; re-point this probe");
    assert.notEqual(propersFor(null).SUNDAY_PROKEIMENA['1'].verse, verse, 'probe can fail: the base differs');
    assert.equal(propersFor(TYLER).SUNDAY_PROKEIMENA['1'].verse, verse);
    assert.equal(propersFor('oca').SUNDAY_PROKEIMENA['1'].verse, propersFor(null).SUNDAY_PROKEIMENA['1'].verse,
      'a stack without the overlay keeps the base');
  });
  it('INV-12: a Matins render never writes into the cached festal-matins merge', async () => {
    const { loadVariableSourceJSON } = req('server-lib', 'sources', 'variable-source-overlay');
    const file = 'festal-matins/pentecost.json';
    const pristine = JSON.stringify(baseFile(file));
    plant(file, { postGospelSticheron: { text: SENTINEL('cache') } });
    for (const stack of [null, ID]) {
      const url = '/api/matins?date=2027-06-20&format=json';
      const first = await render(url, stack);
      const cached = JSON.parse(JSON.stringify(loadVariableSourceJSON(file, stack)));
      assert.ok(first.blocks.some(b => /gospel/i.test(b.id)), 'probe can fail: Pentecost Matins reads a Gospel');
      // The Gospel enrichment writes `text` into the spec's gospel node.
      assert.equal(cached.gospel?.text, undefined, `${stack || 'base'}: the render wrote into the cached merge`);
      if (!stack) assert.equal(JSON.stringify(cached), pristine, 'base: the cached merge is the file as it stands');
      const second = await render(url, stack);
      assert.deepEqual(second.blocks.map(b => b.text), first.blocks.map(b => b.text), `${stack || 'base'}: a second render differs`);
    }
  });
});
