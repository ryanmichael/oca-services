# Feature: Aposticha "Glory" before "Now and ever"

**Status:** shipped (this commit)
**Contract test:** `test/contracts/aposticha-glory-before-now.test.js`

## Purpose

When the saint has no Aposticha doxastichon, the reader still says "Glory to the
Father…" and runs straight on into "now and ever…", and the Theotokion follows.
Connie's Daily Vespers sheets print the rule: *"Glory… ‹Insert 'Glory' verse, if
it exists, or else continue with 'now and ever'›"*.

The weekday generator (`calendar/generators/ordinary-time.js`) ships the
Aposticha with `glory: null` for the server to fill from the Menaion, plus a
`now` Theotokion. On evenings with no doxastichon nothing fills it, and
`assemblers/vespers-parts/aposticha.js` printed "Now and ever" alone. That was
82 weekday evenings in 2026-12..2027-11. It was caught in church at Tyler on
2026-12-02: the choir sang "Glory to the Father…" over a page that said "Now and ever".

## Behavior

| Aposticha spec | Printed before the Theotokion |
|---|---|
| no `glory` slot | `apost-now-label` = "Glory to the Father… now and ever…" |
| `glory` slot with a hymn | `apost-glory-label` "Glory…", the hymn, then `apost-now-label` "Now and ever…" |
| `glory.combinesGloryNow` | `apost-glory-now-label`, the hymn; no separate Now |
| `glory` slot that resolved to nothing | **unchanged**: bare "Glory…" then "Now and ever…" |

The last row is deliberate. A Glory slot that resolves to nothing means a
doxastichon is missing from the data (2027-04-03, 05-08, 06-09, 06-19 as of
2026-12-02). Folding it into "Glory… now and ever" would make the gap look
finished.

Mirrors `lord-i-call.js`, which already printed the combined form.

## Invariants (tested)

- **INV-1:** on 2026-12-02 eve (base and Tyler) `apost-now-label` reads "Glory… now and ever" and is followed directly by "Rejoice, O Virgin". There is no separate Glory line.
- **INV-2:** for one no-doxastichon evening on each weekday, "Glory to the Father" is said in or before the block that says "now and ever". The check is on position, not on the label.
- **INV-3:** a doxastichon evening (2026-12-03) keeps Glory → its hymn → "Now and ever" alone, or a combined Glory/Now.
- **INV-4:** the positional rule rejects the pre-fix shape.
