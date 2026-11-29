'use strict';

// GET /booklet — the standalone booklet page.
//
// The booklet is a different document from the app: its own page box, its own
// fonts, its own idea of layout. Rendering it inside the app meant fighting the
// shell (height:100%/overflow:hidden clipping print to one page; a panel
// transform capturing fixed children; an abspos measure node escaping its
// clip). Serving it as its own page removes the whole class of collision, and
// it is a normal navigation, so phones do not block it the way they block the
// popup this replaces.

const path = require('path');
const { serveHtmlWithShareMeta } = require('../_shared/serve-static');

const ROOT = path.resolve(__dirname, '..', '..');

// Booklet links carry the service name and date line as `title` / `sub`
// (see printBooklet in public/scripts/app.js); previews reuse them.
function bookletShareInfo(req) {
  const q = new URLSearchParams(String(req.url || '').split('?')[1] || '');
  const clip = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const title = clip(q.get('title'), 90);
  const sub   = clip(q.get('sub'), 160);
  return {
    title: title ? `${title} · Booklet` : 'Service Booklet',
    description: sub || 'A printable booklet of the service text.',
    pathAndQuery: req.url || '/booklet',
  };
}

function handle(req, res) {
  serveHtmlWithShareMeta(res, path.join(ROOT, 'public', 'booklet.html'), req, bookletShareInfo(req));
}

module.exports = handle;
