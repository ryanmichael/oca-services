# Feature: Paschal-season Sunday-eve Troparia follow the OCA texts

**Status:** shipped (this commit)
**Contract test:** `test/contracts/pentecostarion-sunday-troparia.test.js`

## Purpose

On the Saturday-evening Great Vespers of the Pentecostarion Sundays, the Troparia
are the ones the OCA service texts print. Several of these Sundays do NOT close
with the Octoechos dismissal Theotokion.

## Behavior (`calendar/generators/pentecostarion.js`)

| Sunday | OCA text | Troparia slots |
|---|---|---|
| Thomas (week 2) | 2026-0419 | DB troparion "From the sealed tomb", alone ("sung once at Great Vespers, thrice at Vigil") |
| Myrrhbearers (week 3) | 2026-0426 | DB: Resurrection T2; Glory: "The noble Joseph"; Now: "The Angel came" |
| Paralytic (week 4) | 2026-0503, 2025-0511 | Octoechos Resurrection; "Glory… now and ever"; dismissal Theotokion (unchanged) |
| Samaritan Woman (week 5) | 2025-0518 | Octoechos Resurrection; "Glory… now and ever": DB Midfeast T8 |
| Blind Man (week 6) | 2025-0525 | Octoechos Resurrection; "Glory… now and ever"; dismissal Theotokion (unchanged; the 2025 text's Forerunner Glory was that year's 05-25 feast) |

The Samaritan Resurrection troparion stays on the Octoechos (not the DB copy) so a
parish Octoechos overlay (Tyler's) still reaches it.

Until 2026-12-10 Thomas, Myrrhbearers and Samaritan all closed with the dismissal
Theotokion. The DB rows already held the right hymns.

## Not covered

Bright Week Vespers (Bright Monday–Saturday eves) does not follow the OCA texts at
all after the Prokeimenon: the Aposticha lacks the Paschal stichera and verses, and
the OCA texts have no Nunc Dimittis / Trisagion and no Troparia section. Separate work.
