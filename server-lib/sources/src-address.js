'use strict';

/**
 * Source addresses (GL-134): where a variable block's text came from.
 *
 * Every variable ServiceBlock carries `src`, the address of the text it sings:
 *
 *   { kind: 'node', file: 'octoechos.json', path: ['tone3', 'saturday', 'vespers', 'lordICall', 'resurrectional', 'hymns', 2] }
 *       a node of a JSON file under variable-sources/ (`file` is relative to it)
 *   { kind: 'row', table: 'stichera', commemoration, section, order }
 *   { kind: 'row', table: 'troparia', commemoration, type, pronoun }
 *   { kind: 'row', table: 'general_menaion', saintType, section, order }
 *   { kind: 'row', table: 'blocks', key, pronoun, service, section, order, file }
 *       a row of storage/oca.db, by its positional key (the address a
 *       translation layer replaces, as the Raphaela layer does), not its id
 *
 * Design: projects/antiochian-liturgy/design/any-date.md ("Prerequisite:
 * source addresses on blocks"). The layer filler (GL-128) and the oracle
 * (GL-130) pair a Guide hymn with the slot it belongs to by this address.
 *
 * METADATA ONLY. The address rides on the source objects under a Symbol key,
 * because that is the one property that:
 *   - object spread and Object.assign COPY (`{ ...row, order: n++ }` keeps the
 *     row's address, so the many places that re-shape a hymn carry it free);
 *   - JSON.stringify, Object.keys/entries and for…in IGNORE (so no response,
 *     cache key, `JSON.stringify(a) !== JSON.stringify(b)` comparison or data
 *     validator can see it, and a render with block `src` stripped is
 *     byte-identical to one from before it existed).
 * Only the ServiceBlock gets a plain `src` field (assemblers pass
 * `src: srcOf(hymn)` to makeBlock, which drops it when absent).
 *
 * A place that builds a NEW hymn object out of an old one's fields
 * (`{ text: s.text, tone: s.tone }`) drops the address: carry it with
 * `withSrcOf(newObj, s)`. test/contracts/block-src-address.test.js fails on any
 * variable block that reaches a render without one.
 */

const SRC = Symbol.for('gladsomelight.src');

/**
 * A mark ON an address object (not on the hymn): the text at this address came
 * from a PRIVATE Menaion layer (GL-133, menaion-overrides.js), as
 * `{ id, jurisdiction, root }`. Symbol-keyed for the same reason as SRC: the
 * block's plain `src` field carries the address object, and JSON never sees
 * the mark, while attribution.js reads it to stamp the block for its notice.
 */
const LAYER = Symbol.for('gladsomelight.menaionLayer');

const isObj = (v) => v !== null && typeof v === 'object';

/**
 * Stamp every object and array in a parsed JSON tree with its node address.
 * `file` is the path under variable-sources/. Returns the tree.
 */
function stampNodes(tree, file, base = []) {
  const walk = (v, p) => {
    if (!isObj(v)) return;
    if (Object.isFrozen(v)) return;
    Object.defineProperty(v, SRC, { value: { kind: 'node', file, path: p }, enumerable: true, configurable: true, writable: true });
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...p, i]));
    else for (const [k, x] of Object.entries(v)) walk(x, [...p, k]);
  };
  walk(tree, base);
  return tree;
}

/** The address an object carries, or null. */
function srcOf(v) {
  return isObj(v) && v[SRC] ? v[SRC] : null;
}

/** Set an address on an object (returns it). A null `src` leaves it unset. */
function withSrc(obj, src) {
  if (isObj(obj) && src) {
    Object.defineProperty(obj, SRC, { value: src, enumerable: true, configurable: true, writable: true });
  }
  return obj;
}

/** Copy `from`'s address onto `obj` (returns obj). */
function withSrcOf(obj, from) {
  return withSrc(obj, srcOf(from));
}

/** A row address. */
function rowSrc(table, fields) {
  return { kind: 'row', table, ...fields };
}

/**
 * The address of the value at a dotted `keyPath` inside `root` (the same walk
 * resolveSource does). An object at the end of the path answers with its own
 * address; a string leaf (a hymn stored as a bare string) answers with its
 * nearest addressed ancestor's, extended by the remaining path segments.
 */
function srcAt(root, keyPath) {
  const parts = Array.isArray(keyPath) ? keyPath : String(keyPath).split('.');
  let cur = root;
  let near = srcOf(root);
  let rest = [];
  for (const k of parts) {
    if (!isObj(cur)) return null;
    cur = cur[k];
    if (cur === undefined || cur === null) return null;
    const own = srcOf(cur);
    if (own) { near = own; rest = []; } else rest.push(k);
  }
  if (!near) return null;
  if (!rest.length) return near;
  if (near.kind !== 'node') return null;
  return { ...near, path: [...near.path, ...rest.map(k => (/^\d+$/.test(k) ? Number(k) : k))] };
}

/**
 * Address of element `i` of an array (`hymns[i]` stored as a bare string, or an
 * object that lost its own address).
 */
function srcOfItem(arr, i) {
  const item = Array.isArray(arr) ? arr[i] : undefined;
  const own = srcOf(item);
  if (own) return own;
  const a = srcOf(arr);
  if (a && a.kind === 'node' && typeof item === 'string') return { ...a, path: [...a.path, i] };
  return null;
}

/**
 * Address of `value` found in `arr`: its own, or — for a bare string, which
 * cannot carry one — the array's address extended by the string's index.
 */
function srcIn(value, arr) {
  const own = srcOf(value);
  if (own) return own;
  if (typeof value !== 'string' || !Array.isArray(arr)) return null;
  const i = arr.indexOf(value);
  return i < 0 ? null : srcOfItem(arr, i);
}

/** The private-layer mark an address carries, or null. */
function layerOf(src) {
  return isObj(src) && src[LAYER] ? src[LAYER] : null;
}

/** A copy of address `src` marked as coming from private layer `layer`. */
function withLayer(src, layer) {
  if (!isObj(src) || !layer) return src;
  const out = { ...src };
  Object.defineProperty(out, LAYER, { value: layer, enumerable: true, configurable: true, writable: true });
  return out;
}

module.exports = { SRC, LAYER, layerOf, withLayer, stampNodes, srcOf, withSrc, withSrcOf, rowSrc, srcAt, srcOfItem, srcIn };
