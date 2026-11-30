// Mock the phone print-screen fixes (P1–P5 + the error state) ON the real
// /booklet page — real service, real paginator, real CSS — by injecting the
// proposed CSS and markup, then screenshot each state. Nothing here ships.
//
//   node front-end/mockups/booklet-print-phone/mock.js
//
// Writes PNGs next to this file plus metrics.json (pinned-bar heights).
const path = require('path');
const fs = require('fs');
const ROOT = '/Users/ryanmurphy/claude-code/oca-services';
const { chromium } = require(path.join(ROOT, 'node_modules/playwright'));
const { spawn } = require('child_process');

const PORT = 3117;
const BASE = `http://localhost:${PORT}`;
const OUT = __dirname;
const SUB = 'Friday, December 4, 2026 · Tone 1 | Venerable John of Damascus';
const URL = `${BASE}/booklet?` + new URLSearchParams({
  src: '/api/liturgy?date=2026-12-04&pronoun=tt&translation=st-john-tyler',
  title: 'Divine Liturgy', sub: SUB, parish: 'St. John of Damascus · Tyler, TX',
});
const BAD_URL = `${BASE}/booklet?` + new URLSearchParams({
  src: '/api/liturgy?date=2026-13-40&pronoun=tt', title: 'Divine Liturgy', sub: SUB,
});

// iOS Safari UA so OcaBooklet.isIOS() is true, as on a real iPhone.
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const SE    = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA };

const ICON_PRINT = `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M6 7.5V3h8v4.5" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 13H4.2A1.2 1.2 0 0 1 3 11.8V8.7A1.2 1.2 0 0 1 4.2 7.5h11.6A1.2 1.2 0 0 1 17 8.7v3.1a1.2 1.2 0 0 1-1.2 1.2H14" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><rect x="6" y="11.5" width="8" height="5.5" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
// A landscape sheet, so "Landscape" has a picture next to it like the iOS option does.
const ICON_LAND = `<svg class="px-glyph" width="20" height="15" viewBox="0 0 20 15" aria-hidden="true"><rect x="1" y="1" width="18" height="13" fill="none" stroke="currentColor" stroke-width="1.5"/><line x1="10" y1="3" x2="10" y2="12" stroke="currentColor" stroke-width="1" stroke-dasharray="1.5 1.5"/></svg>`;

// ── The proposed CSS (what would go into booklet.html) ──────────────────────
const CSS = `
  /* P5: every text-link control gets a 44px tap target without changing its look. */
  .bk-textlink { min-height: 44px; display: inline-flex; align-items: center; }

  /* P3: the printer line, with a hint until the setup has been answered. */
  .px-printer { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 16px; line-height: 1.4; }
  .px-unset { font-size: 14px; font-style: italic; color: var(--ink-2); margin: -10px 0 0; }

  /* P4: a rubric focus ring on the dialog's answers; focus starts on the heading. */
  .bk-choice:focus-visible { outline: 2px solid var(--rubric); outline-offset: 2px; }
  .bk-dialog h2:focus { outline: none; }

  /* P1 + P2: the pinned bar holds ONE step: what to do on the next screen, then the button. */
  @media screen and (max-width: 767px) {
    .px-bar {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
      background: var(--surface); border-top: 1px solid var(--rule);
      padding: 8px 16px calc(12px + env(safe-area-inset-bottom));
      display: flex; flex-direction: column; gap: 8px;
      font-family: 'EB Garamond', serif;
    }
    .px-steprow { display: flex; justify-content: space-between; align-items: center; min-height: 28px; }
    .px-step { font-family: 'Cinzel', serif; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--rubric); }
    .px-steprow .bk-textlink { font-size: 15px; min-height: 36px; }
    .px-do { margin: 0; font-size: 16px; line-height: 1.35; color: var(--text); }
    .px-next { margin: 0; font-size: 16px; line-height: 1.35; color: var(--text); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .px-next .px-k { font-family: 'Cinzel', serif; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-2); }
    .px-next b { font-weight: 500; display: inline-flex; align-items: center; gap: 6px; }
    .px-glyph { color: var(--rubric); }
    .px-bar .bk-print { width: 100%; }
  }

  /* Error state: say it at the top, where the eye is, not under an empty grey field. */
  .px-error { margin: 0; font-size: 16px; line-height: 1.4; color: var(--rubric); }
`;

function nextScreen(duplex) {
  return `<p class="px-next"><span class="px-k">Next screen</span>
    <b>${ICON_LAND} Landscape</b>${duplex ? '<span aria-hidden="true">&middot;</span><b>Double-sided on</b>' : ''}</p>`;
}

function bar(state, sheets) {
  const n = `<small>&middot; ${sheets} sheets</small>`;
  if (state === 'duplex') return `<div class="px-bar">
      ${nextScreen(true)}
      <button class="bk-print">${ICON_PRINT}<span>Print</span>${n}</button>
    </div>`;
  if (state === 'fronts') return `<div class="px-bar">
      <div class="px-steprow"><span class="px-step">Step 1 of 2 &middot; Fronts</span></div>
      ${nextScreen(false)}
      <button class="bk-print">${ICON_PRINT}<span>Print fronts</span>${n}</button>
    </div>`;
  // backs
  return `<div class="px-bar">
      <div class="px-steprow"><span class="px-step">Step 2 of 2 &middot; Backs</span>
        <button type="button" class="bk-textlink">Print fronts again</button></div>
      <p class="px-do">Put the printed stack back in the tray, face-down.</p>
      ${nextScreen(false)}
      <button class="bk-print">${ICON_PRINT}<span>Print backs</span>${n}</button>
    </div>`;
}

/** Swap the real pinned bar for the proposed one, and the printer line for P3's. */
async function propose(page, { state, setUp }) {
  return page.evaluate(({ css, html, setUp, duplex }) => {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const actions = document.querySelector('.bk-actions');
    actions.style.display = 'none';
    actions.insertAdjacentHTML('afterend', html);
    // P3 printer line.
    const line = document.querySelector('.bk-printer-line');
    line.className = 'px-printer';
    line.innerHTML = `<span>${duplex ? 'Prints both sides' : 'One side at a time'}</span>
      <span aria-hidden="true">&middot;</span>
      <button type="button" class="bk-textlink">${setUp ? 'Change' : 'Set up'}</button>`;
    if (!setUp) line.insertAdjacentHTML('afterend', '<p class="px-unset">Not set up yet. Takes one test sheet.</p>');
    // The page pads its bottom for the OLD bar; pad for the new one.
    const bar = document.querySelector('.px-bar');
    document.body.style.paddingBottom = (bar.offsetHeight + 12) + 'px';
    window.scrollTo(0, 0);
    return Math.round(bar.getBoundingClientRect().height);
  }, { css: CSS, html: bar(state, 10), setUp, duplex: state === 'duplex' });
}

async function open(browser, ctxOpts, { duplex } = {}) {
  const ctx = await browser.newContext(ctxOpts);
  if (duplex !== undefined) {
    await ctx.addInitScript(d => {
      try { localStorage.setItem('booklet-duplex', JSON.stringify(d)); } catch (e) {}
    }, duplex);
  }
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /sheet/.test(document.getElementById('btn-print-count').textContent || ''), null, { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}

function barHeight(page) {
  return page.evaluate(() => {
    const a = document.querySelector('.px-bar') || document.querySelector('.bk-actions');
    return { bar: Math.round(a.getBoundingClientRect().height), vh: innerHeight };
  });
}

(async () => {
  const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/healthz`)).ok) break; } catch (_) {} await new Promise(r => setTimeout(r, 300)); }
  const browser = await chromium.launch();
  const metrics = {};
  const shot = async (page, name) => {
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    metrics[name] = await barHeight(page);
  };
  try {
    let o;
    // ── Now ──
    o = await open(browser, SE);                       await shot(o.page, 'now-one-sided-se'); await o.ctx.close();
    o = await open(browser, PHONE, { duplex: true });  await shot(o.page, 'now-two-sided-390'); await o.ctx.close();
    o = await open(browser, SE);
    await o.page.evaluate(() => document.getElementById('btn-printer').click());
    await o.page.waitForTimeout(200);
    await shot(o.page, 'now-dialog-se'); await o.ctx.close();

    // ── Proposed ──
    o = await open(browser, SE);                       await propose(o.page, { state: 'fronts', setUp: false });
    await shot(o.page, 'new-step1-se'); await o.ctx.close();
    o = await open(browser, SE);                       await propose(o.page, { state: 'backs', setUp: false });
    await shot(o.page, 'new-step2-se'); await o.ctx.close();
    o = await open(browser, PHONE, { duplex: true });  await propose(o.page, { state: 'duplex', setUp: true });
    await shot(o.page, 'new-two-sided-390'); await o.ctx.close();

    o = await open(browser, SE);
    // Open the real dialog first: propose() replaces the button that opens it.
    await o.page.evaluate(() => document.getElementById('btn-printer').click());
    await propose(o.page, { state: 'fronts', setUp: false });
    await o.page.evaluate(() => {
      const h = document.querySelector('#dlg-printer h2'); h.tabIndex = -1; h.focus();
    });
    await o.page.waitForTimeout(200);
    await shot(o.page, 'new-dialog-se'); await o.ctx.close();

    // ── Error state ──
    const ctx = await browser.newContext(SE); const p = await ctx.newPage();
    await p.goto(BAD_URL); await p.waitForFunction(() => document.body.classList.contains('bk-failed'), null, { timeout: 30000 });
    await p.screenshot({ path: path.join(OUT, 'now-error-se.png') });
    await p.evaluate(css => {
      const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
      const code = (document.getElementById('bk-sub').textContent.match(/\((\d+)\)/) || [])[1];
      document.querySelector('.bk-panel > div').insertAdjacentHTML('afterend',
        `<p class="px-error">This service could not be loaded${code ? ' (the server answered ' + code + ')' : ''}. Check the connection and try again.</p>`);
      document.getElementById('bk-sub').hidden = true;
      document.querySelector('.bk-main').style.display = 'none';
      const a = document.querySelector('.bk-actions');
      a.style.position = 'static'; a.style.border = '0'; a.style.padding = '0';
      document.body.style.background = 'var(--surface)'; document.documentElement.style.background = 'var(--surface)';
    }, CSS);
    await p.screenshot({ path: path.join(OUT, 'new-error-se.png') });
    await ctx.close();
  } finally {
    await browser.close(); srv.kill();
    fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify(metrics, null, 2));
    console.log(JSON.stringify(metrics, null, 2));
  }
})().catch(e => { console.error(e); process.exit(1); });
