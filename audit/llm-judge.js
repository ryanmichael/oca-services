#!/usr/bin/env node
'use strict';

// LLM-as-judge: compare an assembled service against the canonical OCA
// reference DOCX for the same date, flag discrepancies via Claude. This
// catches the semantic bugs the rule-based auditor can't see — translation
// nuance, missing rubrical phrases, subtle ordering issues — at ~$0.005/date.
//
// Usage:
//   ANTHROPIC_API_KEY=sk-ant-... node audit/llm-judge.js --date 2026-05-31
//   node audit/llm-judge.js --date 2026-05-31 --service liturgy --http http://localhost:3000

const fs   = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const Anthropic = require('@anthropic-ai/sdk');
const { devBaseUrl } = require('../test/_shared/port-offset.js'); // OCA_BASE_URL, else :3000 + this checkout's port offset

// Load .env at repo root if present (no dependency on dotenv).
(() => {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const [, k, vRaw] = m;
    if (process.env[k]) continue;
    process.env[k] = vRaw.replace(/^['"]|['"]$/g, '');
  }
})();

// Sonnet 4.6 — Haiku 4.5 wasn't reliable enough on liturgical reasoning
// (1 false positive per clean date even after prompt tightening). Sonnet
// brings noticeably better domain knowledge at ~3x the cost (~$0.015/run).
// Adaptive thinking lets the model decide when to reason carefully; medium
// effort balances quality vs. token usage for a per-date audit.
const MODEL = 'claude-sonnet-4-6';

// Deliberate divergences from the OCA published text, loaded from data so a
// decision is recorded once and every consumer sees the same list. This matters
// more since 2026-08-09, when the auto-fix leg started actually running: a
// recurring false positive is no longer noise in a report, it is a pull request
// that reverts a decision the parish made.
const KNOWN_DIVERGENCES = (() => {
  try {
    const raw = JSON.parse(fs.readFileSync(
      path.join(__dirname, 'judge-known-divergences.json'), 'utf8'));
    return Array.isArray(raw.divergences) ? raw.divergences : [];
  } catch (_) {
    return [];
  }
})();

function renderDivergences(list) {
  if (!list.length) return '';
  const body = list.map(d =>
    `- [${d.scope}] OURS: ${d.ours}\n  REFERENCE: ${d.reference}\n  WHY THIS IS DELIBERATE: ${d.why}`
  ).join('\n');
  return `\n\nDELIBERATE DIVERGENCES — the assembled output is CORRECT in each of these and a finding must NOT be raised:\n${body}\n\nThese are decisions, not defects. Do not report them, and do not report near-misses of them either — a wording difference confined to the words named above is the same decision.`;
}

const SYSTEM_PROMPT = `You are an expert in Orthodox Christian liturgical practice and OCA English-language service translations.

You will receive:
1. The OCA published service text for a date (extracted from a DOCX, may include Vespers, Matins, and Liturgy)
2. The assembled output of a service-text generator (block-by-block dump) for ONE specific service

CRITICAL SCOPE NOTE: the assembled output covers ONE service at a time (vespers OR matins OR liturgy). The reference DOCX typically contains the FULL Saturday-night Vigil (Vespers + Matins) followed by the Divine Liturgy on Sunday morning, all in one document. You MUST ignore reference sections that are not part of the service being audited.

When auditing a Divine Liturgy:
- IGNORE reference sections: "Lord I Call", "Aposticha", "Litya", "Old Testament Readings", "(at Great Vespers)", "(at Vigil)" — these are Vespers.
- IGNORE: "Matins Gospel", "Matins Prokeimenon", "Praises", "Antiphons of Degrees", "Polyeleos" — these are Matins.
- AUDIT: antiphons (First/Second/Third), Trisagion, Liturgy Prokeimenon, Epistle, Alleluia, Gospel, megalynarion ("Instead of 'It is truly meet'"), Communion Hymn, Liturgy Troparia/Kontakia.

Identify SPECIFIC, ACTIONABLE discrepancies in the audited service. Focus on:
- Wrong, missing, or extra sections within the audited service
- Substitutions not applied (e.g., baptismal Trisagion on Pentecost/Bright Week/Nativity/Theophany)
- Translation mode mismatches — ONLY flag if the assembled text clearly uses "you/your" where OCA uses "thee/thy". READ the assembled text carefully before flagging.
- Wrong or missing feast labels
- Wrong troparion text, wrong communion hymn, wrong megalynarion

DO NOT flag:
- Whitespace, formatting, or capitalization differences
- Verse numbering differences
- Section-name synonyms ("Lauds" vs "The Praises", "Aposticha" vs "Apostichon")
- Music notation marks (// or ^ in OCA published text)
- Reference document header/footer ("Department of Liturgical Music…", page numbers)
- Missing optional rubrics that are bracketed in the reference

Known assembler conventions — DO NOT flag any of these as bugs:
- VESPERS LIC RESURRECTIONAL SET: when the Octoechos data for a tone ships only 6 resurrectional stichera but the slot count is 7 (Sunday Great Vespers with 3 saint stichera), the first sticheron is intentionally sung twice (at the V.10 and V.9 verses). This is OCA convention for tones whose source has 6 hymns. If the assembled output repeats the first sticheron at the first two verse positions, this is correct.
- VESPERS DISMISSAL THEOTOKION: the Dismissal Theotokion is keyed by the RESURRECTIONAL TROPARION TONE, not by an OCA reference table's published tone. If our resurrectional troparion is Tone 2, the Dismissal Theotokion is the Tone 2 ("All beyond thought, all most glorious…") even if the reference DOCX shows a different tone's Theotokion. Do not flag a tone disagreement here.
- SUNDAY LITURGY KONTAKIA: the Resurrection Kontakion LEADS, and is then followed by "Glory: <principal saint or patron>" and "Now-and-ever: <the feast window's kontakion, or else the 'Protection of Christians...' Theotokion-Kontakion>". Inside an afterfeast / forefeast / leavetaking the feast's own kontakion takes "Now and ever..." and NO Theotokion-Kontakion is printed — this matches the OCA order (see 2026-0823 and 2026-0208). Do not flag the Theotokion-Kontakion's absence on a feast-window Sunday, and do not flag the Resurrection Kontakion's presence on any Sunday.
- SAINT-SPECIFIC vs GENERAL-TEMPLATE TROPARION: many saints have a PROPER troparion (Tone-N, podoben-tagged, addressing the specific saint by name and biography) that the OCA Service Book sometimes substitutes with the general martyr/hierarch/monastic template ("Thy holy martyr [N], O Lord, through his sufferings…"). When the assembled output uses a Tone-X proper saint troparion and the reference uses the Tone-4 general martyr template, do NOT flag this — both are valid OCA Service Book entries and our DB prefers the proper text when available.

Common afterfeast / festal substitutions (do NOT flag these):
- During an afterfeast, the post-Communion "We have seen the true Light" is replaced by the festal troparion (e.g., during the Ascension afterfeast, the Ascension troparion "Thou didst ascend in glory" is sung in its place).
- The dismissal Magnify hymn ("Magnify, O my soul…") changes per feast — different text on Ascension, Pentecost, Theophany, etc.
- The megalynarion ("Instead of 'It is truly meet'") changes per feast.

Output format: a JSON array of findings. Each finding:
{
  "severity": "high" | "medium" | "low",
  "section": "<liturgical section name>",
  "issue": "<one-sentence description of the discrepancy>",
  "hint": "<where to look in the code, if obvious — else omit>"
}

If clean, return [].

Be conservative. False positives erode trust faster than missed catches build it. When in doubt about whether something is intentional, do NOT flag.

CRITICAL self-check before emitting each finding: re-read your own "issue" text. If the issue contains phrases like "matches the reference", "is correct", "correctly uses", "this is correct for", "appears to be labeling confusion in the reference itself" — DELETE the finding. If after reasoning you conclude the assembled output is correct or the discrepancy is in the reference document's labeling rather than in the assembled output, the finding should not be in the array. Only include findings where you are confident the assembled output is wrong.` + renderDivergences(KNOWN_DIVERGENCES);

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) { args[key] = true; }
    else { args[key] = next; i++; }
  }
  return args;
}

function compactDate(date) {
  return date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1-$2$3');
}

async function fetchAssembled(httpBase, service, date) {
  const endpoint = service === 'vespers' ? 'service' : service;
  const r = await fetch(`${httpBase}/api/${endpoint}?date=${date}`);
  if (!r.ok) return null;
  return await r.json();
}

function findLocalReference(date) {
  const ymd = compactDate(date);
  // Order-of-services FIRST. The two OCA publications answer different
  // questions: the order gives the SHAPE (how many stichera and in what split,
  // whether a Litya is served, which prokeimenon), the service texts give the
  // WORDS. Nearly every structural finding this project has fixed came from the
  // order — so when both are on disk, prefer it. Until 2026-08-09 the texts
  // DOCX outranked it, which silently downgraded the judge on any date where a
  // texts file happened to be cached.
  const candidates = [
    `reference/orders/${ymd}-order-services.txt`,
    `reference/orders/${ymd}-order-services.docx`,
    `reference/${ymd}-texts-tt.docx`,
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

// A DOCX is a zip, so real ones start with the "PK" local-file-header magic.
// oca.org answers a missing document with 200-shaped HTML in some paths and a
// real 404 in others; checking both the content type and the magic bytes means
// an error page can never land on disk named .docx and get parsed as liturgical
// text.
function looksLikeDocx(buf, contentType) {
  if (!buf || buf.length < 4) return false;
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) return false;            // 'PK'
  if (contentType && /html/i.test(contentType)) return false;
  return true;
}

/** Fetch the OCA reference for a date, preferring the order of services.
 *
 *  Two sources, tried in order:
 *    1. oca.org/PDF/Music/Rubrics/YYYY-MMDD-order-services.docx — the rubrics.
 *       SUNDAYS ONLY: every weekday feast checked (Transfiguration, Nativity,
 *       Dormition, Peter and Paul, the Elevation) returns 404, so this is
 *       expected to miss on weekdays and fall through.
 *    2. files.oca.org/service-texts/YYYYMMDD-texts-tt.docx — the texts.
 *
 *  Filenames are not perfectly regular upstream — 2026-08-23 exists as both
 *  `-order-services.docx` and `-order-services-.docx` — so the trailing-hyphen
 *  variant is tried too. For the current six weeks the authoritative list is the
 *  rubrics index page; constructing URLs is the fallback, which is why the
 *  variant matters here. */
async function fetchOcaReference(date, verbose) {
  const ymd = compactDate(date);                 // 20260809
  const dashed = `${ymd.slice(0, 4)}-${ymd.slice(4)}`;  // 2026-0809

  const urls = [
    `https://www.oca.org/PDF/Music/Rubrics/${dashed}-order-services.docx`,
    `https://www.oca.org/PDF/Music/Rubrics/${dashed}-order-services-.docx`,
    `https://files.oca.org/service-texts/${ymd}-texts-tt.docx`,
  ];

  for (const url of urls) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (!looksLikeDocx(buf, r.headers.get('content-type'))) {
        if (verbose) console.log(`  skipped non-DOCX response from ${url}`);
        continue;
      }
      const tmp = path.join('/tmp', `oca-${date}-${path.basename(url)}`);
      fs.writeFileSync(tmp, buf);
      if (verbose) console.log(`  fetched ${url}`);
      return tmp;
    } catch (_) { /* try the next source */ }
  }
  return null;
}

// DOCX is a zip; word/document.xml holds the body.
//
// Paragraph-aware on purpose. The previous one-liner replaced every tag with a
// SPACE, which collapsed the whole document to a single line and split words
// wherever Word had broken a paragraph into runs — "2026" came out "202 6" and
// "10th" as "10 th". Both the judge's line-oriented comparison and the committed
// .txt references depend on real line structure.
//
// Breaking on </w:p> and stripping the remaining tags with NO separator
// reproduces the hand-made reference files: checked against
// reference/orders/2026-0809-order-services.txt, 180 extracted lines vs 178
// committed, the difference being that file's hand-written title header.
function extractText(filepath) {
  if (filepath.endsWith('.txt')) return fs.readFileSync(filepath, 'utf8');
  const xml = execSync(`unzip -p "${filepath}" word/document.xml`, {
    encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  return xml
    .replace(/<\/w:p>/g, '\n')      // paragraph boundary → newline
    .replace(/<w:tab[^>]*\/?>/g, ' ')  // tabs are real separators
    .replace(/<[^>]*>/g, '')         // everything else: no separator, so runs rejoin
    .replace(/[ \t]+/g, ' ')
    .split('\n').map(l => l.trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

// OCA weekly DOCXes typically lay out as: Vespers stichera / aposticha / litya /
// OT readings → (at Great Vespers) Troparion → (at Vigil) → (at the Divine
// Liturgy) Troparion → Liturgy Prokeimenon/Epistle/Alleluia/Gospel/megalynarion/
// Communion Hymn. For a Liturgy audit, splitting at "(at the Divine Liturgy)"
// drops the entire Vespers+Matins prelude — the source of most false positives
// on the first pass. If the marker isn't present (some feast DOCXes use other
// headings), return the full text unchanged.
function scopeReferenceToService(refText, service) {
  if (service !== 'liturgy') return refText;
  const marker = /\(at the Divine Liturgy\)/i;
  const m = refText.match(marker);
  if (!m) return refText;
  return refText.slice(m.index);
}

function blocksToText(blocks) {
  return (blocks || []).map(b => {
    const sec = b.section ? `[${b.section}]` : '';
    const lbl = b.label   ? ` (${b.label})` : '';
    const spk = b.speaker ? `${b.speaker}: ` : '';
    return `${sec}${lbl} ${spk}${(b.text || '').replace(/\s+/g, ' ').trim()}`;
  }).join('\n');
}

async function judge(client, date, service, assembled, refText) {
  const assembledText = blocksToText(assembled.blocks);

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    system: [
      { type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
    ],
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `## OCA Reference (canonical) — ${date}\n\n${refText}`,
          },
          {
            type: 'text',
            text: `## Assembled Output — ${service} on ${date}\n` +
                  `Label: ${assembled.liturgicalLabel || '(none)'}\n` +
                  `Season: ${assembled.season || '(none)'}\n` +
                  `Tone: ${assembled.tone || '(none)'}\n` +
                  `Block count: ${(assembled.blocks || []).length}\n\n` +
                  `${assembledText}\n\n` +
                  `Report findings now as a JSON array per the schema in the system prompt. Return [] if clean.`,
          },
        ],
      },
    ],
  });

  const text = response.content
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('\n');

  return { text, usage: response.usage };
}

function tryParseFindings(text) {
  // Model usually returns markdown-wrapped JSON or bare JSON; try a few shapes.
  const fenced = text.match(/```(?:json)?\s*(\[[\s\S]*?\])\s*```/);
  const raw    = fenced ? fenced[1] : (text.match(/\[[\s\S]*\]/) || [])[0];
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (_) {}

  // Fall back: max_tokens cut the output mid-array. Salvage findings up to
  // the last complete object before the cutoff so we don't lose what the
  // model already wrote. Look for a JSON-array opening, walk object-by-object
  // matching braces, stop at the first incomplete one.
  const open = text.indexOf('[');
  if (open < 0) return null;
  const out = [];
  let depth = 0, start = -1, inString = false, escaped = false;
  for (let i = open + 1; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') { inString = true; continue; }
    if (c === '{') { if (depth === 0) start = i; depth++; continue; }
    if (c === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        try { out.push(JSON.parse(text.slice(start, i + 1))); } catch (_) {}
        start = -1;
      }
    }
    if (c === ']' && depth === 0) break;
  }
  return out.length > 0 ? out : null;
}

// Single-date/service judge invocation. Returns { findings, usage, refPath,
// elapsed, error? }; NEVER throws. Called by both the single-date CLI path
// and the --sweep loop. Reuses `client` so cache_read hits accumulate.
async function judgeOne(client, httpBase, date, service, { verbose = true } = {}) {
  if (verbose) console.log(`LLM judge: ${date} ${service} (model: ${MODEL})`);

  const assembled = await fetchAssembled(httpBase, service, date);
  if (!assembled || !assembled.blocks) {
    return { error: `fetch failed: ${service} @ ${date}` };
  }
  if (verbose) console.log(`  assembled: ${assembled.blocks.length} blocks`);

  const referenceDate = service === 'vespers'
    ? new Date(new Date(date + 'T00:00:00Z').getTime() + 86400000).toISOString().slice(0, 10)
    : date;
  let refPath = findLocalReference(referenceDate);
  if (!refPath) {
    if (verbose) console.log(`  no local reference; fetching from oca.org (ref date ${referenceDate})…`);
    refPath = await fetchOcaReference(referenceDate, verbose);
  }
  if (!refPath) {
    return { error: `no OCA reference DOCX for ${referenceDate}` };
  }
  if (verbose) console.log(`  reference: ${refPath}`);

  const refTextFull = extractText(refPath);
  const refText = scopeReferenceToService(refTextFull, service);
  if (verbose && refText.length < refTextFull.length) {
    console.log(`  reference: ${refText.length} chars (trimmed from ${refTextFull.length})`);
  }

  const start = Date.now();
  let result;
  try {
    result = await judge(client, date, service, assembled, refText);
  } catch (e) {
    const msg = e instanceof Anthropic.APIError ? `API ${e.status}: ${e.message}` : String(e);
    return { error: msg };
  }
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  const u = result.usage;
  if (verbose) console.log(`  done in ${elapsed}s — in=${u.input_tokens} cache_r=${u.cache_read_input_tokens || 0} out=${u.output_tokens}`);

  const findings = tryParseFindings(result.text);
  return { findings, usage: u, refPath, elapsed, rawText: result.text };
}

// Sonnet 4.6 pricing (as of 2026-07): $3/M input, $15/M output, cache read $0.30/M.
// Rough per-run estimate used only for CLI progress display.
function costFor(u) {
  if (!u) return 0;
  const inCost = ((u.input_tokens - (u.cache_read_input_tokens || 0)) / 1e6) * 3.0;
  const cacheCost = ((u.cache_read_input_tokens || 0) / 1e6) * 0.30;
  const outCost = (u.output_tokens / 1e6) * 15.0;
  return inCost + cacheCost + outCost;
}

// Build the sweep date list: Sundays + rank-bearing weekdays + Great Feasts
// across a year. Deduped, sorted. Skips dates where no OCA-published service
// texts exist (out of scope for the judge — those dates use stSergius etc.).
function generateSweepDates(year, opts = {}) {
  const cal = require('../calendar-rules.js');
  const { VIGIL_SAINTS, POLYELEOS_SAINTS } = require('../calendar/fixed-feasts.js');

  const dates = new Set();
  const DAY = 86400000;

  // Sundays: all 52.
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const firstSunOffset = (7 - jan1.getUTCDay()) % 7;
  for (let d = firstSunOffset; d < 365; d += 7) {
    const day = new Date(jan1.getTime() + d * DAY);
    if (day.getUTCFullYear() === year) dates.add(day.toISOString().slice(0, 10));
  }
  // Rank-bearing fixed dates.
  for (const md of [...VIGIL_SAINTS.keys(), ...POLYELEOS_SAINTS.keys()]) {
    const [m, d] = md.split('-').map(Number);
    dates.add(`${year}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
  }
  // Great Feasts: iterate the year and pick any date with getGreatFeastKey != null.
  for (let d = 0; d < 365; d++) {
    const day = new Date(Date.UTC(year, 0, 1) + d * DAY);
    if (cal.getGreatFeastKey(day)) dates.add(day.toISOString().slice(0, 10));
  }
  return Array.from(dates).sort();
}

async function runSweep(args) {
  const httpBase = args.http || devBaseUrl();
  const year     = args.year ? parseInt(args.year, 10) : new Date().getUTCFullYear();
  const services = (args.services ? String(args.services) : 'vespers,liturgy').split(',');
  const limit    = args.limit ? parseInt(args.limit, 10) : null;
  const resume   = !!args.resume;

  let dates;
  if (typeof args.dates === 'string') {
    dates = args.dates.split(',').map(s => s.trim()).filter(Boolean);
  } else {
    dates = generateSweepDates(year);
  }
  if (limit) dates = dates.slice(0, limit);

  const total = dates.length * services.length;

  // Incremental persistence: one JSON file per (date, service) run. Written
  // AFTER each successful judge call so a mid-sweep kill (SIGTERM, network,
  // OS reap) doesn't destroy prior work. --resume checks these files and
  // skips runs whose JSON already exists. Aggregate report is (re-)built at
  // sweep end from all JSON on disk, not just this run's in-memory results.
  const runsDir = path.join(__dirname, 'reports', `sweep-${year}-runs`);
  fs.mkdirSync(runsDir, { recursive: true });
  const runPath = (d, s) => path.join(runsDir, `${d}-${s}.json`);

  console.log(`Sweep: ${dates.length} dates × ${services.length} services = ${total} runs`);
  console.log(`Services: ${services.join(', ')}`);
  console.log(`Runs dir: ${path.relative(process.cwd(), runsDir)}`);
  console.log(`Estimated cost @ $0.03-0.10/run: $${(total * 0.03).toFixed(2)}-$${(total * 0.10).toFixed(2)}`);
  if (resume) console.log(`Resume: skipping runs with existing JSON`);
  console.log('');

  const client = new Anthropic();
  const errors = [];
  let totalCost = 0;
  let idx = 0;

  outer: for (const date of dates) {
    for (const service of services) {
      idx++;
      const prefix = `[${idx}/${total}]`;
      const p = runPath(date, service);
      if (resume && fs.existsSync(p)) {
        process.stdout.write(`${prefix} ${date} ${service}… CACHED\n`);
        continue;
      }
      process.stdout.write(`${prefix} ${date} ${service}… `);
      const t0 = Date.now();
      const r = await judgeOne(client, httpBase, date, service, { verbose: false });
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      if (r.error) {
        console.log(`SKIP (${r.error})`);
        errors.push({ date, service, error: r.error });
        // Persist ONLY permanent errors (missing OCA DOCX). Retriable errors
        // (credit balance, timeouts, network) are left un-persisted so a
        // future --resume re-attempts them. The 2026-07-02 sweep learned this
        // the hard way when 48 mid-run credit-balance errors got persisted
        // as "done" and had to be manually cleared.
        const retriable = /credit balance|Request timed out|Connection error|API undefined|502|503|504|529/i.test(r.error);
        if (!retriable) {
          fs.writeFileSync(p, JSON.stringify({ date, service, error: r.error }, null, 2));
        }
        // Give up the whole sweep on billing errors — no point continuing.
        if (/credit balance/i.test(r.error)) {
          console.error('\nBilling error — aborting sweep. Top up credits and re-run with --resume.');
          break outer;
        }
        continue;
      }
      const cost = costFor(r.usage);
      totalCost += cost;
      const count = r.findings?.length ?? -1;
      const summary = count < 0 ? 'PARSE FAIL' :
        `${count} findings` +
        (count > 0 ? ` (${r.findings.filter(f=>f.severity==='high').length}h/${r.findings.filter(f=>f.severity==='medium').length}m/${r.findings.filter(f=>f.severity==='low').length}l)` : '');
      console.log(`${summary} · ${elapsed}s · $${cost.toFixed(3)} · total $${totalCost.toFixed(2)}`);
      // Persist immediately — kill-safe from this point forward.
      fs.writeFileSync(p, JSON.stringify({
        date, service, findings: r.findings, usage: r.usage,
        refPath: r.refPath, elapsed: r.elapsed, cost,
      }, null, 2));
    }
  }

  // Rebuild results + errors from ALL JSON on disk (including prior kills' work).
  const results = [];
  const allErrors = [];
  for (const f of fs.readdirSync(runsDir).sort()) {
    if (!f.endsWith('.json')) continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(runsDir, f), 'utf8'));
      if (j.error) allErrors.push(j);
      else results.push(j);
    } catch (_) {}
  }
  totalCost = results.reduce((s, r) => s + (r.cost || 0), 0);
  // Merge current-invocation errors with any from disk (dedupe by date+service).
  for (const e of errors) {
    if (!allErrors.some(x => x.date === e.date && x.service === e.service)) {
      allErrors.push(e);
    }
  }
  errors.length = 0;
  errors.push(...allErrors);

  // Aggregate report.
  const reportPath = path.join(__dirname, 'reports', `judge-sweep-${year}.md`);
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  const md = [];
  md.push(`# LLM Judge Sweep Report — ${year}`);
  md.push('');
  md.push(`**Model:** ${MODEL}`);
  md.push(`**Scope:** ${dates.length} date(s) × ${services.length} service(s) = ${total} runs`);
  md.push(`**Completed:** ${results.length} · **Skipped:** ${errors.length}`);
  md.push(`**Cost:** ~$${totalCost.toFixed(2)}`);
  md.push('');

  // Findings by class — group by section + issue-prefix so recurring drift shows up.
  const allFindings = [];
  for (const r of results) {
    for (const f of (r.findings || [])) {
      allFindings.push({ ...f, date: r.date, service: r.service });
    }
  }
  const bySeverity = { high: [], medium: [], low: [] };
  for (const f of allFindings) (bySeverity[f.severity] || bySeverity.low).push(f);

  md.push(`## Summary`);
  md.push('');
  md.push(`- High: ${bySeverity.high.length}`);
  md.push(`- Medium: ${bySeverity.medium.length}`);
  md.push(`- Low: ${bySeverity.low.length}`);
  md.push(`- Dates with 0 findings: ${results.filter(r => r.findings?.length === 0).length}`);
  md.push(`- Dates with parse failure: ${results.filter(r => !r.findings).length}`);
  md.push('');

  if (errors.length) {
    md.push(`## Skipped (${errors.length})`);
    md.push('');
    for (const e of errors) md.push(`- ${e.date} ${e.service} — ${e.error}`);
    md.push('');
  }

  for (const sev of ['high', 'medium', 'low']) {
    const items = bySeverity[sev];
    if (!items.length) continue;
    md.push(`## ${sev[0].toUpperCase() + sev.slice(1)} severity (${items.length})`);
    md.push('');
    // Group by section then by issue keyword-cluster
    const bySection = {};
    for (const f of items) (bySection[f.section || '(unspecified)'] ??= []).push(f);
    const sortedSections = Object.keys(bySection).sort((a, b) => bySection[b].length - bySection[a].length);
    for (const section of sortedSections) {
      md.push(`### ${section} (${bySection[section].length})`);
      md.push('');
      for (const f of bySection[section]) {
        md.push(`- \`${f.date} ${f.service}\` — ${f.issue}`);
        if (f.hint) md.push(`  - hint: ${f.hint}`);
      }
      md.push('');
    }
  }

  fs.writeFileSync(reportPath, md.join('\n'));
  console.log('');
  console.log(`Sweep complete: ${results.length}/${total} runs, ${allFindings.length} findings, ~$${totalCost.toFixed(2)}`);
  console.log(`Report: ${path.relative(process.cwd(), reportPath)}`);
  return { results, errors, totalCost };
}

// Exit codes. 0/1/2/3 encode the VERDICT; 4 means there was no verdict at all.
//
// Until 2026-10-02 every failure path here exited 1 — the same code as "low or
// medium findings" — so a judge that never reached the model was indistinguishable
// from a judge that read the service and found something. On 2026-10-02 the
// Anthropic credit balance ran out, both weekend services returned
// `API 400 ... "Your credit balance is too low"`, and the weekly cron reported
// "medium/low findings" for Vespers and Liturgy, opened the findings issue, and
// fired the auto-fix agent at report files that were never written. The run was
// green. A dead judge must never again look like a judge with findings.
const EXIT = {
  CLEAN:       0,
  FINDINGS:    1,   // low / medium
  HIGH:        2,   // at least one high-severity finding
  UNPARSEABLE: 3,   // the model answered, the answer could not be parsed
  DID_NOT_RUN: 4,   // setup, API or unexpected error — NO verdict was produced
};

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('ANTHROPIC_API_KEY not set. Set it before running:');
    console.error('  export ANTHROPIC_API_KEY=sk-ant-...');
    process.exit(EXIT.DID_NOT_RUN);
  }

  const args = parseArgs(process.argv.slice(2));

  // Sweep mode
  if (args.sweep) {
    await runSweep(args);
    return;
  }

  if (!args.date) {
    console.error('Usage:');
    console.error('  node audit/llm-judge.js --date YYYY-MM-DD [--service liturgy] [--http URL]  (default: $OCA_BASE_URL, else this checkout\'s dev port)');
    console.error('  node audit/llm-judge.js --sweep [--year 2026] [--services vespers,liturgy] [--limit 10] [--dates a,b,c]');
    process.exit(EXIT.DID_NOT_RUN);
  }
  const date     = args.date;
  const service  = args.service || 'liturgy';
  const httpBase = args.http    || devBaseUrl();

  const client = new Anthropic();
  const r = await judgeOne(client, httpBase, date, service);
  // An API or transport failure means no verdict exists. Exiting 1 here is what
  // made a credit-balance 400 read as 'medium/low findings' on 2026-10-02.
  if (r.error) { console.error(r.error); process.exit(EXIT.DID_NOT_RUN); }
  const u = r.usage;
  const findings = r.findings;

  const summary = findings
    ? `${findings.length} finding(s) — ` +
      ['high','medium','low'].map(s => `${findings.filter(f => f.severity === s).length} ${s}`).join(', ')
    : 'could not parse findings as JSON';

  const reportPath = path.join(__dirname, 'reports', `llm-judge-${date}-${service}.md`);
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });

  const md = [];
  md.push(`# LLM Judge Report — ${date} / ${service}`);
  md.push('');
  md.push(`**Model:** ${MODEL}`);
  md.push(`**Reference:** ${r.refPath}`);
  md.push(`**Tokens:** input ${u.input_tokens} · cache_write ${u.cache_creation_input_tokens || 0} · cache_read ${u.cache_read_input_tokens || 0} · output ${u.output_tokens}`);
  md.push(`**Wall time:** ${r.elapsed}s`);
  md.push(`**Summary:** ${summary}`);
  md.push('');

  if (findings && findings.length) {
    for (const sev of ['high', 'medium', 'low']) {
      const items = findings.filter(f => f.severity === sev);
      if (!items.length) continue;
      md.push(`## ${sev[0].toUpperCase() + sev.slice(1)} severity (${items.length})`);
      md.push('');
      for (const f of items) {
        md.push(`- **${f.section || '(unspecified)'}** — ${f.issue}`);
        if (f.hint) md.push(`  - hint: ${f.hint}`);
      }
      md.push('');
    }
  } else if (findings && findings.length === 0) {
    md.push('_No discrepancies flagged._');
    md.push('');
  } else {
    md.push('## Raw model output (parse failed)');
    md.push('');
    md.push('```');
    md.push(r.rawText);
    md.push('```');
  }

  fs.writeFileSync(reportPath, md.join('\n'));
  console.log(`Report: ${path.relative(process.cwd(), reportPath)}`);
  console.log('');
  console.log(summary);

  if (!findings) process.exit(EXIT.UNPARSEABLE);
  if (findings.some(f => f.severity === 'high')) process.exit(EXIT.HIGH);
  if (findings.length > 0) process.exit(EXIT.FINDINGS);
}

// Exported for test/contracts/judge-reference.test.js. `main()` only runs when
// this file is the entry point, so requiring it for a unit test is side-effect
// free.
module.exports = { extractText, looksLikeDocx, findLocalReference, fetchOcaReference,
                   SYSTEM_PROMPT, KNOWN_DIVERGENCES, EXIT };

if (require.main === module) {
  main().catch(e => { console.error(e); process.exit(EXIT.DID_NOT_RUN); });
}
