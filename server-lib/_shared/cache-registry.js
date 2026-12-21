'use strict';

// Names the module-level caches keyed by a translation / stack id, so a test
// can read their sizes without each module exporting its Map (GL-139).
//
// Those caches are never evicted: they are safe only because
// `resolveTranslation` (overlays/provenance.js) lets nothing but a known
// overlay id reach them. test/contracts/translation-id-validation.test.js
// sends unknown ids and asserts every cache registered here keeps its size.
// A new per-translation cache should register itself here.

const caches = new Map();   // name → Map

/** Registers `map` under `name` and returns it (so a declaration can wrap it). */
function registerCache(name, map) {
  caches.set(name, map);
  return map;
}

/** { name → current size } for every registered cache. */
function cacheSizes() {
  return Object.fromEntries([...caches].map(([name, map]) => [name, map.size]));
}

module.exports = { registerCache, cacheSizes };
