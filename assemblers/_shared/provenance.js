'use strict';

/**
 * Provenance extras for a ServiceBlock drawn from a variable spec entry: the
 * entry's `source` (the book — octoechos, menaion, triodion, … — or the
 * non-book source: orthocal, daily-propers, parish), its `sourceRef` (the
 * file, table key or parish variant it was read from) and its `_source` (a
 * TRANSLATION tag the data itself carries — audit --print lists those as
 * provenance gaps, so attribution detail never goes there). Pass the result
 * as makeBlock's `extras`; it drops what is absent.
 *
 * `fallback` is what a VARIABLE slot reports when its entry carries no tag —
 * 'unknown' by default, never a guessed book, so an untraced text shows up in
 * the provenance ratchet (scripts/provenance-sweep.js) instead of hiding.
 * Pass `null` for a slot whose text may legitimately be fixed (it then gets no
 * `source`, the same as every fixed-text block in Vespers).
 */
function provenanceOf(entry, fallback = 'unknown') {
  const e = entry && typeof entry === 'object' ? entry : {};
  const source = e.source || fallback || undefined;
  return { source, sourceRef: e.sourceRef || undefined, _source: e._source || undefined };
}

module.exports = { provenanceOf };
