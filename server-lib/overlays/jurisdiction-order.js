'use strict';

// Jurisdiction ORDER files (GL-148).
//
// A service our build does not have (the Antiochian Great Compline, Little
// Compline with the Akathist, Holy Unction, Agape Vespers, the Paschal
// Office) is served from a jurisdiction's own ORDER FILE, rendered by the
// generic order assembler (assemblers/order.js; design:
// projects/antiochian-liturgy/design/whole-order-services.md). The files are
// licensed text and never enter git. They live beside the propers files and
// fail closed exactly like them (jurisdiction-propers.js):
//
//   local-sources/<jur>/order/<service>/<YYYY-MM-DD | default>.json
//       git-ignored, a dev checkout only; served to every request
//   $JURISDICTION_PROPERS_DIR/<jur>/order/<service>/<… same …>.json
//       the private store; read ONLY when JURISDICTION_PUBLIC lists <jur>
//
// `<service>` is the catalog key of an `order: true` entry
// (server-lib/search/service-catalog.js). A DATED file beats `default.json`
// (a dateless order, e.g. Holy Unction) for its date, whichever root holds
// it. The day list counts dated files only: a default order renders on any
// date, so listing it would put the service on every day.
//
// ONE TRANSLATION. A part or psalm the jurisdiction's layers do not supply is
// OCA text (assemblers/order.js marks it `stillOca`). A store file with any is
// not served (status `still-oca`); a local file renders with them flagged, as
// a preview. "Supplied" means every string the part prints sits at its path
// in a layer of the translation's chain that belongs to the jurisdiction: its
// committed overlay or its private fixed root (private-root.js), even where
// the wording happens to equal the OCA's. The cascade caches a merged overlay
// until restart; this check reads the layer files directly, so a private
// fixed-text file added to the store counts here at once and reaches the
// render after the restart private-root.js already requires.
//
// Statuses (never a path or a text):
//   local | store   a file to serve
//   not-public      the jurisdiction is not in JURISDICTION_PUBLIC (no local file)
//   no-store        listed, but JURISDICTION_PROPERS_DIR is unset
//   no-file         no file for the date (nor a default)
//   unreadable      the store's file is not JSON
//   invalid         a malformed key, or a file the assembler refuses (unknown
//                   part, bad psalm, duplicate id)
//   still-oca       a store file with a part or psalm no layer supplies

const fs   = require('fs');
const path = require('path');
const { isPublic, jurisdictionOf, LOCAL_DIR } = require('./jurisdiction-propers');
const { resolveExtendsChain } = require('./extends-chain');
const { loadOverlayData } = require('./manifest');
const { loadPrivateOverlayData } = require('./private-root');
const { fixedTextRegistry } = require('./registry');
const { orderGaps } = require('../../assemblers/order');

const DEFAULT_NAME = 'default';
const JUR_RE     = /^[a-z-]+$/;
const SERVICE_RE = /^[A-Za-z][A-Za-z0-9-]*$/;
const DATE_RE    = /^\d{4}-\d{2}-\d{2}$/;

/** { file } | { error: 'no-file' | 'unreadable' } */
function readOrder(dir, jurisdiction, service, name) {
  const file = path.join(dir, jurisdiction, 'order', service, `${name}.json`);
  if (!fs.existsSync(file)) return { error: 'no-file' };
  try {
    return { file: JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (_) {
    // Never log the parse error: V8 quotes the file's text in it.
    console.error(`Unreadable order file: ${jurisdiction}/order/${service}/${name}.json`);
    return { error: 'unreadable' };
  }
}

/**
 * The order file for a date. Returns { order, status, name } (`name` is the
 * date or 'default'); order is null unless status is 'local' or 'store'.
 *   dated   — only a file for the date itself (the day list); without it a
 *             default.json answers any date, and a missing date asks for it.
 *   gated   — false reads the store whatever JURISDICTION_PUBLIC says (the
 *             weekly check's peek; never serve that).
 *   localDir — tests only.
 */
function findJurisdictionOrder(jurisdiction, service, date, { env = process.env, localDir = LOCAL_DIR,
                                                               dated = false, gated = true } = {}) {
  if (!JUR_RE.test(jurisdiction || '') || !SERVICE_RE.test(service || '')
      || (date ? !DATE_RE.test(date) : dated)) {
    return { order: null, status: 'invalid' };
  }
  const names = dated ? [date] : [date, DEFAULT_NAME].filter(Boolean);
  const open  = !gated || isPublic(jurisdiction, env);
  const store = env.JURISDICTION_PROPERS_DIR;
  let unreadable = false;
  for (const name of names) {
    const local = readOrder(localDir, jurisdiction, service, name);
    if (local.file) return { order: local.file, status: 'local', name };
    if (!open || !store) continue;
    const stored = readOrder(store, jurisdiction, service, name);
    if (stored.file) return { order: stored.file, status: 'store', name };
    if (stored.error === 'unreadable') unreadable = true;
  }
  const status = !open ? 'not-public' : !store ? 'no-store' : unreadable ? 'unreadable' : 'no-file';
  return { order: null, status };
}

/** The same lookup without the JURISDICTION_PUBLIC gate. Never serve it. */
function peekJurisdictionOrder(jurisdiction, service, date, opts = {}) {
  return findJurisdictionOrder(jurisdiction, service, date, { ...opts, gated: false });
}

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const getIn = (obj, keys) => keys.reduce((o, k) => (isObj(o) ? o[k] : undefined), obj);

/** Every leaf path under a base node (`_` keys are notes). An array is a leaf:
 *  the cascade replaces arrays whole. */
function leafPaths(node, at) {
  if (!isObj(node)) return [at];
  return Object.keys(node).filter(k => !k.startsWith('_')).flatMap(k => leafPaths(node[k], [...at, k]));
}

/**
 * supplies(stem, path): do the translation's layers that belong to the
 * jurisdiction (committed or private) supply every string the base has under
 * `path`? A psalm (stem 'psalter') is replaced whole, so its own entry
 * answers. Reads the layer files each time: a check asks a handful of paths.
 */
function layerSupplier(translation, jurisdiction, env = process.env) {
  const ids = resolveExtendsChain(translation).filter(id => jurisdictionOf(id) === jurisdiction);
  const read = (stem) => ids.flatMap(id => [loadOverlayData(id, stem), loadPrivateOverlayData(id, stem, env)?.data])
    .filter(isObj);
  return (stem, keyPath) => {
    const layers = read(stem);
    const base = stem === 'psalter' ? undefined : getIn(fixedTextRegistry[stem], keyPath);
    const leaves = base === undefined ? [keyPath] : leafPaths(base, keyPath);
    return leaves.every(p => layers.some(l => getIn(l, p) !== undefined));
  };
}

/**
 * The order to serve for a service, date and translation, or why there is
 * none. THE one decision both the day list (catalog isServed, `dated: true`)
 * and the route make, so the list never offers what the route refuses.
 * Returns { servable, status, order?, name?, stillOca?, supplies?, error? }.
 */
function resolveOrder(jurisdiction, service, date, translation, { env = process.env, localDir = LOCAL_DIR,
                                                                   dated = false } = {}) {
  const found = findJurisdictionOrder(jurisdiction, service, date, { env, localDir, dated });
  if (!found.order) return { servable: false, status: found.status };
  const supplies = layerSupplier(translation, jurisdiction, env);
  let gaps;
  try {
    gaps = orderGaps(found.order, supplies);
  } catch (err) {
    if (err.code !== 'invalid-order') throw err;
    return { servable: false, status: 'invalid', error: err.message };
  }
  if (gaps.length && found.status !== 'local') return { servable: false, status: 'still-oca', stillOca: gaps };
  return { servable: true, status: found.status, name: found.name, order: found.order, stillOca: gaps, supplies };
}

module.exports = { findJurisdictionOrder, peekJurisdictionOrder, layerSupplier, resolveOrder, DEFAULT_NAME };
