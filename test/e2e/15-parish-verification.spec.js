'use strict';

const { test, expect } = require('@playwright/test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Parish-admin Verification page (2026-12-13): a parish's director or admin
// sees how much of what the choir sings a director's sheet has confirmed.
// Read-only, behind the same token/cookie as the rest of parish-admin.
//
// A parish-admin page needs a token, so this run issues one (10-minute expiry)
// and deletes its row afterwards. Both happen in the suite's COPY of the DB
// (OCA_DB_PATH, set by playwright.config.js), never in the git-tracked
// storage/oca.db: until 2026-12-13 this spec left that file modified, and the
// dirty tree made scripts/promote.sh refuse. The figures are checked against the
// committed snapshot the page reads; that the snapshot equals a fresh CLI run
// is test/contracts/parish-verification-page.test.js's job.
//
// Screenshots: set VERIFICATION_SHOTS=<dir> to also write them there.

const ROOT = path.resolve(__dirname, '..', '..');
const { issueToken } = require(path.join(ROOT, 'server-lib', 'parishes', 'auth.js'));
const { openDbWrite } = require(path.join(ROOT, 'server-lib', 'cache', 'sqlite.js'));
const SLUG = 'st-john-damascus-tyler';
const PAGE = `/parish-admin/${SLUG}/verification`;
const snapshot = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'audit', 'verification', `${SLUG}.snapshot.json`), 'utf8')).model;

let raw = null;
test.beforeAll(() => {
  raw = issueToken({ parishId: SLUG, label: 'e2e 15-parish-verification (deleted after the run)', expiresInMs: 10 * 60 * 1000 });
});
test.afterAll(() => {
  if (!raw) return;
  const db = openDbWrite();                                    // the suite's copy (OCA_DB_PATH)
  try {
    db.prepare('DELETE FROM parish_admin_tokens WHERE token_hash = ?').run(crypto.createHash('sha256').update(raw, 'utf8').digest('hex'));
  } finally { db.close(); }
});

async function signIn(page) {
  await page.goto(`${PAGE}?token=${raw}`);
  await expect(page).toHaveURL(new RegExp(`${PAGE}$`));          // the token became a cookie; clean URL
  await expect(page.locator('main#verification')).toHaveAttribute('data-state', 'ok');
}

const shot = async (page, testInfo, name) => {
  const file = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  if (process.env.VERIFICATION_SHOTS) fs.copyFileSync(file, path.join(process.env.VERIFICATION_SHOTS, `${name}.png`));
};

test('verification: no token, no page', async ({ page }) => {
  const r = await page.goto(PAGE);
  expect(r.status()).toBe(401);
  expect(await page.locator('body').innerText()).not.toMatch(/Saturday Great Vespers/);
});

test('verification: the summary tiles show the recorded figures (desktop)', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page);
  const m = snapshot();
  await expect(page.locator('h1')).toHaveText(/St\.? John of Damascus/);
  // One tile per service class, each figure the model's: the share of what is
  // sung there (since 2026-12-13), then its distinct texts. Every figure on the
  // page is checked by value in test/contracts/parish-verification-page; this
  // checks the served page in a real browser shows them.
  const sum = (c) => Object.values(c || {}).reduce((a, b) => a + b, 0);
  const num = (v) => Number(v).toLocaleString('en-US');
  await expect(page.locator('.tile')).toHaveCount(Object.keys(m.classes).length);
  const all = {};
  for (const [id, c] of Object.entries(m.classes)) {
    const sung = sum(c.sung);
    expect(sung, `${id}: the snapshot has no sung counts — re-record it`).toBeGreaterThan(0);
    for (const [s, v] of Object.entries(c.sung)) all[s] = (all[s] || 0) + v;
    await expect(page.locator(`[data-fig="${id}.sung.pct"]`)).toHaveText(String(Math.round(100 * (c.sung.ok || 0) / sung)));
    await expect(page.locator(`[data-fig="${id}.sung.total"]`)).toHaveText(num(sung));
    for (const k of ['fixed', 'tones', 'dated']) {
      const n = sum(c.texts?.[k]);
      const ok = page.locator(`[data-fig="${id}.texts.${k}.ok"]`);
      if (!n) { await expect(ok).toHaveCount(0); continue; }
      await expect(ok).toHaveText(String(c.texts[k].ok || 0));
      await expect(page.locator(`[data-fig="${id}.texts.${k}.total"]`)).toHaveText(String(n));
    }
  }
  // The topline band leads the page: the share of everything sung, all services.
  await expect(page.locator('section.top')).toBeVisible();
  await expect(page.locator('[data-fig="topline.sung.pct"]')).toHaveText(String(Math.round(100 * (all.ok || 0) / sum(all))));
  // Nothing wider than the window: every wide table scrolls inside itself.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(page, testInfo, 'verification-desktop');
});

test('verification: readable on a phone', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page);
  await expect(page.locator('.tile').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await shot(page, testInfo, 'verification-phone');
});

test('verification: the settings page links to it', async ({ page }) => {
  await signIn(page);
  await page.goto(`/parish-admin/${SLUG}`);
  const link = page.locator('#pa-verification-link');
  await expect(link).toHaveAttribute('href', PAGE);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
  await expect(page.locator('main#verification')).toHaveAttribute('data-state', 'ok');
});
