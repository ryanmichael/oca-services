#!/usr/bin/env node
'use strict';

// Fill the private Antiochian layers from converted Guide files (GL-128).
//
//   node scripts/antiochian/fill-layers.js <converted-dir>
//        [--out <dir>]        default local-sources/variable-sources (git-ignored)
//        [--layer <id>]       default antiochian
//        [--report <file>]    the full report as JSON (addresses and counts only)
//        [--dry-run]          align and report, write no layer file
//        [--force]            overwrite a layer file this script did not write
//
// Design: projects/antiochian-liturgy/design/any-date.md ("How the layers are
// filled"). A converted Guide file (scripts/antiochian-convert.js; its shape is
// in server-lib/overlays/jurisdiction-propers.js) is one day's service, by the
// base's section names. For each one:
//
//   1. Render the same date and service with the layer's RULES and the BASE
//      text: a render stack that extends the layer's overlay (so its manifest
//      rubrics apply), names no jurisdiction with propers (so no Guide file is
//      swapped in) and reads empty private roots (so no licensed text is in
//      the render). Every variable block carries its source address `src`
//      (GL-134, server-lib/sources/src-address.js).
//   2. Per section, pair the Guide's hymns with the render's slots BY ORDER,
//      TONE AND THE GLORY / NOW MARKS: an order-preserving alignment in which
//      a pair needs the same block type (hymn, verse), no conflicting tones and
//      compatible marks. Word overlap only breaks ties between alignments that
//      pair as many hymns (HTM and the OCA translate the same Greek in other
//      words, so it can never make or refuse a pair on its own).
//   3. Write each pair to its layer:
//        node  → the private variable-source overlay (GL-119):
//                <out>/<layer>/<relPath>, a sparse JSON overlay of the base file
//        row   → the private Menaion layer (GL-133):
//                <out>/menaion-layers/<layer>.json, a replacement entry
//                verified by the sha256 of the base row
//      A Guide hymn with no slot, next to a commemoration's stichera, becomes
//      an `add` entry of that commemoration (GL-133).
//   4. ONE entry per address, listing every source date. The texts at one
//      address are first grouped into HYMNS by word overlap (SAME_HYMN): the
//      archive pairs different hymns with one slot (a feast's prokeimenon on
//      the weekly one). The hymn attested on the most dates is written, as its
//      newest EDITION (re-edit); the outvoted hymns are listed as other hymns.
//      Two hymns on as many dates: ambiguous, nothing written. All by sha256
//      and dates, never text.
//   5. The report is by address and count only: paired, editions, other
//      hymns, ambiguous, Guide-only hymns, gaps. It never carries text.
//
// A verse pairs only together with the hymn it introduces (Lauds, Aposticha):
// see versesWithTheirHymns.
//
// Arrays. The overlay merge (server-lib/overlays/cascade.js deepMergeOverlay)
// replaces an array WHOLE, so a node inside an array can only be written as the
// whole array. An array is written only when the archive covers EVERY hymn in
// it; otherwise its covered hymns wait under `_fill.pending` (inert: the merge
// strips `_` keys) and the array is reported as incomplete. Never fill the rest
// with base text: one translation per service.
//
// LICENSED TEXT. The input and the layer files carry it. They go only to a
// git-ignored directory or one outside the checkout (the script refuses an
// output inside the checkout that git does not ignore), nothing printed here
// carries text, and errors name a file, a section or an address.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const GENERATED_BY = 'scripts/antiochian/fill-layers.js';
const RENDER_STACK = 'gl128-fill-render';
// Not a valid jurisdiction key (jurisdiction-propers.js KEY_OK), so no Guide
// propers file can ever be swapped into the alignment render.
const RENDER_JURISDICTION = 'fill_render_none';

// The render endpoint for each converted service. A Litia file is placed in
// the Vespers of its civil evening (GL-076).
const ENDPOINTS = { vespers: '/api/service', litia: '/api/service', matins: '/api/matins', liturgy: '/api/liturgy' };

// A Guide section whose base slots carry no stichera row of their own (all
// Octoechos, say) still names the Menaion section its added hymns belong to.
const DB_SECTION = { 'Lord, I Have Cried': 'lordICall', Aposticha: 'aposticha', 'Litia and Artoklasia': 'litya' };

// Strings inside an array element that are not sung text.
const META_KEYS = new Set(['label', 'note', 'melody', 'psalmRef', 'source', 'title', 'rubric', 'heading', 'ref', 'verseRef', 'cue']);

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const isObj = (v) => v !== null && typeof v === 'object';

// ── Addresses ────────────────────────────────────────────────────────────────

/** The base file a node address names: a committed overlay's file
 *  (`translations/<id>/<rel>`) addresses the same slot of `<rel>`. */
const baseRel = (file) => String(file).replace(/\\/g, '/').replace(/^translations\/[^/]+\//, '');

/** A stable key for an address, and whether a layer can hold its text. */
function addressOf(src) {
  if (!isObj(src)) return null;
  if (src.kind === 'node') {
    const rel = baseRel(src.file);
    return { key: `node ${rel} ${src.path.join('/')}`, kind: 'node', rel, path: src.path, layerable: true };
  }
  if (src.table === 'stichera') {
    return { key: `row stichera ${src.commemoration} ${src.section} ${src.order}`, kind: 'stichera',
      commemoration: src.commemoration, section: src.section, order: src.order, layerable: true };
  }
  if (src.table === 'troparia') {
    return { key: `row troparia ${src.commemoration} ${src.type} ${src.pronoun}`, kind: 'troparia',
      commemoration: src.commemoration, type: src.type, pronoun: src.pronoun, layerable: true };
  }
  // general_menaion, blocks (Lenten), code: no layer holds these yet.
  const { kind, table, file, ...rest } = src;
  return { key: `${kind} ${table || file || '-'} ${JSON.stringify(rest)}`, kind: `${kind}:${table || 'code'}`, layerable: false };
}

// ── Sections: hymns with their Glory / Now marks ─────────────────────────────

/** The mark a doxology line sets: glory, now, or both at once. */
function markOf(text, prev) {
  const t = norm(text).toLowerCase();
  const glory = /^glory\b/.test(t);
  const now = /^(both\s+)?now\b/.test(t) || /\bnow and ever\b/.test(t);
  if (glory && now) return 'glorynow';
  if (glory) return 'glory';
  if (now) return 'now';
  return prev;
}

/** Marks pair when equal; a single "Glory … now and ever" hymn stands for either. */
function marksPair(a, b) {
  if (a === b) return true;
  if (a === 'body' || b === 'body') return false;
  return a === 'glorynow' || b === 'glorynow';
}

const SLOT_TYPES = new Set(['hymn', 'verse']);

/** A converted Guide section → its hymns and verses, marked, repeats dropped. */
function guideItems(entries) {
  const items = [];
  const seen = new Set();
  const keep = { ids: new Set(), prefixes: [] };
  let mark = 'body';
  entries.forEach((e, i) => {
    if (!isObj(e)) return;
    if (typeof e.keep === 'string') { keep.ids.add(e.keep); return; }
    if (typeof e.keepPrefix === 'string') { keep.prefixes.push(e.keepPrefix); return; }
    if (e.type === 'doxology') { mark = markOf(e.text, mark); return; }
    if (!SLOT_TYPES.has(e.type) || typeof e.text !== 'string' || !norm(e.text)) return;
    let m = mark;
    if (m === 'body' && e.role === 'doxastikon') m = 'glory';
    else if (m === 'body' && e.role === 'theotokion') m = items.some(x => x.mark === 'glory') ? 'now' : 'glorynow';
    // A refrain printed again after each verse is one hymn, not several.
    const dup = `${e.type}|${norm(e.text)}`;
    if (seen.has(dup)) return;
    seen.add(dup);
    items.push({ index: i, id: e.id || null, type: e.type, tone: Number.isFinite(e.tone) ? e.tone : null,
      text: e.text, mark: m });
  });
  return { items, keep };
}

const kept = (keep, id) => keep.ids.has(id) || keep.prefixes.some(p => String(id).startsWith(p));

/** A render's section → its variable slots, marked, one per address. */
function renderSlots(blocks, section, keep) {
  const slots = [];
  const seen = new Set();
  let mark = 'body';
  let keptCount = 0;
  for (const b of blocks) {
    if (b.section !== section) continue;
    if (b.type === 'doxology') { mark = markOf(b.text, mark); continue; }
    const addr = addressOf(b.src);
    if (!addr || !SLOT_TYPES.has(b.type)) continue;
    if (kept(keep, b.id)) { keptCount++; continue; }  // the Guide sings the base block as is
    if (seen.has(addr.key)) continue;
    seen.add(addr.key);
    slots.push({ id: b.id, type: b.type, tone: Number.isFinite(b.tone) ? b.tone : null, text: b.text || '', mark, addr });
  }
  return { slots, kept: keptCount };
}

// ── Alignment ────────────────────────────────────────────────────────────────

const words = (s) => new Set(String(s).toLowerCase().match(/[a-z]{4,}/g));
function overlap(a, b) {
  const A = words(a), B = words(b);
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  const union = A.size + B.size - n;
  return union ? n / union : 0;
}

function compatible(g, s) {
  if (g.type !== s.type) return false;
  if (g.tone != null && s.tone != null && g.tone !== s.tone) return false;
  return marksPair(g.mark, s.mark);
}

/**
 * Order-preserving alignment of Guide items with render slots that pairs as
 * many as it can; among those, the one with the most word overlap. Returns
 * [[guideIndex, slotIndex], …].
 */
function align(items, slots) {
  const n = items.length, m = slots.length;
  const better = (a, b) => (a.p !== b.p ? a.p > b.p : a.o > b.o + 1e-12);
  const dp = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => ({ p: 0, o: 0, step: null })));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      // On a full tie, pair as early as possible: an extra Guide hymn is
      // taken to follow the hymns it shares with the base, not precede them.
      let best = null;
      if (compatible(items[i], slots[j])) {
        const d = dp[i + 1][j + 1];
        best = { p: d.p + 1, o: d.o + overlap(items[i].text, slots[j].text), step: 'p' };
      }
      const skipGuide = { ...dp[i + 1][j], step: 'g' };
      if (!best || better(skipGuide, best)) best = skipGuide;
      const skipSlot = dp[i][j + 1];
      if (better(skipSlot, best)) best = { ...skipSlot, step: 's' };
      dp[i][j] = best;
    }
  }
  const pairs = [];
  let i = 0, j = 0;
  while (i < n) {        // past the last slot every step is null: the Guide items left are unpaired
    const step = dp[i][j].step;
    if (step === 'p') { pairs.push([i, j]); i++; j++; }
    else if (step === 's') j++;
    else i++;
  }
  return pairs;
}

/**
 * A verse pairs only together with the hymn it introduces (Lauds, Aposticha):
 * when the render's verse slot is followed by a hymn slot, the Guide's verse
 * must be followed by a hymn that pairs with THAT slot, or the verse does not
 * pair. (A saint's verse whose hymn found no slot would otherwise land on an
 * Octoechos verse.) A render verse with no hymn slot after it (a prokeimenon's
 * verses: its refrain repeats are one slot) stands alone.
 */
function versesWithTheirHymns(items, slots, pairs) {
  const slotOf = new Map(pairs);
  const nextHymn = (list, k) => {
    for (let x = k + 1; x < list.length; x++) if (list[x].type === 'hymn') return x;
    return -1;
  };
  return pairs.filter(([i, j]) => {
    if (items[i].type !== 'verse') return true;
    const sj = nextHymn(slots, j);
    if (sj < 0) return true;
    return slotOf.get(nextHymn(items, i)) === sj;     // no Guide hymn after it (-1): never a slot
  });
}

// ── The archive ──────────────────────────────────────────────────────────────

/** Every converted file under `dir`: [{ rel, data }], sorted by date, service.
 *  A file that is not a propers file is skipped and counted, never quoted. */
function readConverted(dir) {
  const out = [];
  const skipped = [];
  const walk = (abs) => {
    let ents = [];
    try { ents = fs.readdirSync(abs, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(abs, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.json')) continue;
      const rel = path.relative(dir, p).split(path.sep).join('/');
      let data;
      try { data = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (_) { skipped.push({ file: rel, why: 'not JSON' }); continue; }
      if (!isObj(data) || !isObj(data.sections) || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) || typeof data.service !== 'string') {
        skipped.push({ file: rel, why: 'not a converted propers file' });
        continue;
      }
      if (data.file && data.file.duplicate) { skipped.push({ file: rel, why: 'a duplicate upload' }); continue; }
      out.push({ rel, data });
    }
  };
  walk(dir);
  out.sort((a, b) => (a.data.date + a.data.service + a.rel).localeCompare(b.data.date + b.data.service + b.rel));
  return { files: out, skipped };
}

// ── Base lookups ─────────────────────────────────────────────────────────────

/** Reads the base the layers sit on: variable-sources/ files and oca.db rows. */
function makeBase({ root = ROOT } = {}) {
  const files = new Map();
  let db = null;
  const open = () => {
    if (!db) {
      const { DatabaseSync } = require('node:sqlite');
      db = new DatabaseSync(path.join(root, 'storage', 'oca.db'), { readOnly: true });
    }
    return db;
  };
  return {
    node(rel) {
      if (!files.has(rel)) {
        let data = null;
        try { data = JSON.parse(fs.readFileSync(path.join(root, 'variable-sources', rel), 'utf8')); } catch (_) {}
        files.set(rel, data);
      }
      return files.get(rel);
    },
    commemoration(id) {
      return open().prepare('SELECT month, day, title FROM commemorations WHERE id = ?').get(id);
    },
    stichera(commemoration, section, order) {
      return open().prepare('SELECT text, tone FROM stichera WHERE commemoration_id = ? AND section = ? AND "order" = ?')
        .get(commemoration, section, order);
    },
    troparion(commemoration, type, pronoun) {
      return open().prepare('SELECT text, tone FROM troparia WHERE commemoration_id = ? AND type = ? AND pronoun = ?')
        .get(commemoration, type, pronoun);
    },
    close() { if (db) { db.close(); db = null; } },
  };
}

// ── The render ───────────────────────────────────────────────────────────────

/**
 * An in-process renderer: (service, date) → blocks, with the layer's rules and
 * the base text. Sets this process's private roots to an empty directory and
 * clears the store, so nothing licensed reaches the render.
 */
function makeRenderer({ layer = 'antiochian', root = ROOT } = {}) {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'gl128-empty-'));
  process.env.PRIVATE_VARIABLE_SOURCES_DIR = empty;
  delete process.env.JURISDICTION_PROPERS_DIR;
  delete process.env.JURISDICTION_PUBLIC;
  const lib = require(path.join(root, 'server-lib'));
  const log = console.log, warn = console.warn;
  console.log = () => {}; console.warn = () => {};     // boot's progress lines
  let ctx;
  try { ctx = lib.boot(); } finally { console.log = log; console.warn = warn; }
  const { registerInMemoryOverlay } = require(path.join(root, 'server-lib', 'overlays', 'in-memory'));
  registerInMemoryOverlay(RENDER_STACK, {
    manifest: { name: 'GL-128 alignment render', kind: 'parish', jurisdiction: RENDER_JURISDICTION,
      extends: [layer], listed: false },
    data: {},
  });
  const get = (url) => new Promise((resolve, reject) => {
    let status = 0; const chunks = [];
    const res = {
      setHeader() {}, getHeader() {}, removeHeader() {},
      writeHead(s) { status = s; },
      write(c) { chunks.push(String(c)); },
      on() {}, once() {},
      end(body) { chunks.push(String(body ?? '')); resolve({ status, body: chunks.join('') }); },
    };
    try { lib.dispatch({ url, method: 'GET', headers: { host: 'localhost' } }, res, ctx); } catch (e) { reject(e); }
  });
  const cache = new Map();
  const render = async (service, date) => {
    const ep = ENDPOINTS[service];
    if (!ep) return null;
    const url = `${ep}?date=${date}&translation=${RENDER_STACK}&format=json`;
    if (!cache.has(url)) {
      const r = await get(url);
      let blocks = null;
      if (r.status === 200) { try { blocks = JSON.parse(r.body).blocks; } catch (_) {} }
      cache.set(url, blocks);
    }
    return cache.get(url);
  };
  render.stack = RENDER_STACK;
  // Any URL, uncached, on the same booted server: { status, body } (GL-131's
  // contract renders the real jurisdiction's stack with it).
  render.get = get;
  render.clear = () => cache.clear();
  render.dispose = () => { try { fs.rmSync(empty, { recursive: true, force: true }); } catch (_) {} };
  return render;
}

// ── Collecting pairs ─────────────────────────────────────────────────────────

/**
 * Two texts at one address are the SAME HYMN (editions: re-edits of one
 * translation) when their word overlap reaches this; below it they are
 * different hymns. The archive pairs different hymns with one slot when type,
 * tone and marks agree (a feast's prokeimenon on the weekly prokeimenon slot,
 * a saint's verse on an Octoechos verse slot), so "newest wins" over all texts
 * would write the wrong hymn. Checked on the archive (GL-128 handoff,
 * 2026-12-22): see projects/antiochian-liturgy/NOTES.md.
 */
const SAME_HYMN = 0.3;

/** An address's observations → its editions, newest first. */
function editionsOf(obs) {
  const by = new Map();
  for (const o of obs) {
    const k = norm(o.text);
    if (!by.has(k)) by.set(k, { sha256: sha256(k), dates: new Set(), text: o.text, latest: '', tone: o.tone });
    const e = by.get(k);
    e.dates.add(o.date);
    if (o.date >= e.latest) { e.latest = o.date; e.text = o.text; if (o.tone != null) e.tone = o.tone; }
  }
  return [...by.values()]
    .map(e => ({ ...e, dates: [...e.dates].sort() }))
    .sort((a, b) => b.latest.localeCompare(a.latest) || a.sha256.localeCompare(b.sha256));
}

/**
 * An address's observations → its HYMNS: editions grouped by word overlap
 * (SAME_HYMN). An edition joins a hymn only when it overlaps EVERY edition
 * already in it: short texts (psalm verses) share common words, and joining on
 * any one overlap would chain different verses into one "hymn". Editions are
 * taken most-attested first (a stable sort of editionsOf's newest-then-sha256
 * order), so the grouping does not depend on reading order: when A and C are
 * different hymns and B overlaps both, B joins the better-attested one. Each
 * hymn: its editions in editionsOf's order (newest first), and every date it
 * was sung. Best-attested first (most dates), then newest, then sha256.
 */
function hymnsOf(obs) {
  return groupHymns(editionsOf(obs));
}

/** hymnsOf from editions already in editionsOf's shape and order (the oracle
 *  drops one date from them, GL-130). */
function groupHymns(eds) {
  const rank = new Map(eds.map((e, i) => [e, i]));
  const seedOrder = [...eds].sort((a, b) => b.dates.length - a.dates.length);
  const groups = [];
  for (const e of seedOrder) {
    const home = groups.find(gr => gr.every(x => overlap(x.text, e.text) >= SAME_HYMN));
    if (home) home.push(e); else groups.push([e]);
  }
  return groups
    .map(gr => gr.sort((a, b) => rank.get(a) - rank.get(b)))
    .map(editions => ({ editions, dates: [...new Set(editions.flatMap(e => e.dates))].sort() }))
    .sort((a, b) => b.dates.length - a.dates.length
      || b.editions[0].latest.localeCompare(a.editions[0].latest)
      || a.editions[0].sha256.localeCompare(b.editions[0].sha256));
}

/**
 * Which hymn an address takes: the one attested on the most dates, and of it
 * the newest edition. Two hymns attested on as many dates: AMBIGUOUS, nothing
 * written. Returns { hymn | null, others: the hymns not written }.
 */
function chooseHymn(obs) {
  return chooseAmong(hymnsOf(obs));
}

/** chooseHymn over hymns already grouped (hymnsOf's order). */
function chooseAmong(hymns) {
  if (hymns.length > 1 && hymns[1].dates.length === hymns[0].dates.length) return { hymn: null, others: hymns };
  return { hymn: hymns[0], others: hymns.slice(1) };
}

/** Commemorations whose Menaion rows a render sings, for an added hymn in a
 *  section with no stichera row to stand next to. */
const commsOf = (blocks) => new Set(blocks.filter(b => b.src && (b.src.table === 'stichera' || b.src.table === 'troparia'))
  .map(b => b.src.commemoration));

/**
 * One Guide section against its render: the Guide's items, the render's slots,
 * the pairs, the kept slots, and each unpaired Guide HYMN with the `add`
 * address it would attach to (null: none). Shared with the oracle (GL-130),
 * so both see the same pairing.
 */
function alignSection(entries, blocks, section, comms) {
  const { items, keep } = guideItems(entries);
  const { slots, kept: keptCount } = renderSlots(blocks, section, keep);
  const paired = versesWithTheirHymns(items, slots, align(items, slots));
  const slotOf = new Map(paired);
  const unpaired = [];
  items.forEach((g, i) => {
    if (slotOf.has(i) || g.type !== 'hymn') return;
    unpaired.push({ i, attach: attachAdd(items, slots, slotOf, i, section, comms) });
  });
  return { items, slots, paired, kept: keptCount, unpaired };
}

/**
 * Align every converted file with its render and collect the observations.
 * `render(service, date)` → blocks | null. Returns the per-address
 * observations and the alignment report (no text).
 */
async function collect(files, render) {
  const pairs = new Map();      // address key → { addr, obs: [{ date, text, tone }] }
  const adds = new Map();       // add key → { add, obs }
  const gaps = new Map();       // address key → { addr, section, service, dates: Set }
  const guideOnly = [];         // { date, service, section, position, type, attachedTo }
  const sections = { aligned: 0, notInRender: [], notInGuide: new Map() };
  const unrendered = [];
  let keptSlots = 0;

  for (const { rel, data } of files) {
    const blocks = await render(data.service, data.date);
    if (!Array.isArray(blocks)) { unrendered.push({ file: rel, service: data.service, date: data.date }); continue; }
    const rendered = new Set(blocks.map(b => b.section));
    const comms = commsOf(blocks);

    for (const [section, entries] of Object.entries(data.sections)) {
      if (!Array.isArray(entries)) continue;
      if (!rendered.has(section)) { sections.notInRender.push({ file: rel, section }); continue; }
      sections.aligned++;
      const { items, slots, paired, kept: k, unpaired } = alignSection(entries, blocks, section, comms);
      keptSlots += k;
      const pairedSlots = new Set(paired.map(([, j]) => j));

      for (const [i, j] of paired) {
        const g = items[i], s = slots[j];
        if (!pairs.has(s.addr.key)) pairs.set(s.addr.key, { addr: s.addr, obs: [] });
        pairs.get(s.addr.key).obs.push({ date: data.date, text: g.text, tone: g.tone });
      }
      slots.forEach((s, j) => {
        if (pairedSlots.has(j)) return;
        if (!gaps.has(s.addr.key)) gaps.set(s.addr.key, { addr: s.addr, section, service: data.service, dates: new Set() });
        gaps.get(s.addr.key).dates.add(data.date);
      });

      // Guide hymns with no slot: attach to the commemoration whose stichera
      // stand next to them, else report them unattached.
      for (const { i, attach } of unpaired) {
        const g = items[i];
        guideOnly.push({ date: data.date, service: data.service, section, position: g.index, id: g.id,
          attachedTo: attach ? attach.key : null });
        if (!attach) continue;
        if (!adds.has(attach.key)) adds.set(attach.key, { add: attach, obs: [] });
        adds.get(attach.key).obs.push({ date: data.date, text: g.text, tone: g.tone });
      }
    }
    // Render sections with variable slots the Guide file does not print.
    for (const s of rendered) {
      if (s in data.sections) continue;
      if (!blocks.some(b => b.section === s && b.src)) continue;
      const k = `${data.service} | ${s}`;
      sections.notInGuide.set(k, (sections.notInGuide.get(k) || 0) + 1);
    }
  }
  return { pairs, adds, gaps, guideOnly, sections, unrendered, keptSlots };
}

/**
 * Where an unpaired Guide hymn goes: an `add` of the commemoration whose
 * stichera row is its nearest paired neighbour in the section (before it,
 * else after it). A Glory hymn takes order 0 and a Now hymn order -1 (the
 * base's convention); a body hymn sits just after the row before it, or just
 * before the row after it. With no stichera neighbour, the render's one
 * Menaion commemoration takes it, when there is exactly one.
 */
function attachAdd(items, slots, slotOf, i, section, comms) {
  const rowAt = (k) => {
    const j = slotOf.get(k);
    return j == null ? null : (slots[j].addr.kind === 'stichera' ? slots[j].addr : null);
  };
  let before = null, after = null, stepsBefore = 0, stepsAfter = 0;
  for (let k = i - 1; k >= 0; k--) { stepsBefore++; if ((before = rowAt(k))) break; }
  for (let k = i + 1; k < items.length; k++) { stepsAfter++; if ((after = rowAt(k))) break; }
  const g = items[i];
  const anchor = before || after;
  let commemoration, dbSection;
  if (anchor) { commemoration = anchor.commemoration; dbSection = anchor.section; }
  else if (comms.size === 1 && DB_SECTION[section]) { commemoration = [...comms][0]; dbSection = DB_SECTION[section]; }
  else return null;
  let order;
  if (g.mark === 'glory' || g.mark === 'glorynow') order = 0;
  else if (g.mark === 'now') order = -1;
  else if (before && before.order > 0) order = before.order + stepsBefore / 10;   // before is the anchor
  else if (after && after.commemoration === commemoration && after.order > 0) order = after.order - stepsAfter / 10;
  else return null;
  order = Math.round(order * 1000) / 1000;
  return { key: `add stichera ${commemoration} ${dbSection} ${order}`, commemoration, section: dbSection, order };
}

// ── Building the layer files ─────────────────────────────────────────────────

const getIn = (root, p) => p.reduce((v, k) => (isObj(v) ? v[k] : undefined), root);

function setIn(root, p, value) {
  let cur = root;
  p.slice(0, -1).forEach((k) => {
    if (!isObj(cur[k])) cur[k] = {};
    cur = cur[k];
  });
  cur[p[p.length - 1]] = value;
}

// Sung text an object can hold BESIDE its `text` (a Lauds sticheron's verse, a
// canon troparion's refrain, a kontakion's ikos …). Surveyed over
// variable-sources/ (2026-12-22); the other strings beside `text` there are
// labels, melodies, canon ids, `_` notes, or fixed doxology connectors.
const SUNG_BESIDE_TEXT = ['verse', 'psalmVerse', 'refrain', 'ikos', 'glory', 'bothNow'];

/** The sung-text leaves under a node: strings, or an object's `text` and the
 *  sung text beside it (SUNG_BESIDE_TEXT). An array is complete only when the
 *  archive covers every one: otherwise writing it whole would leave base text
 *  (another translation) in it. */
function textLeaves(node, at = []) {
  if (typeof node === 'string') return [at];
  if (!isObj(node)) return [];
  if (typeof node.text === 'string') {
    return [[...at, 'text'], ...SUNG_BESIDE_TEXT.filter(k => k in node).flatMap(k => textLeaves(node[k], [...at, k]))];
  }
  // An array's keys are its indices ('0', '1'…), as pathStr writes them.
  return Object.entries(node)
    .filter(([k]) => !k.startsWith('_') && !META_KEYS.has(k))
    .flatMap(([k, v]) => textLeaves(v, [...at, k]));
}

const pathStr = (p) => p.join('/');

/**
 * Where a node address's text goes in the base file: its sung leaf (the string
 * itself, or the object's `text`), and the index in that path of the first
 * array it passes through (-1: none; the overlay then writes the array whole).
 * No leaf: { why }.
 */
function nodeLeaf(base, addr) {
  const tree = base.node(addr.rel);
  const v = getIn(tree, addr.path);
  const leaf = typeof v === 'string' ? addr.path : (isObj(v) && typeof v.text === 'string' ? [...addr.path, 'text'] : null);
  if (!leaf) return { why: v === undefined ? 'no base node' : 'a node holding several hymns' };
  let at = -1;
  for (let k = 0, cur = tree; k < leaf.length; k++) {
    if (Array.isArray(cur)) { at = k; break; }
    cur = cur[leaf[k]];
  }
  return { leaf, at };
}

/**
 * Collected observations → the layer files and the report.
 * Returns { overlays: Map(relPath → json), menaion: json, report }.
 */
function build(collected, { base, layer = 'antiochian', files = [] }) {
  const { pairs, adds, gaps, guideOnly, sections, unrendered, keptSlots } = collected;
  const report = {
    layer,
    counts: { files: files.length, sectionsAligned: sections.aligned, pairedAddresses: 0, pairedObservations: 0,
      written: 0, editions: 0, guideOnly: guideOnly.length, guideOnlyAttached: 0, adds: 0, gapAddresses: 0,
      gapsNeverFilled: 0, pendingArrays: 0, unlayerable: 0, unresolved: 0, otherHymns: 0, ambiguous: 0, keptSlots },
    paired: [], editions: [], otherHymns: [], ambiguous: [], guideOnly: [], gaps: [], pendingArrays: [], unlayerable: [],
    unresolved: [],
    sectionsNotInRender: sections.notInRender, sectionsNotInGuide: Object.fromEntries([...sections.notInGuide].sort()),
    unrendered,
  };

  const overlays = new Map();   // rel → { tree, fill: { entries, pending } }
  const arrays = new Map();     // `${rel} ${arrayPath}` → { rel, at, leaves: Map(leafPath → value) }
  const entries = [];
  const editionsMeta = (eds) => eds.map(e => ({ sha256: e.sha256, dates: e.dates }));
  const short = (h) => ({ sha256: h.editions[0].sha256.slice(0, 12), editions: h.editions.length, dates: h.dates });
  /** The hymn an address takes (chooseHymn), reported; null when ambiguous. */
  const decide = (key, obs) => {
    const { hymn, others } = chooseHymn(obs);
    if (!hymn) {
      report.counts.ambiguous++;
      report.ambiguous.push({ address: key, hymns: others.map(short) });
      return null;
    }
    if (hymn.editions.length > 1) {
      report.counts.editions++;
      report.editions.push({ address: key, editions: hymn.editions.map(e => ({ sha256: e.sha256.slice(0, 12), dates: e.dates })) });
    }
    if (others.length) {
      report.counts.otherHymns++;
      report.otherHymns.push({ address: key, written: short(hymn), hymns: others.map(short) });
    }
    const meta = { sources: hymn.dates, editions: editionsMeta(hymn.editions),
      ...(others.length ? { otherHymns: others.map(h => ({ dates: h.dates, editions: editionsMeta(h.editions) })) } : {}) };
    return { newest: hymn.editions[0], meta };
  };
  const overlay = (rel) => {
    if (!overlays.has(rel)) overlays.set(rel, { tree: {}, fill: { entries: {}, pending: {} } });
    return overlays.get(rel);
  };

  for (const [key, { addr, obs }] of [...pairs].sort(([a], [b]) => a.localeCompare(b))) {
    const dates = new Set(obs.map(o => o.date)).size;
    report.counts.pairedAddresses++;
    report.counts.pairedObservations += obs.length;
    report.paired.push({ address: key, dates });
    if (!addr.layerable) {
      report.counts.unlayerable++;
      report.unlayerable.push({ address: key, kind: addr.kind, dates });
      continue;
    }
    const chosen = decide(key, obs);
    if (!chosen) continue;
    const { newest, meta } = chosen;
    if (addr.kind === 'node') {
      const { leaf, at, why } = nodeLeaf(base, addr);
      if (!leaf) {
        report.counts.unresolved++;
        report.unresolved.push({ address: key, why });
        continue;
      }
      const o = overlay(addr.rel);
      o.fill.entries[pathStr(leaf)] = meta;
      if (at < 0) { setIn(o.tree, leaf, newest.text); report.counts.written++; continue; }
      const ak = `${addr.rel} ${pathStr(leaf.slice(0, at))}`;
      if (!arrays.has(ak)) arrays.set(ak, { rel: addr.rel, at: leaf.slice(0, at), leaves: new Map() });
      arrays.get(ak).leaves.set(pathStr(leaf.slice(at)), newest.text);
      continue;
    }
    // A Menaion row: a replacement verified by the base row's sha256.
    const comm = base.commemoration(addr.commemoration);
    const row = addr.kind === 'stichera'
      ? base.stichera(addr.commemoration, addr.section, addr.order)
      : base.troparion(addr.commemoration, addr.type, addr.pronoun);
    if (!comm || !row || typeof row.text !== 'string') {
      report.counts.unresolved++;
      report.unresolved.push({ address: key, why: 'no base row' });
      continue;
    }
    const hymn = addr.kind === 'stichera'
      ? { table: 'stichera', section: addr.section, order: addr.order }
      : { table: 'troparia', type: addr.type };
    entries.push({
      key: layer,
      variantId: addr.kind === 'stichera' ? `${addr.commemoration}#${addr.section}#${addr.order}` : `${addr.commemoration}#${addr.type}`,
      target: { kind: 'menaion', commemoration: { month: comm.month, day: comm.day, title: comm.title }, hymn, expect: [sha256(row.text)] },
      value: { ...(newest.tone != null ? { tone: newest.tone } : {}), text: newest.text },
      _meta: meta,
    });
    report.counts.written++;
  }

  // Arrays: written whole, only when every hymn in them is covered.
  for (const [ak, { rel, at, leaves }] of [...arrays].sort(([a], [b]) => a.localeCompare(b))) {
    const baseArr = getIn(base.node(rel), at);
    const all = textLeaves(baseArr).map(pathStr);
    const covered = all.filter(p => leaves.has(p));
    const o = overlay(rel);
    if (covered.length === all.length) {
      const arr = structuredClone(baseArr);
      for (const p of all) setIn(arr, p.split('/').map(k => (/^\d+$/.test(k) ? Number(k) : k)), leaves.get(p));
      setIn(o.tree, at, arr);
      report.counts.written += covered.length;
    } else {
      for (const [p, text] of leaves) o.fill.pending[`${pathStr(at)}/${p}`] = text;
      report.counts.pendingArrays++;
      report.pendingArrays.push({ address: `node ${ak}`, covered: covered.length, of: all.length });
    }
  }

  // Added hymns: one entry per address, only where the base has no row.
  for (const [key, { add, obs }] of [...adds].sort(([a], [b]) => a.localeCompare(b))) {
    const comm = base.commemoration(add.commemoration);
    if (!comm || base.stichera(add.commemoration, add.section, add.order)) {
      report.counts.unresolved++;
      report.unresolved.push({ address: key, why: comm ? 'the base holds this address' : 'no commemoration' });
      continue;
    }
    const chosen = decide(key, obs);
    if (!chosen) continue;
    const { newest, meta } = chosen;
    entries.push({
      key: layer,
      kind: 'add',
      variantId: `add#${add.commemoration}#${add.section}#${add.order}`,
      target: { kind: 'menaion', commemoration: { month: comm.month, day: comm.day, title: comm.title },
        hymn: { table: 'stichera', section: add.section, order: add.order } },
      value: { ...(newest.tone != null ? { tone: newest.tone } : {}), text: newest.text },
      _meta: meta,
    });
    report.counts.adds++;
  }

  for (const g of guideOnly) {
    if (g.attachedTo) report.counts.guideOnlyAttached++;
    report.guideOnly.push(g);
  }
  for (const [key, g] of [...gaps].sort(([a], [b]) => a.localeCompare(b))) {
    const everFilled = pairs.has(key);
    report.counts.gapAddresses++;
    if (!everFilled) report.counts.gapsNeverFilled++;
    report.gaps.push({ address: key, service: g.service, section: g.section, dates: g.dates.size, filledElsewhere: everFilled });
  }

  const overlayFiles = new Map();
  for (const [rel, { tree, fill }] of [...overlays].sort(([a], [b]) => a.localeCompare(b))) {
    overlayFiles.set(rel, { _fill: { generatedBy: GENERATED_BY, layer, entries: fill.entries, pending: fill.pending }, ...tree });
  }
  entries.sort((a, b) => a.variantId.localeCompare(b.variantId));
  const menaion = { _meta: { generatedBy: GENERATED_BY, layer, entries: entries.length }, entries };
  return { overlays: overlayFiles, menaion, report };
}

/** Align and build in one step. */
async function fillLayers({ files, render, base, layer = 'antiochian' }) {
  const collected = await collect(files, render);
  return build(collected, { base, layer, files });
}

// ── Writing ──────────────────────────────────────────────────────────────────

const generated = (file) => {
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    return (d?._fill?.generatedBy || d?._meta?.generatedBy) === GENERATED_BY;
  } catch (_) { return false; }
};

/** Refuse an output inside the checkout that git does not ignore. */
function assertPrivate(outDir) {
  const abs = path.resolve(outDir);
  const rel = path.relative(ROOT, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return;
  try {
    execFileSync('git', ['check-ignore', '-q', path.join(rel, 'probe.json')], { cwd: ROOT, stdio: 'ignore' });
  } catch (_) {
    throw new Error(`--out ${rel} is inside the checkout and not git-ignored: licensed text must never be committed`);
  }
}

/** Write the layer files. Returns the paths written (relative to outDir). */
function writeLayers(result, outDir, { layer = 'antiochian', force = false } = {}) {
  assertPrivate(outDir);
  const written = [];
  const put = (rel, json) => {
    const file = path.join(outDir, rel);
    if (fs.existsSync(file) && !force && !generated(file)) {
      throw new Error(`${rel} exists and was not written by ${GENERATED_BY} (use --force to replace it)`);
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(json, null, 1) + '\n');
    written.push(rel);
  };
  for (const [rel, json] of result.overlays) put(path.join(layer, rel), json);
  put(path.join('menaion-layers', `${layer}.json`), result.menaion);
  // An overlay this script wrote on an earlier run that this run does not
  // produce (the archive no longer pairs it) is removed, never left stale.
  const mine = new Set(written.map(w => path.resolve(outDir, w)));
  const walk = (abs) => {
    let ents = [];
    try { ents = fs.readdirSync(abs, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(abs, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.json') && !mine.has(path.resolve(p)) && generated(p)) fs.rmSync(p);
    }
  };
  walk(path.join(outDir, layer));
  return written;
}

function summary(report) {
  const c = report.counts;
  return [
    `files ${c.files}, sections aligned ${c.sectionsAligned}, render slots kept as base ${c.keptSlots}`,
    `paired: ${c.pairedAddresses} addresses (${c.pairedObservations} pairs), ${c.written} written, ${c.pendingArrays} arrays incomplete (pending)`,
    `editions: ${c.editions} addresses whose written hymn has re-edits (its newest written)`,
    `other hymns: ${c.otherHymns} addresses where a different hymn was outvoted (best-attested written); ambiguous: ${c.ambiguous} (a tie, nothing written)`,
    `Guide-only hymns: ${c.guideOnly} (${c.guideOnlyAttached} attached; ${c.adds} add entries)`,
    `gaps: ${c.gapAddresses} addresses unpaired on some date, ${c.gapsNeverFilled} with no Guide text at all`,
    `unlayerable: ${c.unlayerable} addresses (no layer holds them), unresolved: ${c.unresolved}`,
    `files not rendered: ${report.unrendered.length}; Guide sections not in the render: ${report.sectionsNotInRender.length}`,
  ].join('\n');
}

// ── CLI ──────────────────────────────────────────────────────────────────────

async function main(argv) {
  const args = argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const valued = new Set(['--out', '--layer', '--report']);
  const positional = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
  if (positional.length !== 1) {
    console.error('usage: node scripts/antiochian/fill-layers.js <converted-dir> [--out <dir>] [--layer <id>] [--report <file>] [--dry-run] [--force]');
    return 2;
  }
  const dir = path.resolve(positional[0]);
  const layer = opt('--layer', 'antiochian');
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(layer)) { console.error(`bad --layer ${layer}`); return 2; }
  const out = path.resolve(opt('--out', path.join(ROOT, 'local-sources', 'variable-sources')));
  const dry = args.includes('--dry-run');
  if (!dry) assertPrivate(out);

  const { files, skipped } = readConverted(dir);
  console.log(`${files.length} converted files${skipped.length ? `, ${skipped.length} skipped` : ''}`);
  const render = makeRenderer({ layer });
  const base = makeBase();
  try {
    const result = await fillLayers({ files, render, base, layer });
    result.report.skipped = skipped;
    console.log(summary(result.report));
    if (!dry) {
      const written = writeLayers(result, out, { layer, force: args.includes('--force') });
      console.log(`wrote ${written.length} layer files under ${path.relative(ROOT, out) || out}`);
    }
    const reportFile = opt('--report', null);
    if (reportFile) {
      fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
      fs.writeFileSync(reportFile, JSON.stringify(result.report, null, 1) + '\n');
      console.log(`report: ${reportFile}`);
    }
  } finally {
    base.close();
    render.dispose();
  }
  return 0;
}

if (require.main === module) {
  main(process.argv).then((code) => process.exit(code), (err) => {
    // Never the stack's quoted values: the message names a file or an address.
    console.error(`fill-layers: ${err.message}`);
    process.exit(1);
  });
}

module.exports = {
  fillLayers, collect, build, readConverted, makeBase, makeRenderer, writeLayers, summary,
  align, versesWithTheirHymns, guideItems, renderSlots, alignSection, commsOf, addressOf, markOf, marksPair, overlap,
  textLeaves, editionsOf, hymnsOf, groupHymns, chooseHymn, chooseAmong, getIn, pathStr, nodeLeaf, norm, sha256,
  SAME_HYMN, GENERATED_BY, RENDER_STACK, META_KEYS, SUNG_BESIDE_TEXT,
};
