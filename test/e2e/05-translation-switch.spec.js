'use strict';

const { test, expect } = require('@playwright/test');

test('switching translation overlay re-renders the open service panel', async ({ page }) => {
  await page.goto('/');

  // Open a service panel first so the translation switch has something to re-render.
  const firstRow = page.locator('.svc-row:not(.dimmed)').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
  await firstRow.click();
  await expect(page.locator('#panel')).toHaveClass(/open/);
  await expect(page.locator('#p-body .rubric, #p-body .prayer').first()).toBeVisible({ timeout: 15_000 });

  // Settings names the texts in use; "Change" opens the Jurisdictions &
  // translations screen, the one place that chooses them (2026-11-29).
  await page.locator('#settings-btn').click();
  await expect(page.locator('#view-settings')).toHaveClass(/visible/);
  await page.locator('#translation-change').click();
  await expect(page.locator('#view-service-text')).toHaveClass(/visible/);

  // /api/translations loads asynchronously: wait for options beyond Default.
  const options = page.locator('#st-options .pd-option');
  await expect.poll(async () => await options.count(), { timeout: 10_000 }).toBeGreaterThan(1);

  // Pick the first option after Default.
  const pick = options.nth(1);
  const pickName = (await pick.locator('.pd-option-name').textContent()).trim();

  // Selecting fires setTranslation() → loadPanelContent() → a service request
  // carrying translation=<id>. Wait on it as proof the switch reached the server.
  const reqPromise = page.waitForRequest(req => /[?&]translation=/.test(req.url()), { timeout: 10_000 });
  await pick.click();
  await reqPromise;

  // localStorage records the choice so it survives reloads.
  const stored = await page.evaluate(() => localStorage.getItem('translation'));
  expect(stored).toBeTruthy();

  // The header switcher names the new texts.
  await expect(page.locator('#view-service-text')).not.toHaveClass(/visible/);
  await expect(page.locator('#hp-name')).not.toHaveText('Orthodox Church in America');
  expect(pickName.length).toBeGreaterThan(0);
});
