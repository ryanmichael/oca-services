# Feature: a Great Feast's Litya keeps its Glory and Now

**Status:** shipped (this commit)
**Contract test:** `test/contracts/litya-glory-now.test.js`
**Related:** `features/troparia-glory-before-now.md`, `features/aposticha-glory-before-now.md`

## Purpose

The Litya of a Great Feast ends with a doxastichon under "Glory…" and a hymn
under "now and ever…", or with one hymn under "Glory… now and ever…". The
rendered Litya must keep that shape as the OCA service text prints it.

## The defect (found 2026-12-10)

`scrape-great-feasts.js` `parseFeastLitya` cleared its Glory/Now marker on every
tone label with an author ("Tone 5 (by Theophanes)"). When such a label sat
directly under "Glory…", the doxastichon was stored as an ordinary sticheron
(`order >= 1`) instead of `order 0`. It also treated "Glory" directly followed by
"now and ever" as a Now, not a combined Glory, and a bare "Tone N" line kept the
previous hymn's author credit.

| Feast | OCA text | Stored before | Rendered before |
|---|---|---|---|
| Meeting (eve 02-01) | 8 · Glory T5 · Now T5 | 10 numbered | 10 stichera, no Glory, no Now |
| Dormition (eve 08-14) | 4 · Glory T5 · Now T5 | 5 numbered + Now | "Now and ever" with no Glory |
| Nativity of the Theotokos (eve 09-07) | 4 · Glory/Now T8 | 5 numbered | no doxology at all |
| Exaltation (eve 09-13) | 8 · Glory/Now T4 | 9 numbered | no doxology at all |

Transfiguration and Entry were already right (Entry was hand-fixed in `b35481a`).

## Fix

- Parser: a label after a marker belongs to the hymn under it, so it clears the
  marker only when it closes a hymn already begun. Glory immediately followed by
  Now is one Glory hymn with `combinesGloryNow` (same rule as
  `parseFeastLordICall`). A bare "Tone N" line clears the author credit.
  `lityaFromXml` is exported and `main()` runs only from the command line, so the
  test can parse `reference/scrape/*.docx` with the scraper's own code.
- Data (`storage/oca.db`, per-row, guarded on id + old order + incipit):
  9613 → 0 and 9614 → -1 (Meeting); 9595 → 0 and 9596 label → NULL (Dormition);
  9630 → 0 (Nativity of the Theotokos); 9647 → 0 (Exaltation). The server already
  treats an `order 0` with no `-1` on a Great Feast as "Glory… now and ever".
  Backup: `storage/oca.db.bak.2026-12-10-litya` (gitignored).
- Raphaela layer rebuilt: the three Glory rows now pair with Mother Raphaela's
  Glory hymns (same hymns, tones agree; scores 0.96 / 0.66 / 0.72), so Tyler hears
  her wording there. No other entry changed.

## Not covered

The scraper was not re-run against the database: a full re-scrape upserts every
section of every feast and could undo hand fixes. Only the five rows above moved.
