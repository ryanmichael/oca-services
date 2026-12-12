#!/usr/bin/env node
'use strict';

// Choir-packet diff — measures M3 (packet fidelity) from
// docs/measuring-accuracy-proposal.md.
//
// The choir director's packets are the only ground truth about what the parish
// ACTUALLY SINGS. Their OCR tags each page `[music]` or `[text]`, and the
// `[text]` pages hold complete, line-broken hymn text with the stichera
// position numbers — 104 pages and 142 hymns across the 9 packets we hold.
// `docs/choir-packets/index.json` extracts only a 4-6 word incipit from them,
// which is too little signal to identify a hymn across translations (a
// same-hymn pair scores 0.56 at 25 characters and 0.86 at full length, while
// different hymns score below 0.26 at every length). This reads the full text.
//
// TWO AXES, always reported together. Collapsing them is the mistake that made
// a first draft report 68% "absent" on a date where every hymn was present in a
// different translation:
//
//   LOCATED  — do we print this hymn at all? (register-folded similarity)
//   VERBATIM — do we print it in the parish's own wording?
//
// Printing the RIGHT hymn in OTHER words is a different problem from printing
// the WRONG hymn, and they have different owners.
//
// ALIGNMENT IS MEASURED, NOT ASSUMED. The director uses two filename
// conventions: Great Vespers sheets are named by the civil evening (our API
// date) and the two most recent Daily Vespers sheets by the CONTENT date.
// Assuming one convention reported Daily Vespers as 0/13 when it is 10/12. Each
// sheet is scored at -1, 0 and +1 and the best offset is printed.
//
//   node scripts/choir-packet-diff.js
//   node scripts/choir-packet-diff.js --service liturgy
//   node scripts/choir-packet-diff.js --sheet great-vespers-2026-10-03   # verbose
//   node scripts/choir-packet-diff.js --capture-baseline audit/packet-baseline.json
//   node scripts/choir-packet-diff.js --check audit/packet-baseline.json   # exit 2 on NEW
//   node scripts/choir-packet-diff.js --detail-json /tmp/detail.json         # every piece → block id
//
// --detail-json writes, per sheet, the render date it was aligned to and every
// piece's verdict with the block id it matched. scripts/verification-report.js
// reads it, so "checked" there has exactly one implementation: this matcher.
//
// THE BASELINE IS PER SHEET AS WELL AS PER SERVICE. An aggregate nets one
// sheet's collapse against another's gain, and a brand-new sheet could only
// ever be reported as an improvement — which is how great-vespers-2026-11-07
// reached the choir at 2/15 verbatim with every check green. A new sheet is
// now judged against the rate already accepted for its service, read from the
// baseline rather than hand-picked. See scripts/lib/packet-baseline.js.
//
// Reports: audit/reports/choir-packet-diff.md
// Read-only. Requires a server (see --http) and FAILS LOUDLY without one.

const fs   = require('fs');
const path = require('path');
const { buildBaseline, compare } = require('./lib/packet-baseline');
const { positionMarker } = require('./lib/packet-pieces');
const EXCLUSIONS = require('./lib/packet-exclusions');
const { devBaseUrl } = require('../test/_shared/port-offset.js'); // OCA_BASE_URL, else :3000 + this checkout's port offset

const ROOT        = path.resolve(__dirname, '..');
const PACKET_DIR  = path.join(ROOT, 'docs', 'choir-packets');
const REPORT_DIR  = path.join(ROOT, 'audit', 'reports');

// A hymn is LOCATED at this register-folded trigram similarity. Calibrated
// against same-hymn/different-hymn pairs: same-hymn p05 = 0.76 at 60+
// characters, different-hymn p95 = 0.16. 0.55 sits in the gap with margin on
// both sides. Re-derive with --calibrate if the corpus changes materially.
const LOCATED_MIN  = 0.55;
const VERBATIM_MIN = 0.92;

// Short pieces carry too little signal; below this a score is noise.
const MIN_LETTERS = 60;

const SECTION_FURNITURE =
  /^(?:\d+|[ivx]+|soprano|alto|tenor|bass|common chant|©.*|all other rights.*|.*orthodox church in america.*)$/i;

// Engraver's furniture that survives the [text] page classifier: a chant
// attribution, a Menaion date heading, a pronunciation gloss. Printed on the
// page, sung by nobody. Counting them as unmatched hymns made the Liturgy
// sheets look emptier than they are.
const LINE_FURNITURE = [
  /\b(?:Znamenny|Obikhod|Imperial (?:Chapel|Court)|Common|Kievan|Valaam|Byzantine)\s+Chant\b/i,
  /\barr\.?\s+(?:from|by)\b|\batt\.?\s+(?:from|by)\b/i,
  /^Menaion:\s/i,
  /^\*?\s*Pronounced:/i,
  // A running date heading repeated at the top of every page of a Menaion
  // section: "November 8: Ss. Michael & Gabriel and all the Bodiless Hosts".
  // Same class as ^Menaion: above, different shape. The 11-07 Great Vespers
  // sheet carries it on four pages; each one opened a phantom `?` piece that
  // could never match a hymn, and the four dragged that sheet's located rate
  // down far enough to trip the pre-push ratchet with nothing wrong in the
  // render. Found 2026-11-06.
  /^[A-Z][a-z]+ \d{1,2}:\s+\S/,
];

// NOTE: there is deliberately NO de-syllabification step. A score prints
// "Con-stant Advocate before the Cre - a tor", which looks like it needs
// rejoining — but every comparison below ends in letters(), which strips all
// non-alpha from BOTH sides, so "Cre - a tor" and "Creator" are already
// identical. A rejoin step was written, measured as a no-op, and removed.

function parseArgs(argv) {
  const args = { http: devBaseUrl(), translation: 'st-john-damascus-tyler',
                 service: null, sheet: null, pieces: false, captureBaseline: null, check: null, detailJson: null,
                 shifts: [-1, 0, 1] };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--http') args.http = argv[++i];
    else if (a === '--translation') args.translation = argv[++i];
    else if (a === '--service') args.service = argv[++i];
    else if (a === '--sheet') args.sheet = argv[++i];
    else if (a === '--pieces') args.pieces = true;
    else if (a === '--no-shift') args.shifts = [0];
    else if (a === '--capture-baseline') args.captureBaseline = argv[++i];
    else if (a === '--check') args.check = argv[++i];
    else if (a === '--detail-json') args.detailJson = argv[++i];
    else if (a === '--help' || a === '-h') { usage(); process.exit(0); }
    else { console.error(`unknown argument: ${a}`); usage(); process.exit(1); }
  }
  return args;
}

function usage() {
  console.log(fs.readFileSync(__filename, 'utf8')
    .split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
}

// ── text comparison ────────────────────────────────────────────────────────

const letters = (s) => String(s || '').toLowerCase().replace(/[^a-z]+/g, '');

// Fold the register so thee/thou vs you is not counted as a content
// difference. The packets are in the parish's modern English; our stored text
// may be either.
const FOLD = [
  [/\bthou\b/g, 'you'], [/\bthee\b/g, 'you'], [/\bthy\b/g, 'your'],
  [/\bthine\b/g, 'your'], [/\bye\b/g, 'you'], [/\bdidst\b/g, 'did'],
  [/\bhast\b/g, 'have'], [/\bhath\b/g, 'has'], [/\bart\b/g, 'are'],
  [/\bwast\b/g, 'were'], [/\bdost\b/g, 'do'], [/\bshalt\b/g, 'shall'],
];
const fold = (s) => letters(FOLD.reduce((a, [re, to]) => a.replace(re, to),
  String(s || '').toLowerCase().replace(/[^a-z' ]+/g, ' ')));

const { wordHunks } = require('./lib/word-hunks');   // reported per match; see that file

function trigrams(s) {
  const t = new Set();
  for (let i = 0; i + 3 <= s.length; i++) t.add(s.slice(i, i + 3));
  return t;
}
/** Dice similarity on character trigrams, 0..1 — survives word order. */
function dice(a, b) {
  const A = trigrams(a), B = trigrams(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const g of A) if (B.has(g)) n++;
  return (2 * n) / (A.size + B.size);
}

// ── packet reading ─────────────────────────────────────────────────────────

/** The `[text]` page bodies of one OCR file. */
function textPages(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const re = /--- page (\d+) \[(\w+)\] ---/g;
  const marks = [];
  let m;
  while ((m = re.exec(raw))) marks.push({ page: +m[1], kind: m[2], end: re.lastIndex, at: m.index });
  const out = [];
  for (let i = 0; i < marks.length; i++) {
    if (marks[i].kind !== 'text') continue;
    out.push(raw.slice(marks[i].end, i + 1 < marks.length ? marks[i + 1].at : raw.length));
  }
  return out;
}

/**
 * A [text] page is a run of hymns separated by a bare position number
 * (6,5,4,3,2,1 — the stichera count down) or a Glory / Both-now heading.
 */
function hymnPieces(body) {
  const lines = body.split('\n').map(l => l.trim());
  const pieces = [];
  let cur = null;
  const flush = () => { if (cur && cur.text.length) pieces.push(cur); };
  for (const l of lines) {
    if (!l) continue;
    // The stichera count-down marker. A bare "6" on the OCA *text* sheets, but
    // "(6).", "(5).-" or "(4)" on the engraved-music sheets — parenthesised,
    // with whatever stray punctuation the scanner reads off the staff. Matching
    // only the bare form collapsed all six Archangel stichera of
    // great-vespers-2026-11-07 into ONE piece, which can never score verbatim
    // against a single rendered hymn: the sheet sat at 2/15 verbatim no matter
    // what we printed. Found 2026-11-07 while fixing that date.
    // See scripts/lib/packet-pieces.js for the two printed forms and why the
    // parenthesised one must carry its parentheses.
    const mark = positionMarker(l);
    if (mark) { flush(); cur = { marker: mark, text: [] }; continue; }
    if (/^(glory|both now)/i.test(l) && l.length < 24) {
      flush();
      cur = { marker: /both/i.test(l) ? 'Now' : 'Glory', text: [] };
      continue;
    }
    if (!/[a-z]{3}/.test(l)) continue;             // all-caps headings and staff marks
    if (SECTION_FURNITURE.test(l)) continue;
    if (!cur) cur = { marker: '?', text: [] };
    cur.text.push(l);
  }
  flush();
  return pieces
    .map(p => ({
      marker: p.marker,
      text: p.text.filter(l => !LINE_FURNITURE.some(re => re.test(l))).join(' '),
    }))
    .filter(p => letters(p.text).length >= MIN_LETTERS);
}

/** Every dated, in-scope OCR sheet we hold. */
function sheets() {
  const out = [];
  if (!fs.existsSync(PACKET_DIR)) return out;
  for (const d of fs.readdirSync(PACKET_DIR)) {
    const dir = path.join(PACKET_DIR, d, 'ocr');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      const m = f.match(/^(great-vespers|daily-vespers|vespers|liturgy)-(\d{4}-\d{2}-\d{2})\.txt$/);
      if (m) out.push({ file: path.join(dir, f), name: f.replace('.txt', ''),
                        service: m[1], date: m[2], packet: d });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ── rendering ──────────────────────────────────────────────────────────────

const shiftDate = (d, n) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

async function renderHymns(args, service, date) {
  const isLiturgy = service === 'liturgy';
  const u = new URL(`${args.http}/api/${isLiturgy ? 'liturgy' : 'service'}`);
  u.searchParams.set('date', date);
  if (!isLiturgy) u.searchParams.set('service', 'vespers');
  if (args.translation) u.searchParams.set('translation', args.translation);
  let r;
  try { r = await fetch(u); }
  catch (_) { throw new Error(`cannot reach ${args.http} — start the server (node server.js) first`); }
  if (!r.ok) return null;
  const j = await r.json();
  return (j.blocks || []).filter(b => b.type === 'hymn' && String(b.text || '').length > 40);
}

/**
 * The longest run of hymns that are in the packet's order.
 *
 * Someone following the service on our page loses their place when the hymns
 * are sequenced differently from the way the choir sings them, even if every
 * hymn is present and correctly worded. That is a distinct failure from a wrong
 * or missing hymn, and it is what shipped green on 2026-07-12 when four
 * Resurrection troparia sat two stichoi late and a human caught it mid-Liturgy
 * (see feedback_assert_structure_not_labels).
 *
 * Longest increasing subsequence of the matched block positions: of N located
 * hymns, how many form a correctly-ordered run. N means perfect order.
 */
function inOrderRun(positions) {
  if (!positions.length) return 0;
  const tails = [];
  for (const p of positions) {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tails[mid] <= p) lo = mid + 1; else hi = mid; }
    tails[lo] = p;
  }
  return tails.length;
}

/** Best match for one piece within one pool of rendered blocks. */
function bestMatch(piece, hymns) {
  const pf = fold(piece.text);
  let score = 0, block = null, idx = -1;
  for (let i = 0; i < hymns.length; i++) {
    const s = dice(pf, fold(hymns[i].text));
    if (s > score) { score = s; block = hymns[i]; idx = i; }
  }
  return { score, block, idx };
}

/**
 * Score one sheet's pieces against its own service, and — separately — against
 * the OTHER service.
 *
 * ── WHY THE SECOND POOL EXISTS (2026-10-06) ──────────────────────────────────
 *
 * The first version attributed a piece to a service by the sheet's FILENAME, and
 * reported Divine Liturgy at 11 of 67 located, 0 verbatim. That number was
 * mostly an artifact. The director's `liturgy-*.pdf` files are WEEKEND packets:
 * they carry Saturday-evening Great Vespers material alongside the Sunday
 * Liturgy. Of the ~48 unmatched Liturgy pieces, most matched our VESPERS render
 * at 0.90–1.00 — they were never Liturgy content at all.
 *
 * So a piece's service is resolved by EVIDENCE, like its date offset already is.
 * `crossService` is not a defect count: it is the packet mixing two services,
 * which is how the director actually prepares a weekend. Reporting it separately
 * keeps "we do not print this" distinct from "this is not this service's text".
 *
 * ── THE LIMIT OF THIS, STATED ────────────────────────────────────────────────
 *
 * Some texts legitimately belong to BOTH services — a resurrectional troparion
 * is sung at Vespers and again at Liturgy. If our Liturgy render omits one and
 * our Vespers has it, this excuses a real Liturgy gap. So the located rate is an
 * UPPER bound and the filename-only rate is a LOWER one: Liturgy is somewhere
 * between 31% (crediting every cross-service match) and 17% (crediting none).
 * Narrowing it needs per-section attribution from the packet, which the OCR does
 * not currently carry. Do not quote 31% as precise.
 */
function scoreAgainst(pieces, hymns, otherHymns = []) {
  let located = 0, verbatim = 0, crossService = 0;
  const misses = [];
  const detail = [];             // every piece, matched or not — for --pieces
  const positions = [];          // index in OUR render, in PACKET order
  for (const p of pieces) {
    const own = bestMatch(p, hymns);
    if (own.score >= LOCATED_MIN) {
      located++;
      positions.push(own.idx);
      const v = dice(letters(p.text), letters(own.block.text));
      if (v >= VERBATIM_MIN) verbatim++;
      const wd = wordHunks(p.text, own.block.text);
      detail.push({ marker: p.marker, verdict: v >= VERBATIM_MIN ? 'verbatim' : 'located',
                    score: +own.score.toFixed(2), vscore: +v.toFixed(2), sha: EXCLUSIONS.shaOf(p.text),
                    matched: own.block.id, head: p.text.slice(0, 60), hunks: wd.hunks, words: wd.words });
      continue;
    }
    const other = bestMatch(p, otherHymns);
    if (other.score >= LOCATED_MIN) {
      crossService++;
      detail.push({ marker: p.marker, verdict: 'other-service', score: +own.score.toFixed(2),
                    vscore: 0, sha: EXCLUSIONS.shaOf(p.text),
                    matched: other.block.id, head: p.text.slice(0, 60) });
      continue;
    }
    detail.push({ marker: p.marker, verdict: 'MISS', score: +own.score.toFixed(2),
                  vscore: 0, sha: EXCLUSIONS.shaOf(p.text), matched: null, head: p.text.slice(0, 60) });
    misses.push({
      marker: p.marker,
      score: +own.score.toFixed(2),
      otherScore: +other.score.toFixed(2),
      head: p.text.slice(0, 70),
    });
  }
  return {
    located, verbatim, crossService, misses, detail,
    inOrder: inOrderRun(positions), positions,
    // The denominator that matters: pieces this service is actually responsible
    // for. A Vespers hymn printed in a weekend Liturgy packet is not a Liturgy
    // miss, so counting it against Liturgy understates the service.
    own: pieces.length - crossService,
  };
}

// ── main ───────────────────────────────────────────────────────────────────

(async () => {
  const args = parseArgs(process.argv);

  // Pieces the packet prints but the service does not sing. Loaded once and
  // VALIDATED before anything is excluded: a malformed list that silently
  // excludes nothing would read as a clean corpus, and one that silently
  // excluded everything would read cleaner still. See
  // scripts/lib/packet-exclusions.js for what this file is held to.
  let exclusions = { sheets: {} };
  const EXCL_PATH = path.join(ROOT, 'audit', 'packet-exclusions.json');
  if (fs.existsSync(EXCL_PATH)) {
    try { exclusions = JSON.parse(fs.readFileSync(EXCL_PATH, 'utf8')); }
    catch (e) {
      console.error(`FATAL: cannot parse ${path.relative(ROOT, EXCL_PATH)}: ${e.message}`);
      process.exit(1);
    }
    const problems = EXCLUSIONS.validate(exclusions);
    if (problems.length) {
      console.error(`FATAL: ${path.relative(ROOT, EXCL_PATH)} is malformed:`);
      problems.forEach(x => console.error(`  - ${x}`));
      process.exit(1);
    }
  }

  let all = sheets();
  if (args.service) all = all.filter(s => s.service === args.service ||
    (args.service === 'vespers' && /vespers/.test(s.service)));
  if (args.sheet)   all = all.filter(s => s.name === args.sheet);

  if (!all.length) {
    console.error('No dated in-scope OCR sheets found under docs/choir-packets/*/ocr/.');
    console.error('Run `npm run choir:ocr` to backfill, or check --service/--sheet.');
    process.exit(1);
  }

  // ── Score every sheet, choosing alignment per sheet ──────────────────────
  // The service a weekend packet's other half belongs to. A `liturgy-*` sheet
  // carries Saturday-evening Vespers; a `*-vespers-*` sheet can carry the next
  // morning's Liturgy. Resolved by evidence, not assumed from the filename.
  const otherServiceOf = (svc) => (svc === 'liturgy' ? 'vespers' : 'liturgy');

  const rows = [];
  const staleAll = [];
  for (const s of all) {
    const allPieces = textPages(s.file).flatMap(hymnPieces);
    // Excluded BEFORE scoring, so an unsung hymn is not a miss and does not sit
    // in the denominator either. A stale entry is collected, never shrugged off.
    const { kept: pieces, excluded, stale } = EXCLUSIONS.applyTo(s.name, allPieces, exclusions);
    stale.forEach(e => staleAll.push({ sheet: s.name, ...e }));
    const other = otherServiceOf(s.service);
    let best = { located: -1, verbatim: 0, crossService: 0, misses: [], shift: 0, inOrder: 0,
                 own: pieces.length };
    for (const n of args.shifts) {
      const hymns = await renderHymns(args, s.service, shiftDate(s.date, n));
      if (!hymns) continue;
      // The other service's own window: Vespers for a Sunday Liturgy is sung the
      // evening before, so look back as well as at the same day.
      const otherPool = [];
      for (const k of [n - 1, n, n + 1]) {
        const h = await renderHymns(args, other, shiftDate(s.date, k));
        if (h) otherPool.push(...h);
      }
      const r = scoreAgainst(pieces, hymns, otherPool);
      // TIE-BREAK (2026-12-11). Shifts are tried in [-1, 0, +1] order and this
      // used to be a bare `>`, so on any tie the FIRST shift won: five Liturgy
      // sheets that matched nothing at every offset (07-12, 08-02, 09-13, 10-18,
      // 11-22) were scored against SATURDAY's Liturgy. A tie on located is broken
      // by verbatim, then by the smaller offset — the sheet's own date wins
      // unless the evidence says otherwise.
      if (r.located > best.located ||
          (r.located === best.located &&
           (r.verbatim > best.verbatim ||
            (r.verbatim === best.verbatim && Math.abs(n) < Math.abs(best.shift))))) {
        best = { ...r, shift: n };
      }
    }
    rows.push({ ...s, pieces: pieces.length, ...best, pieceTexts: pieces,
                excluded, printed: allPieces.length });
  }

  if (!rows.some(r => r.pieces > 0)) {
    console.error('FATAL: no sheet yielded any hymn text — the OCR page tags or the page');
    console.error('layout changed, and every sheet would score 0. Inspect the OCR.');
    process.exit(1);
  }

  // ── Falsification, before any number is reported ─────────────────────────
  // A comparison that matches an unrelated date as well as the right one is
  // measuring nothing. The control is the BEST-SCORING sheet in this selection,
  // not the first one: picking the first made `--service liturgy` abort on its
  // own real 0/5, which is a finding about Liturgy, not about the matcher.
  const probe = rows.reduce((a, b) => (b.located > a.located ? b : a), rows[0]);
  const alienDate  = shiftDate(probe.date, 180);
  const alienHymns = await renderHymns(args, probe.service, alienDate);
  const alien = alienHymns ? scoreAgainst(probe.pieceTexts, alienHymns).located : 0;
  console.log(`falsification: ${probe.name} (best in selection) vs its own date ` +
              `-> ${probe.located}/${probe.pieces} located;`);
  console.log(`               vs an unrelated date (${alienDate}) -> ${alien}/${probe.pieces}`);
  if (probe.located <= 0) {
    console.error('FATAL: no sheet in this selection matched anything, so the matcher could');
    console.error('not be validated here. Run without --service/--sheet to validate it, then');
    console.error('narrow — a universal zero is a finding only once the matcher is known good.');
    process.exit(1);
  }
  if (alien >= probe.located) {
    console.error('FATAL: the matcher scores an unrelated date as well as the right one.');
    process.exit(1);
  }
  console.log('the comparison can fail — reporting.\n');

  if (args.sheet) {
    const r = rows[0];
    console.log(`--- ${r.name} (alignment ${r.shift > 0 ? '+' : ''}${r.shift}) ---`);
    console.log(`pieces ${r.pieces} · other service ${r.crossService} · this service ${r.own} · located ${r.located} · in order ${r.inOrder} · verbatim ${r.verbatim}`);
    if (r.excluded?.length)
      console.log(`excluded ${r.excluded.length} of ${r.printed} printed — not appointed: ` +
                  r.excluded.map(e => e.reason).join(', '));
    console.log(`our render positions, in packet order: ${JSON.stringify(r.positions)}`);
    if (args.pieces) {
      // Every piece the sheet carries, with what it matched. This is what the
      // exclusions list is curated FROM: an entry must be defensible against a
      // named piece, not against an impression of the scan.
      console.log('\nevery piece on this sheet:');
      for (const d of (r.detail || [])) {
        const tag = d.verdict === 'MISS' ? 'MISS        '
                  : d.verdict === 'verbatim' ? 'verbatim    '
                  : d.verdict === 'other-service' ? 'other-svc   ' : 'located-only';
        console.log(`  [${String(d.marker).padStart(5)}] ${tag} loc=${d.score} vb=${d.vscore} ` +
                    `sha=${d.sha} ${(d.matched || '-').padEnd(20)} "${d.head}"`);
      }
      if (r.excluded?.length) {
        console.log('\nexcluded as not appointed:');
        for (const e of r.excluded) console.log(`  [${e.reason}] "${e.head}"  (${e.citation})`);
      }
      return;
    }
    for (const m of r.misses) console.log(`  not located [${m.marker}] best=${m.score}  "${m.head}"`);
    return;
  }

  // ── Aggregate ───────────────────────────────────────────────────────────
  const GROUPS = [['Great Vespers', 'great-vespers'], ['Daily Vespers', 'daily-vespers'],
                  ['Vespers (unlabelled)', 'vespers'], ['Divine Liturgy', 'liturgy']];
  for (const r of rows) delete r.pieceTexts;
  const agg = (rs) => rs.reduce((a, r) => ({
    sheets: a.sheets + 1, pieces: a.pieces + r.pieces,
    own: a.own + (r.own ?? r.pieces),
    crossService: a.crossService + (r.crossService || 0),
    located: a.located + Math.max(0, r.located), verbatim: a.verbatim + (r.verbatim || 0),
    inOrder: a.inOrder + (r.inOrder || 0),
  }), { sheets: 0, pieces: 0, own: 0, crossService: 0, located: 0, verbatim: 0, inOrder: 0 });

  const L = [];
  L.push(`# Choir-packet diff — ${new Date().toISOString()}`);
  L.push('');
  L.push(`Translation ${args.translation || '(default)'} · via ${args.http}`);
  L.push('');
  L.push('Measures M3 (packet fidelity) from `docs/measuring-accuracy-proposal.md`.');
  L.push('The packets are the only ground truth about what the parish actually sings.');
  L.push('');
  L.push('**LOCATED** = we print that hymn at all. **VERBATIM** = in the parish\'s wording.');
  L.push('Printing the right hymn in other words is a different problem from the wrong hymn.');
  L.push('');
  L.push('| sheet | align | printed | excluded | hymns on it | other service | this service | located | in order | verbatim |');
  L.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows)
    L.push(`| \`${r.name}\` | ${r.shift > 0 ? '+' : ''}${r.shift} | ${r.printed} | ${r.excluded.length || ''} | ${r.pieces} | ${r.crossService} | ${r.own} | ${r.located} | ${r.inOrder} | ${r.verbatim} |`);
  L.push('');
  L.push('## by service');
  L.push('');
  L.push('| service | sheets | hymns on sheets | belong to the other service | this service must print | located | in order | verbatim |');
  L.push('|---|---|---|---|---|---|---|---|');
  const summary = {};
  for (const [label, key] of GROUPS) {
    const rs = rows.filter(r => r.service === key);
    if (!rs.length) continue;
    const a = agg(rs);
    summary[key] = a;
    // Rates are over `own` — the pieces this service is actually responsible
    // for — never over every piece printed in the packet.
    const p = (n) => a.own ? `${n} (${(100 * n / a.own).toFixed(0)}%)` : String(n);
    L.push(`| ${label} | ${a.sheets} | ${a.pieces} | ${a.crossService} | ${a.own} | ${p(a.located)} | ${p(a.inOrder)} | ${p(a.verbatim)} |`);
    const exc = rs.reduce((n, r) => n + r.excluded.length, 0);
    console.log(`${label.padEnd(15)} sheets ${String(a.sheets).padStart(2)} · on sheets ${String(a.pieces).padStart(3)} · ` +
                (exc ? `excluded ${String(exc).padStart(2)} · ` : '') +
                `other svc ${String(a.crossService).padStart(3)} · this svc ${String(a.own).padStart(3)} · ` +
                `located ${p(a.located)} · in order ${p(a.inOrder)} · verbatim ${p(a.verbatim)}`);
  }
  const total = agg(rows);
  summary._all = total;
  L.push(`| **ALL** | ${total.sheets} | ${total.pieces} | ${total.crossService} | ${total.own} | ${total.located} | ${total.inOrder} | ${total.verbatim} |`);
  L.push('');
  L.push('## alignment chosen, by service');
  L.push('');
  L.push('The director uses more than one filename convention; the offset is measured.');
  L.push('');
  for (const [label, key] of GROUPS) {
    const rs = rows.filter(r => r.service === key);
    if (!rs.length) continue;
    const c = {};
    rs.forEach(r => c[r.shift] = (c[r.shift] || 0) + 1);
    L.push(`- ${label}: \`${JSON.stringify(c)}\``);
  }
  L.push('');
  L.push('## pieces excluded as NOT APPOINTED');
  L.push('');
  L.push('From `audit/packet-exclusions.json`. A packet page is a library; the');
  L.push('director strikes what the rubric does not reach, and OCR cannot see pen.');
  L.push('Every entry is content-addressed and carries a citation into the scan.');
  L.push('');
  const anyExcluded = rows.some(r => r.excluded.length);
  if (!anyExcluded) L.push('_none_');
  for (const r of rows) {
    if (!r.excluded.length) continue;
    L.push(`### \`${r.name}\``);
    for (const e of r.excluded) L.push(`- **[${e.reason}]** "${e.head}" — ${e.citation}`);
    L.push('');
  }
  L.push('');
  L.push('## hymns the packet appoints that we did not locate');
  L.push('');
  for (const r of rows) {
    if (!r.misses || !r.misses.length) continue;
    L.push(`### \`${r.name}\``);
    for (const m of r.misses) L.push(`- [${m.marker}] best=${m.score} — "${m.head}"`);
    L.push('');
  }

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const reportPath = path.join(REPORT_DIR, 'choir-packet-diff.md');
  fs.writeFileSync(reportPath, L.join('\n'));
  console.log(`Report: ${path.relative(ROOT, reportPath)}`);

  if (args.detailJson) {
    const out = {
      generatedAt: new Date().toISOString(),
      translation: args.translation,
      http: args.http,
      sheets: rows.map(r => ({
        name: r.name, service: r.service, date: r.date, packet: r.packet,
        shift: r.shift, renderDate: shiftDate(r.date, r.shift),
        pieces: r.pieces, own: r.own, located: r.located, verbatim: r.verbatim,
        detail: (r.detail || []).map(d => ({ marker: d.marker, verdict: d.verdict, matched: d.matched,
                                              score: d.score, vscore: d.vscore, sha: d.sha,
                                              hunks: d.hunks, words: d.words })),
      })),
    };
    fs.writeFileSync(args.detailJson, JSON.stringify(out, null, 2) + '\n');
    console.log(`Detail written: ${args.detailJson} (${rows.length} sheets)`);
  }

  if (args.captureBaseline) {
    const baseline = buildBaseline(summary, rows);
    fs.writeFileSync(args.captureBaseline, JSON.stringify(baseline, null, 2) + '\n');
    console.log(`Baseline written: ${args.captureBaseline} (${rows.length} sheets)`);
    return;
  }

  if (args.check) {
    let base;
    try { base = JSON.parse(fs.readFileSync(args.check, 'utf8')); }
    catch (e) { console.error(`cannot read baseline ${args.check}: ${e.message}`); process.exit(1); }

    // Two scopes, always both: the per-service aggregate AND the sheet. An
    // aggregate holds still while one sheet collapses and another improves,
    // and a NEW sheet used to be unfailable by construction — that is how
    // great-vespers-2026-11-07 shipped at 2/15 verbatim. See
    // scripts/lib/packet-baseline.js.
    const { worse, better, notes } = compare(summary, rows, base);

    // A stale exclusion is a FINDING, not a shrug. An entry that matches no
    // piece has stopped applying — the OCR changed, the sheet was re-filed, or
    // the sha was wrong — and a list that silently stops applying is worse
    // than no list at all.
    for (const e of staleAll)
      worse.push(`${e.sheet}: exclusion "${e.incipit}" matches no piece — it has gone stale ` +
                 `(re-read the scan and refresh its sha256, or delete the entry)`);

    if (notes.length) {
      console.log('\nnotes:');
      notes.forEach(l => console.log(`  . ${l}`));
    }
    if (better.length) {
      console.log('\nimproved since baseline (refresh it when convenient):');
      better.forEach(l => console.log(`  - ${l}`));
    }
    if (worse.length) {
      console.error(`\n[choir-packet-diff] FAIL — ${worse.length} regression(s):`);
      worse.forEach(l => console.error(`  + ${l}`));
      process.exit(2);
    }
    console.log('\n[choir-packet-diff] OK — no regression against baseline.');
  }
})().catch(err => { console.error(err.message); process.exit(1); });
