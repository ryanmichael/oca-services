/**
 * Feature contract: where the texts' language and calendar come from
 * Spec: features/parish-switcher.md (INV-20, INV-22)
 *
 * The client used to send `&pronoun=tt` on every request, and the server lets
 * an explicit `pronoun=` beat a parish's own `defaultPronoun`, so no parish
 * could set its register. Now the visitor's language and calendar are UNSET
 * until they choose one, and an unset value is never sent.
 *
 * These assert the REQUEST URLS the app sends (what reaches the server), not
 * the labels on the Settings page.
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
const PORT = offsetPort(3169);
const BASE = `http://localhost:${PORT}`;
const PARISH = 'st-john-damascus-tyler';
const DESK = { viewport: { width: 1280, height: 900 } };
let serverProcess, browser;

async function waitForServer(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const r = await fetch(`${BASE}/api/days?from=2026-12-06&to=2026-12-06`);
      if (r.ok) return;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
}

/** A fresh profile seeded (first load only) with the given localStorage. */
async function freshPage(seed = {}) {
  const ctx = await browser.newContext(DESK);
  await ctx.addInitScript(s => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, seed);
  const page = await ctx.newPage();
  page.asked = [];
  page.on('request', r => { if (isTextRequest(r.url())) page.asked.push(r.url()); });
  return page;
}

/** Requests that fetch a service's texts: every /api/ route except the
 *  lists and lookups that carry no register. */
function isTextRequest(u) {
  return /\/api\/(?!days\b|translations\b|search\b|education-modules|interest\b)[a-z-]+\?/.test(u);
}
const params = u => new URL(u, BASE).searchParams;

const serviceText = page => page.waitForFunction(
  () => document.getElementById('p-body').innerHTML.trim().length > 500, { timeout: 25000 });

/** Prints the open service and returns the booklet's `src`, the request the
 *  booklet page will send. */
async function printSrc(page) {
  await Promise.all([page.waitForURL(/\/booklet\?/, { timeout: 15000 }), page.click('#btn-print')]);
  return new URL(page.url()).searchParams.get('src');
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

describe('Texts provenance', () => {
  it('INV-20: with nothing chosen, no service, Panikhida, Baptism, choir-prep or print request carries pronoun= or style=', async function () {
    if (!chromium) return;
    const page = await freshPage();
    await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    // Choir mode is not offered in the UI (CHOIR_MODE_OFFERED); its fetch is
    // still the code path a choir would use.
    await page.evaluate(() => fetchChoirPrep('2026-12-06'));
    const printed = [await printSrc(page)];

    await page.goto(`${BASE}/?svc=panikhida&names=John`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    printed.push(await printSrc(page));
    await page.goto(`${BASE}/?svc=baptism`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    printed.push(await printSrc(page));

    const all = [...page.asked, ...printed];
    for (const ep of ['liturgy', 'choir-prep', 'panikhida', 'baptism']) {
      assert.ok(page.asked.some(u => u.includes(`/api/${ep}?`)), `a /api/${ep} request was seen: ${page.asked}`);
    }
    assert.equal(printed.length, 3);
    for (const u of all) {
      assert.ok(!params(u).has('pronoun'), `no pronoun= while unchosen: ${u}`);
      assert.ok(!params(u).has('style'), `no style= while unchosen: ${u}`);
    }
    await page.context().close();
  });

  it('D1: with nothing chosen, every text request asks for the OCA\'s texts (NO_PARISH_TEXTS); the server default is untouched', async function () {
    if (!chromium) return;
    const page = await freshPage();
    const days = [];
    page.on('request', r => { if (r.url().includes('/api/days?')) days.push(r.url()); });
    await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    const src = await printSrc(page);
    const sent = [...days, ...page.asked, src];
    assert.ok(days.length && page.asked.length);
    for (const u of sent) assert.equal(params(u).get('translation'), 'oca', `the OCA's curated texts: ${u}`);
    assert.equal(await page.evaluate(() => localStorage.getItem('translation')), null, 'and nothing is saved');
    const api = await (await fetch(`${BASE}/api/translations`)).json();
    assert.equal(api.default, process.env.LITURGY_TRANSLATION || null, 'the server\'s own default is not changed');
    await page.context().close();
  });

  it('INV-20: a parish with nothing else chosen sends only its id, so its own register applies', async function () {
    if (!chromium) return;
    const page = await freshPage({ translation: PARISH });
    await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    const lit = page.asked.filter(u => u.includes('/api/liturgy?'));
    assert.ok(lit.length, 'the Liturgy was requested');
    for (const u of lit) {
      assert.equal(params(u).get('translation'), PARISH);
      assert.ok(!params(u).has('pronoun'), `the parish's defaultPronoun is not overridden: ${u}`);
    }
    await page.context().close();
  });

  it('INV-20: a chosen language and calendar are sent everywhere, print included; Calendar → Reset drops the calendar again', async function () {
    if (!chromium) return;
    const page = await freshPage({ pronoun: 'yy', style: 'old' });
    await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    const lit = page.asked.filter(u => u.includes('/api/liturgy?'));
    assert.ok(lit.length && lit.every(u => params(u).get('pronoun') === 'yy' && params(u).get('style') === 'old'),
      `the visitor's choices ride along: ${lit}`);
    await page.evaluate(() => fetchChoirPrep('2026-12-06'));
    const choir = page.asked.filter(u => u.includes('/api/choir-prep?'));
    assert.ok(choir.length && choir.every(u => params(u).get('pronoun') === 'yy' && params(u).get('style') === 'old'));
    const src = await printSrc(page);
    assert.equal(params(src).get('pronoun'), 'yy', `print sends what the reader showed: ${src}`);
    assert.equal(params(src).get('style'), 'old');

    // Back in the app, Settings → Calendar → Reset forgets the calendar.
    await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    page.asked.length = 0;
    await page.click('#settings-btn');
    const reload = page.waitForRequest(r => r.url().includes('/api/liturgy?'), { timeout: 15000 });
    await page.click('#style-reset');
    const after = (await reload).url();
    assert.ok(!params(after).has('style'), `Reset sends no style=: ${after}`);
    assert.equal(await page.evaluate(() => localStorage.getItem('style')), null);
    await page.context().close();
  });

  it('INV-20: Settings → Language → Reset forgets the chosen register; requests carry no pronoun= again', async function () {
    if (!chromium) return;
    const page = await freshPage({ translation: PARISH, pronoun: 'yy' });
    await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    assert.ok(page.asked.filter(u => u.includes('/api/liturgy?')).every(u => params(u).get('pronoun') === 'yy'));
    await page.click('#settings-btn');
    await page.waitForSelector('#pronoun-reset-wrap:not([hidden])');
    const reload = page.waitForRequest(r => r.url().includes('/api/liturgy?'), { timeout: 15000 });
    await page.click('#pronoun-reset');
    const after = (await reload).url();
    assert.ok(!params(after).has('pronoun'), `Reset sends no pronoun=: ${after}`);
    assert.equal(params(after).get('translation'), PARISH);
    assert.equal(await page.evaluate(() => localStorage.getItem('pronoun')), null);
    assert.ok(await page.isHidden('#pronoun-reset-wrap'), 'nothing left to reset');
    await page.context().close();
  });

  it('INV-20: with a parish the calendar is the parish\'s: a saved calendar is not sent', async function () {
    if (!chromium) return;
    const page = await freshPage({ translation: PARISH, style: 'old' });
    const days = [];
    page.on('request', r => { if (r.url().includes('/api/days?')) days.push(r.url()); });
    await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
    await serviceText(page);
    const sent = [...days, ...page.asked];
    assert.ok(sent.length > 1);
    for (const u of sent) assert.ok(!params(u).has('style'), `the parish's calendar, not the saved one: ${u}`);
    await page.context().close();
  });

  // ── INV-22: saved choices from the retired translations screen ─────────────
  const MIGRATIONS = [
    // saved id            → saved translation, saved style
    ['serbian',            null,    'old'],
    ['georgian',           null,    'old'],
    ['julian',             null,    'old'],
    ['antiochian',         'oca',   null],
    ['antiochian-aocana',  'oca',   null],
    ['hapgood',            'oca',   null],
    ['htm-boston',         'oca',   null],
    ['jordanville',        'rocor', null],
    [PARISH,               PARISH,  null],   // a parish is untouched
    ['rocor',              'rocor', null],   // a live id is untouched
  ];

  it('INV-22: a saved retired id becomes what it really rendered; a parish or a live id is untouched', async function () {
    if (!chromium) return;
    for (const [saved, translation, style] of MIGRATIONS) {
      const page = await freshPage({ translation: saved });
      await page.goto(`${BASE}/?date=2026-12-06&svc=liturgy`, { waitUntil: 'domcontentloaded' });
      await serviceText(page);
      const stored = await page.evaluate(() => [localStorage.getItem('translation'), localStorage.getItem('style')]);
      assert.deepEqual(stored, [translation, style], `${saved}: saved [translation, style]`);
      const lit = page.asked.filter(u => u.includes('/api/liturgy?'));
      assert.ok(lit.length, `${saved}: the Liturgy was requested`);
      for (const u of lit) {
        const q = params(u);
        if (saved !== translation) assert.notEqual(q.get('translation'), saved, `${saved}: the retired id is not sent: ${u}`);
        // Unset texts are asked for as NO_PARISH_TEXTS (D1).
        assert.equal(q.get('translation'), translation || 'oca', `${saved}: ${u}`);
        assert.equal(q.get('style'), style, `${saved}: style ${u}`);
      }
      await page.context().close();
    }
  });

  it('INV-22: an explicit calendar survives the move; a ?translation= link to a retired id still resolves, unsaved', async function () {
    if (!chromium) return;
    const kept = await freshPage({ translation: 'serbian', style: 'new' });
    await kept.goto(`${BASE}/?date=2026-12-06`, { waitUntil: 'domcontentloaded' });
    await kept.waitForSelector('.svc-row:not(.dimmed)', { timeout: 20000 });
    assert.deepEqual(await kept.evaluate(() => [localStorage.getItem('translation'), localStorage.getItem('style')]),
      [null, 'new'], 'the New Calendar they had set is what they saw, and stays');
    await kept.context().close();

    // The Antiochian demo link (projects/antiochian-liturgy) pins by URL.
    const pin = await freshPage();
    await pin.goto(`${BASE}/?date=2026-12-06&svc=liturgy&translation=antiochian`, { waitUntil: 'domcontentloaded' });
    await serviceText(pin);
    const lit = pin.asked.filter(u => u.includes('/api/liturgy?'));
    assert.ok(lit.length && lit.every(u => params(u).get('translation') === 'antiochian'), `the pin is sent as given: ${lit}`);
    assert.equal(await pin.evaluate(() => localStorage.getItem('translation')), null, 'a pin is never saved');
    await pin.context().close();
  });
});
