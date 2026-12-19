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
// HIDDEN PREVIEW on a deployed server (local-sources/ never ships): the
// same files travel as a Railway env var, never through git —
//   JURISDICTION_PROPERS_GZ_B64  base64(gzip(JSON { "<jur>/<service>/<date>": file }))
//   JURISDICTION_PREVIEW_TOKEN   secret; the env texts apply ONLY to a
//                                request carrying ?preview=<token>
// Without both, or without the right token, every request renders as before.
//
// PRIVATE STORE, once display is licensed (the env bundle is too small for
// more than a few dozen dates):
//   JURISDICTION_PROPERS_DIR  directory outside the checkout (a mounted
//                             volume), laid out like local-sources/
//   JURISDICTION_PUBLIC       comma-separated jurisdictions whose texts anyone
//                             may be shown, e.g. "antiochian"
// Both deployed sources (store and bundle) fail closed: a request gets their
// text only if its jurisdiction is listed in JURISDICTION_PUBLIC, or it carries
// the preview token.
//
// File shape: { _source, date, jurisdiction, service, header, sections }
// where sections maps a block `section` name to its COMPLETE new content, an
// ordered list of entries:
//   { id, type, speaker, text, … }  a new block (tagged source/_source; an
//                                    entry's own _source wins over the file's)
//   { keep: "<base block id>" }      the base block, unchanged
//   { keepPrefix: "<id prefix>" }    every base block of that section whose id
//                                    starts with the prefix, in base order
//   either keep with `optional: true`: the base block exists only on some
//                                    dates (a second communion hymn), so
//                                    matching nothing is not a missing keep
// The section is replaced in place: its new content sits where its first base
// block sat. An EMPTY list deletes the section (Antiochian Sundays have no
// Beatitudes). A section the base does not have is skipped and reported.
//
// A `keep` / `keepPrefix` that matches no base block means the OCA render
// changed under the file. With { strict: true } (tests, the propers check)
// that throws; otherwise (production) it is logged at warn, reported in
// `missingKeeps`, and the render goes on without the block.

const fs     = require('fs');
const path   = require('path');
const zlib   = require('zlib');
const crypto = require('crypto');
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

/** True only when a preview token is configured AND `given` matches it. */
function previewAllowed(given, env = process.env) {
  const token = env.JURISDICTION_PREVIEW_TOKEN;
  if (!token || !given) return false;
  const a = Buffer.from(String(given)), b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function envBundle(env = process.env) {
  const raw = env.JURISDICTION_PROPERS_GZ_B64;
  if (!raw) return null;
  try {
    return JSON.parse(zlib.gunzipSync(Buffer.from(raw, 'base64')).toString('utf8'));
  } catch (err) {
    console.error('JURISDICTION_PROPERS_GZ_B64 is unreadable:', err.message);
    return null;
  }
}

/** Listed in JURISDICTION_PUBLIC: licensed for anyone to see. */
function isPublic(jurisdiction, env = process.env) {
  return String(env.JURISDICTION_PUBLIC || '').split(',')
    .map(s => s.trim()).includes(jurisdiction);
}

function readPropers(dir, jurisdiction, service, date) {
  const file = path.join(dir, jurisdiction, service, `${date}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    // A half-copied file must not take the service down: render without it.
    // The message is not logged, because V8 quotes the file's text in it.
    console.error(`Unreadable propers file: ${jurisdiction}/${service}/${date}.json`);
    return null;
  }
}

/** A local file (dev checkout) wins. Otherwise the private store, then the env
 *  bundle, both only for a public jurisdiction or a matching `preview`. */
function loadJurisdictionPropers(jurisdiction, service, date, { preview = null, env = process.env } = {}) {
  if (!jurisdiction || !/^[a-z-]+$/.test(jurisdiction) || !/^[a-z-]+$/.test(service || '')
      || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return null;
  const local = readPropers(DIR, jurisdiction, service, date);
  if (local) return local;
  if (!isPublic(jurisdiction, env) && !previewAllowed(preview, env)) return null;
  if (env.JURISDICTION_PROPERS_DIR) {
    const stored = readPropers(env.JURISDICTION_PROPERS_DIR, jurisdiction, service, date);
    if (stored) return stored;
  }
  const bundle = envBundle(env);
  return (bundle && bundle[`${jurisdiction}/${service}/${date}`]) || null;
}

/** Returns { blocks, report }. Never mutates the input array.
 *  `strict`: a keep naming a missing base block throws instead of warning. */
function applyJurisdictionPropers(blocks, propers, { strict = false } = {}) {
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
        if (b) next.push(b); else if (!e.optional) report.missingKeeps.push(e.keep);
      } else if (e.keepPrefix) {
        const kept = base.filter(b => String(b.id).startsWith(e.keepPrefix));
        if (kept.length) next.push(...kept); else if (!e.optional) report.missingKeeps.push(e.keepPrefix + '*');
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
  if (report.missingKeeps.length) {
    const where = `${propers.jurisdiction || '?'} propers ${propers.date || ''}`.trim();
    const msg = `${where}: keep names no base block: ${report.missingKeeps.join(', ')}`;
    if (strict) throw new Error(msg);
    console.warn(msg);
  }
  return { blocks: out, report };
}

module.exports = { jurisdictionOf, loadJurisdictionPropers, applyJurisdictionPropers, previewAllowed };
