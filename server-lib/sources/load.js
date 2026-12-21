'use strict';

const fs   = require('fs');
const path = require('path');

const { loadJSON }      = require('../_shared/load-json');

const ROOT = path.resolve(__dirname, '..', '..');

function loadSources() {
  const octoechos  = loadJSON('variable-sources/octoechos.json');
  const prokeimena = loadJSON('variable-sources/prokeimena.json');

  // Variable-source Octoechos overlays, keyed by stack id. Cascaded per-request
  // onto the base by resolveOctoechos() when a parish selects that stack.
  //
  // DISCOVERED, not enumerated. This was a hardcoded `['myrrhbearers']` until
  // 2026-11-02, which meant the cascade existed but only one overlay could ever
  // reach it: dropping in a new `octoechos-<id>.json` registered nothing and
  // failed silently, with the parish still getting the shared base text. The
  // Sunday Beatitudes are the case that exposed it — all eight tones are HTM
  // (`source: "htm-octoechos-sunday-beatitudes"`) and no stack could select
  // anything else.
  const octoechosOverlays = {};
  const vsDir = path.join(ROOT, 'variable-sources');
  if (fs.existsSync(vsDir)) {
    for (const file of fs.readdirSync(vsDir)) {
      const m = /^octoechos-(.+)\.json$/.exec(file);
      if (m) octoechosOverlays[m[1]] = loadJSON(`variable-sources/${file}`);
    }
  }

  // Load all available menaion files
  const menaion = {};
  const menaionDir = path.join(ROOT, 'variable-sources', 'menaion');
  if (fs.existsSync(menaionDir)) {
    for (const file of fs.readdirSync(menaionDir).filter(f => f.endsWith('.json'))) {
      const key  = file.replace('.json', '');         // e.g. "march-07"
      const data = loadJSON(`variable-sources/menaion/${file}`);
      menaion[key] = data.vespers || data;
    }
  }

  // Load all available triodion files, keyed by each file's "key" field.
  // e.g. lent-soul-saturday-2.json has key "lent.soulSaturday2"
  //   → triodion.lent.soulSaturday2 = raw.vespers
  // (triodion-overlay.js: the same build, per stack, for resolveTriodion.)
  const { assembleTriodion } = require('./triodion-overlay');
  const triodion = assembleTriodion(file => loadJSON(`variable-sources/triodion/${file}`));

  // 'db' source is populated in Step 2; include empty object now so the
  // assembler doesn't warn on unresolved db: references in generated entries.
  // Load eothinon cycle data
  const eothinonPath = path.join(ROOT, 'variable-sources', 'eothinon.json');
  const eothinon = fs.existsSync(eothinonPath) ? loadJSON('variable-sources/eothinon.json') : {};

  return { octoechos, octoechosOverlays, prokeimena, menaion, triodion, eothinon, db: {} };
}

module.exports = { loadSources };
