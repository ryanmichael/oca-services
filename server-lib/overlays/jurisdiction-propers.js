'use strict';

// Jurisdiction propers.
//
// A jurisdiction's own text for a date's VARIABLE sections (troparia, kontakia,
// prokeimenon, readings, dismissal), swapped in whole-section. The overlay
// cascade cannot do this: it is fixed-texts-scoped, and these texts live in
// variable-sources / oca.db.
//
// The first source (AOCANA's Online Liturgical Guide) carries Holy
// Transfiguration Monastery texts: we may use and store them, never put them
// in git (projects/antiochian-liturgy/CLAUDE.md). So the files live in one of
// two places, both laid out `<jurisdiction>/<service>/<YYYY-MM-DD>.json`:
//
//   local-sources/            git-ignored; a dev checkout only (it never
//                             ships). Served to every request, as before.
//   JURISDICTION_PROPERS_DIR  the private store on a deployed server: the
//                             Railway volume, /data/jurisdiction-propers
//                             (GL-056 ruling; provisioning is GL-121).
//                             Its fixed-texts/<overlay-id>/ holds licensed
//                             FIXED texts for the overlay cascade
//                             (private-root.js). The cascade caches each merged
//                             overlay, so a fixed-text file added to the store
//                             applies only after a server restart.
//   JURISDICTION_PUBLIC       comma-separated jurisdictions whose texts anyone
//                             may be shown, e.g. "antiochian". The store is
//                             read ONLY for a jurisdiction listed here.
//
// `<service>` is the propers name the service catalog declares
// (server-lib/search/service-catalog.js `propers`: vespers, matins, liturgy,
// typika, presanctified, …) and `<YYYY-MM-DD>` the date the request names —
// for Vespers the civil evening it is sung. Every service route applies them
// through `applyServicePropers` (GL-072), so one file reaches the API, the
// HTML page and every service that contains that part (the Vigil's Vespers
// half reads the same `vespers` file /api/service does).
//
// Fails closed: an unlisted jurisdiction, no store, no file for the date or an
// unreadable file all leave the OCA render unchanged, and findJurisdictionPropers
// says which (the Liturgy response carries it as jurisdictionPropers.status).
// There is no preview token and no env-var bundle any more (GL-057).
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

/** Listed in JURISDICTION_PUBLIC: licensed for anyone to see. */
function isPublic(jurisdiction, env = process.env) {
  return String(env.JURISDICTION_PUBLIC || '').split(',')
    .map(s => s.trim()).includes(jurisdiction);
}

/** { file } | { error: 'no-file' | 'unreadable' } */
function readPropers(dir, jurisdiction, service, date) {
  const file = path.join(dir, jurisdiction, service, `${date}.json`);
  if (!fs.existsSync(file)) return { error: 'no-file' };
  try {
    return { file: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (err) {
    // A half-copied file must not take the service down: render without it.
    // The message is not logged, because V8 quotes the file's text in it.
    console.error(`Unreadable propers file: ${jurisdiction}/${service}/${date}.json`);
    return { error: 'unreadable' };
  }
}

const KEY_OK = (jurisdiction, service, date) => !!jurisdiction
  && /^[a-z-]+$/.test(jurisdiction) && /^[a-z-]+$/.test(service || '')
  && /^\d{4}-\d{2}-\d{2}$/.test(date || '');

/** Where this date's propers come from, or why there are none. Returns
 *  { propers, status }; propers is null unless status is 'local' or 'store'.
 *    local       git-ignored local-sources/ (a dev checkout)
 *    store       JURISDICTION_PROPERS_DIR
 *    not-public  the jurisdiction is not listed in JURISDICTION_PUBLIC
 *    no-store    listed, but JURISDICTION_PROPERS_DIR is unset
 *    no-file     listed, but the store has no file for the date
 *    unreadable  the date's file is not JSON
 *    invalid     a malformed jurisdiction, service or date */
function findJurisdictionPropers(jurisdiction, service, date, { env = process.env } = {}) {
  if (!KEY_OK(jurisdiction, service, date)) return { propers: null, status: 'invalid' };
  const local = readPropers(DIR, jurisdiction, service, date);
  if (local.file) return { propers: local.file, status: 'local' };
  if (!isPublic(jurisdiction, env)) return { propers: null, status: 'not-public' };
  if (!env.JURISDICTION_PROPERS_DIR) return { propers: null, status: 'no-store' };
  const stored = readPropers(env.JURISDICTION_PROPERS_DIR, jurisdiction, service, date);
  return stored.file ? { propers: stored.file, status: 'store' } : { propers: null, status: stored.error };
}

/** The file a date WOULD use once the jurisdiction is public: the same lookup
 *  as findJurisdictionPropers without the JURISDICTION_PUBLIC gate. For the
 *  propers check (GL-069), which reports a file's section names before the
 *  church is turned on. Never serve what this returns.
 *  { propers, status }: status local | store | no-store | no-file | unreadable | invalid */
function peekJurisdictionPropers(jurisdiction, service, date, { env = process.env } = {}) {
  if (!KEY_OK(jurisdiction, service, date)) return { propers: null, status: 'invalid' };
  const local = readPropers(DIR, jurisdiction, service, date);
  if (local.file) return { propers: local.file, status: 'local' };
  if (!env.JURISDICTION_PROPERS_DIR) return { propers: null, status: 'no-store' };
  const stored = readPropers(env.JURISDICTION_PROPERS_DIR, jurisdiction, service, date);
  return stored.file ? { propers: stored.file, status: 'store' } : { propers: null, status: stored.error };
}

/** The file for the date, or null (see findJurisdictionPropers for why). */
function loadJurisdictionPropers(jurisdiction, service, date, opts) {
  return findJurisdictionPropers(jurisdiction, service, date, opts).propers;
}

/** The next n Sundays as YYYY-MM-DD, today first if today is a Sunday
 *  (server-local date). */
function nextSundays(n = 4, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    d.setDate(d.getDate() + 7);
  }
  return out;
}

/** For /healthz: is the store there, and how many of the next 4 Sundays' Liturgy
 *  files does each listed jurisdiction have? null when neither variable is set.
 *  Names and counts only, never a path or a text. */
function jurisdictionStoreStatus({ env = process.env, now = new Date() } = {}) {
  const dir = env.JURISDICTION_PROPERS_DIR;
  const listed = String(env.JURISDICTION_PUBLIC || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!dir && !listed.length) return null;
  const mounted = !!dir && fs.existsSync(dir);
  const sundays = nextSundays(4, now);
  const jurisdictions = {};
  for (const jur of listed) {
    if (!/^[a-z-]+$/.test(jur)) continue;
    const missing = mounted
      ? sundays.filter(d => !fs.existsSync(path.join(dir, jur, 'liturgy', `${d}.json`)))
      : sundays.slice();
    jurisdictions[jur] = { nextSundays: sundays.length, withFile: sundays.length - missing.length, missing };
  }
  return { store: !dir ? 'unset' : mounted ? 'mounted' : 'missing', jurisdictions };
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

/**
 * THE post-assembly step every service route runs (GL-072): a jurisdiction's
 * own variables for this service and date, swapped in whole-section.
 *
 *   service — the propers name the service catalog declares for it
 *             (server-lib/search/service-catalog.js `propers`); a name the
 *             catalog does not list throws, so a route cannot read files no
 *             one knows to write.
 *   date    — the date the request names (for Vespers, the civil evening it
 *             is sung). A part of a longer service passes the date its own
 *             route would: the Vigil's Matins is /api/matins of the next day.
 *
 * Run it on the blocks as assembled, BEFORE ids are namespaced (a file's
 * `keep` names the block id its own route emits), and before provenance and
 * the you/your pass, as /api/liturgy always has. The swapped-in blocks are
 * credited to their document here (attribution.js stampPropers, GL-067), so
 * every route's 'OCA' provenance fallback skips them and its
 * `attributionField(blocks)` prints the notice.
 *
 *   youYour — the assembler has ALREADY run the you/your pass on `blocks`
 *             (assembleForDate does, for Vespers): convert the file's new
 *             blocks too, so one service is never in two registers. A route
 *             that converts after this hook leaves it false.
 *
 * Returns { blocks, jurisdictionPropers, unapplied }.
 *   jurisdictionPropers — the report when a file applied, else null.
 *   unapplied — for a non-OCA jurisdiction with no usable file,
 *               { jurisdiction, status, applied: false } (status from
 *               findJurisdictionPropers); else null. /api/liturgy returns it
 *               so a missing date is never silent; the other routes leave it
 *               out, so their render is byte-identical without a file.
 * Without a file `blocks` is the SAME array. An assembler's `_warnings` list
 * rides over onto a new array.
 */
function applyServicePropers(blocks, { translation, service, date, youYour = false,
                                       env = process.env, strict = false } = {}) {
  const { PROPERS_NAMES } = require('../search/service-catalog');
  if (!PROPERS_NAMES.has(service)) {
    throw new Error(`applyServicePropers: '${service}' is not a propers name in the service catalog`);
  }
  // Fixed text the grant covers on the OCA side, a parish's HTM variant pick
  // or the htm-boston overlay (attribution.js stampGrantedFixed, GL-123): here
  // because some routes (Vespers) tag no overlay text. Adds `attribution` to
  // those blocks only; the array and every text are unchanged.
  const { stampGrantedFixed } = require('./attribution');
  stampGrantedFixed(blocks, translation);
  const none = { blocks, jurisdictionPropers: null, unapplied: null };
  const jur = jurisdictionOf(translation);
  if (!jur || jur === 'oca') return none;
  const { propers, status } = findJurisdictionPropers(jur, service, date, { env });
  if (!propers) return { ...none, unapplied: { jurisdiction: jur, status, applied: false } };
  const applied = applyJurisdictionPropers(blocks, propers, { strict });
  const kept = new Set(blocks);
  if (youYour) {
    const { applyYouYour } = require('../assemble/pronouns');
    for (const b of applied.blocks) {
      if (kept.has(b)) continue;
      if (b.text)  b.text  = applyYouYour(b.text);
      if (b.label) b.label = applyYouYour(b.label);
    }
  }
  require('./attribution').stampPropers(applied.blocks, jur);
  if (blocks._warnings) applied.blocks._warnings = blocks._warnings;
  return {
    blocks: applied.blocks,
    jurisdictionPropers: { jurisdiction: jur, status, applied: true, header: propers.header || null,
                           service, date, ...applied.report },
    unapplied: null,
  };
}

module.exports = { jurisdictionOf, findJurisdictionPropers, loadJurisdictionPropers, applyJurisdictionPropers,
                   applyServicePropers, jurisdictionStoreStatus, nextSundays, isPublic,
                   peekJurisdictionPropers, LOCAL_DIR: DIR };
