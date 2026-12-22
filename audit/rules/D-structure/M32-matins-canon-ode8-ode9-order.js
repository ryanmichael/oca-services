'use strict';

// Two canon positions every Matins check passed while they were wrong, both
// caught by the Tyler choir packet 2026-12-17 (Nativity Matins p17-19):
//
//  1. "We praise, bless, and worship the Lord…" is sung after the Eighth Ode,
//     before its katavasia, at EVERY Matins with a canon (OCA Office of Daily
//     Matins p. 11; fixed-texts/matins-fixed.json ode8Transition). The text was
//     held in the fixed texts and never emitted, on all 264 days a year that
//     sing a canon.
//  2. On a great feast with its own Ode 9 megalynarion, the megalynarion is the
//     refrain sung BEFORE the irmos ("Repeat Megalynarion and Irmos", Raphaela
//     Dec 25). It trailed the katavasia, so Ode 9 opened on the irmos alone.
//
// Asserted by position on the assembled blocks. The katavasiae-only Orthros
// (rubrics.matins.canonKatavasiaeOnly) emits no irmoi or troparia, so (1) does
// not fire there. Added 2026-12-22.

const id = (b) => String(b?.id || '').replace(/^mt-/, '');

module.exports = {
  id:             'M32-matins-canon-ode8-ode9-order',
  family:         'structure',
  severity:       'high',
  description:    '"We praise, bless" must follow Ode 8\'s last irmos/troparion (before its katavasia); a great feast\'s Ode 9 megalynarion must open Ode 9, before the irmos. Both missed until the Tyler packet 2026-12-17 (Nativity Matins).',
  needsAssembled: true,
  appliesTo: (ctx) => ctx.service === 'matins',
  check: (ctx) => {
    const bs = ctx.assembled?.blocks || [];
    const issues = [];

    let lastOde8 = -1;
    bs.forEach((b, i) => { if (/^canon-ode8-(irmos|trop|ref)/.test(id(b))) lastOde8 = i; });
    if (lastOde8 !== -1) {
      const next = bs[lastOde8 + 1];
      if (id(next) !== 'canon-ode8-we-praise') {
        issues.push({
          message: `Canon: "We praise, bless, and worship the Lord" does not follow Ode 8 ` +
                   `(next block after the ode is ${id(next) || 'nothing'}).`,
          hint: 'assemblers/matins.js canon loop emits canon-ode8-we-praise from matinsFixed.ode8Transition before the katavasia.',
        });
      }
    }

    const ode9 = bs.map((b, i) => [id(b), i]).filter(([x]) => /^canon-ode9-/.test(x));
    const megaAt = ode9.findIndex(([x]) => x === 'canon-ode9-mega');
    if (megaAt > 0) {
      issues.push({
        message: `Canon: the Ode 9 megalynarion is emitted after ${ode9[0][0]}; on a great ` +
                 `feast it opens the ode, before the irmos.`,
        hint: 'assemblers/matins.js emits canon-ode9-mega first when odeData.megalynarion is set.',
      });
    }
    return issues;
  },
};
