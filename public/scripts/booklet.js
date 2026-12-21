'use strict';

/**
 * booklet.js — saddle-stitch booklet printing, in the main document.
 *
 * This used to run in a popup (`window.open` + `document.write`). Phones block
 * popups by default, so the booklet was unreachable from a phone — and the
 * print button was hidden below 768px anyway, which hid the fact. Rendering
 * into the live document instead is what makes it work on a phone, and it also
 * removes the popup-blocker failure on desktop.
 *
 * Two consequences of living in the main document, both load-bearing:
 *
 *   1. The booklet stylesheet redefines GLOBAL selectors (.svc-head, .rubric,
 *      .svc-rule, even `*`). Harmless in a popup; in-document it would restyle
 *      the live service panel. Every rule is therefore scoped under #bk-root in
 *      main.css — and the measuring probe below must be appended INSIDE
 *      #bk-root, or it measures with the app's fonts and every height is wrong.
 *
 *   2. `@page` is document-global and cannot be scoped. The document declares
 *      `size: letter; margin: 1in` for Standard print, and the booklet needs
 *      `size: 11in 8.5in; margin: 0.45in 0`. So the booklet rule is injected just
 *      before printing and removed after.
 *
 * iOS ignores `@page { size }` entirely and defaults to portrait — verified
 * 2026-10-10 on iOS Chrome. Nothing here can fix that; the print screen tells
 * the user to choose Landscape instead. Desktop Chromium honours it.
 *
 * Imposition and pagination are unchanged from the popup implementation, and
 * are exported so they can be asserted without printing — see
 * test/contracts/booklet.test.js. Previously the booklet was the one
 * significant output in this project with no test at all, because it only
 * existed inside a popup at print time.
 */
(function (global) {

  // Half-page = 5.5in x 8.5in, padding 0.45in top/bottom and 0.5in left/right.
  var PAGE_CONTENT_H = (8.5 - 0.45 - 0.45) * 96;      // 729.6px
  var MEASURE_W      = (5.5 - 0.5 * 2) + 'in';        // 4.5in
  var PAGE_H         = PAGE_CONTENT_H - 24;           // buffer against font-rounding clip
  // Fallback only. A page cut is snapped DOWN to a whole line so it never
  // slices a line of text in half, and that needs the line height of the
  // ELEMENT being cut — not of the body. They stopped being the same thing
  // when density tiers landed: body is 15pt/1.75 (35px), but `compact` is
  // 11.5pt/1.5 (23px) and `cue` 10.5pt/1.3 (18px). Snapping a compact block
  // to 35px steps cuts it at 35/70/105 while its lines end at 23/46/69 — a
  // guaranteed cut through the middle of a line, which is what Psalm 103
  // printed on page 2 (found 2026-10-31). Each item now carries its own.
  var LINE_H_FALLBACK = Math.round(15 * 1.75 * 96 / 72); // ~35px
  var PAGE_RULE_ID   = 'bk-page-rule';

  function el(id) { return document.getElementById(id); }

  // ── Imposition (pure — tested directly) ───────────────────────────────────
  function buildSpreadsDuplex(pages, rotateBack) {
    var p = pages.slice();
    while (p.length % 4 !== 0) p.push(null);
    var n = p.length, spreads = [];
    for (var k = 0; k < n / 4; k++) {
      spreads.push({ left: p[n-1-2*k], right: p[2*k],     rotate: false });      // sheet k front
      spreads.push({ left: p[2*k+1],   right: p[n-2-2*k], rotate: rotateBack }); // sheet k back
    }
    return spreads;
  }

  function buildSpreadsSingle(pages) {
    var p = pages.slice();
    while (p.length % 4 !== 0) p.push(null);
    var n = p.length, spreads = [];
    for (var k = 0; k < n / 4; k++) {
      spreads.push({ left: p[n-1-2*k], right: p[2*k],     rotate: false }); // sheet k front
    }
    for (var k = 0; k < n / 4; k++) {
      spreads.push({ left: p[2*k+1],   right: p[n-2-2*k], rotate: false }); // sheet k back
    }
    return spreads;
  }

  // ── Pagination + rendering ──

  // ── Pagination ────────────────────────────────────────────────────────────
  // TITLE_* are HTML: callers escape their own text (the Parish Book passes a
  // <br> in its subtitle). TITLE_PARISH, when given, heads page 1 so a printed
  // booklet says whose service it is (features/parish-switcher.md).
  function paginate(measure, host, TITLE_SVC, TITLE_SUB, TITLE_PARISH) {
    var allItems = [];

    // Title is a real measured item so page 1 accounts for its height
    var titleHtml = (TITLE_PARISH ? '<div class="bk-parish">' + TITLE_PARISH + '</div>' : '') +
      '<div class="bk-title">' + TITLE_SVC + '</div><div class="bk-subtitle">' + TITLE_SUB + '</div>';
    allItems.push({ html: titleHtml, isHead: false, keepWithNext: true });

    Array.from(measure.children).forEach(function (el) {
      if (el.classList.contains('svc-rule')) {
        allItems.push({ html: el.outerHTML, isHead: false, keepWithNext: false });
      } else if (el.classList.contains('edu-module')) {
        allItems.push({ html: el.outerHTML, isHead: false, keepWithNext: false });
      } else if (el.classList.contains('attribution-footnote')) {
        // The rights footnote (GL-122): one item, after the last service.
        allItems.push({ html: el.outerHTML, isHead: false, keepWithNext: false });
      } else if (el.classList.contains('svc-sec')) {
        // An appendix (features/silent-communion-prayers.md) starts on a
        // fresh page, so "at the back of this book" finds it at the top of one.
        var breakFirst = el.classList.contains('print-appendix');
        Array.from(el.children).forEach(function (child, ci) {
          var brk = breakFirst && ci === 0;
          var isHead = child.classList.contains('svc-head');
          var isLabel = child.classList.contains('stich-label');
          // Split blocks with <br> into individual lines for natural pagination
          if (!isHead && !isLabel && /<br\s*\/?>/i.test(child.innerHTML)) {
            var m = child.outerHTML.match(/^(<[^>]+>)([\s\S]*?)(<\/[^>]+>)$/);
            if (m) {
              var open = m[1], inner = m[2], close = m[3];
              var lines = inner.split(/<br\s*\/?>/i);
              if (lines.length > 1) {
                var openNoMB = /style="/.test(open)
                  ? open.replace(/style="([^"]*)"/, 'style="$1;margin-bottom:0"')
                  : open.replace(/>$/, ' style="margin-bottom:0">');
                lines.forEach(function (line, j) {
                  var wrap = j < lines.length - 1 ? openNoMB : open;
                  allItems.push({ html: wrap + line.trim() + close, isHead: false, keepWithNext: false, breakBefore: brk && j === 0 });
                });
                return;
              }
            }
          }
          allItems.push({ html: child.outerHTML, isHead: isHead, keepWithNext: isHead || isLabel, breakBefore: brk });
        });
      }
    });

    var tmp = document.createElement('div');
    tmp.className = 'bk-half';
    tmp.style.cssText = 'position:absolute;top:-9999px;left:0;width:' + MEASURE_W + ';height:auto;overflow:visible;padding:0;';
    host.appendChild(tmp);
    var itemLineHeights = [];
    var itemHeights = allItems.map(function (item) {
      tmp.innerHTML = item.html;
      // `tmp` is absolutely positioned, which makes it a block formatting
      // context — so the child's margins do NOT collapse out of it and this
      // height ALREADY INCLUDES them. Adding marginBottom here (as this did
      // until 2026-10-31) counted every item's bottom margin twice: 8px per
      // `prayer`, 6px per `compact`, 3px per `cue`, 10px per section head.
      // Measured on 2026-10-31 Great Vespers: the paginator believed its
      // pages held ~680 of 706px while they rendered at ~630 — 47px short
      // per page, 1314px over 28 pages, close to two whole pages of blank
      // bottom margin. A real `.bk-half` has padding, so it is a BFC too and
      // its children's margins likewise do not collapse away; measuring and
      // rendering therefore agree only when this is NOT added.
      var h = tmp.getBoundingClientRect().height;
      var last = tmp.lastElementChild;
      var lineH = 0;
      if (last) {
        var cs = window.getComputedStyle(last);
        // `line-height: normal` computes to a keyword, not a length. Fall
        // back rather than snapping to NaN, which would make every slice the
        // full page and clip mid-line everywhere.
        lineH = parseFloat(cs.lineHeight) || 0;
      }
      itemLineHeights.push(lineH > 0 ? lineH : LINE_H_FALLBACK);
      return h;
    });
    // `tmp` stays in place until pagination is done: splitAtLine() lays a
    // block out in it to find where its lines really fall.

    var MIN_SPLIT = 80; // don't leave a sliver shorter than this on a page
    var pages = [[]], heights = [0];
    allItems.forEach(function (item, i) {
      var h = itemHeights[i];
      if (item.breakBefore && pages[pages.length - 1].length > 0) {
        pages.push([]);
        heights.push(0);
      }
      var idx = pages.length - 1;
      var remaining = PAGE_H - heights[idx];
      // Keep headers, stich-labels, and verses with the following content.
      // Walk the full keepWithNext chain so verse→label→hymn stay together.
      // `chainH` is the part of that chain that is itself keepWithNext (a
      // stich-label under a section head): it can never be split, so it has
      // to fit on this page too before the head may stay here.
      var lookahead = 0, chainH = 0;
      if (item.keepWithNext) {
        for (var k = i + 1; k < allItems.length; k++) {
          lookahead += itemHeights[k] || 0;
          if (!allItems[k].keepWithNext) break;
          chainH += itemHeights[k] || 0;
        }
      }
      if (heights[idx] + h + lookahead <= PAGE_H) {
        // Fits on current page (including any keepWithNext chain)
        pages[idx].push(item.html);
        heights[idx] += h;
      } else if (pages[idx].length === 0 || (remaining >= MIN_SPLIT && !item.keepWithNext)) {
        // Either first item on page, or there's usable space and this isn't a
        // keepWithNext header — place and split if needed
        splitItem(item.html, h, remaining, itemLineHeights[i]);
      } else if (item.keepWithNext && h + chainH <= remaining
                 && (remaining - h - chainH) >= MIN_SPLIT) {
        // A keepWithNext header whose chain overflows, but where enough room
        // is left AFTER the header for a usable piece of what it introduces —
        // so the next iteration can split content in underneath it.
        //
        // The `remaining - h` test is the load-bearing part. Without it the
        // condition was only `remaining >= MIN_SPLIT`, measured BEFORE the
        // header was placed: a header could be dropped at the foot of a page
        // with less than MIN_SPLIT left behind it, the following block would
        // then start a new page, and the header was stranded alone above a
        // blank third of a page. Six such widows across Great Vespers and
        // Matins on 2026-10-31, and a heading alone at the bottom is exactly
        // what `keepWithNext` exists to prevent.
        //
        // `chainH` closes the same hole one level down. A section head
        // followed by a stich-label tested only its OWN height: the head
        // stayed with >= MIN_SPLIT behind it, then the label — also
        // keepWithNext, so it applies this same test — found less than
        // MIN_SPLIT behind ITSELF and opened a new page, stranding the head.
        // First seen in Linux Chromium (CI, 2026-12-12, Larger text): page 26
        // of Great Vespers ended on "APOSTICHA" with its label and sticheron
        // on page 27. Counting the chain makes the head's test exactly the
        // label's, so they stay or go together.
        pages[idx].push(item.html);
        heights[idx] += h;
      } else {
        // Start a new page
        pages.push([]);
        heights.push(0);
        var last = pages.length - 1;
        splitItem(item.html, h, PAGE_H, itemLineHeights[i]);
      }
    });

    /** Place a block that may not fit in `space`: if it is too tall, end
     *  this page with its first lines and carry the rest to the next page(s)
     *  as a SEPARATE element (splitAtLine), cut where a line really starts.
     *
     *  It used to clip the whole block to a height and, on the next page,
     *  pull the same block up with a negative margin inside another clip.
     *  That is exact in layout and exact in Chromium — and WebKit's PRINT
     *  paints the pulled-up copy ~15px low, so the last line of one page
     *  reappeared, half-sliced, at the top of the next (every iPhone print;
     *  Nov 30 2026 Daily Vespers, Psalm 103). It also snapped cuts to the
     *  COMPUTED line-height, 23px for `compact`, where WebKit draws those
     *  lines 22px apart. Two separate elements need neither trick. The clip
     *  survives only as the fallback for a block with no text to split. */
    function splitItem(html, h, space, lineH) {
      var idx = pages.length - 1;
      if (h <= space) {
        pages[idx].push(html);
        heights[idx] += h;
        return;
      }
      var parts = splitAtLine(html, space);
      if (!parts && pages[idx].length > 0) {
        // Nothing of it fits here as whole lines: start it on a fresh page.
        pages.push([]);
        heights.push(0);
        splitItem(html, h, PAGE_H, lineH);
        return;
      }
      if (parts) {
        pages[idx].push(parts.head);
        heights[idx] += parts.headH;
        pages.push([]);
        heights.push(0);
        splitItem(parts.tail, parts.tailH, PAGE_H, lineH);
        return;
      }
      clipItem(html, h, space, lineH);
    }

    /** The block split at a line boundary so its first part fits `space`:
     *  { head, headH, tail, tailH }, or null when it cannot be split by text
     *  (not one element, no text, or not even its first line fits). */
    function splitAtLine(html, space) {
      tmp.innerHTML = html;
      var el = tmp.firstElementChild;
      if (!el || tmp.children.length !== 1) return null;
      var top = el.getBoundingClientRect().top;

      // The first word of every laid-out line, in reading order. A word
      // starts a new line when it sits wholly below the line so far; the
      // smaller speaker label shares its line with the text beside it.
      var lines = [], cur = null;
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      var range = document.createRange(), node;
      while ((node = walker.nextNode())) {
        var v = node.nodeValue;
        for (var i = 0; i < v.length; i++) {
          if (!/\S/.test(v[i]) || (i > 0 && /\S/.test(v[i - 1]))) continue;
          range.setStart(node, i); range.setEnd(node, i + 1);
          var r = range.getBoundingClientRect();
          if (r.height < 1) continue;
          var t = r.top - top, b = r.bottom - top;
          if (!cur || t >= cur.b - 2) {
            cur = { t: t, b: b, node: node, offset: i };
            lines.push(cur);
          } else {
            cur.t = Math.min(cur.t, t); cur.b = Math.max(cur.b, b);
          }
        }
      }

      // Try the most lines that could fit, then fewer, until the measured
      // first part really fits.
      for (var L = lines.length - 1; L >= 1; L--) {
        if (lines[L].t > space) continue;
        var start = lines[L];
        var r1 = document.createRange();
        r1.setStart(el, 0); r1.setEnd(start.node, start.offset);
        var r2 = document.createRange();
        r2.setStart(start.node, start.offset); r2.setEnd(el, el.childNodes.length);
        var head = el.cloneNode(false);
        head.appendChild(r1.cloneContents());
        head.style.marginBottom = '0';           // it ends the page
        // A block that runs over more than one page break is split again
        // from its own tail, so the middle piece both continues the previous
        // page and runs onto the next: it is `"tail head"` (match with `~=`).
        // It used to be overwritten to plain `"head"`, so the middle page
        // claimed no continuation at all — first seen when Linux Chromium's
        // metrics ran Psalm 103 one line onto a third page (CI, 2026-12-12).
        var wasTail = /(^|\s)tail(\s|$)/.test(el.getAttribute('data-bk-split') || '');
        head.setAttribute('data-bk-split', wasTail ? 'tail head' : 'head');
        var tail = el.cloneNode(false);
        tail.appendChild(r2.cloneContents());
        tail.setAttribute('data-bk-split', 'tail');

        tmp.innerHTML = ''; tmp.appendChild(head);
        var headH = tmp.getBoundingClientRect().height;
        if (headH > space) continue;
        tmp.innerHTML = ''; tmp.appendChild(tail);
        var tailH = tmp.getBoundingClientRect().height;
        tmp.innerHTML = '';
        return { head: head.outerHTML, headH: headH, tail: tail.outerHTML, tailH: tailH };
      }
      tmp.innerHTML = '';
      return null;
    }

    /** Fallback for a block with no text to split: clip to the space and
     *  continue the remainder on the next page(s), snapped DOWN to the
     *  element's line-height. WebKit print paints a continuation ~15px low,
     *  so this is only for blocks that splitAtLine() cannot cut. */
    function clipItem(html, h, space, lineH) {
      lineH = lineH > 0 ? lineH : LINE_H_FALLBACK;
      var idx = pages.length - 1;
      var offset = 0;
      while (offset < h) {
        var avail = offset === 0 ? space : PAGE_H;
        var sliceH = Math.min(avail, h - offset);
        if (h - offset > sliceH) {
          sliceH = Math.floor(sliceH / lineH) * lineH;
          if (sliceH < lineH) sliceH = lineH; // at least one line
        }
        var clip;
        if (offset === 0) {
          clip = '<div style="height:' + sliceH + 'px;overflow:hidden">' + html + '</div>';
        } else {
          clip = '<div style="height:' + sliceH + 'px;overflow:hidden">'
               + '<div style="margin-top:-' + offset + 'px">' + html + '</div></div>';
        }
        if (offset === 0) {
          pages[idx].push(clip);
          heights[idx] += sliceH;
        } else {
          pages.push([clip]);
          heights.push(sliceH);
        }
        offset += sliceH;
      }
    }

    host.removeChild(tmp);
    return pages;
  }

  // ── Rendering ─────────────────────────────────────────────────────────────

  function renderSpreads(pages, duplex, rotateBack) {
    var spreads = duplex ? buildSpreadsDuplex(pages, rotateBack) : buildSpreadsSingle(pages);
    var sheets  = el('bk-sheets');
    sheets.innerHTML = '';
    spreads.forEach(function (spread) {
      var div = document.createElement('div');
      div.className = spread.rotate ? 'bk-spread rotated' : 'bk-spread';
      ['left', 'right'].forEach(function (side) {
        var half = document.createElement('div');
        half.className = 'bk-half';
        if (spread[side] && spread[side].length > 0) {
          half.innerHTML = spread[side].join('');
          // Its place in the FOLDED booklet. /booklet re-flows these same
          // nodes into reading order on screen (CSS `order`), so the preview
          // reads 1→n without a second copy of the pages in the DOM.
          var n = pages.indexOf(spread[side]) + 1;
          if (n > 0) {
            half.setAttribute('data-page', String(n));
            // Page 1 is the cover (a right-hand page); after it, even pages
            // sit on the left of an opening and odd ones on the right.
            half.setAttribute('data-face', n % 2 === 0 ? 'left' : 'right');
            // A custom property, NEVER an inline `order`. A spread is
            // `display: flex` in print too, so an inline `order` sorted the
            // two halves of every sheet by page number: each FRONT printed
            // mirrored (cover on the left), from 53cb137 until 2026-12-02.
            // Only /booklet's screen-only reading-order rule reads this.
            half.style.setProperty('--bk-page', String(n));
          }
        }
        div.appendChild(half);
      });
      sheets.appendChild(div);
    });
    return {
      spreads: spreads.length,
      sheets: Math.ceil(spreads.length / 2),
      halfPages: pages.filter(function (p) { return p && p.length > 0; }).length,
    };
  }

  // ── Settings ──────────────────────────────────────────────────────────────
  //
  // Duplex defaults OFF on phones. A phone user is often not at a duplexing
  // copier, and guessing wrong there costs a wasted stack of paper and a
  // booklet that folds into nonsense, where guessing wrong the other way costs
  // one toggle. The choice is remembered per device once made.

  function isPhone() {
    try { return global.matchMedia('(max-width: 767px)').matches; } catch (e) { return false; }
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.platform || '') ||
           (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1) ||
           /iPhone|iPad|iPod/.test(navigator.userAgent || '');
  }
  function getSetting(key, dflt) {
    try {
      var v = localStorage.getItem('booklet-' + key);
      return v === null ? dflt : v === 'true';
    } catch (e) { return dflt; }
  }
  /** Whether the person has answered this setting, rather than our default
   *  standing in for them. The print screen says "Not set up yet" until then. */
  function hasSetting(key) {
    try { return localStorage.getItem('booklet-' + key) !== null; } catch (e) { return false; }
  }
  function setSetting(key, val) {
    try { localStorage.setItem('booklet-' + key, String(val)); } catch (e) {}
  }
  function defaultDuplex() { return !isPhone(); }

  // ── Build + print ─────────────────────────────────────────────────────────

  /** Paginate and lay out the spreads. Resolves with { sheets, halfPages }. */
  function prepare(opts) {
    opts = opts || {};
    var root    = el('bk-root');
    var measure = el('bk-measure');
    var source  = opts.sourceEl || el('p-body');
    if (!root || !measure || !source || !source.innerHTML.trim()) {
      return Promise.reject(new Error('No service loaded.'));
    }
    measure.innerHTML = source.innerHTML;

    var duplex     = opts.duplex     !== undefined ? opts.duplex     : getSetting('duplex', defaultDuplex());
    var rotateBack = opts.rotateBack !== undefined ? opts.rotateBack : getSetting('rotateBack', true);

    // Web fonts must be in before measuring or every height is wrong.
    var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    return ready.then(function () {
      var pages = paginate(measure, root, opts.svc || '', opts.subtitle || '', opts.parish || '');
      var counts = renderSpreads(pages, duplex, rotateBack);
      counts.pages = pages;
      return counts;
    });
  }

  function addPageRule() {
    if (el(PAGE_RULE_ID)) return;
    var style = document.createElement('style');
    style.id = PAGE_RULE_ID;
    // Matching booklet.html: the printed spread is 11in wide (so iOS, which
    // fits a page's width to the paper, scales it down, never up) and 7.45in
    // tall, inside top/bottom margins.
    style.textContent = '@page { size: 11in 8.5in; margin: 0.45in 0; }';
    document.head.appendChild(style);
  }
  function removePageRule() {
    var s = el(PAGE_RULE_ID);
    if (s && s.parentNode) s.parentNode.removeChild(s);
  }

  /** Force the printing geometry inline, independent of @media print.
   *  WebKit will not paginate an out-of-flow subtree, and a media query that
   *  fails to apply leaves a blank page with no symptom to chase. */
  function enterPrintState() {
    var root = el('bk-root');
    if (root) { root.style.height = 'auto'; root.style.overflow = 'visible'; }
    var sheets = el('bk-sheets');
    if (sheets) sheets.style.visibility = 'visible';
    // Returned so cleanup() can leave the class where it found it: /booklet
    // carries `bk-printing` PERMANENTLY, and stripping it there hides the
    // whole booklet under print media (main.css `body:not(.bk-printing)`).
    var had = document.body.classList.contains('bk-printing');
    document.body.classList.add('bk-printing');
    return had;
  }

  /** Undo everything enterPrintState() forced. Every inline style it sets MUST
   *  be reset here: iOS frequently never fires `afterprint`, so anything left
   *  behind stays on the page — a 29,000px booklet printed over the service
   *  list, which is what shipped on 2026-10-11. */
  function cleanup(keepClass) {
    if (!keepClass) document.body.classList.remove('bk-printing');
    var root = el('bk-root');
    if (root) { root.style.height = ''; root.style.overflow = ''; }
    var sheets = el('bk-sheets');
    if (sheets) sheets.style.visibility = '';
    removePageRule();
  }

  /** Prepare, then hand the document to the print dialog as a booklet. */
  function printBooklet(opts) {
    return prepare(opts).then(function (counts) {
      var had = enterPrintState();
      addPageRule();
      var done = false;
      function after() { if (done) return; done = true; cleanup(had); }
      global.addEventListener('afterprint', after, { once: true });
      // Safari/iOS do not always fire afterprint; belt and braces.
      setTimeout(after, 60000);
      // Let the class + @page rule settle before the dialog snapshots the page.
      return new Promise(function (resolve) {
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            global.print();
            resolve(counts);
          });
        });
      });
    });
  }

  // A test print borrows #bk-sheets. On /booklet that container IS the
  // booklet, so the test must hand it back — and iOS often never fires
  // `afterprint`, so the next print (or rebuild) settles it first rather than
  // trusting the event. Before 2026-11-30 the test sheet replaced the preview
  // for good and stripped `bk-printing`, so the next "Print booklet" was blank.
  var pendingRestore = null;
  function settle() {
    if (!pendingRestore) return;
    var restore = pendingRestore;
    pendingRestore = null;
    restore();
  }

  /** Eight numbered half-pages — the calibration sheet for a new printer. */
  function printTest(opts) {
    opts = opts || {};
    settle();
    var sheets = el('bk-sheets');
    var saved = sheets ? sheets.innerHTML : '';
    var pages = [];
    for (var i = 1; i <= 8; i++) {
      pages.push(['<div class="test-page"><span>' + i + '</span></div>']);
    }
    renderSpreads(pages,
      opts.duplex     !== undefined ? opts.duplex     : getSetting('duplex', defaultDuplex()),
      opts.rotateBack !== undefined ? opts.rotateBack : getSetting('rotateBack', true));
    var had = enterPrintState();
    addPageRule();
    pendingRestore = function () {
      cleanup(had);
      if (sheets) sheets.innerHTML = saved;
    };
    global.addEventListener('afterprint', settle, { once: true });
    setTimeout(settle, 60000);
    global.print();
  }

  global.OcaBooklet = {
    buildSpreadsDuplex: buildSpreadsDuplex,
    buildSpreadsSingle: buildSpreadsSingle,
    paginate: paginate,
    prepare: prepare,
    print: printBooklet,
    printTest: printTest,
    settle: settle,
    getSetting: getSetting,
    hasSetting: hasSetting,
    setSetting: setSetting,
    defaultDuplex: defaultDuplex,
    isPhone: isPhone,
    isIOS: isIOS,
  };

})(window);
