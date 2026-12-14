'use strict';

const { test, expect } = require('@playwright/test');

// Settings → Texts → Calendar (features/parish-switcher.md INV-7, INV-20).
// Without a parish the visitor sets it (New / Old, with Reset); with one it is
// the parish's, shown and not offered.

test('without a parish, the calendar toggle drives the request style, and Reset drops it', async ({ page }) => {
  await page.goto('/');

  // Open a service panel so subsequent style changes have something to reload.
  const firstRow = page.locator('.svc-row:not(.dimmed)').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
  await firstRow.click();
  await expect(page.locator('#panel')).toHaveClass(/open/);
  await expect(page.locator('#p-body .rubric, #p-body .prayer').first()).toBeVisible({ timeout: 15_000 });

  await page.locator('#settings-btn').click();
  await expect(page.locator('#view-settings')).toHaveClass(/visible/);
  const styleToggle = page.locator('#style-toggle');
  await expect(styleToggle).toBeVisible();
  await expect(page.locator('#style-reset')).toBeHidden();   // nothing chosen: nothing to reset

  // Pick Old. setStyle() fires a /api/days reload plus a panel reload — both
  // should carry &style=old. Wait on the panel-reload request, whichever
  // service endpoint today's first row uses (a Vigil hits /api/vigil).
  const reqPromise = page.waitForRequest(
    req => /\/api\/(?!days\b|translations\b)[a-z-]+\?/.test(req.url()) && req.url().includes('style=old'),
    { timeout: 10_000 },
  );
  await styleToggle.locator('.seg-btn[data-style="old"]').click();
  await reqPromise;
  expect(await page.evaluate(() => localStorage.getItem('style'))).toBe('old');
  await expect(styleToggle.locator('.seg-btn[data-style="old"]')).toHaveClass(/active/);

  // Reset: the request carries no style= and nothing is saved.
  const resetReq = page.waitForRequest(req => /\/api\/(?!days\b|translations\b)[a-z-]+\?/.test(req.url()), { timeout: 10_000 });
  await page.locator('#style-reset').click();
  expect((await resetReq).url()).not.toContain('style=');
  expect(await page.evaluate(() => localStorage.getItem('style'))).toBeNull();
});

test('the calendar row offers New and Old without a parish, and none with one', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.svc-row:not(.dimmed)').first()).toBeVisible({ timeout: 15_000 });
  await page.locator('#settings-btn').click();
  await expect(page.locator('#view-settings')).toHaveClass(/visible/);
  const chips = page.locator('#style-toggle .seg-btn');
  await expect(chips).toHaveCount(2);
  await expect(chips.nth(0)).toHaveAttribute('data-style', 'new');
  await expect(chips.nth(1)).toHaveAttribute('data-style', 'old');

  await page.evaluate(() => localStorage.setItem('translation', 'st-john-damascus-tyler'));
  await page.reload();
  await expect(page.locator('.svc-row:not(.dimmed)').first()).toBeVisible({ timeout: 15_000 });
  await page.locator('#settings-btn').click();
  await expect(page.locator('#calendar-value')).toBeVisible();
  await expect(page.locator('#style-toggle')).toBeHidden();
});
