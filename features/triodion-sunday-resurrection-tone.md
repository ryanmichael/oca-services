# Feature: Triodion Sunday Resurrection hymns follow the year's tone

**Status:** shipped 2026-12-03
**Contract test:** `test/contracts/triodion-sunday-resurrection-tone.test.js`

The `blocks` rows for the Triodion Sundays (`triodion.*`) and Lenten Sundays
(`lent.sunday.N`) are ONE year's OCA service texts (2026-02-01..03-29). Their
"for the Resurrection" stichera and Resurrection troparion are in 2026's tone. In
2027 the tone of each of those Sundays is four off. Cross Sunday 2027 (tone 3)
sang tone-7 Resurrection stichera and troparion over a tone-3 Dogmatikon. The
pre-Lent Sundays also sang one Aposticha sticheron three times
(`repeatPrevious`).

`variable-sources/octoechos.json` is the same OCA translation. The 2026 rows
match it hymn for hymn in 2026's tone (Aposticha 33 of 36 exact; the other 3,
the LIC stichera and the troparia differ only in punctuation).

## Behavior
| | Lenten Sundays 1–5 (`lent.js`) | Pre-Lent Sundays (`pre-lent.js`) |
|---|---|---|
| Aposticha stichera | Octoechos `tone<T>.saturday.vespers.aposticha.hymns.0-3` | same (was: first DB row ×3) |
| Vespers troparion | Octoechos `tone<T>.saturday.vespers.troparion` | same |
| Lord I Call | Octoechos Resurrection (10 − n) + DB Triodion stichera (n, category `triodionIdiomela`). n = 4,4,4,3,4 from the OCA orders (`reference/orders/2026-0301`…`0329`; Climacus is 7 + 3). Tones 1/4/8 make up a 7th Resurrection sticheron from the Octoechos Glory (`appendNumberedGlory`) | Meatfare: 6 Octoechos + 4 Triodion (order 2026-0215). **Other pre-Lent Sundays unchanged: still 2026's rows (open)** |
| LIC Glory (Triodion doxastichon) | DB row, **in its own tone** (`ownTone`), labelled "from the Lenten Triodion" | Meatfare: same |
| Aposticha Glory / Now | DB (Triodion), unchanged | DB, unchanged |

**LIC Glory tone.** The Triodion doxastichon has its own tone (e.g. Cross Sunday
Tone 3, Climacus Tone 5). The spec carried the week's tone, which the row's old
label used to hide from audit D24. The DB row tones equal the OCA orders' "Glory…
Triodion, Tone N" for all six Sundays (2026: 2, 6, 3, 5, 4; Meatfare 8). `ownTone`
is opt-in, so no other Glory changes.

**Open:** pre-Lent Lord I Call (P&P, Prodigal, Forgiveness). The 2026 rows mix in 2026's Meeting-forefeast
Menaion stichera (2026-02-01, -02-08), so the Resurrection/Triodion split for a
year without the forefeast is not in our sources.

## Invariants (tested)
- **INV-1:** on the 9 Sunday eves of 2027 (02-20 … 04-17), the four Aposticha stichera before Glory are the Octoechos Resurrection Aposticha of the week's tone, in order (base), right tone and none repeated (Tyler).
- **INV-2:** on Lenten Sunday eves the first troparion is the Octoechos Resurrection troparion of the week's tone, there are 10 Lord I Call stichera, and the first six are in that tone.
- **INV-3:** the rule rejects the pre-fix shape.
