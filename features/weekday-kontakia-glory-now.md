# Weekday Liturgy: "Glory… Now and ever…" belongs among the kontakia, not the Beatitudes

**Status:** shipped 2026-12-04 (all parishes); pre-Lenten Triodion weekdays added 2026-12-04
**Contract test:** `test/contracts/weekday-kontakia-glory-now.test.js`
**Code:** `server-lib/_shared/weekday-kontakia.js` (called from `routes/api-liturgy.js`, the
weekday branch of the kontakia restructure) and `assemblers/liturgy-parts/antiphons.js`
(`_litBeatitudes`, the path with no troparia).

## What was heard

St John of Damascus, Tyler, festal Liturgy on his feast, a Friday (2026-12-04). The page closed
the Beatitudes with "Glory to the Father…" / "Now and ever…". After the Entrance it printed
the troparion and the kontakion with no doxology at all. The choir sang the Beatitudes
straight through to "Rejoice, and be glad…" and sang the Glory/Now among the kontakia.
Connie's sheet carries a hand-written "GLORY…" after St John's kontakion.

## Two defects

**1. Beatitudes with no troparia printed Glory/Now.** The "Glory…" and "Now and ever…" stichoi
exist to carry the last two troparia: the hymn to the Trinity and the Theotokion. With no
troparia inserted they are not sung. Fr Dmitri Royster's text of the Third Antiphon (the parish's
overlay chain) ends at "Rejoice, and be glad…" and notes the parish practice of singing the
Beatitudes straight through. The troparia path was always right. It uses `verses[11]` and
`verses[12]` only to carry troparia. The no-troparia path printed every verse.
Now it prints `verses[1..10]`, the same slice.

**2. Weekday kontakia never got the OCA shape.** The Sunday restructure gives ordinary Sundays
"Glory…" before the day's kontakion and "Now and ever…" before the Theotokion-Kontakion. Weekdays
were "left unchanged" and printed bare kontakia. The weekday shape is the Sunday shape without
the Resurrection kontakion:

```
Kontakion of the Patron of the Temple       (unconnected, if not the day itself)
further day kontakia, in rank order         (unconnected)
Glory…        the day's own (first) kontakion   — or the patron, with no day kontakion
Now and ever… Theotokion-Kontakion, or the Feast's kontakion in a tagged feast window
```

A tagged feast-window kontakion standing alone takes the combined "Glory… now and ever…".

The patron's kontakion now also sings on ordinary weekdays (his troparion already did), as on
Sundays. On his own feast he is the day's kontakion and is never printed twice.

## The Triodion and Pentecostarion (2026-12-04, second pass)

Evidence is OCA's own weekday service texts (`files.oca.org/service-texts/YYYY-MMDD-texts-tt.docx`).
`reference/orders/` holds Sunday orders only. These texts print the Liturgy's proper troparia and
kontakia in sung order. They print no Glory/Now and never the "Steadfast Protectress" on an
ordinary weekday (2025-11-13, 2025-12-04, 2026-12-04: the day's kontakia only). So a kontakion
printed LAST, after the saint, stands where the Theotokion would.

| Days (from Pascha) | What OCA's texts print | Here |
|---|---|---|
| Publican, Prodigal, Cheesefare weekdays (−69..−51, not −57) | the Menaion's hymns only: 2025-02-24 (−55, Forerunner), 2025-02-27 (−52, St Raphael), 2026-02-03 (−68, Meeting afterfeast) | **shaped like any weekday** |
| Meatfare Saturday (−57) | Troparion, Kontakion, Theotokion "We have thee as a wall…" (Departed; 2025-02-22, 2026-02-14). No connector is printed | left alone |
| Cheesefare Saturday (−50) | Triodion troparion and kontakion only (2025-03-01, 2026-02-21) | left alone |
| Lent, Holy Week (−48..−1) | weekdays are aliturgical, or the Liturgy is Presanctified; the Saturdays are Triodion days | left alone |
| Bright Week (+1..+6) | the Paschal kontakion (2026-04-13, -04-18) | left alone |
| Paschaltide weekdays (+8..+55) | saint's kontakion, then the **Pentecostarion kontakion last**, with no Theotokion: 2026-04-21 (Thomas), -04-30 (Myrrhbearers), -05-07, -05-08, -05-11 (Midfeast), -05-20 (Leavetaking, Pascha last), -05-25 (Ascension last) | left alone, see below |

**Why Paschaltide stays bare.** The 947fd96 note assumed the season's kontakion was already in
the weekday list, only untagged. It is not. `pentOverride` (`liturgy-from-orthocal.js`) is
Sundays only, so a weekday gets no Pentecostarion kontakion or troparion. 2026-04-21, 04-30,
05-07 and 05-11 all render the saint alone. A season kontakion appears only where a moveable-cycle
row is the Menaion principal. In 2027 every such weekday row in the window is a 2026 row keyed to
a fixed date. 2027-05-03 is Bright Monday, yet it prints "Sunday of the Paralytic", 2026's date.
The same goes for 05-06 (Midfeast), 05-31 ("Holy Pentecost") and 06-01 (Postfeast). Tagging those
rows `feastCycle` would dress up the wrong day. Shaping the bare days would close them on
"Steadfast Protectress", which OCA does not sing then. Both are worse than bare. So no kontakion
is tagged upstream in this pass.

The rule is `movableSeasonOwnsKontakia(sincePascha)` in `weekday-kontakia.js`. It is judged by the
day's POSITION, not the row's title. In 2027, Meatfare Saturday (03-06) and Cheesefare Saturday
(03-13) carry ordinary saints, again because the 2026 rows are keyed to fixed dates. Shaped by
title, they would get the Glory and the Theotokion.

## What it does NOT touch

- **Days the Triodion or Pentecostarion supplies**: Meatfare and Cheesefare Saturdays, and
  Clean Monday (Pascha−48) through the Saturday before All Saints (Pascha+55). See the table
  above.
- **A moveable-cycle kontakion without the `feastCycle` tag**, in any season. This includes
  "Second Day of the Nativity" (12-26) and the 2026 Lenten Sunday rows that land on 2027 weekdays
  (03-01, 03-08). OCA prints 12-26 as Troparion (Feast) plus one Kontakion (Synaxis of the
  Theotokos, Tone 6), with no connector (2025-12-26, 2026-12-26). Nothing says whether that lone
  kontakion takes the combined Glory/Now or Glory with the Theotokion after it.
- Feast-only days, lists already carrying a connector, and empty lists.
- Sundays (`api-liturgy.js` Sunday branch), the dismissal troparia, Vespers.

These are left exactly as they were, not given a guessed shape.

## Open

- **Which form St John's sang on 12-04 was not confirmed.** Connie's sheet cues "GLORY…" after
  the kontakion. That could be the standard form, the Glory/Now after the kontakion with
  "Steadfast Protectress", or a bare Glory/Now. This ships the standard OCA form for everyone.
  If St John's confirms a different form, it becomes a parish variant, not a base change.
- **Paschaltide weekdays have no Pentecostarion troparion or kontakion at all.** OCA's texts
  print both: the Pentecostarion troparion first, the kontakion last. Once a weekday
  Pentecostarion source exists (keyed by days from Pascha, not by a fixed date), tag its kontakion
  `feastCycle` and narrow `movableSeasonOwnsKontakia` to +8..+55. The shape is then "Glory: saint,
  Now: Pentecostarion". It is already sourced above.
- **Memorial Saturdays**: OCA prints Troparion, Kontakion, Theotokion "We have thee as a wall…"
  but no connectors, and we do not render that Theotokion in Kontakia. Unsourced, left alone.
- **2027 moveable rows on fixed dates** (Lent, Bright Week, Pentecostarion) are the known open
  defect `project_triodion_year_specific_rows`. It is the reason this pass decides by position.

## Whole-year effect (2026-12-01..2027-11-30, base + Tyler)

All 730 Liturgies were rendered before and after. Kontakia changed on 378 services, every one a
weekday outside the moveable seasons:

| Shape after | Base | Tyler |
|---|---|---|
| Glory > day > Now > Theotokion | 136 | — |
| Patron > Glory > day > Now > Theotokion | — | 135 |
| Glory+Now > feast-window kontakion | 46 | — |
| Glory > Patron > Now > feast-window kontakion | — | 46 |
| Glory > day > Now > feast-window kontakion | 7 | 7 |
| Glory > Patron (his feast) > Now > Theotokion | — | 1 |

The Beatitudes lost their Glory/Now on every Liturgy that has no troparia. Nothing outside the
Kontakia, the Third Antiphon, the Lord's Prayer litany and St John's Communion moved.

**Second pass (pre-Lent).** All 730 Liturgies were rendered again, before and after. Exactly 12
services changed in each of base and Tyler, all in the 2027 pre-Lenten weekdays: 02-22..27,
03-02..05, 03-09 and 03-11. Each went from a bare kontakion to "Glory > day > Now > Theotokion",
with the patron ahead of it for Tyler. Nothing outside the Kontakia moved. 03-01 and 03-08 stay
bare because they carry 2026's Lenten Sunday rows (moveable-title guard). Meatfare/Cheesefare
Saturdays, Lent and Paschaltide are byte-identical.

## Invariants

- **INV-1**: Beatitudes with no troparia end at "Rejoice…". No doxology in the Third Antiphon
  comes after the last Beatitude (base and Tyler, 12-04).
- **INV-2**: Beatitudes WITH troparia are unchanged. On a Sunday, "Glory…" is followed by the
  Trinity troparion, and "Now and ever…" by the Theotokion.
- **INV-3**: weekday, by POSITION. In Kontakia, a "Glory" doxology comes immediately before the
  last non-Theotokion kontakion (and its rubric). "Now and ever" comes before the closing
  Theotokion-Kontakion, which is the last kontakion. Checked for base 2026-12-01 and Tyler
  2026-12-04.
- **INV-4**: on his feast the patron's kontakion appears exactly once.
- **INV-5**: a Paschaltide weekday never closes on "Steadfast Protectress" and has no connector
  (2027-05-11, Tuesday of Thomas week, base and Tyler).
- **INV-6**: pre-Lenten Triodion weekdays take the INV-3 shape (2027-02-23 Publican week,
  03-04 Prodigal week, 03-09 Cheesefare week; base and Tyler).
- **INV-7**: the Triodion's own days have no connector: Meatfare Saturday 2027-03-06, Cheesefare
  Saturday 03-13, and Lent's 2nd Saturday 03-27. Judged by position: in 2027 these carry ordinary
  saints.
- **INV-8**: `movableSeasonOwnsKontakia` boundaries: −69, −58, −55, −51 and +57 are false;
  −57, −50, −48, +1 and +55 are true.

Each fails with its rule removed. Reverting to 947fd96 fails INV-6 and INV-8. Dropping the
Saturday exception fails INV-7 and INV-8. "Season never owns" fails INV-5, INV-7 and INV-8.
