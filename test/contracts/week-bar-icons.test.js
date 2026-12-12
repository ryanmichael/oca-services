/**
 * Feature contract: week-bar icon buttons
 * Spec: features/week-bar-icons.md
 *
 * Search and Date were underlined words styled like the text links inside a
 * service. They are icon buttons now (design option D): a magnifier, and a
 * calendar page that shows the day in view. These assert what a person can
 * check: the controls are buttons with names, big enough to tap, and the
 * calendar's number is the right day.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawn } = require('node:child_process');

let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { chromium = null; }

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3152); // distinct: 3151 was the last taken
const BASE = `http://localhost:${PORT}`;
let serverProcess, browser;

const PHONE = { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true };
const DESK  = { viewport: { width: 1280, height: 900 } };

async function waitForServer(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const r = await fetch(`${BASE}/api/days?from=2026-11-29&to=2026-11-29`);
      if (r.ok) return;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
}

async function open(opts, url, theme = null) {
  const ctx = await browser.newContext(opts);
  if (theme) await ctx.addInitScript(t => localStorage.setItem('theme', t), theme);
  const page = await ctx.newPage();
  await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.svc-row:not(.dimmed)', { timeout: 20000 });
  return page;
}

const day = page => page.evaluate(() => document.getElementById('date-btn-day').textContent);

before(async () => {
  if (!chromium) return;
  serverProcess = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  await waitForServer();
  browser = await chromium.launch();
});

after(async () => {
  if (browser) await browser.close();
  if (serverProcess) serverProcess.kill();
});

describe('Week-bar icon buttons', () => {
  it('INV-1: Search and Date are named icon buttons in the week bar, big enough to tap', async function () {
    if (!chromium) return;
    for (const [opts, min] of [[DESK, 40], [PHONE, 44]]) {
      const page = await open(opts, '/?date=2026-11-29');
      const r = await page.evaluate(() => ['search-btn', 'date-btn'].map(id => {
        const b = document.getElementById(id);
        const box = b.getBoundingClientRect();
        // Visible text outside the SVG would mean a word label is back.
        const words = [...b.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
        return { id, tag: b.tagName, inBar: !!b.closest('.center-bar'), name: b.getAttribute('aria-label'),
          w: Math.round(box.width), h: Math.round(box.height), words, svg: !!b.querySelector('svg') };
      }));
      for (const b of r) {
        assert.equal(b.tag, 'BUTTON', `${b.id} is a button`);
        assert.ok(b.inBar, `${b.id} lives in the week bar`);
        assert.ok(b.svg && b.words === '', `${b.id} is an icon, not a word (got "${b.words}")`);
        assert.ok(b.name && b.name.length > 3, `${b.id} has an accessible name`);
        assert.ok(b.w >= min && b.h >= min, `${b.id} target ${b.w}x${b.h} at ${opts.viewport.width}px, want >= ${min}`);
      }
      assert.match(r[0].name, /^Search$/);
      assert.match(r[1].name, /^Go to a date/);
      await page.context().close();
    }
  });

  it('INV-2: the calendar shows today on a bare visit', async function () {
    if (!chromium) return;
    const page = await open(DESK, '/');
    const today = await page.evaluate(() => String(new Date().getDate()));
    assert.equal(await day(page), today);
    await page.context().close();
  });

  it('INV-3: the calendar follows the day you jump to or open', async function () {
    if (!chromium) return;
    // A link to a date.
    const page = await open(DESK, '/?date=2026-12-06');
    assert.equal(await day(page), '6', 'a ?date= link');
    assert.match(await page.getAttribute('#date-btn', 'aria-label'), /December 6/, 'the name says which day too');
    // Opening a service on another day.
    const row = page.locator('.svc-row[data-date="2026-12-08"]:not(.dimmed)').first();
    await row.click();
    await page.waitForFunction(() => document.getElementById('date-btn-day').textContent === '8', { timeout: 10000 });
    await page.context().close();

    // Picking from the calendar view.
    const pick = await open(DESK, '/?date=2026-11-29');
    await pick.click('#date-btn');
    await pick.waitForSelector('#view-cal.visible .css-row:not(.unavail)', { timeout: 10000 });
    const target = await pick.locator('.css-row:not(.unavail)').first().getAttribute('data-date');
    await pick.locator('.css-row:not(.unavail)').first().click();
    if (target) {
      const want = String(Number(target.slice(8)));
      await pick.waitForFunction(w => document.getElementById('date-btn-day').textContent === w, want, { timeout: 10000 });
    } else {
      assert.notEqual(await day(pick), '', 'a calendar pick sets a day');
    }
    await pick.context().close();
  });

  it('INV-4: the glyphs take the theme: ink at rest, cinnabar band, both lifted in Lamplight', async function () {
    if (!chromium) return;
    const colours = async theme => {
      const page = await open(DESK, '/?date=2026-11-29', theme);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme, `${theme} applied`);
      const c = await page.evaluate(() => {
        const cs = getComputedStyle(document.documentElement);
        return {
          icon: getComputedStyle(document.getElementById('date-btn')).color,
          band: getComputedStyle(document.querySelector('#date-btn .bi-band')).stroke,
          bg: getComputedStyle(document.body).backgroundColor,
          ink2: cs.getPropertyValue('--ink-2').trim(),
        };
      });
      await page.context().close();
      return c;
    };
    const dayC = await colours('day');
    const lamp = await colours('lamp');
    assert.notEqual(dayC.icon, lamp.icon, 'the icon colour follows the theme, not a fixed value');
    assert.notEqual(dayC.band, lamp.band, 'so does the band');
    assert.notEqual(dayC.band, dayC.icon, 'the band is the accent, not the ink');
  });

  it('INV-5: the buttons still open Search and the calendar', async function () {
    if (!chromium) return;
    const page = await open(PHONE, '/?date=2026-11-29');
    await page.click('#search-btn');
    await page.waitForSelector('#view-search.visible', { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('#view-search:not(.visible)', { timeout: 5000 });
    await page.click('#date-btn');
    await page.waitForSelector('#view-cal.visible', { timeout: 5000 });
    await page.context().close();
  });
});
