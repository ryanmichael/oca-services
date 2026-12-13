'use strict';

// Jurisdiction propers — DEMO.
//
// A jurisdiction's own text for a date's VARIABLE sections (troparia, kontakia,
// prokeimenon, readings, dismissal), swapped in whole-section. The overlay
// cascade cannot do this: it is fixed-texts-scoped, and these texts live in
// variable-sources / oca.db.
//
// Files live in `local-sources/<jurisdiction>/<service>/<YYYY-MM-DD>.json`,
// which is git-ignored: the first source (AOCANA's Online Liturgical Guide)
// carries Holy Transfiguration Monastery texts that may not be redistributed.
// With no file for the date, nothing changes.
//
// File shape: { _source, date, jurisdiction, service, header, sections }
// where sections maps a block `section` name to its COMPLETE new content, an
// ordered list of entries:
//   { id, type, speaker, text, … }  a new block (tagged source/_source; an
//                                    entry's own _source wins over the file's)
//   { keep: "<base block id>" }      the base block, unchanged
//   { keepPrefix: "<id prefix>" }    every base block of that section whose id
//                                    starts with the prefix, in base order
// The section is replaced in place: its new content sits where its first base
// block sat. A section the base does not have is skipped and reported.

const fs   = require('fs');
const path = require('path');
const { loadOverlayManifest } = require('./manifest');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR  = path.join(ROOT, 'local-sources');

/** The jurisdiction a translation id belongs to: its own manifest's
 *  `jurisdiction`, else the first one found walking `extends` parent-first. */
function jurisdictionOf(translationId, seen = new Set()) {
  if (!translationId || seen.has(translationId)) return null;
  seen.add(translationId);
  const m = loadOverlayManifest(translationId);
  if (!m) return null;
  if (m.jurisdiction) return m.jurisdiction;
  for (const parent of Array.isArray(m.extends) ? m.extends : []) {
    const j = jurisdictionOf(parent, seen);
    if (j) return j;
  }
  return null;
}

function loadJurisdictionPropers(jurisdiction, service, date) {
  if (!jurisdiction || !/^[a-z-]+$/.test(jurisdiction) || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return null;
  const file = path.join(DIR, jurisdiction, service, `${date}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Returns { blocks, report }. Never mutates the input array. */
function applyJurisdictionPropers(blocks, propers) {
  const report = { source: propers._source || null, replaced: [], skipped: [], missingKeeps: [] };
  let out = blocks.slice();
  for (const [section, entries] of Object.entries(propers.sections || {})) {
    const base = out.filter(b => b.section === section);
    if (!base.length) { report.skipped.push(section); continue; }
    const byId = new Map(base.map(b => [b.id, b]));
    const next = [];
    for (const e of entries) {
      if (e.keep) {
        const b = byId.get(e.keep);
        if (b) next.push(b); else report.missingKeeps.push(e.keep);
      } else if (e.keepPrefix) {
        const kept = base.filter(b => String(b.id).startsWith(e.keepPrefix));
        if (kept.length) next.push(...kept); else report.missingKeeps.push(e.keepPrefix + '*');
      } else {
        // An entry may name its own _source (a text drawn from a second
        // document); otherwise it carries the file's.
        next.push({ ...e, section, source: e.source || `${propers.jurisdiction}-propers`,
                    _source: e._source || propers._source || null });
      }
    }
    const at = out.findIndex(b => b.section === section);
    out = out.filter(b => b.section !== section);
    out.splice(at, 0, ...next);
    report.replaced.push({ section, before: base.length, after: next.length });
  }
  return { blocks: out, report };
}

module.exports = { jurisdictionOf, loadJurisdictionPropers, applyJurisdictionPropers };
