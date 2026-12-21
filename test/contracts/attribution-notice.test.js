/**
 * Feature contract: a licensed text is credited to its source and carries its
 * attribution notice (GL-067). Spec: features/attribution-notice.md
 *
 * Until 2026-12-18 a section swapped in from an Antiochian propers file had no
 * `provenance`, so /api/liturgy fell back to 'OCA': the Guide's text (largely
 * Holy Transfiguration Monastery's translation) was credited to the OCA, and
 * no surface said whose texts these were. The permission (GL-032) asks for
 * attribution and no monetization.
 *
 *   INV-1  A swapped section's blocks sit where the base section sat, and each
 *          is credited to its document (the file's `_source`, or an entry's
 *          own), never 'OCA'. FALSIFIED BY: dropping stampPropers() from
 *          applyServicePropers in overlays/jurisdiction-propers.js, the hook
 *          every route runs since GL-072 (provenance reverts to 'OCA').
 *   INV-2  The response carries ONE notice for the jurisdiction, its wording
 *          the single constant in overlays/attribution.js, its `sources` the
 *          blocks' provenance. The same date with no Antiochian text (base
 *          OCA) carries none of the fixtures' text (only, since GL-123, the
 *          grant's credit for HTM's Octoechos Beatitudes), and a day with no
 *          licensed text at all carries no notice and stamps no block (the
 *          probe can fail).
 *   INV-3  Fixed text the jurisdiction's overlays introduced (the pew book) is
 *          credited 'Antiochian pew book'; a parish layer's own wording on top
 *          of it is the parish's, not the book's, and is not stamped.
 *   INV-4  The Parish Book: the insert carrying the swapped section, and the
 *          book printing the pew-book text, both carry the notice; an insert
 *          or book with no licensed text carries none.
 *   INV-5  The server-rendered sheet (format=html) prints the notice once,
 *          verbatim, as a footnote after the service.
 *   INV-6  The wording lives in one place: the notice string appears in
 *          exactly one source file. It is the grantors' wording, final: no
 *          `placeholder` flag in the constant or the response (GL-122).
 *   INV-7  (browser) ONE footnote per document, verbatim, after the last
 *          service, never inside a section: the app page, the booklet, the
 *          Parish Book insert and the book, and a choir-prep page holding two
 *          services that both carry licensed text (GL-122). FALSIFIED BY:
 *          dropping the `attribution` option at any one call site (app.js,
 *          booklet.html, parish-book.js ×2); printing a notice per service.
 *   INV-8  No section carries a notice of its own: no block's text holds the
 *          wording, and the renderer's footnote is not a `.svc-sec`.
 *   INV-9  The renderer prints the server's wording verbatim, once, at the
 *          end, however many services' arrays it is handed (no browser).
 *          FALSIFIED BY: changing one character of the wording in
 *          public/scripts/renderer.js only; emitting one footnote per array.
 *
 * Synthetic texts only: the propers file, the Parish Book editions and the
 * in-memory overlays are written for this test, in a temp dir outside the
 * checkout. No licensed text is used.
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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gl067-'));
const STORE = path.join(TMP, 'store');
const BOOKS = path.join(TMP, 'parish-books');

// Set before the server library loads: editions.js reads PARISH_BOOKS_DIR at
// require time, the propers loader reads the store env per request.
process.env.JURISDICTION_PROPERS_DIR = STORE;
process.env.JURISDICTION_PUBLIC = 'antiochian';
process.env.PARISH_BOOKS_DIR = BOOKS;

const { NOTICES } = require(path.join(ROOT, 'server-lib', 'overlays', 'attribution'));
const { registerInMemoryOverlay, clearInMemoryOverlay } = require(path.join(ROOT, 'server-lib', 'overlays', 'in-memory'));
const { invalidateOverlayCascade } = require(path.join(ROOT, 'server-lib', 'overlays', 'cascade'));
const { invalidateOverlayRubrics } = require(path.join(ROOT, 'server-lib', 'overlays', 'rubrics'));

const SUNDAY = '2027-01-03';
const OTHER_SUNDAY = '2027-01-10';
// A day whose base Liturgy carries no licensed text at all: since GL-123 the
// two Sundays above carry the grant's notice for HTM's Octoechos Beatitudes
// on the OCA side, so a "no notice" control needs a day without them.
const PLAIN_DAY = '2027-01-13';
const HTM = 'Holy Transfiguration Monastery';
/** The notice's sources other than HTM's texts on the OCA side (GL-123):
 *  what THIS test's fixtures contributed. */
const fixtureSources = (a) => (a || []).flatMap(x => x.sources).filter(x => x !== HTM);
/** A block credited for HTM's Sunday Beatitudes (octoechos.json). */
const isHtmBeatitude = (b) => !!(b.src && b.src.file === 'octoechos.json' && b.src.path.includes('beatitudes'));
const GUIDE = 'SYNTHETIC Guide date file 2027-01-03';
const SECOND = 'SYNTHETIC second document';
const NOTICE = NOTICES.antiochian.notice;

const TRAD = 'test-gl067-antiochian';         // a tradition overlay: the "pew book"
const PARISH = 'test-gl067-parish';           // a parish on top of it
const PEW = 'GL067 SYNTHETIC pew-book exclamation';
const PARISH_OWN = 'GL067 SYNTHETIC parish wording';

function writePropers() {
  // Vespers too, on the same civil date: a choir-prep page for SUNDAY holds
  // the Liturgy and that evening's Vespers, both carrying licensed text.
  const vdir = path.join(STORE, 'antiochian', 'vespers');
  fs.mkdirSync(vdir, { recursive: true });
  fs.writeFileSync(path.join(vdir, `${SUNDAY}.json`), JSON.stringify({
    _source: 'SYNTHETIC Guide vespers file', date: SUNDAY, jurisdiction: 'antiochian', service: 'vespers',
    sections: {
      Aposticha: [{ id: 'j-apos-0', type: 'hymn', speaker: 'choir', text: 'GL122 SYNTHETIC aposticha' }],
    },
  }));
  const dir = path.join(STORE, 'antiochian', 'liturgy');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${SUNDAY}.json`), JSON.stringify({
    _source: GUIDE, date: SUNDAY, jurisdiction: 'antiochian', service: 'liturgy',
    sections: {
      Troparia: [
        { id: 'j-trop-0', type: 'hymn', speaker: 'choir', text: 'GL067 SYNTHETIC troparion one' },
        { id: 'j-trop-1', type: 'hymn', speaker: 'choir', text: 'GL067 SYNTHETIC troparion two', _source: SECOND },
      ],
    },
  }));
}

function registerOverlays() {
  registerInMemoryOverlay(TRAD, {
    manifest: { name: 'GL-067 fixture', kind: 'tradition', jurisdiction: 'antiochian', extends: [] },
    data: { liturgy: { 'opening-doxology': { exclamation: PEW } } },
  });
  registerInMemoryOverlay(PARISH, {
    manifest: { name: 'GL-067 parish fixture', kind: 'parish', extends: [TRAD] },
    data: { liturgy: { 'we-have-seen': PARISH_OWN } },
  });
  for (const id of [TRAD, PARISH]) { invalidateOverlayCascade(id); invalidateOverlayRubrics(id); }
}
function unregisterOverlays() {
  for (const id of [TRAD, PARISH]) {
    clearInMemoryOverlay(id); invalidateOverlayCascade(id); invalidateOverlayRubrics(id);
  }
}

/** Writes an edition and its frozen book, derived from two Sundays the way
 *  scripts/parish-book-build.js derives one. */
async function writeEdition(ctx, parish, translation) {
  const { getService } = require(path.join(ROOT, 'server-lib', 'parish-book', 'service-source'));
  const { deriveBook } = require(path.join(ROOT, 'server-lib', 'parish-book', 'split'));
  const edition = {
    parish, parishName: 'GL-067 Test Parish', id: 'liturgy-test', order: 1,
    title: 'The Divine Liturgy (GL-067 test)', subtitle: 'synthetic', service: 'liturgy', translation,
    membership: { weekday: 'sunday' }, sampleYears: [2027], anchorShare: 1,
    stretches: [{ id: 'propers', label: 'The Troparia through the Holy Gospel', fromSection: 'Troparia', toSection: 'Gospel Reading' }],
  };
  const samples = [];
  for (const date of [SUNDAY, OTHER_SUNDAY]) {
    const svc = await getService(ctx, edition, date);
    samples.push({ date, blocks: svc.blocks });
  }
  const book = deriveBook(samples, edition);
  fs.mkdirSync(path.join(BOOKS, parish), { recursive: true });
  fs.writeFileSync(path.join(BOOKS, parish, 'liturgy-test.json'), JSON.stringify(edition));
  fs.writeFileSync(path.join(BOOKS, parish, 'liturgy-test.book.json'), JSON.stringify({
    edition: { parish, id: edition.id, title: edition.title, service: 'liturgy', translation },
    builtFrom: { commit: 'test', sampleYears: [2027], claimed: 2, fits: 2, misfits: [] },
    ...book,
  }));
}

after(() => fs.rmSync(TMP, { recursive: true, force: true }));

describe('attribution and provenance of licensed text (GL-067)', () => {
  let ctx, dispatch;
  before(async () => {
    writePropers();
    const lib = require(path.join(ROOT, 'server-lib'));
    dispatch = lib.dispatch;
    ctx = lib.boot();
    registerOverlays();   // boot() may reset in-memory overlays: register after it
    await writeEdition(ctx, 'test-gl067-pew', TRAD);
    await writeEdition(ctx, 'test-gl067-oca', 'oca');
  });
  after(unregisterOverlays);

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
  const sectionIds = (blocks, s) => blocks.filter(b => b.section === s).map(b => b.id);

  it('INV-1: a swapped section sits where the base one sat, credited to its document', async () => {
    const oca = await json(`/api/liturgy?date=${SUNDAY}`);
    const ant = await json(`/api/liturgy?date=${SUNDAY}&translation=${TRAD}`);
    assert.ok(ant.jurisdictionPropers, 'the synthetic propers file applied');
    const at = oca.blocks.findIndex(b => b.section === 'Troparia');
    assert.ok(at > 0, 'the base has Troparia');
    assert.deepEqual(ant.blocks.slice(at, at + 2).map(b => b.id), ['j-trop-0', 'j-trop-1'],
      'the swapped troparia take the base section\'s place');
    assert.deepEqual(sectionIds(ant.blocks, 'Troparia'), ['j-trop-0', 'j-trop-1']);
    const [t0, t1] = ant.blocks.slice(at, at + 2);
    assert.equal(t0.provenance, GUIDE, 'credited to the Guide date file');
    assert.equal(t1.provenance, SECOND, "an entry's own _source names its document");
    for (const b of [t0, t1]) {
      assert.notEqual(b.provenance, 'OCA');
      assert.equal(b.attribution, 'antiochian');
    }
  });

  it('INV-2: one notice, from the one constant; none on the OCA render', async () => {
    const ant = await json(`/api/liturgy?date=${SUNDAY}&translation=${TRAD}`);
    assert.equal(ant.attribution.length, 1);
    const [a] = ant.attribution;
    assert.equal(a.jurisdiction, 'antiochian');
    assert.equal(a.notice, NOTICE);
    assert.ok(!('placeholder' in a), 'the wording is final: no placeholder flag in the response');
    assert.ok(a.sources.includes(GUIDE) && a.sources.includes(SECOND) && a.sources.includes('Antiochian pew book'),
      `sources: ${a.sources}`);
    assert.ok(!a.sources.includes('OCA'));

    const oca = await json(`/api/liturgy?date=${SUNDAY}`);
    assert.deepEqual(fixtureSources(oca.attribution), [], 'the OCA render carries none of the fixtures\' text');
    assert.deepEqual(oca.blocks.filter(b => b.attribution && !isHtmBeatitude(b)).map(b => b.id), [],
      'no OCA block is stamped but HTM\'s Beatitudes (GL-123)');
    const plain = await json(`/api/liturgy?date=${PLAIN_DAY}`);
    assert.ok(!('attribution' in plain), 'a render with no licensed text carries no notice');
    assert.ok(!plain.blocks.some(b => b.attribution), 'and no block is stamped');
    assert.ok(oca.blocks.some(b => b.section === 'Troparia' && b.provenance === 'OCA'),
      'probe can fail: the base troparia are credited OCA');
  });

  it('INV-3: pew-book text is credited to the pew book; a parish layer above it is not', async () => {
    const par = await json(`/api/liturgy?date=${SUNDAY}&translation=${PARISH}`);
    const pew = par.blocks.find(b => b.text === PEW);
    assert.ok(pew, 'the pew-book exclamation renders');
    assert.equal(pew.id, 'od-exclamation', 'in the block that carried the base exclamation');
    assert.equal(pew.provenance, 'Antiochian pew book');
    assert.equal(pew.attribution, 'antiochian');
    const own = par.blocks.find(b => b.text === PARISH_OWN);
    assert.ok(own, "the parish's own wording renders");
    assert.ok(!own.attribution, "the parish's wording is not the licensed book's");
    assert.notEqual(own.provenance, 'Antiochian pew book');
    assert.equal(par.attribution.length, 1, 'the parish render carries the notice');

    // The base exclamation is not stamped on a render without the overlay.
    const oca = await json(`/api/liturgy?date=${OTHER_SUNDAY}`);
    assert.ok(!oca.blocks.find(b => b.id === 'od-exclamation').attribution);
  });

  it('INV-4: the Parish Book insert and book carry the notice when they print licensed text', async () => {
    const ins = await json(`/api/parish-book/insert?parish=test-gl067-pew&date=${SUNDAY}`);
    assert.equal(ins.fits, true, `insert fits: ${ins.reason || ''}`);
    const insBlocks = ins.stretches.flatMap(s => s.blocks);
    assert.ok(insBlocks.some(b => b.id === 'j-trop-0'), 'the swapped troparia are in the insert');
    assert.equal(ins.attribution?.[0]?.notice, NOTICE);
    assert.ok(ins.attribution[0].sources.includes(GUIDE));

    const plain = await json(`/api/parish-book/insert?parish=test-gl067-pew&date=${OTHER_SUNDAY}`);
    assert.equal(plain.fits, true);
    assert.deepEqual(fixtureSources(plain.attribution), [],
      'an insert with none of the fixtures\' text carries no notice for it (HTM\'s Beatitudes may: GL-123)');

    const book = await json('/api/parish-book/book?parish=test-gl067-pew&edition=liturgy-test');
    assert.ok(book.items.some(it => it.kind === 'block' && it.block.text === PEW), 'the book prints the pew-book text');
    assert.deepEqual(book.attribution?.map(a => a.notice), [NOTICE]);
    // The book's Beatitudes slot holds HTM's Octoechos text too (GL-123):
    // one notice, both credited.
    assert.deepEqual(fixtureSources(book.attribution), ['Antiochian pew book']);

    const ocaBook = await json('/api/parish-book/book?parish=test-gl067-oca&edition=liturgy-test');
    assert.deepEqual(fixtureSources(ocaBook.attribution), [], 'an OCA book carries none of the fixtures\' text');
  });

  it('INV-5: the server-rendered sheet prints the footnote once, after the service', async () => {
    const r = await get(`/api/liturgy?date=${SUNDAY}&translation=${TRAD}&format=html`);
    assert.equal(r.status, 200);
    assert.equal(r.body.split(NOTICE).length - 1, 1, 'the wording appears once on the sheet');
    assert.equal(r.body.split('attribution-footnote').length - 1, 1, 'one footnote');
    const at = r.body.lastIndexOf(`>${NOTICE}</p>`);
    assert.ok(at > 0, 'the notice is on the sheet, verbatim');
    assert.ok(at > r.body.lastIndexOf('GL067 SYNTHETIC troparion two'), 'after the service text');
    assert.ok(at > r.body.lastIndexOf('<script'), 'not inside the print script');
    const oca = await get(`/api/liturgy?date=${PLAIN_DAY}&format=html`);
    assert.equal(oca.status, 200);
    assert.ok(!oca.body.includes('attribution-notice'), 'a sheet with no licensed text has no footnote');
  });

  it('INV-6: the wording lives in one source file', () => {
    const needle = NOTICE.slice(0, 60);
    const hits = [];
    const walk = (rel) => {
      const abs = path.join(ROOT, rel);
      for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
        const r = path.join(rel, e.name);
        if (e.isDirectory()) walk(r);
        else if (/\.(js|html|json|css)$/.test(e.name) && fs.readFileSync(path.join(ROOT, r), 'utf8').includes(needle)) hits.push(r);
      }
    };
    ['server-lib', 'public', 'fixed-texts'].forEach(walk);
    for (const f of ['server.js', 'renderer.js']) {
      if (fs.readFileSync(path.join(ROOT, f), 'utf8').includes(needle)) hits.push(f);
    }
    assert.deepEqual(hits, [path.join('server-lib', 'overlays', 'attribution.js')]);
    for (const [j, n] of Object.entries(NOTICES)) {
      assert.ok(!('placeholder' in n), `${j}: the wording is the grantors', not a placeholder`);
    }
    const src = fs.readFileSync(path.join(ROOT, 'server-lib', 'overlays', 'attribution.js'), 'utf8');
    assert.ok(!/placeholder/i.test(src), 'no placeholder left in the attribution code');
  });

  it('INV-8: no section carries a notice of its own', async () => {
    for (const tr of [TRAD, PARISH]) {
      const r = await json(`/api/liturgy?date=${SUNDAY}&translation=${tr}`);
      assert.ok(r.attribution, `${tr}: the render carries licensed text (probe can fail)`);
      const inBlock = r.blocks.filter(b => [b.text, b.label, b.section].some(t => typeof t === 'string' && t.includes(NOTICE)));
      assert.deepEqual(inBlock.map(b => b.id), [], `${tr}: a block carries the notice`);
    }
  });
});

// ── INV-9: the renderer, without a browser ─────────────────────────────────
describe('the renderer prints the footnote verbatim, once, at the end (GL-122)', () => {
  const vm = require('node:vm');
  const sandbox = { window: {}, console };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'scripts', 'renderer.js'), 'utf8'), sandbox);
  const { renderBlocks } = sandbox.window;
  const a = [{ jurisdiction: 'antiochian', notice: NOTICE, sources: [GUIDE] }];
  const blocks = [
    { type: 'choir-divider', text: 'Vespers' },
    { id: 'x1', section: 'Aposticha', type: 'hymn', speaker: 'choir', text: 'GL122 SYNTHETIC one' },
    { type: 'choir-divider', text: 'Divine Liturgy' },
    { id: 'x2', section: 'Troparia', type: 'hymn', speaker: 'choir', text: 'GL122 SYNTHETIC two' },
  ];

  it('INV-9: two services\' notices print as one footnote after the last service', () => {
    const html = renderBlocks(blocks, { choirMode: true, attribution: [a, a] });
    assert.equal(html.split(NOTICE).length - 1, 1, 'the wording, verbatim, exactly once');
    assert.equal(html.split('attribution-footnote').length - 1, 1, 'one footnote');
    const foot = html.indexOf('<footer class="attribution-footnote">');
    assert.ok(foot > html.lastIndexOf('GL122 SYNTHETIC two'), 'after the last service');
    assert.ok(html.slice(foot).endsWith('</footer>'), 'nothing after it');
    assert.ok(!/svc-sec|svc-head/.test(html.slice(foot)), 'a footnote, not a section with a heading');
    assert.ok(!renderBlocks(blocks, { choirMode: true }).includes('attribution'), 'none without licensed text');
  });
});

// ── INV-7: the three surfaces, in a browser ─────────────────────────────────
let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { chromium = null; }

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3191);
const BASE = `http://localhost:${PORT}`;

describe('the notice on the page, the booklet and the Parish Book (GL-067)', { skip: !chromium && 'playwright not installed' }, () => {
  let server, browser;
  before(async () => {
    writePropers();
    // The spawned server cannot see this process's in-memory overlays: its
    // Parish Book edition is the real `antiochian` translation, whose licensed
    // text here is the synthetic propers file.
    const lib = require(path.join(ROOT, 'server-lib'));
    const ctx = lib.boot();
    registerOverlays();
    await writeEdition(ctx, 'test-gl067-real', 'antiochian');
    // The bound book is served from its frozen layout, so a book derived here
    // under the in-memory pew-book overlay shows in the spawned server too.
    await writeEdition(ctx, 'test-gl067-pew', TRAD);
    server = spawn('node', ['server.js'], {
      cwd: ROOT, stdio: 'pipe',
      env: { ...process.env, PORT: String(PORT) },
    });
    const start = Date.now();
    for (;;) {
      try { if ((await fetch(`${BASE}/healthz`)).ok) break; } catch (_) {}
      if (Date.now() - start > 30000) throw new Error('server did not start');
      await new Promise(r => setTimeout(r, 300));
    }
    browser = await chromium.launch();
  });
  after(async () => {
    if (browser) await browser.close();
    if (server) server.kill();
  });

  /** The notice's text, and whether it is one footnote after every service
   *  section (GL-122: once per document, never a section of its own). */
  const noticeIn = (page, container) => page.evaluate((sel) => {
    const root = document.querySelector(sel);
    const n = root && root.querySelectorAll('.attribution-notice');
    if (!n || !n.length) return { count: 0 };
    const foot = root.querySelectorAll('.attribution-footnote');
    const secs = [...root.querySelectorAll('.svc-sec, .choir-svc-divider')];
    const f = foot[0];
    const last = !!f && secs.every(s => !s.contains(f)
      && (s.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING))
      && !f.nextElementSibling && !f.querySelector('.svc-head');
    return { count: n.length, footnotes: foot.length, text: n[0].textContent, last };
  }, container);
  const assertOneFootnote = (r, where) => {
    assert.equal(r.count, 1, `${where}: one notice`);
    assert.equal(r.footnotes, 1, `${where}: one footnote`);
    assert.equal(r.text, NOTICE, `${where}: the wording verbatim`);
    assert.ok(r.last, `${where}: a footnote after the last service, not a section`);
  };

  it('INV-7a: the app page', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/?date=${SUNDAY}&svc=liturgy&translation=antiochian`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#p-body .svc-sec'), null, { timeout: 30000 });
    assertOneFootnote(await noticeIn(page, '#p-body'), 'the app page');
    await page.close();
  });

  it('INV-7e: a choir-prep page with two services prints ONE footnote, after the last', async () => {
    const api = await (await fetch(`${BASE}/api/choir-prep?date=${SUNDAY}&translation=antiochian`)).json();
    const carrying = api.services.filter(s => s.attribution);
    assert.ok(carrying.length >= 2, `probe can fail: two services carry licensed text (${api.services.map(s => s.type)})`);
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/?date=${SUNDAY}&svc=liturgy&translation=antiochian`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#p-body .svc-sec'), null, { timeout: 30000 });
    await page.evaluate(() => setMode('choir'));
    await page.waitForFunction(() => document.querySelectorAll('#p-body .choir-svc-divider').length >= 2, null, { timeout: 30000 });
    assertOneFootnote(await noticeIn(page, '#p-body'), 'choir prep');
    await page.evaluate(() => setMode('laity'));
    await page.close();
  });

  it('INV-7b: the booklet, printed once after the service', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const src = `/api/liturgy?date=${SUNDAY}&translation=antiochian`;
    await page.goto(`${BASE}/booklet?src=${encodeURIComponent(src)}&title=Divine%20Liturgy&sub=${SUNDAY}`);
    await page.waitForFunction(() => !document.getElementById('btn-print').disabled, null, { timeout: 30000 });
    assertOneFootnote(await noticeIn(page, '#bk-source'), 'the booklet source');
    const printed = await page.evaluate(() => {
      const notices = [...document.querySelectorAll('#bk-sheets .bk-half .attribution-notice')];
      return { n: notices.length, text: notices[0] && notices[0].textContent,
               inSection: notices.some(x => x.closest('.svc-sec')) };
    });
    assert.equal(printed.n, 1, 'the notice is printed once in the booklet');
    assert.equal(printed.text, NOTICE);
    assert.ok(!printed.inSection, 'printed as a footnote, not inside a section');

    const plain = await browser.newPage();
    await plain.goto(`${BASE}/booklet?src=${encodeURIComponent(`/api/liturgy?date=${PLAIN_DAY}`)}&title=x&sub=y`);
    await plain.waitForFunction(() => !document.getElementById('btn-print').disabled, null, { timeout: 30000 });
    assert.equal((await noticeIn(plain, '#bk-source')).count, 0, 'an OCA booklet has no notice');
    await plain.close();
    await page.close();
  });

  it('INV-7c: the Parish Book insert', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/parish-book?parish=test-gl067-real&date=${SUNDAY}`);
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
    assertOneFootnote(await noticeIn(page, '#bk-source'), 'the insert');
    const printed = await page.evaluate(() =>
      [...document.querySelectorAll('#bk-sheets .bk-half .attribution-notice')].map(n => n.textContent));
    assert.deepEqual(printed, [NOTICE], 'printed once on the insert sheets');
    await page.close();
  });

  it('INV-7d: the Parish Book itself, when it prints the pew book', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/parish-book?parish=test-gl067-pew&edition=liturgy-test`);
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
    assertOneFootnote(await noticeIn(page, '#bk-source'), 'the book');
    const pages = await page.evaluate(() => [...document.querySelectorAll('#pb-pages .bk-half')]
      .map((h, i) => h.querySelector('.attribution-notice') ? i : -1).filter(i => i >= 0));
    assert.equal(pages.length, 1, 'printed on one page of the book');
    await page.close();
  });
});
