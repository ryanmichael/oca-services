'use strict';

/**
 * Source-address helpers for the Liturgy parts (GL-134). See
 * server-lib/sources/src-address.js for what an address is.
 */
const { srcOf, srcIn } = require('../../server-lib/sources/src-address');

/** Address of a string field of a stamped node: the node's address plus the
 *  field name. A field holding an object answers for itself. */
function fieldSrc(obj, key) {
  if (!obj || typeof obj !== 'object') return null;
  const own = srcOf(obj[key]);
  if (own) return own;
  const o = srcOf(obj);
  return o && o.kind === 'node' && typeof obj[key] === 'string' ? { ...o, path: [...o.path, key] } : null;
}

/** Address of `v`, one of the strings in `obj[key]` (an array). */
function itemSrc(obj, key, v) {
  if (!obj || typeof obj !== 'object') return null;
  const arr = obj[key];
  const own = srcIn(v, arr);
  if (own) return own;
  // The array itself was rebuilt (no address of its own): extend the node's.
  const o = srcOf(obj);
  const i = Array.isArray(arr) ? arr.indexOf(v) : -1;
  return o && o.kind === 'node' && i >= 0 ? { ...o, path: [...o.path, key, i] } : null;
}

module.exports = { srcOf, fieldSrc, itemSrc };
