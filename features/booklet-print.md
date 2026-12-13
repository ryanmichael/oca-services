# Booklet printing

**Status:** shipped 2026-10-10 (round 4, `mobile-experience`)
**Contract test:** `test/contracts/booklet-print.test.js`
**Module:** `public/scripts/booklet.js` · styles scoped under `#bk-root` in `main.css`
**Background:** `docs/BOOKLET-CONTEXT.md` — why the object matters and what the
imposition is doing

## What changed

The booklet began life in a **popup** (`window.open` + `document.write`), which
phones block by default — and the print button was `display: none` below 768px
anyway, so printing from a phone was absent, not degraded.

Building it inside the app document instead fixed the popup problem and
introduced a worse one: the booklet had to share a page with the app shell, and
lost a different fight every time.

| Symptom on a real iPhone | Cause |
|---|---|
| Whole booklet printed as one blank page | `html, body { height: 100%; overflow: hidden }` — the app shell — clipped print to one viewport-height page |
| Still one blank page | `#bk-root` was `position: fixed`; **WebKit prints an out-of-flow subtree on the first page only and never paginates it** |
| Service text drawn over the date list | `#bk-measure` is `position: absolute`, and an abspos element is not clipped by an ancestor's `overflow` unless that ancestor is its containing block |

Three fixes, three new collisions. That is the signature of a wrong design, not
bad luck. **The booklet is now its own page** — `/booklet`, served by
`server-lib/routes/booklet-page.js`, containing the booklet and nothing else.

What that buys:

- **No shell to collide with.** `@page` can be static, the spreads are simply
  visible, and what shows on screen is what prints.
- **It is a navigation, not a popup**, so phones do not block it.
- **The app carries no booklet DOM and does not load the module**, so the
  bleed class of bug cannot recur there at all.
- **`window.print()` fires synchronously inside the tap.** It used to run after
  a promise chain; iOS is unreliable about a print arriving after the gesture
  has ended.
- **You can see the spreads before printing** — the affordance the popup had
  and the in-document version lost.

`public/scripts/booklet-impose.js` — a complete, tested, never-called rival
implementation — was deleted along the way, as `docs/BOOKLET-CONTEXT.md` asks.

## Where the booklet is offered

**Desktop and phone alike: the print control goes straight to `/booklet`.**

From `4f46836` (2026-10-11) to 2026-12-03 a phone printed the service directly
(Standard), for fear that a printer silently ignoring the two-sided request
would hand a choir director twenty loose sheets in fold order. That split meant
the same Print button gave a desk the imposed booklet and a phone the pages in
reading order — "not the same order as desktop" (2026-12-03). The phone print
bar ("The phone print bar" below) has since answered the fear: one-sided is two
named passes, and "Double-sided on|off" and Landscape are named before the tap.
A real-WebKit print of the live booklet as an iPhone imposed both passes
correctly (fronts `blank|1, 34|3 … 20|17`, backs `2|35 … 18|19`). Full pages is
one tap away on `/booklet`, so the direct print is not lost. INV-8c.

When the phone printed directly, that exposed a second thing: **Standard print had never worked on a
phone either.** The panel is `position: fixed` with a slide-in transform, inside
a scroll chain whose containers are height-constrained — out of flow, so WebKit
printed it on the first page only and the service came out as one clipped page.
Nobody could find it, because the print button was hidden on phones for its
entire existence. Measured before the fix: `#p-body` held 30,681px of content
and the document was 664px. `@media print` now resets the panel's position and
transform along with `.layout` / `.panel-inner` / `.panel-scroll`.

That is the same fault the booklet had — **an out-of-flow subtree does not
paginate in WebKit** — in a second place. Worth checking anywhere print is
added.

## Print is one tap

There was briefly a chooser screen asking "booklet or standard?". Two problems
with it: its Booklet card was gold-filled, which reads as a **selected state**
rather than a thing to tap — people saw it as already chosen — and the booklet
page answers the question better by simply showing the booklet. So the print
control goes **straight to `/booklet`**.

## The print screen (2026-11-30)

A UX review found the page was a button, two or three checkboxes, two callouts
and three links, with the action *before* the settings it depended on. The user
chose the **print-dialog side panel** from a mock-up board
(`front-end/mockups/booklet-print/`, re-rendered by `mock.js` there):

- **Choices first, Print last.** Desk (≥768px): a fixed 340px panel — ← Service,
  title and date, **Format**, **Printer**, then the filled Print button at the
  foot with the sheet count on it ("Print · 10 sheets"). Phone: the panel is a
  header and the Print bar is pinned to the bottom, as in the reader.
- **Format is a switch, not a link.** `Booklet | Full pages` (`[data-format]`,
  a radiogroup). Full pages is the old Standard print: the plain service on
  letter portrait. Choosing it changes the PREVIEW too, so what prints is what
  was shown — Standard print used to print something never seen.
- **The printer is asked about once, not toggled every time.** "Two-sided" and
  "Rotate backs" were properties of the printer posing as per-print options,
  and "Rotate backs" was jargon. The panel shows one line ("Prints both sides ·
  Change"); Change opens a two-question dialog — *can it print both sides?* and,
  after printing the test sheet, *are the numbers on the backs right side up?*
  The second answer sets the rotation **relative to the sheet in hand**, so
  nobody needs to know what long-edge binding means. This is
  `BOOKLET-CONTEXT.md` §5.1's calibration ritual. Both answers persist per
  device under the same `booklet-duplex` / `booklet-rotateBack` keys.
- **One-sided is two passes, one step at a time.** Print fronts, then — on
  the same button — Print backs (see "The phone print bar" below). Each pass
  prints only its half (`bk-pass-fronts` / `bk-pass-backs` hide the other
  spreads under print media), so nobody types a page range into a print
  dialog — which on a phone is nearly impossible.
- **The preview reads in page order.** The imposed sheets open on a blank back
  cover and half of them are upside down. On screen the *same* half-page nodes
  re-flow: each `.bk-spread` becomes `display: contents` and each half takes
  `order` = its page number, two to an 11in row — one to a row on a phone,
  where an opening is too small to read. The cover sits alone. There is no
  second copy of the booklet in the DOM, and print media never sees any of it.
  "Show as printed" (`bk-as-printed`) shows the imposed sheets.
  **`order` is set ONLY by the screen rule**, from a `--bk-page` custom
  property `renderSpreads` puts on each half. As first built (`53cb137`) it
  was an inline `style.order`, which print media sees too: a spread is
  `display: flex` in print, so the two halves of every sheet sorted by page
  number and **every front printed mirrored** — cover on the left, back cover
  on the right; a folded booklet read 1, 3, 2, 5, 4… The backs, already
  low-left, were untouched. It shipped through every iOS fix after it
  (`5e8be76`…`de75ecf`) and the Parish Book insert, which shares
  `renderSpreads`; "Show as printed" showed the same mirror, and INV-1/3
  (the pure function) and INV-11 (DOM child order) all stayed green. Found
  from paper 2026-12-02; INV-24 reads the printed positions.

The preview's zoom changed with it: at a desk it now fits the space beside the
panel (0.84 at 1280px), so anything measuring the preview with
`getBoundingClientRect` gets zoomed px — `10-booklet-pagination.spec.js`
divides by `#bk-sheets`'s zoom.

`.pd-option` is still used by the liturgy-variant and service-text pickers. The
booklet's restyle of it was removed along with the chooser, so those are intact
— INV-8b guards that, since a shared class is an easy thing to break from a
distance.

## The phone print bar (2026-11-30, round 2)

A second UX review, at iPhone SE size, found the pinned bar was 199px — 30% of
the screen — in one-sided mode, and that the one instruction that ruins a print
if missed was the faintest text on the page. Mocked on the real page first
(`front-end/mockups/booklet-print-phone/`, board
https://claude.ai/artifact/MPHg2FrZKe9epkqYYSykT9) and approved as drawn.

- **One step at a time (P1).** One-sided shows "Step 1 of 2 · Fronts" and one
  button. Tapping it moves the bar to "Step 2 of 2 · Backs", the face-down
  instruction, and the same button relabelled Print backs, with "Print fronts
  again" for a jam or a cancelled sheet. The bar moves **at the tap**, not on
  `afterprint`, which iOS often never fires. Only the bar moves: the body's
  `bk-pass-*` class is what the print renders from, and iOS may still be
  rendering after `print()` returns, so it changes only on the next print. Any
  rebuild returns to step 1 — new sheets, none printed. 199px → 139px (step 1),
  176px (step 2) on an SE.
- **Name the print-sheet settings before the tap (P2).** iOS ignores `@page
  size` and opens portrait. "Next screen: ▭ Landscape · Double-sided on|off"
  sits **above** the button in full-size ink. The two-sided switch is named
  BOTH ways: iOS turns Double-sided on by default for a two-sided printer, and
  the first build named it only when on — so the one-sided "Print fronts" pass
  printed with it on, and every back carried another sheet's front, upside
  down (iPhone + Brother HL-L2460DW, 2026-11-30). It
  used to be 14px grey italic below the button. Gated on `isIOS()`; hidden for
  Full pages, which is letter portrait.
- **Say when the printer is our guess (P3).** Until the setup dialog is
  answered (`OcaBooklet.hasSetting('duplex')`), the link reads **Set up** and a
  line says "Not set up yet. Takes one test sheet." Cancel answers nothing.
- **One pressed answer, not two (P4).** `showModal()` focused "Yes, both
  sides" and the browser ringed it beside the answer actually pressed. Focus
  now starts on the dialog heading; `.bk-choice:focus-visible` is a rubric ring.
- **44px to tap (P5).** `.bk-textlink` ("Change", "Set up", "Cancel", "Print
  fronts again") was 22px tall. It keeps its look and gets a 44px target.
- **Errors under the title.** A failed load said so in the bottom bar, under
  an empty grey preview. Now `#bk-error` and Try again sit under the title, and
  the preview and the bar are hidden.

## The sheet fits inside any printer's margins (2026-11-30)

The first real iPhone print (Brother HL-L2460DW) of a 5-sheet Daily Vespers
showed **10 pages for the fronts pass, every other one blank**. Each spread was
exactly the paper, 11 x 8.5in, printed with `@page { margin: 0 }`. iOS ignores
that rule as it ignores `size`, and prints inside the printer's own
unprintable margin (~0.17in), so every 8.5in-tall spread spilled onto a second
page. Reproduced in real WebKit (a `WKWebView.printOperation` to PDF with the
margin forced: 5 → 10 pages). WebKit ignores `zoom` in print, and iOS's own
Scaling control did not help either, so the box itself has to fit.

**Two guesses were wrong before it was measured.** Shrinking the sheet to
clear a guessed margin (10.3 x 7.8in for the printer's 0.17in, then 10 x
7.45in for ~0.4in) still printed blanks on the phone, in landscape only.
Measured from the phone's own previews, the reason: **iOS scales the page so
its widest content fills the printable width — up as well as down.** Narrowing
the sheet made iOS ENLARGE it until it was too tall again. Compact lines sat
19.4 device px apart in the preview of the 11in sheet and 21.2 in the 10in one,
the 1.1 ratio fit-to-width predicts (10.66in printable / 10 vs / 11). The same
previews put iOS's margins at ~0.17in left/right and ~0.3–0.42in top/bottom.
(Portrait hides all this: the sheet is too wide, iOS shrinks it, and it is
then too small to fold.)

WebKit on the Mac does the same fit-to-width; earlier runs missed it only
because equal margins on every side made the page exactly as wide as the
sheet. With iOS's measured margins forced over `@page`, the Mac reproduces the
phone: 10 pages for 5 fronts.

Printed spreads are now laid out the **full 11in wide** — so iOS always scales
them DOWN (~0.97) and each page gains height — and **7.45in tall**, under
`@page { margin: 0.45in 0 }` (no side margin: the sheet is the paper's width).
The visible content is 10in, centred (`justify-content: center`), so the fold
stays mid-paper. The half-page's text area is 4.5 x 7.35in — exactly `PAGE_H`,
the deepest the paginator fills a page — so no page break moves. WebKit with
iOS's margins (top/bottom x sides): 0.42 x 0.17, 0.3 x 0.17, 0.5 x 0.25,
0.17 x 0.17 and 0 — 5 pages each; it spills only from ~0.6in top/bottom.

**Before changing this size again, measure the phone's preview** (line pitch
and margins in device px against the page's height); a Mac run proves only
the margins you give it.

This very likely explains the October spike, where two-sided was selected and
the sheets came out one-sided: the same spill puts a blank on every back.
Not yet re-tested on paper.

## A block that runs over a page is split, not clipped (2026-11-30)

The same iPhone print showed the cover's last Psalm 103 line sliced in half.
Measured in real WebKit (`scripts/webkit-print/wkprint.swift`), two causes:

1. **WebKit draws `compact` lines 22px apart; the computed line-height is
   23px.** It rounds the font size before laying out lines. The paginator
   snapped cuts to multiples of the computed line-height, so 13 lines in, a
   cut at 299px landed 13px into line 14. Chromium draws them 22.98px apart,
   which is why the Chromium e2e — checking the cut's arithmetic, not where
   lines are — never failed.
2. **WebKit's print paints a pulled-up continuation ~15px low.** A block was
   clipped to a height on one page and, on the next, the same block was pulled
   up by a negative margin inside another clip. Layout (even under print
   media) is exact; the printed PDF shows the last line of the previous page,
   half-sliced, above the first line of the next.

`paginate()` now splits such a block into two real elements at a laid-out line
boundary (`splitAtLine()`): it finds the first word of each line from the
text's own client rects in the probe, clones the DOM range before and after the
first line that does not fit (speaker labels and italics survive), and measures
both halves. The head ends its page (`data-bk-split="head"`, no bottom margin),
the tail opens the next (`"tail"`), and a long tail splits again: its middle
piece is `"tail head"` (match it with `~=`). Until 2026-12-12 that middle piece
was overwritten to plain `"head"`; the print was right, but the structure no
longer said the page continued anything. Linux Chromium's metrics run Psalm 103
in the 10-31 Great Vespers one line onto a third page, which is how it showed. No clip, no
negative offset, no line-height arithmetic. The old clip survives as
`clipItem()`, a fallback for a block with no text to split; none of the
services measured use it. Great Vespers 10-31 went 26 → 27 half-pages (still 7
sheets), the Dec 4 Liturgy stayed 44.

`10-booklet-pagination.spec.js` now asserts the structure, not the arithmetic:
no clipped slices; every head is the last thing on its page and the next page
opens with its tail; the words of head + tail read as one run of the plain
service; no half-page overflows. Both tests fail against the old paginator.

## Two traps on the booklet page itself

**It must claim `bk-printing`.** `main.css` carries the APP's print rules, and
one of them — `body:not(.bk-printing) #bk-root { display: none !important }`,
written so the app never prints a stray booklet — hid the entire booklet on its
own page. On screen everything looked perfect; under print media the document
was empty, and an iPhone reported "Page 1 of 1", blank. The page therefore
carries `<body class="bk-printing">` permanently.

**The preview is zoomed, the print is not.** A spread is 11in (1056px) wide,
and the FIRST half-page of an imposed booklet is the back cover — frequently
blank. Unscaled on a phone that is a wall of white with the content off-screen
to the right, which reads exactly like a broken page. `#bk-sheets` gets an
inline `zoom` sized to the viewport for screen, and `@media print` resets it
with `zoom: 1 !important` (a stylesheet `!important` beats a non-important
inline style). `zoom` rather than `transform` because it reflows, so the page
keeps a correct height.

Both of these were invisible to every check that looked at the page on screen.
**Assert print media explicitly** — INV-11 exists because two blank-preview
bugs shipped without it.

## Text size (2026-12-10)

**Contract test:** `test/contracts/booklet-text-size.test.js`

The print screen has a **Text size** switch, **Standard · Large · Larger**,
under Format. It enlarges **only the pew's own text**. Readings, petitions,
the clergy's parts and the Reader's parts keep their size, so the booklet
grows only by what the people read.

**What counts as the pew's text.** A block is `.pew` when it is at body size
(no density tier) and its speaker is not `priest`, `deacon`, `bishop`,
`hierarch` or `reader`. Only `prayer`, `response`, `hymn` and `doxology` blocks qualify,
plus the print-only `.prayer.sung` verses that the pew follows on its own (see
`beatitudes-print-cues.md`). One function decides this, `isPew()` in
`public/scripts/renderer.js`, and it marks blocks only when `opts.print` is set.
The panel's markup is unchanged.

**The Reader's parts do not scale, even at body size.** The texts everyone
says are tagged `all`: in the Liturgy, the Creed, the Lord's Prayer and the
pre-Communion prayers. A `reader` block is the Reader's own part: the opening
"Amen.", Psalm 103's Glory and Alleluia, the Beatitude troparia, and the
Epistle announcement. The first version included `reader` so that Vespers'
Our Father, Trisagion prayers, "Vouchsafe" and Nunc Dimittis would grow. The
first staging test (2026-12-10) caught the Reader's "Amen." enlarged on page 1,
and the Epistle announcement was growing too, so `reader` is out. At Vespers,
those prayers are the Reader's to read and stay at 15pt. If a parish wants them
large, the fix is to tag them `all` in that parish's layer, not to widen this
rule.

A density tier already says "not the pew's to read in full", so those blocks
never scale either:

| Never scales | Why |
|---|---|
| `compact` (readings, psalmody, petitions) | spoken *to* the pew |
| `cue` ("Lord, have mercy.") | a place-marker, small on purpose |
| `fine` (silent prayer) | read privately |
| clergy exclamations, the Reader's parts | not the pew's |
| verses, rubrics, instructions, stich labels, speaker labels, headings | navigation, not text to read |

**Sizes**, measured on 2026-12-10 with the real paginator (Tyler, `tt`):

| | pew text | Great Vespers 12-12 | Liturgy 12-13 | Daily Vespers 12-09 |
|---|---|---|---|---|
| Standard | 15pt | 26 pp · 7 sheets | 48 pp · 12 sheets | 21 pp · 6 sheets |
| **Large** ×1.2 | 18pt | 30 pp · 8 sheets | 55 pp · 14 sheets | 23 pp · 6 sheets |
| **Larger** ×1.4 | 21pt | 36 pp · 9 sheets | 63 pp · 16 sheets | 26 pp · 7 sheets |

18pt is the usual definition of large print. 21pt is a clear step above it.
Larger steps cost more paper than they gain (×1.5 = 22.5pt takes the Liturgy
to 17 sheets). The sheet count on the Print button shows the cost.

**How it works.** `body.bk-size-large` / `.bk-size-larger` set
`--bk-pew-scale`, and one rule, `#bk-root .pew { font-size: calc(15pt *
var(--bk-pew-scale, 1)) }`, applies it. Line-height stays the unitless 1.75, so
the lines space out with the type. The paginator measures real heights, so it
needs no change: changing the size calls `build()`, which lays out again (and
settles any pending test print first, INV-12). The rule has no width media
query, so pagination still matches across screen widths (INV-16).

**Booklet format only.** Full pages prints `#bk-source` with the panel's
`.prayer` sizes, which change with viewport width. A scale there would not
preview what it prints. The switch is `bk-booklet-only`, and the rule is scoped
to `#bk-root`.

**Remembered on this device** (`localStorage['booklet-textSize']`), like the
printer setup: a parish that prints large prints large every week. Reader's
copy is the opposite, and is deliberately not remembered. `?size=large|larger`
opens straight into a size for one visit, without saving it.

**Not affected:** the Parish Book (`/parish-book`) renders through the same
`renderBlocks(…, {print: true})`, so it carries the `.pew` markup. But it never
sets a size class, so `.pew` computes to 15pt × 1, the size `#bk-root .prayer`
already gave it. The bound book's ≥12pt decisions stay its own.

## Invariants

- **INV-1** — duplex imposition of 8 pages is `[8|1] [2|7*] [6|3] [4|5*]`; the
  starred spreads are the backs, rotated for a long-edge flip. Folded, it reads
  1→8.
- **INV-2** — a page count that is not a multiple of four is **padded**, never
  truncated. Every content page survives imposition.
- **INV-3** — single-sided emits every front, then every back, so the stack is
  re-fed once.
- **INV-4** — the booklet builds in this document. **No popup is opened**, every
  spread reaches the DOM, and each spread is exactly two half-pages.
- **INV-5** — the booklet stylesheet does not restyle the live service panel.
- **INV-6** — a phone has a print control: a filled, labelled, full-width
  button pinned in the reader footer (≥44px, accessible name), still at hand
  deep in the service. 2026-11-29: printing is the reader's primary action on
  every screen; before that it was a floating action that covered the text,
  then a link in a top bar. The test file numbers this INV-7. Above phone
  width (2026-11-30) the same `#btn-print` moves into the pinned head's
  far-right corner after Share, the footer band is not shown, and there is
  no × (the week list stays beside the reader; Escape and Back close it).
  Never a floating button (`test/e2e/12-reader-actions.spec.js`).
- **INV-7** — Booklet is the format already chosen; Full pages (the old
  Standard print) is one tap away, never hidden.
- **INV-8** — duplex defaults **off** on a phone and **on** at a desk; one-sided
  shows the two-pass buttons. (The test file numbers this INV-9.)
- **INV-9** — printing is not clipped to one page by the app shell.
- **INV-10** — the booklet subtree is **in flow** when `print()` is called.
- **INV-11** — the booklet occupies no space on screen, before or after
  visiting the print screen.
- **INV-12** — Test sheet hands the booklet back. It borrows `#bk-sheets`, so
  the next Print, Standard print or rebuild calls `OcaBooklet.settle()` first
  (iOS may never fire `afterprint`), and `cleanup()` leaves `bk-printing` as it
  found it. Before 2026-11-30 a test print left the 8 test pages in the preview
  and stripped the class, so the next Print booklet came out blank.
- **INV-13** — the screen preview is in reading order (cover alone, then 2|3,
  4|5…) from the same nodes; print stays imposed.
- **INV-14** — one-sided prints in two passes, each only its own half.
- **INV-15** — Full pages prints the plain service on letter portrait, and
  switching back restores the booklet and its landscape rule.
- **INV-16** — every booklet element computes the same typography on a phone
  and a wide desk as at 1056px (the width a print has), and the half-page
  count matches. The paginator measures on screen, so a style a viewport media
  query changes makes the page count depend on the device: the reader's `.spk`
  was 16px on a phone and 15px at >=1280, `#bk-root .spk` never set a size,
  and the Dec 4 2026 Liturgy came out 39 half-pages from a phone and 38 from a
  desk. Pinned to 13px, what has always printed. **Any new booklet class whose
  reader rule has a width media query needs its own `#bk-root` size.**

The phone print bar, in `test/contracts/booklet-print.test.js` (numbered there):

- **INV-17** — one-sided shows one step at a time; Print fronts moves the bar
  to step 2 without changing the body's pass class; a rebuild returns to step 1.
- **INV-18** — on iOS the Landscape note is **above** the Print button, full
  size, upright; "Double-sided on" only for a two-sided printer; none for Full
  pages or a desktop.
- **INV-19** — the printer line reads Set up / "Not set up yet" until the
  dialog is answered with Done; Cancel answers nothing.
- **INV-20** — the printer dialog opens with focus on its heading, and exactly
  one answer looks pressed.
- **INV-21** — every visible control on the phone print screen is ≥ 44px tall,
  on step 1 and step 2.
- **INV-22** — a service that cannot load says so under the title, in the top
  half of the screen, with Try again after it and no preview or bar.
- **INV-23** — with iOS's margins forced over `@page` (0 to 0.5in
  top/bottom, 0 to 0.25in sides) and the PDF scaled to fit the printed sheet's
  width to the printable width, as iOS does, the fronts pass prints exactly
  half the spreads — no blank overflow pages. The text area is 4.5 x 7.35in
  (`PAGE_H`) and the two halves meet mid-sheet. Fails against both earlier sizes.
  INV-11 expects an 11 x 7.45in printed spread.
- **INV-24** — what each printed sheet side carries, left and right. Each
  half-page is identified by its TEXT (where it falls in the service), never
  `data-page` or a class; left/right and upside-down come from print-media
  geometry, sheet order from the print flow; the expected imposition is
  written out in the test. Two-sided (backs turned and not), the one-sided
  fronts and backs passes, and Full pages top to bottom. Fails against the
  `7a7801e` renderer, two-sided and fronts pass alike, with the fronts mirrored
  (`1|28` where `28|1` belongs) — the sequence a real Chromium PDF shows for
  every commit `53cb137`..`de75ecf` (and `28|1` for `b1839d9` before them),
  and a real WebKit print (`wkprint.swift`) shows for `7a7801e`.
- **INV-25** — every printed page's TEXT sits 0.5in from the fold and 0.5in
  from the paper edge. Measured from the ink (text line boxes) under print
  media, fronts and backs, never from padding or a class: no page tighter than
  0.4in on either side (glyphs reach ~0.06in past the measure), and the typical
  page's lines start 0.5in in. `de75ecf` printed 5in halves with 0.25in padding
  centred on the 11in sheet, so every page sat 0.25in from the fold and 0.75in
  from the edge: the cover printed crowded against the spine (on paper,
  2026-12-02). Halves are now the full 5.5in with 0.5in each side, as `main.css`
  gives the screen and `MEASURE_W` assumes, so no page break moves. Fails
  against `19c4d50` ("0.25in from the fold"). It also caught a second fault:
  the "← Service" link's bare `.bk-back` rule (`gap: 6px`) also styled the
  BACK sheets, which share the class, pushing each back's right page 0.06in
  off the sheet. The link rule is now `a.bk-back`.
- **INV-26** — `/booklet` sets `text-size-adjust: 100%` on `html`. iOS Safari
  enlarges text in blocks wider than the screen, and the 11in sheet is; on an
  iPhone the preview drew the 13px text ~1.4x larger than it was paginated at,
  so the bottom ~15 lines of every page fell outside its half and were clipped
  (2026-12-03, user's screenshot). Chromium does not autosize, so the test
  guards the declaration only; the clip itself was checked on a real iPhone.

## The three things that bite

**The stylesheet is scoped on purpose.** It redefines global selectors —
`.svc-head`, `.rubric`, `.svc-rule`, even `*`. Harmless in a popup; in-document
those rules would repaint the panel the user is reading the moment the file
loads. Everything lives under `#bk-root`. The corollary is that the hidden
**measuring probe must be appended inside `#bk-root`**, not to `document.body`
as the popup did, or it measures with the app's fonts and every height — and so
every page break — is wrong. INV-5 guards the first half of this; the second
half shows up as a silently wrong page count, so change it carefully.

**`#bk-root` is parked with a zero-height clip, NOT out of flow.**
`display: none` would zero every measured height, so it cannot be hidden — but
it must not be `position: fixed` or `absolute` either: **WebKit prints an
out-of-flow subtree on the first page only and does not paginate it.** Parked
at `left: -10000px`, that is exactly one empty page, which is what an iPhone
produced for a 31-sheet booklet. `height: 0; overflow: hidden` keeps the
subtree in normal flow — so it paginates — while taking no space and showing
nothing, and children keep real measurable geometry.

`#bk-root` is also `position: relative`, and that is load-bearing: `#bk-measure`
is `position: absolute`, and **an absolutely positioned element is not clipped
by an ancestor's `overflow` unless that ancestor is its containing block.**
Without it, a 53,000px measure copy escaped the clip and painted across the
page. `#bk-measure` is additionally `display: none` — it only ever supplies
`outerHTML`, never geometry, so it does not need laying out at all.

Every inline style `enterPrintState()` sets **must** be reset in `cleanup()`.
iOS frequently never fires `afterprint`, so anything left behind simply stays
on the page; a leaked `visibility: visible` put a 29,000px booklet over the
service list.

The printing geometry is additionally forced **inline from JS**
(`enterPrintState()`), not left to `@media print` alone. Relying on a media
query to un-hide the only thing being printed is a single point of failure
whose failure mode is a blank page with nothing to debug.

**`@page` is document-global and cannot be scoped.** The document declares
`size: letter; margin: 1in` for Standard print; the booklet needs
`size: 11in 8.5in; margin: 0`. The booklet rule is injected into `<head>` just
before printing and removed on `afterprint` (with a timeout fallback, because
Safari does not always fire it).

## The app shell clips print unless you stop it

`html, body { height: 100%; overflow: hidden }` is what lets the three views
scroll independently. Left in place while printing, **the output is clipped to a
single viewport-height page.** A 31-sheet booklet printed from an iPhone came
out as one empty page.

Chromium tolerates it — `page.pdf()` produced all 18 pages, and the e2e suite
was green — so this was invisible to every automated check and only showed up on
a real phone. INV-9 therefore asserts the *computed* `html`/`body` height and
overflow under print media rather than a rendered page count, so it holds on any
engine. The reset lives in the shared `@media print` block, not the booklet's:
Standard print had the same bug, and nobody could have found it while the print
button was hidden on phones.

## Testing print needs WebKit

Two separate bugs reached a real phone while every local check was green, and
both were WebKit-only:

1. the app shell clipping output to one page (INV-9);
2. the out-of-flow subtree never paginating (INV-10).

Chromium tolerated both. `page.pdf()` is Chromium-only, and
`emulateMedia({ media: 'print' })` swaps media-query evaluation **without
exercising the print layout path**, so neither reproduced either bug. WebKit is
now installed for Playwright (`npx playwright install webkit`) and is the only
local oracle for print behaviour — but note the contract tests assert computed
geometry at `print()` time rather than a rendered page count, precisely so they
fail on any engine rather than depending on which browser runs them.

## Mobile

Measured on iOS Chrome, 2026-10-10:

**iOS ignores `@page { size }`** and starts the dialog in **portrait**. Choose
Landscape by hand and the spread prints correctly. Nothing in CSS fixes this —
WebKit has never really supported `@page size` — so the print screen shows a
landscape hint, gated on `isIOS()` rather than on "is mobile", because desktop
Chromium honours the rule unaided and the hint would be noise there. **Android
is unverified**; being Chromium it is expected to honour `@page`, so it
currently gets no hint.

**Duplex defaults off on phones.** A phone user is often not at a duplexing
copier. Guessing wrong in that direction wastes a stack of paper and folds into
nonsense; guessing wrong the other way costs one toggle. The choice persists per
device in `localStorage`, so it is a one-time decision either way.

Duplex was observed failing on one printer even when selected — cause not
established. The leading theory is that the full-bleed `margin: 0` test page put
the driver into a borderless mode, which commonly disables duplex; the real
booklet has white margins inside each half-page. Worth revisiting with real
printers rather than more spiking.

## Title block and escaping (2026-11-29)

Page 1 opens with an optional parish line (`/booklet?parish=`, from the app's
Print while a parish is active), then the title and subtitle. `paginate` and
`prepare` take these as **HTML**: the Parish Book passes a `<br>` in its
subtitle, so each caller escapes its own text. `booklet.html` escapes the
`title`, `sub` and `parish` it reads from the query string; before 2026-11-29 it
did not, and a crafted `/booklet` link could run script on the site. Contract:
`test/contracts/parish-switcher.test.js` INV-9.

## Still open

- **Pagination is still measured in JavaScript at print time** and depends on
  web fonts having loaded (`document.fonts.ready` is awaited before measuring).
  `BOOKLET-CONTEXT.md` §5.2 proposes moving it server-side for determinism.
  The mobile spike showed a PDF is *not* required to print from a phone, so that
  trade is now about determinism and testability alone, not reach.
- **A real duplex print has not been checked for fold centring.** A uniform
  scale keeps the fold centred; a non-uniform one does not, and a print preview
  cannot tell them apart.
- **No WebKit check runs in CI.** Playwright here has no WebKit; the WebKit
  facts above were measured with `scripts/webkit-print/wkprint.swift` by hand.
  The e2e asserts the split structure, which holds in any engine, but a new
  WebKit-only print defect would again need that harness to see.
- **Does iOS keep Landscape between the fronts and the backs?** If so, step
  2 can drop its "Next screen" line. (The other question is answered: iOS
  turns Double-sided ON by default for a two-sided printer — hence "off" in
  the one-sided flow, 2026-11-30.)
- **The two-pass flow and the printer dialog have not met a real printer.**
  Print media was asserted in Chromium (INV-14); "face-down" is the common
  case, not a universal one.
