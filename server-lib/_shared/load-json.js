'use strict';

const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const VS_PREFIX = 'variable-sources/';

/**
 * Parse a repo JSON file. A file under variable-sources/ comes back with every
 * node stamped with its source address (GL-134, server-lib/sources/
 * src-address.js): metadata under a Symbol key, invisible to JSON.stringify.
 */
function loadJSON(relPath) {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
  const rel = relPath.replace(/\\/g, '/');
  if (rel.startsWith(VS_PREFIX)) {
    require('../sources/src-address').stampNodes(data, rel.slice(VS_PREFIX.length));
  }
  return data;
}

module.exports = { loadJSON };
