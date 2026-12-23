'use strict';

/**
 * The committed allowlist of shared parts an ORDER FILE may name (GL-148,
 * projects/antiochian-liturgy/design/whole-order-services.md).
 *
 * An order file's block `{ part: '<name>', args? }` is rendered by the helper
 * listed here, from the fixed-text stem it names, merged for the request's
 * translation (getOverlayFixed(stem, translation)), so a jurisdiction's
 * committed overlay and its private fixed root both apply. A name not listed
 * here is an error: an order file cannot reach arbitrary code.
 *
 * Each entry:
 *   stem   the registered base fixed-text stem the helper reads
 *   keys   every path (an array of keys: some keys contain a dot, e.g.
 *          prayers['ourFather.doxology']) the helper prints text from. A part
 *          is the jurisdiction's own text only when its layers supply EVERY
 *          string under every one of these paths; otherwise its blocks are
 *          marked `stillOca` (server-lib/overlays/jurisdiction-order.js).
 *   build  (fixed, args) => ServiceBlock[]; the generic assembler renames each
 *          block's section to the order's and namespaces its id.
 *
 * Only helpers that take ALL their words from `keys` belong here. A helper
 * that composes or hard-codes English (the Vespers dismissal's proper line,
 * the Litany of Completion's bow) would print OCA text no layer can replace,
 * so it is left out until it reads that text from the stem.
 */

const { assembleOpening } = require('./vespers-parts/opening');
const { assembleGreatLitany, assembleLittleLitany, assembleAugmentedLitany } = require('./vespers-parts/litanies');

// The reader's opening prayers, as Vespers prints them after "Blessed is our
// God": Heavenly King … Our Father … Lord have mercy (12) … Glory/Now.
const readerPrayers = (f) => assembleOpening(f, true, {}).slice(2);

const PARTS = {
  blessedIsOurGod: {
    stem: 'vespers',
    keys: [['opening', 'exclamation'], ['opening', 'amen']],
    build: (f) => assembleOpening(f, true, { opening: { hoursPrecede: true } }),
  },
  trisagionPrayers: {
    stem: 'vespers',
    keys: [['prayers', 'heavenlyKing'], ['prayers', 'trisagion'], ['doxology', 'gloryNow'],
           ['prayers', 'mostHolyTrinity'], ['responses', 'lordHaveMercyThrice'],
           ['prayers', 'ourFather'], ['prayers', 'ourFather.doxology'], ['responses', 'lordHaveMercyTwelve']],
    build: readerPrayers,
  },
  ourFather: {
    stem: 'vespers',
    keys: [['prayers', 'ourFather'], ['prayers', 'ourFather.doxology']],
    build: (f) => readerPrayers(f).filter(b => b.id === 'our-father' || b.id === 'kingdom-doxology'),
  },
  greatLitany: {
    stem: 'vespers',
    keys: [['litanies', 'great'], ['hierarch-commemoration', 'greatLitany'], ['responses', 'amen']],
    build: (f) => assembleGreatLitany(f),
  },
  smallLitany: {
    stem: 'vespers',
    keys: [['litanies', 'little']],
    build: (f) => assembleLittleLitany(f),
  },
  augmentedLitany: {
    stem: 'vespers',
    keys: [['litanies', 'augmented'], ['hierarch-commemoration', 'augmentedLitany']],
    build: (f) => assembleAugmentedLitany(f),
  },
};

/** The allowlisted part of that name, or null. Own properties only, so
 *  'constructor' or '__proto__' is an unknown part, not an Object method. */
function orderPart(name) {
  return (typeof name === 'string' && Object.prototype.hasOwnProperty.call(PARTS, name)) ? PARTS[name] : null;
}

module.exports = { PARTS, orderPart };
