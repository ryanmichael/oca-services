const { chromium } = require('/Users/ryanmurphy/claude-code/oca-services/node_modules/playwright');
const OUT = process.argv[2];
const BASE = 'https://oca-services-production.up.railway.app';
const MAG = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M12.7 12.7L17.5 17.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
const CAL = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><rect x="2.7" y="4" width="14.6" height="13.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.7 8h14.6M6.5 2.2v3.4M13.5 2.2v3.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
const CALDAY = d => `<svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true"><rect x="2.7" y="4" width="16.6" height="15.5" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.7 8.2h16.6" stroke="var(--rubric)" stroke-width="1.4"/><path d="M7 2.2v3.4M15 2.2v3.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><text x="11" y="17.3" text-anchor="middle" font-family="EB Garamond, serif" font-size="9.5" font-weight="500" fill="currentColor">${d}</text></svg>`;
const BASECSS = `.bar-btn{display:none!important}.mk-ib{background:none;border:0;cursor:pointer;color:var(--ink-2);display:inline-flex;align-items:center;justify-content:center;font:inherit;padding:0}.mk-ib:hover{color:var(--rubric)}`;
const OPTS = {
  before: { css: '', html: null },
  A: { // quiet icon-only, 44px targets
    css: BASECSS + `.mk-ib{width:40px;height:40px}.bar-btns{gap:2px!important;margin-right:-10px}`,
    html: () => `<button class="mk-ib" title="Search">${MAG}</button><button class="mk-ib" title="Go to a date">${CAL}</button>` },
  B: { // icon + small caps label
    css: BASECSS + `.mk-ib{flex-direction:column;gap:3px;min-width:48px;height:44px}.mk-ib span{font-family:Cinzel,serif;font-size:8.5px;letter-spacing:.14em}.center-bar{height:56px!important}.bar-btns{gap:6px!important}.mk-ib svg{width:18px;height:18px}`,
    html: () => `<button class="mk-ib">${MAG}<span>SEARCH</span></button><button class="mk-ib">${CAL}<span>DATE</span></button>` },
  C: { // hairline-ringed squares
    css: BASECSS + `.mk-ib{width:36px;height:36px;border:1px solid var(--rule);background:var(--surface)}.mk-ib:hover{border-color:var(--rubric)}.bar-btns{gap:8px!important}.mk-ib svg{width:18px;height:18px}`,
    html: () => `<button class="mk-ib" title="Search">${MAG}</button><button class="mk-ib" title="Go to a date">${CAL}</button>` },
  D: { // living calendar: the date icon shows the day
    css: BASECSS + `.mk-ib{width:40px;height:40px}.bar-btns{gap:2px!important;margin-right:-10px}`,
    html: () => `<button class="mk-ib" title="Search">${MAG}</button><button class="mk-ib" title="Go to a date">${CALDAY(29)}</button>` },
};
(async () => {
  const b = await chromium.launch();
  for (const [name, o] of Object.entries(OPTS)) {
    for (const [tag, vp, clip] of [
      ['desk', { width: 1430, height: 700 }, { x: 0, y: 0, width: 760, height: 200 }],
      ['phone', { width: 390, height: 700 }, { x: 0, y: 0, width: 390, height: 260 }],
    ]) {
      const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
      await ctx.addInitScript(() => { localStorage.setItem('translation', 'st-john-damascus-tyler'); localStorage.setItem('theme', 'day'); });
      const p = await ctx.newPage();
      await p.goto(BASE + (tag === 'desk' ? '/?date=2026-11-29&svc=liturgy' : '/?date=2026-11-29'), { waitUntil: 'networkidle' });
      await p.waitForTimeout(800);
      if (o.css) await p.addStyleTag({ content: o.css });
      if (o.html) await p.evaluate(h => document.querySelector('.bar-btns').insertAdjacentHTML('beforeend', h), o.html());

      await p.evaluate(() => { const c = document.getElementById('center'); if (c) c.scrollTop = 0; document.querySelectorAll('*').forEach(e => { if (e.scrollTop > 0) e.scrollTop = 0; }); });
      await p.waitForTimeout(200);
      await p.screenshot({ path: `${OUT}/${name}-${tag}.png`, clip });
      await ctx.close();
    }
    console.log('ok', name);
  }
  await b.close();
})();
