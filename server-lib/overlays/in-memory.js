'use strict';

// In-memory overlay registry. Replaces the file-system lookup for overlays
// whose source of truth is the DB (Phase 1: parish overlays built from
// parish_settings + variant_picks + derivation templates).
//
// Consumed by:
//   manifest.js → loadOverlayManifest / loadOverlayData check this registry
//                  FIRST and short-circuit when an entry exists. Cascade
//                  semantics + extends chain are unchanged.
//
// Invalidation:
//   On a settings save, call registerInMemoryOverlay() again — that bumps
//   the entry. invalidateOverlayCaches() is exported so callers can also
//   clear the cascade's merged-result cache for the affected overlay.

const registry = new Map();  // overlayId → { manifest, data: { serviceName → obj }, variantPicks, updatedAt }

// `variantPicks` (optional): the variant-library picks the overlay's data was
// built from, as [{ key, id }] (the canonical variant id). The data alone
// cannot say which variant filled a slot: two variants may hold the same
// words (HTM's and Jordanville's "Blessed is the Man"), so attribution.js
// credits a licensed variant by this label (GL-123).
function registerInMemoryOverlay(overlayId, { manifest, data, variantPicks }) {
  if (!overlayId || typeof overlayId !== 'string') {
    throw new Error('registerInMemoryOverlay: overlayId required (string)');
  }
  if (manifest !== null && (typeof manifest !== 'object' || Array.isArray(manifest))) {
    throw new Error(`registerInMemoryOverlay(${overlayId}): manifest must be object or null`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`registerInMemoryOverlay(${overlayId}): data must be { serviceName → obj }`);
  }
  registry.set(overlayId, { manifest: manifest || null, data,
    variantPicks: Array.isArray(variantPicks) ? variantPicks : [], updatedAt: Date.now() });
}

function getInMemoryOverlay(overlayId) {
  return registry.get(overlayId) || null;
}

function getInMemoryManifest(overlayId) {
  const e = registry.get(overlayId);
  return e ? e.manifest : null;
}

function getInMemoryData(overlayId, serviceName) {
  const e = registry.get(overlayId);
  if (!e) return null;
  return e.data[serviceName] || null;
}

function hasInMemoryOverlay(overlayId) {
  return registry.has(overlayId);
}

function listInMemoryOverlays() {
  return [...registry.keys()];
}

function clearInMemoryOverlay(overlayId) {
  registry.delete(overlayId);
}

module.exports = {
  registerInMemoryOverlay,
  getInMemoryOverlay,
  getInMemoryManifest,
  getInMemoryData,
  hasInMemoryOverlay,
  listInMemoryOverlays,
  clearInMemoryOverlay,
};
