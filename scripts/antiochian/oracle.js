#!/usr/bin/env node
'use strict';

// The Guide oracle with leave-one-out (GL-130).
//
//   npm run antiochian:oracle -- <converted-dir>
//        [--report <file>]   the full scorecard as JSON (keys and counts only)
//        [--since <date>]    score only Guide files dated on or after it
//                            (the layers still come from every file)
//        [--window-years <n>] score only the last n archived years (since =
//                            the newest file's date minus n years) and record
//                            `window.years` in the report: the scorecard the
//                            server's corpus gate reads (GL-131,
//                            server-lib/overlays/jurisdiction-corpus.js) must
//                            be written this way
//        [--top <n>]         worst addresses printed (default 30)
//
// Design: projects/antiochian-liturgy/design/any-date.md ("The oracle").
// Every archived Guide file is a test whose answer the Archdiocese has already
// published. For each converted file (date D, service S) the engine renders D
// with the Antiochian rules, the layers and NO propers swap, and each of the
// Guide's hymns is compared with what the engine sings in its slot, by `src`:
//
//   match       normalized text equal (the edition the layers serve)
//   differs     the same hymn, another edition (word overlap ≥ SAME_HYMN)
//   wrong-hymn  the rules chose a different hymn: the slot's layer text is
//               another hymn (other-hymn), the engine has no slot for the
//               Guide's hymn (no-slot), or does not render its section at all
//               (no-section). A rule ticket (GL-120).
//   missing     the engine's slot has no Antiochian text: the address was
//               sung only on D (sole-source), its texts tie (ambiguous), it
//               sits in an array the other dates do not cover whole
//               (array-incomplete), or no layer can hold it (unlayerable,
//               unresolved). A coverage gap (GL-129).
//
// LEAVE-ONE-OUT. The layers are filled from these same files (GL-128), so a
// plain comparison would always match. Rendering D, D's own observations are
// left out: an entry whose only source date is D is missing, an edition seen
// only on D is not served, and the hymn an address takes is re-voted without D.
//
// HOW "the engine with the layers" is computed. A layered render puts, at each
// block, the layer entry at that block's `src` address (the GL-119 overlay by
// node path, the GL-133 Menaion layer by row; that is how fill-layers writes
// them). So the oracle renders each file ONCE with the base text, exactly as
// fill-layers does (fill.makeRenderer: the Antiochian rules, an invalid
// jurisdiction so no Guide file is swapped in, empty private roots), pairs the
// Guide's hymns with the render's slots with fill-layers' own alignment
// (alignSection), and asks, per slot, what fill-layers' choice (chooseAmong,
// nodeLeaf, the whole-array rule, the base-row check) would write there from
// every date but D. No layer file is read or written, and no file is rendered
// twice: re-filling the layers and re-rendering for each of ~8,500 dates would
// give the same answer at thousands of times the cost.
//
// Render slots the Guide does not sing are counted as `unsung`, outside the
// four outcomes. Kept base blocks (`keep`) are not scored.
//
// LICENSED TEXT. The input carries it; nothing this prints or writes does.
// Keys are addresses (file path, node path, commemoration id, section), dates
// and counts. CI runs synthetic fixtures only (test/contracts/antiochian-oracle.test.js).

const fs = require('fs');
const path = require('path');
const fill = require('./fill-layers');
// The season key the server's corpus gate reads the scorecard by (GL-131):
// one function, so the two cannot disagree.
const { seasonOf } = require('../../server-lib/overlays/jurisdiction-corpus');

const OUTCOMES = ['match', 'differs', 'wrong-hymn', 'missing'];

// ── Survey: one render and one alignment per file ───────────────────────────

/**
 * Align every converted file with its render. Returns the per-file records
 * the scoring reads, and the per-address observations fill-layers' collect
 * would gather from the same files (pairs, adds).
 */
async function survey(files, render) {
  const pairs = new Map();     // address key → { addr, obs: [{ date, text, tone }] }
  const adds = new Map();      // add key → { add, obs }
  const records = [];
  const unrendered = [];
  const observe = (map, key, holder, o) => {
    if (!map.has(key)) map.set(key, { ...holder, obs: [] });
    map.get(key).obs.push(o);
  };

  for (const { rel, data } of files) {
    const blocks = await render(data.service, data.date);
    if (!Array.isArray(blocks)) { unrendered.push({ file: rel, service: data.service, date: data.date }); continue; }
    const rendered = new Set(blocks.map(b => b.section));
    const comms = fill.commsOf(blocks);
    const rec = { rel, date: data.date, service: data.service, sections: [] };
    for (const [section, entries] of Object.entries(data.sections)) {
      if (!Array.isArray(entries)) continue;
      if (!rendered.has(section)) {
        rec.sections.push({ section, notInRender: true, items: fill.guideItems(entries).items });
        continue;
      }
      const { items, slots, paired, unpaired } = fill.alignSection(entries, blocks, section, comms);
      const pairedSlots = new Set(paired.map(([, j]) => j));
      for (const [i, j] of paired) {
        observe(pairs, slots[j].addr.key, { addr: slots[j].addr }, { date: data.date, text: items[i].text, tone: items[i].tone });
      }
      for (const { i, attach } of unpaired) {
        if (attach) observe(adds, attach.key, { add: attach }, { date: data.date, text: items[i].text, tone: items[i].tone });
      }
      rec.sections.push({
        section,
        items,
        paired: paired.map(([i, j]) => [i, slots[j].addr.key]),
        unpaired: unpaired.map(({ i, attach }) => [i, attach ? attach.key : null]),
        unsung: slots.filter((_, j) => !pairedSlots.has(j)).map(s => s.addr.key),
      });
    }
    records.push(rec);
  }
  return { records, pairs, adds, unrendered };
}

// ── The engine with the layers, date D left out ─────────────────────────────

/** Editions (editionsOf's shape and order) without date D: an edition seen
 *  only on D goes; the others keep their other dates, re-sorted newest first. */
function editionsWithout(eds, D) {
  return eds
    .map(e => ({ ...e, dates: e.dates.filter(d => d !== D) }))
    .filter(e => e.dates.length)
    .map(e => ({ ...e, latest: e.dates[e.dates.length - 1] }))
    .sort((a, b) => b.latest.localeCompare(a.latest) || a.sha256.localeCompare(b.sha256));
}

/**
 * What the layered engine sings at an address when rendering date D:
 * { text } or { why } (no Antiochian text: missing).
 */
function makeEngine({ pairs, adds, base }) {
  const editions = new Map();
  const editionsAt = (key, obs) => {
    if (!editions.has(key)) editions.set(key, fill.editionsOf(obs));
    return editions.get(key);
  };
  /** fill-layers' choice at an address from every date but D. Memoized for
   *  the current D (an array's leaves are asked again for each of its slots). */
  let memoDate = null;
  const memo = new Map();
  const choose = (key, obs, D) => {
    if (D !== memoDate) { memo.clear(); memoDate = D; }
    if (memo.has(key)) return memo.get(key);
    const eds = editionsWithout(editionsAt(key, obs), D);
    let out;
    if (!eds.length) out = { why: 'sole-source' };
    else {
      const { hymn } = fill.chooseAmong(fill.groupHymns(eds));
      out = hymn ? { hymn } : { why: 'ambiguous' };
    }
    memo.set(key, out);
    return out;
  };

  // Node addresses: their sung leaf, and for a leaf inside an array, every
  // address that writes a leaf of that array (the array is written whole).
  const leaves = new Map();    // address key → nodeLeaf result
  const arrays = new Map();    // `${rel} ${arrayPath}` → { all: [leafPath], by: Map(leafPath → [key]) }
  const arrayKey = (rel, at) => `${rel} ${fill.pathStr(at)}`;
  for (const [key, { addr }] of pairs) {
    if (addr.kind !== 'node') continue;
    const nl = fill.nodeLeaf(base, addr);
    leaves.set(key, nl);
    if (!nl.leaf || nl.at < 0) continue;
    const at = nl.leaf.slice(0, nl.at);
    const ak = arrayKey(addr.rel, at);
    if (!arrays.has(ak)) {
      arrays.set(ak, { all: fill.textLeaves(fill.getIn(base.node(addr.rel), at)).map(fill.pathStr), by: new Map() });
    }
    const by = arrays.get(ak).by;
    const lp = fill.pathStr(nl.leaf.slice(nl.at));
    by.set(lp, [...(by.get(lp) || []), key]);
  }

  const slot = (key, D) => {
    const { addr, obs } = pairs.get(key);     // every paired slot's address was observed
    if (!addr.layerable) return { why: 'unlayerable' };
    let nl = null;
    if (addr.kind === 'node') {
      nl = leaves.get(key);
      if (!nl.leaf) return { why: 'unresolved' };
    } else {
      const row = addr.kind === 'stichera'
        ? base.stichera(addr.commemoration, addr.section, addr.order)
        : base.troparion(addr.commemoration, addr.type, addr.pronoun);
      if (!base.commemoration(addr.commemoration) || !row || typeof row.text !== 'string') return { why: 'unresolved' };
    }
    const c = choose(key, obs, D);
    if (!c.hymn) return c;
    if (nl && nl.at >= 0) {
      const { all, by } = arrays.get(arrayKey(addr.rel, nl.leaf.slice(0, nl.at)));
      const covered = (lp) => (by.get(lp) || []).some(k => choose(k, pairs.get(k).obs, D).hymn);
      if (!all.every(covered)) return { why: 'array-incomplete' };
    }
    return { text: c.hymn.editions[0].text };
  };

  const added = (key, D) => {
    const { add, obs } = adds.get(key);       // every attached hymn's address was observed
    if (!base.commemoration(add.commemoration) || base.stichera(add.commemoration, add.section, add.order)) {
      return { why: 'unresolved' };
    }
    const c = choose(key, obs, D);
    return c.hymn ? { text: c.hymn.editions[0].text } : c;
  };

  return { slot, added };
}

/** One Guide hymn against what the engine sings there → { outcome, why? }. */
function judge(guideText, served) {
  if (served.why) return { outcome: 'missing', why: served.why };
  if (fill.norm(guideText) === fill.norm(served.text)) return { outcome: 'match' };
  if (fill.overlap(guideText, served.text) >= fill.SAME_HYMN) return { outcome: 'differs' };
  return { outcome: 'wrong-hymn', why: 'other-hymn' };
}

// ── The window ───────────────────────────────────────────────────────────────

/** `years` years before the newest file's date: the first date of the last
 *  `years` archived years (GL-131's window). Feb 29 falls to Mar 1. */
function windowSince(files, years) {
  const newest = files.reduce((m, f) => (f.data.date > m ? f.data.date : m), '');
  if (!newest) return null;
  const d = new Date(`${newest}T12:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

// ── Scoring ──────────────────────────────────────────────────────────────────

const tally = () => ({ match: 0, differs: 0, 'wrong-hymn': 0, missing: 0 });

/**
 * Score every surveyed file. Returns the scorecard: per service and season,
 * per address (worst first), the reasons, and the unscored files. Keys and
 * counts only.
 */
function score(surveyed, { base, since = null, detail = false } = {}) {
  const engine = makeEngine({ ...surveyed, base });
  const rows = new Map();      // `${service}|${season}` → row
  const addrs = new Map();     // key → { key, service, section, ...tally, dates: Set }
  const whys = { missing: {}, 'wrong-hymn': {} };
  const totals = { ...tally(), hymns: 0, unsung: 0, files: 0 };
  let skippedBySince = 0;
  let through = null;          // the newest scored file's date
  const items = [];            // detail: every judged Guide hymn (keys only)

  const row = (service, season) => {
    const k = `${service}|${season}`;
    if (!rows.has(k)) rows.set(k, { service, season, files: 0, hymns: 0, ...tally(), unsung: 0 });
    return rows.get(k);
  };
  const count = (r, key, service, section, date, { outcome, why }) => {
    if (detail) items.push({ date, service, section, key, outcome, ...(why ? { why } : {}) });
    r[outcome]++; r.hymns++;
    totals[outcome]++; totals.hymns++;
    if (why) whys[outcome][why] = (whys[outcome][why] || 0) + 1;
    if (!addrs.has(key)) addrs.set(key, { key, service, section, ...tally(), unsung: 0, dates: new Set() });
    const a = addrs.get(key);
    a[outcome]++;
    a.dates.add(date);
  };

  for (const rec of surveyed.records) {
    if (rec.date < (since || '')) { skippedBySince++; continue; }
    const D = rec.date;
    if (!through || D > through) through = D;
    const r = row(rec.service, seasonOf(D, rec.service));
    r.files++; totals.files++;
    for (const s of rec.sections) {
      if (s.notInRender) {
        const key = `section ${rec.service} | ${s.section}`;
        for (const _ of s.items) count(r, key, rec.service, s.section, D, { outcome: 'wrong-hymn', why: 'no-section' });
        continue;
      }
      for (const [i, key] of s.paired) count(r, key, rec.service, s.section, D, judge(s.items[i].text, engine.slot(key, D)));
      for (const [i, key] of s.unpaired) {
        if (key) count(r, key, rec.service, s.section, D, judge(s.items[i].text, engine.added(key, D)));
        else count(r, `unslotted ${rec.service} | ${s.section}`, rec.service, s.section, D, { outcome: 'wrong-hymn', why: 'no-slot' });
      }
      for (const key of s.unsung) {
        r.unsung++; totals.unsung++;
        if (!addrs.has(key)) addrs.set(key, { key, service: rec.service, section: s.section, ...tally(), unsung: 0, dates: new Set() });
        addrs.get(key).unsung++;
      }
    }
  }

  const rate = (x) => (x.hymns ? Math.round(((x.match + x.differs) / x.hymns) * 1000) / 10 : null);
  const byService = [...rows.values()]
    .map(x => ({ ...x, matchOrDiffers: rate(x) }))
    .sort((a, b) => a.service.localeCompare(b.service) || a.season.localeCompare(b.season));
  // Worst first: wrong hymns (a rule is wrong), then gaps, then other editions.
  const addresses = [...addrs.values()]
    .map(({ dates, ...a }) => ({ ...a, dates: dates.size }))
    .sort((a, b) => b['wrong-hymn'] - a['wrong-hymn'] || b.missing - a.missing || b.differs - a.differs
      || b.unsung - a.unsung || a.key.localeCompare(b.key));
  return {
    totals: { ...totals, matchOrDiffers: rate(totals) },
    byService,
    why: whys,
    addresses,
    unrendered: surveyed.unrendered,
    skippedBySince,
    // What was scored: the server's corpus gate (GL-131) reads `years`, set
    // by the CLI's --window-years.
    window: { since, through },
    ...(detail ? { items } : {}),
  };
}

/** Survey and score in one step. */
async function runOracle({ files, render, base, since = null, detail = false }) {
  const surveyed = await survey(files, render);
  return score(surveyed, { base, since, detail });
}

// ── Output ───────────────────────────────────────────────────────────────────

function summary(card, { top = 30 } = {}) {
  const pad = (s, n) => String(s).padEnd(n);
  const num = (s, n) => String(s).padStart(n);
  const t = card.totals;
  const lines = [
    `files scored ${t.files}, Guide hymns ${t.hymns}: match ${t.match}, differs ${t.differs}, wrong-hymn ${t['wrong-hymn']}, missing ${t.missing} (match+differs ${t.matchOrDiffers ?? '-'}%); unsung render slots ${t.unsung}`,
    `files not rendered: ${card.unrendered.length}${card.skippedBySince ? `; before --since: ${card.skippedBySince}` : ''}`,
    `missing by reason: ${JSON.stringify(card.why.missing)}`,
    `wrong-hymn by reason: ${JSON.stringify(card.why['wrong-hymn'])}`,
    '',
    `${pad('service', 9)} ${pad('season', 15)} ${num('files', 6)} ${num('hymns', 7)} ${num('match', 6)} ${num('differs', 7)} ${num('wrong', 6)} ${num('missing', 7)} ${num('m+d %', 6)} ${num('unsung', 6)}`,
    ...card.byService.map(r => `${pad(r.service, 9)} ${pad(r.season, 15)} ${num(r.files, 6)} ${num(r.hymns, 7)} ${num(r.match, 6)} ${num(r.differs, 7)} ${num(r['wrong-hymn'], 6)} ${num(r.missing, 7)} ${num(r.matchOrDiffers ?? '-', 6)} ${num(r.unsung, 6)}`),
    '',
    `worst addresses (top ${Math.min(top, card.addresses.length)} of ${card.addresses.length}): wrong / missing / differs / match / unsung, dates`,
    ...card.addresses.slice(0, top).map(a => `  ${num(a['wrong-hymn'], 4)} ${num(a.missing, 4)} ${num(a.differs, 4)} ${num(a.match, 4)} ${num(a.unsung, 4)} ${num(a.dates, 4)}  ${a.key}  [${a.service} | ${a.section}]`),
  ];
  return lines.join('\n');
}

// ── CLI ──────────────────────────────────────────────────────────────────────

async function main(argv) {
  const args = argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const valued = new Set(['--report', '--since', '--top', '--layer', '--window-years']);
  const positional = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
  const usage = 'usage: npm run antiochian:oracle -- <converted-dir> [--report <file>] [--since YYYY-MM-DD | --window-years <n>] [--top <n>] [--layer <id>]';
  if (positional.length !== 1) { console.error(usage); return 2; }
  let since = opt('--since', null);
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) { console.error(`bad --since ${since}`); return 2; }
  const windowYears = opt('--window-years', null);
  if (windowYears !== null && !/^[1-9]\d*$/.test(windowYears)) { console.error(`bad --window-years ${windowYears}`); return 2; }
  if (windowYears !== null && since) { console.error('--since and --window-years: give one'); return 2; }
  const top = Number(opt('--top', 30));
  if (!Number.isInteger(top) || top < 0) { console.error(`bad --top ${opt('--top')}`); return 2; }
  const layer = opt('--layer', 'antiochian');
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(layer)) { console.error(`bad --layer ${layer}`); return 2; }

  const { files, skipped } = fill.readConverted(path.resolve(positional[0]));
  console.log(`${files.length} converted files${skipped.length ? `, ${skipped.length} skipped` : ''}`);
  if (windowYears !== null) {
    since = windowSince(files, Number(windowYears));
    console.log(`window: the last ${windowYears} archived years, since ${since}`);
  }
  const render = fill.makeRenderer({ layer });
  const base = fill.makeBase();
  try {
    const card = await runOracle({ files, render, base, since });
    card.skipped = skipped;
    if (windowYears !== null) card.window.years = Number(windowYears);
    console.log(summary(card, { top }));
    const reportFile = opt('--report', null);
    if (reportFile) {
      fs.mkdirSync(path.dirname(path.resolve(reportFile)), { recursive: true });
      fs.writeFileSync(reportFile, JSON.stringify(card, null, 1) + '\n');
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
    console.error(`oracle: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { runOracle, survey, score, makeEngine, editionsWithout, judge, seasonOf, windowSince, summary, main, OUTCOMES };
