#!/usr/bin/env node
'use strict';

// Lists and downloads the Antiochian Online Liturgical Guide's service-text
// files from its public Azure container (GL-125).
//
//   node scripts/antiochian/guide-fetch.js [--list-only [--names]]
//        [--family dated,mmdd,named,legacy,other] [--type READ,VESP,...]
//        [--year 2024 | --year 2018-2020 | --year 2019,2021]
//        [--out <dir>] [--all-formats] [--rate <requests/s, max 2>]
//        [--base-url <url>] [--container <name>]
//
// THE FILES ARE LICENSED TEXT (projects/antiochian-liturgy/CLAUDE.md). They go
// to local-sources/antiochian/guide-raw/<year>/ (git-ignored) or a directory
// outside any git work tree; a target inside a tracked path is refused. Nothing
// printed here carries a file's contents: --list-only prints families, types,
// years and counts (and, with --names, blob names).
//
// Listing: Microsoft's "List Blobs" REST call
// (`<container>?restype=container&comp=list`), following <NextMarker> pages.
// The naming families and type tokens are projects/antiochian-liturgy/
// research/guide-inventory.md §A.2-A.3:
//   dated   `Dec 13 2026 READ.rtf`         year from the name
//   legacy  `02-25-2018 ... FINAL.pdf`     year from the name
//   mmdd    `Nov 21 READ.rtf`              no year: re-uploaded every year
//   named   `9-Paschal-READ.rtf`           no year: re-uploaded every year
//   other   stray non-liturgical files     skipped unless --family other
// MMDD and NAMED files are overwritten in place each year, so their <year> is
// the year of the blob's Last-Modified: a new year's edition lands in a new
// folder and the previous year's stays on disk.
//
// One base name in several formats: the RTF is taken (the converter reads
// RTF), else the PDF, else docx/doc. --all-formats takes every format.
//
// Each file `<name>` gets a `<name>.headers` sidecar in `curl -D` form (ETag,
// Last-Modified, ...), which scripts/antiochian-convert.js reads for
// provenance. A file whose sidecar ETag equals the listing's ETag is skipped
// without a request. A download goes to `<name>.part` first; an interrupted
// one resumes with a Range request (If-Match on the ETag) on the next run.
// At most 2 requests a second, listing pages included.
//
// Exit codes: 0 ok, 1 a download failed (re-run to resume), 2 usage / refused.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_BASE_URL = 'https://antiochianprodsa.blob.core.windows.net';
const DEFAULT_CONTAINER = 'servicetexts';
const DEFAULT_OUT = path.join(ROOT, 'local-sources', 'antiochian', 'guide-raw');
const MAX_RATE = 2;                       // requests per second, never more
const USER_AGENT = 'gladsome-light-guide-fetch/1.0';
const REQUEST_TIMEOUT_MS = 120_000;

const FAMILIES = ['dated', 'mmdd', 'named', 'legacy', 'other'];
const DEFAULT_FAMILIES = ['dated', 'mmdd', 'named', 'legacy'];
const FORMAT_RANK = { rtf: 0, pdf: 1, docx: 2, doc: 3 };

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

// Service type tokens (inventory §A.3), tried in order on the upper-cased name
// with `-` and `_` read as spaces. Order matters: "Vesp LIT" before VESP,
// LITART before LITIA, "Readers VESP" is VESP (READ needs the whole word).
const TYPES = [
  ['ABBR', /\bABBR\b/],
  ['PRESAN', /\bPRESAN(CTIFIED)?\b/],
  ['VESPLIT', /\bVESP(ERAL)? LIT(URGY)?\b/],
  ['LITART', /\bLITART\b/],
  ['LITIA', /\bLITIA\b/],
  ['READ', /\b(READ|VARIABLES)\b/],
  ['ORTHROS', /\b(ORTHROS|BRIDEGROOM)\b/],
  ['VESP', /\bVESP(ERS)?\b/],
  ['PROCESS', /\bPROCESS(ION)?\b/],
  ['TYPIKA', /\bTYPIKA\b/],
  ['VIGIL', /\bVIGIL\b/],
  ['HOURS', /\bHOURS\b/],
  ['WATERS', /\bWATERS\b/],
  ['COMPLINE', /\bCOMPLINE\b/],
  ['CANON', /\bCANON\b/],
  ['UNCTION', /\bUNCTION\b/],
];

const pad = (n) => String(n).padStart(2, '0');

// ── Names ─────────────────────────────────────────────────────────────────────

/**
 * What a blob name says: family, service type, the date it carries, format.
 * `lastModified` (the listing's) gives the edition year of undated files.
 */
function classify(name, lastModified = null) {
  const ext = (/\.([A-Za-z0-9]+)$/.exec(name) || [])[1];
  const format = ext ? ext.toLowerCase() : '';
  const base = ext ? name.slice(0, -(ext.length + 1)) : name;
  const words = base.toUpperCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const type = (TYPES.find(([, re]) => re.test(words)) || ['OTHER'])[0];
  const info = {
    name, base, format, type, family: null, month: null, day: null, year: null,
    bilingual: /\bBILINGUAL\b/.test(words),
  };
  let m;
  if ((m = /^(\d{2})-(\d{2})-(\d{4})\s/.exec(base))) {
    Object.assign(info, { family: 'legacy', month: +m[1], day: +m[2], year: +m[3] });
  } else if ((m = /^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})(\s|$)/.exec(base)) && MONTHS[m[1].toLowerCase()]) {
    Object.assign(info, { family: 'dated', month: MONTHS[m[1].toLowerCase()], day: +m[2], year: +m[3] });
  } else if ((m = /^([A-Za-z]+)\s+(\d{1,2})\s/.exec(base)) && MONTHS[m[1].toLowerCase()]) {
    Object.assign(info, { family: 'mmdd', month: MONTHS[m[1].toLowerCase()], day: +m[2] });
  } else {
    info.family = type === 'OTHER' ? 'other' : 'named';
  }
  if (info.month && (info.month > 12 || info.day < 1 || info.day > 31)) {
    Object.assign(info, { family: type === 'OTHER' ? 'other' : 'named', month: null, day: null, year: null });
  }
  info.date = info.year ? `${info.year}-${pad(info.month)}-${pad(info.day)}` : null;
  // The folder year: the name's, else the edition (upload) year.
  const lm = lastModified ? new Date(lastModified) : null;
  info.folderYear = info.year || (lm && !Number.isNaN(+lm) ? lm.getUTCFullYear() : null);
  return info;
}

/** A blob name we will write to disk: one plain file name, nothing that climbs. */
function safeFileName(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= 255
    && !/[/\\\0-\x1f\x7f]/.test(name) && name !== '.' && name !== '..'
    && !name.startsWith('.') && !/\.(headers|part)$/i.test(name);
}

const normEtag = (e) => (e == null ? null : String(e).trim().replace(/^W\//, '').replace(/^"(.*)"$/, '$1'));

// ── Listing ───────────────────────────────────────────────────────────────────

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1));
  return XML_ENTITIES[e] ?? all;
});
const tag = (xml, t) => { const m = new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(xml); return m ? unxml(m[1]) : null; };

/** One "List Blobs" response page → { blobs: [{name, etag, lastModified, size}], nextMarker }. */
function parseListing(xml) {
  const blobs = [];
  for (const m of xml.matchAll(/<Blob>([\s\S]*?)<\/Blob>/g)) {
    const b = m[1];
    const size = tag(b, 'Content-Length');
    blobs.push({
      name: tag(b, 'Name'),
      etag: normEtag(tag(b, 'Etag')),
      lastModified: tag(b, 'Last-Modified'),
      size: size == null || size === '' ? null : +size,
    });
  }
  const next = tag(xml, 'NextMarker');
  return { blobs, nextMarker: next && next.trim() ? next.trim() : null };
}

/** A request pacer: no two requests start less than `minIntervalMs` apart. */
function pacer(minIntervalMs) {
  let last = -Infinity;
  return async () => {
    const wait = last + minIntervalMs - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    last = Date.now();
  };
}

function containerUrl(baseUrl, container) {
  return `${baseUrl.replace(/\/+$/, '')}/${encodeURIComponent(container)}`;
}

async function listBlobs({ baseUrl = DEFAULT_BASE_URL, container = DEFAULT_CONTAINER, pace, log = () => {} }) {
  const all = [];
  let marker = null, pages = 0;
  do {
    const url = new URL(containerUrl(baseUrl, container));
    url.searchParams.set('restype', 'container');
    url.searchParams.set('comp', 'list');
    if (marker) url.searchParams.set('marker', marker);
    await pace();
    const res = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`listing page ${pages + 1}: HTTP ${res.status}`);
    const page = parseListing(await res.text());
    all.push(...page.blobs);
    pages++;
    if (page.nextMarker && page.nextMarker === marker) throw new Error('listing: the NextMarker did not advance');
    marker = page.nextMarker;
    log(`listed page ${pages}: ${page.blobs.length} blobs`);
  } while (marker);
  return { blobs: all, pages };
}

// ── Selection ─────────────────────────────────────────────────────────────────

/** "2024" | "2018-2020" | "2019,2021" → Set of years (null = any). */
function parseYears(spec) {
  if (!spec) return null;
  const years = new Set();
  for (const part of String(spec).split(',').map(s => s.trim()).filter(Boolean)) {
    const m = /^(\d{4})(?:-(\d{4}))?$/.exec(part);
    if (!m) throw new UsageError(`--year: "${part}" is not YYYY or YYYY-YYYY`);
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (b < a) throw new UsageError(`--year: ${part} runs backwards`);
    for (let y = a; y <= b; y++) years.add(y);
  }
  return years;
}

function parseList(spec, allowed, what) {
  if (!spec) return null;
  const items = String(spec).split(',').map(s => s.trim()).filter(Boolean);
  for (const it of items) {
    if (allowed && !allowed.includes(it)) throw new UsageError(`--${what}: "${it}" is not one of ${allowed.join(', ')}`);
  }
  return new Set(items);
}

/**
 * The blobs to fetch: classified, filtered by family / type / year, one format
 * per base name (RTF, else PDF, else docx/doc) unless allFormats.
 */
function selectBlobs(blobs, { families = null, types = null, years = null, allFormats = false } = {}) {
  const fam = families || new Set(DEFAULT_FAMILIES);
  const picked = [];
  for (const b of blobs) {
    const info = classify(b.name, b.lastModified);
    if (!fam.has(info.family)) continue;
    if (types && !types.has(info.type)) continue;
    if (years && !years.has(info.folderYear)) continue;
    picked.push({ ...b, info });
  }
  if (allFormats) return picked;
  const byBase = new Map();
  for (const b of picked) {
    const key = b.info.base.toLowerCase();
    const have = byBase.get(key);
    const rank = (x) => FORMAT_RANK[x.info.format] ?? 9;
    if (!have || rank(b) < rank(have)) byBase.set(key, b);
  }
  return picked.filter(b => byBase.get(b.info.base.toLowerCase()) === b);
}

/** Counts per family, type and year, for --list-only. */
function countSelection(selected) {
  const counts = { total: selected.length, family: {}, type: {}, year: {}, familyTypeYear: {} };
  const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
  for (const b of selected) {
    const { family, type, folderYear } = b.info;
    bump(counts.family, family);
    bump(counts.type, type);
    bump(counts.year, String(folderYear ?? 'unknown'));
    bump(counts.familyTypeYear, `${family}\t${type}\t${folderYear ?? 'unknown'}`);
  }
  return counts;
}

// ── Target directory ──────────────────────────────────────────────────────────

class UsageError extends Error {}

// Git's own variables (GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE...) are dropped:
// inside a git hook GIT_DIR is set, and git then takes `-C <cwd>` as the top
// of the work tree, so every target looked like a repository root and was
// refused (the full pre-push of a promote, 2026-12-19).
const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

function git(cwd, args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: GIT_ENV });
}

/**
 * Refuses a target the repo would track: inside a git work tree, the target
 * must be git-ignored and hold no tracked file. Outside any work tree it is
 * fine. Returns the absolute directory; creates nothing.
 */
function checkTarget(dir) {
  const abs = path.resolve(dir);
  let probe = abs;
  while (!fs.existsSync(probe)) {
    const up = path.dirname(probe);
    if (up === probe) break;
    probe = up;
  }
  if (fs.existsSync(probe) && !fs.statSync(probe).isDirectory()) {
    throw new UsageError(`target ${abs}: ${probe} is a file`);
  }
  let top;
  try { top = git(probe, ['rev-parse', '--show-toplevel']).trim(); } catch { return abs; }
  const topReal = fs.realpathSync(top);
  const probeReal = fs.realpathSync(probe);
  const rel = path.relative(topReal, path.join(probeReal, path.relative(probe, abs)));
  if (rel === '' || rel.startsWith('..')) {
    throw new UsageError(`refusing target ${abs}: it is the root of the git work tree ${top}`);
  }
  try {
    // --no-index: the rules alone decide, a force-added file does not hide them.
    git(topReal, ['check-ignore', '-q', '--no-index', '--', `${rel}/`]);
  } catch {
    throw new UsageError(`refusing target ${abs}: it is inside the git work tree ${top} and not git-ignored `
      + '(licensed text never enters git: use local-sources/ or a directory outside the checkout)');
  }
  const tracked = git(topReal, ['ls-files', '--', rel]).trim();
  if (tracked) throw new UsageError(`refusing target ${abs}: git tracks files under it`);
  return abs;
}

// ── Download ──────────────────────────────────────────────────────────────────

function readSidecarEtag(file) {
  try {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = /^etag:\s*(.*)$/i.exec(line);
      if (m) return normEtag(m[1]);
    }
  } catch { /* none */ }
  return null;
}

function writeAtomic(file, data) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

const KEEP_HEADERS = ['etag', 'last-modified', 'content-type', 'content-length', 'content-md5', 'date'];

/** `curl -D`-style sidecar: a status line, then the headers that matter. */
function sidecar(res, url, size) {
  const lines = ['HTTP/1.1 200 OK'];
  const names = { etag: 'ETag', 'last-modified': 'Last-Modified', 'content-type': 'Content-Type',
    'content-length': 'Content-Length', 'content-md5': 'Content-MD5', date: 'Date' };
  for (const h of KEEP_HEADERS) {
    let v = res.headers.get(h);
    if (h === 'content-length') v = String(size);
    if (v != null) lines.push(`${names[h]}: ${v}`);
  }
  lines.push(`X-Guide-Url: ${url}`);
  return lines.join('\r\n') + '\r\n\r\n';
}

/**
 * One blob → `<dir>/<name>` + `<name>.headers`. Returns 'skipped' (ETag
 * unchanged), 'downloaded' or 'resumed'; throws on failure (the .part stays).
 */
async function downloadBlob(blob, dir, { baseUrl, container, pace }) {
  const file = path.join(dir, blob.name);
  if (path.dirname(file) !== dir) throw new Error('unsafe blob name');
  const headersFile = `${file}.headers`;
  const part = `${file}.part`, partMeta = `${file}.part.headers`;

  // Unchanged: the copy on disk carries the listing's ETag. No request.
  if (blob.etag && fs.existsSync(file) && readSidecarEtag(headersFile) === blob.etag) return 'skipped';

  const url = `${containerUrl(baseUrl, container)}/${encodeURIComponent(blob.name)}`;
  let offset = 0;
  if (fs.existsSync(part) && blob.etag && readSidecarEtag(partMeta) === blob.etag) {
    offset = fs.statSync(part).size;
  } else {
    fs.rmSync(part, { force: true });
    fs.rmSync(partMeta, { force: true });
  }

  const headers = { 'user-agent': USER_AGENT };
  if (offset > 0) {
    headers.range = `bytes=${offset}-`;
    headers['if-match'] = `"${blob.etag}"`;
  }
  await pace();
  let res = await fetch(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (offset > 0 && (res.status === 412 || res.status === 416)) {
    // The blob changed under the partial copy, or the copy is already whole
    // but unverified: start again from byte 0.
    await res.body?.cancel();
    fs.rmSync(part, { force: true });
    offset = 0;
    await pace();
    res = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  }
  if (res.status !== 200 && res.status !== 206) {
    await res.body?.cancel();
    throw new Error(`HTTP ${res.status}`);
  }
  let expected;
  if (res.status === 206) {
    const cr = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get('content-range') || '');
    if (!cr || +cr[1] !== offset) { await res.body?.cancel(); throw new Error('bad Content-Range on resume'); }
    expected = +cr[3];
  } else {
    offset = 0;
    const len = res.headers.get('content-length');
    expected = len == null ? null : +len;
  }
  // Remember which version the partial belongs to, before any byte lands.
  writeAtomic(partMeta, `ETag: ${res.headers.get('etag') || ''}\r\n`);
  const out = fs.createWriteStream(part, { flags: offset > 0 ? 'a' : 'w' });
  await pipeline(Readable.fromWeb(res.body), out);
  const size = fs.statSync(part).size;
  if (expected != null && size !== expected) throw new Error(`short body: ${size} of ${expected} bytes`);
  fs.renameSync(part, file);
  // The sidecar last: a file with a stale or missing sidecar is fetched again.
  writeAtomic(headersFile, sidecar(res, url, size));
  fs.rmSync(partMeta, { force: true });
  return offset > 0 ? 'resumed' : 'downloaded';
}

/**
 * List, select and download. Returns { listed, pages, selected, results }.
 * `minIntervalMs` below 500 (above 2 requests a second) is for tests only and
 * is not reachable from the command line.
 */
async function fetchGuide(opts = {}) {
  const {
    baseUrl = DEFAULT_BASE_URL, container = DEFAULT_CONTAINER, out = DEFAULT_OUT,
    families = null, types = null, years = null, allFormats = false, listOnly = false,
    minIntervalMs = 1000 / MAX_RATE, log = () => {},
  } = opts;
  const target = listOnly ? null : checkTarget(out);
  const pace = pacer(minIntervalMs);
  const { blobs, pages } = await listBlobs({ baseUrl, container, pace, log });
  const selected = selectBlobs(blobs, { families, types, years, allFormats });
  const result = { listed: blobs.length, pages, selected, results: [] };
  if (listOnly) return result;

  for (const blob of selected) {
    const r = { name: blob.name, status: null, error: null };
    result.results.push(r);
    if (!safeFileName(blob.name)) { r.status = 'refused'; r.error = 'unsafe file name'; continue; }
    if (blob.info.folderYear == null) { r.status = 'refused'; r.error = 'no year'; continue; }
    const dir = path.join(target, String(blob.info.folderYear));
    try {
      fs.mkdirSync(dir, { recursive: true });
      r.status = await downloadBlob(blob, dir, { baseUrl, container, pace });
    } catch (err) {
      r.status = 'failed';
      r.error = err.message || String(err);
    }
    log(`${r.status.padEnd(10)} ${blob.info.folderYear}/${blob.name}${r.error ? ` (${r.error})` : ''}`);
  }
  return result;
}

// ── Command line ──────────────────────────────────────────────────────────────

const VALUED = ['--family', '--type', '--year', '--out', '--rate', '--base-url', '--container'];
const BOOLEAN = ['--list-only', '--names', '--all-formats', '--quiet', '--help'];

function parseArgs(args) {
  const o = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (VALUED.includes(a)) {
      if (i + 1 >= args.length) throw new UsageError(`${a} needs a value`);
      o[a] = args[++i];
    } else if (BOOLEAN.includes(a)) {
      o[a] = true;
    } else {
      throw new UsageError(`unknown argument ${a}`);
    }
  }
  return o;
}

function printCounts(result, { names }) {
  const c = countSelection(result.selected);
  console.log(`listed ${result.listed} blobs in ${result.pages} page(s); selected ${c.total}`);
  const section = (title, obj) => {
    console.log(`\n${title}`);
    for (const k of Object.keys(obj).sort()) console.log(`  ${k.padEnd(10)} ${obj[k]}`);
  };
  section('by family', c.family);
  section('by type', c.type);
  section('by year', c.year);
  console.log('\nfamily\ttype\tyear\tcount');
  for (const k of Object.keys(c.familyTypeYear).sort()) console.log(`${k}\t${c.familyTypeYear[k]}`);
  if (names) {
    console.log('\nnames');
    for (const b of result.selected) console.log(`  ${b.info.folderYear}/${b.name}`);
  }
}

async function main(args) {
  const o = parseArgs(args);
  if (o['--help']) {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 18).join('\n').replace(/^\/\/ ?/gm, ''));
    return 0;
  }
  let minIntervalMs = 1000 / MAX_RATE;
  if (o['--rate'] != null) {
    const rate = Number(o['--rate']);
    if (!(rate > 0) || rate > MAX_RATE) throw new UsageError(`--rate must be above 0 and at most ${MAX_RATE} requests a second`);
    minIntervalMs = 1000 / rate;
  }
  const opts = {
    baseUrl: o['--base-url'] || DEFAULT_BASE_URL,
    container: o['--container'] || DEFAULT_CONTAINER,
    out: o['--out'] || DEFAULT_OUT,
    families: parseList(o['--family'], FAMILIES, 'family'),
    types: parseList(o['--type'] && o['--type'].toUpperCase(), [...TYPES.map(t => t[0]), 'OTHER'], 'type'),
    years: parseYears(o['--year']),
    allFormats: !!o['--all-formats'],
    listOnly: !!o['--list-only'],
    minIntervalMs,
    log: o['--quiet'] || o['--list-only'] ? () => {} : (s) => console.log(s),
  };
  if (!/^https?:\/\//.test(opts.baseUrl)) throw new UsageError('--base-url must be an http(s) URL');
  const result = await fetchGuide(opts);
  if (opts.listOnly) { printCounts(result, { names: !!o['--names'] }); return 0; }

  const tally = {};
  for (const r of result.results) tally[r.status] = (tally[r.status] || 0) + 1;
  console.log(`\nlisted ${result.listed}, selected ${result.selected.length}: `
    + Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(', '));
  const bad = result.results.filter(r => r.status === 'failed' || r.status === 'refused');
  for (const r of bad) console.log(`  ${r.status}: ${r.name} (${r.error})`);
  if (bad.some(r => r.status === 'failed')) console.log('re-run to resume the failed downloads');
  return bad.length ? 1 : 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (err) => {
      console.error(`guide-fetch: ${err.message}`);
      process.exitCode = err instanceof UsageError ? 2 : 1;
    },
  );
}

module.exports = {
  classify, safeFileName, parseListing, listBlobs, selectBlobs, countSelection, parseYears,
  checkTarget, downloadBlob, fetchGuide, main, normEtag, pacer, UsageError,
  DEFAULT_BASE_URL, DEFAULT_CONTAINER, DEFAULT_OUT, MAX_RATE,
};
