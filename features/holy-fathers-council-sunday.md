# Holy Fathers of an Ecumenical Council — Sunday propers

**Status:** shipped 2026-10-08
**Contract test:** `test/contracts/holy-fathers-council-sunday.test.js`
**Audit:** `drift:check` → stichera duplicate-set across commemorations

The commemoration of the Fathers of an Ecumenical Council is **movable** — the
7th Council's falls on the Sunday nearest Oct 11, so it ranges 10-07…10-11 —
but the OCA site publishes texts by calendar date. Scraping it therefore keys
the Fathers' hymns onto whatever fixed date they occupied in the scrape year,
and both the Fathers and the saints of that fixed date end up holding the
wrong set. Surfaced 2026-10-08 reviewing the choir packet for 2026-10-11.

## Invariants

- **INV-1** — Lord I Call on the Fathers' Sunday Great Vespers is 4 stichera of
  the Resurrection in the week's tone, then **6 of the Fathers** in Tone 6.
  No other commemoration contributes a sticheron inside that block.
- **INV-2** — the Lord-I-Call Glory is the Fathers' (*"Today let us praise the
  mystical trumpets of the Spirit…"*), **not** the resurrectional doxastichon;
  Now-and-ever is the Dogmatikon in the week's tone.
- **INV-3** — the Aposticha carries its own Glory of the Fathers in Tone 4
  (*"Come, all Orthodox Churches…"*), and the Now-and-ever Theotokion follows in
  **the Glory's tone**, not the week's.
- **INV-4** — the dismissal troparia are Resurrectional (week's tone), Glory ·
  Troparion of the Fathers (Tone 8), Now-and-ever · Resurrectional Dismissal
  Theotokion (Tone 8).
- **INV-5** — the fixed-date commemorations adjacent to the Fathers do **not**
  carry the Fathers' stichera. They fall back to the General Menaion when we
  hold nothing of their own; that is the honest state.
- **INV-6** — the second communion verse the OCA order *prescribes*
  (*"Rejoice in the Lord, O ye righteous…"*) renders even for a parish that has
  `includeSecondKoinonikon` off, exactly as the second Gospel already does.
  That toggle means "skip the optional saint's verse", not "drop a verse the
  order prints". An ordinary Sunday for the same parish still gets one verse.

## Why INV-6 is not a parish override

`includeSecondKoinonikon: false` governs the **opt-in** polyeleos-saint
koinonikon. The Holy Fathers / Sunday-after-Elevation / Lenten-commemoration
verses are printed in the order itself, and the same file already forces the
second **Gospel** past `includeSecondGospel` for exactly this set of days. The
asymmetry was the bug: on 2026-10-11 Tyler rendered the Fathers' second Gospel
and dropped their second communion verse, while the choir packet for that
Sunday carried the music for it.

## Vespers follows the Sunday (closed 2026-12-13)

Until 2026-12-13 the Vespers resolved the Fathers from their **fixed 10-11
row** in `commemorations`, so their stichera reached only a Sunday that fell on
10-11: `2025-10-11` and `2027-10-16` Great Vespers rendered **0** stichera of
the Fathers, and the evening before a weekday 10-11 (2027-10-10, a Sunday
evening) sang all of them. The Liturgy's propers came from orthocal and were
already right; its troparion and kontakion were not (2027-10-17 sang Hosea's,
Monday 2027-10-11 the Fathers').

The fix is a row in the weekday registry
`server-lib/sources/movable-commemorations.js` (the one the Forefathers and the
Sunday before the Nativity use): window **Oct 11-17, Sunday**, the window both
orthocal and the OCA calendar keep (oca.org lists the Fathers on 2023-10-15,
2027-10-17, 2028-10-15; the 2023-1008 order is the lone exception). It moves
the row onto the Sunday for Vespers and Liturgy alike, and carries the three
Old Testament lessons (Gen. 14:14-20, Deut. 1:8-11,15-17, Deut. 10:14-21),
which no year had rendered.

Parish text addressed to the Fathers by month-day follows them: a relocated
row carries `storedOn: [10, 11]`, and `getMenaionRanked` looks up the parish's
picks and Raphaela layer by that month-day (`menaion-overrides.js`
`overridesFrom(..., serviceDay)`). Tyler's `parish-pairs.json` "10-11" and the
`fathers-council-kontakion` pick are unchanged and apply on 2027-10-16/17.

INV-8…INV-13 pin it for 2025-2029, with the Sunday at both ends of the window,
and its absence the Saturday before and on a weekday 10-11.

## The First Six Councils follow their Sunday too (GL-001, 2026-12-15)

The Fathers of the First Six Councils (comm 1450) had the same mis-key: their
row sits on **07-19**, beside St Seraphim, but their Sunday is the one between
**July 13 and 19** (orders 2022-0717, 2023-0716, 2024-0714, 2025-0713,
2026-0719; orthocal 2027-07-18, 2028-07-16, 2029-07-15). In 2027 the eve of
the real Sunday (07-17) sang Martyr Emilian alone, the Sunday Liturgy his
troparion and kontakion, and the eve of Monday 07-19 read the Fathers' lessons
— as citations with no text — for St Seraphim.

- A registry row (window Jul 13-19, Sunday) moves comm 1450 onto its Sunday and
  carries the three lessons (Gen. 14:14-20, Deut. 1:8-11,15-17, Deut. 10:14-21).
- Those lessons had been authored into `variable-sources/menaion/july-19.json`
  (St Seraphim's file) from the 2026 order. That file now holds his own three
  Wisdom lessons (3:1-9, 5:15-6:3, 4:7-15), as orthocal reads them on every
  07-19 that is not the Fathers' Sunday.
- `liturgyPrincipalOnly`: every order prints Liturgy troparia "Resurrection /
  Fathers" and kontakia "Resurrection / Glory… Fathers / Now and ever…
  Protection". Without the flag the registry path added the co-feast orthocal
  lists (St Seraphim on 2026-07-19), which the 2026 order brackets.
- Only 3 numbered Lord-I-Call stichera + the Glory are held for these Fathers
  (the orders want 6): the day's saint fills the rest, or the Resurrection when
  the day has no stichera (2025-07-13). That is a source gap, unchanged here.
- Not covered by any order: a Sunday 07-15 (St Vladimir; 2029). The flag
  follows 2026-0719, where a polyeleos saint is bracketed.

INV-14…INV-17 pin it for 2025-2028 (the Sunday at 07-13, 07-16, 07-18, 07-19),
base and Tyler, and its absence on the Saturday before and on a weekday 07-19.

## Sunday Matins sings the Fathers (GL-037, 2026-12-18)

Matins never read the movable registry. A Sunday with a fixed-date Menaion
Matins file took that saint's service whole, and a Sunday without one took the
Octoechos alone: 2026-07-19 sang St Seraphim's troparion three times at "God is
the Lord", 2026-10-11 the Resurrection only, 2027-10-17 St Andrew of Crete's
troparion, kontakion and exapostilarion. Weekday Matins read the fixed row, so
Monday 2027-10-11 sang the Fathers of the Seventh Council.

Every order in hand (July 2022-0717 … 2026-0719; October 2022-1016, 2024-1013,
2025-1012, 2026-1011) prints the same Matins:

    "God is the Lord…", Tone of the week
    Resurrectional Troparion (2x)
    Glory… Troparion of the Fathers, Tone 8
    Now and ever… Resurrectional Dismissal Theotokion, Tone 8
    [After the Third Ode: Kontakion and Ikos of the Resurrection]
    After the Sixth Ode: Kontakion of the Fathers, Ikos of the Fathers

and names no other saint at Matins (2026-0719 brackets St Seraphim).

- Registry flag `matinsGlory` (both Fathers' rows only). On its Sunday,
  `buildMatinsSpec` builds the resurrectional service from the Octoechos, never
  the fixed saint's Matins file, and `_applyMovableGlory` adds the Fathers'
  troparion at the Glory, the Tone-8 Resurrectional Dismissal Theotokion at
  Now and ever, the Resurrection kontakion after Ode 3 and the Fathers'
  kontakion after Ode 6.
- Weekday Matins without a Menaion Matins file passes the weekday to
  `getMenaionRanked`, so a registered row is not sung off its Sunday (weekday
  10-11 sings Apostle Philip; weekday 12-27 sings St Stephen, not the Righteous
  Ones, as Vespers already did).
- **Source gaps, unchanged**: the Fathers' ikos, canons, sessional hymns,
  exapostilarion (+ Theotokion) and Lauds stichera (4 + Glory) are not in the
  repo; those slots keep the resurrectional texts.
- The Forefathers' and the Nativity Sundays do not carry `matinsGlory`; their
  Matins shape has its own orders and is not modelled here.

INV-18…INV-20 pin it for every Fathers' Sunday 2025-2029 (July and October),
base and Tyler, and the fixed-date saints' weekday Matins. INV-21 pins that
ONLY the flagged rows take this branch: the Forefathers' Sunday and the Sundays
before and after the Nativity (2026, 2027) keep their pre-GL-037 Matins
troparia (one troparion ×3, nothing inserted at the Glory). That shape is a
placeholder, not the orders'; modelling those Sundays rewrites INV-21.
