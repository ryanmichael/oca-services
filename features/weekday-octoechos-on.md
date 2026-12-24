# Weekday Octoechos kept inside a feast window

Parish rubric `vespersWeekdayOctoechosOn` (`vespers.weekdayOctoechosOn`), a list of
M-D content dates. Default: empty.

Some weekdays inside a Great Feast's window have a Daily Vespers of their own
(`ownWeekdayService` in `variable-sources/menaion-aposticha-verses.json`): the
feast's stichera replace the Octoechos. On the dates listed here the parish sings
the ordinary weekday service instead:

- Lord I Call: 3 Octoechos + 3 of the saint, then the weekday Theotokion.
- Aposticha: the Octoechos, with its Theotokion.
- Troparia: unchanged (the saint, then the feast window's).

Applies to Daily Vespers only. A Saturday evening or a vigil is unaffected.

**Set for:** St John of Damascus, Tyler, `12-24` (the Eve of the Nativity, sung
12-23). Sung 2026-12-23; director's sheet in `docs/choir-packets/2026-12-17/`.
The other forefeast weekdays (12-20 to 12-23) are not listed: we have no sheet
for them.

Contract: `test/contracts/nativity-forefeast-weekday.test.js` INV-9 (base) and
INV-11 (Tyler).
