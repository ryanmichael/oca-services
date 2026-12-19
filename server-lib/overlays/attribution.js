'use strict';

// Attribution for licensed texts (GL-067). Spec: features/attribution-notice.md
//
// A jurisdiction whose texts we show by permission is listed in NOTICES. Every
// render that carries one of its texts says so: the block is stamped
// `attribution: '<jurisdiction>'` with a `provenance` naming its source (never
// "OCA"), and the response carries the notice, which the page, the booklet and
// the Parish Book print after the service (public/scripts/renderer.js).
//
// Three ways a licensed text reaches a render:
//   propers  a jurisdiction's own variable sections for a date, swapped in by
//            jurisdiction-propers.js (block `source` '<jurisdiction>-propers').
//            Provenance: the file's `_source` (the Guide's date file), or an
//            entry's own `_source` when it names a second document.
//   fixed    a string introduced by the jurisdiction's overlays (committed or
//            private root, GL-058): the pew book. A parish's own layer above
//            them is the parish's wording, not the licensed book's, so only
//            the deepest NON-parish overlay of the jurisdiction counts.
//   layer    a Menaion hymn from a PRIVATE Menaion layer (GL-133,
//            sources/menaion-overrides.js): the block's `src` address carries
//            the layer's mark (src-address.js LAYER), read here when the
//            response's notice is computed, so every route that prints the
//            notice stamps these blocks with no change of its own.
//
// THE WORDING LIVES HERE, ONCE. `notice` is a PLACEHOLDER until Ryan files the
// written grants' attribution wording (GL-032, projects/antiochian-liturgy/
// NOTES.md). Changing it is a one-line edit to `notice`; set `placeholder`
// false at the same time.

const { loadOverlayManifest } = require('./manifest');
const { resolveExtendsChain } = require('./extends-chain');
const { layerOf } = require('../sources/src-address');

const NOTICES = {
  antiochian: {
    // PLACEHOLDER (GL-067): replace with the grants' own wording once filed.
    notice: 'Antiochian service texts are used by permission of the Antiochian Orthodox Christian Archdiocese of North America and of Holy Transfiguration Monastery, Brookline, Massachusetts. Not for sale.',
    placeholder: true,
    // Provenance labels, by how the text arrived.
    propersLabel: 'Antiochian Online Liturgical Guide',
    fixedLabel:   'Antiochian pew book',
    layerLabel:   'Antiochian Menaion',
  },
};

function noticeFor(jurisdiction) {
  return (jurisdiction && Object.prototype.hasOwnProperty.call(NOTICES, jurisdiction))
    ? NOTICES[jurisdiction] : null;
}

/** The overlay whose introduced strings are the jurisdiction's licensed fixed
 *  text for this translation: the deepest overlay in the extends chain that
 *  belongs to a listed jurisdiction and is not a parish. Not cached: a parish
 *  overlay's manifest can change at runtime (in-memory overlays). */
function licensedOverlayOf(translationId) {
  if (!translationId) return null;
  let hit = null;
  for (const id of resolveExtendsChain(translationId)) {
    const m = loadOverlayManifest(id);
    if (m && m.kind !== 'parish' && noticeFor(m.jurisdiction)) hit = { id, jurisdiction: m.jurisdiction };
  }
  return hit;
}

/** The listed jurisdiction a translation's chain belongs to, or null. */
function attributedJurisdictionOf(translationId) {
  const hit = licensedOverlayOf(translationId);
  return hit ? hit.jurisdiction : null;
}

/** Stamps the blocks whose text a listed jurisdiction's fixed-text overlays
 *  introduced. `introducedStrings(serviceName, overlayId)` is diff.js's
 *  getOverlayIntroducedStrings (passed in: diff.js calls this module). Must
 *  run before any pass that rewrites text (you/your), like the overlay tag. */
function stampLicensedFixed(blocks, serviceName, translationId, introducedStrings) {
  if (!Array.isArray(blocks)) return;
  const hit = licensedOverlayOf(translationId);
  if (!hit) return;
  const strings = introducedStrings(serviceName, hit.id);
  if (!strings || !strings.size) return;
  const n = NOTICES[hit.jurisdiction];
  for (const b of blocks) {
    if (b && typeof b.text === 'string' && strings.has(b.text) && !b.attribution) {
      b.attribution = hit.jurisdiction;
      b.provenance  = n.fixedLabel;
    }
  }
}

/** Stamps the blocks a jurisdiction's propers file swapped in. Their
 *  provenance is the document they came from, never the OCA fallback. */
function stampPropers(blocks, jurisdiction) {
  const n = noticeFor(jurisdiction);
  if (!n || !Array.isArray(blocks)) return;
  const tag = `${jurisdiction}-propers`;
  for (const b of blocks) {
    if (b && b.source === tag) {
      b.attribution = jurisdiction;
      b.provenance  = b._source || n.propersLabel;
    }
  }
}

/** Stamps the blocks a private Menaion layer filled (GL-133). Their address
 *  names the layer's jurisdiction; a block already credited (propers swapped
 *  over it) keeps that credit. Idempotent. */
function stampLayers(blocks) {
  if (!Array.isArray(blocks)) return;
  for (const b of blocks) {
    const l = b && !b.attribution ? layerOf(b.src) : null;
    const n = l && noticeFor(l.jurisdiction);
    if (!n) continue;
    b.attribution = l.jurisdiction;
    b.provenance  = n.layerLabel || n.propersLabel;
  }
}

/** The notices a render must print: one per listed jurisdiction whose text
 *  it carries, in first-appearance order, or null when it carries none.
 *  `sources` lists the provenance of that jurisdiction's blocks. */
function attributionFor(blocks) {
  if (!Array.isArray(blocks)) return null;
  stampLayers(blocks);
  const by = new Map();
  for (const b of blocks) {
    const j = b && b.attribution;
    const n = noticeFor(j);
    if (!n) continue;
    if (!by.has(j)) by.set(j, { jurisdiction: j, notice: n.notice, placeholder: !!n.placeholder, sources: [] });
    const s = by.get(j).sources;
    if (b.provenance && !s.includes(b.provenance)) s.push(b.provenance);
  }
  return by.size ? [...by.values()] : null;
}

/** `{ attribution }` to spread into a JSON response, or `{}`. */
function attributionField(blocks) {
  const a = attributionFor(blocks);
  return a ? { attribution: a } : {};
}

/** The notice as static HTML, for the server-rendered sheet (format=html).
 *  The browser surfaces use renderer.js's twin; both print `notice` only. */
function attributionHtml(attribution) {
  if (!attribution || !attribution.length) return '';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return attribution.map(a =>
    `<div class="attribution-notice" data-jurisdiction="${esc(a.jurisdiction)}"><p>${esc(a.notice)}</p></div>`).join('');
}

module.exports = {
  NOTICES, noticeFor, licensedOverlayOf, attributedJurisdictionOf,
  stampLicensedFixed, stampPropers, stampLayers, attributionFor, attributionField, attributionHtml,
};
