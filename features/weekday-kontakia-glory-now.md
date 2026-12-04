# Weekday Liturgy: "Glory… Now and ever…" belongs among the kontakia, not the Beatitudes

**Status:** shipped 2026-12-04 (all parishes)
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

## What it does NOT touch

- **The Triodion and Pentecostarion** (Pascha−70 through Pascha+56). Their own kontakion holds
  "Now and ever…" but is not tagged `feastCycle` upstream. Shaped here, it would take the Glory
  with "Steadfast Protectress" after it.
- **A moveable-cycle kontakion without the `feastCycle` tag** ("Second Day of the Nativity", a
  lesser feast's window). This is for the same reason, and no order in hand says how those
  connect.
- Feast-only days, lists already carrying a connector, and empty lists.
- Sundays (`api-liturgy.js` Sunday branch), the dismissal troparia, Vespers.

These are left exactly as they were, not given a guessed shape.

## Open

- **Which form St John's sang on 12-04 was not confirmed.** Connie's sheet cues "GLORY…" after
  the kontakion. That could be the standard form, the Glory/Now after the kontakion with
  "Steadfast Protectress", or a bare Glory/Now. This ships the standard OCA form for everyone.
  If St John's confirms a different form, it becomes a parish variant, not a base change.
- **Weekday Liturgies in the Triodion/Pentecostarion still print no Glory/Now.** The fix
  needs the season's kontakion tagged upstream (`liturgy-from-orthocal.js` `pentOverride`).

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
- **INV-5**: the Pentecostarion is untouched. A Tyler weekday in Paschaltide (2027-05-03) has no
  kontakia connector.
