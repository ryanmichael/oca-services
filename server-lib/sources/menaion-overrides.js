'use strict';

// Parish-scoped overrides for Menaion hymns held in oca.db.
//
// The translation-overlay cascade is scoped to fixed-texts/ (memory:
// overlay-variable-sources-gap), and `MENAION_HYMN_OVERRIDES` in
// liturgy-from-orthocal.js is a flat global map with no parish dimension. So
// a parish that sings a different sticheron or kontakion from the Menaion had
// nowhere to record it without changing the text for every other parish.
// Surfaced 2026-10-08: Tyler sings a Tone 8 kontakion of the Holy Fathers
// where the OCA order appoints Tone 6, and a distinct sixth Lord-I-Call
// sticheron where the OCA text repeats the first.
//
// A parish picks a variant exactly as it picks a fixed-text one — a
// `parish_variant_picks` row against a library file — and the library file's
// `_target.kind: "menaion"` says which DB hymn it stands in for. See
// features/parish-menaion-override.md and
// fixed-texts/variant-library/CONTRACT.md.
//
// ADDRESS BY POSITION, VERIFY BY CONTENT. `_target.hymn` names the slot and
// `_target.expect` lists the sha256 of the base text(s) the variant was
// authored against. Position alone is unsafe — orders get renumbered, as they
// were on 2026-10-08. Content alone is not enough either: the OCA text fills a
// short Lord-I-Call set by REPEATING a sticheron, so two slots can carry
// byte-identical text while only one is meant to be replaced. When the guard
// misses, the override DOES NOT APPLY — a re-authored base re-surfaces the
// parish's decision instead of silently redirecting it onto another hymn.
// `drift:check` reports every detached override.

const crypto = require('crypto');
const { srcOf, withSrc, withLayer, rowSrc } = require('./src-address');

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

/** True when `comm` ({ title }) at month/day is the one a target names. */
function matchesCommemoration(target, month, day, comm) {
  const c = target.commemoration;
  return c.month === month && c.day === day && c.title === comm.title;
}

/**
 * Resolve a parish's picks into the menaion overrides they select.
 * Fixed-text picks are ignored here; the overlay materializer handles those.
 * Returns [{ key, variantId, target, value }].
 */
function collectMenaionOverrides(library, picks, resolveVariant) {
  const out = [];
  for (const pick of picks || []) {
    const lib = library[pick.variant_key];
    if (!lib || !lib.target || lib.target.kind !== 'menaion') continue;
    const v = resolveVariant(library, pick.variant_key, pick.variant_id);
    if (!v) continue;
    out.push({
      key:       pick.variant_key,
      variantId: pick.variant_id,
      target:    lib.target,
      value:     v.value,
    });
  }
  return out;
}

/** Normalize a variant value to { tone, text }. */
function asHymn(value, fallbackTone) {
  if (value && typeof value === 'object') {
    return { tone: value.tone ?? fallbackTone, text: value.text };
  }
  return { tone: fallbackTone, text: value };
}

// An entry from a PRIVATE layer marks the row's address (src-address.js
// LAYER) so the block it becomes is stamped for its jurisdiction's notice
// (attribution.js). Committed layers (Raphaela) and parish picks leave the
// address exactly as it was.
function addressFor(row, o, fallback) {
  const src = srcOf(row) || fallback || null;
  return o._layer ? withLayer(src, o._layer) : src;
}

/** A replacement entry (every parish pick; a layer entry without `kind`). */
const isAdd = (o) => o && o.kind === 'add';

/** Insert `row` among `rows` (already in base order) by `before(other)`:
 *  ahead of the first row it sorts before, else at the end. */
function insertAt(rows, row, before) {
  const i = rows.findIndex(before);
  if (i < 0) rows.push(row); else rows.splice(i, 0, row);
}

/**
 * Apply stichera overrides to one commemoration's rows, in place of matching
 * slots. `rows` is the shape getSticheraDay builds: [{ section, order, tone,
 * label, text, groupRole }]. Returns a new array; unmatched rows pass through.
 *
 * A layer entry with `kind: "add"` (GL-133) is a hymn the base has no row for:
 * it is inserted at its (section, order) — after the base rows of that section
 * with a lower order — and ONLY where no base row holds that address, so an
 * add can never shadow or duplicate a base hymn. `opts.adds: false` skips them
 * (a caller that reads one known row).
 */
function applyToStichera(overrides, month, day, comm, rows, opts = {}) {
  if (!overrides?.length) return rows;
  const replaced = (rows || []).map((row) => {
    for (const o of overrides) {
      if (isAdd(o)) continue;
      const h = o.target.hymn;
      if (h.table !== 'stichera') continue;
      if (!matchesCommemoration(o.target, month, day, comm)) continue;
      if (h.section !== row.section || h.order !== row.order) continue;
      if (!o.target.expect.includes(sha256(row.text))) continue; // detached — leave the base
      const hymn = asHymn(o.value, row.tone);
      return withSrc({ ...row, tone: hymn.tone, text: hymn.text, _parishVariant: `${o.key}/${o.variantId}`,
               ...(o.target.dbSource ? { dbSource: o.target.dbSource } : {}) }, addressFor(row, o));
    }
    return row;
  });
  if (opts.adds === false) return rows?.length ? replaced : rows;
  let out = replaced;
  for (const o of overrides) {
    if (!isAdd(o)) continue;
    const h = o.target.hymn;
    if (h.table !== 'stichera' || typeof h.section !== 'string' || !Number.isFinite(h.order)) continue;
    if (!matchesCommemoration(o.target, month, day, comm)) continue;
    if (out.some(r => r.section === h.section && r.order === h.order)) continue; // address taken
    const hymn = asHymn(o.value, null);
    if (typeof hymn.text !== 'string' || !hymn.text) continue;
    const v = (o.value && typeof o.value === 'object') ? o.value : {};
    const row = withSrc({
      section: h.section, order: h.order, tone: hymn.tone ?? null,
      label: v.label ?? null, text: hymn.text, groupRole: v.groupRole ?? null,
      _parishVariant: `${o.key}/${o.variantId}`,
      ...(o.target.dbSource ? { dbSource: o.target.dbSource } : {}),
    }, addressFor(null, o, rowSrc('stichera', { commemoration: comm.id, section: h.section, order: h.order })));
    if (out === replaced) out = [...replaced];
    // After the section's lower orders; a section the base lacks goes last.
    const sectionRows = out.filter(r => r.section === h.section);
    const next = sectionRows.find(r => r.order > h.order);
    if (next) out.splice(out.indexOf(next), 0, row);
    else if (sectionRows.length) out.splice(out.indexOf(sectionRows[sectionRows.length - 1]) + 1, 0, row);
    else out.push(row);
  }
  return (rows?.length || out.length) ? out : rows;
}

/**
 * Apply troparia/kontakia overrides. `rows` is [{ type, tone, text, ... }].
 * An `add` entry supplies a type (troparion, kontakion…) the commemoration
 * has no base row of, placed in the base order (by type, as the read sorts).
 */
function applyToTroparia(overrides, month, day, comm, rows, opts = {}) {
  if (!overrides?.length) return rows;
  const replaced = (rows || []).map((row) => {
    for (const o of overrides) {
      if (isAdd(o)) continue;
      const h = o.target.hymn;
      if (h.table !== 'troparia') continue;
      if (!matchesCommemoration(o.target, month, day, comm)) continue;
      if (h.type !== row.type) continue;
      if (!o.target.expect.includes(sha256(row.text))) continue; // detached
      const hymn = asHymn(o.value, row.tone);
      return withSrc({ ...row, tone: hymn.tone, text: hymn.text, _parishVariant: `${o.key}/${o.variantId}`,
               ...(o.target.dbSource ? { dbSource: o.target.dbSource } : {}) }, addressFor(row, o));
    }
    return row;
  });
  if (opts.adds === false) return rows?.length ? replaced : rows;
  let out = replaced;
  for (const o of overrides) {
    if (!isAdd(o)) continue;
    const h = o.target.hymn;
    if (h.table !== 'troparia' || typeof h.type !== 'string') continue;
    if (!matchesCommemoration(o.target, month, day, comm)) continue;
    if (out.some(r => r.type === h.type)) continue; // the base has one
    const hymn = asHymn(o.value, null);
    if (typeof hymn.text !== 'string' || !hymn.text) continue;
    const row = withSrc({
      type: h.type, tone: hymn.tone ?? null, text: hymn.text, pronoun: 'tt',
      _parishVariant: `${o.key}/${o.variantId}`,
      ...(o.target.dbSource ? { dbSource: o.target.dbSource } : {}),
    }, addressFor(null, o, rowSrc('troparia', { commemoration: comm.id, type: h.type, pronoun: 'tt' })));
    if (out === replaced) out = [...replaced];
    insertAt(out, row, r => String(r.type) > h.type);
  }
  return (rows?.length || out.length) ? out : rows;
}

// MENAION TEXT LAYERS (GL-133). Rubric `menaion.textSource` names a layer id;
// "base" (the default) or none renders the database text. A layer is a list
// of entries in exactly the shape of a variant pick, so it rides
// applyToStichera/applyToTroparia and their sha256 guard: a re-authored base
// row DETACHES its entry rather than redirecting it. Explicit parish picks
// come first and therefore win.
//
// Where a layer's file is found, for layer id <id>:
//   committed  variable-sources/parish-texts/<id>-menaion.json
//              Public text. Mother Raphaela's Menaion (`raphaela`; St John of
//              Damascus, Tyler — generated by
//              scripts/menaion-ingest/raphaela-parish-build.js).
//   local      local-sources/variable-sources/menaion-layers/<id>.json
//              A dev checkout; git-ignored (private-fixed-root.test.js INV-1
//              covers all of local-sources/). PRIVATE_VARIABLE_SOURCES_DIR
//              overrides local-sources/variable-sources (tests).
//   store      $JURISDICTION_PROPERS_DIR/variable-sources/menaion-layers/<id>.json
//              The deployed volume. FAILS CLOSED, as GL-058: read only when the
//              layer's jurisdiction — that of the overlay named <id> — is
//              listed in JURISDICTION_PUBLIC.
// A local file wins over the store. A private file's entries sit ABOVE the
// committed file's of the same id (first match wins), and every block a
// private entry fills is stamped for attribution (src-address.js LAYER →
// attribution.js). Never log a private file's content: V8's JSON.parse error
// quotes the text, so a private parse failure names the file only.
//
// Cached per layer id until restart (or invalidateMenaionLayers()), like the
// merged fixed-text overlays: a deploy or restart picks up new files.
const path = require('path');
const fs = require('fs');
const { registerCache } = require('../_shared/cache-registry');
const ROOT = path.join(__dirname, '..', '..');
const COMMITTED_LAYER_DIR = path.join(ROOT, 'variable-sources', 'parish-texts');
const DEFAULT_PRIVATE_VARIABLE_DIR = path.join(ROOT, 'local-sources', 'variable-sources');
const SAFE_ID = /^[a-z0-9][a-z0-9_-]*$/i;

function localLayerFile(id, env = process.env) {
  return path.join(env.PRIVATE_VARIABLE_SOURCES_DIR || DEFAULT_PRIVATE_VARIABLE_DIR, 'menaion-layers', `${id}.json`);
}
function storeLayerFile(id, env = process.env) {
  return env.JURISDICTION_PROPERS_DIR
    ? path.join(env.JURISDICTION_PROPERS_DIR, 'variable-sources', 'menaion-layers', `${id}.json`)
    : null;
}

/** The layer's jurisdiction: that of the overlay of the same id, or null. */
function layerJurisdiction(id) {
  // Lazy: jurisdiction-propers pulls in the overlay modules.
  return require('../overlays/jurisdiction-propers').jurisdictionOf(id);
}

/** Entries of one layer file, or null when it is absent or unusable. */
function readLayerFile(file, label, isPrivate) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') console.error(`Menaion layer ${label}: unreadable (${err.code})`);
    return null;
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    // A half-copied file must not take the service down; render without it.
    console.error(isPrivate
      ? `Menaion layer ${label}: not valid JSON, skipped`
      : `${path.basename(file)} unreadable: ${err.message}`);
    return null;
  }
  return Array.isArray(data?.entries) ? data.entries : null;
}

/** The private file for a layer id: { entries, root } | null. */
function readPrivateLayer(id, env = process.env) {
  const local = readLayerFile(localLayerFile(id, env), `${id} (local)`, true);
  if (local) return { entries: local, root: 'local' };
  const store = storeLayerFile(id, env);
  if (!store) return null;
  const j = layerJurisdiction(id);
  if (!j || !require('../overlays/jurisdiction-propers').isPublic(j, env)) return null; // fail closed
  const stored = readLayerFile(store, `${id} (store)`, true);
  return stored ? { entries: stored, root: 'store' } : null;
}

const layerCache = registerCache('sources/menaion-overrides', new Map()); // id → Map("M-D" → entries)

function loadLayer(id, env = process.env) {
  if (layerCache.has(id)) return layerCache.get(id);
  const byDay = new Map();
  if (SAFE_ID.test(id)) {
    const sources = [];
    const priv = readPrivateLayer(id, env);
    if (priv) sources.push({ entries: priv.entries, layer: { id, jurisdiction: layerJurisdiction(id), root: priv.root } });
    const committed = readLayerFile(path.join(COMMITTED_LAYER_DIR, `${id}-menaion.json`), id, false);
    if (committed) sources.push({ entries: committed, layer: null });
    for (const { entries, layer } of sources) {
      for (const e of entries) {
        const c = e?.target?.commemoration;
        if (!c || !e.target.hymn) continue;
        if (!isAdd(e) && !Array.isArray(e.target.expect)) continue;
        const k = `${c.month}-${c.day}`;
        if (!byDay.has(k)) byDay.set(k, []);
        byDay.get(k).push({ ...e, target: { ...e.target, dbSource: id }, ...(layer ? { _layer: layer } : {}) });
      }
    }
  }
  layerCache.set(id, byDay);
  return byDay;
}

/** One day's entries of a layer. */
function layerFor(id, month, day) {
  return loadLayer(id).get(`${month}-${day}`) || [];
}

/** Forget every loaded layer (tests; a settings change that must apply now). */
function invalidateMenaionLayers() {
  layerCache.clear();
}

/**
 * The overrides in force for one Menaion day: the parish's explicit picks,
 * then that day's entries of the layer `menaion.textSource` names.
 * `month`/`day` are optional; without them only the explicit picks apply.
 * `serviceDay` ("M-D", optional): the day being SERVED, when it differs from
 * the month-day the overrides are looked up by — a movable commemoration moved
 * onto its Sunday (movable-commemorations.js) keeps the overrides of the day it
 * is stored on, while the parish's service set is for the day it is sung on.
 */
function overridesFrom(opts, month, day, serviceDay = `${month}-${day}`) {
  const explicit = opts?.rubrics?.menaionOverrides || opts?.menaionOverrides || null;
  const id = opts?.rubrics?.menaion?.textSource;
  if (typeof id !== 'string' || id === 'base' || month == null) return explicit;
  // A hand-built parish service set for the day (rubrics.menaionServiceSet,
  // each made from a packet) is the parish's own decision for that day and
  // outranks the generated layer. Tyler 10-8 sings the OCA Glory "Where sin
  // increased, as the Apostle teaches" (10.08.26 packet), not Raphaela's.
  if (opts.rubrics.menaionServiceSet?.[serviceDay]) return explicit;
  const layer = layerFor(id, month, day);
  if (!layer.length) return explicit;
  return explicit ? [...explicit, ...layer] : layer;
}

module.exports = {
  sha256,
  collectMenaionOverrides,
  applyToStichera,
  applyToTroparia,
  overridesFrom,
  matchesCommemoration,
  invalidateMenaionLayers,
  localLayerFile,
  storeLayerFile,
  DEFAULT_PRIVATE_VARIABLE_DIR,
};
