/**
 * Feature contract: parish switcher
 * Spec: features/parish-switcher.md
 *
 * The parish scopes the whole app (every service, the week, the booklet), so
 * it lives in the header beside the wordmark rather than as a "Version:" link
 * inside one service's reader. A /p/<slug> link chooses it; a first visit with
 * nothing chosen is asked once.
 *
 * These assert POSITION and BEHAVIOUR (where the control is, what a pick
 * sends to the server), not labels alone.
 *
 * Run: npm run test:contracts
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawn } = require('node:child_process');
const { resolveParishLink, SHORT_LINKS } = require('../../server-lib/parishes/links');

let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { chromium = null; }

const PORT = 3151; // distinct: 3150 was the last taken
const BASE = `http://localhost:${PORT}`;
const PARISH = 'st-john-damascus-tyler';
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

/** A fresh profile. `welcome` opts this automated browser into the
 *  first-visit prompt (the app skips it under navigator.webdriver). */
async function freshPage(opts, { welcome = false, translation = null } = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(([w, t]) => {
    if (sessionStorage.getItem('__seeded')) return;   // only the first load
    sessionStorage.setItem('__seeded', '1');
    if (w) localStorage.setItem('welcomeUnderAutomation', '1');
    if (t) localStorage.setItem('translation', t);
  }, [welcome, translation]);
  return ctx.newPage();
}

async function weekReady(page) {
  await page.waitForSelector('.svc-row:not(.dimmed)', { timeout: 20000 });
}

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

describe('Parish switcher', () => {
  it('INV-1: the parish is named in the app header, beside the wordmark, on desktop and phone', async function () {
    if (!chromium) return;
    for (const opts of [DESK, PHONE]) {
      const page = await freshPage(opts, { translation: PARISH });
      await page.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
      await weekReady(page);
      await page.waitForFunction(() => document.getElementById('hp-place').textContent.trim().length > 0);
      const m = await page.evaluate(() => {
        const btn = document.getElementById('header-parish');
        const r = btn.getBoundingClientRect();
        const list = document.querySelector('.service-list-body').getBoundingClientRect();
        return {
          inHeader: !!btn.closest('.view-main > header'),
          visible: r.width > 0 && r.height > 0 && getComputedStyle(btn).visibility !== 'hidden',
          aboveList: r.bottom <= list.top,
          name: document.getElementById('hp-name').textContent.trim(),
          place: document.getElementById('hp-place').textContent.trim(),
        };
      });
      assert.ok(m.inHeader, 'the switcher lives in the app header, not the reader');
      assert.ok(m.visible && m.aboveList, `visible above the week list (${opts.viewport.width}px)`);
      assert.equal(m.name, 'St. John of Damascus', 'the parish name, without its city');
      assert.equal(m.place, 'Tyler, TX', 'the city set beside it');
      await page.context().close();
    }
  });

  it('INV-2: the reader carries no Version control; Type stays there for the Liturgy', async function () {
    if (!chromium) return;
    const page = await freshPage(PHONE, { translation: PARISH });
    await page.goto(`${BASE}/?date=2026-11-29&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.getElementById('p-body').innerHTML.trim().length > 500, { timeout: 25000 });
    const r = await page.evaluate(() => {
      const head = document.querySelector('.panel-head');
      const buttons = [...head.querySelectorAll('button')].map(b => b.textContent.replace(/\s+/g, ' ').trim());
      return {
        versionButtons: buttons.filter(t => /version/i.test(t)),
        hasTypeRow: !!document.getElementById('pd-type-btn') && !document.getElementById('pd-type-btn').hidden,
        oldIds: ['p-meta-overlay-btn', 'pd-version-btn'].filter(id => document.getElementById(id)),
      };
    });
    assert.deepEqual(r.versionButtons, [], 'no Version control in the reader head or drawer');
    assert.deepEqual(r.oldIds, [], 'the old Version controls are gone');
    assert.ok(r.hasTypeRow, 'Type is per-service and stays in the reader');
    await page.context().close();
  });

  it('INV-3: without a parish the header names the jurisdiction', async function () {
    if (!chromium) return;
    const page = await freshPage(DESK);
    await page.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    assert.equal((await page.textContent('#hp-name')).trim(), 'Orthodox Church in America');
    assert.ok(await page.isHidden('#hp-place'), 'no city without a parish');
    await page.context().close();
  });

  it('INV-4: a pick in the sheet is saved, shown in the header, and sent with every service request', async function () {
    if (!chromium) return;
    const page = await freshPage(DESK);
    await page.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.click('#header-parish');
    await page.waitForSelector('#parish-sheet:not([hidden]) .ps-option');
    const options = await page.$$eval('.ps-option .ps-option-name', els => els.map(e => e.textContent));
    assert.ok(options.includes('St. John of Damascus') && options.includes('No parish'), `parishes + No parish, got ${options}`);
    await page.locator('.ps-option', { hasText: 'St. John of Damascus' }).click();
    assert.ok(await page.isHidden('#parish-sheet'), 'a pick closes the sheet');
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), PARISH);
    assert.equal((await page.textContent('#hp-name')).trim(), 'St. John of Damascus');
    const req = page.waitForRequest(r => r.url().includes('/api/') && r.url().includes(`translation=${PARISH}`), { timeout: 15000 });
    await page.locator('.svc-row:not(.dimmed)').first().click();
    await req;
    await page.context().close();
  });

  it('INV-5: /p/<slug> chooses the parish, leaves a clean address, and skips the welcome', async function () {
    if (!chromium) return;
    const r = await fetch(`${BASE}/p/tyler`, { redirect: 'manual' });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), `/?parish=${PARISH}`);
    const bad = await fetch(`${BASE}/p/no-such-parish`, { redirect: 'manual' });
    assert.equal(bad.headers.get('location'), '/', 'an unknown slug lands on the home page');

    const page = await freshPage(DESK, { welcome: true });
    await page.goto(`${BASE}/p/tyler`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.waitForTimeout(500);
    assert.equal(new URL(page.url()).search, '', 'the ?parish= is stripped from the address');
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), PARISH);
    assert.ok(await page.isHidden('#parish-sheet'), 'a parish link answers the welcome');
    await page.context().close();
  });

  it('INV-6: a first visit with nothing chosen is asked once; a deep link to a service is not', async function () {
    if (!chromium) return;
    const page = await freshPage(DESK, { welcome: true });
    await page.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#parish-sheet:not([hidden])', { timeout: 15000 });
    assert.equal((await page.textContent('#ps-eyebrow')).trim(), 'WELCOME');
    assert.ok(await page.isVisible('#ps-skip'), 'the welcome can be skipped');
    const marked = await page.$$eval('.ps-option.active', els => els.length);
    assert.equal(marked, 0, 'the welcome marks no answer before the visitor gives one');
    await page.click('#ps-skip');
    assert.ok(await page.isHidden('#parish-sheet'));
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), null, 'Skip chooses nothing');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.waitForTimeout(800);
    assert.ok(await page.isHidden('#parish-sheet'), 'asked once: not again after Skip');
    await page.context().close();

    const deep = await freshPage(DESK, { welcome: true });
    await deep.goto(`${BASE}/?date=2026-11-29&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await deep.waitForFunction(() => document.getElementById('p-body').innerHTML.trim().length > 500, { timeout: 25000 });
    await deep.waitForTimeout(500);
    assert.ok(await deep.isHidden('#parish-sheet'), 'a shared link to a service opens the service, not a question');
    await deep.context().close();
  });

  it('INV-7: Settings lists translations only; a parish shows as the current source, not an option', async function () {
    if (!chromium) return;
    const page = await freshPage(DESK, { translation: PARISH });
    await page.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.click('#settings-btn');
    await page.waitForFunction(() => document.querySelectorAll('#translation-select option').length > 1);
    const opts = await page.$$eval('#translation-select option', els => els.map(o => ({ v: o.value, t: o.textContent, d: o.disabled })));
    const parishOpts = opts.filter(o => o.v === PARISH);
    assert.equal(parishOpts.length, 1);
    assert.ok(parishOpts[0].d && /your parish/i.test(parishOpts[0].t), 'shown, disabled, as "Set by your parish"');
    assert.equal(await page.$$eval('#translation-select optgroup[label="Parishes"]', e => e.length), 0);
    await page.context().close();
  });

  it('INV-9: a parish\'s printed booklet names the parish on page 1; the booklet escapes its link', async function () {
    if (!chromium) return;
    // From the app: Print with a parish active carries the parish to /booklet.
    const page = await freshPage(DESK, { translation: PARISH });
    await page.goto(`${BASE}/?date=2026-11-29&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.getElementById('p-body').innerHTML.trim().length > 500, { timeout: 25000 });
    await page.waitForFunction(() => document.getElementById('hp-place').textContent.trim().length > 0);
    await Promise.all([page.waitForURL(/\/booklet\?/, { timeout: 15000 }), page.click('#btn-print')]);
    assert.equal(new URL(page.url()).searchParams.get('parish'), 'St. John of Damascus · Tyler, TX');
    await page.waitForFunction(() => /sheet/.test(document.getElementById('bk-sub').textContent), { timeout: 40000 });
    const first = await page.evaluate(() => {
      const p = document.querySelector('#bk-root .bk-parish');
      const t = document.querySelector('#bk-root .bk-title');
      return { parish: p && p.textContent, before: !!(p && t && (p.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING)), count: document.querySelectorAll('#bk-root .bk-parish').length };
    });
    assert.equal(first.parish, 'St. John of Damascus · Tyler, TX');
    assert.ok(first.before, 'the parish line heads the title');
    assert.equal(first.count, 1, 'page 1 only');
    await page.context().close();

    // Without a parish there is no line, and query values are text, not HTML.
    const raw = await freshPage(DESK);
    const src = encodeURIComponent('/api/service?date=2026-10-10&pronoun=tt');
    const evil = encodeURIComponent('<img src=x onerror="window.__pwned=1">');
    await raw.goto(`${BASE}/booklet?src=${src}&title=${evil}&sub=${evil}`, { waitUntil: 'domcontentloaded' });
    await raw.waitForFunction(() => /sheet/.test(document.getElementById('bk-sub').textContent), { timeout: 40000 });
    const r = await raw.evaluate(() => ({
      parishLines: document.querySelectorAll('#bk-root .bk-parish').length,
      injected: document.querySelectorAll('#bk-root .bk-title img, #bk-root .bk-subtitle img').length,
      pwned: !!window.__pwned,
      title: document.querySelector('#bk-root .bk-title').textContent,
    }));
    assert.equal(r.parishLines, 0, 'no parish, no line');
    assert.equal(r.injected, 0, 'a crafted title is not parsed as HTML');
    assert.ok(!r.pwned);
    assert.ok(r.title.includes('<img'), 'it prints as the text it is');
    await raw.context().close();
  });

  it('INV-8: parish links resolve by id or short name, and nothing else', () => {
    const listed = [PARISH];
    assert.equal(resolveParishLink(PARISH, listed), PARISH);
    assert.equal(resolveParishLink('tyler', listed), PARISH);
    assert.equal(resolveParishLink('TYLER', listed), PARISH);
    assert.equal(resolveParishLink('elsewhere', listed), null);
    assert.equal(resolveParishLink('../etc', listed), null);
    assert.equal(resolveParishLink('', listed), null);
    assert.equal(resolveParishLink('tyler', []), null, 'a short name for an unlisted parish resolves to nothing');
    for (const [short, id] of Object.entries(SHORT_LINKS)) {
      assert.match(short, /^[a-z0-9][a-z0-9-]+$/, `short name ${short}`);
      assert.match(id, /^[a-z0-9][a-z0-9-]+$/, `target ${id}`);
    }
  });
});
