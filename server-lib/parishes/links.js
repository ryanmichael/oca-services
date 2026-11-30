'use strict';

// Parish links: gladsomelight.org/p/<slug> opens the app with that parish
// chosen. A parish hands this out in its bulletin or website, so the link
// does the choosing and the first-visit "Where do you worship?" prompt never
// appears. See features/parish-switcher.md.
//
// <slug> is either the parish id (st-john-damascus-tyler) or a short name
// listed below. Short names are permanent once printed in a bulletin: never
// reassign one to a different parish.

const qrcode = require('qrcode-generator');
const { getTranslationManifests } = require('../overlays/manifest');

// The address a parish hands out, whatever host served the request: a
// bulletin printed from staging or localhost must still point at production.
const CANONICAL_ORIGIN = 'https://gladsomelight.org';

const SHORT_LINKS = Object.freeze({
  tyler: 'st-john-damascus-tyler',
});

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,49}$/;

/** Returns the parish id a /p/<slug> link names, or null when it names no
 *  listed parish. `parishes` is injectable for tests. */
function resolveParishLink(slug, parishes = listedParishIds()) {
  const s = String(slug || '').toLowerCase();
  if (!SLUG_RE.test(s)) return null;
  const id = Object.prototype.hasOwnProperty.call(SHORT_LINKS, s) ? SHORT_LINKS[s] : s;
  return parishes.includes(id) ? id : null;
}

/** The link to hand out for a parish: its short name when it has one
 *  ("/p/tyler"), else its id. Used for og:url and the admin page. */
function parishLinkPath(id) {
  const short = Object.keys(SHORT_LINKS).find(k => SHORT_LINKS[k] === id);
  return `/p/${short || id}`;
}

/** The full link to hand out: https://gladsomelight.org/p/tyler. */
function parishUrl(id) {
  return CANONICAL_ORIGIN + parishLinkPath(id);
}

/** A QR code for a parish's link, for bulletins and posters. Black on white
 *  with the standard four-module quiet zone, so phones read it off paper;
 *  error correction M survives a smudge or a fold. */
function parishQr(id, format) {
  const qr = qrcode(0, 'M');
  qr.addData(parishUrl(id));
  qr.make();
  if (format === 'gif') {
    const dataUrl = qr.createDataURL(12, 4);    // ~444px: about 1.5in at 300dpi
    return Buffer.from(dataUrl.split(',')[1], 'base64');
  }
  return Buffer.from(qr.createSvgTag({
    cellSize: 8, margin: 4, scalable: true,
    title: `Gladsome Light: ${parishUrl(id)}`,
  }), 'utf8');
}

function listedParishIds() {
  return getTranslationManifests()
    .filter(t => t.kind === 'parish' && t.listed !== false)
    .map(t => t.id);
}

/** GET /p/<slug> → 302 to /?parish=<id>; an unknown slug lands on the home
 *  page (where a first visit gets the parish prompt) rather than a 404. */
function handleParishLink(req, res, pathname) {
  // /p/<slug>/qr.svg and /p/<slug>/qr.gif: the link as a QR code.
  const qrMatch = /^\/p\/([^/]+)\/qr\.(svg|gif)$/.exec(pathname);
  if (qrMatch) {
    const qid = resolveParishLink(decodeURIComponent(qrMatch[1]));
    if (!qid) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('No such parish.'); return; }
    const fmt = qrMatch[2];
    const body = parishQr(qid, fmt);
    const short = parishLinkPath(qid).slice(3);
    res.writeHead(200, {
      'Content-Type': fmt === 'gif' ? 'image/gif' : 'image/svg+xml',
      'Content-Disposition': `inline; filename="gladsome-light-${short}-qr.${fmt}"`,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
    return;
  }
  const slug = pathname.replace(/^\/p\//, '').replace(/\/+$/, '');
  const id = resolveParishLink(decodeURIComponent(slug));
  const location = id ? `/?parish=${encodeURIComponent(id)}` : '/';
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

module.exports = {
  CANONICAL_ORIGIN, SHORT_LINKS,
  resolveParishLink, handleParishLink, parishLinkPath, parishUrl, parishQr,
};
