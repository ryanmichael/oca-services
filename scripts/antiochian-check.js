#!/usr/bin/env node
'use strict';

// Checks a day's Antiochian propers file (Liturgy, Vespers, Litia, Orthros, Royal Hours or Vesperal Liturgy)
// or ORDER file (Great Compline, GL-095; Little Compline, GL-096) before it is used.
//
//   node scripts/antiochian-check.js <file.json> [...]
//
// Says which variable sections the file covers, which would still show OCA
// text, and what is malformed. Prints section names, ids and counts ONLY:
// the texts are licensed, and this output may end up in a log. Never print
// an entry's `text`.
//
// Exit 1 on an error. A section still on OCA text is a warning, not an error.
//
//   node scripts/antiochian-check.js --upcoming [--http <server>]
//
// The next 4 Sundays against a server's store (GL-069): reads the server's
// /healthz/propers, where the server renders each Sunday's Liturgy and applies
// that date's file. Reports, by name only: a Sunday with no file, a section
// the file has that did not apply (the render has no such section, or a kept
// block is gone), and each variable section that still shows OCA text. The
// verification report prints the same lines. Default server: this checkout's
// dev server. Exit 1 on a missing file, an unapplied section or a file error.

const fs = require('fs');

// The Liturgy sections whose words change from day to day, as the assembler
// names them (assemblers/liturgy.js and liturgy-parts/).
const VARIABLE_SECTIONS = [
  'First Antiphon', 'Second Antiphon', 'Third Antiphon', 'Entrance Hymn',
  'Troparia', 'Kontakia', 'Prokeimenon', 'Epistle Reading', 'Alleluia',
  'Gospel Reading', 'Communion Hymn', 'Dismissal',
];

// Liturgy sections the render has on SOME dates only, that must not be OCA
// text in a jurisdiction's render either. Checked on the render
// (checkRendered), never counted as missing from a file (checkPropers): most
// dates have no such section. 'Dismissal Troparia' is the OCA repeat of the
// feast or Pentecostarion troparia before the dismissal; the Antiochian render
// leaves it out (rubric liturgy.omitDismissalTroparia), so a block of it there
// is a leak of OCA text (GL-150).
const SOMETIMES_SECTIONS = ['Dismissal Troparia'];

// The same, per propers service (GL-074). Vespers: the sections every Great
// and Daily Vespers has (assemblers/vespers-parts/); the Old Testament
// readings only on some evenings, so they are not counted as missing. Litia:
// the one block the converter writes (GL-076 places it).
const VARIABLE_SECTIONS_BY_SERVICE = {
  liturgy: VARIABLE_SECTIONS,
  vespers: ['Lord, I Have Cried', 'Evening Prokeimenon', 'Aposticha', 'Troparia', 'Dismissal'],
  litia: ['Litia and Artoklasia'],
  presanctified: ['Lord, I Have Cried', 'Evening Prokeimenon', 'Let My Prayer Arise', 'Dismissal'],
  // Orthros (GL-080): the sections every Sunday Orthros has (assemblers/matins.js).
  // The kathisma hymns, kontakion and katavasiae sit in split base sections
  // and are kept unplaced until GL-081, so they are not listed here.
  matins: ['God is the Lord', 'Troparia', 'Matins Prokeimenon', 'Matins Gospel', 'Post-Gospel Stichera',
    'Exapostilarion', 'Lauds', 'Great Doxology'],
  // The Royal Hours of the Nativity and Theophany (GL-087): each Hour's
  // variable parts (assemblers/royal-hours.js), the Typika and the dismissal.
  'royal-hours': [
    ...['First Hour', 'Third Hour', 'Sixth Hour', 'Ninth Hour'].flatMap(h =>
      ['Troparia', 'Stichera', 'Prokeimenon', 'Readings', 'Kontakion'].map(s => `${h} — ${s}`)),
    'Typika', 'Dismissal'],
  // The Vesperal Liturgy of the Nativity and Theophany Eves (GL-154,
  // assemblers/vesperal-liturgy.js). The base prints its troparion with
  // verses twice, keyed one run at a time (jurisdiction-propers.js RUN_KEY).
  // The Alleluia is listed so that the base's, which the Guide does not
  // print, is reported as still OCA; the readings' sections keep the base's
  // lessons by design (GL-152) and are not counted.
  'vesperal-liturgy': ['Lord, I Have Cried', 'Prokeimenon', 'Troparion with Verses #1', 'Troparion with Verses #2',
    'Epistle', 'Alleluia', 'Gospel', 'Hymn to the Theotokos', 'Communion Hymn', 'Dismissal'],
};

// The order-file services (GL-148) and their own position rules: an ORDER
// file's `sections` is an ordered array (assemblers/order.js), not a map.
const ORDER_RULES = {
  // GL-095: the quarter after the Little Doxology, this night's Gospel only.
  greatCompline: (file) => require('./lib/antiochian-compline').checkGreatCompline(file),
  // GL-096: the evening's stasis and canon in their printed order, the Gospel on Friday 1 only.
  littleCompline: (file) => require('./lib/antiochian-little-compline').checkLittleCompline(file),
};

/**
 * An ORDER file (GL-148): the assembler's own validation (a malformed
 * section, an unknown part, a bad psalm), every inline block with an id, a
 * type and a text, ids unique, and the service's position rules. `uncovered`
 * lists the shared parts and psalms: OCA text unless a jurisdiction layer
 * supplies them (the route decides; here every one is reported).
 */
function checkOrderFile(file, errors, warnings) {
  const { orderGaps } = require('../assemblers/order');
  const covered = [], uncovered = [];
  try {
    for (const g of orderGaps(file, () => false)) uncovered.push(`${g.section}: ${g.part ? `part ${g.part}` : `psalm ${g.psalm}`}`);
  } catch (err) {
    errors.push(String(err.message));
    return { errors, warnings, covered, mixed: [], uncovered };
  }
  const ids = new Set();
  file.sections.forEach((sec, si) => {
    const inline = sec.blocks.filter(e => !('part' in e) && !('psalm' in e));
    if (inline.length) covered.push(sec.name);
    inline.forEach((e, i) => {
      const at = `${sec.name}[${i}]`;
      for (const field of ['id', 'type', 'text']) {
        if (typeof e[field] !== 'string' || !e[field].trim()) errors.push(`${at}: no "${field}"`);
      }
      if (e.id) {
        if (ids.has(e.id)) errors.push(`${at}: duplicate id "${e.id}"`);
        ids.add(e.id);
      }
    });
    if (!sec.blocks.length) warnings.push(`section ${si + 1} (${sec.name}): empty`);
  });
  const rule = ORDER_RULES[file.service];
  if (rule) errors.push(...rule(file));
  return { errors, warnings, covered, mixed: [], uncovered };
}

/** Returns { errors, warnings, covered, mixed, uncovered }. No entry text in any. */
function checkPropers(file) {
  const errors = [], warnings = [];
  if (file && Array.isArray(file.sections)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(file.date) && file.date !== null) errors.push('"date" is not YYYY-MM-DD or null');
    if (!file.jurisdiction) errors.push('no "jurisdiction"');
    if (!file.service) errors.push('no "service"');
    if (!file._source) errors.push('no "_source": every text must say where it came from');
    const input = file._input;
    if (input !== undefined && (!input || !input.etag || !input.lastModified)) {
      warnings.push('no ETag / Last-Modified for the Guide file it was converted from');
    }
    return checkOrderFile(file, errors, warnings);
  }
  const sections = file && typeof file.sections === 'object' && file.sections;
  if (!sections) return { errors: ['no "sections" object'], warnings, covered: [], mixed: [], uncovered: [] };

  if (!/^\d{4}-\d{2}-\d{2}$/.test(file.date || '')) errors.push('"date" is not YYYY-MM-DD');
  if (!file.jurisdiction) errors.push('no "jurisdiction"');
  if (!file._source) errors.push('no "_source": every text must say where it came from');
  // Same-name Guide files are re-uploaded with changed text: say which upload.
  const input = file._input;
  if (input !== undefined && (!input || !input.etag || !input.lastModified)) {
    warnings.push('no ETag / Last-Modified for the Guide file it was converted from');
  }

  const ids = new Set(), covered = [], keptOnly = [], mixed = [];
  for (const [name, entries] of Object.entries(sections)) {
    if (!Array.isArray(entries)) { errors.push(`${name}: not a list`); continue; }
    if (!entries.length) warnings.push(`${name}: empty list, which DELETES the section`);
    // A section made only of keeps is the OCA text, unchanged.
    else if (entries.every(e => e && (e.keep || e.keepPrefix))) keptOnly.push(name);
    else {
      covered.push(name);
      if (entries.some(e => e && (e.keep || e.keepPrefix))) mixed.push(name);
    }
    entries.forEach((e, i) => {
      const at = `${name}[${i}]`;
      if (!e || typeof e !== 'object') { errors.push(`${at}: not an object`); return; }
      if (e.keep || e.keepPrefix) {
        // Antiochian practice here is not settled: the written typikon
        // appoints Beatitudes, one parish sings none. Say so, don't decide.
        if (String(e.keep || e.keepPrefix).startsWith('beat-')) {
          warnings.push(`${at}: keeps the OCA Beatitudes; confirm the parish sings them`);
        }
        return;
      }
      for (const field of ['id', 'type', 'text']) {
        if (typeof e[field] !== 'string' || !e[field].trim()) errors.push(`${at}: no "${field}"`);
      }
      if (e.id) {
        if (ids.has(e.id)) errors.push(`${at}: duplicate id "${e.id}"`);
        ids.add(e.id);
      }
    });
  }
  const variable = VARIABLE_SECTIONS_BY_SERVICE[file.service] || VARIABLE_SECTIONS;
  const uncovered = variable.filter(s => !(s in sections) || keptOnly.includes(s));
  return { errors, warnings, covered, mixed, uncovered };
}

/** What a RENDERED Liturgy made of a propers file: { notApplied, partlyApplied,
 *  stillOca, partlyOca }. `blocks` is the render after the file was applied,
 *  `report` applyJurisdictionPropers' report. Measured on the render, not read
 *  off the file: a section counts as the jurisdiction's only when its blocks
 *  came from the file. Names and ids only, never a block's text. */
function checkRendered({ jurisdiction, file, blocks, report }) {
  const sections = (file && typeof file.sections === 'object' && file.sections) || {};
  const notApplied = [...((report && report.skipped) || [])];
  const missing = new Set((report && report.missingKeeps) || []);
  const partlyApplied = [];
  const ownIds = new Set();
  for (const [name, entries] of Object.entries(sections)) {
    if (!Array.isArray(entries)) continue;
    for (const e of entries) if (e && !e.keep && !e.keepPrefix && e.id) ownIds.add(e.id);
    if (notApplied.includes(name)) continue;
    const lost = entries.filter(e => e && ((e.keep && missing.has(e.keep))
      || (e.keepPrefix && missing.has(`${e.keepPrefix}*`)))).map(e => e.keep || `${e.keepPrefix}*`);
    if (lost.length) partlyApplied.push({ section: name, missingKeeps: lost });
  }
  const tag = `${jurisdiction}-propers`;
  const own = b => b.source === tag || ownIds.has(b.id);
  const stillOca = [], partlyOca = [];
  for (const s of [...VARIABLE_SECTIONS, ...SOMETIMES_SECTIONS]) {
    const inSection = (blocks || []).filter(b => b && b.section === s);
    if (!inSection.length) continue;
    const n = inSection.filter(own).length;
    if (!n) stillOca.push(s);
    else if (n < inSection.length) partlyOca.push(s);
  }
  return { notApplied, partlyApplied, stillOca, partlyOca };
}

/** One Sunday's finding. `peeked` = peekJurisdictionPropers' { propers, status };
 *  `rendered` = { blocks, report } with the file applied, or { error }. */
function checkDate(jurisdiction, date, peeked, rendered) {
  const out = { date, file: peeked.status, ok: false, errors: [], warnings: [],
                notApplied: [], partlyApplied: [], stillOca: null, partlyOca: [] };
  if (!peeked.propers) {
    if (peeked.status === 'unreadable') out.errors.push('the file is not readable JSON');
    return out;   // no file: everything is OCA (stillOca null = all)
  }
  const c = checkPropers(peeked.propers);
  out.errors.push(...c.errors);
  out.warnings.push(...c.warnings);
  if (peeked.propers.date && peeked.propers.date !== date) out.errors.push(`"date" says ${peeked.propers.date}, the file is named for ${date}`);
  if (rendered.error) out.errors.push(`render failed: ${rendered.error}`);
  else Object.assign(out, checkRendered({ jurisdiction, file: peeked.propers, ...rendered }));
  out.ok = !out.errors.length && !out.notApplied.length && !out.partlyApplied.length;
  return out;
}

/** The lines a person reads: names, dates and counts only. */
function formatUpcoming(result) {
  const L = [];
  const jurs = Object.entries((result && result.jurisdictions) || {});
  if (!jurs.length) return ['no jurisdiction propers to check (no store, nothing listed public)'];
  for (const [jur, j] of jurs) {
    L.push(`${jur}: ${j.withFile}/${j.dates.length} of the next Sundays have a file` +
      `${j.public ? '' : ' (not public: the site does not serve them yet)'}`);
    for (const d of j.dates) {
      if (d.file === 'no-file' || d.file === 'no-store') {
        L.push(`  ${d.date}  MISSING FILE (${d.file})`);
      } else {
        L.push(`  ${d.date}  ${d.ok ? 'ok' : 'PROBLEM'} (${d.file})`);
      }
      d.notApplied.forEach(s => L.push(`    NOT APPLIED: ${s} (the render has no such section)`));
      d.partlyApplied.forEach(p => L.push(`    NOT APPLIED IN FULL: ${p.section} (kept block gone: ${p.missingKeeps.join(', ')})`));
      if (d.stillOca && d.stillOca.length) L.push(`    still OCA text: ${d.stillOca.join(', ')}`);
      if (d.partlyOca.length) L.push(`    partly OCA (kept blocks): ${d.partlyOca.join(', ')}`);
      d.errors.forEach(e => L.push(`    ERROR: ${e}`));
      d.warnings.forEach(w => L.push(`    warning: ${w}`));
    }
  }
  return L;
}

/** Any finding that must be fixed before the Sunday (stillOca is a warning). */
const hasProblems = result => Object.values((result && result.jurisdictions) || {})
  .some(j => j.dates.some(d => !d.ok));

async function upcoming(argv) {
  const i = argv.indexOf('--http');
  const base = i >= 0 ? argv[i + 1] : require('../test/_shared/port-offset.js').devBaseUrl();
  const url = `${String(base).replace(/\/$/, '')}/healthz/propers`;
  let result;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    result = await r.json();
  } catch (err) {
    console.error(`cannot read ${url}: ${err.message}`);
    return 2;
  }
  console.log(`propers check, next Sundays (${url})`);
  formatUpcoming(result).forEach(l => console.log(l));
  return hasProblems(result) ? 1 : 0;
}

function main(paths) {
  if (paths[0] === '--upcoming') return upcoming(paths.slice(1));
  if (!paths.length) {
    console.error('usage: node scripts/antiochian-check.js <file.json> [...]');
    console.error('       node scripts/antiochian-check.js --upcoming [--http <server>]');
    return 2;
  }
  let failed = 0;
  for (const p of paths) {
    let r;
    try {
      r = checkPropers(JSON.parse(fs.readFileSync(p, 'utf8')));
    } catch (err) {
      // V8 quotes the file in a parse error, so only the kind is shown.
      r = { errors: [`unreadable (${err.code || err.name})`], warnings: [], covered: [], mixed: [], uncovered: [] };
    }
    console.log(p);
    console.log(`  covered (${r.covered.length}): ${r.covered.join(', ') || 'none'}`);
    if (r.mixed.length) console.log(`  partly OCA (kept blocks, check them): ${r.mixed.join(', ')}`);
    if (r.uncovered.length) console.log(`  still OCA text: ${r.uncovered.join(', ')}`);
    r.warnings.forEach(w => console.log(`  warning: ${w}`));
    r.errors.forEach(e => console.log(`  ERROR: ${e}`));
    if (r.errors.length) failed++;
  }
  return failed ? 1 : 0;
}

if (require.main === module) {
  Promise.resolve(main(process.argv.slice(2))).then(code => { process.exitCode = code; });
}

module.exports = { checkPropers, checkRendered, checkDate, formatUpcoming, hasProblems, VARIABLE_SECTIONS,
  VARIABLE_SECTIONS_BY_SERVICE, SOMETIMES_SECTIONS };
