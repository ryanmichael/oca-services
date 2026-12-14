'use strict';

const { test, expect } = require('@playwright/test');

// The parish sheet is the one place that chooses texts (features/
// parish-switcher.md INV-7, INV-21). Settings → Texts → Change opens it.

// The church list as projects/texts-picker/PLAN.md's contract fixes it; used
// only while the server sends none, so the real list passes through once it does.
const CHURCHES_STUB = [
  { id: 'oca', name: 'Orthodox Church in America', jurisdiction: 'oca', readiness: 'ready', translationId: 'oca', style: 'new', blurb: "The OCA's own texts. New Calendar." },
  { id: 'oca-myrrhbearers', name: 'OCA, with Holy Myrrh-bearers Sunday hymns', jurisdiction: 'oca', readiness: 'ready', translationId: 'myrrhbearers', style: 'new', blurb: 'Sunday hymns from Holy Myrrh-bearers. New Calendar.' },
  { id: 'rocor', name: 'ROCOR', jurisdiction: 'rocor', readiness: 'partial', translationId: 'rocor', style: 'old', blurb: 'As Jordanville prints them. Old Calendar.', gap: 'Other texts OCA for now.' },
  { id: 'antiochian', name: 'Antiochian Archdiocese', jurisdiction: 'antiochian', readiness: 'coming', translationId: null, style: null },
];

async function withChurches(page) {
  await page.route('**/api/translations', async route => {
    const res = await route.fetch();
    const json = await res.json();
    if (!Array.isArray(json.churches)) json.churches = CHURCHES_STUB;
    await route.fulfill({ response: res, json });
  });
}

test('choosing a church in the parish sheet re-renders the open service in its texts', async ({ page }) => {
  await withChurches(page);
  await page.goto('/');

  // Open a service panel first so the switch has something to re-render.
  const firstRow = page.locator('.svc-row:not(.dimmed)').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
  await firstRow.click();
  await expect(page.locator('#panel')).toHaveClass(/open/);
  await expect(page.locator('#p-body .rubric, #p-body .prayer').first()).toBeVisible({ timeout: 15_000 });

  // Settings → Texts → Church → Change opens the parish sheet.
  await page.locator('#settings-btn').click();
  await expect(page.locator('#view-settings')).toHaveClass(/visible/);
  await page.locator('#church-change').click();
  await expect(page.locator('#parish-sheet')).toBeVisible();
  await expect(page.locator('#view-settings')).not.toHaveClass(/visible/);

  // Pick a church whose texts aren't the default's name, so the header must move.
  const pick = page.locator('#ps-without .ps-option').nth(1);
  await expect(pick).toBeVisible({ timeout: 10_000 });
  const church = await pick.getAttribute('data-church');
  const json = await page.evaluate(() => translationsCache);
  const entry = json.churches.find(c => c.id === church);

  // Selecting fires setTranslation() → loadPanelContent() → a service request
  // carrying translation=<its translationId>.
  const reqPromise = page.waitForRequest(
    req => new URL(req.url()).searchParams.get('translation') === entry.translationId, { timeout: 10_000 });
  await pick.click();
  await reqPromise;

  await expect(page.locator('#parish-sheet')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('translation'))).toBe(entry.translationId);
  await expect(page.locator('#hp-name')).toHaveText(entry.name);
});
