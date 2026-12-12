/**
 * Feature contract: the booklet's Text size switch
 * Spec: features/booklet-print.md, "Text size"
 *
 * Standard / Large / Larger enlarges ONLY the pew's own text, the body-size
 * blocks not said by the clergy or the Reader, by x1.2 / x1.4. Readings,
 * petitions, cues, clergy exclamations, the Reader's parts, verses, labels
 * and headings keep their size.
 *
 * The targets are chosen from the service DATA (speaker, type, density), and
 * found on the laid-out pages by their TEXT, never by the `.pew` class: an
 * assertion keyed on the class would pass whatever the renderer marked.
 * Sizes are read from the imposed sheets (#bk-sheets), which is what prints.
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
const PORT = offsetPort(3163); // distinct: see sibling contract tests for the port ledger
const BASE = `http://localhost:${PORT}`;
const SRC = '/api/service?date=2026-12-12&translation=st-john-damascus-tyler&pronoun=tt';
const LIT = '/api/liturgy?date=2026-12-13&translation=st-john-damascus-tyler&pronoun=tt';
let serverProcess, browser, blocks, litBlocks;

async function waitForServer(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const r = await fetch(`${BASE}/api/days?from=2026-10-10&to=2026-10-10`);
      if (r.ok) return;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('server did not start');
}

const DESK  = { viewport: { width: 1280, height: 900 } };
const PHONE = { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true };

async function openBooklet(page, query = '', src = SRC) {
  await page.goto(`${BASE}/booklet?src=${encodeURIComponent(src)}&title=T&sub=s${query}`,
    { waitUntil: 'domcontentloaded' });
  await waitBuilt(page);
}

/** Built and idle: the Print button is re-enabled at the end of build(). */
async function waitBuilt(page) {
  await page.waitForFunction(() => {
    const b = document.getElementById('btn-print');
    return /sheet/.test(document.getElementById('bk-sub').textContent) && b && !b.disabled;
  }, null, { timeout: 60000 });
}

async function pickSize(page, size) {
  await page.click(`[data-size="${size}"]`);
  await waitBuilt(page);
}

const norm = (t) => String(t).replace(/\s+/g, ' ').trim();

/** A target: the opening of a block's text, unique enough that every element
 *  on the sheets starting with it belongs to blocks of ONE kind. */
function target(name, pred, from = blocks) {
  const hits = from.filter(b => b.text && pred(b));
  assert.ok(hits.length, `${name}: no such block in the service`);
  for (const b of hits) {
    const prefix = norm(b.text).slice(0, 24);
    const same = from.filter(x => x.text && norm(x.text).startsWith(prefix));
    if (same.every(pred)) return { name, prefix };
  }
  assert.fail(`${name}: every candidate shares its opening with another kind of block`);
}

/** Font size in pt of every element on the sheets whose own text (speaker
 *  label excluded) starts with each target's prefix. */
async function sizesOf(page, targets) {
  return page.evaluate((targets) => {
    const norm = (t) => String(t).replace(/\s+/g, ' ').trim();
    const els = [...document.querySelectorAll('#bk-sheets .bk-half[data-page] > *')];
    const own = (el) => {
      const c = el.cloneNode(true);
      c.querySelectorAll('.spk').forEach(s => s.remove());
      return norm(c.textContent);
    };
    const out = {};
    for (const t of targets) {
      const m = els.filter(el => own(el).startsWith(t.prefix));
      out[t.name] = m.map(el => +(parseFloat(getComputedStyle(el).fontSize) * 72 / 96).toFixed(2));
    }
    return out;
  }, targets);
}

/** Font size (pt) of the element laid out right after the one whose text
 *  starts with `anchor`. For a block whose text is not unique, like the
 *  Reader's "Amen." (the choir sings full-size "Amen."s too). */
async function sizeAfter(page, anchor) {
  return page.evaluate((anchor) => {
    const norm = (t) => String(t).replace(/\s+/g, ' ').trim();
    const els = [...document.querySelectorAll('#bk-sheets .bk-half[data-page] > *')];
    const i = els.findIndex(el => norm(el.textContent).replace(/^Priest /, '').startsWith(anchor));
    const next = els[i + 1];
    return i < 0 || !next ? null
      : { text: norm(next.textContent), pt: +(parseFloat(getComputedStyle(next).fontSize) * 72 / 96).toFixed(2) };
  }, anchor);
}

/** Font sizes (pt) of navigation text that never scales. */
async function chromeSizes(page) {
  return page.evaluate(() => {
    const pt = (sel) => {
      const el = document.querySelector('#bk-sheets ' + sel);
      return el ? +(parseFloat(getComputedStyle(el).fontSize) * 72 / 96).toFixed(2) : null;
    };
    return { spk: pt('.spk'), label: pt('.stich-label'), head: pt('.svc-head'), verse: pt('.verse') };
  });
}

before(async () => {
  if (!chromium) return;
  serverProcess = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..', '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  await waitForServer();
  const data = await (await fetch(BASE + SRC)).json();
  assert.equal(data.serviceType, 'greatVespers', 'the source must be the Saturday Great Vespers');
  blocks = data.blocks;
  const lit = await (await fetch(BASE + LIT)).json();
  assert.equal(lit.serviceType, 'liturgy', 'the second source must be the Divine Liturgy');
  litBlocks = lit.blocks;
  browser = await chromium.launch();
});

after(async () => {
  if (browser) await browser.close();
  if (serverProcess) serverProcess.kill();
});

const CLERGY = ['priest', 'deacon'];

/** Pick a size and assert each target grew by k (or stayed at 15pt when k = 1). */
async function assertScaled(page, targets, k, size) {
  const now = await sizesOf(page, targets);
  for (const t of targets) {
    assert.ok(now[t.name].length, `${t.name} found on the sheets`);
    for (const v of now[t.name]) {
      assert.ok(Math.abs(v - 15 * k) < 0.05, `${t.name} at ${size}: ${v}pt, expected ${15 * k}pt`);
    }
  }
}

describe('Booklet text size', () => {
  it('TS-1: Large and Larger enlarge what the people sing and say, by x1.2 and x1.4', async function () {
    if (!chromium) return;
    const grows = [
      target('choir hymn', b => b.speaker === 'choir' && b.type === 'hymn' && !b.density),
      target('choir response', b => b.speaker === 'choir' && b.type === 'response' && !b.density),
      // No speaker: the Glory / Now and ever the choir sings at Lord, I Call.
      target('sung doxology', b => !b.speaker && b.type === 'doxology'),
    ];
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const base = await sizesOf(page, grows);
    for (const [size, k] of [['large', 1.2], ['larger', 1.4]]) {
      await pickSize(page, size);
      const now = await sizesOf(page, grows);
      for (const t of grows) {
        assert.ok(base[t.name].length && now[t.name].length, `${t.name} found on the sheets`);
        assert.deepEqual(base[t.name], base[t.name].map(() => 15), `${t.name} is 15pt at Standard`);
        for (const v of now[t.name]) {
          assert.ok(Math.abs(v - 15 * k) < 0.05, `${t.name} at ${size}: ${v}pt, expected ${15 * k}pt`);
        }
      }
    }
    await page.close();
  });

  it('TS-1b: in the Liturgy, what ALL say grows; the Reader\'s announcement does not', async function () {
    if (!chromium) return;
    const grows = [
      target('Creed', b => b.speaker === 'all' && /^I believe in one God/.test(b.text), litBlocks),
      target('pre-Communion prayer', b => b.speaker === 'all' && /^I believe, O Lord/.test(b.text), litBlocks),
    ];
    const stays = [
      target('Epistle announcement', b => b.speaker === 'reader' && /^The reading from/.test(b.text), litBlocks),
    ];
    const page = await browser.newPage(DESK);
    await openBooklet(page, '', LIT);
    await assertScaled(page, [...grows, ...stays], 1, 'standard');
    await pickSize(page, 'larger');
    await assertScaled(page, grows, 1.4, 'larger');
    await assertScaled(page, stays, 1, 'larger');
    await page.close();
  });

  it('TS-2: clergy parts, the Reader\'s parts, readings, petitions, cues and navigation keep their size', async function () {
    if (!chromium) return;
    const stays = [
      target('priest exclamation', b => b.speaker === 'priest' && b.type === 'prayer' && !b.density),
      target('deacon petition', b => b.speaker === 'deacon' && b.density === 'compact'),
      target('reader psalmody', b => b.speaker === 'reader' && b.density === 'compact'),
      target('cue', b => b.density === 'cue' && b.text.length > 15),
      // The Reader's parts at body size: caught enlarged on staging (the
      // opening "Amen."), so they are named here, not left to the rule.
      target('Reader: Our Father', b => /^Our Father/.test(b.text) && b.speaker === 'reader'),
      target('Reader: Vouchsafe', b => /^Vouchsafe/.test(b.text) && b.speaker === 'reader'),
    ];
    assert.ok(blocks.some(b => CLERGY.includes(b.speaker)), 'the service has clergy parts');
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const base = await sizesOf(page, stays);
    const baseChrome = await chromeSizes(page);
    for (const t of stays) assert.ok(base[t.name].length, `${t.name} found on the sheets`);
    // The case caught on staging: the Reader's "Amen." after the opening blessing.
    const amen = () => sizeAfter(page, 'Blessed is our God always');
    assert.deepEqual(await amen(), { text: 'Reader Amen.', pt: 15 });
    for (const size of ['large', 'larger']) {
      await pickSize(page, size);
      assert.deepEqual(await amen(), { text: 'Reader Amen.', pt: 15 }, `the Reader's Amen at ${size}`);
      assert.deepEqual(await sizesOf(page, stays), base, `text sizes unchanged at ${size}`);
      assert.deepEqual(await chromeSizes(page), baseChrome, `labels and headings unchanged at ${size}`);
    }
    await page.close();
  });

  it('TS-3: at Standard the marker changes nothing — every size is what it was', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const diff = await page.evaluate(() => {
      const els = [...document.querySelectorAll('#bk-sheets .pew')];
      const before = els.map(el => getComputedStyle(el).fontSize + '/' + getComputedStyle(el).lineHeight);
      els.forEach(el => el.classList.remove('pew'));
      const after = els.map(el => getComputedStyle(el).fontSize + '/' + getComputedStyle(el).lineHeight);
      return { n: els.length, changed: before.filter((v, i) => v !== after[i]).length };
    });
    assert.ok(diff.n > 20, `expected many pew blocks, found ${diff.n}`);
    assert.equal(diff.changed, 0, 'a .pew block at Standard must render exactly as it did unmarked');
    await page.close();
  });

  it('TS-4: a larger size is laid out again, and the Print button counts the new sheets', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const read = () => page.evaluate(() => ({
      pages: document.querySelectorAll('#bk-sheets .bk-half[data-page]').length,
      spreads: document.querySelectorAll('#bk-sheets .bk-spread').length,
      label: document.getElementById('btn-print-count').textContent,
    }));
    const std = await read();
    await pickSize(page, 'large');
    const lg = await read();
    await pickSize(page, 'larger');
    const xl = await read();
    assert.ok(std.pages < lg.pages && lg.pages < xl.pages,
      `pages should grow with the type: ${std.pages} / ${lg.pages} / ${xl.pages}`);
    for (const r of [std, lg, xl]) {
      const sheets = r.spreads / 2; // duplex at a desk: two spreads to a sheet
      assert.match(r.label, new RegExp(`\\b${sheets} sheets?\\b`), `button names ${sheets} sheets: "${r.label}"`);
    }
    await page.close();
  });

  it('TS-5: a phone and a desk paginate a Larger booklet the same (INV-16)', async function () {
    if (!chromium) return;
    const count = async (opts) => {
      const page = await browser.newPage(opts);
      await openBooklet(page, '&size=larger');
      const n = await page.evaluate(() => document.querySelectorAll('#bk-sheets .bk-half[data-page]').length);
      await page.close();
      return n;
    };
    const phone = await count(PHONE);
    const desk = await count(DESK);
    const wide = await count({ viewport: { width: 1440, height: 900 } });
    assert.deepEqual([phone, wide], [desk, desk], 'same page count at 390 / 1280 / 1440');
  });

  it('TS-6: the size is remembered on this device; ?size= opens one without saving it', async function () {
    if (!chromium) return;
    const ctx = await browser.newContext(DESK);
    const page = await ctx.newPage();
    await openBooklet(page);
    const state = () => page.evaluate(() => ({
      checked: document.querySelector('[data-size][aria-checked="true"]').getAttribute('data-size'),
      stored: localStorage.getItem('booklet-textSize'),
    }));
    assert.deepEqual(await state(), { checked: 'standard', stored: null });
    await pickSize(page, 'large');
    await openBooklet(page);
    assert.deepEqual(await state(), { checked: 'large', stored: 'large' }, 'Large survives a reload');
    await openBooklet(page, '&size=larger');
    assert.deepEqual(await state(), { checked: 'larger', stored: 'large' }, '?size= is not saved');
    await ctx.close();
  });

  it('TS-7: the switch is a Booklet control; Full pages hides it', async function () {
    if (!chromium) return;
    const page = await browser.newPage(DESK);
    await openBooklet(page);
    const visible = () => page.locator('[data-size="large"]').isVisible();
    assert.equal(await visible(), true);
    await page.click('[data-format="full"]');
    assert.equal(await visible(), false);
    await page.close();
  });
});
