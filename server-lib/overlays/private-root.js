'use strict';

// Private fixed-text root (GL-058).
//
// `fixed-texts/translations/<id>/` is committed and the repo is public, so a
// licensed fixed text (an Antiochian pew book's antiphon refrains, entrance and
// communion hymns; later the Vespers and Orthros templates) cannot live there.
// It lives in a second root with the SAME layout, outside git:
//
//   local  <repo>/local-sources/fixed-texts/<overlay-id>/<service>-fixed.json
//          a dev checkout. `local-sources/` is git-ignored, and
//          test/contracts/private-fixed-root.test.js fails if anything under
//          it is tracked. PRIVATE_FIXED_TEXTS_DIR overrides the path (tests).
//   store  $JURISDICTION_PROPERS_DIR/fixed-texts/<overlay-id>/<service>-fixed.json
//          the deployed copy, on the same volume as the jurisdiction propers
//          (GL-056 ruling: Railway volume, /data/jurisdiction-propers).
//
// A private file is a sparse overlay like any other. The cascade applies it
// directly on top of the committed file of the SAME overlay id, before that
// overlay's children, so `antiochian` = base → antiochian-aocana (public,
// then private) → antiochian (public, then private). The drift detector checks
// its keys against the base like a committed overlay's.
//
// The root holds data files only: no manifest, no new overlay ids. An id
// directory with no committed overlay is reported at boot and never applies.
//
// Like the propers, a local file wins and the deployed store fails closed: a
// store file applies only when the overlay's jurisdiction is listed in
// JURISDICTION_PUBLIC (read when the overlay is first merged).
//
// The cascade caches each merged overlay (cascade.js translationCache), so a
// private file added, changed or removed, local or in the store, applies only
// after a server restart.
//
// Never log a private file's content: V8's JSON.parse error quotes the text.

const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_LOCAL_DIR = path.join(ROOT, 'local-sources', 'fixed-texts');

function localPrivateDir(env = process.env) {
  return env.PRIVATE_FIXED_TEXTS_DIR || DEFAULT_LOCAL_DIR;
}

function storePrivateDir(env = process.env) {
  return env.JURISDICTION_PROPERS_DIR ? path.join(env.JURISDICTION_PROPERS_DIR, 'fixed-texts') : null;
}

const SAFE_ID = /^[a-z0-9][a-z0-9_-]*$/i;

function readPrivateFile(dir, overlayId, serviceName) {
  const file = path.join(dir, overlayId, `${serviceName}-fixed.json`);
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') {
      console.error(`Private fixed text ${overlayId}/${serviceName}-fixed.json: unreadable (${err.code})`);
    }
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (_) {
    // A half-copied file must not take the service down; render without it.
    console.error(`Private fixed text ${overlayId}/${serviceName}-fixed.json: not valid JSON, skipped`);
    return null;
  }
}

/** The jurisdiction's texts are licensed for anyone to see. */
function storeAllowed(overlayId, env) {
  // Lazy: jurisdiction-propers requires manifest, which requires nothing here,
  // but keep the edge one-way in case that changes.
  const { jurisdictionOf, isPublic } = require('./jurisdiction-propers');
  const j = jurisdictionOf(overlayId);
  return !!j && isPublic(j, env);
}

/** The private layer for one overlay id and service, or null.
 *  Returns { data, root: 'local' | 'store' }. */
function loadPrivateOverlayData(overlayId, serviceName = 'liturgy', env = process.env) {
  if (!SAFE_ID.test(overlayId || '') || !SAFE_ID.test(serviceName || '')) return null;
  const local = readPrivateFile(localPrivateDir(env), overlayId, serviceName);
  if (local) return { data: local, root: 'local' };
  const store = storePrivateDir(env);
  if (!store || !storeAllowed(overlayId, env)) return null;
  const stored = readPrivateFile(store, overlayId, serviceName);
  return stored ? { data: stored, root: 'store' } : null;
}

/** Every private data file present, for the boot-time drift check:
 *  [{ root, dir, overlayId, serviceName }]. Non-matching names are returned
 *  with serviceName null so the caller can report them. */
function listPrivateFixedFiles(env = process.env) {
  const out = [];
  const roots = [['local', localPrivateDir(env)], ['store', storePrivateDir(env)]];
  for (const [root, dir] of roots) {
    if (!dir) continue;
    let ids = [];
    try { ids = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of ids) {
      if (!e.isDirectory()) continue;
      let files = [];
      try { files = fs.readdirSync(path.join(dir, e.name)); } catch (_) { continue; }
      for (const f of files) {
        if (f.startsWith('.')) continue;
        const m = /^(.+)-fixed\.json$/.exec(f);
        out.push({ root, dir, overlayId: e.name, file: f, serviceName: m ? m[1] : null });
      }
    }
  }
  return out;
}

// ── Variable sources (GL-119) ─────────────────────────────────────────────
//
// The same root, for `variable-sources/`: an Antiochian Octoechos, Triodion,
// Pentecostarion or feast-file node is a sparse overlay key, as a committed
// `variable-sources/translations/<id>/<relPath>` file is, but licensed:
//
//   local  <repo>/local-sources/variable-sources/<overlay-id>/<relPath>
//          PRIVATE_VARIABLE_SOURCES_DIR overrides the path (tests).
//   store  $JURISDICTION_PROPERS_DIR/variable-sources/<overlay-id>/<relPath>
//
// `relPath` is the base file's path relative to `variable-sources/`
// (`octoechos.json`, `triodion/lent-soul-saturday-2.json`). Read by the path
// cascade (variable-source-overlay.js loadVariableSourceJSON), by
// resolveOctoechos (octoechos-overlay.js) and by resolveTriodion
// (triodion-overlay.js), each directly on top of the committed overlay of the
// same id and below that id's children. Same guards as the fixed root: a
// local file wins; a store file applies only when the overlay's jurisdiction
// is in JURISDICTION_PUBLIC; an id that is not a committed overlay (no
// fixed-texts/translations/<id>/ or in-memory parish) never applies, even when
// a request names it; drift is reported at boot by key path, never text
// (drift.js validatePrivateVariableSources). Every node a private file sets is
// marked on its source address (src-address.js LAYER), so the block it becomes
// is credited and the document carries the rights footnote (attribution.js).

const DEFAULT_LOCAL_VS_DIR = path.join(ROOT, 'local-sources', 'variable-sources');

function localPrivateVariableDir(env = process.env) {
  return env.PRIVATE_VARIABLE_SOURCES_DIR || DEFAULT_LOCAL_VS_DIR;
}

function storePrivateVariableDir(env = process.env) {
  return env.JURISDICTION_PROPERS_DIR ? path.join(env.JURISDICTION_PROPERS_DIR, 'variable-sources') : null;
}

/** A relPath safe to join under a root: relative, `/`-separated segments of
 *  plain names, ending `.json`. Returns the normalized path or null. */
function safeRelPath(relPath) {
  if (typeof relPath !== 'string' || !relPath) return null;
  const rel = relPath.replace(/\\/g, '/');
  const parts = rel.split('/');
  if (!/\.json$/.test(rel)) return null;
  if (parts.some(p => !p || p === '.' || p === '..' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(p))) return null;
  return parts.join('/');
}

/** A committed overlay id: on disk under fixed-texts/translations/ or an
 *  in-memory parish. A private directory for any other id never applies. */
function isCommittedOverlay(overlayId) {
  const { listAvailableTranslations } = require('./manifest');
  try { return listAvailableTranslations().includes(overlayId); } catch (_) { return false; }
}

function readPrivateVariableFile(dir, overlayId, rel) {
  const label = `${overlayId}/${rel}`;
  let raw;
  try {
    raw = fs.readFileSync(path.join(dir, overlayId, ...rel.split('/')), 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') {
      console.error(`Private variable source ${label}: unreadable (${err.code})`);
    }
    return null;
  }
  let data;
  try { data = JSON.parse(raw); } catch (_) {
    console.error(`Private variable source ${label}: not valid JSON, skipped`);
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    console.error(`Private variable source ${label}: not a JSON object, skipped`);
    return null;
  }
  return data;
}

/** The private layer of one overlay id for one variable-source file, or null.
 *  Returns { data, root: 'local' | 'store', jurisdiction }. */
function loadPrivateVariableSource(overlayId, relPath, env = process.env) {
  const rel = safeRelPath(relPath);
  if (!rel || !SAFE_ID.test(overlayId || '')) return null;
  if (!isCommittedOverlay(overlayId)) return null;           // never applies
  const { jurisdictionOf } = require('./jurisdiction-propers');
  const jurisdiction = jurisdictionOf(overlayId) || null;
  const local = readPrivateVariableFile(localPrivateVariableDir(env), overlayId, rel);
  if (local) return { data: local, root: 'local', jurisdiction };
  const store = storePrivateVariableDir(env);
  if (!store || !storeAllowed(overlayId, env)) return null;  // fail closed
  const stored = readPrivateVariableFile(store, overlayId, rel);
  return stored ? { data: stored, root: 'store', jurisdiction } : null;
}

/** Whether any private file exists for this id under `relDir` (a directory
 *  relative to variable-sources/, e.g. 'triodion'), in a root that could
 *  apply. Cheap gate for callers that rebuild a whole book per stack. */
function hasPrivateVariableDir(overlayId, relDir, env = process.env) {
  if (!SAFE_ID.test(overlayId || '') || !isCommittedOverlay(overlayId)) return false;
  const dirs = [localPrivateVariableDir(env)];
  const store = storePrivateVariableDir(env);
  if (store && storeAllowed(overlayId, env)) dirs.push(store);
  return dirs.some(d => {
    try { return fs.readdirSync(path.join(d, overlayId, relDir)).some(f => f.endsWith('.json')); }
    catch (_) { return false; }
  });
}

/** Every private variable-source file present, for the boot drift check:
 *  [{ root, dir, overlayId, relPath }] (relPath `/`-separated). */
function listPrivateVariableFiles(env = process.env) {
  const out = [];
  const roots = [['local', localPrivateVariableDir(env)], ['store', storePrivateVariableDir(env)]];
  for (const [root, dir] of roots) {
    if (!dir) continue;
    let ids = [];
    try { ids = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of ids) {
      if (!e.isDirectory()) continue;
      const walk = (abs, rel) => {
        let ents = [];
        try { ents = fs.readdirSync(abs, { withFileTypes: true }); } catch (_) { return; }
        for (const f of ents) {
          if (f.name.startsWith('.')) continue;
          const r = rel ? `${rel}/${f.name}` : f.name;
          if (f.isDirectory()) walk(path.join(abs, f.name), r);
          else out.push({ root, dir, overlayId: e.name, relPath: r });
        }
      };
      walk(path.join(dir, e.name), '');
    }
  }
  return out;
}

module.exports = {
  DEFAULT_LOCAL_DIR,
  localPrivateDir,
  storePrivateDir,
  loadPrivateOverlayData,
  listPrivateFixedFiles,
  DEFAULT_LOCAL_VS_DIR,
  localPrivateVariableDir,
  storePrivateVariableDir,
  safeRelPath,
  isCommittedOverlay,
  loadPrivateVariableSource,
  hasPrivateVariableDir,
  listPrivateVariableFiles,
};
