// Mock the simplified print screen ON the real /booklet page (real service,
// real paginator), then screenshot each option. Nothing here ships.
const path = require('path');
const ROOT = '/Users/ryanmurphy/claude-code/oca-services';
const { chromium } = require(path.join(ROOT, 'node_modules/playwright'));
const { spawn } = require('child_process');

const PORT = 3117;
const BASE = `http://localhost:${PORT}`;
const OUT = path.join(ROOT, 'front-end/mockups/booklet-print');
const SUB = 'Friday, December 4, 2026 · Tone 1 | Glorification of the Priestmartyr Alexander Hotovitzky';
const URL = `${BASE}/booklet?` + new URLSearchParams({
  src: '/api/liturgy?date=2026-12-04&pronoun=tt', title: 'Divine Liturgy', sub: SUB,
  parish: 'St. John of Damascus · Tyler, TX',
});

const PRINTER_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M6 7.5V3h8v4.5" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 13H4.2A1.2 1.2 0 0 1 3 11.8V8.7A1.2 1.2 0 0 1 4.2 7.5h11.6A1.2 1.2 0 0 1 17 8.7v3.1a1.2 1.2 0 0 1-1.2 1.2H14" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><rect x="6" y="11.5" width="8" height="5.5" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`;

const CSS = `
  .bk-bar { display: none !important; }
  .m * { box-sizing: border-box; }
  .m { font-family: 'EB Garamond', serif; color: var(--text); }
  .m-back { font-family: 'EB Garamond', serif; font-size: 16px; color: var(--rubric); text-decoration: none; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; }
  .m-svc { font-family: 'Cinzel', serif; font-size: 15px; letter-spacing: .14em; text-transform: uppercase; color: var(--rubric); }
  .m-sub { font-style: italic; font-size: 15px; color: var(--ink-2); margin-top: 2px; line-height: 1.35; }
  .m-label { font-family: 'Cinzel', serif; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-2); margin-bottom: 6px; }
  .m-seg { display: inline-flex; border: 1.5px solid var(--rubric); }
  .m-seg button { font-family: 'EB Garamond', serif; font-size: 16px; padding: 8px 16px; min-height: 42px; border: 0; background: none; color: var(--rubric); cursor: pointer; }
  .m-seg button[aria-pressed=true] { background: var(--rubric); color: var(--surface); }
  .m-printer { font-size: 16px; line-height: 1.4; }
  .m-printer a, .m-link { color: var(--rubric); text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; cursor: pointer; }
  .m-print { display: inline-flex; align-items: center; justify-content: center; gap: 10px; font-family: 'Cinzel', serif; font-size: 13px; letter-spacing: .14em; text-transform: uppercase; border: 0; background: var(--rubric); color: var(--surface); padding: 0 24px; min-height: 52px; cursor: pointer; white-space: nowrap; }
  .m-print small { font-family: 'EB Garamond', serif; font-size: 15px; letter-spacing: 0; text-transform: none; opacity: .9; }
  .m-print.ghost { background: none; color: var(--rubric); border: 1.5px solid var(--rubric); }
  .m-print.dim { opacity: .45; }
  .m-hint { font-size: 14px; font-style: italic; color: var(--ink-2); }
  .m-cap { font-family: 'Cinzel', serif; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-2); text-align: center; margin: 0 auto 6px; }
  .m-previewbar { display: flex; justify-content: space-between; align-items: center; max-width: 1056px; margin: 0 auto 12px; font-size: 15px; color: var(--ink-2); }
  .m-previewbar label { display: inline-flex; gap: 8px; align-items: center; }
  .m-previewbar input { width: 18px; height: 18px; accent-color: var(--rubric); }

  /* Option 1: toolbar */
  .m1 { position: sticky; top: 0; z-index: 10; background: var(--surface); border-bottom: 1px solid var(--border); padding: 6px 32px 14px; margin-bottom: 20px; }
  .m1-row { display: flex; align-items: center; gap: 28px; }
  .m1-title { flex: 1 1 auto; min-width: 0; }
  .m1-controls { display: flex; align-items: center; gap: 24px; }

  /* Option 2: print-dialog side panel */
  body.m2-on { padding-left: 340px !important; }
  .m2 { position: fixed; left: 0; top: 0; bottom: 0; width: 340px; background: var(--surface); border-right: 1px solid var(--border); padding: 14px 28px 24px; display: flex; flex-direction: column; gap: 22px; z-index: 10; }
  .m2 hr { border: 0; border-top: 1px solid var(--rule); margin: 0; }
  .m2-foot { margin-top: auto; display: flex; flex-direction: column; gap: 10px; }
  .m2-foot .m-print { width: 100%; }
  body.m2-on #bk-sheets { margin-top: 0; }
  body.m2-on .m-previewbar { padding-top: 20px; }

  /* Phone */
  .mp { background: var(--surface); border-bottom: 1px solid var(--border); padding: 0 16px 16px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 14px; }
  .mp-foot { position: fixed; left: 0; right: 0; bottom: 0; background: var(--surface); border-top: 1px solid var(--rule); padding: 10px 16px 14px; display: flex; flex-direction: column; gap: 8px; z-index: 10; }
  .mp-foot .m-print { width: 100%; }
  body.mp-on { padding-bottom: 140px !important; }
  .m-step { display: flex; gap: 10px; align-items: flex-start; font-size: 15px; line-height: 1.35; }
  .m-step b { font-family: 'Cinzel', serif; color: var(--rubric); font-weight: 600; }

  /* Printer setup sheet */
  .m-scrim { position: fixed; inset: 0; background: rgba(28,23,20,.38); z-index: 20; display: flex; align-items: center; justify-content: center; }
  .m-sheet { background: var(--surface); width: 560px; padding: 28px 32px 30px; box-shadow: 0 10px 40px rgba(0,0,0,.25); display: flex; flex-direction: column; gap: 22px; }
  .m-sheet h2 { font-family: 'Cinzel', serif; font-weight: 400; font-size: 18px; letter-spacing: .12em; text-transform: uppercase; color: var(--rubric); margin: 0; }
  .m-q { display: flex; flex-direction: column; gap: 10px; }
  .m-q p { margin: 0; font-size: 17px; line-height: 1.4; }
  .m-q .n { font-family: 'Cinzel', serif; color: var(--rubric); margin-right: 8px; }
  .m-choices { display: flex; gap: 10px; flex-wrap: wrap; }
  .m-choice { font-family: 'EB Garamond', serif; font-size: 16px; padding: 10px 16px; min-height: 44px; border: 1.5px solid var(--border); background: none; color: var(--text); cursor: pointer; }
  .m-choice.on { border-color: var(--rubric); color: var(--rubric); background: rgba(163,38,28,.06); }
  .m-q.later { opacity: .55; }
`;

/** Re-lay the preview in READING order: cover alone, then facing pages. */
function readingOrderPreview(sub, parish) {
  const B = window.OcaBooklet;
  const measure = document.getElementById('bk-measure');
  measure.innerHTML = document.getElementById('bk-source').innerHTML;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const pages = B.paginate(measure, document.getElementById('bk-root'), 'Divine Liturgy', esc(sub), esc(parish));
  const sheets = document.getElementById('bk-sheets');
  sheets.innerHTML = '';
  const pairs = [[null, 0]];
  for (let i = 1; i < pages.length; i += 2) pairs.push([i, i + 1 < pages.length ? i + 1 : null]);
  pairs.forEach(([l, r]) => {
    const cap = document.createElement('div');
    cap.className = 'm-cap';
    cap.textContent = l === null ? 'Cover' : (r === null ? `Page ${l + 1}` : `Pages ${l + 1}–${r + 1}`);
    cap.style.marginTop = '8px';
    sheets.appendChild(cap);
    const sp = document.createElement('div');
    sp.className = 'bk-spread';
    // The cover is a single page: show it alone, not beside a blank.
    const sides = l === null ? [r] : [l, r];
    if (l === null) { sp.style.width = '5.5in'; sp.style.margin = '0 auto 14px'; }
    else sp.style.margin = '0 auto 14px';
    sides.forEach(i => {
      const h = document.createElement('div');
      h.className = 'bk-half';
      if (i !== null && pages[i]) h.innerHTML = pages[i].join('');
      sp.appendChild(h);
    });
    sheets.appendChild(sp);
  });
  return pages.length;
}

function bar1() {
  return `<div class="m m1">
    <a class="m-back" href="#">&larr; Service</a>
    <div class="m1-row">
      <div class="m1-title"><div class="m-svc">Divine Liturgy</div>
        <div class="m-sub">Friday, December 4 · Glorification of the Priestmartyr Alexander Hotovitzky</div></div>
      <div class="m1-controls">
        <div class="m-seg"><button aria-pressed="true">Booklet</button><button aria-pressed="false">Full pages</button></div>
        <div class="m-printer">Printer: prints both sides · <a>Change</a></div>
        <button class="m-print">${PRINTER_ICON} Print <small>· 10 sheets</small></button>
      </div>
    </div>
  </div>
  <div class="m m-previewbar"><span>Preview, in reading order</span><label><input type="checkbox"> Show as printed</label></div>`;
}

function bar2() {
  return `<aside class="m m2">
    <a class="m-back" href="#">&larr; Service</a>
    <div><div class="m-svc">Divine Liturgy</div>
      <div class="m-sub">Friday, December 4<br>Glorification of the Priestmartyr Alexander Hotovitzky</div></div>
    <hr>
    <div><div class="m-label">Format</div>
      <div class="m-seg"><button aria-pressed="true">Booklet</button><button aria-pressed="false">Full pages</button></div>
      <div class="m-hint" style="margin-top:8px">Folds in half · no staples</div></div>
    <div><div class="m-label">Printer</div>
      <div class="m-printer">Prints both sides · <a>Change</a></div></div>
    <div class="m2-foot">
      <button class="m-print">${PRINTER_ICON} Print <small>· 10 sheets</small></button>
      <div class="m-hint" style="text-align:center">10 sheets of letter paper, folded</div>
    </div>
  </aside>
  <div class="m m-previewbar"><span>Preview, in reading order</span><label><input type="checkbox"> Show as printed</label></div>`;
}

function barPhone(oneSided) {
  const head = `<div class="m mp">
    <a class="m-back" href="#">&larr; Service</a>
    <div><div class="m-svc">Divine Liturgy</div>
      <div class="m-sub">Friday, December 4 · Glorification of the Priestmartyr Alexander Hotovitzky</div></div>
    <div class="m-seg" style="align-self:flex-start"><button aria-pressed="true">Booklet</button><button aria-pressed="false">Full pages</button></div>
    <div class="m-printer">Printer: ${oneSided ? 'one side at a time' : 'prints both sides'} · <a>Change</a></div>
  </div>`;
  const foot = oneSided
    ? `<div class="m mp-foot">
        <div class="m-step"><b>1</b><button class="m-print" style="flex:1">${PRINTER_ICON} Print fronts <small>· 10 sheets</small></button></div>
        <div class="m-step"><b>2</b><span>Put the stack back in the tray face-down, then <a class="m-link">print the backs</a>.</span></div>
        <div class="m-hint" style="text-align:center">In the print options choose <b style="font-style:normal">Landscape</b>.</div>
      </div>`
    : `<div class="m mp-foot">
        <button class="m-print">${PRINTER_ICON} Print <small>· 10 sheets</small></button>
        <div class="m-hint" style="text-align:center">In the print options choose <b style="font-style:normal">Landscape</b>.</div>
      </div>`;
  return head + foot;
}

function setupSheet() {
  return `<div class="m m-scrim"><div class="m-sheet">
    <h2>Set up this printer</h2>
    <div class="m-hint" style="margin-top:-12px">Once per printer. We remember it on this device.</div>
    <div class="m-q"><p><span class="n">1</span>Can this printer print on both sides of the paper by itself?</p>
      <div class="m-choices"><button class="m-choice on">Yes, both sides</button><button class="m-choice">No, one side</button><button class="m-choice">Not sure</button></div></div>
    <div class="m-q"><p><span class="n">2</span>Print the test sheet and look at the back. Are the numbers right side up?</p>
      <div class="m-choices"><button class="m-print ghost" style="min-height:44px">${PRINTER_ICON} Print test sheet <small>· 1 sheet</small></button></div>
      <div class="m-choices"><button class="m-choice">Right side up</button><button class="m-choice">Upside down</button></div></div>
    <div style="display:flex;justify-content:flex-end;gap:18px;align-items:center"><a class="m-link">Cancel</a><button class="m-print" style="min-height:46px">Done</button></div>
  </div></div>`;
}

async function stage(page, html, bodyClass, zoomWidth) {
  await page.evaluate(({ css, html, bodyClass, zoomWidth, sub }) => {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    document.body.insertAdjacentHTML('afterbegin', html);
    if (bodyClass) document.body.classList.add(bodyClass);
    const pv = document.querySelector('.m-previewbar');
    if (pv) document.getElementById('bk-root').before(pv);
    window.__readingOrder(sub, 'St. John of Damascus · Tyler, TX');
    window.removeEventListener('resize', () => {});
    const z = Math.min(1, zoomWidth / 1056);
    document.getElementById('bk-sheets').style.zoom = z;
    if (pv) pv.style.maxWidth = Math.round(1056 * z) + 'px';
    window.scrollTo(0, 0);
  }, { css: CSS, html, bodyClass, zoomWidth, sub: SUB });
}

async function open(browser, vp) {
  const page = await browser.newPage(vp);
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /sheet/.test(document.getElementById('bk-sub').textContent), { timeout: 40000 });
  await page.evaluate(`window.__readingOrder = ${readingOrderPreview.toString()}`);
  return page;
}

(async () => {
  const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/healthz`)).ok) break; } catch (_) {} await new Promise(r => setTimeout(r, 300)); }
  const browser = await chromium.launch();
  const DESK = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 };
  const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
  try {
    let p = await open(browser, DESK);
    await p.screenshot({ path: `${OUT}/0-current-1280.png` }); await p.close();
    p = await open(browser, PHONE);
    await p.screenshot({ path: `${OUT}/0-current-390.png` }); await p.close();

    p = await open(browser, DESK); await stage(p, bar1(), null, 1280 - 64);
    await p.screenshot({ path: `${OUT}/1-toolbar-1280.png` }); await p.close();

    p = await open(browser, DESK); await stage(p, bar2(), 'm2-on', 1280 - 340 - 48);
    await p.screenshot({ path: `${OUT}/2-sidepanel-1280.png` });
    await p.evaluate(h => document.body.insertAdjacentHTML('beforeend', h), setupSheet());
    await p.screenshot({ path: `${OUT}/3-printer-setup-1280.png` }); await p.close();

    p = await open(browser, PHONE); await stage(p, barPhone(false), 'mp-on', 390 - 16);
    await p.screenshot({ path: `${OUT}/4-phone-390.png` }); await p.close();
    p = await open(browser, PHONE); await stage(p, barPhone(true), 'mp-on', 390 - 16);
    await p.screenshot({ path: `${OUT}/5-phone-one-sided-390.png` }); await p.close();
  } finally {
    await browser.close(); srv.kill();
  }
})().catch(e => { console.error(e); process.exit(1); });
