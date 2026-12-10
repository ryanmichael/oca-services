# Feature: Troparia "Glory" before "Now and ever"

**Status:** shipped (this commit)
**Contract test:** `test/contracts/troparia-glory-before-now.test.js`
**Sibling:** `features/aposticha-glory-before-now.md` (same defect, Aposticha, fixed 2026-12-02)

## Purpose

At Vespers, when only one troparion is sung before the Theotokion (or before the
Feast's troparion in a forefeast/afterfeast), nothing is sung at the Glory, so
"Glory to the Father… now and ever…" is said as one verse.

The Daily-Vespers branch of `server-lib/assemble/for-date.js` builds that shape
(saint at order 1, then a `position: 'now'` slot) and its comment describes
`[troparion] → [Glory now and ever] → [Theotokion]`, but the Now slot never set
`combinesGloryNow`, so `assemblers/common-parts/troparia.js` printed "Now and
ever" alone. That was 229 of 365 evenings (2026-12..2027-11): every weekday
Daily Vespers, the forefeast/afterfeast weekday evenings, Bright Week and the
Soul Saturday eve. Caught in church at Tyler on 2026-12-09.

## Behavior

The rule lives in the renderer, so every caller (Vespers, Presanctified, and
Matins when it passes a `troparia` slot spec) gets it:

| Troparia stack | Printed before the Now hymn |
|---|---|
| no Glory label emitted earlier | `trop-now-label` = "Glory to the Father… now and ever…" |
| Glory label + hymn emitted | `trop-now-label` = "Now and ever…" alone |
| Now slot carries `combinesGloryNow` | "Glory to the Father… now and ever…" (unchanged) |

A structured Glory slot that resolves to no hymn is skipped without a label, as
before, so the Now that follows is combined. Unlike the Aposticha (which keeps a
bare "Glory…" to expose the data gap), the Troparia never printed a bare Glory,
and "Now and ever" alone is never what is sung.

## Not covered

- `assemblers/matins.js`'s own `spec.troparion` path (troparion, Glory,
  troparion, Now, troparion) is hard-coded and unchanged.
- Bright Week and the Soul Saturday eve now say the Glory, but their troparia
  themselves may not match the OCA order; not reviewed here.
