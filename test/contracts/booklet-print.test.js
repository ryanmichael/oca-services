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

const PORT = 3115; // distinct: 3114 was the last taken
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

  it('INV-8c: a phone prints the service directly; the booklet is desk-only for now', async function () {
    if (!chromium) return;
    // The booklet renders and prints correctly from a phone, but a printer
    // that silently ignores the two-sided request hands a choir director
    // twenty loose sheets in fold order. Until that is solved, the phone gets
    // Standard print — which, with the panel's fixed positioning and scroll
    // chain reset for print, now works there for the first time.
    const page = await browser.newPage(PHONE);
    await openService(page);
    let printed = false;
    await page.exposeFunction('__printed', () => { printed = true; });
    await page.evaluate(() => { window.print = () => window.__printed(); });
    await page.click('#btn-print');
    await page.waitForTimeout(800);
    assert.ok(printed, 'the phone prints directly');
    assert.ok(!/\/booklet/.test(page.url()), `must not navigate to the booklet, got ${page.url()}`);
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
      backs: !document.getElementById('step-backs').hidden,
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
      backs: !document.getElementById('step-backs').hidden,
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
    assert.equal(print.w, 1056, 'printed at true size, 11in — the screen zoom must not carry over');
    assert.equal(print.h, 816, 'printed at true size, 8.5in');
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
      const txt = await page.evaluate(() => document.getElementById('bk-sub').textContent);
      assert.match(txt, /Bad booklet link/, `rejected: ${bad}`);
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
    await page.click('#btn-print-backs');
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
});
