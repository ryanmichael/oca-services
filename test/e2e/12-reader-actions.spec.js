'use strict';

const { test, expect } = require('@playwright/test');

// Desktop reader actions. Print is the primary action: most people open a
// service to print it for church. It is the one filled button. Above phone
// width it holds the head's far-right corner, after Share, and there is no
// footer band (2026-11-30); the head is pinned, so it is always at hand. There
// is no × at a desk either: the week list stays beside the reader, and Escape
// and the browser's Back close it. Phones keep the × and the footer Print.
test.use({ viewport: { width: 1430, height: 860 } });

async function openService(page) {
  await page.goto('/?date=2026-11-29&svc=liturgy');
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });
  // The panel's width slides open (.28s). Text is visible mid-slide, so measure
  // only once it has settled, or the column's edge is caught in flight.
  await page.evaluate(() => Promise.all(document.getElementById('panel').getAnimations().map(a => a.finished)));
}

test('desktop: Print holds the head\'s far-right corner; no footer band', async ({ page }) => {
  await openService(page);
  const print = page.locator('#btn-print');
  await expect(print).toBeVisible();
  expect(await print.evaluate(el => !!el.closest('.panel-head'))).toBe(true);   // in the head, not a footer
  expect((await print.innerText()).trim()).toMatch(/^print$/i);                  // visible label
  expect(await print.getAttribute('aria-label')).toBe('Print this service');
  const bg = await print.evaluate(el => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe('rgba(0, 0, 0, 0)');                                       // filled: reads as an action

  // Position, not labels: Print is the rightmost control, its right edge is
  // the reading column's right edge, and it is level with Share and the title.
  const pb = await print.boundingBox();
  const sb = await page.locator('#btn-share').boundingBox();
  const title = await page.locator('#p-svc').boundingBox();
  const colRight = await page.evaluate(() => document.querySelector('#p-body .prayer').getBoundingClientRect().right);
  expect(sb.x + sb.width).toBeLessThanOrEqual(pb.x + 1);                         // Share is to its left
  expect(Math.abs((pb.x + pb.width) - colRight)).toBeLessThanOrEqual(1);         // flush with the text column
  expect(Math.abs((pb.y + pb.height / 2) - (sb.y + sb.height / 2))).toBeLessThan(2);
  expect(Math.abs((pb.y + pb.height / 2) - (title.y + title.height / 2))).toBeLessThan(20);

  // The title's text ends before the action row starts: nothing overlaps.
  const titleRight = await page.evaluate(() => {
    const r = document.createRange(); r.selectNodeContents(document.getElementById('p-svc'));
    return r.getBoundingClientRect().right;
  });
  expect(titleRight).toBeLessThan(sb.x);

  // No footer band: the scrolling text runs to the bottom of the reader.
  await expect(page.locator('.panel-foot')).toBeHidden();
  const gap = await page.evaluate(() =>
    document.getElementById('panel').getBoundingClientRect().bottom
    - document.getElementById('p-body').getBoundingClientRect().bottom);
  expect(Math.abs(gap)).toBeLessThanOrEqual(1);
});

test('desktop and phone: Print moves between the head and the footer as the window crosses phone width', async ({ page }) => {
  await openService(page);
  const where = () => page.evaluate(() => {
    const el = document.getElementById('btn-print');
    return el.closest('.panel-head') ? 'head' : el.closest('.panel-foot') ? 'foot' : 'lost';
  });
  expect(await where()).toBe('head');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(where).toBe('foot');
  await expect(page.locator('#btn-print')).toBeVisible();
  await expect(page.locator('#btn-close')).toBeVisible();
  await page.setViewportSize({ width: 1430, height: 860 });
  await expect.poll(where).toBe('head');
  await expect(page.locator('#btn-close')).toBeHidden();
  // Still one button, still wired: the click opens the booklet at a desk.
  expect(await page.locator('#btn-print').count()).toBe(1);
  await Promise.all([page.waitForURL(/\/booklet\?/, { timeout: 15_000 }), page.locator('#btn-print').click()]);
});

test('desktop: the title is the short name on one line, with no subtitle', async ({ page }) => {
  await openService(page);
  // "Divine Liturgy — Liturgy of St. John Chrysostom" shows as just the part
  // before the em-dash; the rest is not repeated in the head (2026-11-29).
  await expect(page.locator('#p-svc')).toHaveText('DIVINE LITURGY');
  expect(await page.locator('.panel-head').innerText()).not.toMatch(/Chrysostom/i);   // visible text only
  // One rendered line, not two: count the line boxes of the title's text.
  const lines = await page.locator('#p-svc').evaluate(el => {
    const r = document.createRange(); r.selectNodeContents(el);
    return new Set([...r.getClientRects()].map(b => Math.round(b.top))).size;
  });
  expect(lines).toBe(1);
});

test('desktop: there is no ×; Escape closes the reader', async ({ page }) => {
  await openService(page);
  // The week list stays beside the reader at a desk, so the × only ever
  // widened that list (2026-11-30). Escape and Back still close.
  await expect(page.locator('#btn-close')).toBeHidden();
  await expect(page.locator('.svc-row').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel')).not.toHaveClass(/open/);
});

for (const width of [1430, 760]) test(`desktop (${width}px): a link to a service shows its day in the sidebar, under the week bar`, async ({ page }) => {
  // At 760 the week bar wraps to two rows as the reader narrows the column.
  await page.setViewportSize({ width, height: 860 });
  // 2026-11-29: a link to Tuesday, December 1 opened with the sidebar on
  // Wednesday ("December 2 – 6"). The list was aimed before the reader opened;
  // opening it hides the feast lines and narrows the column, so the list
  // shrank under the scroll and the open day went off the top.
  await page.goto('/?date=2026-12-01&svc=liturgy');
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1500);   // past the reader's slide and any smooth scroll
  const r = await page.evaluate(() => {
    const center = document.getElementById('center').getBoundingClientRect();
    const bar = document.querySelector('.center-bar').getBoundingClientRect();
    const head = document.getElementById('date-2026-12-01').getBoundingClientRect();
    const row = document.querySelector('.svc-row.active');
    const rr = row && row.getBoundingClientRect();
    return { barBottom: bar.bottom, centerBottom: center.bottom, headTop: head.top,
      rowTop: rr && rr.top, rowBottom: rr && rr.bottom, rowDate: row && row.dataset.date,
      label: document.getElementById('week-label').textContent };
  });
  expect(r.rowDate).toBe('2026-12-01');
  expect(r.headTop).toBeGreaterThanOrEqual(r.barBottom);        // the day's heading is not under the bar
  expect(r.headTop - r.barBottom).toBeLessThan(60);             // ...and sits right below it
  expect(r.rowTop).toBeGreaterThanOrEqual(r.barBottom);          // the open service's row is in view
  expect(r.rowBottom).toBeLessThanOrEqual(r.centerBottom);
  expect(r.label).toMatch(/^DECEMBER 1\b/i);                     // the week bar starts at the open day
});

// The running head (2026-11-29). Above phone width the head is pinned and
// ~124px tall; once the text scrolls past it, it folds to one 48px line naming
// the service, the day and the section in view, with Share and Print in place
// (Print shorter but still labelled "Print", 2026-11-30). It
// opens again only at the very top. Phones keep a head that scrolls away.
const frames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

test('desktop: past the head, the head folds to a running head; the text does not jump', async ({ page }) => {
  await page.goto('/?date=2026-12-01&svc=liturgy');
  await expect(page.locator('#p-body .svc-head').nth(3)).toBeAttached({ timeout: 15_000 });
  await frames(page);
  const headH = () => page.evaluate(() => document.querySelector('.panel-head').offsetHeight);
  const full = await headH();
  expect(full).toBeGreaterThan(100);

  // Scroll a little: nothing folds.
  await page.evaluate(() => { document.getElementById('p-body').scrollTop = 40; });
  await frames(page);
  await expect(page.locator('#panel')).not.toHaveClass(/head-run/);

  // Scroll past the head. Read a line of text in the same frame, before the
  // fold, then after it: the line must not move.
  const before = await page.evaluate(h => {
    const b = document.getElementById('p-body');
    b.scrollTop = h + 20;
    return document.querySelectorAll('#p-body .prayer')[8].getBoundingClientRect().top;
  }, full);
  await frames(page);
  await expect(page.locator('#panel')).toHaveClass(/head-run/);
  const after = await page.evaluate(() => document.querySelectorAll('#p-body .prayer')[8].getBoundingClientRect().top);
  expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
  expect(await headH()).toBeLessThanOrEqual(50);
  await expect(page.locator('#run-svc')).toHaveText('DIVINE LITURGY');
  await expect(page.locator('#run-date')).toHaveText('Tue, Dec 1');
  await expect(page.locator('#p-svc')).toBeHidden();
  await expect(page.locator('#btn-share')).toBeVisible();
  await expect(page.locator('#btn-close')).toBeHidden();
  const pb = await page.locator('#btn-print').boundingBox();
  expect(pb.y + pb.height).toBeLessThanOrEqual(await headH() + (await page.locator('.panel-head').boundingBox()).y);
  await expect(page.locator('#btn-print .btn-print-label')).toBeVisible();
  expect((await page.locator('#btn-print').innerText()).trim()).toMatch(/^print$/i);   // still says Print
  // The running line stops short of Share: the section name never runs under the buttons.
  const run = await page.evaluate(() => {
    const r = document.getElementById('panel-run') || document.querySelector('.panel-run');
    const cs = getComputedStyle(r), b = r.getBoundingClientRect();
    return b.right - parseFloat(cs.paddingRight);
  });
  expect(run).toBeLessThanOrEqual((await page.locator('#btn-share').boundingBox()).x);
  expect(await page.locator('#btn-print').getAttribute('aria-label')).toBe('Print this service');

  // Deep in the service, the section named is the one being read: its heading
  // has scrolled above the text's top edge and the next one has not.
  await page.evaluate(() => { document.getElementById('p-body').scrollTop = 2500; });
  await frames(page);
  const sec = await page.evaluate(() => {
    const top = document.getElementById('p-body').getBoundingClientRect().top;
    const heads = [...document.querySelectorAll('#p-body .svc-head')];
    // The heading's own words, as syncRunningHead reads them: its hidden
    // dev-mode .src-tag is part of textContent ("TROPARIAmenaion (OCA)").
    const words = h => { const c = h.cloneNode(true); c.querySelectorAll('.src-tag').forEach(t => t.remove()); return c.textContent.trim(); };
    const i = heads.findIndex(h => words(h) === document.getElementById('run-sec').textContent.trim());
    return { name: document.getElementById('run-sec').textContent.trim(), i,
      above: i >= 0 && heads[i].getBoundingClientRect().top <= top + 8,
      nextBelow: i === heads.length - 1 || heads[i + 1].getBoundingClientRect().top > top + 8 };
  });
  expect(sec.name).not.toBe('');
  expect(sec.i).toBeGreaterThan(0);
  expect(sec.above && sec.nextBelow).toBe(true);

  // A small scroll back up keeps it folded; the very top opens it again.
  await page.evaluate(() => { document.getElementById('p-body').scrollTop -= 60; });
  await frames(page);
  await expect(page.locator('#panel')).toHaveClass(/head-run/);
  await page.evaluate(() => { document.getElementById('p-body').scrollTop = 0; });
  await frames(page);
  await expect(page.locator('#panel')).not.toHaveClass(/head-run/);
  expect(await headH()).toBe(full);
  await expect(page.locator('#p-svc')).toBeVisible();
});

test('desktop: opening another service starts with the full head', async ({ page }) => {
  await page.goto('/?date=2026-12-01&svc=liturgy');
  await expect(page.locator('#p-body .svc-head').nth(3)).toBeAttached({ timeout: 15_000 });
  await page.evaluate(() => { document.getElementById('p-body').scrollTop = 1500; });
  await frames(page);
  await expect(page.locator('#panel')).toHaveClass(/head-run/);
  await page.locator('.svc-row[data-date="2026-12-01"][data-svc="matins"]').click();
  await expect(page.locator('#p-svc')).toHaveText(/^MATINS\b/, { timeout: 15_000 });
  await expect(page.locator('#panel')).not.toHaveClass(/head-run/);
  await expect(page.locator('#p-svc')).toBeVisible();
});

// The running head and the week bar beside it are one band (2026-11-30): their
// bottom rules sit on the same line across the window. Position, not CSS: the
// rule is each bar's border-bottom, so compare the bars' bottom edges.
for (const width of [1430, 1000]) {
  test(`desktop (${width}px): the running head's rule lines up with the week bar's`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/?date=2026-12-04&svc=liturgy');
    await expect(page.locator('#p-body .svc-head').nth(3)).toBeAttached({ timeout: 15_000 });
    await page.evaluate(() => Promise.all(document.getElementById('panel').getAnimations().map(a => a.finished)));
    await page.evaluate(() => { document.getElementById('p-body').scrollTop = 2500; });
    await frames(page);
    await expect(page.locator('#panel')).toHaveClass(/head-run/);
    const r = await page.evaluate(() => {
      const bar = document.querySelector('#center .center-bar').getBoundingClientRect();
      const head = document.querySelector('.panel-head').getBoundingClientRect();
      const wl = document.getElementById('week-label').getBoundingClientRect();
      const btns = document.querySelector('#center .bar-btns').getBoundingClientRect();
      const mid = b => b.top + b.height / 2;
      return { barTop: bar.top, barBottom: bar.bottom, headTop: head.top, headBottom: head.bottom,
               oneLine: Math.abs(mid(wl) - mid(btns)) < 8 };   // label and buttons share a row
    });
    expect(Math.abs(r.barTop - r.headTop)).toBeLessThanOrEqual(0.5);
    if (r.oneLine) expect(Math.abs(r.barBottom - r.headBottom)).toBeLessThanOrEqual(0.5);
    else expect(r.barBottom).toBeGreaterThan(r.headBottom);   // wrapped to two rows: taller, never shorter
  });
}

test('phone: no running head; the head scrolls away with the text', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?date=2026-12-01&svc=liturgy');
  await expect(page.locator('#p-body .svc-head').nth(3)).toBeAttached({ timeout: 15_000 });
  await page.evaluate(() => { document.querySelector('.panel-scroll').scrollTop = 1500; document.getElementById('p-body').scrollTop = 1500; });
  await frames(page);
  await expect(page.locator('#panel')).not.toHaveClass(/head-run/);
  await expect(page.locator('#p-run')).toBeHidden();
});
