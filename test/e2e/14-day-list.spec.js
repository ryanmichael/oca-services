'use strict';

const { test, expect } = require('@playwright/test');

// The day list (2026-11-30). No horizontal rules between days: spacing does
// the grouping. A day heading sits tight on its own services, and the gap to
// the next day is several times that, so each day reads as one unit.

for (const [name, vp, extra] of [
  ['desktop', { width: 1430, height: 860 }, {}],
  ['phone',   { width: 390, height: 844 }, { isMobile: true, hasTouch: true }],
]) test.describe(name, () => {
  test.use({ viewport: vp, ...extra });

  test(`${name}: days are grouped by space, with no rules`, async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.date-block .svc-row').first()).toBeVisible({ timeout: 15_000 });

    const m = await page.evaluate(() => {
      const blocks = [...document.querySelectorAll('#service-list .date-block')].slice(0, 4);
      const ruled = [...document.querySelectorAll('#service-list .date-heading, #service-list .date-block')]
        .filter(el => {
          const cs = getComputedStyle(el);
          return ['Top', 'Bottom'].some(s => parseFloat(cs[`border${s}Width`]) > 0 && cs[`border${s}Style`] !== 'none');
        }).length;
      // Text to text: the heading's ink to the first service name's ink, and
      // the last service name of one day to the next day's heading.
      const ink = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
      const within = [], between = [];
      blocks.forEach((b, i) => {
        const head = ink(b.querySelector('.date-heading'));
        const names = [...b.querySelectorAll('.svc-row .name')].map(ink);
        within.push(names[0].top - head.bottom);
        const next = blocks[i + 1];
        if (next) between.push(ink(next.querySelector('.date-heading')).top - names[names.length - 1].bottom);
      });
      return { n: blocks.length, ruled, within: Math.max(...within), between: Math.min(...between) };
    });

    expect(m.n).toBeGreaterThanOrEqual(3);
    expect(m.ruled).toBe(0);                                  // no rule on any day heading or block
    expect(m.within).toBeGreaterThan(0);
    expect(m.between).toBeGreaterThanOrEqual(m.within * 2.5);  // days separate; a day holds together
  });
});
