'use strict';

// Per-request Evening Prokeimenon selection.
//
// `sources.prokeimena` is a boot singleton read from
// `variable-sources/prokeimena.json`, so before this module every translation
// and parish got the same evening prokeimena, whatever its stack said. The
// generic variable-source cascade (variable-source-overlay.js) was built for
// exactly this, but the prokeimenon read site was never moved onto it — the
// gap recorded in `project_overlay_variable_sources_gap`.
//
// Overlays live at `variable-sources/translations/<stackId>/prokeimena.json`,
// are sparse, and cascade parents-first along the stack's extends chain — the
// same rules as every other variable-source overlay. First one authored:
// `dmitri-royster` (Abp Dmitri's Priest's Service Book), which Tyler inherits.
//
// CAUTION: `verses` is an array, and the merge replaces arrays wholesale. An
// overlay that names `verses` must restate EVERY verse the base sings.

const { loadVariableSourceJSON } = require('./variable-source-overlay');

const REL = 'prokeimena.json';

/**
 * @param {object} sources  boot sources ({ prokeimena, ... })
 * @param {string|null} stack  active translation / parish stack id
 * @returns the boot prokeimena when no stack is selected, otherwise the base
 *          with that stack's overlay chain merged on.
 */
function resolveProkeimena(sources, stack) {
  if (!stack) return sources.prokeimena;
  return loadVariableSourceJSON(REL, stack) || sources.prokeimena;
}

module.exports = { resolveProkeimena };
