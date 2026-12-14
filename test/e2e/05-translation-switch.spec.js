'use strict';

const { test, expect } = require('@playwright/test');

// The parish sheet is the one place that chooses texts (features/
// parish-switcher.md INV-7, INV-21). Settings → Texts → Change opens it.

// The church list as projects/texts-picker/PLAN.md's contract fixes it; used
// only while the server sends none, so the real list passes through once it does.
const CHURCHES_STUB = [
  { id: 'oca', name: 'Orthodox Church in America', jurisdiction: 'oca', readiness: 'ready', translationId: 'oca', style: 'new', blurb: "The OCA's own texts.",
    variantsLabel: 'Sunday hymns', variants: [
      { id: 'oca', name: 'OCA', translationId: 'oca', style: 'new', blurb: "The OCA's own translation." },
      { id: 'myrrhbearers', name: 'Holy Myrrh-bearers', translationId: 'myrrhbearers', style: 'new', blurb: 'Sunday hymns from Holy Myrrh-bearers.' },
    ] },
  { id: 'rocor', name: 'ROCOR', jurisdiction: 'rocor', readiness: 'partial', translationId: 'rocor', style: 'old', blurb: 'As Jordanville prints them.', gap: 'Other texts OCA for now.' },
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

// One church, one row; its variants are a sub-choice under it (Ryan,
// 2026-12-13). FALSIFIED BY: adding Myrrh-bearers back to churches.js as its
// own church (two rows for the OCA), or a variant click that saves nothing.
test('the OCA is one row, and its Sunday-hymns variant is a sub-choice under it', async ({ page }) => {
  await withChurches(page);
  await page.goto('/');
  // An open service is what re-renders (and so requests) in the new texts.
  const firstRow = page.locator('.svc-row:not(.dimmed)').first();
  await expect(firstRow).toBeVisible({ timeout: 15_000 });
  await firstRow.click();
  await expect(page.locator('#p-body .rubric, #p-body .prayer').first()).toBeVisible({ timeout: 15_000 });
  const json = await page.evaluate(() => translationsCache);
  const oca = json.churches.find(c => Array.isArray(c.variants) && c.variants.length > 1);
  expect(oca, 'a church with variants').toBeTruthy();
  const other = oca.variants[1];

  await page.locator('#settings-btn').click();
  await page.locator('#church-change').click();
  await expect(page.locator('#parish-sheet')).toBeVisible();

  // No variant's texts has a row of its own: each translation is one row at most.
  const rowTranslations = await page.$$eval('#ps-without .ps-option', (rows, list) =>
    rows.map(r => list.find(c => c.id === r.dataset.church)?.translationId), json.churches);
  const variantIds = oca.variants.slice(1).map(v => v.translationId);
  for (const t of variantIds) expect(rowTranslations, `${t} has its own row`).not.toContain(t);
  expect(new Set(rowTranslations).size).toBe(rowTranslations.length);

  // Each row's tag names its calendar, then "Partly ready" if it is; the
  // description never repeats the calendar.
  // FALSIFIED BY: dropping the calendar from churchTag() in app.js.
  for (const c of json.churches.filter(x => x.readiness !== 'coming' && x.translationId)) {
    const row = page.locator(`#ps-without .ps-option[data-church="${c.id}"]`);
    const cal = c.style === 'old' ? 'Old Calendar' : 'New Calendar';
    await expect(row.locator('.ps-pr')).toHaveText(c.readiness === 'partial' ? `${cal} · Partly ready` : cal);
    for (const d of await row.locator('.ps-option-desc').allTextContents()) expect(d).not.toMatch(/(New|Old) Calendar/);
  }

  // The sub-choice sits right after its church's row.
  const box = page.locator(`#ps-without .ps-variants[data-variants-of="${oca.id}"]`);
  await expect(box).toBeVisible();
  expect(await box.evaluate(el => el.previousElementSibling?.dataset.church)).toBe(oca.id);

  const req = page.waitForRequest(r => new URL(r.url()).searchParams.get('translation') === other.translationId, { timeout: 10_000 });
  await box.locator(`.ps-variant[data-variant="${other.id}"]`).click();
  await req;
  await expect(page.locator('#parish-sheet')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('translation'))).toBe(other.translationId);
  await expect(page.locator('#hp-name')).toHaveText(oca.name);

  // Reopened: the church's row is current and the variant is pressed.
  await page.locator('#settings-btn').click();
  await expect(page.locator('#church-value')).toContainText(other.name);
  await page.locator('#church-change').click();
  await expect(page.locator(`#ps-without .ps-option[data-church="${oca.id}"]`)).toHaveAttribute('aria-current', 'true');
  await expect(box.locator(`.ps-variant[data-variant="${other.id}"]`)).toHaveAttribute('aria-pressed', 'true');

  // Choosing the church's row again keeps the variant.
  await page.locator(`#ps-without .ps-option[data-church="${oca.id}"]`).click();
  expect(await page.evaluate(() => localStorage.getItem('translation'))).toBe(other.translationId);
});
