'use strict';

// Per-request Octoechos overlay selection. The base octoechos.json is a boot
// singleton; variable-source overlays (e.g. Myrrh-bearers) live in
// variable-sources/octoechos-<id>.json and are loaded at boot into
// sources.octoechosOverlays. Given the active translation/stack id, this cascades
// any applicable overlay onto the base and returns the merged object, so every
// octoechos read (slot-based via resolveSource, and direct sources.octoechos[tk])
// picks up the parish's chosen translation. This closes the long-standing
// "overlay loader doesn't cover variable-sources" gap for the Octoechos.
//
// The private root (GL-119, server-lib/overlays/private-root.js) adds a
// licensed layer per id at `local-sources/variable-sources/<id>/octoechos.json`
// (or the store). Merged results are cached per stack until restart (or
// invalidateOctoechosOverlay), like the fixed-text cascade.

const { deepMergeOverlay } = require('../overlays/cascade');
const { resolveExtendsChain } = require('../overlays/extends-chain');

const { applyPrivateVariableSource } = require('./variable-source-overlay');
const { markMerged } = require('./src-address');
const { registerCache } = require('../_shared/cache-registry');

const mergeCache = registerCache('sources/octoechos-overlay', new Map());   // stack id → merged octoechos (boot-stable)

/**
 * @param {object} sources  boot sources ({ octoechos, octoechosOverlays, ... })
 * @param {string|null} stack  active translation/stack id (or parish id)
 * @returns the base octoechos, or a merged copy when the stack (or its extends
 *          chain) includes a stack with a registered octoechos overlay.
 */
function resolveOctoechos(sources, stack) {
  const base = sources.octoechos;
  const overlays = sources.octoechosOverlays || {};
  if (!stack) return base;
  if (mergeCache.has(stack)) return mergeCache.get(stack);

  // Walk the stack's extends chain (parents first, child last) so an overlay's
  // values win over its parents'; fall back to the bare id if it has no manifest.
  let chain;
  try { chain = resolveExtendsChain(stack); } catch { chain = [stack]; }
  if (!chain.length) chain = [stack];

  let merged = base;
  let privateApplied = false;
  for (const id of chain) {
    if (overlays[id]) {
      merged = deepMergeOverlay(merged, overlays[id]);
      if (privateApplied) markMerged(merged, overlays[id], null);
    }
    // The same id's licensed nodes from the private root (GL-119,
    // local-sources/variable-sources/<id>/octoechos.json): on top of its
    // committed octoechos-<id>.json, below its children. Marked for attribution.
    const priv = applyPrivateVariableSource(merged, id, 'octoechos.json');
    if (priv) { merged = priv; privateApplied = true; }
  }
  mergeCache.set(stack, merged);
  return merged;
}

/** Drop cached merges (after an overlay/parish-settings change). */
function invalidateOctoechosOverlay(stack) {
  if (stack) mergeCache.delete(stack); else mergeCache.clear();
}

module.exports = { resolveOctoechos, invalidateOctoechosOverlay };
