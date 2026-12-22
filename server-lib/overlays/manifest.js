'use strict';

const fs   = require('fs');
const path = require('path');

const { isSeason, SEASON_VALUES } = require('../../constants/seasons');
const { registerCache } = require('../_shared/cache-registry');

const ROOT = path.resolve(__dirname, '..', '..');
const TRANSLATIONS_DIR = path.join(ROOT, 'fixed-texts', 'translations');

const translationManifestCache = registerCache('overlays/manifest', new Map());

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The directory, beside an overlay's manifest, that holds its rubric fragments. */
const RUBRIC_FRAGMENTS_DIR = 'rubrics';
// A fragment's file name is its namespace: a bare identifier, like the keys
// it sits beside in `manifest.rubrics` (`vespers`, `lordICall`, `matins`).
const NAMESPACE_SHAPE = /^[A-Za-z][A-Za-z0-9]*$/;

/**
 * Adds `add` into `into` (mutating it), refusing any key both define. Two
 * namespace objects are walked together, so the manifest may keep
 * `vespers.servesLitya` while a fragment declares `vespers.omitReadKathisma`;
 * the same leaf in both is a conflict, whatever its two values. Returns the
 * conflicting dotted paths. Never last-wins: JSON's own last-wins on a
 * repeated key is the trap fragments exist to remove (GL-147).
 */
function unionRubrics(into, add, at = []) {
  const conflicts = [];
  for (const [k, v] of Object.entries(add)) {
    const where = [...at, k];
    if (!Object.prototype.hasOwnProperty.call(into, k)) { into[k] = v; continue; }
    if (isPlainObject(into[k]) && isPlainObject(v)) {
      conflicts.push(...unionRubrics(into[k], v, where));
    } else {
      conflicts.push(where.join('.'));
    }
  }
  return conflicts;
}

/**
 * Keys repeated inside one JSON object of `text`, as dotted paths. JSON.parse
 * keeps the LAST of two same-named keys and drops the other without a word:
 * two `"rubrics"` blocks left by a merge resolution lost a sibling ticket's
 * knobs with every test green (GL-075's INV-0a, GL-081's INV-0b guarded it by
 * hand). Call only on text JSON.parse accepted; a plain scan, no evaluation.
 */
function duplicateJsonKeys(text) {
  const dups = [];
  const stack = [];          // object frame { obj: true, keys, expectKey, key }; array frame { key }
  let i = 0;
  const readString = () => {
    let out = '';
    for (i++; i < text.length && text[i] !== '"'; i++) {
      if (text[i] === '\\') { out += text[i] + text[i + 1]; i++; } else out += text[i];
    }
    i++;
    return out;
  };
  const at = () => stack.map(f => f.key).filter(k => k !== undefined);
  while (i < text.length) {
    const c = text[i];
    const top = stack[stack.length - 1];
    if (c === '"') {
      const str = readString();
      if (top?.expectKey) {
        if (top.keys.has(str)) dups.push([...at(), str].join('.'));
        top.keys.add(str);
        top.key = str;
        top.expectKey = false;
      }
      continue;
    }
    if (c === '{') stack.push({ obj: true, keys: new Set(), expectKey: true, key: undefined });
    else if (c === '[') stack.push({ key: undefined });
    else if (c === '}' || c === ']') stack.pop();
    else if (c === ',' && top?.obj) { top.expectKey = true; top.key = undefined; }
    i++;
  }
  return dups;
}

/**
 * GL-147. Folds an overlay's rubric fragments into its manifest's `rubrics`,
 * ONCE, where the manifest is loaded, so every reader of `manifest.rubrics`
 * (getOverlayRubrics and everything downstream of it) sees one merged object
 * and none of them knows fragments exist.
 *
 * A fragment is `<overlayDir>/rubrics/<namespace>.json` and holds that
 * namespace's object: `rubrics/vespers.json` = `{ "omitReadKathisma": true }`
 * is `manifest.rubrics.vespers.omitReadKathisma`. Sibling rules tickets each
 * edit their own file instead of the one `rubrics` object in the manifest,
 * where they conflicted (GL-075 x GL-081 x GL-090 x GL-133). A value that is
 * not an object (`calendarLayer`) stays in the manifest. Fragments are
 * optional; an overlay with no `rubrics/` directory loads as before.
 *
 * Returns `{ manifest, errors }`. `manifest` is a new object (the input is
 * not mutated). Every error is something that would otherwise lose or
 * silently pick a knob: a fragment that is not valid JSON, not a plain
 * object, or misnamed; a key repeated inside one fragment file; a key
 * defined in both manifest.json and a fragment (two fragments cannot clash:
 * each owns the one namespace its file name gives); a manifest `rubrics` that
 * is not an object while fragments exist; a `rubrics` entry that cannot be
 * read as a directory. Non-`.json` entries (editor backups, .DS_Store) are ignored.
 * Fragments fold in file-name order.
 */
function foldRubricFragments(manifest, overlayDir) {
  const dir = path.join(overlayDir, RUBRIC_FRAGMENTS_DIR);
  let names;
  try {
    names = fs.readdirSync(dir, { withFileTypes: true })
      .filter(e => e.name.endsWith('.json'))
      .map(e => e.name)
      .sort();
  } catch (err) {
    if (err.code === 'ENOENT') return { manifest, errors: [] };
    return { manifest, errors: [`${RUBRIC_FRAGMENTS_DIR}/: unreadable — ${err.message}`] };
  }
  if (!names.length) return { manifest, errors: [] };

  const errors = [];
  const base = manifest || {};
  if (base.rubrics !== undefined && !isPlainObject(base.rubrics)) {
    return { manifest, errors: [`'rubrics' in manifest.json must be a plain object to take fragments from ${RUBRIC_FRAGMENTS_DIR}/`] };
  }
  // Deep copy: the fold writes into namespace objects, never into the parsed manifest's.
  const rubrics = base.rubrics ? JSON.parse(JSON.stringify(base.rubrics)) : {};

  for (const name of names) {
    const rel = `${RUBRIC_FRAGMENTS_DIR}/${name}`;
    const ns = name.slice(0, -'.json'.length);
    if (!NAMESPACE_SHAPE.test(ns)) {
      errors.push(`${rel}: '${ns}' is not a rubric namespace (letters and digits, starting with a letter)`);
      continue;
    }
    let value, text;
    try {
      text = fs.readFileSync(path.join(dir, name), 'utf8');
      value = JSON.parse(text);
    } catch (err) {
      errors.push(`${rel}: not valid JSON — ${err.message}`);
      continue;
    }
    for (const dup of duplicateJsonKeys(text)) {
      errors.push(`${rel}: key '${dup}' appears twice in the file (JSON would keep only the last)`);
    }
    if (!isPlainObject(value)) {
      errors.push(`${rel}: must hold a JSON object (the '${ns}' namespace); a value that is not an object stays in manifest.json`);
      continue;
    }
    // Each fragment owns one top-level namespace (its file name), so two
    // fragments never meet: a key defined twice is always manifest.json's
    // and this fragment's.
    for (const dup of unionRubrics(rubrics, { [ns]: value })) {
      errors.push(`rubrics.${dup} is defined twice: in manifest.json and in ${rel}`);
    }
  }
  return { manifest: { ...base, rubrics }, errors };
}

/**
 * Reads an on-disk overlay's manifest with its rubric fragments folded in.
 * Returns `{ manifest, errors }`; `manifest` is null when there is no
 * manifest.json and no fragments (a flat overlay). Uncached.
 */
function readOverlayManifest(overlayId) {
  const overlayDir = path.join(TRANSLATIONS_DIR, overlayId);
  let manifest = null;
  const ownErrors = [];
  try {
    const text = fs.readFileSync(path.join(overlayDir, 'manifest.json'), 'utf8');
    manifest = JSON.parse(text);
    // Two "rubrics" blocks parse fine and the first one's knobs vanish.
    for (const dup of duplicateJsonKeys(text)) {
      ownErrors.push(`manifest.json: key '${dup}' appears twice in the file (JSON would keep only the last)`);
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`Translation '${overlayId}': manifest unreadable — ${err.message}`);
    // Backward-compat: overlays without a manifest are still loadable as flat.
  }
  // A rubrics/ dir with no manifest.json still yields an (unnamed) manifest,
  // so its knobs are not dropped; validateManifest reports the missing name.
  const folded = foldRubricFragments(manifest, overlayDir);
  return { manifest: folded.manifest, errors: [...ownErrors, ...folded.errors] };
}

/** Thrown when an overlay's rubric fragments cannot be folded without losing
 *  or silently choosing a knob. Carries the overlay id and every error. */
class RubricFragmentError extends Error {
  constructor(overlayId, errors) {
    super(`Translation '${overlayId}': rubric fragments refused — ${errors.join('; ')}`);
    this.name = 'RubricFragmentError';
    this.overlayId = overlayId;
    this.errors = errors;
  }
}

/**
 * An overlay's manifest and every warning about it, for a listing or the boot
 * check: never throws for a rubric-fragment error, so one broken overlay
 * cannot take down /api/translations or boot. `fragmentErrors` are the
 * GL-147 errors (the overlay itself refuses to load until they are fixed);
 * `manifestWarnings` are validateManifest's. `manifest` is the
 * folded manifest, or on a fragment error the manifest as far as it could be
 * read (name, kind, extends for the listing). `allIds` as validateManifest.
 */
function inspectOverlayManifest(id, allIds) {
  let manifest, fragmentErrors = [];
  try {
    manifest = loadOverlayManifest(id);
  } catch (err) {
    fragmentErrors = err.errors || [err.message];
    manifest = readOverlayManifest(id).manifest;
  }
  return { manifest, fragmentErrors, manifestWarnings: validateManifest(id, manifest, allIds) };
}

/**
 * An overlay's manifest, rubric fragments folded in (GL-147). Throws a
 * RubricFragmentError when a fragment is broken or a key is defined twice:
 * any value chosen then would be a silent last-wins (or first-wins), the trap
 * fragments exist to remove, so every request for that overlay fails instead.
 * The overlay listing (getTranslationManifests) and the boot validation
 * (drift.js validateAllTranslations) catch it and report it as a warning, so
 * other overlays keep working; test/contracts/rubric-fragments.test.js fails
 * on any such error in a committed overlay.
 */
function loadOverlayManifest(overlayId) {
  // In-memory overlays (Phase 1: parish overlays from DB) short-circuit the
  // filesystem lookup. Manifest cache is also bypassed so settings edits are
  // immediately visible after registerInMemoryOverlay().
  const { getInMemoryManifest, hasInMemoryOverlay } = require('./in-memory');
  if (hasInMemoryOverlay(overlayId)) return getInMemoryManifest(overlayId);

  if (translationManifestCache.has(overlayId)) {
    const hit = translationManifestCache.get(overlayId);
    if (hit instanceof RubricFragmentError) throw hit;
    return hit;
  }
  const { manifest, errors } = readOverlayManifest(overlayId);
  if (errors.length) {
    const err = new RubricFragmentError(overlayId, errors);
    translationManifestCache.set(overlayId, err);
    throw err;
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
    // A broken rubric fragment fails every request for THAT overlay; the
    // listing still lists it, with the errors as warnings (GL-147).
    const { manifest, fragmentErrors, manifestWarnings } = inspectOverlayManifest(id, idSet);
    const m = manifest || {};
    const warnings = [...fragmentErrors, ...manifestWarnings];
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
  RUBRIC_FRAGMENTS_DIR,
  RubricFragmentError,
  foldRubricFragments,
  readOverlayManifest,
  inspectOverlayManifest,
  loadOverlayManifest,
  loadOverlayData,
  listAvailableTranslations,
  isKnownTranslation,
  validateManifest,
  getTranslationManifests,
};
