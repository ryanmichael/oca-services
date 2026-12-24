'use strict';

/**
 * A parish's own hymns for a service whose texts are one fixed file (the
 * Nativity Royal Hours and Vesperal Liturgy):
 *
 *   variable-sources/parish-texts/<service>-<translation id>.json
 *
 * a sparse file merged over the resolved fixed texts, for that id only. The
 * parish's committed texts live here and not in fixed-texts/translations/<id>/
 * because its overlay is a DB row (parish-admin), and a directory of the same
 * name would shadow it. Great Compline reads its parish file the same way
 * (assemblers/great-compline.js).
 *
 * Objects merge, lists and values replace; an object with numeric keys merges
 * onto a list by position ({ "0": { … } }), so a reading beside a changed
 * troparion need not be copied.
 */
const fs   = require('fs');
const path = require('path');
const DIR  = path.resolve(__dirname, '..', '..', 'variable-sources', 'parish-texts');
const cache = new Map();

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function merge(base, own) {
  if (!isObject(own) || base === null || typeof base !== 'object') return own;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(own)) {
    if (k === '_meta') continue;
    if (Array.isArray(base) && !(k in base)) {
      throw new Error(`parish texts: no item ${k} in a list of ${base.length}`);
    }
    out[k] = merge(base[k] ?? null, v);
  }
  return out;
}

function applyParishTexts(service, fixed, translation) {
  if (!translation || !/^[a-z0-9_-]+$/i.test(translation)) return fixed;
  const file = path.join(DIR, `${service}-${translation}.json`);
  if (!cache.has(file)) {
    cache.set(file, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null);
  }
  const own = cache.get(file);
  return own ? merge(fixed, own) : fixed;
}

module.exports = { applyParishTexts };
