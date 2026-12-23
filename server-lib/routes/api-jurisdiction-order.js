'use strict';

/**
 * GET /api/order/<key>  (GL-148)
 *
 * ONE handler for every `order: true` entry of the service catalog: a service
 * our build does not have, rendered from the jurisdiction's private ORDER
 * FILE by the generic order assembler (assemblers/order.js; files and
 * statuses: server-lib/overlays/jurisdiction-order.js; design:
 * projects/antiochian-liturgy/design/whole-order-services.md).
 *
 * Query: date=YYYY-MM-DD (optional: without it only a default.json answers),
 *        translation=<id>, pronoun=tt|yy, format=html — as on every route.
 *
 * The hook chain is the usual one, minus the propers swap (the order file
 * already is the jurisdiction's text):
 *   1. assemble;
 *   2. tagBlocksWithOverlay, per part, against the part's own fixed stem (a
 *      psalm a jurisdiction layer supplies is credited here: its block joins
 *      verses, so no single overlay string matches it);
 *   3. stamp the inline blocks for attribution (stampPropers);
 *   4. the you/your pass;
 *   5. attributionField.
 *
 * Unservable → 404 { status }: no-file, not-public, still-oca (a store file
 * with a part no Antiochian layer supplies, listed in `stillOca`), no-store,
 * unreadable, invalid, or other-jurisdiction (the entry's `jurisdictions`
 * exclude the translation's). A local (dev) file with still-OCA parts renders
 * them flagged (`stillOca: true`) and lists them in `jurisdictionOrder`.
 */

const { SERVICE_CATALOG, jurisdictionFor, servesJurisdiction } = require('../search/service-catalog');
const { resolveOrder } = require('../overlays/jurisdiction-order');
const { assembleOrder } = require('../../assemblers/order');
const { stampPropers, noticeFor, attributionField } = require('../overlays/attribution');
const { routePronoun } = require('../overlays/route-pronoun');
const { getPsalter } = require('../../oca-psalter');

const ORDER_PREFIX  = '/api/order/';
const ORDER_PATH_RE = /^\/api\/order\/([A-Za-z][A-Za-z0-9-]*)$/;   // the dispatcher's test

const ORDER_ENTRIES = new Map(SERVICE_CATALOG.filter(s => s.order).map(s => [s.key, s]));

function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

/**
 * Step 2: credit the parts and psalms. A part's blocks are tagged against its
 * own stem (`tag` is tagBlocksWithOverlay: the overlay mark, and the pew
 * book's credit for a string the jurisdiction's overlay introduced). A psalm
 * a jurisdiction layer supplies (not `stillOca`) is credited to its Psalter
 * here, since its block joins verses and no single overlay string matches it.
 * A jurisdiction with no licence notice credits no psalm.
 */
function creditParts(groups, jurisdiction, translation, tag) {
  const n = noticeFor(jurisdiction);
  for (const g of groups.filter(x => x.kind === 'part')) tag(g.blocks, g.stem, translation);
  const psalms = n ? groups.filter(x => x.kind === 'psalm').flatMap(x => x.blocks) : [];
  for (const b of psalms.filter(x => !x.stillOca)) {
    b.attribution = jurisdiction;
    b.provenance  = `${n.bookPrefix} Psalter`;
  }
}

function handle(req, res, ctx) {
  const {
    parseQuery, formatDate, getOverlayFixed, tagBlocksWithOverlay, resolveTranslation,
    applyYouYour, renderServiceHTML,
  } = ctx;

  res.setHeader('Access-Control-Allow-Origin', '*');
  const entry = ORDER_ENTRIES.get(req.url.split('?')[0].slice(ORDER_PREFIX.length));
  if (!entry) return send(res, 404, { error: 'No such order service.' });

  const q           = parseQuery(req.url);
  const date        = q.date ? String(q.date).trim() : null;
  const pronoun     = routePronoun(q);
  const html        = /^\s*html\s*$/i.test(q.format);
  const translation = resolveTranslation(q);
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return send(res, 400, { error: 'Invalid date parameter.' });

  const jurisdiction = jurisdictionFor(translation);
  const base = { serviceType: entry.key, date, jurisdiction };
  if (!servesJurisdiction(entry, { jurisdiction })) return send(res, 404, { ...base, status: 'other-jurisdiction' });
  const found = resolveOrder(jurisdiction, entry.key, date, translation);
  if (!found.servable) {
    return send(res, 404, { ...base, status: found.status, ...(found.stillOca ? { stillOca: found.stillOca } : {}) });
  }

  // 1. Assemble.
  const { blocks, groups, stillOca } = assembleOrder(found.order, {
    fixedFor: (stem) => getOverlayFixed(stem, translation),
    psalter:  getPsalter(translation),
    supplies: found.supplies,
    jurisdiction,
  });
  // 2. The overlay tag and the fixed texts' credit.
  creditParts(groups, jurisdiction, translation, tagBlocksWithOverlay);
  // 3. The file's own blocks, credited to its document.
  stampPropers(blocks, jurisdiction);
  // 4. The register. Every block has a text (assemblers/order.js).
  if (pronoun === 'yy') {
    for (const b of blocks) {
      b.text = applyYouYour(b.text);
      if (b.label) b.label = applyYouYour(b.label);
    }
  }

  const name = found.order.title || entry.name;
  if (html) {
    renderServiceHTML(res, blocks, name, date ? formatDate(date) : '', pronoun);
    return;
  }
  // 5. The notice.
  send(res, 200, {
    date,
    serviceType:  entry.key,
    serviceName:  name,
    translation,
    jurisdictionOrder: { jurisdiction, status: found.status, file: found.name,
                         source: found.order._source || null, stillOca },
    ...attributionField(blocks),
    blocks,
  });
}

module.exports = handle;
module.exports.ORDER_PATH_RE = ORDER_PATH_RE;
module.exports.creditParts = creditParts;
