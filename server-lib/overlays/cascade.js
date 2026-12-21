'use strict';

const { fixedTextRegistry } = require('./registry');
const { loadOverlayData } = require('./manifest');
const { loadPrivateOverlayData } = require('./private-root');
const { resolveExtendsChain } = require('./extends-chain');
const { warnUnknownKeys } = require('./drift');
const { registerCache } = require('../_shared/cache-registry');

const translationCache = registerCache('overlays/cascade', new Map());           // key: "<serviceFile>:<overlayId>" → merged result

function deepMergeOverlay(base, overlay) {
  if (overlay === null || overlay === undefined) return base;
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return overlay;
  if (typeof overlay !== 'object' || Array.isArray(overlay)) return overlay;
  const out = { ...base };
  for (const [k, v] of Object.entries(overlay)) {
    if (k.startsWith('_')) continue;  // strip overlay-only metadata (_note, _source, etc.)
    out[k] = (k in base) ? deepMergeOverlay(base[k], v) : v;
  }
  return out;
}

// Services whose top-level entries are replaced WHOLE by an overlay rather
// than deep-merged. The Psalter is keyed by psalm number ("1".."150"), each
// `{ number, title, verses }`: a translation replaces a psalm by number, and
// its title must travel with its verses (psalmBody() strips the title's lines
// from the verses, so a base title over overlay verses would cut the wrong
// number of lines). GL-073.
const WHOLE_ENTRY_SERVICES = new Set(['psalter']);

/** A replacement psalm must keep the base's verse division: Kathisma 17's
 *  stases slice Psalm 118 by verse number (kathismata.json) and Lamentations
 *  maps its verses by index. Warns on a different count of body verses (after
 *  the title lines psalmBody() strips). Returns the psalm numbers too malformed
 *  to render (no `verses` array of strings): those are NOT applied, so a bad
 *  overlay file leaves the base psalm rather than failing the service. */
function checkPsalmShape(overlayId, overlay, base) {
  const { psalmBody } = require('../../oca-psalter');
  const malformed = new Set();
  for (const [n, ps] of Object.entries(overlay)) {
    if (n.startsWith('_')) continue;
    if (!ps || !Array.isArray(ps.verses) || ps.verses.some(v => typeof v !== 'string')) {
      console.warn(`Translation '${overlayId}/psalter': psalm ${n} needs a 'verses' array of strings — not applied`);
      malformed.add(n);
      continue;
    }
    if (!base[n]) continue;   // reported by warnUnknownKeys
    const got = psalmBody(ps).length, want = psalmBody(base[n]).length;
    if (got !== want) {
      console.warn(`Translation '${overlayId}/psalter': psalm ${n} has ${got} body verses, base has ${want} (verse numbering must match)`);
    }
  }
  return malformed;
}

function replaceEntries(base, overlay, skip = new Set()) {
  const out = { ...base };
  for (const [k, v] of Object.entries(overlay)) {
    if (k.startsWith('_') || skip.has(k)) continue;
    out[k] = v;
  }
  return out;
}

/** Generalized overlay loader. Returns the base fixed-text for `serviceName`
 *  (e.g. 'liturgy', 'presanctified', 'psalter') with the named overlay's
 *  cascade applied. When no overlay is selected, returns the base unmodified;
 *  when no layer in the chain has data for this service, returns the base
 *  object itself. */
function getOverlayFixed(serviceName, overlayName) {
  const base = fixedTextRegistry[serviceName];
  if (!base) {
    console.warn(`Translation: no base registered for service '${serviceName}'`);
    return null;
  }
  if (!overlayName) return base;
  const cacheKey = `${serviceName}:${overlayName}`;
  if (translationCache.has(cacheKey)) return translationCache.get(cacheKey);
  const chain = resolveExtendsChain(overlayName);
  let merged = base;
  const apply = (label, overlay) => {
    if (WHOLE_ENTRY_SERVICES.has(serviceName)) {
      // Drift = an entry the base does not have (a psalm number outside
      // 1..150, a typo). What is inside a replaced entry is the overlay's own.
      const shallow = Object.fromEntries(Object.keys(overlay).map(k => [k, null]));
      warnUnknownKeys(label, shallow, base, serviceName);
      const skip = serviceName === 'psalter' ? checkPsalmShape(label, overlay, base) : undefined;
      merged = replaceEntries(merged, overlay, skip);
    } else {
      warnUnknownKeys(label, overlay, base, serviceName);
      merged = deepMergeOverlay(merged, overlay);
    }
  };
  for (const id of chain) {
    const overlay = loadOverlayData(id, serviceName);
    if (overlay) apply(id, overlay);
    // The same id's licensed texts, from the git-ignored root (GL-058): on top
    // of its committed file, below its children.
    const priv = loadPrivateOverlayData(id, serviceName);
    if (priv && priv.data && typeof priv.data === 'object' && !Array.isArray(priv.data)) apply(`${id} (private ${priv.root})`, priv.data);
  }
  translationCache.set(cacheKey, merged);
  return merged;
}

/** Backward-compatible wrapper. */
function getLiturgyFixed(overlayName) {
  return getOverlayFixed('liturgy', overlayName);
}

/** Invalidate the merged-result cache for one overlay across all services.
 *  Called after registerInMemoryOverlay() so a settings save is immediately
 *  visible. Also clears the same overlay's entry in extends-chain–derived
 *  caches downstream (none today, but the helper documents the contract). */
function invalidateOverlayCascade(overlayId) {
  for (const key of [...translationCache.keys()]) {
    if (key.endsWith(`:${overlayId}`)) translationCache.delete(key);
  }
}

module.exports = { deepMergeOverlay, getOverlayFixed, getLiturgyFixed, invalidateOverlayCascade };
