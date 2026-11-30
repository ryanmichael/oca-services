'use strict';

const { test, expect } = require('@playwright/test');

// Desktop reader actions (2026-11-29). Print is the primary action: most
// people open a service to print it for church. It is the one filled button,
// pinned to the reader's footer, saying what it does and naming what it will
// print. Closing is a plain × in the head's top-right corner, plus Escape.
test.use({ viewport: { width: 1430, height: 860 } });

async function openService(page) {
  await page.goto('/?date=2026-11-29&svc=liturgy');
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });
}

test('desktop: Print is a filled footer button that names the service; text is never covered', async ({ page }) => {
  await openService(page);
  const print = page.locator('#btn-print');
  await expect(print).toBeVisible();
  expect((await print.innerText()).trim()).toMatch(/^print booklet$/i);   // visible label
  const bg = await print.evaluate(el => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe('rgba(0, 0, 0, 0)');                  // filled: reads as an action
  const pb = await print.boundingBox();
  expect(pb.height).toBeGreaterThanOrEqual(44);
  expect(860 - (pb.y + pb.height)).toBeLessThan(40);          // pinned to the foot

  // The footer says what will print.
  await expect(page.locator('#pf-svc')).toHaveText('DIVINE LITURGY');
  await expect(page.locator('#pf-date')).toHaveText(/November 29, 2026/);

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
