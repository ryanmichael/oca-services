'use strict';

/**
 * Feature contract (browser): a booklet page cut never slices a line of text.
 * Spec: features/booklet-density-tiers.md § "Why 11.5pt"
 *
 * A block too tall for the space left on a page is CLIPPED and continued on
 * the next, with the remainder pulled up by a negative margin. For that to be
 * invisible, the clip height and the continuation offset must both land on a
 * whole line of the element being cut.
 *
 * `booklet.js` snapped both to a single module constant derived from the BODY
 * type (15pt x 1.75 = 35px). That was right while every block was body size.
 * Density tiers broke it: `compact` is 11.5pt/1.5 = 23px, `cue` 10.5pt/1.3 =
 * 18px. Snapping a compact block to 35px steps cuts at 35/70/105 while its
 * lines end at 23/46/69 — so page 2 of a Great Vespers printed Psalm 103 with
 * its top line sliced in half, caught on paper 2026-10-31. Measured on that
 * date: 7 mid-line cuts before the fix, 0 after, every one of them `compact`.
 *
 * A SECOND defect was found the same way while answering "why do some pages
 * leave so much bottom margin?". `paginate()` measures each item in an
 * absolutely positioned probe div — which is a block formatting context, so
 * the child's margins do NOT collapse out and the measured height already
 * includes them. The code added `marginBottom` on top, double-counting it on
 * every item: 8px per `prayer`, 6px per `compact`, 3px per `cue`, 10px per
 * section head. The paginator believed its pages held ~680 of 706px while
 * they rendered at ~630 — 47px short per page, ~2 pages per Great Vespers,
 * present since the booklet's first commit.
 *
 * A THIRD, found on the first iPhone print (2026-11-30): the clip-and-pull-up
 * split was exact in layout and in Chromium, but WebKit's PRINT painted the
 * pulled-up continuation ~15px low, so the last line of a page reappeared,
 * half-sliced, at the top of the next; and WebKit draws `compact` lines 22px
 * apart where the computed line-height (the snapping unit) says 23. Both were
 * invisible here, because this suite checked the cut ARITHMETIC against the
 * computed line-height instead of where lines are. A block that runs over a
 * page is now split into two real elements at a laid-out line boundary
 * (`data-bk-split="head"` / `"tail"`); these tests assert that structure and
 * that no word is lost or doubled across the cut.
 *
 * This lives in e2e rather than test/contracts because both defects exist
 * only in laid-out pixels — the node suites render no geometry and reported
 * green the whole time the booklet was cutting text in half and leaving a
 * sixth of every page blank.
 *
 * Every test here has been verified to FAIL when its defect is reintroduced.
 * A fourth test ("the probe agrees with a real half-page") was written and
 * deleted: it rebuilt the probe from a copy of the constant instead of
 * reading booklet.js, so no mutation could make it fail.
 *
 * Run: npm run test:e2e
 */

const { test, expect } = require('@playwright/test');

const SRC = encodeURIComponent(
  '/api/service?date=2026-10-31&pronoun=tt&translation=st-john-damascus-tyler');
const URL_ = `/booklet?src=${SRC}&title=GREAT+VESPERS&sub=test`;

/** Every block split across a page, in reading order, with what judges the
 *  cut: where each half sits, and whether the words survive it. */
async function splits(page) {
  return page.evaluate(() => {
    const norm = (t) => t.replace(/\s+/g, ' ').trim();
    const source = norm(document.getElementById('bk-source').textContent);
    const halves = [...document.querySelectorAll('#bk-sheets .bk-half[data-page]')]
      .sort((a, b) => a.dataset.page - b.dataset.page);
    const out = [];
    halves.forEach((h, i) => {
      // `~=`: the middle piece of a block run over two page breaks is
      // "tail head" — it is the tail of one cut and the head of the next.
      [...h.querySelectorAll('[data-bk-split~="head"]')].forEach((head) => {
        const next = halves[i + 1];
        const tail = next && next.firstElementChild;
        const joined = norm(head.textContent + ' ' + (tail ? tail.textContent : ''));
        out.push({
          cls: head.className,
          page: +h.dataset.page,
          headIsLast: head === h.lastElementChild,
          tailOpensNext: !!tail
                         && (tail.getAttribute('data-bk-split') || '').split(' ').includes('tail')
                         && tail.className === head.className,
          // No word lost or doubled across the cut: the two halves read as one
          // run of the plain service.
          wordsIntact: source.includes(joined),
          text: joined.slice(0, 50),
        });
      });
    });
    return out;
  });
}

/** Clipped slices — the old split, now only a fallback for a block with no
 *  text. WebKit print paints their continuation low. */
async function clips(page) {
  return page.evaluate(() =>
    document.querySelectorAll('#bk-root .bk-half > div[style*="overflow:hidden"]').length);
}

// Every size on the print screen's Text size switch (features/booklet-print.md,
// "Text size"). Large and Larger raise the pew's text to 18pt and 21pt, which
// moves every page break, so each size has to pass the same checks: a new
// line pitch is exactly what broke the cuts when density tiers landed.

// Platform-only failures, run as test.fail() so a fix is noticed: Playwright
// reports "expected to fail" and CI goes red until the entry is removed.
// Never add an entry to get CI green without a written reason beside it.
//
// Emptied 2026-12-12. The first CI run (48993195220) failed four tests on
// Linux Chromium that macOS passed. Neither was a rendering artifact; Linux's
// slightly larger text metrics reached two paginator holes macOS's did not:
//   - Psalm 103 ran one line onto a THIRD page, and the middle piece of a
//     block split twice was relabelled "head", dropping its "tail" (cut, all
//     three sizes). The print was right; the structure was mislabelled.
//   - At Larger, a section head stayed at a page foot because it counted
//     only its own height, not the stich-label chained under it (stranded).
// Both are now forced on every platform by the synthetic tests at the end.
const LINUX_KNOWN_FAILS = new Set([]);
const knownLinuxFail = (key) => process.platform === 'linux' && LINUX_KNOWN_FAILS.has(key);

for (const size of ['standard', 'large', 'larger']) {
test.describe(`booklet pagination (${size})`, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(size === 'standard' ? URL_ : `${URL_}&size=${size}`);
    await page.waitForFunction(
      () => document.querySelectorAll('#bk-root .bk-spread').length > 0,
      null, { timeout: 60_000 });
    // Prove the size took: an ignored `?size=` would rerun Standard and pass.
    const pt = await page.evaluate(() => {
      const el = document.querySelector('#bk-sheets .pew');
      return el ? parseFloat(getComputedStyle(el).fontSize) * 72 / 96 : 0;
    });
    expect(pt).toBeCloseTo({ standard: 15, large: 18, larger: 21 }[size], 1);
  });

  test('a Great Vespers actually splits blocks across pages', async ({ page }) => {
    // Guard the guard: if nothing is ever split the assertions below are
    // vacuous and would pass against any amount of breakage.
    const found = await splits(page);
    // 5 in Chromium on this service (9 in WebKit); the old clip count was
    // higher because it counted both slices of every split.
    expect(found.length, 'expected split blocks to inspect').toBeGreaterThanOrEqual(3);
    expect(found.some(s => /compact/.test(s.cls)),
      'expected at least one SPLIT compact block — the tier whose drawn line '
      + 'pitch differs between engines, which is the whole point of this test')
      .toBe(true);
  });

  test('pages are packed, not left half empty', async ({ page }) => {
    const gaps = await page.evaluate(() => {
      const CEILING = (8.5 - 0.45 - 0.45) * 96 - 24; // what paginate() targets
      // The on-screen preview is zoomed to fit beside the print panel, and
      // getBoundingClientRect reports zoomed px. Measure at true size.
      const zoom = parseFloat(document.getElementById('bk-sheets').style.zoom) || 1;
      const out = [];
      document.querySelectorAll('#bk-root .bk-half').forEach((h) => {
        if (!h.textContent.trim()) return;
        let used = 0;
        [...h.children].forEach((c) => {
          const cs = getComputedStyle(c);
          used += c.getBoundingClientRect().height / zoom
                + (parseFloat(cs.marginTop) || 0)
                + (parseFloat(cs.marginBottom) || 0);
        });
        out.push(Math.round(CEILING - used));
      });
      return out;
    });

    // The MEDIAN gap, not a count over a threshold. One or two pages
    // legitimately end early — the last page of the service, and any page
    // where the next block genuinely could not be split — so a count is
    // noisy. A systematic over-reservation moves the whole distribution, and
    // the median sees that and ignores the outliers.
    //
    // Calibrated 2026-10-31 on the Great Vespers AND Divine Liturgy booklets:
    //   with the double-counted margin   median 75 / 88   (12 and 31 pages >80px)
    //   with it removed                  median 26 / 37   (1 and 1, both the last page)
    // 60 sits in the gap with room on both sides.
    const sorted = gaps.slice().sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    expect(median,
      `median page leaves ${median}px unused — the paginator is reserving `
      + `space it does not use, so every page comes out short. Gaps: `
      + sorted.join(', ')).toBeLessThanOrEqual(60);
  });

  test('no heading is stranded alone at the foot of a page', async ({ page }) => {
    test.fail(knownLinuxFail(`${size}:stranded-heading`), 'known Linux-Chromium failure; see LINUX_KNOWN_FAILS');
    // `keepWithNext` exists to stop a section heading printing with nothing
    // under it. It had a hole: the branch that places a header whose chain
    // overflows tested the room left BEFORE placing the header, so a header
    // could land at the foot of a page with too little space behind it for
    // any content, and the next block would open a new page. Six such widows
    // across Great Vespers and Matins on 2026-10-31 — visible on paper as a
    // heading floating above a blank third of a page.
    const widows = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('#bk-root .bk-half').forEach((h) => {
        const kids = [...h.children];
        if (!kids.length || !h.textContent.trim()) return;
        const last = kids[kids.length - 1];
        if (last.classList.contains('svc-head')
            || last.classList.contains('stich-label')) {
          out.push(last.textContent.trim().slice(0, 40));
        }
      });
      return out;
    });
    expect(widows, 'these headings print with nothing beneath them')
      .toEqual([]);
  });

  test('no page cut lands in the middle of a line of text', async ({ page }) => {
    test.fail(knownLinuxFail(`${size}:cut`), 'known Linux-Chromium failure; see LINUX_KNOWN_FAILS');
    // No block is clipped: a clip's continuation is painted ~15px low by
    // WebKit's print, and that is what sliced lines on every iPhone print.
    expect(await clips(page), 'blocks split by clipping instead of at a line').toBe(0);

    const bad = (await splits(page)).filter(s => !s.headIsLast || !s.tailOpensNext || !s.wordsIntact);
    expect(bad, 'splits that do not end one page and open the next with the '
      + 'rest of the same words: ' + JSON.stringify(bad, null, 2)).toEqual([]);

    // And a split cannot hide a line in overflow below the page.
    const over = await page.evaluate(() =>
      [...document.querySelectorAll('#bk-sheets .bk-half[data-page]')]
        .filter(h => h.scrollHeight > h.clientHeight + 1).map(h => h.dataset.page));
    expect(over, 'half-pages whose content runs past the bottom').toEqual([]);
  });
});
}

// The two holes above surfaced only where a platform's text metrics happened
// to land a block or a heading on the wrong pixel. These build the situation
// directly and run the real paginate() (window.OcaBooklet) on it, so macOS
// exercises them too. Heights are swept rather than set to one value, so they
// do not depend on PAGE_H or MIN_SPLIT staying what they are today.
test.describe('booklet pagination (synthetic)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(URL_);
    await page.waitForFunction(
      () => document.querySelectorAll('#bk-root .bk-spread').length > 0,
      null, { timeout: 60_000 });
  });

  test('a block run over two page breaks is labelled tail AND head in the middle', async ({ page }) => {
    const pieces = await page.evaluate(() => {
      const verse = 'Bless the Lord, O my soul. O Lord my God, Thou art very great. ';
      const measure = document.createElement('div');
      // print-appendix: start on a fresh page, so the block is cut twice.
      measure.innerHTML = '<div class="svc-sec print-appendix"><div class="prayer compact">'
        + verse.repeat(120) + '</div></div>';
      const pages = window.OcaBooklet.paginate(
        measure, document.getElementById('bk-root'), 'T', 'S', '');
      const probe = document.createElement('div');
      return pages.map((p) => p.map((html) => {
        probe.innerHTML = html;
        return probe.firstElementChild.getAttribute('data-bk-split');
      })).filter(p => p.some(Boolean));
    });
    expect(pieces.length, 'the block should span at least three pages').toBeGreaterThanOrEqual(3);
    expect(pieces[0]).toEqual(['head']);
    pieces.slice(1, -1).forEach((p) => expect(p).toEqual(['tail head']));
    expect(pieces[pieces.length - 1]).toEqual(['tail']);
  });

  test('a section head never strands above its stich-label', async ({ page }) => {
    const result = await page.evaluate(() => {
      const root = document.getElementById('bk-root');
      const text = 'We magnify Thee in songs of praise, O incarnate Christ. '.repeat(40);
      const fixed = 'margin:0;padding:0;border:0;box-sizing:border-box;';
      const widows = [], kept = [], moved = [];
      for (let f = 300; f <= 720; f += 4) {
        const measure = document.createElement('div');
        measure.innerHTML = '<div class="svc-sec print-appendix">'
          + `<div class="prayer" data-t="filler" style="${fixed}height:${f}px"></div>`
          + `<div class="svc-head" style="${fixed}height:40px">APOSTICHA</div>`
          + `<div class="stich-label" style="${fixed}height:40px">Sticheron 1</div>`
          + `<div class="prayer compact">${text}</div></div>`;
        const pages = window.OcaBooklet.paginate(measure, root, 'T', 'S', '');
        const pageOf = (re) => pages.findIndex(p => p.some(h => re.test(h)));
        const head = pageOf(/class="svc-head"/), label = pageOf(/class="stich-label"/);
        const filler = pageOf(/data-t="filler"/);
        if (head !== label) widows.push(f);
        else if (head === filler) kept.push(f);
        else moved.push(f);
      }
      return { widows, kept, moved };
    });
    expect(result.widows, 'filler heights (px) at which the head printed alone: '
      + result.widows.join(', ')).toEqual([]);
    // Guard the guard: the sweep must cross the boundary, keeping head+label
    // under the filler at some heights and moving them at others.
    expect(result.kept.length, 'head never stayed on the filler page').toBeGreaterThan(0);
    expect(result.moved.length, 'head never moved to a new page').toBeGreaterThan(0);
  });
});
