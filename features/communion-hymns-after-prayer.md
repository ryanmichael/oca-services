# The hymns while the clergy commune follow the Communion Prayer

**Status:** shipped 2026-12-04
**Contract test:** `test/contracts/communion-hymns-after-prayer.test.js`
**Rubric:** `liturgy.communionHymnsAfterPrayer` (registry: `communionHymnsAfterPrayer`), off by
default. It requires `preCommunion.confessFirst`. One `parish_rubrics` row turns it on for
St John of Damascus, Tyler.
**Emitter:** `assemblers/liturgy.js` (step 27/28). It reorders what `_litCommunionHymn` and
`_litCommunionPrayer` emit.

## What was heard

At St John's festal Liturgy on 2026-12-04 the page printed:

> Communion Hymn "Rejoice in the Lord…" → St John's stichera → "O Lord, born of the Virgin…" →
> silent-prayer note → **Communion Prayer** ("I believe, O Lord…") → "In the fear of God…"

What the parish does: the faithful say "I believe, O Lord…" straight after the Koinonikon.
**Then** comes the wait of several minutes while the clergy commune, filled with the stichera
and the usual hymns. "In the fear of God…" follows. This was the same every Sunday, not only on
the feast.

## The shape, with the rubric on

| Section | Blocks |
|---|---|
| Communion Hymn | the Koinonikon only (`ch-label`, `ch-text`, `ch-2-*`) |
| Communion Prayer | `pc-prayer-1..3`, said aloud by all |
| **While the Clergy Commune** | every other block `_litCommunionHymn` emits: seasonal stichera (`ch-season-*`), a parish layer's set (`ch-born-of-virgin-*`), the silent prayer (`ch-silent-*`), or the default cue rubrics (`ch-cycle-*`) |
| Communion of the Faithful | `pc-draw-near` and `pc-blessed`, then the existing `cof-*` |

Block ids are unchanged; only order and `section` move. "In the fear of God…" opens the
Communion of the Faithful because it is the call to approach: the faithful's Communion begins
there. Leaving it in "Communion Prayer" would print that heading a second time after the wait.

The silent Prayer of St John Chrysostom moves with the wait (parish decision 2026-12-04). It is
what fills those minutes. Its print-appendix hints are untouched, so in print its pointer now
sits in "While the Clergy Commune".

## Why a new rubric and not `confessFirst`

`confessFirst` says only that "I believe…" comes before "In the fear of God…". A parish can say
it either right after the Koinonikon (St John's) or just before the call, after the wait. These
are two different practices, so they are two settings. The new rubric does nothing without
`confessFirst`: with the OCA order the prayer comes after "In the fear of God…", and "hymns after
the prayer" would put the wait after the faithful's Communion.

## Not applied in the Paschal period

There `confessFirst` is forced off (`assemblers/liturgy.js`). The Paschal antiphon replaces
"In the fear of God…", and the prayer stands alone. So this rubric is inert there, and the
Paschal order is unchanged.

## Invariants

- **INV-1**: off by default. The OCA base keeps Communion Hymn → Communion Prayer, and no block
  is in "While the Clergy Commune".
- **INV-2**: on for Tyler, by POSITION. The Koinonikon is followed directly by "I believe, O
  Lord…". Every stichera block comes after the last of the three prayers and before "In the
  fear of God…".
- **INV-3**: the Communion Hymn section holds only the Koinonikon. On Tyler 12-04 the wait
  section holds St John's stichera, "O Lord, born of the Virgin" and the silent prayer.
- **INV-4**: Paschal period (Tyler 2027-05-03). There is no "While the Clergy Commune" section,
  and the Communion Hymn still precedes the Communion Prayer.
