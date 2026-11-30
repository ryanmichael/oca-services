'use strict';

const { test, expect } = require('@playwright/test');

// Phone-width contract. The ≤767px block in main.css was dead for months
// (a stray `}` made the parser swallow it), so these assert the *computed*
// result on a phone viewport, not just that the rules exist in the file.
// iPhone 13 viewport on the project's chromium (devices['iPhone 13'] would
// demand WebKit, which is not installed here).
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

test('phone: mobile rules apply; close and print are 44px targets in the reading bar', async ({ page }) => {
  await page.goto('/');

  const firstRow = page.locator('.svc-row:not(.dimmed)').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
  await firstRow.click();
  await expect(page.locator('#panel')).toHaveClass(/open/, { timeout: 5_000 });
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });

  // Header padding is the canary for the whole ≤767px block being parsed.
  await expect(page.locator('header')).toHaveCSS('padding-left', '16px');

  // Print used to be `display: none` here, so a phone could not print at all;
  // then it was a floating red action that sat on top of the prayer text.
  // Since 2026-11-29 it is a text link in the slim reading bar at the top.
  // Wait for the panel's slide-in transform to settle first — it is the
  // containing block for the fixed bar, so measuring mid-transition reports
  // it off-screen. (round 4, 2026-10-10)
  await page.waitForFunction(() => {
    const t = getComputedStyle(document.getElementById('panel')).transform;
    return t === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(t);
  }, null, { timeout: 8000 });

  await expect(page.locator('#btn-print')).toBeVisible();
  const fab = await page.locator('#btn-print').boundingBox();
  expect(fab.width).toBeGreaterThanOrEqual(44);
  expect(fab.height).toBeGreaterThanOrEqual(44);
  const vp = page.viewportSize();
  expect(vp.width - (fab.x + fab.width)).toBeLessThan(60);   // anchored right
  expect(fab.y).toBeLessThan(60);                            // in the top bar

  // At rest the bar covers nothing: the head starts below it.
  const bar  = await page.locator('.panel-top-row').boundingBox();
  const head = await page.locator('#p-svc-short').boundingBox();
  expect(head.y).toBeGreaterThanOrEqual(bar.y + bar.height);

  const close = await page.locator('#btn-close').boundingBox();
  expect(close.width).toBeGreaterThanOrEqual(44);
  expect(close.height).toBeGreaterThanOrEqual(44);

  // Reading text is scaled up for the phone, with a tighter leading than desktop.
  await expect(page.locator('#p-body .prayer').first()).toHaveCSS('font-size', '22px');

  // No horizontal overflow anywhere in the open panel.
  const overflow = await page.evaluate(() => {
    const b = document.querySelector('.panel-scroll');
    return b.scrollWidth - b.clientWidth;
  });
  expect(overflow).toBe(0);
});

test('phone: the head scrolls away; the reading bar hides going down and returns going up', async ({ page }) => {
  await page.goto('/');
  const firstRow = page.locator('.svc-row:not(.dimmed)').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
  await firstRow.click();
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });

  const title = page.locator('#p-svc-short');
  await expect(title).toBeInViewport();

  await page.evaluate(() => { document.querySelector('.panel-scroll').scrollTop = 1200; });

  // The title (and with it the whole head) has left the screen, and the bar
  // has slid away so nothing sits over the text while reading down…
  await expect(title).not.toBeInViewport();
  await expect(page.locator('#panel')).toHaveClass(/bar-away/);
  const close = page.locator('#btn-close');
  await expect(close).not.toBeInViewport();

  // …but one small scroll back up brings it back, full size, carrying the
  // service name; someone deep in the service can still close or print.
  await page.evaluate(() => { document.querySelector('.panel-scroll').scrollTop = 1100; });
  await expect(page.locator('#panel')).not.toHaveClass(/bar-away/);
  // Measure only once the bar has finished sliding back in: mid-transition
  // the transform leaves its box a sub-pixel short (43.9999998px), which
  // failed the 44px check about 1 run in 4 under parallel load.
  await page.waitForFunction(() => {
    const t = getComputedStyle(document.querySelector('.panel-top-row')).transform;
    return t === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(t);
  }, null, { timeout: 5000 });
  await expect(close).toBeInViewport();
  const box = await close.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator('#btn-print')).toBeInViewport();
  await expect(page.locator('#p-bar-title')).toHaveCSS('opacity', '1');

  await close.click();
  await expect(page.locator('#panel')).not.toHaveClass(/open/);

  // Reopening a service starts back at the top, not at the old scroll offset.
  await firstRow.click();
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });
  await expect(title).toBeInViewport();
});

test('phone: calendar close bar stays on screen below a full week list', async ({ page }) => {
  await page.goto('/');
  await page.locator('#date-btn').click();
  await expect(page.locator('#view-cal')).toHaveClass(/visible/);
  await expect(page.locator('.css-row').first()).toBeVisible({ timeout: 15_000 });

  // The view rises in over ~.4s; poll until it settles rather than measuring mid-flight.
  await expect.poll(() => page.evaluate(() => {
    const r = document.getElementById('cal-close-mobile').getBoundingClientRect();
    return r.bottom <= window.innerHeight && r.top >= 0;
  }), { timeout: 5_000 }).toBe(true);
});

test('phone: head is three rows; Settings tap line opens a drawer with the pickers', async ({ page }) => {
  await page.goto('/?date=2026-09-22&svc=liturgy');
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });

  // Short title on the phone; the em-dash tail moves into the drawer.
  await expect(page.locator('#p-svc-short')).toHaveText('DIVINE LITURGY');
  await expect(page.locator('#p-svc')).toBeHidden();
  await expect(page.locator('#p-meta-row')).toBeHidden();

  const tap = page.locator('#p-detail-toggle');
  await expect(tap.locator('#p-detail-label-m')).toHaveText(/^Settings \u2022 \d+ Commemorations?$/);
  const box = await tap.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);

  // Closed: the drawer rows are not visible. Open: LITURGY / VERSION / TYPE
  // rows and the commemorations heading are, and the pickers are reachable.
  // (The drawer collapses via max-height, so Playwright still sees a box on
  // its rows — measure the drawer itself.)
  const drawerH = () => page.locator('#p-detail-body').evaluate(el => el.getBoundingClientRect().height);
  expect(await drawerH()).toBe(0);
  await tap.click();
  await expect.poll(drawerH).toBeGreaterThan(200);
  await expect(page.locator('#pd-liturgy-val')).toHaveText('Liturgy of St. John Chrysostom');
  await expect(page.locator('#pd-version-btn')).toBeVisible();
  await expect(page.locator('#pd-type-val')).toHaveText('Standard');
  await expect(page.locator('#pd-comms-head')).toBeVisible();
  await expect(page.locator('#p-saints .p-saint').first()).toBeVisible();

  await page.locator('#pd-type-btn').click();
  await expect(page.locator('#view-liturgy-variant')).toHaveClass(/visible/);
});
