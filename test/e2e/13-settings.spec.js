'use strict';

const { test, expect } = require('@playwright/test');

// Settings page (2026-11-30). View mode is hidden until choirs are supported,
// and a Choir choice saved before then is ignored, so no reader is stuck in a
// mode they can no longer leave. Every description is one plain sentence.

async function openSettings(page) {
  await page.goto('/');
  await expect(page.locator('.svc-row:not(.dimmed)').first()).toBeVisible({ timeout: 15_000 });
  await page.locator('#settings-btn').click();
  await expect(page.locator('#view-settings')).toHaveClass(/visible/);
}

test('settings: View mode is not offered', async ({ page }) => {
  await openSettings(page);
  await expect(page.locator('#mode-toggle')).toBeHidden();
  expect(await page.locator('#view-settings').innerText()).not.toMatch(/view mode|choir/i);   // visible text only
  // The settings that remain, in order: Texts (church, language, calendar)
  // replaced Pronouns, Calendar and Translation (features/parish-switcher.md INV-7).
  const labels = await page.locator('#view-settings .settings-group:visible .settings-label').allInnerTexts();
  expect(labels.map(l => l.trim().toUpperCase()))
    .toEqual(['TEXTS', 'READING LIGHT', 'EXPLANATIONS']);
  // Texts holds the three axes, one row each, in this order.
  const rows = await page.locator('#texts-group .texts-row').evaluateAll(els => els.map(e => e.dataset.row));
  expect(rows).toEqual(['church', 'language', 'calendar']);
});

test('settings: every description is a single sentence', async ({ page }) => {
  await openSettings(page);
  const descs = await page.locator('#view-settings .settings-group:visible .settings-desc').allInnerTexts();
  expect(descs.length).toBeGreaterThan(0);
  for (const d of descs) {
    const t = d.trim();
    // One terminal stop, at the end, and nothing that joins two sentences.
    expect(t, t).toMatch(/^[^.!?;—]+[.!?]$/);
  }
});

test('settings: a Choir mode saved before it was hidden is ignored', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('mode', 'choir'); } catch (e) {} });
  await page.goto('/?date=2026-11-29&svc=liturgy');
  await expect(page.locator('#p-body .prayer').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('body')).not.toHaveClass(/mode-choir/);
  await page.locator('#settings-btn').click();
  await expect(page.locator('#view-settings')).toHaveClass(/visible/);
  // Explanations is usable: it was greyed out in Choir mode.
  await expect(page.locator('#education-group')).not.toHaveClass(/disabled/);
});
