#!/usr/bin/env node
'use strict';

// Checks a day's Antiochian Liturgy propers file before it is used.
//
//   node scripts/antiochian-check.js <file.json> [...]
//
// Says which variable sections the file covers, which would still show OCA
// text, and what is malformed. Prints section names, ids and counts ONLY:
// the texts are licensed, and this output may end up in a log. Never print
// an entry's `text`.
//
// Exit 1 on an error. A section still on OCA text is a warning, not an error.

const fs = require('fs');

// The Liturgy sections whose words change from day to day, as the assembler
// names them (assemblers/liturgy.js and liturgy-parts/).
const VARIABLE_SECTIONS = [
  'First Antiphon', 'Second Antiphon', 'Third Antiphon', 'Entrance Hymn',
  'Troparia', 'Kontakia', 'Prokeimenon', 'Epistle Reading', 'Alleluia',
  'Gospel Reading', 'Communion Hymn', 'Dismissal',
];

/** Returns { errors, warnings, covered, mixed, uncovered }. No entry text in any. */
function checkPropers(file) {
  const errors = [], warnings = [];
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
  const uncovered = VARIABLE_SECTIONS.filter(s => !(s in sections) || keptOnly.includes(s));
  return { errors, warnings, covered, mixed, uncovered };
}

function main(paths) {
  if (!paths.length) {
    console.error('usage: node scripts/antiochian-check.js <file.json> [...]');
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

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { checkPropers, VARIABLE_SECTIONS };
