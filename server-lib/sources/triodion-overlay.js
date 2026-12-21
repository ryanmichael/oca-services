'use strict';

// Per-request Triodion (GL-119).
//
// The Triodion is a boot singleton (`sources.triodion`, load.js): every
// `variable-sources/triodion/*.json` nested under its own `key`
// ("lent.soulSaturday2" → triodion.lent.soulSaturday2 = file.vespers). Nothing
// cascaded onto it, so no stack could change a Triodion node. This rebuilds it
// for a stack from the path cascade (variable-source-overlay.js
// loadVariableSourceJSON('triodion/<file>', stack)), which applies the
// committed overlays (`variable-sources/translations/<id>/triodion/<file>`)
// and the private root (`local-sources/variable-sources/<id>/triodion/<file>`
// or the store, private-root.js) along the stack's extends chain.
//
// A stack none of whose ids has a Triodion overlay gets the boot object
// itself, so base and parish renders are untouched. Cached per stack until
// restart or invalidateTriodionOverlay(), like resolveOctoechos.

const fs   = require('fs');
const path = require('path');

const { resolveExtendsChain }    = require('../overlays/extends-chain');
const { hasPrivateVariableDir }  = require('../overlays/private-root');
const { tagProvenance }          = require('../overlays/provenance');
const { registerCache } = require('../_shared/cache-registry');
const { loadVariableSourceJSON, invalidateVariableSourceOverlay, VARIABLE_SOURCES, TRANSLATIONS_DIR } =
  require('./variable-source-overlay');

const TRIODION_DIR = path.join(VARIABLE_SOURCES, 'triodion');

function triodionFiles(dir = TRIODION_DIR) {
  try { return fs.readdirSync(dir).filter(f => f.endsWith('.json')); } catch (_) { return []; }
}

/** Builds the nested Triodion from `read(file)` (the parsed file). Shared by
 *  the boot load (load.js) and the per-stack rebuild, so both nest alike. */
function assembleTriodion(read, files = triodionFiles()) {
  const triodion = {};
  for (const file of files) {
    const raw = read(file);
    if (!raw) continue;
    const key = raw.key;
    if (!key) { console.warn(`triodion/${file}: missing "key" field, skipping`); continue; }
    // Navigate/create the nested path: "lent.soulSaturday2" → triodion.lent.soulSaturday2
    const parts = key.split('.');
    let cur = triodion;
    for (let i = 0; i < parts.length - 1; i++) {
      cur[parts[i]] ??= {};
      cur = cur[parts[i]];
    }
    const sourceData = raw.vespers || raw;
    // Tag all hymn objects with provenance so dev-mode shows the publisher
    tagProvenance(sourceData, 'OCA');
    cur[parts[parts.length - 1]] = sourceData;
  }
  return triodion;
}

const cache = registerCache('sources/triodion-overlay', new Map());   // stack id → triodion

function chainFor(stack) {
  let chain;
  try { chain = resolveExtendsChain(stack); } catch { chain = [stack]; }
  return (chain && chain.length) ? chain : [stack];
}

function hasCommittedTriodionOverlay(id) {
  try { return fs.readdirSync(path.join(TRANSLATIONS_DIR, id, 'triodion')).some(f => f.endsWith('.json')); }
  catch (_) { return false; }
}

/**
 * @param {object} sources  boot sources ({ triodion, ... })
 * @param {string|null} stack  active translation / parish stack id
 * @returns the boot Triodion, or a rebuilt copy when an id in the stack's
 *          chain carries a Triodion overlay (committed or private).
 */
function resolveTriodion(sources, stack) {
  const base = sources.triodion;
  if (!stack) return base;
  if (cache.has(stack)) return cache.get(stack);
  const touched = chainFor(stack).some(id => hasCommittedTriodionOverlay(id) || hasPrivateVariableDir(id, 'triodion'));
  const out = touched
    ? assembleTriodion(file => loadVariableSourceJSON(`triodion/${file}`, stack))
    : base;
  cache.set(stack, out);
  return out;
}

/** Drop cached rebuilds (and the path cascade's merges they read). */
function invalidateTriodionOverlay(stack) {
  if (stack) cache.delete(stack); else cache.clear();
  invalidateVariableSourceOverlay(stack);
}

module.exports = { resolveTriodion, invalidateTriodionOverlay, assembleTriodion, triodionFiles, TRIODION_DIR };
