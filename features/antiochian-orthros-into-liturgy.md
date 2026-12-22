# Orthros runs into the Divine Liturgy (GL-082)

Contract: `test/contracts/antiochian-orthros-into-liturgy.test.js`. Knob:
`rubrics.matins.endsIntoLiturgy` (registry id `matinsEndsIntoLiturgy`), default
off, in `assemblers/matins.js`. The `antiochian` manifest turns it on in its one
`rubrics.matins` block, beside the GL-081 knobs
(`features/antiochian-orthros-structure.md`).

## Rule and source

The Guide's Orthros sheet "ends after the troparion that follows the Great
Doxology, with no closing litanies or dismissal"
(`projects/antiochian-liturgy/RESEARCH-all-services.md`, "Orthros" [S4]). That
the Liturgy follows is the research's inference; Sunday Orthros before the
Liturgy is the universal parish order (`research/other-services.md` §4).

Checked on the real corpus by structure only (no text read out): every 2025 and
2026 English Guide ORTHROS file with a Great Doxology (Sunday, Festal and Daily
Orthros, 196 files) has no dismissal and no closing litany after it.

## Behaviour with the knob on

- Applies only where Matins ends with the **Great Doxology** (Sunday, and
  feasts of doxology rank and above). The render ends at `trop-after-dox`, or
  at the veneration's last block where the day has veneration stichera
  (14 September: `ven-closing`). Dropped: the Litany of Fervent Supplication
  (`al-*`), the Morning Litany (`ml-*`) and the Dismissal (`dis-*`).
- A **Small Doxology** Matins (Lenten weekday, ordinary weekday, Saturday) is
  untouched: no Liturgy follows it in this order.
- The Matins half of an **All-Night Vigil** (`/api/vigil`) is untouched: its
  dismissal is the whole vigil's only one, and the Liturgy is the next morning.
- Nothing is added in place of the dropped blocks (no "the Liturgy follows"
  rubric): the Guide prints none.

## Render diff (2026 + 2027, /api/matins and /api/vigil; base, Tyler, antiochian)

- Base and Tyler: 0 changes. Vigil: 0 changes.
- Antiochian /api/matins: 250 dates change, every one a pure truncation (the
  new render is an exact prefix of the old). They are exactly the dates with a
  Great Doxology: 102 Sundays and 148 weekday/Saturday feasts. The 468
  unchanged dates are Small Doxology days and Pascha / Bright Week.

## Not done here (open)

- **Tyler.** Ruled 2026-12-17 that Matins flows into the Liturgy at Tyler with
  no dismissal, on the occasional Sunday it serves Matins. Open: whether the two
  litanies are dropped too, and whether it is a standing flag or a per-date
  choice. When ruled, Tyler can set this knob (it drops both litanies) or a
  narrower one can be added. Tyler is NOT switched on here (contract INV-0).
- **Paschal Matins** (Pascha and Bright Week) is a separate path (`pm-*`
  blocks) and keeps its own dismissal. The Guide's Paschal order goes to the
  Liturgy "immediately" (`research/other-services.md` §13); not changed.
- The Liturgy's own opening is unchanged. Whether a Liturgy served after
  Orthros drops anything at its start is not sourced here.
