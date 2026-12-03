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

The last row is deliberate. A Glory slot that resolves to nothing means the
spec or the data is wrong, and folding it into "Glory… now and ever" would make
the gap look finished. Fix the spec or the data instead.

The four evenings that showed it (2027-04-03, 05-08, 06-09, 06-19) were spec
errors, not missing hymns. On Cross Sunday, Thomas, Ascension and Pentecost the
OCA service texts print "Glory to the Father…; now and ever…" over ONE
doxastichon. The DB rows carry the same structure: a `glory_marker` directly
followed by a `now_marker`, then one hymn at position `now`. The generators
(`calendar/generators/lent.js` for week 3, and `pentecostarion.js`
`APOSTICHA_GLORY_NOW_COMBINED`) now point `glory` at that hymn with
`combinesGloryNow: true` and no `now`. This matches Bright Week, Holy Week and
Lazarus Saturday.

| Eve | Feast | Doxastichon (Glory/Now) | OCA source |
|---|---|---|---|
| 2027-04-03 | Cross Sunday | Tone 4 "The humble David defeated his enemies" | `storage/raw/2026-0315-texts-{tt,yy}.xml` |
| 2027-05-08 | Thomas Sunday | Tone 5 "How great is the abundance of Thy compassion" | `storage/raw/2026-0419-texts-{tt,yy}.xml` |
| 2027-06-09 | Ascension | Tone 6 "God has gone up with a shout" | `storage/raw/2025-0529-texts-{tt,yy}.xml` |
| 2027-06-19 | Pentecost | Tone 8 "The arrogance of building the tower" | `storage/raw/2025-0608-texts-{tt,yy}.xml` |

After the fix, the whole-year render (2026-12-01..2027-11-30, base + Tyler)
has no bare Glory anywhere in the Aposticha.

Mirrors `lord-i-call.js`, which already printed the combined form.

## Invariants (tested)

- **INV-1:** on 2026-12-02 eve (base and Tyler) `apost-now-label` reads "Glory… now and ever" and is followed directly by "Rejoice, O Virgin". There is no separate Glory line.
- **INV-2:** for one no-doxastichon evening on each weekday, "Glory to the Father" is said in or before the block that says "now and ever". The check is on position, not on the label.
- **INV-3:** a doxastichon evening (2026-12-03) keeps Glory → its hymn → "Now and ever" alone, or a combined Glory/Now.
- **INV-4:** the positional rule rejects the pre-fix shape.
- **INV-5:** on the four combined-Glory/Now evenings above (base and Tyler), the Aposticha has exactly one doxology. It says both Glory and now-and-ever, it is followed directly by the cited doxastichon (incipit and tone), and that hymn closes the section. No bare Glory.
- **INV-6:** the bare-Glory rule rejects the pre-fix shape.
