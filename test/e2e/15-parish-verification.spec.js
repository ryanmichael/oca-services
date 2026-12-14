'use strict';

const { test, expect } = require('@playwright/test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

// Parish-admin Verification page (2026-12-13): a parish's director or admin
// sees how much of what the choir sings a director's sheet has confirmed.
// Read-only, behind the same token/cookie as the rest of parish-admin.
//
// A parish-admin page needs a token, so this run issues one (10-minute expiry)
// and deletes its row afterwards. The table ends as it began, but SQLite
// rewrites pages, so `git status` shows storage/oca.db modified afterwards
// with no row changed (pre-push's table diff sees nothing). In a code lane,
// `git checkout storage/oca.db` with no server running. The figures are checked against the
// committed snapshot the page reads; that the snapshot equals a fresh CLI run
// is test/contracts/parish-verification-page.test.js's job.
//
// Screenshots: set VERIFICATION_SHOTS=<dir> to also write them there.

const ROOT = path.resolve(__dirname, '..', '..');
const { issueToken } = require(path.join(ROOT, 'server-lib', 'parishes', 'auth.js'));
const SLUG = 'st-john-damascus-tyler';
const PAGE = `/parish-admin/${SLUG}/verification`;
const snapshot = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'audit', 'verification', `${SLUG}.snapshot.json`), 'utf8')).model;

let raw = null;
test.beforeAll(() => {
  raw = issueToken({ parishId: SLUG, label: 'e2e 15-parish-verification (deleted after the run)', expiresInMs: 10 * 60 * 1000 });
});
test.afterAll(() => {
  if (!raw) return;
  const db = new DatabaseSync(path.join(ROOT, 'storage', 'oca.db'));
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
  // One tile per service class, each figure the model's.
  await expect(page.locator('.tile')).toHaveCount(Object.keys(m.classes).length);
  for (const [id, c] of Object.entries(m.classes)) {
    for (const k of ['fixed', 'tones', 'dated']) {
      const counts = c.tiles[k];
      const n = Object.values(counts).reduce((a, b) => a + b, 0);
      const ok = page.locator(`[data-fig="${id}.${k}.ok"]`);
      if (!n) { await expect(ok).toHaveCount(0); continue; }
      await expect(ok).toHaveText(String(counts.ok || 0));
      await expect(page.locator(`[data-fig="${id}.${k}.total"]`)).toHaveText(String(n));
    }
  }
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
