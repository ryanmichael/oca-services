'use strict';

const fs   = require('fs');
const path = require('path');

const { isSeason, SEASON_VALUES } = require('../../constants/seasons');
const { registerCache } = require('../_shared/cache-registry');

const ROOT = path.resolve(__dirname, '..', '..');
const TRANSLATIONS_DIR = path.join(ROOT, 'fixed-texts', 'translations');

const translationManifestCache = registerCache('overlays/manifest', new Map());

function loadOverlayManifest(overlayId) {
  // In-memory overlays (Phase 1: parish overlays from DB) short-circuit the
  // filesystem lookup. Manifest cache is also bypassed so settings edits are
  // immediately visible after registerInMemoryOverlay().
  const { getInMemoryManifest, hasInMemoryOverlay } = require('./in-memory');
  if (hasInMemoryOverlay(overlayId)) return getInMemoryManifest(overlayId);

  if (translationManifestCache.has(overlayId)) return translationManifestCache.get(overlayId);
  const manifestPath = path.join(TRANSLATIONS_DIR, overlayId, 'manifest.json');
  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`Translation '${overlayId}': manifest unreadable — ${err.message}`);
    // Backward-compat: overlays without a manifest are still loadable as flat.
  }
  translationManifestCache.set(overlayId, manifest);
  return manifest;
}

function loadOverlayData(overlayId, serviceName = 'liturgy') {
  // In-memory overlays short-circuit. Returning null here means the cascade
  // sees no data for this overlay+service — which is correct for parishes that
  // only override Liturgy (their Vespers data lookup falls through to nothing).
  const { getInMemoryData, hasInMemoryOverlay } = require('./in-memory');
  if (hasInMemoryOverlay(overlayId)) return getInMemoryData(overlayId, serviceName);

  const dataPath = path.join(TRANSLATIONS_DIR, overlayId, `${serviceName}-fixed.json`);
  try {
    return JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`Translation '${overlayId}/${serviceName}': data file unreadable — ${err.message}`);
    return null;
  }
}

function listAvailableTranslations() {
  let fileIds = [];
  try {
    fileIds = fs.readdirSync(TRANSLATIONS_DIR, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('_'))
      .map(e => e.name);
  } catch (_) {}
  // In-memory overlays (DB-backed parishes) are also valid translations even
  // when no on-disk directory exists. Union both lists, dedupe.
  const { listInMemoryOverlays } = require('./in-memory');
  const memIds = listInMemoryOverlays();
  return [...new Set([...fileIds, ...memIds])].sort();
}

const VARIABLE_TRANSLATIONS_DIR = path.join(ROOT, 'variable-sources', 'translations');
const ID_SHAPE = /^[a-z0-9_][a-z0-9_-]*$/i;

function dirNames(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);
  } catch (_) {
    return [];
  }
}

/**
 * True when `id` names an overlay that exists: one registered in memory (a
 * DB-backed parish, possibly added after boot), or a directory under
 * `fixed-texts/translations/` or `variable-sources/translations/` (hidden
 * `_`-prefixed test fixtures included).
 *
 * GL-139: a request's `?translation=` value is a cache key in a dozen
 * never-evicted caches and a path segment under both translations roots, so
 * `resolveTranslation` lets only a known id through. Directory names are read
 * live (a test plants an overlay after boot) and matched EXACTLY: on a
 * case-insensitive filesystem a stat would accept `OCA`, `Oca`, ... as
 * distinct cache keys. The shape check keeps `..` and separators away from
 * the filesystem entirely.
 */
function isKnownTranslation(id) {
  if (typeof id !== 'string' || !id) return false;
  const { hasInMemoryOverlay } = require('./in-memory');
  if (hasInMemoryOverlay(id)) return true;
  if (!ID_SHAPE.test(id)) return false;
  return dirNames(TRANSLATIONS_DIR).includes(id) || dirNames(VARIABLE_TRANSLATIONS_DIR).includes(id);
}

// Allowed enum values for manifest schema validation.
const ALLOWED_KINDS = new Set(['tradition', 'parish', 'jurisdiction']);
const ALLOWED_JURISDICTIONS = new Set([
  'oca', 'rocor', 'antiochian', 'goa', 'serbian', 'romanian', 'bulgarian', 'georgian',
]);
const ALLOWED_STYLES = new Set(['new', 'old']);

/** Validates a manifest. Returns an array of human-readable warnings (empty = OK).
 *  All checks are non-fatal; loader handles defaults so the overlay still loads.
 *  Pass `allIds` (the set of existing overlay ids on disk) to validate extends refs.
 *
 *  Documentation contract: `schema/overlay-manifest.schema.json`. When this
 *  function is changed (enum additions, new fields, relaxed/tightened rules),
 *  update the schema in the same commit. */
function validateManifest(id, manifest, allIds) {
  const warnings = [];
  if (!manifest || typeof manifest !== 'object') {
    warnings.push('manifest.json missing or unreadable');
    return warnings;
  }
  if (!manifest.name || typeof manifest.name !== 'string') {
    warnings.push("missing or non-string 'name' field");
  }
  if (!manifest.kind) {
    warnings.push("missing 'kind' field (defaulting to 'tradition')");
  } else if (!ALLOWED_KINDS.has(manifest.kind)) {
    warnings.push(`unknown kind '${manifest.kind}' (allowed: ${[...ALLOWED_KINDS].join(', ')})`);
  }
  if (manifest.jurisdiction != null) {
    if (typeof manifest.jurisdiction !== 'string') {
      warnings.push(`jurisdiction must be a string id or null, got ${typeof manifest.jurisdiction}`);
    } else if (!ALLOWED_JURISDICTIONS.has(manifest.jurisdiction)) {
      warnings.push(`unknown jurisdiction '${manifest.jurisdiction}' (allowed: ${[...ALLOWED_JURISDICTIONS].join(', ')}, or null)`);
    }
  }
  if (manifest.extends !== undefined) {
    if (!Array.isArray(manifest.extends)) {
      warnings.push("'extends' must be an array (use [] if no parents)");
    } else {
      manifest.extends.forEach((parent, i) => {
        if (typeof parent !== 'string') {
          warnings.push(`extends[${i}] must be a string id, got ${typeof parent}`);
        } else if (parent === id) {
          warnings.push(`extends[${i}] is self-reference '${parent}' (will be detected as cycle)`);
        } else if (allIds && !allIds.has(parent)) {
          warnings.push(`extends[${i}] '${parent}' is not a known overlay id`);
        }
      });
    }
  }
  if (manifest.style !== undefined) {
    if (typeof manifest.style !== 'string' || !ALLOWED_STYLES.has(manifest.style)) {
      warnings.push(`'style' must be one of: ${[...ALLOWED_STYLES].join(', ')}`);
    }
  }
  if (manifest.rubrics !== undefined) {
    if (typeof manifest.rubrics !== 'object' || manifest.rubrics === null || Array.isArray(manifest.rubrics)) {
      warnings.push("'rubrics' must be a plain object");
    } else {
      const r = manifest.rubrics;
      if (r.omitCatechumensSeasons !== undefined) {
        if (!Array.isArray(r.omitCatechumensSeasons)) {
          warnings.push("rubrics.omitCatechumensSeasons must be an array of season ids");
        } else {
          r.omitCatechumensSeasons.forEach((s, i) => {
            if (typeof s !== 'string') {
              warnings.push(`rubrics.omitCatechumensSeasons[${i}] must be a string`);
            } else if (!isSeason(s)) {
              // Typo guard: a non-allowlisted value silently never matches
              // `liturgicalContext.season`, so the catechumens litany would
              // never be omitted with no other signal.
              warnings.push(`rubrics.omitCatechumensSeasons[${i}] "${s}" is not a known season — expected one of ${SEASON_VALUES.join(', ')}`);
            }
          });
        }
      }
    }
  }
  return warnings;
}

function getTranslationManifests() {
  const ids = listAvailableTranslations();
  const idSet = new Set(ids);
  return ids.map(id => {
    const m = loadOverlayManifest(id) || {};
    const warnings = validateManifest(id, m, idSet);
    return {
      id,
      name: m.name || id,
      kind: m.kind || 'tradition',
      jurisdiction: m.jurisdiction ?? null,
      style: ALLOWED_STYLES.has(m.style) ? m.style : null,
      extends: Array.isArray(m.extends) ? m.extends : [],
      description: m.description || null,
      city: m.city || null,
      sources: m.sources || null,
      listed: m.listed !== false,
      ...(warnings.length ? { warnings } : {}),
    };
  });
}

module.exports = {
  TRANSLATIONS_DIR,
  loadOverlayManifest,
  loadOverlayData,
  listAvailableTranslations,
  isKnownTranslation,
  validateManifest,
  getTranslationManifests,
};
