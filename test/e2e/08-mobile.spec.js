'use strict';

const { test, expect } = require('@playwright/test');

// Phone-width contract. The ≤767px block in main.css was dead for months
// (a stray `}` made the parser swallow it), so these assert the *computed*
// result on a phone viewport, not just that the rules exist in the file.
// iPhone 13 viewport on the project's chromium (devices['iPhone 13'] would
// demand WebKit, which is not installed here).
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

test('phone: mobile rules apply; print is a full-width footer action, close a 44px × in the head', async ({ page }) => {
  await page.goto('/');

  const firstRow = page.locator('.svc-row:not(.dimmed)').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
  await firstRow.click();
  await expect(page.locator('#panel')).toHaveClass(/open/, { timeout: 5_000 });
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });

  // Header padding is the canary for the whole ≤767px block being parsed.
  await expect(page.locator('header')).toHaveCSS('padding-left', '16px');

  // Print history on phones: `display: none` (absent), then a floating red
  // FAB over the text, then a link in a top bar. Since 2026-11-29 it is the
  // primary action: a full-width filled button in the panel footer, in the
  // thumb zone. Wait for the panel's slide-in transform to settle first, or
  // the boxes measure mid-transition (round 4, 2026-10-10).
  await page.waitForFunction(() => {
    const t = getComputedStyle(document.getElementById('panel')).transform;
    return t === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(t);
  }, null, { timeout: 8000 });

  const print = page.locator('#btn-print');
  await expect(print).toBeVisible();
  expect((await print.innerText()).trim()).toMatch(/^print$/i);   // visible label; phones print directly, not a booklet
  const pb = await print.boundingBox();
  const vp = page.viewportSize();
  expect(pb.height).toBeGreaterThanOrEqual(44);
  expect(pb.width).toBeGreaterThan(vp.width * 0.8);           // full width
  expect(vp.height - (pb.y + pb.height)).toBeLessThan(40);    // anchored to the bottom

  // The footer takes its own space: the scrolling text ends where it begins,
  // so the button never sits over the prayer.
  const gap = await page.evaluate(() =>
    document.querySelector('.panel-foot').getBoundingClientRect().top
    - document.querySelector('.panel-scroll').getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(0);

  const close = await page.locator('#btn-close').boundingBox();
  expect(close.width).toBeGreaterThanOrEqual(44);
  expect(close.height).toBeGreaterThanOrEqual(44);
  expect(vp.width - (close.x + close.width)).toBeLessThan(20); // top-right corner
  expect(close.y).toBeLessThan(40);

  // Reading text is scaled up for the phone, with a tighter leading than desktop.
  await expect(page.locator('#p-body .prayer').first()).toHaveCSS('font-size', '22px');

  // No horizontal overflow anywhere in the open panel.
  const overflow = await page.evaluate(() => {
    const b = document.querySelector('.panel-scroll');
    return b.scrollWidth - b.clientWidth;
  });
  expect(overflow).toBe(0);
});

test('phone: the head and × scroll away, Print stays, and Back closes the reader', async ({ page }) => {
  await page.goto('/');
  const firstRow = page.locator('.svc-row:not(.dimmed)').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
  await firstRow.click();
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });

  const title = page.locator('#p-svc-short');
  const close = page.locator('#btn-close');
  const print = page.locator('#btn-print');
  await expect(title).toBeInViewport();

  await page.evaluate(() => { document.querySelector('.panel-scroll').scrollTop = 1200; });

  // Deep in the service the head, × included, has scrolled away with the
  // text; the print action is still right there.
  await expect(title).not.toBeInViewport();
  await expect(close).not.toBeInViewport();
  await expect(print).toBeInViewport();

  // The phone's Back (swipe or button) closes the reader from anywhere.
  await page.goBack();
  await expect(page.locator('#panel')).not.toHaveClass(/open/);

  // Reopening starts back at the top, × in reach, and the × closes it.
  await firstRow.click();
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });
  await expect(title).toBeInViewport();
  await expect(close).toBeInViewport();
  await close.click();
  await expect(page.locator('#panel')).not.toHaveClass(/open/);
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

  // Closed: the drawer rows are not visible. Open: LITURGY / TYPE rows and
  // the commemorations heading are, and the Type picker is reachable. The
  // VERSION row moved to the header switcher (features/parish-switcher.md).
  // (The drawer collapses via max-height, so Playwright still sees a box on
  // its rows — measure the drawer itself.)
  const drawerH = () => page.locator('#p-detail-body').evaluate(el => el.getBoundingClientRect().height);
  expect(await drawerH()).toBe(0);
  await tap.click();
  await expect.poll(drawerH).toBeGreaterThan(200);
  await expect(page.locator('#pd-liturgy-val')).toHaveText('Liturgy of St. John Chrysostom');
  await expect(page.locator('#pd-version-btn')).toHaveCount(0);
  await expect(page.locator('#pd-type-val')).toHaveText('Standard');
  await expect(page.locator('#pd-comms-head')).toBeVisible();
  await expect(page.locator('#p-saints .p-saint').first()).toBeVisible();

  await page.locator('#pd-type-btn').click();
  await expect(page.locator('#view-liturgy-variant')).toHaveClass(/visible/);
});

test('phone: the parish sheet rises from the bottom with its sections, and Settings → Texts fits the width', async ({ page }) => {
  // The church list as projects/texts-picker/PLAN.md fixes it, only while the
  // server sends none.
  await page.route('**/api/translations', async route => {
    const res = await route.fetch();
    const json = await res.json();
    if (!Array.isArray(json.churches)) {
      json.churches = [
        { id: 'oca', name: 'Orthodox Church in America', readiness: 'ready', translationId: 'oca', style: 'new', blurb: "The OCA's own texts. New Calendar." },
        { id: 'rocor', name: 'ROCOR', readiness: 'partial', translationId: 'rocor', style: 'old', blurb: 'As Jordanville prints them. Old Calendar.', gap: 'Other texts OCA for now.' },
        { id: 'antiochian', name: 'Antiochian Archdiocese', readiness: 'coming', translationId: null, style: null },
        { id: 'goa', name: 'Greek Orthodox Archdiocese', readiness: 'coming', translationId: null, style: null },
      ];
    }
    await route.fulfill({ response: res, json });
  });
  await page.goto('/');
  await expect(page.locator('.svc-row:not(.dimmed)').first()).toBeVisible({ timeout: 15_000 });

  await page.locator('#header-parish').click();
  await expect(page.locator('#ps-coming')).toBeVisible();
  const vp = page.viewportSize();
  const sheet = await page.evaluate(() => {
    const card = document.querySelector('.ps-card').getBoundingClientRect();
    const top = id => document.getElementById(id).getBoundingClientRect().top;
    return { bottom: card.bottom, width: card.width, order: top('ps-options') < top('ps-without') && top('ps-without') < top('ps-coming'),
      overflow: document.querySelector('.ps-card').scrollWidth - document.querySelector('.ps-card').clientWidth };
  });
  expect(Math.abs(vp.height - sheet.bottom)).toBeLessThan(2);   // a bottom sheet
  expect(sheet.width).toBeGreaterThanOrEqual(vp.width - 1);
  expect(sheet.order).toBe(true);
  expect(sheet.overflow).toBe(0);
  // Coming names are tap targets in the sheet, not rows.
  const name = page.locator('.ps-coming-name').first();
  await name.scrollIntoViewIfNeeded();
  await name.click();
  await expect(page.locator('#ps-capture')).toBeVisible();
  await page.locator('#ps-close').click();

  await page.locator('#settings-btn').click();
  await expect(page.locator('#view-settings')).toHaveClass(/visible/);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#texts-group .texts-row')].map(r => {
    const b = r.getBoundingClientRect();
    return { left: b.left, right: b.right, scroll: r.scrollWidth - r.clientWidth };
  }));
  expect(rows).toHaveLength(3);
  for (const r of rows) {
    expect(r.left).toBeGreaterThanOrEqual(0);
    expect(r.right).toBeLessThanOrEqual(vp.width);
    expect(r.scroll).toBe(0);
  }
});
