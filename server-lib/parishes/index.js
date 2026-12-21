'use strict';

// Parish overlay materializer.
//
// Given a parish_id, reads the parish_settings row + variant_picks, runs
// derivation templates, and registers the result as an in-memory overlay.
// Idempotent — calling again refreshes from current DB state.
//
// MVP scope (Phase 1):
//   - Anaphora hierarch keys are derived from primate_name + ruling_hierarch_name
//     (see fixed-texts/derivation-templates/hierarch-commemoration-oca.json).
//   - Variant picks are resolved through the library (Phase 0 placeholders are
//     empty; injection becomes meaningful once Phase 3 populates the catalog).
//   - All other Tyler-style overrides cascade through the legacy file overlay
//     referenced by parish_settings.legacy_overlay_path.

const { openDb }                 = require('../cache/sqlite');
const { hierarchStyle }          = require('../derivations/hierarch-style');
const { deriveOverlayForService } = require('../derivations');
const { loadVariantLibrary, resolveVariant } = require('../variants');
const { collectMenaionOverrides }           = require('../sources/menaion-overrides');
const { loadPracticeLibrary }               = require('../practice/library');
const { resolvePatronByNaturalKey } = require('./patron-resolver');
const {
  loadRegistry,
  getRubricPicks,
  coerce,
  isDefault,
} = require('./rubric-registry');
const {
  registerInMemoryOverlay,
  clearInMemoryOverlay,
} = require('../overlays/in-memory');
const { invalidateOverlayCascade } = require('../overlays/cascade');
// The rubrics memo is separate from the fixed-text cascade and needs its own
// invalidation; without it an admin save does not take effect until restart.
const { invalidateOverlayRubrics } = require('../overlays/rubrics');

const SERVICES_WITH_DERIVATIONS = ['liturgy', 'vespers'];

function setDottedKey(obj, dotted, value) {
  const parts = dotted.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function readParishRow(db, parishId) {
  return db.prepare('SELECT * FROM parish_settings WHERE parish_id = ?').get(parishId);
}

function readVariantPicks(db, parishId) {
  return db.prepare(
    'SELECT variant_key, variant_id FROM parish_variant_picks WHERE parish_id = ?'
  ).all(parishId);
}

/** Practice picks. Table is absent on DBs predating migration 008. */
function readPracticePicks(db, parishId) {
  const exists = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='parish_practice_picks'"
  ).get();
  if (!exists) return [];
  return db.prepare(
    'SELECT practice_key, preset_id FROM parish_practice_picks WHERE parish_id = ?'
  ).all(parishId);
}

function listAllParishIds() {
  const db = openDb();
  if (!db) return [];
  try {
    // Table may not exist yet (Phase 0 boots).
    const exists = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='parish_settings'"
    ).get();
    if (!exists) return [];
    return db.prepare('SELECT parish_id FROM parish_settings').all().map(r => r.parish_id);
  } finally {
    db.close();
  }
}

/** Build the synthetic manifest + per-service data for one parish. Pure
 *  function-shaped: takes inputs (row, picks, library), returns the overlay
 *  object the in-memory registry expects. Trivially testable. */
function buildParishOverlay(row, picks, library, rubricPicks = {}, practice = {}) {
  const extendsChain = parseExtendsChain(row);
  const manifest = {
    name:         row.name,
    // City rides along so the header switcher can set it apart from the
    // parish name ("St. John of Damascus" + "Tyler, TX").
    city:         row.city || null,
    kind:         'parish',
    jurisdiction: row.jurisdiction,
    extends:      extendsChain,
    rubrics:      buildRubrics(row, rubricPicks, practice),
  };

  const data = {};
  const rulingStyle = hierarchStyle(row.ruling_hierarch_name);
  for (const service of SERVICES_WITH_DERIVATIONS) {
    const derived = deriveOverlayForService({
      jurisdiction: row.jurisdiction,
      service,
      inputs: {
        primate_name:          row.primate_name          || '',
        ruling_hierarch_name:  row.ruling_hierarch_name  || '',
        primate_short:         row.primate_short         || '',
        ruling_hierarch_short: row.ruling_hierarch_short || '',
        // The honorific tracks the RANK, not the office: an archbishop is
        // "His Eminence, the Most Reverend", a bishop "His Grace, the Right
        // Reverend". Derived from the stored title so the two cannot drift.
        ruling_hierarch_style:       rulingStyle.full,
        ruling_hierarch_style_short: rulingStyle.short,
      },
    });
    data[service] = derived;
  }

  // Variant picks slot into per-service overlay data at the library's
  // declared _target.path. Library schema enforces _target is present when
  // a file has variants; see fixed-texts/variant-library/CONTRACT.md.
  // The picks, by label, ride along with the data (attribution.js credits a
  // licensed variant by its key and canonical id, never by its words; GL-123).
  const variantPicks = [];
  for (const pick of picks) {
    const lib = library[pick.variant_key];
    if (!lib) continue;
    const v = resolveVariant(library, pick.variant_key, pick.variant_id);
    if (!v) continue;
    const t = lib.target;
    if (!t) continue;
    variantPicks.push({ key: pick.variant_key, id: v.id });
    // Menaion-kind picks name a hymn in oca.db, which has no dotted key in
    // this cascade. They ride the rubrics bag instead — the assemblers already
    // thread `opts.rubrics` down to the Menaion read. See
    // server-lib/sources/menaion-overrides.js.
    if (t.kind === 'menaion') continue;
    if (!data[t.service]) data[t.service] = {};
    setDottedKey(data[t.service], t.path, v.value);
  }

  const menaionOverrides = collectMenaionOverrides(library, picks, resolveVariant);
  if (menaionOverrides.length) manifest.rubrics.menaionOverrides = menaionOverrides;

  return { manifest, data, variantPicks };
}

function parseExtendsChain(row) {
  try {
    const arr = JSON.parse(row.extends_chain);
    if (Array.isArray(arr)) return arr;
  } catch (_) {}
  // Fallback: jurisdiction overlay.
  return [row.jurisdiction];
}

function buildRubrics(row, rubricPicks = {}, practiceEntries = []) {
  const r = {};
  const registry = loadRegistry();
  for (const [id, def] of Object.entries(registry.rubrics)) {
    if (def.consumer === 'orphan-unused') continue;
    // Dual-read during the bake-in period: prefer the parish_rubrics pick
    // when present; otherwise fall back to the typed column on parish_settings.
    // Either path can independently flip a rubric; this preserves byte
    // stability against scripts that update typed columns directly.
    let raw;
    let explicitPick = false;
    if (Object.prototype.hasOwnProperty.call(rubricPicks, id)) {
      raw = rubricPicks[id];
      explicitPick = true;
    } else if (row && def.dbColumn in row) {
      raw = row[def.dbColumn];
    } else {
      continue;
    }
    const value = coerce(raw, def.type);
    // Default-valued rubrics are normally omitted to keep overlays sparse, and
    // for a boolean consumed with `!!` that is harmless — absent and false mean
    // the same thing.
    //
    // It is NOT harmless when the consumer is tri-state, i.e. reads `undefined`
    // differently from `false`. `includeSecondKoinonikon` is the live case
    // (liturgy-from-orthocal.js:189-191): `=== true` opts in, `!== false` opts
    // out, so `undefined` means ALLOWED. Compacting an explicit `false` away
    // therefore INVERTS it — Tyler set the rubric to 0 and still got a second
    // koinonikon. Such rubrics carry `"tristate": true` in the registry and are
    // emitted whenever the parish picked them explicitly.
    //
    // Scoped to explicit picks: a row in `parish_rubrics` exists only because
    // the parish set it, whereas the typed-column fallback is NOT NULL DEFAULT 0
    // and cannot tell a deliberate 0 from "never configured".
    // Found 2026-08-29; see docs/backlog-2026-08-29-vespers-liturgy-review.md N5.
    // `keepExplicitDefault` (menaion.textSource, GL-133): a jurisdiction
    // overlay may set a non-default value, and a parish's explicit default
    // must reach the merged rubrics to override it.
    const keepExplicitDefault = explicitPick && (def.tristate === true || def.keepExplicitDefault === true);
    if (!keepExplicitDefault && isDefault(value, def.default)) continue;
    setDottedKey(r, def.namespace, value);
  }
  if (row.patron_natural_key && row.patron_title) {
    const resolved = resolvePatronByNaturalKey(row.patron_natural_key);
    r.temple = {
      naturalKey: row.patron_natural_key,
      title:      row.patron_title,
      // commemorationId resolved against the current menaion. If it ever
      // fails to resolve, boot logs a warning (validateAllParishPatrons).
      commemorationId: resolved ? resolved.id : null,
    };
  }
  let inlinePractice = [];
  if (row.rubrics_extra_json) {
    try {
      const extra = JSON.parse(row.rubrics_extra_json);
      // `practice` is merged rather than assigned: library presets (Bucket C)
      // and bespoke inline entries (Bucket D) both feed it, and an inline entry
      // must override a preset targeting the same path rather than stacking
      // with it. resolveParishPractice owns that precedence.
      if (Array.isArray(extra.practice)) inlinePractice = extra.practice;
      Object.assign(r, extra);
    } catch (_) {
      // Malformed — validateParishPractice flags this loudly; it is otherwise
      // invisible and silently drops EVERY key in this column.
    }
  }

  const { resolveParishPractice } = require('../practice/library');
  const effective = resolveParishPractice(
    practiceEntries.picks || [],
    inlinePractice,
    practiceEntries.registry || {});
  if (effective.length) r.practice = effective;
  else delete r.practice;

  return r;
}

/** Register a single parish's in-memory overlay from current DB state.
 *  Idempotent. Invalidates the cascade cache for that overlay so subsequent
 *  requests see the new content. */
function refreshParishOverlay(parishId) {
  const db = openDb();
  if (!db) return null;
  try {
    const row = readParishRow(db, parishId);
    if (!row) {
      clearInMemoryOverlay(parishId);
      invalidateOverlayCascade(parishId);
      invalidateOverlayRubrics(parishId);
      return null;
    }
    const picks         = readVariantPicks(db, parishId);
    const library       = loadVariantLibrary();
    const rubricPicks   = getRubricPicks(db, parishId);
    const practice      = {
      picks:    readPracticePicks(db, parishId),
      registry: loadPracticeLibrary(),
    };
    const overlay = buildParishOverlay(row, picks, library, rubricPicks, practice);
    registerInMemoryOverlay(parishId, overlay);
    invalidateOverlayCascade(parishId);
    invalidateOverlayRubrics(parishId);
    return overlay;
  } finally {
    db.close();
  }
}

/** Boot helper: load every parish overlay from DB. */
function loadAllParishOverlays() {
  const ids = listAllParishIds();
  let n = 0;
  for (const id of ids) {
    try {
      refreshParishOverlay(id);
      n += 1;
    } catch (err) {
      console.warn(`Parish overlay load failed for '${id}': ${err.message}`);
    }
  }
  if (n > 0) console.log(`Parish overlays loaded: ${n}.`);
  return n;
}

module.exports = {
  buildParishOverlay,
  buildRubrics,
  refreshParishOverlay,
  loadAllParishOverlays,
  listAllParishIds,
  readPracticePicks,
  setDottedKey,
};
