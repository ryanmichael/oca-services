'use strict';

const { attributionField } = require('../overlays/attribution');

const { routePronoun } = require('../overlays/route-pronoun');

/**
 * GET /api/baptism
 *
 * Holy Baptism and Chrismation. Not calendar-bound: `date` is optional and
 * only used for the heading. Spec: features/baptism.md. Query:
 *
 * Generic by design — no names: the prayers read "Thy servants, N." and each
 * formula said over one person prints once with "N." and "he (she)".
 *   age=child|adult     who answers the questions and says the Creed
 *                       (child → the Sponsor; adult → the candidate); default child
 *   tonsure=0           omit the Ablution and Tonsure after the Gospel
 *   churching=1         add the Churching before the dismissal (child only)
 *   pronoun=tt|yy, translation=<id>, format=html — as on every other route
 */
function handle(req, res, ctx) {
  const url = req.url || '/';
  const {
    baptismFixed, parseQuery, formatDate,
    getOverlayFixed, tagBlocksWithOverlay, resolveTranslation,
    assembleBaptism, applyYouYour, renderServiceHTML,
  } = ctx;

  const q        = parseQuery(url);
  const date     = (q.date || '').trim();
  const pronoun  = routePronoun(q);
  const format   = (q.format || '').trim().toLowerCase();
  const age      = q.age === 'adult' ? 'adult' : 'child';
  const tonsure  = !(q.tonsure === '0' || q.tonsure === 'false');
  const churching = age === 'child' && (q.churching === '1' || q.churching === 'true');
  const translation = resolveTranslation(q);

  res.setHeader('Access-Control-Allow-Origin', '*');

  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid date parameter.' }));
    return;
  }

  const fixed = getOverlayFixed('baptism', translation) || baptismFixed;

  let blocks;
  try {
    blocks = assembleBaptism(fixed, { age, tonsure, churching });
  } catch (err) {
    console.error('assembleBaptism error:', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message }));
    return;
  }

  tagBlocksWithOverlay(blocks, 'baptism', translation);

  if (pronoun === 'yy') {
    for (const b of blocks) {
      if (b.text)  b.text  = applyYouYour(b.text);
      if (b.label) b.label = applyYouYour(b.label);
    }
  }

  const forWhom  = 'With the reception of catechumens';
  const subtitle = [date ? formatDate(date) : '', forWhom].join(date ? ' · ' : '');

  if (format === 'html') {
    renderServiceHTML(res, blocks, 'Holy Baptism and Chrismation', subtitle, pronoun);
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    date: date || null,
    serviceType:     'baptism',
    serviceName:     'Holy Baptism and Chrismation',
    liturgicalLabel: forWhom,
    age, tonsure, churching,
    translation: translation || null,
    ...attributionField(blocks),
    blocks,
  }));
}

module.exports = handle;
