'use strict';

// The register (Thee/Thy `tt` or You/Your `yy`) a service route renders in.
//
// An explicit `?pronoun=` wins (the visitor chose one in Settings → Texts).
// Without one, the chosen parish's `defaultPronoun` rubric decides, through
// its extends chain; with neither, `tt`. Every route that renders a service
// calls this. Until 2026-12-13, 15 routes read `q.pronoun` inline and fell
// back to 'tt', so a You/Your parish got Thee/Thy at a Panikhida or a
// Baptism once the client stopped sending pronoun= (texts-picker INV-20).
// Contract: test/contracts/route-pronoun.test.js.

const { resolveTranslation } = require('./provenance');
const { getOverlayRubrics } = require('./rubrics');
const { resolvePronoun } = require('../assemble/pronouns');

function routePronoun(q) {
  return resolvePronoun(q, getOverlayRubrics(resolveTranslation(q || {})));
}

module.exports = { routePronoun };
