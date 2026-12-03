# Feature: Thomas, Ascension and Pentecost sing their own Aposticha verses

**Status:** shipped 2026-12-03
**Contract test:** `test/contracts/aposticha-feast-verses.test.js`

The OCA service texts give these feasts their own Aposticha psalm verses:

| Feast | Verses | OCA source |
|---|---|---|
| Thomas Sunday | Ps. 147:1, 147:2 | `storage/raw/2026-0419-texts-{tt,yy}.xml` |
| Ascension | Ps. 46:1, 46:5 | `storage/raw/2025-0529-texts-{tt,yy}.xml` |
| Pentecost | Ps. 50:10, 50:11 | `storage/raw/2025-0608-texts-{tt,yy}.xml` |

Until 2026-12-03 Thomas used the Paschal Ps. 67 verses ("Let God arise…"), and
Ascension and Pentecost used the weekday Ps. 122 ("To Thee I lift up mine eyes…").
The DB rows always carried the right verses, but `aposticha.js` reads verses
from the fixed tables, never from the rows.

**Behavior:** the calendar entry names a set (`aposticha.verseSet`, set in
`calendar/generators/pentecostarion.js` `APOSTICHA_VERSE_SET`), and
`assemblers/vespers-parts/aposticha.js` takes
`vespers-fixed.json` `aposticha.feastVerses[<set>]` ahead of the Paschal,
Saturday and weekday tables.

## Invariants (tested)
- **INV-1:** 2027-05-08, 06-09 and 06-19 eves (base and Tyler): the Nth Aposticha verse is the Nth verse of the feast's psalm, and each sits between two stichera.
- **INV-2:** an ordinary Saturday eve keeps Ps. 92.
- **INV-3:** the rule rejects the pre-fix Paschal verse.
