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
const http = require('node:http');
const { resolveParishLink, SHORT_LINKS, parishLinkPath, parishUrl } = require('../../server-lib/parishes/links');

let chromium;
try { ({ chromium } = require('playwright')); } catch (_) { chromium = null; }

const { offsetPort } = require('../_shared/port-offset.js');
const PORT = offsetPort(3151); // distinct: 3150 was the last taken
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

/** The church list as PLAN.md's contract fixes it (projects/texts-picker).
 *  Used only while the server sends no `churches` (Lane A not merged yet);
 *  once it does, the real list passes through untouched. */
const CHURCHES_STUB = [
  { id: 'oca', name: 'Orthodox Church in America', jurisdiction: 'oca', readiness: 'ready', translationId: 'oca', style: 'new',
    blurb: "The OCA's own texts. New Calendar.",
    variantsLabel: 'Sunday hymns', variants: [
      { id: 'oca', name: 'OCA', translationId: 'oca', style: 'new', blurb: "The OCA's own translation." },
      { id: 'myrrhbearers', name: 'Holy Myrrh-bearers', translationId: 'myrrhbearers', style: 'new', blurb: 'Sunday hymns from Holy Myrrh-bearers.' },
    ] },
  { id: 'rocor', name: 'ROCOR', jurisdiction: 'rocor', readiness: 'partial', translationId: 'rocor', style: 'old',
    blurb: 'Texts as Jordanville prints them. Old Calendar.', gap: 'Liturgy prayers from Jordanville; other texts OCA for now.' },
  { id: 'antiochian', name: 'Antiochian Archdiocese', jurisdiction: 'antiochian', readiness: 'coming', translationId: null, style: null },
  { id: 'goa', name: 'Greek Orthodox Archdiocese', jurisdiction: 'goa', readiness: 'coming', translationId: null, style: null },
];

/** Stubs /api/translations. `secondParish`: the welcome asks only once two
 *  or more parishes are listed, and production lists one. `churches`: 'stub'
 *  adds the contract's list when the server sends none; 'none' removes it. */
async function stubTranslations(page, { secondParish = false, churches = 'stub' } = {}) {
  await page.route('**/api/translations', async route => {
    const res = await route.fetch();
    const json = await res.json();
    if (secondParish) {
      json.translations.push({ id: 'test-second-parish', name: 'Holy Trinity, Elsewhere, TX', city: 'Elsewhere, TX',
        kind: 'parish', jurisdiction: 'oca', extends: ['oca'], listed: true });
    }
    if (churches === 'none') delete json.churches;
    else if (!Array.isArray(json.churches)) json.churches = CHURCHES_STUB;
    await route.fulfill({ response: res, json });
  });
}
const withTwoParishes = page => stubTranslations(page, { secondParish: true });

/** GET with an explicit Host header (fetch cannot set one). */
function getWithHost(pathname, host) {
  return new Promise((resolve, reject) => {
    http.get({ host: 'localhost', port: PORT, path: pathname, headers: { Host: host } }, res => {
      res.resume();
      resolve({ status: res.statusCode, location: res.headers.location });
    }).on('error', reject);
  });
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
        // The list's frame, not its content: the content scrolls (a page
        // opened at a date lands scrolled), and then starts above the header.
        const list = document.getElementById('center').getBoundingClientRect();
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
      assert.equal(await page.locator('a[href="/dashboard"]').count(), 0, 'Overview is an admin space, not linked from the app');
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
    const options = await page.$$eval('#ps-options .ps-option .ps-option-name', els => els.map(e => e.textContent));
    assert.ok(options.includes('St. John of Damascus'), `parishes listed, got ${options}`);
    await page.locator('#ps-options .ps-option', { hasText: 'St. John of Damascus' }).click();
    assert.ok(await page.isHidden('#parish-sheet'), 'a pick closes the sheet');
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), PARISH);
    assert.equal((await page.textContent('#hp-name')).trim(), 'St. John of Damascus');
    const req = page.waitForRequest(r => r.url().includes('/api/') && r.url().includes(`translation=${PARISH}`), { timeout: 15000 });
    await page.locator('.svc-row:not(.dimmed)').first().click();
    await req;
    await page.context().close();
  });

  it('INV-21: the sheet reads Parishes, then Without a parish, then Coming, top to bottom; no other way out', async function () {
    if (!chromium) return;
    for (const opts of [DESK, PHONE]) {
      const page = await freshPage(opts, { translation: PARISH });
      await stubTranslations(page);
      await page.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
      await weekReady(page);
      await page.click('#header-parish');
      await page.waitForSelector('#ps-without:not([hidden]) .ps-option');
      const r = await page.evaluate(() => {
        const box = id => document.getElementById(id).getBoundingClientRect();
        const card = document.querySelector('.ps-card');
        const rows = sel => [...document.querySelectorAll(sel)].map(e => e.dataset.church || e.dataset.parish);
        return {
          inCard: ['ps-options', 'ps-without', 'ps-coming'].every(id => card.contains(document.getElementById(id))),
          order: box('ps-options').bottom <= box('ps-without').top + 1 && box('ps-without').bottom <= box('ps-coming').top + 1,
          parishes: rows('#ps-options .ps-option'),
          without: rows('#ps-without .ps-option'),
          coming: rows('#ps-coming .ps-coming-name'),
          comingAreRows: document.querySelectorAll('#ps-coming .ps-option').length,
          active: rows('.ps-option.active'),
          more: !!document.getElementById('ps-more'),
          served: (translationsCache?.churches || []).map(c => [c.id, c.readiness]),
        };
      });
      assert.ok(r.inCard && r.order, `three sections in order, inside the sheet (${opts.viewport.width}px)`);
      assert.deepEqual(r.parishes, [PARISH]);
      assert.deepEqual(r.without, r.served.filter(([, x]) => x === 'ready' || x === 'partial').map(([id]) => id),
        'Without a parish lists the ready and partial churches, in the server\'s order');
      assert.deepEqual(r.coming, r.served.filter(([, x]) => x === 'coming').map(([id]) => id), 'Coming, in order');
      assert.equal(r.comingAreRows, 0, 'Coming churches are words, not rows');
      assert.deepEqual(r.active, [PARISH], 'only the parish in use is marked');
      assert.ok(!r.more, 'the "Other jurisdictions & translations" link is gone');
      await page.context().close();
    }
  });

  it('INV-21: choosing a Coming church saves nothing, asks for no texts, and sends exactly one interest beacon', async function () {
    if (!chromium) return;
    const page = await freshPage(DESK, { translation: PARISH });
    await stubTranslations(page);
    await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await liturgyText(page);
    const sent = [];
    page.on('request', r => { if (r.url().includes('/api/')) sent.push(r.url()); });
    await page.click('#header-parish');
    await page.waitForSelector('#ps-coming:not([hidden]) .ps-coming-name');
    const [first, second] = await page.$$eval('.ps-coming-name', els => els.map(e => e.dataset.church));
    await page.click(`.ps-coming-name[data-church="${first}"]`);
    await page.click(`.ps-coming-name[data-church="${first}"]`);   // a second tap asks nothing more
    await page.waitForSelector('#ps-capture:not([hidden])');
    await page.waitForTimeout(600);
    const beacons = sent.filter(u => u.includes('/api/interest'));
    assert.deepEqual(beacons, [`${BASE}/api/interest?church=${first}`], 'one beacon, naming the church');
    assert.deepEqual(sent.filter(u => !u.includes('/api/interest')), [], 'no texts are asked for');
    const st = await page.evaluate(() => ({
      saved: localStorage.getItem('translation'),
      open: !document.getElementById('parish-sheet').hidden,
      pressed: [...document.querySelectorAll('.ps-coming-name[aria-pressed="true"]')].map(e => e.dataset.church),
      capture: document.getElementById('ps-capture-text').textContent,
      mail: !document.getElementById('ps-write-row').hidden,
    }));
    assert.equal(st.saved, PARISH, 'the parish stays chosen');
    assert.ok(st.open, 'the sheet stays open on the capture line');
    assert.deepEqual(st.pressed, [first]);
    assert.ok(st.capture.length > 0, 'a capture line answers the pick');
    assert.ok(!st.mail, 'no inbox configured: no mailto row');
    assert.equal(await page.textContent('#hp-name'), 'St. John of Damascus', 'the header is unchanged');
    if (second) {
      await page.click(`.ps-coming-name[data-church="${second}"]`);
      await page.waitForTimeout(400);
      assert.equal(sent.filter(u => u.includes('/api/interest')).length, 2, 'another church: its own one beacon');
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), PARISH, 'closing saves nothing either');
    await page.context().close();
  });

  it('INV-21: without a church list from the server the sheet shows parishes only, and still works', async function () {
    if (!chromium) return;
    const page = await freshPage(DESK);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await stubTranslations(page, { churches: 'none' });
    await page.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.click('#header-parish');
    await page.waitForSelector('#ps-options .ps-option');
    assert.ok(await page.isHidden('#ps-without') && await page.isHidden('#ps-coming'), 'no empty sections');
    await page.click(`#ps-options .ps-option[data-parish="${PARISH}"]`);
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), PARISH);
    assert.deepEqual(errors, []);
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
    await withTwoParishes(page);   // so the welcome would otherwise show
    await page.goto(`${BASE}/p/tyler`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.waitForTimeout(500);
    assert.equal(new URL(page.url()).search, '', 'the ?parish= is stripped from the address');
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), PARISH);
    assert.ok(await page.isHidden('#parish-sheet'), 'a parish link answers the welcome');
    await page.context().close();
  });

  it('INV-6: with two or more parishes, a first visit with nothing chosen is asked once; with one, never; a deep link, never', async function () {
    if (!chromium) return;
    const solo = await freshPage(DESK, { welcome: true });
    await solo.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
    await weekReady(solo);
    await solo.waitForTimeout(800);
    assert.ok(await solo.isHidden('#parish-sheet'), 'one listed parish: no welcome (it would read as that parish\'s app)');
    await solo.context().close();

    const page = await freshPage(DESK, { welcome: true });
    await withTwoParishes(page);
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
    await withTwoParishes(deep);
    await deep.goto(`${BASE}/?date=2026-11-29&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await deep.waitForFunction(() => document.getElementById('p-body').innerHTML.trim().length > 500, { timeout: 25000 });
    await deep.waitForTimeout(500);
    assert.ok(await deep.isHidden('#parish-sheet'), 'a shared link to a service opens the service, not a question');
    await deep.context().close();
  });

  it('INV-7: Settings → Texts names church, language and calendar, each with its source; Change opens the sheet; there is no other chooser', async function () {
    if (!chromium) return;
    const read = page => page.evaluate(() => {
      const box = el => el.getBoundingClientRect();
      const groups = [...document.querySelectorAll('#view-settings .settings-group')].filter(g => box(g).height > 0);
      const rows = [...document.querySelectorAll('#texts-group .texts-row')];
      const shown = el => !!el && box(el).height > 0;
      return {
        firstGroup: groups[0]?.id,
        rows: rows.map(r => r.dataset.row),
        stacked: rows.every((r, i) => !i || box(rows[i - 1]).bottom <= box(r).top + 1),
        sources: rows.map(r => r.querySelector('.texts-src').textContent.trim()),
        church: document.getElementById('church-value').textContent,
        churchSrc: document.getElementById('church-src').textContent,
        calendarToggle: shown(document.getElementById('style-toggle')),
        calendarFixed: shown(document.getElementById('calendar-value')),
        languageToggle: shown(document.getElementById('pronoun-toggle')),
        otherChoosers: document.querySelectorAll('#view-service-text, #st-options, .seg-btn-pill, #view-settings select, #translation-change, #ps-more').length,
        translationButtons: [...document.querySelectorAll('[data-translation-id]')].length,
      };
    });

    const page = await freshPage(DESK, { translation: PARISH });
    await stubTranslations(page);
    await page.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.click('#settings-btn');
    await page.waitForFunction(() => /St\. John/.test(document.getElementById('church-value').textContent));
    const r = await read(page);
    assert.equal(r.firstGroup, 'texts-group', 'Texts heads Settings');
    assert.deepEqual(r.rows, ['church', 'language', 'calendar']);
    assert.ok(r.stacked, 'one row under another');
    assert.ok(r.sources.every(t => t.length > 0), `every row says where its value comes from: ${r.sources}`);
    assert.equal(r.church, 'St. John of Damascus, Tyler, TX');
    assert.equal(r.churchSrc, 'your parish');
    assert.ok(r.languageToggle, 'the language can be set for yourself');
    assert.ok(r.calendarFixed && !r.calendarToggle, 'with a parish the calendar is the parish\'s: shown, not offered');
    assert.equal(r.otherChoosers, 0, 'the Jurisdictions & translations screen and its pills are gone');
    assert.equal(r.translationButtons, 0, 'no translation picker anywhere');
    await page.click('#church-change');
    await page.waitForSelector('#parish-sheet:not([hidden]) #ps-options .ps-option');
    assert.ok(!(await page.evaluate(() => document.getElementById('view-settings').classList.contains('visible'))), 'Settings closes');
    await page.context().close();

    // Without a parish the calendar is the visitor's to set.
    const none = await freshPage(DESK);
    await stubTranslations(none);
    await none.goto(`${BASE}/?date=2026-11-29`, { waitUntil: 'domcontentloaded' });
    await weekReady(none);
    await none.click('#settings-btn');
    await none.waitForFunction(() => document.getElementById('church-src').textContent.length > 0);
    const n = await read(none);
    assert.ok(n.calendarToggle && !n.calendarFixed, 'no parish: New / Old offered');
    assert.notEqual(n.churchSrc, 'your parish');
    assert.ok(n.sources.every(t => t.length > 0));
    await none.context().close();
  });

  it('INV-10: a parish link previews as the parish; og:url is the short link', async function () {
    const html = await (await fetch(`${BASE}/?parish=${PARISH}`)).text();
    const og = name => (html.match(new RegExp(`<meta property="og:${name}" content="([^"]*)"`)) || [])[1];
    assert.equal(og('title'), 'St. John of Damascus, Tyler, TX · Gladsome Light');
    assert.ok(og('url').endsWith('/p/tyler'), `og:url ${og('url')}`);
    const plain = await (await fetch(`${BASE}/?parish=no-such-parish`)).text();
    assert.match(plain, /<meta property="og:title" content="Gladsome Light"/, 'an unlisted id previews as the site');
  });

  it('INV-11: the retired production Railway host redirects to gladsomelight.org; staging and /healthz do not', async function () {
    const prodHost = 'oca-services-production.up.railway.app';
    const r = await getWithHost('/p/tyler?x=1', prodHost);
    assert.equal(r.status, 301);
    assert.equal(r.location, 'https://gladsomelight.org/p/tyler?x=1', 'path and query kept');
    assert.equal((await getWithHost('/healthz', prodHost)).status, 200, 'monitors still reach /healthz');
    const staging = await getWithHost('/healthz', 'oca-services-staging.up.railway.app');
    assert.equal(staging.status, 200);
    const stagingHome = await getWithHost('/', 'oca-services-staging.up.railway.app');
    assert.equal(stagingHome.status, 200, 'staging is not redirected');
  });

  it('INV-12: on a phone the reader footer names the parish beside the service; Print stays full width', async function () {
    if (!chromium) return;
    for (const translation of [PARISH, null]) {
      const page = await freshPage(PHONE, { translation });
      await page.goto(`${BASE}/?date=2026-11-29&svc=liturgy`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('p-body').innerHTML.trim().length > 500, { timeout: 25000 });
      await page.waitForTimeout(400);
      const f = await page.evaluate(() => {
        const what = document.querySelector('.panel-foot .pf-what');
        const parish = document.getElementById('pf-parish');
        const btn = document.getElementById('btn-print').getBoundingClientRect();
        const pr = parish.getBoundingClientRect();
        return { shown: getComputedStyle(what).display !== 'none' && pr.width > 0, text: parish.textContent,
          above: pr.bottom <= btn.top, w: btn.width, vw: window.innerWidth };
      });
      if (translation) {
        assert.ok(f.shown && f.above, 'the parish line sits above Print in the footer');
        assert.equal(f.text, 'St. John of Damascus');
      } else {
        assert.ok(!f.shown, 'no parish, no line');
      }
      assert.ok(f.w >= f.vw * 0.8, `Print stays full width (${f.w}/${f.vw})`);
      await page.context().close();
    }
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

  it('INV-13: the parish link is served as a QR code that encodes the production address', async function () {
    const qrcode = require('qrcode-generator');
    const expected = (() => {
      const q = qrcode(0, 'M');
      q.addData('https://gladsomelight.org/p/tyler');
      q.make();
      return q.createSvgTag({ cellSize: 8, margin: 4, scalable: true, title: 'Gladsome Light: https://gladsomelight.org/p/tyler' });
    })();
    // Served from localhost, it still encodes gladsomelight.org: it gets printed.
    const r = await fetch(`${BASE}/p/tyler/qr.svg`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'image/svg+xml');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    const svg = await r.text();
    assert.equal(svg, expected, 'the QR encodes https://gladsomelight.org/p/tyler');
    assert.doesNotMatch(svg, /<script/i);
    const byId = await (await fetch(`${BASE}/p/${PARISH}/qr.svg`)).text();
    assert.equal(byId, expected, 'the id link encodes the short link too');

    const gif = await fetch(`${BASE}/p/tyler/qr.gif`);
    assert.equal(gif.status, 200);
    assert.equal(gif.headers.get('content-type'), 'image/gif');
    assert.equal(Buffer.from(await gif.arrayBuffer()).subarray(0, 4).toString(), 'GIF8');

    assert.equal((await fetch(`${BASE}/p/no-such-parish/qr.svg`)).status, 404);
    assert.equal((await fetch(`${BASE}/p/tyler/qr.png`, { redirect: 'manual' })).headers.get('location'), '/',
      'an unknown sub-path is not a QR; it falls back like any bad link');
  });

  // ── Shared service links carry the parish (2026-11-29) ─────────────────────
  // A parishioner copying a service from the address bar used to send
  // /?date=…&svc=… alone, and a recipient who had never chosen St. John's got
  // the default OCA texts. The link now carries &parish=<id>.

  const SHARED = `/?date=2026-12-06&svc=liturgy&parish=${PARISH}`;
  const searchOf = page => new URL(page.url()).searchParams;
  // The requests that fetch texts: the week list and the service itself.
  const textRequest = u => /\/api\/(days|liturgy|service)\b/.test(u);
  const liturgyText = page => page.waitForFunction(
    () => document.getElementById('p-body').innerHTML.trim().length > 500, { timeout: 25000 });

  it('INV-14: while a parish is active the address bar carries it, on services, days, Back and Panikhida; without one it never does', async function () {
    if (!chromium) return;
    const page = await freshPage(DESK, { translation: PARISH });
    await stubTranslations(page);
    await page.goto(`${BASE}/?date=2026-12-06`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.waitForFunction(p => new URLSearchParams(location.search).get('parish') === p, PARISH, { timeout: 10000 });
    await page.click('.svc-row[data-date="2026-12-06"][data-svc="liturgy"]');
    await liturgyText(page);
    assert.equal(new URL(page.url()).search, `?date=2026-12-06&svc=liturgy&parish=${PARISH}`,
      'the URL a parishioner copies names the parish');
    await page.goBack();
    await page.waitForFunction(() => !document.getElementById('panel').classList.contains('open'));
    assert.equal(searchOf(page).get('parish'), PARISH, 'Back to the week keeps it');

    // Leaving the parish (a church without one) drops it from the address at once.
    await page.click('#header-parish');
    await page.locator('#ps-without .ps-option').first().click();
    await page.waitForFunction(() => !new URLSearchParams(location.search).has('parish'), null, { timeout: 5000 });
    assert.equal(searchOf(page).get('date'), '2026-12-06', 'only the parish is dropped');
    await page.context().close();

    const pk = await freshPage(DESK, { translation: PARISH });
    await pk.goto(`${BASE}/?svc=panikhida&names=John`, { waitUntil: 'domcontentloaded' });
    await pk.waitForFunction(p => new URLSearchParams(location.search).get('parish') === p, PARISH, { timeout: 15000 });
    assert.equal(searchOf(pk).get('names'), 'John', 'a Panikhida keeps its names beside the parish');
    await pk.context().close();

    const none = await freshPage(DESK);
    await none.goto(`${BASE}/?date=2026-12-06`, { waitUntil: 'domcontentloaded' });
    await weekReady(none);
    await none.click('.svc-row[data-date="2026-12-06"][data-svc="liturgy"]');
    await liturgyText(none);
    await none.waitForTimeout(500);
    assert.equal(new URL(none.url()).search, '?date=2026-12-06&svc=liturgy', 'no parish, no parameter');
    await none.context().close();
  });

  it('INV-15: someone who never chose a parish opens a shared service link in that parish, and it becomes their choice', async function () {
    if (!chromium) return;
    const page = await freshPage(DESK);
    const asked = [];
    page.on('request', r => { if (textRequest(r.url())) asked.push(r.url()); });
    await page.goto(`${BASE}${SHARED}`, { waitUntil: 'domcontentloaded' });
    await liturgyText(page);
    await page.waitForFunction(() => document.getElementById('hp-name').textContent.trim() === 'St. John of Damascus');
    assert.ok(asked.length && asked.every(u => u.includes(`translation=${PARISH}`)), `the service is asked for in the parish: ${asked}`);
    assert.match(await page.textContent('#p-body'), /Bishop Gerasim/, 'the parish\'s texts: its own bishop in the litanies');
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), PARISH, 'saved as their parish');
    assert.equal(new URL(page.url()).search, SHARED.slice(1), 'the address still names the parish, so it can be passed on');
    assert.ok(await page.isHidden('#parish-sheet'), 'the service comes first: no welcome');
    await page.context().close();
  });

  it('INV-16: someone who chose another parish sees the shared parish for that visit; their own choice is untouched', async function () {
    if (!chromium) return;
    const OTHER = 'test-second-parish';
    const page = await freshPage(DESK, { translation: OTHER });
    await withTwoParishes(page);
    const asked = [];
    page.on('request', r => { if (textRequest(r.url())) asked.push(r.url()); });
    for (const step of ['open', 'reload']) {
      if (step === 'open') await page.goto(`${BASE}${SHARED}`, { waitUntil: 'domcontentloaded' });
      else await page.reload({ waitUntil: 'domcontentloaded' });
      await liturgyText(page);
      await page.waitForFunction(() => document.getElementById('hp-name').textContent.trim() === 'St. John of Damascus', null, { timeout: 10000 });
      assert.ok(asked.length && asked.every(u => u.includes(`translation=${PARISH}`)), `${step}: the shared parish's texts: ${asked}`);
      assert.match(await page.textContent('#p-body'), /Bishop Gerasim/, `${step}: its bishop`);
      assert.equal(await page.evaluate(() => localStorage.getItem('translation')), OTHER, `${step}: their saved parish is unchanged`);
      assert.equal(searchOf(page).get('parish'), PARISH, `${step}: the address keeps the shared parish`);
      asked.length = 0;
    }
    // Back on the plain site they are in their own parish again.
    await page.goto(`${BASE}/?date=2026-12-06`, { waitUntil: 'domcontentloaded' });
    await weekReady(page);
    await page.waitForFunction(() => document.getElementById('hp-name').textContent.trim() === 'Holy Trinity', null, { timeout: 10000 });
    await page.context().close();
  });

  it('INV-17: a shared service link previews as the service, the day and the parish', async function () {
    const html = await (await fetch(`${BASE}${SHARED}`)).text();
    const og = name => (html.match(new RegExp(`<meta property="og:${name}" content="([^"]*)"`)) || [])[1];
    assert.equal(og('title'), 'Divine Liturgy · Sunday, December 6, 2026 · St. John of Damascus');
    assert.ok(og('url').endsWith(`/?date=2026-12-06&amp;svc=liturgy&amp;parish=${PARISH}`), `og:url keeps the parish: ${og('url')}`);
    assert.match(og('description'), /as prayed at St\. John of Damascus, Tyler, TX/);
    const day = await (await fetch(`${BASE}/?date=2026-12-06&parish=${PARISH}`)).text();
    assert.match(day, /<meta property="og:title" content="Services for Sunday, December 6, 2026 · St\. John of Damascus"/);
    const unlisted = await (await fetch(`${BASE}/?date=2026-12-06&svc=liturgy&parish=no-such-parish`)).text();
    assert.match(unlisted, /<meta property="og:title" content="Divine Liturgy · Sunday, December 6, 2026"/, 'an unlisted id adds nothing');
    assert.doesNotMatch(unlisted, /no-such-parish/, 'and never reaches a tag');
  });

  it('INV-18: the reader\'s Share, in the head\'s action row, shares the address with its parish: the share sheet, else a copy', async function () {
    if (!chromium) return;
    for (const opts of [DESK, PHONE]) {
      const page = await freshPage(opts, { translation: PARISH });
      await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
      await liturgyText(page);
      await page.waitForFunction(p => new URLSearchParams(location.search).get('parish') === p, PARISH, { timeout: 10000 });
      // Its neighbour on the right: Print at a desk (no × there since
      // 2026-11-30), the × on a phone (Print is in the footer there).
      const pos = await page.evaluate(() => {
        const s = document.getElementById('btn-share');
        const phone = matchMedia('(max-width: 640px)').matches;
        const c = document.getElementById(phone ? 'btn-close' : 'btn-print');
        const sr = s.getBoundingClientRect(), cr = c.getBoundingClientRect();
        return { inHead: !!s.closest('.panel-head') && !!c.closest('.panel-head'), w: sr.width, h: sr.height,
          level: Math.abs((sr.top + sr.bottom) / 2 - (cr.top + cr.bottom) / 2), leftOf: sr.right <= cr.left + 1,
          name: s.getAttribute('aria-label'), neighbour: c.id };
      });
      assert.ok(pos.inHead && pos.leftOf && pos.level < 2, `in the head, level with and left of #${pos.neighbour} (${opts.viewport.width}px)`);
      assert.ok(pos.w >= 44 && pos.h >= 44, 'a 44px target');
      assert.equal(pos.name, 'Share this service');

      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__shared = d; } });
      });
      await page.click('#btn-share');
      const shared = await page.waitForFunction(() => window.__shared).then(h => h.jsonValue());
      assert.equal(shared.url, `${BASE}/?date=2026-12-06&svc=liturgy&parish=${PARISH}`, 'the share sheet gets the parish link');
      assert.equal(shared.title, 'Divine Liturgy · Sunday, December 6, 2026 · St. John of Damascus');

      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'clipboard', { configurable: true,
          value: { writeText: async t => { window.__copied = t; } } });
      });
      await page.click('#btn-share');
      await page.waitForFunction(() => document.getElementById('share-status').textContent === 'Link copied');
      assert.equal(await page.evaluate(() => window.__copied), shared.url, 'no share sheet: the same link is copied');
      await page.context().close();
    }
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
    assert.equal(parishLinkPath(PARISH), '/p/tyler', 'the link handed out is the short one');
    assert.equal(parishLinkPath('some-parish'), '/p/some-parish', 'no short name: the id');
    assert.equal(parishUrl(PARISH), 'https://gladsomelight.org/p/tyler', 'the printed link is always production');
    for (const [short, id] of Object.entries(SHORT_LINKS)) {
      assert.match(short, /^[a-z0-9][a-z0-9-]+$/, `short name ${short}`);
      assert.match(id, /^[a-z0-9][a-z0-9-]+$/, `target ${id}`);
    }
  });
});
