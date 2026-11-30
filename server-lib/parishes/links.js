'use strict';

// Parish links: gladsomelight.org/p/<slug> opens the app with that parish
// chosen. A parish hands this out in its bulletin or website, so the link
// does the choosing and the first-visit "Where do you worship?" prompt never
// appears. See features/parish-switcher.md.
//
// <slug> is either the parish id (st-john-damascus-tyler) or a short name
// listed below. Short names are permanent once printed in a bulletin: never
// reassign one to a different parish.

const { getTranslationManifests } = require('../overlays/manifest');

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

function listedParishIds() {
  return getTranslationManifests()
    .filter(t => t.kind === 'parish' && t.listed !== false)
    .map(t => t.id);
}

/** GET /p/<slug> → 302 to /?parish=<id>; an unknown slug lands on the home
 *  page (where a first visit gets the parish prompt) rather than a 404. */
function handleParishLink(req, res, pathname) {
  const slug = pathname.replace(/^\/p\//, '').replace(/\/+$/, '');
  const id = resolveParishLink(decodeURIComponent(slug));
  const location = id ? `/?parish=${encodeURIComponent(id)}` : '/';
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

module.exports = { SHORT_LINKS, resolveParishLink, handleParishLink, parishLinkPath };
