/**
 * Contract: an Antiochian Sunday prints the SAME text on every surface (GL-068).
 *
 * The Antiochian Liturgy's variable sections come from a propers file in the
 * private store (GL-057), swapped in by /api/liturgy. Every other surface is
 * supposed to read that route, not assemble on its own: the booklet fetches
 * the URL the app built, the Parish Book dispatches a synthetic request
 * through the router (server-lib/parish-book/service-source.js), choir prep
 * fetches it over loopback. Until GL-057 the store was opened only by a
 * `?preview=` token that the Parish Book and choir prep never sent, so the
 * worry (code-survey.md) was that they would print OCA text on a Sunday the
 * app showed Antiochian. With no token and JURISDICTION_PUBLIC listing the
 * jurisdiction, this file proves they agree, block for block.
 *
 * One Sunday, one synthetic propers file replacing seven sections (Third
 * Antiphon, Troparia, Kontakia, Prokeimenon, Alleluia, Communion Hymn,
 * Dismissal), two of them keeping a base block. A Parish Book edition shaped
 * like the real one (stretch Troparia → Gospel, printCues omitted) but in the
 * `antiochian` translation, derived from that Sunday and two without a file.
 *
 *   INV-1  /api/liturgy: each swapped section holds the file's entries, in
 *          the file's order, where the base section sat; no OCA text of a
 *          swapped section survives. (The reference the others are held to.)
 *   INV-2  The server-rendered sheet (format=html) prints the swapped texts
 *          in the API's order and none of the OCA texts they replaced; the
 *          OCA sheet prints those (the probe can fail).
 *   INV-3  The Parish Book: book + this week's insert reconstruct the
 *          /api/liturgy service block for block (render keys); the swapped
 *          Troparia..Prokeimenon..Alleluia ride the insert's stretch, the
 *          Third Antiphon, Communion Hymn and Dismissal its `also` slots. A
 *          Sunday with no file reconstructs its own (OCA-worded) service.
 *   INV-4  (browser) The app page, and the booklet reached from it by its own
 *          Print button, print every /api/liturgy text in order, and no
 *          replaced OCA text; the booklet's `src` carries the translation.
 *   INV-5  (browser) The Parish Book insert page prints the insert's texts in
 *          order, the swapped ones among them.
 *   INV-6  Choir prep's Liturgy is /api/liturgy's, block for block.
 *
 * FALSIFIED (2026-12-19), each restored after:
 *   - service-source.js getService() dropping `translation` from its query:
 *     INV-3 and INV-5 fail, the rest pass.
 *   - booklet.html fetching `src` less its &translation=: INV-4 fails alone.
 *   - app.js printBooklet() stripping &translation= from the booklet `src`:
 *     INV-4 fails alone.
 *   - api-choir-prep.js dropping translationSuffix: INV-6 fails alone.
 *   - api-liturgy.js not applying the propers: every INV fails.
 *
 * Synthetic text only, in a temp dir outside the checkout: the real propers
 * are licensed (projects/antiochian-liturgy/CLAUDE.md).
 *
 * Run: npm run test:contracts
 */
'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gl068-'));
const STORE = path.join(TMP, 'store');
const BOOKS = path.join(TMP, 'parish-books');

// Before the server library loads: editions.js reads PARISH_BOOKS_DIR at
// require time; the propers loader reads the store env per request. The
// spawned server (INV-4..6) inherits the same three.
process.env.JURISDICTION_PROPERS_DIR = STORE;
process.env.JURISDICTION_PUBLIC = 'antiochian';
process.env.PARISH_BOOKS_DIR = BOOKS;

const { deriveBook, splitService, reconstruct, renderKey, project } =
  require(path.join(ROOT, 'server-lib', 'parish-book', 'split'));

// An ordinary Sunday after Theophany, and its neighbours with no file.
const SUNDAY = '2027-01-24';
const PLAIN = ['2027-01-17', '2027-01-31'];
const TRANSLATION = 'antiochian';
const PARISH = 'test-gl068-antiochian';
const EDITION = 'liturgy-test';

const S = s => `GL068 SYNTHETIC ${s}`;
const SECTIONS = {
  'Third Antiphon': [
    { id: 'j-a3-v0', type: 'verse', speaker: 'reader', text: S('third antiphon verse one') },
    { id: 'j-a3-r0', type: 'hymn', speaker: 'choir', text: S('resurrectional troparion as refrain') },
    { id: 'j-a3-v1', type: 'verse', speaker: 'reader', text: S('third antiphon verse two') },
  ],
  Troparia: [
    { id: 'j-trop-0', type: 'hymn', speaker: 'choir', text: S('resurrectional troparion') },
    { id: 'j-trop-1', type: 'hymn', speaker: 'choir', text: S('troparion of the saint') },
  ],
  Kontakia: [
    { id: 'j-kont-0', type: 'hymn', speaker: 'choir', text: S('kontakion') },
  ],
  Prokeimenon: [
    { keep: 'prok-rubric' },
    { id: 'j-prok-r', type: 'response', speaker: 'choir', text: S('prokeimenon refrain') },
    { id: 'j-prok-v', type: 'verse', speaker: 'reader', text: S('prokeimenon verse') },
  ],
  Alleluia: [
    { id: 'j-all-v0', type: 'verse', speaker: 'reader', text: S('alleluia verse one') },
    { id: 'j-all-v1', type: 'verse', speaker: 'reader', text: S('alleluia verse two') },
  ],
  'Communion Hymn': [
    { id: 'j-ch', type: 'hymn', speaker: 'choir', text: S('communion hymn') },
  ],
  Dismissal: [
    { id: 'j-dis', type: 'prayer', speaker: 'priest', text: S('dismissal') },
    { keep: 'dis-amen' },
  ],
};
const SENTINELS = Object.values(SECTIONS).flat().filter(e => e.text).map(e => e.text);

function writePropers() {
  const dir = path.join(STORE, 'antiochian', 'liturgy');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${SUNDAY}.json`), JSON.stringify({
    _source: 'GL068 synthetic Guide file', date: SUNDAY, jurisdiction: 'antiochian', service: 'liturgy',
    sections: SECTIONS,
  }));
}

const EDITION_CFG = {
  parish: PARISH, parishName: 'GL-068 Test Parish', id: EDITION, order: 1,
  title: 'The Divine Liturgy (GL-068 test)', subtitle: 'synthetic', service: 'liturgy', translation: TRANSLATION,
  membership: { weekday: 'sunday' }, sampleYears: [2027], anchorShare: 1,
  stretches: [{ id: 'propers', label: 'The Troparia through the Holy Gospel', fromSection: 'Troparia', toSection: 'Gospel Reading' }],
  omit: { printCues: true },
};

/** The edition and its frozen book, derived the way scripts/parish-book-build.js
 *  derives one: from the services getService() returns. */
async function writeEdition(ctx) {
  const { getService } = require(path.join(ROOT, 'server-lib', 'parish-book', 'service-source'));
  const samples = [];
  for (const date of [SUNDAY, ...PLAIN]) {
    const svc = await getService(ctx, EDITION_CFG, date);
    samples.push({ date, blocks: svc.blocks });
  }
  const book = deriveBook(samples, EDITION_CFG);
  fs.mkdirSync(path.join(BOOKS, PARISH), { recursive: true });
  fs.writeFileSync(path.join(BOOKS, PARISH, `${EDITION}.json`), JSON.stringify(EDITION_CFG));
  fs.writeFileSync(path.join(BOOKS, PARISH, `${EDITION}.book.json`), JSON.stringify({
    edition: { parish: PARISH, id: EDITION, title: EDITION_CFG.title, service: 'liturgy', translation: TRANSLATION },
    builtFrom: { commit: 'test', sampleYears: [2027], claimed: 3, fits: 3, misfits: [] },
    ...book,
  }));
  return book;
}

// ── Text helpers ─────────────────────────────────────────────────────────────
// Surfaces lay text out differently (a line break becomes <br> or its own
// element, so textContent joins the lines with no space; quotes may be
// curled), so text is compared with markup and ALL whitespace removed.
const norm = s => String(s || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, '');
/** A block's text as a probe: its first 40 normalised characters. */
const probe = t => norm(t).slice(0, 40);

/** Asserts each needle occurs in `hay`, each after the one before. */
function assertInOrder(hay, needles, where) {
  const h = norm(hay);
  let at = 0;
  for (const n of needles) {
    const i = h.indexOf(n, at);
    assert.ok(i >= 0, `${where}: "${n}" is missing${h.indexOf(n) >= 0 ? ' (it is there, but out of order)' : ''}`);
    at = i + n.length;
  }
}

after(() => fs.rmSync(TMP, { recursive: true, force: true }));

// Computed once by the in-process suite, reused by the browser suite.
let OCA, ANT, LEAKED;

describe('an Antiochian Sunday, the same text on every surface (GL-068)', () => {
  let ctx, dispatch, book;
  before(async () => {
    assert.ok(!fs.existsSync(path.join(ROOT, 'local-sources', 'antiochian', 'liturgy', `${SUNDAY}.json`)),
      `a git-ignored local-sources file for ${SUNDAY} would outrank the store: pick another Sunday`);
    writePropers();
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
    book = await writeEdition(ctx);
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
  async function json(url) {
    const r = await get(url);
    assert.equal(r.status, 200, `${url} -> ${r.status}: ${r.body.slice(0, 200)}`);
    return JSON.parse(r.body);
  }

  it('INV-1: /api/liturgy swaps each section in place, in the file\'s order', async () => {
    OCA = await json(`/api/liturgy?date=${SUNDAY}&translation=oca`);
    ANT = await json(`/api/liturgy?date=${SUNDAY}&translation=${TRANSLATION}`);
    assert.equal(ANT.jurisdictionPropers.status, 'store', JSON.stringify(ANT.jurisdictionPropers));
    assert.equal(ANT.jurisdictionPropers.applied, true);
    assert.deepEqual(ANT.jurisdictionPropers.missingKeeps, []);

    // Sections in the same order as the base: a swap moves nothing.
    const order = blocks => blocks.map(b => b.section).filter((s, i, a) => s !== a[i - 1]);
    assert.deepEqual(order(ANT.blocks), order(OCA.blocks));

    for (const [section, entries] of Object.entries(SECTIONS)) {
      const want = entries.map(e => e.keep || e.id);
      const got = ANT.blocks.filter(b => b.section === section).map(b => b.id);
      assert.deepEqual(got, want, `${section}: the file's entries, in order`);
      // In place: the same block sits just before it (the same section, when
      // that one was swapped too).
      const at = OCA.blocks.findIndex(b => b.section === section);
      assert.ok(at > 0, `the OCA render has a ${section}`);
      const prevOca = OCA.blocks[at - 1];
      const prevAnt = ANT.blocks[ANT.blocks.findIndex(b => b.section === section) - 1];
      const key = b => SECTIONS[b.section] ? b.section : b.id;
      assert.equal(key(prevAnt), key(prevOca), `${section} follows what the OCA one followed`);
    }

    // The OCA text each swap removed: the probe the other surfaces are held to.
    const antTexts = new Set(ANT.blocks.map(b => probe(b.text)));
    LEAKED = [...new Set(OCA.blocks
      .filter(b => SECTIONS[b.section] && b.text && b.type !== 'rubric')
      .map(b => probe(b.text))
      .filter(p => p.length >= 20 && !antTexts.has(p)))];
    assert.ok(LEAKED.length >= 5, `few replaced OCA texts to probe with: ${LEAKED.length}`);
    const antAll = norm(ANT.blocks.map(b => b.text).join(' '));
    for (const p of LEAKED) assert.ok(!antAll.includes(p), `/api/liturgy still prints the OCA "${p}"`);
  });

  it('INV-2: the server-rendered sheet prints the API\'s text, not the OCA it replaced', async () => {
    const ant = await get(`/api/liturgy?date=${SUNDAY}&translation=${TRANSLATION}&format=html`);
    assert.equal(ant.status, 200);
    assertInOrder(ant.body, SENTINELS.map(probe), 'format=html');
    const body = norm(ant.body);
    for (const p of LEAKED) assert.ok(!body.includes(p), `the sheet prints the replaced OCA "${p}"`);

    const oca = await get(`/api/liturgy?date=${SUNDAY}&format=html`);
    const ocaBody = norm(oca.body);
    assert.ok(LEAKED.every(p => ocaBody.includes(p)), 'probe can fail: the OCA sheet prints the replaced texts');
  });

  it('INV-3: Parish Book: book + insert = /api/liturgy, block for block', async () => {
    const ins = await json(`/api/parish-book/insert?parish=${PARISH}&date=${SUNDAY}`);
    assert.equal(ins.fits, true, `insert fits: ${ins.reason || ''} ${JSON.stringify(ins.misfit || '')}`);
    assert.equal(ins.edition, EDITION);

    const keys = blocks => blocks.map(renderKey);
    const want = keys(project(ANT.blocks, book.omit));
    const got = keys(reconstruct(book, ins));
    const i = got.findIndex((k, n) => k !== want[n]);
    assert.equal(i, -1, `first difference at block ${i}: book+insert ${got[i]} vs service ${want[i]}`);
    assert.equal(got.length, want.length);

    // Where each swap rides: the stretch for Troparia..Alleluia, the occasional
    // slots for the Third Antiphon, the Communion Hymn and the Dismissal.
    const stretch = ins.stretches.find(s => s.id === 'propers').blocks.map(b => b.id);
    for (const s of ['Troparia', 'Kontakia', 'Prokeimenon', 'Alleluia']) {
      const ids = SECTIONS[s].map(e => e.keep || e.id);
      const at = stretch.indexOf(ids[0]);
      assert.ok(at >= 0, `${s} is in the insert's stretch`);
      assert.deepEqual(stretch.slice(at, at + ids.length), ids, `${s} in the file's order in the stretch`);
    }
    const alsoIds = ins.also.flatMap(a => a.blocks.map(b => b.id));
    for (const id of ['j-a3-v0', 'j-a3-r0', 'j-a3-v1', 'j-ch', 'j-dis']) {
      assert.ok(alsoIds.includes(id), `${id} is on the insert`);
    }
    const insText = norm([...ins.stretches, ...ins.also].flatMap(x => x.blocks).map(b => b.text).join(' '));
    for (const p of LEAKED) assert.ok(!insText.includes(p), `the insert prints the replaced OCA "${p}"`);

    // A Sunday with no file: book + insert is that Sunday's own service.
    const plainSvc = await json(`/api/liturgy?date=${PLAIN[0]}&translation=${TRANSLATION}`);
    assert.equal(plainSvc.jurisdictionPropers.status, 'no-file');
    const plain = await json(`/api/parish-book/insert?parish=${PARISH}&date=${PLAIN[0]}`);
    assert.equal(plain.fits, true, plain.reason);
    assert.deepEqual(keys(reconstruct(book, plain)), keys(project(plainSvc.blocks, book.omit)));
    assert.ok(!JSON.stringify(plain).includes('GL068 SYNTHETIC'), 'no swapped text on a Sunday with no file');

    // Probe can fail: split against the OCA service, this book does not
    // reconstruct the Antiochian one.
    const asOca = splitService(OCA.blocks, book);
    assert.ok(!asOca.fits || keys(reconstruct(book, asOca)).join('\n') !== want.join('\n'),
      'the OCA service must not reconstruct to the Antiochian one');
  });
});

// ── The browser surfaces and choir prep, on a spawned server ────────────────
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { chromium = null; }

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3182);
const BASE = `http://localhost:${PORT}`;

describe('the app page, the booklet, the Parish Book page and choir prep (GL-068)', () => {
  let server, browser;
  before(async () => {
    assert.ok(ANT && LEAKED, 'the in-process suite ran first');
    server = spawn('node', ['server.js'], {
      cwd: ROOT, stdio: 'pipe',
      env: { ...process.env, PORT: String(PORT), LOG_LEVEL: 'silent' },
    });
    server.stdout.resume();
    server.stderr.resume();
    const start = Date.now();
    for (;;) {
      try { if ((await fetch(`${BASE}/healthz`)).ok) break; } catch (_) {}
      if (Date.now() - start > 30000) throw new Error(`server did not start on :${PORT}`);
      await new Promise(r => setTimeout(r, 300));
    }
    if (chromium) browser = await chromium.launch();
  });
  after(async () => {
    if (browser) await browser.close();
    if (server) server.kill();
  });

  /** Every /api/liturgy text, in order, as probes; a block whose text the
   *  surface does not print (printCues the pew follows by ear) is left out by
   *  the caller. */
  const apiProbes = blocks => blocks.filter(b => b.text && norm(b.text)).map(b => probe(b.text));

  it('INV-4: the app page, and the booklet its Print button opens', { skip: !chromium && 'playwright not installed' }, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/?date=${SUNDAY}&svc=liturgy&translation=${TRANSLATION}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#p-body .svc-sec'), null, { timeout: 30000 });
    const appText = await page.evaluate(() => document.getElementById('p-body').textContent);
    assertInOrder(appText, apiProbes(ANT.blocks), 'the app page');
    for (const p of LEAKED) assert.ok(!norm(appText).includes(p), `the app page prints the replaced OCA "${p}"`);

    // The booklet, reached the way a parish reaches it.
    await Promise.all([
      page.waitForURL(/\/booklet\?/, { timeout: 30000 }),
      page.evaluate(() => printBooklet()),   // eslint-disable-line no-undef
    ]);
    const src = new URL(page.url()).searchParams.get('src');
    assert.equal(new URLSearchParams(src.split('?')[1]).get('translation'), TRANSLATION,
      `the booklet src carries the translation: ${src}`);
    await page.waitForFunction(() => !document.getElementById('btn-print').disabled, null, { timeout: 30000 });
    const bk = await page.evaluate(() => ({
      source: document.getElementById('bk-source').textContent,
      sheets: document.getElementById('bk-sheets').textContent,
    }));
    assertInOrder(bk.source, apiProbes(ANT.blocks), 'the booklet');
    const sheets = norm(bk.sheets);
    for (const s of SENTINELS) assert.ok(sheets.includes(probe(s)), `the booklet sheets print "${s}"`);
    for (const p of LEAKED) {
      assert.ok(!norm(bk.source).includes(p) && !sheets.includes(p), `the booklet prints the replaced OCA "${p}"`);
    }
    await page.close();
  });

  it('INV-5: the Parish Book insert page prints the insert, in order', { skip: !chromium && 'playwright not installed' }, async () => {
    const ins = await (await fetch(`${BASE}/api/parish-book/insert?parish=${PARISH}&date=${SUNDAY}`)).json();
    assert.equal(ins.fits, true, ins.reason);
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/parish-book?parish=${PARISH}&date=${SUNDAY}`);
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
    const text = await page.evaluate(() => document.getElementById('bk-source').textContent);
    const t = norm(text);
    for (const s of SENTINELS) assert.ok(t.includes(probe(s)), `the insert page prints "${s}"`);
    // The stretch is printed whole and in order (the slots follow it as "also").
    assertInOrder(text, apiProbes(ins.stretches.find(s => s.id === 'propers').blocks)
      .filter(p => !/^(ep|gos)/.test(p)), 'the insert page stretch');
    for (const p of LEAKED) assert.ok(!t.includes(p), `the insert page prints the replaced OCA "${p}"`);
    await page.close();
  });

  it('INV-6: choir prep\'s Liturgy is /api/liturgy\'s', async () => {
    const [prep, api] = await Promise.all([
      fetch(`${BASE}/api/choir-prep?date=${SUNDAY}&translation=${TRANSLATION}`).then(r => r.json()),
      fetch(`${BASE}/api/liturgy?date=${SUNDAY}&translation=${TRANSLATION}`).then(r => r.json()),
    ]);
    const lit = (prep.services || []).find(s => s.type === 'liturgy');
    assert.ok(lit, `choir prep offers the Liturgy: ${(prep.services || []).map(s => s.type)}`);
    assert.deepEqual(lit.blocks.map(renderKey), api.blocks.map(renderKey));
    assert.deepEqual(api.blocks.map(renderKey), ANT.blocks.map(renderKey), 'the spawned server renders what the in-process one did');
    assert.ok(lit.blocks.some(b => b.text === SENTINELS[0]));
  });
});
