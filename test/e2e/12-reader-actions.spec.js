'use strict';

const { test, expect } = require('@playwright/test');

// Desktop reader actions (2026-11-29). Print is the primary action: most
// people open a service to print it for church. It is the one filled button,
// pinned to the reader's footer, saying what it does. The footer does not
// repeat the service and date: the pinned head already shows them. Closing is
// a plain × in the head's top-right corner, plus Escape.
test.use({ viewport: { width: 1430, height: 860 } });

async function openService(page) {
  await page.goto('/?date=2026-11-29&svc=liturgy');
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });
}

test('desktop: Print stands alone in the footer; text is never covered', async ({ page }) => {
  await openService(page);
  const print = page.locator('#btn-print');
  await expect(print).toBeVisible();
  expect((await print.innerText()).trim()).toMatch(/^print booklet$/i);   // visible label
  const bg = await print.evaluate(el => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe('rgba(0, 0, 0, 0)');                  // filled: reads as an action
  const pb = await print.boundingBox();
  expect(pb.height).toBeGreaterThanOrEqual(44);
  expect(860 - (pb.y + pb.height)).toBeLessThan(40);          // pinned to the foot

  // The footer is Print alone, at the right: the head above, pinned and on
  // screen at the same time, already names the service and the date.
  expect((await page.locator('.panel-foot').innerText()).trim()).toMatch(/^print booklet$/i);
  await expect(page.locator('#p-svc')).toBeVisible();
  const foot = await page.locator('.panel-foot').boundingBox();
  const right = (foot.x + foot.width) - (pb.x + pb.width);
  expect(pb.x - foot.x).toBeGreaterThan(right);               // right-aligned, not left

  // It takes its own space: the scrolling text ends where the footer begins.
  const gap = await page.evaluate(() =>
    document.querySelector('.panel-foot').getBoundingClientRect().top
    - document.getElementById('p-body').getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(0);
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

test('desktop: × in the corner and Escape both close the reader', async ({ page }) => {
  await openService(page);
  const close = page.locator('#btn-close');
  const cb = await close.boundingBox();
  const title = await page.locator('#p-svc').boundingBox();
  expect(cb.width).toBeGreaterThanOrEqual(44);
  expect(cb.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs((cb.y + cb.height / 2) - (title.y + title.height / 2))).toBeLessThan(20); // level with the title
  await close.click();
  await expect(page.locator('#panel')).not.toHaveClass(/open/);

  await openService(page);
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
// the service, the day and the section in view, with Share and × in place. It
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
  await expect(page.locator('#btn-close')).toBeVisible();

  // Deep in the service, the section named is the one being read: its heading
  // has scrolled above the text's top edge and the next one has not.
  await page.evaluate(() => { document.getElementById('p-body').scrollTop = 2500; });
  await frames(page);
  const sec = await page.evaluate(() => {
    const top = document.getElementById('p-body').getBoundingClientRect().top;
    const heads = [...document.querySelectorAll('#p-body .svc-head')];
    const i = heads.findIndex(h => h.textContent.trim() === document.getElementById('run-sec').textContent.trim());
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
  await expect(page.locator('#p-svc')).toHaveText('MATINS', { timeout: 15_000 });
  await expect(page.locator('#panel')).not.toHaveClass(/head-run/);
  await expect(page.locator('#p-svc')).toBeVisible();
});

test('phone: no running head; the head scrolls away with the text', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?date=2026-12-01&svc=liturgy');
  await expect(page.locator('#p-body .svc-head').nth(3)).toBeAttached({ timeout: 15_000 });
  await page.evaluate(() => { document.querySelector('.panel-scroll').scrollTop = 1500; document.getElementById('p-body').scrollTop = 1500; });
  await frames(page);
  await expect(page.locator('#panel')).not.toHaveClass(/head-run/);
  await expect(page.locator('#p-run')).toBeHidden();
});
