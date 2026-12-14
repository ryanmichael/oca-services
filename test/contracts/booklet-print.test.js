/**
 * Feature contract: booklet printing
 * Spec: features/booklet-print.md
 *
 * The booklet is its own page (/booklet). It began as a popup, which phones
 * block; building it inside the app document instead meant fighting the app
 * shell, and it lost differently each round — print clipped to one page by
 * `html, body { overflow: hidden }`, a panel transform capturing fixed
 * children, an absolutely positioned measure node escaping its clip and
 * painting over the service list. A separate page has no shell to collide
 * with. These assertions are what that is worth.
 *
 * docs/BOOKLET-CONTEXT.md called the booklet "the one significant output in
 * this project with no rule at all", because nothing could reach inside a
 * popup at print time.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawn } = require('node:child_process');

let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { chromium = null; }

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3115); // distinct: 3114 was the last taken
const BASE = `http://localhost:${PORT}`;
let serverProcess, browser;

async function waitForServer(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const r = await fetch(`${BASE}/api/days?from=2026-10-10&to=2026-10-10`);
      if (r.ok) return;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
}

const PHONE = { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true };
const DESK  = { viewport: { width: 1280, height: 900 } };

/** Open a service in the app. Waits for the slide-in transform to settle — it
 *  is the containing block for the fixed controls, so measuring during the
 *  transition reports them off-screen. */
async function openService(page) {
  await page.goto(`${BASE}/?date=2026-10-10`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.svc-row:not(.dimmed)', { timeout: 20000 });
  await page.locator('.svc-row:not(.dimmed)').first().click();
  await page.waitForFunction(() => {
    const b = document.getElementById('p-body');
    return b && b.innerHTML.trim().length > 500;
  }, { timeout: 25000 });
  await page.waitForFunction(() => {
    const t = getComputedStyle(document.getElementById('panel')).transform;
    return t === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(t);
  }, { timeout: 8000 });
}

/** The booklet page, built and ready. */
async function openBooklet(page) {
  const src = encodeURIComponent('/api/service?date=2026-10-10&pronoun=tt');
  await page.goto(`${BASE}/booklet?src=${src}&title=TEST%20BOOKLET&sub=diag`,
    { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => /sheet/.test(document.getElementById('bk-sub').textContent), { timeout: 40000 });
}

before(async () => {
  if (!chromium) return;
  serverProcess = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  await waitForServer();
  browser = await chromium.launch();
});

after(async () => {
  if (browser) await browser.close();
  if (serverProcess) serverProcess.kill();
});

describe('Booklet printing', () => {
  it('INV-1: duplex imposition puts the right half-pages on each side of the fold', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const seq = await page.evaluate(() => {
      const pages = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ['p' + n]);
      return window.OcaBooklet.buildSpreadsDuplex(pages, true)
        .map(s => (s.left ? s.left[0] : '_') + '|' + (s.right ? s.right[0] : '_') + (s.rotate ? '*' : ''));
    });
    // Sheet 1 front [8|1], back [2|7]; sheet 2 front [6|3], back [4|5].
    // Folded, that reads 1..8. Backs carry rotate for the long-edge flip.
    assert.deepEqual(seq, ['p8|p1', 'p2|p7*', 'p6|p3', 'p4|p5*']);
    await page.close();
  });

  it('INV-2: a page count that is not a multiple of four is padded, never truncated', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const out = await page.evaluate(() => {
      const r = {};
      [1, 5, 6, 7, 9].forEach((n) => {
        const pages = Array.from({ length: n }, (_, i) => ['p' + (i + 1)]);
        const spreads = window.OcaBooklet.buildSpreadsDuplex(pages, false);
        const kept = spreads.flatMap(s => [s.left, s.right]).filter(Boolean).map(x => x[0]);
        r[n] = { spreads: spreads.length, kept: kept.length };
      });
      return r;
    });
    for (const [n, v] of Object.entries(out)) {
      const padded = Math.ceil(Number(n) / 4) * 4;
      assert.equal(v.spreads, padded / 2, `${n} pages -> ${padded / 2} spreads`);
      assert.equal(v.kept, Number(n), `all ${n} content pages survive imposition`);
    }
    await page.close();
  });

  it('INV-3: single-sided emits every front, then every back, for one re-feed', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const seq = await page.evaluate(() => {
      const pages = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ['p' + n]);
      return window.OcaBooklet.buildSpreadsSingle(pages)
        .map(s => (s.left ? s.left[0] : '_') + '|' + (s.right ? s.right[0] : '_'));
    });
    assert.deepEqual(seq, ['p8|p1', 'p6|p3', 'p2|p7', 'p4|p5']);
    await page.close();
  });

  it('INV-4: /booklet is a page of its own, with no app shell to collide with', async function () {
    if (!chromium) return;
    const page = await browser.newPage(PHONE);
    await openBooklet(page);
    const m = await page.evaluate(() => {
      const h = getComputedStyle(document.documentElement);
      const b = getComputedStyle(document.body);
      const sp = document.querySelectorAll('#bk-root .bk-spread');
      const cover = document.querySelector('#bk-sheets .bk-half[data-page="1"]');
      const r = cover ? cover.getBoundingClientRect() : null;
      return {
        hasAppShell: !!document.getElementById('view-main') || !!document.getElementById('panel'),
        htmlOverflow: h.overflow, bodyOverflow: b.overflow,
        docH: document.documentElement.scrollHeight, viewportH: window.innerHeight,
        spreads: sp.length,
        coverW: r ? Math.round(r.width) : 0, coverH: r ? Math.round(r.height) : 0,
        viewportW: window.innerWidth,
        halvesPerSpread: [...sp].map(s => s.querySelectorAll(':scope > .bk-half').length),
      };
    });
    assert.ok(!m.hasAppShell, 'the booklet page must not carry the app shell');
    assert.notEqual(m.htmlOverflow, 'hidden', 'html must not clip the printed output');
    assert.notEqual(m.bodyOverflow, 'hidden', 'body must not clip the printed output');
    assert.ok(m.docH > m.viewportH * 2, `the document must be taller than one page, got ${m.docH}`);
    assert.ok(m.spreads > 1, 'more than one spread, so pagination is exercised');
    assert.ok(m.halvesPerSpread.every(n => n === 2), 'each spread is exactly two half-pages');
    // On screen the preview is in READING order and zoomed to fit: a spread is
    // 11in (1056px) wide, and the first half-page of an imposed booklet is the
    // back cover — often blank — so unscaled, a phone shows a wall of white.
    // True size and imposed order are asserted under print media in INV-11.
    assert.ok(m.coverW <= m.viewportW + 2,
      `the cover must fit the viewport on screen, got ${m.coverW} in ${m.viewportW}`);
    assert.ok(m.coverH > 0 && m.coverW > 0, 'the cover has real geometry');
    assert.ok(Math.abs(m.coverW / m.coverH - 528 / 816) < 0.02,
      'a page keeps its 5.5:8.5 proportion when zoomed');

    // "Show as printed" shows the imposed sheets, still fitted to the screen.
    await page.check('#cb-as-printed');
    const printed = await page.evaluate(() => {
      const r = document.querySelector('#bk-root .bk-spread').getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), vw: window.innerWidth };
    });
    assert.ok(printed.w > 0 && printed.w <= printed.vw + 2, `a sheet fits the viewport, got ${printed.w}`);
    assert.ok(Math.abs(printed.w / printed.h - 1056 / 816) < 0.02, 'a sheet keeps its 11:8.5 proportion');
    await page.close();
  });
  it('INV-5: the booklet is reachable by NAVIGATION, never a popup', async function () {
    if (!chromium) return;
    // Phones block popups by default, which is what made the booklet
    // unreachable from a phone in the first place.
    const page = await browser.newPage(DESK);
    let popups = 0;
    page.on('popup', () => { popups += 1; });
    await openService(page);
    await page.click('#btn-print');
    await page.waitForURL(/\/booklet\?/, { timeout: 15000 });
    assert.equal(popups, 0, 'nothing may open a popup');
    assert.match(page.url(), /\/booklet\?src=%2Fapi%2F/, 'navigates with an API source');
    await page.close();
  });

  it('INV-6: the app carries no booklet DOM — it cannot paint over the page', async function () {
    if (!chromium) return;
    // The booklet used to render inside the app, where an absolutely
    // positioned measure node escaped its clip and drew the service text
    // across the date list. The app no longer contains any of it.
    const page = await browser.newPage(PHONE);
    await openService(page);
    const m = await page.evaluate(() => ({
      bkRoot: !!document.getElementById('bk-root'),
      bkSheets: !!document.getElementById('bk-sheets'),
      bkMeasure: !!document.getElementById('bk-measure'),
      bookletScript: !!window.OcaBooklet,
      doc: document.documentElement.scrollHeight,
      viewport: window.innerHeight,
    }));
    assert.ok(!m.bkRoot && !m.bkSheets && !m.bkMeasure, 'no booklet DOM in the app');
    assert.ok(!m.bookletScript, 'the app does not load the booklet module');
    assert.ok(m.doc <= m.viewport * 1.5, `the app document must not be inflated, got ${m.doc}`);
    await page.close();
  });

  it('INV-7: a phone has a print control at all: the full-width footer action', async function () {
    if (!chromium) return;
    // It was `display: none` below 768px — printing was absent, not degraded.
    // Since 2026-11-29 printing is the reader's primary action: a filled,
    // labelled button in the panel footer, full width, in the thumb zone, and
    // still there after scrolling deep into the service (spec INV-6).
    const page = await browser.newPage(PHONE);
    await openService(page);
    const measure = () => page.evaluate(() => {
      const el = document.getElementById('btn-print');
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        display: cs.display, inFooter: !!el.closest('.panel-foot'), bg: cs.backgroundColor,
        w: Math.round(r.width), h: Math.round(r.height),
        bottom: Math.round(window.innerHeight - r.bottom), vw: window.innerWidth,
        labelled: el.getAttribute('aria-label'),
        labelShown: getComputedStyle(el.querySelector('.btn-print-label')).display !== 'none',
      };
    });
    const ctl = await measure();
    assert.notEqual(ctl.display, 'none', 'the print control must exist on a phone');
    assert.ok(ctl.inFooter, 'it lives in the reader footer');
    assert.notEqual(ctl.bg, 'rgba(0, 0, 0, 0)', 'filled: the primary action reads as an action');
    assert.ok(ctl.w >= ctl.vw * 0.8 && ctl.h >= 44, `full-width touch target, got ${ctl.w}x${ctl.h}`);
    assert.ok(ctl.bottom >= 0 && ctl.bottom < 40, `anchored to the bottom, got ${ctl.bottom}`);
    assert.ok(ctl.labelled && ctl.labelShown, 'the control says "Print" and has an accessible name');
    await page.evaluate(() => { document.querySelector('.panel-scroll').scrollTop = 1500; });
    const deep = await measure();
    assert.ok(deep.bottom >= 0 && deep.bottom < 40, 'still at hand deep in the service');
    await page.close();
  });

  it('INV-8: print is one tap, and the action reads as an action', async function () {
    if (!chromium) return;
    // There used to be a chooser screen whose only job was to ask "booklet or
    // standard?". Its Booklet card was gold-filled, which reads as a SELECTED
    // state rather than a thing to tap — people saw it as already chosen. Now
    // the format is a switch beside the preview, already on Booklet, and the
    // action is a filled button that says what it prints.
    const page = await browser.newPage(DESK);
    await openService(page);
    await page.click('#btn-print');
    await page.waitForURL(/\/booklet\?/, { timeout: 15000 });
    await page.waitForFunction(
      () => /sheet/.test(document.getElementById('bk-sub').textContent), { timeout: 40000 });

    const m = await page.evaluate(() => {
      const b = document.getElementById('btn-print');
      const cs = getComputedStyle(b);
      const fmt = f => document.querySelector(`[data-format="${f}"]`);
      return {
        name: b.getAttribute('aria-label') || b.textContent,
        label: b.textContent.replace(/\s+/g, ' ').trim(),
        bg: cs.backgroundColor,
        height: Math.round(b.getBoundingClientRect().height),
        disabled: b.disabled,
        booklet: fmt('booklet') && fmt('booklet').getAttribute('aria-checked'),
        full: fmt('full') && getComputedStyle(fmt('full')).display !== 'none',
        chooserGone: !document.getElementById('view-print') && !document.getElementById('pd-booklet'),
      };
    });
    assert.match(m.name, /print booklet/i, 'the button says what it prints');
    assert.match(m.label, /\d+ sheets?/, 'and how much paper it takes');
    assert.notEqual(m.bg, 'rgba(0, 0, 0, 0)', 'a filled button reads as an action, not a state');
    assert.ok(m.height >= 44, `touch target ${m.height} must clear 44px`);
    assert.ok(!m.disabled, 'enabled once the booklet is built');
    assert.equal(m.booklet, 'true', 'Booklet is the format already chosen (INV-7)');
    assert.ok(m.full, 'Full pages (the old Standard print) stays one tap away');
    await page.close();
  });
  it('INV-8b: the app no longer carries a print chooser', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await openService(page);
    const gone = await page.evaluate(() => ({
      view: !!document.getElementById('view-print'),
      booklet: !!document.getElementById('pd-booklet'),
      standard: !!document.getElementById('pd-standard'),
    }));
    assert.ok(!gone.view && !gone.booklet && !gone.standard, 'the chooser screen is gone');
    // .pd-option is still used by the liturgy-variant and service-text pickers;
    // the booklet restyle of it was removed with the screen so theirs is intact.
    const stacked = await page.evaluate(() => {
      const o = document.querySelector('#view-liturgy-variant .pd-option');
      if (!o) return null;
      const name = o.querySelector('.pd-option-name');
      const desc = o.querySelector('.pd-option-desc');
      if (!name || !desc) return null;
      return desc.getBoundingClientRect().top >= name.getBoundingClientRect().bottom - 1;
    });
    if (stacked !== null) {
      assert.ok(stacked, 'the other pickers still stack name above description');
    }
    await page.close();
  });

  it('INV-8c: a phone prints the booklet too, the same order as a desk', async function () {
    if (!chromium) return;
    // From 4f46836 (2026-10-11) a phone printed the service directly, in
    // reading order, while a desk printed the imposed booklet: the "same"
    // Print gave two different stacks of paper (caught 2026-12-03). The
    // booklet's phone bar answers the reason for the split, so a phone goes
    // to /booklet like a desk, and Full pages is still one tap away there.
    const page = await browser.newPage(PHONE);
    await openService(page);
    let printed = false;
    await page.exposeFunction('__printed', () => { printed = true; });
    await page.evaluate(() => { window.print = () => window.__printed(); });
    await page.click('#btn-print');
    await page.waitForURL(/\/booklet\?/, { timeout: 15000 });
    assert.ok(!printed, 'the phone must not print the reader directly');
    await page.waitForFunction(
      () => /sheet/.test(document.getElementById('bk-sub').textContent), { timeout: 40000 });
    const m = await page.evaluate(() => {
      const fmt = f => document.querySelector(`[data-format="${f}"]`);
      return {
        booklet: fmt('booklet') && fmt('booklet').getAttribute('aria-checked'),
        full: !!fmt('full'),
        spreads: document.querySelectorAll('#bk-sheets .bk-spread').length,
      };
    });
    assert.equal(m.booklet, 'true', 'Booklet is the format already chosen');
    assert.ok(m.full, 'Full pages (the old direct print) stays one tap away');
    assert.ok(m.spreads >= 2, `the imposed spreads are built, got ${m.spreads}`);
    await page.close();
  });

  it('INV-8d: Standard print is not clipped to one page on a phone', async function () {
    if (!chromium) return;
    // The panel is position:fixed with a slide-in transform on a phone, inside
    // a scroll chain — out of flow, so WebKit printed it on the first page
    // only and the service came out as one clipped page. Nobody could find it
    // while the print button was hidden there. Asserted as computed geometry
    // so it holds on any engine.
    const page = await browser.newPage(PHONE);
    await openService(page);
    await page.emulateMedia({ media: 'print' });
    const m = await page.evaluate(() => ({
      panelPosition: getComputedStyle(document.getElementById('panel')).position,
      docH: document.documentElement.scrollHeight,
      viewportH: window.innerHeight,
      bodyLen: document.getElementById('p-body').textContent.trim().length,
      headerHidden: getComputedStyle(document.querySelector('header')).display === 'none',
    }));
    assert.ok(m.bodyLen > 5000, 'precondition: a long service is loaded');
    assert.equal(m.panelPosition, 'static', 'the panel must be in flow to paginate');
    assert.ok(m.docH > m.viewportH * 3,
      `the printed document must span many pages, got ${m.docH} against ${m.viewportH}`);
    assert.ok(m.headerHidden, 'app chrome must not print');
    await page.close();
  });

  it('INV-8e: the booklet draws no section rules; the app panel still does', async function () {
    if (!chromium) return;
    // The renderer emits a .svc-rule between sections and the panel draws it as
    // a gold line. In the booklet the centered small-caps heading already marks
    // the section, and the rules are not free — 80 of them at 13px cost about a
    // page and a half.
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const bk = await page.evaluate(() => {
      const r = document.querySelector('#bk-root .svc-rule');
      return r ? getComputedStyle(r).display : 'absent';
    });
    assert.ok(bk === 'none' || bk === 'absent', `booklet must not draw section rules, got ${bk}`);
    await page.close();

    const app = await browser.newPage(DESK);
    await openService(app);
    const panel = await app.evaluate(() => {
      const r = document.querySelector('#p-body .svc-rule');
      return r ? getComputedStyle(r).display : 'absent';
    });
    assert.equal(panel, 'block', 'the reading panel keeps its section rule');
    await app.close();
  });

  it('INV-9: duplex defaults off on a phone and on at a desk', async function () {
    if (!chromium) return;
    // A phone user is often not at a duplexing copier. Guessing wrong there
    // wastes a stack of paper; guessing wrong the other way costs one change.
    // One-sided is TWO passes, each its own button, so nobody types page ranges.
    const phone = await browser.newPage(PHONE);
    await openBooklet(phone);
    const p = await phone.evaluate(() => ({
      dflt: window.OcaBooklet.defaultDuplex(),
      summary: document.getElementById('printer-summary').textContent,
      backs: !document.getElementById('step-row').hidden,
      label: document.getElementById('btn-print').textContent.replace(/\s+/g, ' ').trim(),
    }));
    assert.equal(p.dflt, false);
    assert.match(p.summary, /one side/i, 'the panel says how the printer is set');
    assert.ok(p.backs, 'one-sided offers a second pass for the backs');
    assert.match(p.label, /print fronts/i, 'and the first pass says it prints the fronts');
    await phone.close();

    const desk = await browser.newPage(DESK);
    await openBooklet(desk);
    const d = await desk.evaluate(() => ({
      dflt: window.OcaBooklet.defaultDuplex(),
      summary: document.getElementById('printer-summary').textContent,
      backs: !document.getElementById('step-row').hidden,
    }));
    assert.equal(d.dflt, true);
    assert.match(d.summary, /both sides/i);
    assert.ok(!d.backs, 'two-sided is one pass');
    await desk.close();
  });
  it('INV-11: under PRINT media the booklet page renders full-size spreads', async function () {
    if (!chromium) return;
    // The gap that let two blank-preview bugs ship: every check looked at the
    // page on SCREEN. main.css carries the app's print rules, and one of them —
    // `body:not(.bk-printing) #bk-root { display: none !important }`, written so
    // the app never prints a stray booklet — hid the entire booklet here. On
    // screen everything looked perfect; under print media the document was
    // empty, and an iPhone reported "Page 1 of 1", blank.
    const page = await browser.newPage(PHONE);
    await openBooklet(page);

    await page.emulateMedia({ media: 'screen' });
    const screen = await page.evaluate(() => {
      const r = document.querySelector('#bk-sheets .bk-half[data-page="1"]').getBoundingClientRect();
      return { w: Math.round(r.width), viewport: window.innerWidth,
               barHidden: getComputedStyle(document.querySelector('.bk-panel')).display === 'none' };
    });
    assert.ok(screen.w <= screen.viewport + 2,
      `on screen a page must fit the viewport, got ${screen.w} in ${screen.viewport}`);
    assert.ok(!screen.barHidden, 'the controls show on screen');

    await page.emulateMedia({ media: 'print' });
    const print = await page.evaluate(() => {
      const root = document.getElementById('bk-root');
      const sp = document.querySelectorAll('#bk-root .bk-spread');
      const r = sp[0] ? sp[0].getBoundingClientRect() : null;
      return {
        rootDisplay: getComputedStyle(root).display,
        spreads: sp.length,
        w: r ? Math.round(r.width) : 0,
        h: r ? Math.round(r.height) : 0,
        docH: document.documentElement.scrollHeight,
        barHidden: getComputedStyle(document.querySelector('.bk-panel')).display === 'none',
        previewbarHidden: getComputedStyle(document.querySelector('.bk-previewbar')).display === 'none',
        // Imposed order, not reading order: the first sheet's right half is
        // page 1 (the cover), its left the last page.
        firstRight: (sp[0] && sp[0].children[1].getAttribute('data-page')) || null,
      };
    });
    assert.notEqual(print.rootDisplay, 'none', 'the booklet must not be hidden when printing');
    assert.ok(print.spreads > 1, 'more than one spread to print');
    // 11in wide (so iOS's fit-to-width scales it down) but 7.45in tall, to
    // clear iOS's own top and bottom margins (INV-23).
    assert.equal(print.w, 1056, 'printed at true size, 11in — the screen zoom must not carry over');
    assert.equal(print.h, 715, 'printed at true size, 7.45in');
    assert.ok(print.docH > print.h * 2,
      `the print document must hold every spread, got ${print.docH}`);
    assert.ok(print.barHidden, 'the controls must not print');
    assert.ok(print.previewbarHidden, 'the preview caption must not print');
    assert.equal(print.firstRight, '1', 'print is IMPOSED order — the reading-order preview is screen-only');
    await page.close();
  });

  it('INV-10: the booklet page refuses a source that is not a same-origin API path', async function () {
    if (!chromium) return;
    // `src` arrives from a query string.
    const page = await browser.newPage(DESK);
    for (const bad of ['https://evil.example/x', '//evil.example/x', '/etc/passwd']) {
      await page.goto(`${BASE}/booklet?src=${encodeURIComponent(bad)}`, { waitUntil: 'domcontentloaded' });
      const txt = await page.evaluate(() => document.getElementById('bk-error').textContent);
      assert.match(txt, /link is not valid/, `rejected: ${bad}`);
      const spreads = await page.evaluate(() => document.querySelectorAll('.bk-spread').length);
      assert.equal(spreads, 0, `nothing rendered for ${bad}`);
    }
    await page.close();
  });

  it('INV-12: the test sheet hands the booklet back — preview, class and print', async function () {
    if (!chromium) return;
    // Test sheet borrowed #bk-sheets and never returned it: the preview stayed
    // eight numbered pages, and cleanup() stripped the permanent `bk-printing`
    // class, so the NEXT "Print booklet" printed nothing (INV-11's blank page,
    // reached by a second road). iOS may never fire `afterprint`, so this does
    // NOT dispatch it — the next Print must settle the test on its own.
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    await page.evaluate(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
    const before = await page.evaluate(() => document.getElementById('bk-sheets').innerHTML);

    await page.click('#btn-printer');
    await page.click('#btn-test');
    const during = await page.evaluate(() => document.querySelectorAll('#bk-sheets .test-page').length);
    assert.equal(during, 8, 'the test sheet is what prints while it is pending');
    await page.click('.bk-dialog-foot [value="cancel"]');

    await page.click('#btn-print');
    const after = await page.evaluate(() => ({
      html: document.getElementById('bk-sheets').innerHTML,
      cls: document.body.classList.contains('bk-printing'),
      prints: window.__prints,
    }));
    assert.equal(after.prints, 2, 'both buttons reached print()');
    assert.ok(after.cls, '/booklet keeps bk-printing after a test print');
    assert.equal(after.html, before, 'the booklet is back in the preview before Print booklet prints');

    await page.emulateMedia({ media: 'print' });
    const shown = await page.evaluate(() => getComputedStyle(document.getElementById('bk-root')).display);
    assert.notEqual(shown, 'none', 'the booklet is not hidden under print media');
    await page.close();
  });

  it('INV-13: the preview reads in page order; the print stays imposed', async function () {
    if (!chromium) return;
    // The imposed sheets open on a blank back cover and half of them are
    // upside down — accurate, and impossible to proofread. On screen the SAME
    // half-page nodes re-flow by page number (no second copy in the DOM, so
    // nothing that counts `#bk-root .bk-parish` sees double).
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const m = await page.evaluate(() => {
      const hs = [...document.querySelectorAll('#bk-sheets .bk-half[data-page]')];
      const seen = hs.map(h => ({ p: +h.dataset.page, r: h.getBoundingClientRect() }))
        .sort((a, b) => (a.r.top - b.r.top) || (a.r.left - b.r.left)).map(x => x.p);
      const cover = hs.find(h => h.dataset.page === '1').getBoundingClientRect();
      const two = hs.find(h => h.dataset.page === '2').getBoundingClientRect();
      const three = hs.find(h => h.dataset.page === '3').getBoundingClientRect();
      return {
        seen, n: hs.length,
        coverAlone: two.top >= cover.bottom - 1,
        facing: Math.abs(two.top - three.top) < 1 && three.left > two.left,
        parishLines: document.querySelectorAll('#bk-root .bk-parish').length,
      };
    });
    assert.deepEqual(m.seen, Array.from({ length: m.n }, (_, i) => i + 1), 'pages appear 1..n');
    assert.ok(m.coverAlone, 'the cover stands alone, with no blank beside it');
    assert.ok(m.facing, 'pages 2 and 3 face each other');
    assert.ok(m.parishLines <= 1, 'the preview is not a second copy of the booklet');
    await page.close();
  });

  it('INV-14: one-sided prints in two passes, each only its own half', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await page.addInitScript(() => { try { localStorage.setItem('booklet-duplex', 'false'); } catch (e) {} });
    await openBooklet(page);
    await page.evaluate(() => { window.print = () => {}; });
    const visible = () => page.evaluate(() =>
      [...document.querySelectorAll('#bk-sheets .bk-spread')]
        .map((sp, i) => getComputedStyle(sp).display === 'none' ? null : i).filter(i => i !== null));
    const total = await page.evaluate(() => document.querySelectorAll('#bk-sheets .bk-spread').length);

    await page.click('#btn-print');
    await page.emulateMedia({ media: 'print' });
    const fronts = await visible();
    await page.emulateMedia({ media: 'screen' });
    await page.click('#btn-print');   // the same button, now on step 2 (INV-17)
    await page.emulateMedia({ media: 'print' });
    const backs = await visible();

    assert.deepEqual(fronts, Array.from({ length: total / 2 }, (_, i) => i), 'pass 1 prints only the fronts');
    assert.deepEqual(backs, Array.from({ length: total / 2 }, (_, i) => i + total / 2), 'pass 2 prints only the backs');
    await page.close();
  });

  it('INV-15: Full pages prints the plain service, and switching back restores the booklet', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    await page.click('[data-format="full"]');
    await page.emulateMedia({ media: 'print' });
    const full = await page.evaluate(() => ({
      root: getComputedStyle(document.getElementById('bk-root')).display,
      source: getComputedStyle(document.getElementById('bk-source')).display,
      len: document.getElementById('bk-source').textContent.trim().length,
      letter: !!document.getElementById('bk-standard-page'),
    }));
    assert.equal(full.root, 'none', 'no booklet in a full-pages print');
    assert.equal(full.source, 'block', 'the plain service prints');
    assert.ok(full.len > 1000, 'and it is the whole service');
    assert.ok(full.letter, 'on letter portrait');

    await page.emulateMedia({ media: 'screen' });
    await page.click('[data-format="booklet"]');
    await page.emulateMedia({ media: 'print' });
    const back = await page.evaluate(() => ({
      root: getComputedStyle(document.getElementById('bk-root')).display,
      letter: !!document.getElementById('bk-standard-page'),
    }));
    assert.notEqual(back.root, 'none', 'the booklet prints again');
    assert.ok(!back.letter, 'and the letter-portrait rule is gone');
    await page.close();
  });

  it('INV-16: the booklet paginates the same on every screen — the one a print has', async function () {
    if (!chromium) return;
    // The paginator measures ON SCREEN, so any booklet style that a viewport
    // media query changes makes the page count depend on the device. The
    // reader's `.spk` (speaker label) was 16px on a phone and 15px at >=1280,
    // and `#bk-root .spk` never set a size: the Dec 4 2026 Liturgy came out 39
    // half-pages from a phone and 38 from a desk. A print is 1056px wide
    // (11in), so the 1056px signature is the one that matches the paper.
    const src = encodeURIComponent('/api/liturgy?date=2026-12-04&pronoun=tt');
    const PROPS = ['fontSize', 'lineHeight', 'fontFamily', 'fontStyle', 'fontWeight',
      'letterSpacing', 'marginTop', 'marginBottom', 'paddingTop', 'paddingBottom'];
    const at = async (vp) => {
      const page = await browser.newPage(vp);
      await page.addInitScript(() => { try { localStorage.setItem('booklet-duplex', 'true'); } catch (e) {} });
      await page.goto(`${BASE}/booklet?src=${src}&title=T&sub=S`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        () => /sheet/.test(document.getElementById('bk-sub').textContent), { timeout: 40000 });
      const r = await page.evaluate((PROPS) => {
        const styles = {};
        document.querySelectorAll('#bk-sheets .bk-half[data-page] *').forEach((el) => {
          const key = el.tagName.toLowerCase() + '.' + String(el.className || '').trim().split(/\s+/).join('.');
          if (styles[key]) return;
          const cs = getComputedStyle(el);
          styles[key] = PROPS.map(p => p + '=' + cs[p]).join(' ');
        });
        return { pages: document.querySelectorAll('#bk-sheets .bk-half[data-page]').length, styles };
      }, PROPS);
      await page.close();
      return r;
    };
    const print = await at({ viewport: { width: 1056, height: 816 } });
    for (const [name, vp] of [['phone', PHONE], ['wide desk', { viewport: { width: 1440, height: 900 } }]]) {
      const r = await at(vp);
      const drift = Object.keys(print.styles)
        .filter(k => r.styles[k] && r.styles[k] !== print.styles[k])
        .map(k => `${k}: ${print.styles[k]}  ->  ${r.styles[k]}`);
      assert.deepEqual(drift, [], `${name}: booklet styles must not depend on the screen`);
      assert.equal(r.pages, print.pages, `${name}: same half-page count as the print width`);
    }
  });

  // ── Phone print screen, round 2 (2026-11-30): features/booklet-print.md
  //    "The phone print bar". Mocked first: front-end/mockups/booklet-print-phone/.

  const SE = { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true };
  const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

  /** What the pinned bar shows: every visible control, top to bottom. */
  const barState = (page) => page.evaluate(() => {
    const bar = document.querySelector('.bk-actions');
    const vis = (el) => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    return {
      h: Math.round(bar.getBoundingClientRect().height), vh: innerHeight,
      label: vis(document.getElementById('step-row')) ? document.getElementById('step-label').textContent : null,
      buttons: [...bar.querySelectorAll('button')].filter(vis).map(b => b.textContent.replace(/\s+/g, ' ').trim()),
      passClass: [...document.body.classList].filter(c => c.startsWith('bk-pass-')),
    };
  });

  it('INV-17: one-sided shows ONE step at a time, and Print fronts moves it to the backs', async function () {
    if (!chromium) return;
    // The bar used to show both passes at once — 199px, 30% of an iPhone SE —
    // for a second step that means nothing until the first is done.
    const page = await browser.newPage(SE);
    await openBooklet(page);
    await page.evaluate(() => { window.__p = []; window.print = () => window.__p.push(
      [...document.body.classList].filter(c => c.startsWith('bk-pass-')).join()); });

    const one = await barState(page);
    assert.match(one.label, /step 1 of 2/i);
    assert.deepEqual(one.buttons.map(b => b.replace(/ ·.*/, '')), ['Print fronts'],
      'step 1 offers exactly one action');
    assert.ok(one.h / one.vh < 0.25, `the bar takes ${one.h}px of ${one.vh}: under a quarter of the screen`);

    await page.click('#btn-print');
    const two = await barState(page);
    assert.match(two.label, /step 2 of 2/i, 'the tap moves the bar on — iOS may never fire afterprint');
    assert.deepEqual(two.buttons.map(b => b.replace(/ ·.*/, '')), ['Print fronts again', 'Print backs']);
    assert.deepEqual(two.passClass, ['bk-pass-fronts'],
      'moving the BAR must not touch what is printing: the body still prints the fronts');

    await page.click('#btn-fronts-again');
    assert.match((await barState(page)).label, /step 2 of 2/i, 'a reprint of the fronts stays on step 2');
    await page.click('#btn-print');
    assert.deepEqual(await page.evaluate(() => window.__p), ['bk-pass-fronts', 'bk-pass-fronts', 'bk-pass-backs']);

    // A rebuild means new sheets, none of them printed: back to step 1.
    const answer = async (d) => {
      await page.click('#btn-printer');
      await page.click(`[data-duplex="${d}"]`);
      await page.click('#btn-printer-done');
      // The dialog's `close` event is a queued task: wait for its effect.
      await page.waitForFunction((want) => new RegExp(want, 'i').test(
        document.getElementById('printer-summary').textContent), d === 'yes' ? 'both' : 'one side', { timeout: 5000 });
      await page.waitForFunction(() => !document.getElementById('btn-print').disabled, null, { timeout: 40000 });
    };
    await answer('yes');   // rebuilds two-sided: no steps at all
    assert.equal((await barState(page)).label, null, 'two-sided is one pass, no step label');
    await answer('no');    // rebuilds one-sided
    assert.match((await barState(page)).label, /step 1 of 2/i, 'a rebuilt booklet starts at the fronts');
    await page.close();
  });

  it('INV-18: on iOS the print-sheet setting is named ABOVE the Print button', async function () {
    if (!chromium) return;
    // WebKit ignores @page size and opens portrait; the note telling people to
    // pick Landscape used to be small grey italic BELOW the button, read after
    // the tap. Assert the position, not just the text.
    for (const [duplex, wantDouble] of [['false', false], ['true', true]]) {
      const page = await browser.newPage({ ...SE, userAgent: IOS_UA });
      await page.addInitScript((d) => { try { localStorage.setItem('booklet-duplex', d); } catch (e) {} }, duplex);
      await openBooklet(page);
      const m = await page.evaluate(() => {
        const n = document.getElementById('note-next'), b = document.getElementById('btn-print');
        return {
          shown: n.getClientRects().length > 0,
          above: n.getBoundingClientRect().bottom <= b.getBoundingClientRect().top,
          text: n.textContent.replace(/\s+/g, ' ').trim(),
          size: parseFloat(getComputedStyle(n.querySelector('b')).fontSize),
          italic: getComputedStyle(n).fontStyle,
          double: document.getElementById('note-duplex').getClientRects().length > 0
            ? document.getElementById('note-duplex-text').textContent : null,
        };
      });
      assert.ok(m.shown, 'iOS gets the note');
      assert.ok(m.above, 'it is read before the tap');
      assert.match(m.text, /Landscape/);
      assert.ok(m.size >= 16 && m.italic === 'normal', `full-size ink, got ${m.size}px ${m.italic}`);
      // Always named, both ways: iOS defaults Double-sided ON for a two-sided
      // printer, and left on, the one-sided "fronts" pass printed another
      // sheet's front on every back (2026-11-30).
      assert.equal(m.double, wantDouble ? 'Double-sided on' : 'Double-sided off',
        `the two-sided switch is named for this printer (duplex=${duplex})`);

      await page.click('[data-format="full"]');
      assert.equal(await page.evaluate(() => document.getElementById('note-next').getClientRects().length), 0,
        'Full pages is letter portrait: nothing to change');
      await page.close();
    }
    // Desktop Chromium honours @page unaided; the note would be noise there.
    const desk = await browser.newPage(DESK);
    await openBooklet(desk);
    assert.equal(await desk.evaluate(() => document.getElementById('note-next').getClientRects().length), 0);
    await desk.close();
  });

  it('INV-19: the printer line says when it is our guess, until the questions are answered', async function () {
    if (!chromium) return;
    const page = await browser.newPage(SE);
    await openBooklet(page);
    const read = () => page.evaluate(() => ({
      link: document.getElementById('btn-printer').textContent.trim(),
      unset: document.getElementById('printer-unset').getClientRects().length > 0,
    }));
    assert.deepEqual(await read(), { link: 'Set up', unset: true }, 'a first visit is not set up');

    await page.click('#btn-printer');
    await page.click('.bk-dialog-foot [value="cancel"]');
    assert.deepEqual(await read(), { link: 'Set up', unset: true }, 'Cancel answers nothing');

    await page.click('#btn-printer');
    await page.click('[data-duplex="no"]');
    await page.click('#btn-printer-done');
    await page.waitForFunction(() => document.getElementById('btn-printer').textContent.trim() === 'Change',
      null, { timeout: 5000 }).catch(() => {});   // `close` is a queued task
    assert.deepEqual(await read(), { link: 'Change', unset: false }, 'Done records the answer');
    await page.close();
  });

  it('INV-20: the printer dialog opens with focus on its heading, not on an answer', async function () {
    if (!chromium) return;
    // showModal() focused "Yes, both sides" and the browser ringed it, beside
    // the answer actually pressed: two buttons looked chosen.
    const page = await browser.newPage(SE);
    await openBooklet(page);
    await page.click('#btn-printer');
    const m = await page.evaluate(() => ({
      focus: document.activeElement.id,
      choiceFocused: !!document.querySelector('.bk-choice:focus'),
      pressed: document.querySelectorAll('.bk-choice[aria-pressed="true"]').length,
    }));
    assert.equal(m.focus, 'dlg-printer-title');
    assert.ok(!m.choiceFocused);
    assert.equal(m.pressed, 1, 'exactly one answer looks chosen');
    await page.close();
  });

  it('INV-21: every control on the phone print screen is at least 44px tall to tap', async function () {
    if (!chromium) return;
    // "Change" was a bare text button, 22px tall.
    const page = await browser.newPage(SE);
    await openBooklet(page);
    const small = async () => page.evaluate(() =>
      [...document.querySelectorAll('.bk-panel button, .bk-panel a, .bk-panel label')]
        .filter(el => el.getClientRects().length > 0)
        .map(el => ({ t: el.textContent.replace(/\s+/g, ' ').trim(), h: Math.round(el.getBoundingClientRect().height) }))
        .filter(x => x.h < 44));
    assert.deepEqual(await small(), [], 'step 1');
    await page.evaluate(() => { window.print = () => {}; });
    await page.click('#btn-print');
    assert.deepEqual(await small(), [], 'step 2, with Print fronts again');
    await page.close();
  });

  it('INV-22: a service that cannot load says so under the title, not under an empty preview', async function () {
    if (!chromium) return;
    const page = await browser.newPage(SE);
    await page.route('**/api/service**', r => r.fulfill({ status: 503, body: 'down' }));
    const src = encodeURIComponent('/api/service?date=2026-10-10&pronoun=tt');
    await page.goto(`${BASE}/booklet?src=${src}&title=T&sub=S`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.classList.contains('bk-failed'), null, { timeout: 20000 });
    const m = await page.evaluate(() => {
      const e = document.getElementById('bk-error'), t = document.getElementById('bk-title');
      const r = document.getElementById('btn-retry');
      return {
        text: e.textContent, top: e.getBoundingClientRect().top, vh: innerHeight,
        belowTitle: e.getBoundingClientRect().top >= t.getBoundingClientRect().bottom,
        retry: r.getClientRects().length > 0 && r.getBoundingClientRect().top > e.getBoundingClientRect().top,
        main: document.querySelector('.bk-main').getClientRects().length,
        bar: document.querySelector('.bk-actions').getClientRects().length,
      };
    });
    assert.match(m.text, /could not be loaded \(the server answered 503\)/);
    assert.ok(m.belowTitle && m.top < m.vh / 2, `the error sits under the title, top half (y=${m.top})`);
    assert.ok(m.retry, 'Try again comes right after it');
    assert.equal(m.main, 0, 'no empty preview');
    assert.equal(m.bar, 0, 'no pinned bar with nothing to print');
    await page.close();
  });

  it('INV-23: iOS\'s own margins and fit-to-width scaling never push a sheet onto a blank page', async function () {
    if (!chromium) return;
    // iOS ignores `@page` (size AND margin), prints inside its own margins,
    // and scales the page so its widest content fills the printable width —
    // UP as well as down. A spread exactly the paper (11 x 8.5in) spilled onto
    // a second page; so did 10.3 x 7.8in and 10 x 7.45in, because narrowing
    // the sheet made iOS enlarge it (x1.07) until it was too tall: the fronts
    // of a 5-sheet Vespers printed 10 pages, every other one blank (iPhone +
    // Brother HL-L2460DW, landscape, 2026-11-30; margins measured from the
    // phone's preview at ~0.42in top/bottom, ~0.17in sides).
    //
    // Chromium honours @page and never upscales, so both are emulated: the
    // margins are forced over @page, and the PDF is rendered at the scale that
    // fits the printed sheet's width to the printable width, as iOS does.
    const page = await browser.newPage(PHONE);
    await openBooklet(page);
    await page.evaluate(() => { window.print = () => {}; });
    const count = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    const spreads = await page.evaluate(() => document.querySelectorAll('#bk-sheets .bk-spread').length);
    await page.click('#btn-print');   // one-sided on a phone: the fronts pass

    await page.emulateMedia({ media: 'print' });
    const sheetW = await page.evaluate(() =>
      Math.max(...[...document.querySelectorAll('#bk-sheets .bk-spread')].map(e => e.offsetWidth)));
    // NOT 'screen': page.pdf() renders with whatever media is emulated.
    await page.emulateMedia({ media: null });

    for (const [mv, mh] of [[0, 0], [0.17, 0.17], [0.3, 0.17], [0.42, 0.17], [0.5, 0.25]]) {
      await page.evaluate(([mv, mh]) => {
        let s = document.getElementById('__ios-margin');
        if (!s) { s = document.createElement('style'); s.id = '__ios-margin'; document.head.appendChild(s); }
        s.textContent = `@page { size: 11in 8.5in; margin: ${mv}in ${mh}in; }`;
      }, [mv, mh]);
      const scale = ((11 - 2 * mh) * 96) / sheetW;   // iOS fits width to the paper
      const pdf = await page.pdf({ preferCSSPageSize: true, scale });
      assert.equal(count(pdf), spreads / 2,
        `margins ${mv}in top/bottom, ${mh}in sides (fit scale ${scale.toFixed(3)}): `
        + `the fronts are ${spreads / 2} pages, no blanks`);
    }

    // The text area is what the paginator fills, and the sheet is centred so
    // the fold stays mid-paper.
    await page.setViewportSize({ width: 1056, height: 816 });
    await page.emulateMedia({ media: 'print' });
    const box = await page.evaluate(() => {
      const sp = document.querySelector('#bk-sheets .bk-spread');
      const [a, b] = sp.children, cs = getComputedStyle(a), r = sp.getBoundingClientRect();
      return { w: a.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
               h: a.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
               left: a.getBoundingClientRect().left - r.left, right: r.right - b.getBoundingClientRect().right };
    });
    assert.equal(Math.round(box.w), 432, 'text area 4.5in wide, as measured');
    assert.ok(Math.abs(box.h - 705.6) < 1, `text area 7.35in tall, as deep as a page is filled (got ${box.h})`);
    // Was `box.left > 0`: de75ecf kept a 0.5in blank OUTSIDE each 5in half,
    // which is what put the text 0.25in from the fold. The halves now fill the
    // 11in sheet (INV-25); what matters is that they still meet mid-paper.
    assert.ok(Math.abs(box.left - box.right) < 1,
      `the sheet is centred, keeping the fold mid-paper (${box.left} | ${box.right})`);
    await page.close();
  });
  it('INV-24: the PRINTED sheets carry the right half-page at each position of each side', async function () {
    if (!chromium) return;
    // INV-1 and INV-3 check the imposition FUNCTION, and INV-11 checks the
    // DOM's child order. All three stayed green from 53cb137 to 2026-12-02
    // while every front printed mirrored — cover on the LEFT, back cover on the
    // right — because the reading-order preview set `order` = page number
    // INLINE on each half-page, and a spread is `display: flex` under print
    // too, so the two halves of every sheet were sorted by page number. Backs
    // already run low-left, so only the fronts moved: a folded booklet that
    // reads 1, 3, 2, 5, 4, ... (and the Parish Book insert, which shares the
    // renderer, likewise).
    //
    // So this reads only what the paper shows. Each half-page is identified by
    // its TEXT — where it falls in the service it was cut from — never by
    // `data-page` or a class. Left/right and upside-down are read from print-
    // media geometry; sheet order is the order the sheets fall in the print
    // flow (one per printed page). The expected layout is written out here,
    // not borrowed from booklet.js.
    async function printed(page) {
      await page.emulateMedia({ media: 'print' });
      const r = await page.evaluate(() => {
        const flat = s => s.replace(/\s+/g, '');
        const source = flat(document.getElementById('bk-source').textContent);
        const text = (h) => {
          const c = h.cloneNode(true);
          c.querySelectorAll('.bk-parish, .bk-title, .bk-subtitle').forEach(n => n.remove());
          return flat(c.textContent);
        };
        const every = [...document.querySelectorAll('#bk-sheets .bk-spread')];
        const sheets = every
          .map(sp => ({ sp, r: sp.getBoundingClientRect() }))
          .filter(x => x.r.height > 0)
          .sort((a, b) => a.r.top - b.r.top);
        // Where each page's text sits in the service. Pages tile the source,
        // so place the longest first and give each its first occurrence not
        // already claimed — a short last page ("... Amen.") also occurs earlier.
        // Every sheet, printed in this pass or not, so page numbers are the
        // booklet's, not this pass's.
        const halves = every.flatMap(sp => [...sp.children]);
        const found = new Map(), claimed = [], missing = [];
        halves.map(h => ({ h, t: text(h), title: !!h.querySelector('.bk-title') }))
          .filter(x => x.t || x.title)
          .sort((a, b) => b.t.length - a.t.length)
          .forEach(({ h, t, title }) => {
            if (title) { found.set(h, -1); return; }
            for (let at = source.indexOf(t); at !== -1; at = source.indexOf(t, at + 1)) {
              if (!claimed.some(([a, b]) => at < b && at + t.length > a)) {
                claimed.push([at, at + t.length]); found.set(h, at); return;
              }
            }
            missing.push(t.slice(0, 60));
          });
        return {
          missing,
          positions: [...found.values()],
          sides: sheets.map(({ sp, r }) => {
            const mid = r.left + r.width / 2;
            const at = { L: null, R: null };
            let upside = null;
            [...sp.children].forEach(h => {
              const hr = h.getBoundingClientRect();
              at[hr.left + hr.width / 2 < mid ? 'L' : 'R'] = found.has(h) ? found.get(h) : null;
              // Upside down when its first line sits BELOW its last.
              const kids = [...h.children].filter(k => k.getBoundingClientRect().height > 0);
              if (kids.length > 1) {
                upside = kids[0].getBoundingClientRect().top > kids[kids.length - 1].getBoundingClientRect().top;
              }
            });
            return { L: at.L, R: at.R, upside };
          }),
        };
      });
      await page.emulateMedia({ media: 'screen' });
      // Reading order is source order: rank every found position.
      assert.deepEqual(r.missing, [], 'every printed half-page is a run of the service text');
      const rank = new Map([...r.positions].sort((a, b) => a - b).map((p, i) => [p, i + 1]));
      return r.sides.map(s => `${s.L === null ? 0 : rank.get(s.L)}|${s.R === null ? 0 : rank.get(s.R)}${s.upside ? '*' : ''}`);
    }
    // Sheet k (0-based) of an N-page booklet: the front carries N-2k on the
    // left and 2k+1 on the right; the back 2k+2 left, N-1-2k right. A back
    // turned for the long-edge flip shows that same back rotated: N-1-2k on
    // the left, 2k+2 on the right, both upside down.
    // A page past the service's own `n` is the blank padding that rounds the
    // booklet up to whole sheets: it prints, empty, as 0. (2026-10-10 came to
    // exactly 32 pages until the Fathers' three lessons made it 30, 2026-12-13.)
    const pg = (p, n) => (p > n ? 0 : p);
    const front = (N, k, n) => `${pg(N - 2 * k, n)}|${pg(2 * k + 1, n)}`;
    const back = (N, k, turned, n) => turned
      ? `${pg(N - 1 - 2 * k, n)}|${pg(2 * k + 2, n)}*`
      : `${pg(2 * k + 2, n)}|${pg(N - 1 - 2 * k, n)}`;
    const pad = n => Math.ceil(n / 4) * 4;
    const halves = page => page.evaluate(() =>
      document.querySelectorAll('#bk-sheets .bk-half[data-page]').length);

    // Two-sided, backs turned (the default calibration).
    for (const rotate of [true, false]) {
      const page = await browser.newPage(DESK);
      await page.addInitScript((rot) => {
        localStorage.setItem('booklet-duplex', 'true');
        localStorage.setItem('booklet-rotateBack', String(rot));
      }, rotate);
      await openBooklet(page);
      await page.evaluate(() => { window.print = () => {}; });
      await page.click('#btn-print');
      const n = await halves(page);
      const N = pad(n);
      assert.ok(N >= 8, 'a booklet of more than one sheet');
      const want = [];
      for (let k = 0; k < N / 4; k++) want.push(front(N, k, n), back(N, k, rotate, n));
      assert.deepEqual(await printed(page), want,
        `two-sided${rotate ? ', backs turned' : ''}: printed sheet sides, left|right (* = upside down)`);
      await page.close();
    }

    // One-sided: the fronts pass, then the backs pass, each upright.
    {
      const page = await browser.newPage(DESK);
      await page.addInitScript(() => { localStorage.setItem('booklet-duplex', 'false'); });
      await openBooklet(page);
      await page.evaluate(() => { window.print = () => {}; });
      const n = await halves(page);
      const N = pad(n);
      await page.click('#btn-print');   // Print fronts
      const fronts = await printed(page);
      await page.click('#btn-print');   // Print backs (INV-17)
      const backs = await printed(page);
      assert.deepEqual(fronts, Array.from({ length: N / 4 }, (_, k) => front(N, k, n)), 'the fronts pass, sheet by sheet');
      assert.deepEqual(backs, Array.from({ length: N / 4 }, (_, k) => back(N, k, false, n)), 'the backs pass, sheet by sheet');
      await page.close();
    }

    // Full pages: the plain service, top to bottom in its own order.
    {
      const page = await browser.newPage(DESK);
      await openBooklet(page);
      await page.click('[data-format="full"]');
      await page.emulateMedia({ media: 'print' });
      const tops = await page.evaluate(() =>
        [...document.getElementById('bk-source').querySelectorAll('*')]
          .filter(e => e.children.length === 0 && e.getBoundingClientRect().height > 0 && e.textContent.trim())
          .map(e => e.getBoundingClientRect().top));
      assert.ok(tops.length > 50, 'the plain service prints');
      const back = tops.findIndex((t, i) => i > 0 && t < tops[i - 1] - 1);
      assert.equal(back, -1, 'every line prints below the one before it');
      await page.close();
    }
  });

  it('INV-25: every printed page sits 0.5in from the fold AND from the paper edge', async function () {
    if (!chromium) return;
    // de75ecf printed each half-page 5in wide with 0.25in padding and centred
    // the pair on the 11in sheet. Every page's text then sat 0.25in from the
    // fold and 0.75in from the outer edge: the cover printed crowded against
    // the spine (Tyler Daily Vespers, on paper, 2026-12-02). Screen preview,
    // INV-11 (sheet size) and INV-23 (no blank pages) all stayed green: none
    // looked at where the TEXT lands on the paper.
    //
    // So: under print media, the fold is the middle of the 11in sheet and the
    // edges are its sides. Measure the ink (text line boxes), never the
    // padding, per printed half, fronts and turned backs alike. A line may end
    // short of the measure (ragged right) and a page may hold only indented
    // lines, so each page is held to "no tighter than 0.4in" on both sides
    // (ink, not layout: a glyph or a full measure can reach ~0.06in in),
    // and the TYPICAL page's line start to 0.5in (median), which catches the
    // whole text block shifting toward either side.
    const page = await browser.newPage(PHONE);
    await openBooklet(page);
    await page.emulateMedia({ media: 'print' });
    const halves = await page.evaluate(() => {
      const IN = 96;
      const out = [];
      document.querySelectorAll('#bk-sheets .bk-spread').forEach((sp, s) => {
        const r = sp.getBoundingClientRect();
        if (!r.height) return;
        const fold = r.left + r.width / 2;
        [...sp.children].forEach(h => {
          let L = Infinity, R = -Infinity;
          const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
          while (w.nextNode()) {
            if (!w.currentNode.textContent.trim()) continue;
            const rg = document.createRange(); rg.selectNodeContents(w.currentNode);
            for (const c of rg.getClientRects()) if (c.width) { L = Math.min(L, c.left); R = Math.max(R, c.right); }
          }
          if (L === Infinity) return;   // a blank page has no margin to get wrong
          const right = (L + R) / 2 > fold;
          // Lines start at the LEFT of the text box. On a turned back the box
          // is rotated 180deg, so they start at its right, on paper.
          const turned = sp.classList.contains('rotated');
          out.push({
            sheet: s, right, turned,
            fold: ((right ? L - fold : fold - R) / IN),
            edge: ((right ? r.right - R : L - r.left) / IN),
            start: (turned ? (r.right - R) - (right ? 0 : r.width / 2) : (L - r.left) - (right ? r.width / 2 : 0)) / IN,
          });
        });
      });
      return out;
    });
    await page.close();
    assert.ok(halves.length > 4, `measured ${halves.length} printed pages`);
    for (const h of halves) {
      const where = `sheet ${h.sheet} ${h.right ? 'right' : 'left'} half${h.turned ? ' (turned back)' : ''}`;
      assert.ok(h.fold >= 0.4, `${where}: text ${h.fold.toFixed(2)}in from the fold, needs >= 0.4in`);
      assert.ok(h.edge >= 0.4, `${where}: text ${h.edge.toFixed(2)}in from the paper edge, needs >= 0.4in`);
    }
    for (const right of [false, true]) {
      const starts = halves.filter(h => h.right === right).map(h => h.start).sort((a, b) => a - b);
      const median = starts[Math.floor(starts.length / 2)];
      assert.ok(Math.abs(median - 0.5) <= 0.03,
        `${right ? 'right' : 'left'} halves: lines typically start ${median.toFixed(2)}in into the page, expected 0.5in`);
    }
  });
  it('INV-26: the booklet page turns off iOS text autosizing', async function () {
    if (!chromium) return;
    // iOS Safari enlarges text in blocks wider than the screen; the 11in sheet
    // is, so a phone drew the booklet ~1.4x larger than it was paginated at and
    // clipped the bottom of every page (2026-12-03). Chromium here does not
    // autosize, so this cannot reproduce the clip: it guards the declaration
    // that prevents it. Verified on a real iPhone, not here.
    const page = await browser.newPage(PHONE);
    await openBooklet(page);
    const adj = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      return cs.getPropertyValue('-webkit-text-size-adjust') || cs.getPropertyValue('text-size-adjust');
    });
    assert.equal(adj, '100%', `html text-size-adjust must be 100%, got "${adj}"`);
    await page.close();
  });
});
