'use strict';

// Attribution for licensed texts (GL-067). Spec: features/attribution-notice.md
//
// A jurisdiction whose texts we show by permission is listed in NOTICES. Every
// render that carries one of its texts says so: the block is stamped
// `attribution: '<jurisdiction>'` with a `provenance` naming its source (never
// "OCA"), and the response carries the notice, which the page, the booklet and
// the Parish Book print ONCE, as a footnote after the document's last service
// (public/scripts/renderer.js; GL-122).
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
//   granted  a text the same grant covers that sits on the OCA side: Holy
//            Transfiguration Monastery's translations committed before the
//            grant (GL-054, GL-123). GRANTED_SOURCES below lists each BY ITS
//            SOURCE LABEL; see there.
//   node     an Octoechos, Triodion, Pentecostarion or feast-file node from
//            the PRIVATE variable-source root (GL-119, private-root.js): the
//            same mark on the block's `src` (variable-source-overlay.js
//            applyPrivateVariableSource), with the book it came from.
//
// THE WORDING LIVES HERE, ONCE: the grantors' own (the 12-19 grant from the
// Archdiocese and HTM, projects/antiochian-liturgy/NOTES.md; GL-122). Tests
// import it; no surface rewords it.

const { loadOverlayManifest } = require('./manifest');
const { resolveExtendsChain } = require('./extends-chain');
const { layerOf } = require('../sources/src-address');

const NOTICES = {
  antiochian: {
    notice: 'All rights and permissions owned by Antiochian Orthodox Christian Archdiocese of North America and of Holy Transfiguration Monastery.',
    // Provenance labels, by how the text arrived.
    propersLabel: 'Antiochian Online Liturgical Guide',
    fixedLabel:   'Antiochian pew book',
    layerLabel:   'Antiochian Menaion',
    // A private variable-source node: '<bookPrefix> <book>' (BOOK_NAMES).
    bookPrefix:   'Antiochian',
  },
};

// ── Texts the grant covers on the OCA side (GL-054, GL-123) ────────────────
// The 12-19 grant is the Archdiocese's AND Holy Transfiguration Monastery's.
// Five HTM translations were committed and served on the OCA side before it
// (projects/antiochian-liturgy/research/repo-licence-audit.md); GL-054 ruled
// KEEP, with the footnote. Each is credited under the grant's notice (the
// `antiochian` entry above), so a render that carries both the Guide's text
// and one of these still prints ONE footnote.
//
// Detected by SOURCE LABEL, never by wording: HTM's "Blessed is the Man"
// shares every word with Jordanville's, and a text match would credit the
// wrong book. The label kinds:
//   label    a variable block whose `_source` (or `source`) is `label`
//   variant  a variant-library pick (key + canonical id) a parish overlay
//            in the render's chain was built from (in-memory variantPicks)
//   overlay  a translation overlay in the render's chain, committed or
//            private root
// For `variant` and `overlay` the label says WHICH text is HTM's; the blocks
// that print it are then found by its strings, as stampLicensedFixed finds
// the pew book's (fixed blocks carry no source address).
//
// test/contracts/htm-granted-sources.test.js scans the repo for every
// HTM-labelled source and fails if one is not listed here (or in its
// test-side list of sources this ticket did not cover, each with a reason).
const HTM = 'Holy Transfiguration Monastery';
const GRANTED_SOURCES = [
  { grant: 'antiochian', credit: HTM, kind: 'label', label: 'htm-octoechos-sunday-beatitudes',
    where: 'variable-sources/octoechos.json (Sunday Beatitudes) and its copies in variable-sources/calendar/*.json' },
  { grant: 'antiochian', credit: HTM, kind: 'label', label: 'HTM-Boston',
    where: "server-lib/sources/liturgy-from-orthocal.js MENAION_HYMN_OVERRIDES['Synaxis of All Saints']" },
  { grant: 'antiochian', credit: HTM, kind: 'variant', key: 'pre-communion-prayer', id: 'htm',
    where: 'fixed-texts/variant-library/pre-communion-prayer.json' },
  { grant: 'antiochian', credit: HTM, kind: 'variant', key: 'blessed-is-the-man', id: 'htm-boston',
    where: 'fixed-texts/variant-library/blessed-is-the-man.json' },
  { grant: 'antiochian', credit: HTM, kind: 'overlay', id: 'htm-boston',
    where: 'fixed-texts/translations/htm-boston/' },
];

// The credit a stamped block carries for the notice's `sources`, kept off
// the JSON (Symbol key): a granted text's `provenance` is left as it was, so
// the provenance ratchet (scripts/provenance-sweep.js) reads what it read.
const CREDIT = Symbol.for('gladsomelight.attributionCredit');

// The book a private variable-source file belongs to, by its first path
// segment under variable-sources/ (GL-119). Unknown files say "service books".
const BOOK_NAMES = {
  octoechos: 'Octoechos', triodion: 'Triodion', pentecostarion: 'Pentecostarion',
  'pentecostarion-sunday-overrides': 'Pentecostarion', menaion: 'Menaion',
  'feast-canons': 'feast canons', 'festal-matins': 'festal Matins', prokeimena: 'prokeimena',
  // The propers tables propers.js reads per stack (GL-141).
  'great-feast-variants': 'feast propers', 'cocelebrated-overlays': 'feast propers',
  'daily-propers': 'Liturgy propers', 'liturgy-defaults': 'Liturgy propers',
  'general-menaion-propers': 'General Menaion', 'menaion-aposticha-verses': 'Menaion',
};

function layerProvenance(n, l) {
  if (l.book && n.bookPrefix) return `${n.bookPrefix} ${BOOK_NAMES[l.book] || 'service books'}`;
  return n.layerLabel || n.propersLabel;
}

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

/** Strings a jurisdiction overlay carries that are NOT the licensed book: its
 *  hierarch commemorations, rendered from the derivation template's defaults
 *  (GL-066; fixed-texts/translations/antiochian/liturgy-fixed.json). Their
 *  frames are the repo's own wording with the names put in, so crediting them
 *  to the pew book would be false. Once the private root carries the pew
 *  book's wording for these keys (GL-063), that wording differs from the
 *  derivation and is credited as usual. */
const derivedStringsCache = new Map();   // templates are committed files: static per process
function derivedStrings(serviceName, jurisdiction) {
  const key = `${serviceName}:${jurisdiction}`;
  if (derivedStringsCache.has(key)) return derivedStringsCache.get(key);
  const { deriveOverlayForService, hierarchInputs } = require('../derivations');
  const out = new Set();
  derivedStringsCache.set(key, out);
  // The derivation's output holds only strings and nested objects.
  const walk = (o) => (typeof o === 'string' ? out.add(o) : Object.values(o).forEach(walk));
  walk(deriveOverlayForService({ jurisdiction, service: serviceName, inputs: hierarchInputs(jurisdiction, {}) }));
  return out;
}

/** Stamps the blocks whose text a listed jurisdiction's fixed-text overlays
 *  introduced. `introducedStrings(serviceName, overlayId)` is diff.js's
 *  getOverlayIntroducedStrings (passed in: diff.js calls this module). Must
 *  run before any pass that rewrites text (you/your), like the overlay tag. */
function stampLicensedFixed(blocks, serviceName, translationId, introducedStrings) {
  if (!Array.isArray(blocks)) return;
  const hit = licensedOverlayOf(translationId);
  const strings = hit ? introducedStrings(serviceName, hit.id) : null;
  if (strings && strings.size) {
    const n = NOTICES[hit.jurisdiction];
    const derived = derivedStrings(serviceName, hit.jurisdiction);
    for (const b of blocks) {
      if (b && typeof b.text === 'string' && strings.has(b.text) && !derived.has(b.text) && !b.attribution) {
        b.attribution = hit.jurisdiction;
        b.provenance  = n.fixedLabel;
      }
    }
  }
  // The grant's texts on the OCA side (GL-123): after the pew book, which
  // keeps its own credit.
  stampGrantedFixed(blocks, translationId);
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

/** Stamps the blocks a private Menaion layer (GL-133) or a private
 *  variable-source node (GL-119) filled. Their address names the layer's
 *  jurisdiction; a block already credited (propers swapped over it) keeps
 *  that credit. Idempotent. */
function stampLayers(blocks) {
  if (!Array.isArray(blocks)) return;
  for (const b of blocks) {
    const l = b && !b.attribution ? layerOf(b.src) : null;
    const n = l && noticeFor(l.jurisdiction);
    if (!n) continue;
    b.attribution = l.jurisdiction;
    b.provenance  = layerProvenance(n, l);
  }
}

const LABELLED = new Map(GRANTED_SOURCES.filter(g => g.kind === 'label').map(g => [g.label, g]));

const labelAt = (node) => (node && typeof node === 'object' && !Array.isArray(node))
  ? [node._source, node.source].find(x => typeof x === 'string') : undefined;

/** The label governing a variable-source node: the nearest labelled node on
 *  its path, itself included (a node's tag governs the hymns beneath it, as
 *  translation-provenance.js reads it). The Sunday Beatitudes carry theirs on
 *  the set (`toneN.sunday.liturgy.beatitudes.source`), not on each hymn. */
function labelOfSrc(src) {
  if (!src || src.kind !== 'node' || !src.file || !Array.isArray(src.path)) return undefined;
  const { loadVariableSourceJSON } = require('../sources/variable-source-overlay');
  let node = loadVariableSourceJSON(src.file, null);
  let label = labelAt(node);
  for (const k of src.path) {
    node = node && typeof node === 'object' ? node[k] : undefined;
    if (node === undefined) break;
    label = labelAt(node) || label;
  }
  return label;
}

/** The granted source a variable block's label names, or null: the block's
 *  own `_source`/`source`, else the label governing its `src` node. */
function grantedLabelOf(b) {
  if (!b) return null;
  return LABELLED.get(b._source) || LABELLED.get(b.source) || LABELLED.get(labelOfSrc(b.src)) || null;
}

/** Stamps the variable blocks whose source label is a granted source
 *  (GRANTED_SOURCES kind 'label'). Runs when the notice is computed, so every
 *  route that prints it credits them. A block already credited keeps that
 *  credit. Idempotent. */
function stampGrantedLabels(blocks) {
  if (!Array.isArray(blocks)) return;
  for (const b of blocks) {
    if (!b || b.attribution) continue;
    const g = grantedLabelOf(b);
    if (!g) continue;
    b.attribution = g.grant;
    b[CREDIT] = g.credit;
  }
}

// ── Granted fixed text: the strings each labelled source prints ────────────
let _baseStrings = null;
/** Every string in every base fixed-text file: wording any service already
 *  has ("Alleluia", "Glory to the Father…") is nobody's licensed text. */
function baseStrings() {
  if (_baseStrings) return _baseStrings;
  const { fixedTextRegistry } = require('./registry');
  const { collectStringValues } = require('./diff');
  const out = new Set();
  for (const base of Object.values(fixedTextRegistry)) {
    for (const s of collectStringValues(base)) for (const p of piecesOf(s)) out.add(p);
  }
  if (Object.keys(fixedTextRegistry).length) _baseStrings = out;   // not before boot
  return out;
}

/** A string and its paragraphs: an assembler may print a multi-paragraph
 *  text one block per paragraph (the pre-Communion prayer,
 *  assemblers/liturgy-parts/communion.js). */
function piecesOf(s) {
  const parts = String(s).split(/\n\s*\n+/).map(x => x.trim()).filter(Boolean);
  return parts.length > 1 ? [s, ...parts] : [s];
}

const getDotted = (obj, dotted) => String(dotted).split('.')
  .reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
/** The text content of a value, for comparison: `_` keys (notes) dropped,
 *  keys sorted (the cascade merges into the base's key order). */
const textOf = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).filter(key => !key.startsWith('_')).sort().map(key => [key, x[key]]))
  : x));

const grantedFixedCache = new Map();   // translationId → { sig, map: text → granted source }

/** text → granted source, for the strings the render's translation prints
 *  from a granted variant pick or overlay: present in the merged cascade, not
 *  in any base file. Both registers: a route may run the you/your pass before
 *  or after the stamp. */
function grantedFixedStrings(translationId) {
  if (!translationId) return null;
  const { getInMemoryOverlay } = require('./in-memory');
  const chain = resolveExtendsChain(translationId);
  const sig = chain.map(id => `${id}@${(getInMemoryOverlay(id) || {}).updatedAt || 0}`).join('|');
  const hit = grantedFixedCache.get(translationId);
  if (hit && hit.sig === sig) return hit.map;

  const { fixedTextRegistry } = require('./registry');
  const { getOverlayFixed } = require('./cascade');
  const { collectStringValues } = require('./diff');
  const { loadOverlayData } = require('./manifest');
  const { loadPrivateOverlayData } = require('./private-root');
  const { loadVariantLibrary, resolveVariant } = require('../variants');
  const { applyYouYour } = require('../assemble/pronouns');
  const base = baseStrings();
  const map = new Map();
  const add = (strs, g) => {
    for (const s of [...strs].flatMap(piecesOf)) {
      if (base.has(s)) continue;
      if (!map.has(s)) map.set(s, g);
      const yy = applyYouYour(s);
      if (yy !== s && !map.has(yy)) map.set(yy, g);
    }
  };
  const inChain = new Set(chain);

  for (const g of GRANTED_SOURCES) {
    if (g.kind === 'overlay' && inChain.has(g.id)) {
      for (const service of Object.keys(fixedTextRegistry)) {
        const own = collectStringValues(loadOverlayData(g.id, service));
        const priv = loadPrivateOverlayData(g.id, service);
        if (priv && priv.data) collectStringValues(priv.data, own);
        if (!own.size) continue;
        const merged = collectStringValues(getOverlayFixed(service, translationId));
        add([...own].filter(s => merged.has(s)), g);
      }
    }
    if (g.kind === 'variant') {
      for (const id of chain) {
        const picks = (getInMemoryOverlay(id) || {}).variantPicks || [];
        if (!picks.some(p => p.key === g.key && p.id === g.id)) continue;
        const lib = loadVariantLibrary();
        const v = resolveVariant(lib, g.key, g.id);
        const t = lib[g.key] && lib[g.key].target;
        if (!v || !t || t.kind === 'menaion') continue;
        // In effect only if nothing above the pick replaced it.
        const live = getDotted(getOverlayFixed(t.service, translationId), t.path);
        if (textOf(live) !== textOf(v.value)) continue;
        add(collectStringValues(v.value), g);
      }
    }
  }
  grantedFixedCache.set(translationId, { sig, map });
  return map;
}

/** Stamps the blocks that print a granted variant pick's or overlay's text
 *  (GRANTED_SOURCES kinds 'variant' and 'overlay') for this translation.
 *  Called from tagBlocksWithOverlay (via stampLicensedFixed) and from
 *  applyServicePropers, the hook every service route runs (Vespers tags no
 *  overlay text). Idempotent. */
function stampGrantedFixed(blocks, translationId) {
  if (!Array.isArray(blocks) || !translationId) return;
  const map = grantedFixedStrings(translationId);
  if (!map || !map.size) return;
  for (const b of blocks) {
    if (!b || b.attribution || typeof b.text !== 'string') continue;
    const g = map.get(b.text);
    if (!g) continue;
    b.attribution = g.grant;
    b[CREDIT] = g.credit;
  }
}

/** The notices a render must print: one per listed jurisdiction whose text
 *  it carries, in first-appearance order, or null when it carries none.
 *  `sources` lists the credit of that jurisdiction's blocks: a granted
 *  text's credit, else the block's provenance (never 'OCA'). */
function attributionFor(blocks) {
  if (!Array.isArray(blocks)) return null;
  stampLayers(blocks);
  stampGrantedLabels(blocks);
  const by = new Map();
  for (const b of blocks) {
    const j = b && b.attribution;
    const n = noticeFor(j);
    if (!n) continue;
    if (!by.has(j)) by.set(j, { jurisdiction: j, notice: n.notice, sources: [] });
    const s = by.get(j).sources;
    const credit = b[CREDIT] || (grantedLabelOf(b) || {}).credit
      || (b.provenance !== 'OCA' ? b.provenance : null);
    if (credit && !s.includes(credit)) s.push(credit);
  }
  return by.size ? [...by.values()] : null;
}

/** `{ attribution }` to spread into a JSON response, or `{}`. */
function attributionField(blocks) {
  const a = attributionFor(blocks);
  return a ? { attribution: a } : {};
}

/** The footnote as static HTML, for the server-rendered sheet (format=html):
 *  one per document, after the service, never a section. The browser
 *  surfaces use renderer.js's twin; both print `notice` only, verbatim. */
function attributionHtml(attribution) {
  if (!attribution || !attribution.length) return '';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const seen = new Set();
  const list = attribution.filter(a => a && a.notice && !seen.has(a.jurisdiction) && seen.add(a.jurisdiction));
  if (!list.length) return '';
  return '<footer class="attribution-footnote">' + list.map(a =>
    `<p class="attribution-notice" data-jurisdiction="${esc(a.jurisdiction)}">${esc(a.notice)}</p>`).join('') + '</footer>';
}

module.exports = {
  NOTICES, GRANTED_SOURCES, noticeFor, licensedOverlayOf, attributedJurisdictionOf,
  stampLicensedFixed, stampPropers, stampLayers, stampGrantedLabels, stampGrantedFixed,
  attributionFor, attributionField, attributionHtml,
};
