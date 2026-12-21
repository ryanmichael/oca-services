'use strict';

const { isKnownTranslation } = require('./manifest');

/**
 * The translation a request renders in: `?translation=`, else the
 * LITURGY_TRANSLATION env var, else none (base).
 *
 * GL-139: the ONE place a request's id is checked. An id that names no
 * overlay (not on disk under either translations root, not an in-memory
 * parish) counts as absent, so it renders base and never becomes a cache key
 * or a path segment. Unchecked, every distinct value added an entry to caches
 * that are never evicted (cascade, rubrics, style, manifest, the variable-
 * source / Octoechos / Triodion merges), and `..` was joined into file paths.
 */
function resolveTranslation(query) {
  const asked = query?.translation;
  if (asked && isKnownTranslation(asked)) return asked;
  const env = process.env.LITURGY_TRANSLATION;
  return env && isKnownTranslation(env) ? env : null;
}

const { familyOf, LABEL } = require('../sources/translation-provenance');

/**
 * Recursively tag hymn-like objects with the translation they came from.
 *
 * A node's own `_source` governs everything beneath it, and overrides the
 * caller's default. Until 2026-10-05 this blanket-tagged every hymn in a source
 * file `'OCA'`, so the weekday Octoechos — whose day-nodes all carry
 * `_source: 'stSergius'` — displayed as OCA on every weekday service. That is
 * the larger half of the provenance defect; the Menaion half lived in
 * for-date.js.
 */
function tagProvenance(obj, label, inherited) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) { obj.forEach(item => tagProvenance(item, label, inherited)); return; }

  const own  = typeof obj._source === 'string' ? LABEL[familyOf(obj._source)] : null;
  const here = own || inherited || label;

  if (obj.text && typeof obj.text === 'string' && !obj.provenance) obj.provenance = here;
  if (obj.hymns) obj.hymns.forEach(h => { if (h && !h.provenance) h.provenance = here; });
  for (const v of Object.values(obj)) tagProvenance(v, label, here);
}

module.exports = { resolveTranslation, tagProvenance };
