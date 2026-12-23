'use strict';

/**
 * The generic order assembler (GL-148): renders a service we do not build
 * from an ORDER FILE, a jurisdiction's own ordered list of sections
 * (projects/antiochian-liturgy/design/whole-order-services.md).
 *
 *   { _source, jurisdiction, service, date | null, title,
 *     sections: [ { name, blocks: [ … ] }, … ] }      ← an ORDERED array
 *
 * A block is one of three things:
 *   inline            the ServiceBlock shape ({ id?, type, speaker, text, … }),
 *                     the jurisdiction's own text; tagged `source`
 *                     '<jurisdiction>-propers' and the file's `_source` (an
 *                     entry's own `_source` wins), so attribution.js
 *                     stampPropers credits it exactly as it credits a
 *                     propers file's blocks
 *   { part, args? }   a shared part from the committed allowlist
 *                     (assemblers/order-parts.js), rendered from its fixed
 *                     stem as merged for the translation
 *   { psalm: N }      the Psalter, as merged for the translation
 *
 * Every block takes its order section's name. Ids are namespaced by position
 * (`o<section>-<block>-…`, 1-based) so a part used twice cannot collide; an
 * inline block keeps the id it names. A duplicate id, an unknown part, a bad
 * psalm number or a malformed section is an OrderError. Messages name
 * positions and part names only, never a text.
 *
 * ONE TRANSLATION. A part or psalm whose words the jurisdiction's layers do
 * not supply (`supplies(stem, path)`, jurisdiction-order.js) is OCA text: its
 * blocks carry `stillOca: true` and the result lists it in `stillOca`. The
 * route refuses to serve a store file that has any (status `still-oca`); a
 * local (dev) render shows them flagged.
 */

const { orderPart } = require('./order-parts');
const { psalmBody } = require('../oca-psalter');

class OrderError extends Error {
  constructor(msg) { super(msg); this.code = 'invalid-order'; }
}

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/** What a block of the file is: { kind: 'part' | 'psalm' | 'inline', … }.
 *  Throws OrderError on a malformed block. `at` names its position. */
function classify(e, at) {
  if (!isObj(e)) throw new OrderError(`${at}: a block must be an object`);
  const hasPart = 'part' in e, hasPsalm = 'psalm' in e;
  if (hasPart && hasPsalm) throw new OrderError(`${at}: a block is a part OR a psalm, not both`);
  if (hasPart) {
    const part = orderPart(e.part);
    if (!part) throw new OrderError(`${at}: unknown part ${JSON.stringify(String(e.part).slice(0, 40))}`);
    if ('args' in e && !isObj(e.args)) throw new OrderError(`${at}: a part's args must be an object`);
    return { kind: 'part', name: e.part, part };
  }
  if (hasPsalm) {
    if (!Number.isInteger(e.psalm) || e.psalm < 1 || e.psalm > 151) {
      throw new OrderError(`${at}: psalm must be a number from 1 to 151`);
    }
    return { kind: 'psalm', n: e.psalm };
  }
  if (typeof e.text !== 'string' || typeof e.type !== 'string') {
    throw new OrderError(`${at}: an inline block needs a string type and text`);
  }
  return { kind: 'inline' };
}

/** Walks the file's sections, validating each; calls fn(section, si, entry, bi, what). */
function walk(order, fn) {
  if (!isObj(order) || !Array.isArray(order.sections) || !order.sections.length) {
    throw new OrderError('an order file needs a non-empty `sections` array');
  }
  order.sections.forEach((sec, si) => {
    const at = `section ${si + 1}`;
    if (!isObj(sec) || typeof sec.name !== 'string' || !sec.name.trim() || !Array.isArray(sec.blocks)) {
      throw new OrderError(`${at}: a section needs a name and a blocks array`);
    }
    sec.blocks.forEach((e, bi) => fn(sec, si, e, bi, classify(e, `${at}, block ${bi + 1}`)));
  });
}

/** Is this part or psalm OCA text, i.e. not supplied by the jurisdiction's
 *  layers? */
function isStillOca(what, supplies) {
  if (what.kind === 'part') return !what.part.keys.every(k => supplies(what.part.stem, k));
  return what.kind === 'psalm' && !supplies('psalter', [String(what.n)]);
}

const gapOf = (section, what) => (what.kind === 'part' ? { section, part: what.name } : { section, psalm: what.n });

/** The parts and psalms the jurisdiction's layers do not supply, without
 *  rendering anything: [{ section, part } | { section, psalm }]. The day list
 *  asks this for every date (service-catalog.js isServed), so it must stay
 *  cheap. Throws OrderError like assembleOrder. */
function orderGaps(order, supplies) {
  const gaps = [];
  walk(order, (sec, si, e, bi, what) => {
    if (isStillOca(what, supplies)) gaps.push(gapOf(sec.name, what));
  });
  return gaps;
}

/**
 * Renders an order file.
 *   opts.fixedFor(stem)  the fixed texts for a stem, merged for the translation
 *   opts.psalter         the Psalter, merged for the translation
 *   opts.supplies(stem, path)  does a jurisdiction layer supply that text?
 *   opts.jurisdiction    whose file this is (tags the inline blocks)
 * Returns { blocks, groups, stillOca }:
 *   groups    [{ kind: 'part' | 'psalm', stem, blocks }] — the route tags
 *             each part's blocks against its own stem (tagBlocksWithOverlay)
 *   stillOca  the parts and psalms marked stillOca, in service order (= orderGaps())
 */
function assembleOrder(order, { fixedFor, psalter, supplies, jurisdiction }) {
  const blocks = [];
  const groups = [];
  const stillOca = [];
  walk(order, (sec, si, e, bi, what) => {
    const prefix = `o${si + 1}-${bi + 1}`;
    const section = sec.name;
    if (what.kind === 'inline') {
      blocks.push({ ...e, id: e.id || prefix, section, source: `${jurisdiction}-propers`,
                    _source: e._source || order._source || null });
      return;
    }
    const oca = isStillOca(what, supplies);
    if (oca) stillOca.push(gapOf(section, what));
    let out;
    if (what.kind === 'part') {
      const fixed = fixedFor(what.part.stem);
      if (!fixed) throw new OrderError(`${section}: no fixed texts for stem '${what.part.stem}'`);
      out = what.part.build(fixed, { ...e.args }).map(b => ({ ...b, id: `${prefix}-${b.id}`, section }));
    } else {
      const ps = psalter && psalter[String(what.n)];
      if (!ps || !Array.isArray(ps.verses)) throw new OrderError(`${section}: psalm ${what.n} is not in the Psalter`);
      out = [{ id: `${prefix}-ps${what.n}`, section, type: 'prayer', speaker: 'reader',
               label: `Psalm ${what.n}`, text: psalmBody(ps).join('\n') }];
    }
    if (oca) out.forEach(b => { b.stillOca = true; });
    groups.push({ kind: what.kind, stem: what.kind === 'part' ? what.part.stem : 'psalter', blocks: out });
    blocks.push(...out);
  });
  const seen = new Set();
  for (const b of blocks) {
    if (seen.has(b.id)) throw new OrderError(`duplicate block id ${JSON.stringify(String(b.id).slice(0, 60))}`);
    seen.add(b.id);
  }
  return { blocks, groups, stillOca };
}

module.exports = { assembleOrder, orderGaps, OrderError };
