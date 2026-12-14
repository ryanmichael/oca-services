'use strict';

// GET /api/interest?church=<id>: a visitor chose a church we can't serve yet.
// Spec: features/church-list.md (INV-23).
//
// Count-only. Always 204: no body, no cookie, nothing stored (production DB
// writes don't survive a deploy). When <id> is a Coming church it writes ONE
// log line, `[interest] church=<id>`, and the id in that line is the one from
// our own list, never the value we were sent. Anything else logs nothing, so a
// hostile value never reaches a log. The request logger records the path only.
//
// Any method is answered the same way: navigator.sendBeacon() sends a POST, and
// its body (if any) is drained and ignored.

const { findComingChurch } = require('../overlays/churches');

function handle(req, res) {
  let church = null;
  try {
    church = new URL(req.url || '/', 'http://x').searchParams.get('church');
  } catch (_) { /* unparseable: treated as no church */ }

  const coming = findComingChurch(church);
  if (coming) console.log(`[interest] church=${coming.id}`);

  if (typeof req.resume === 'function') req.resume();
  res.writeHead(204, { 'Cache-Control': 'no-store' });
  res.end();
}

module.exports = handle;
