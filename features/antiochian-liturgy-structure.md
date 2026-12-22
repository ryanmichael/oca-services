# Antiochian Sunday Liturgy structure (GL-062)

Contract: `test/contracts/antiochian-liturgy-structure.test.js`. Rules from
`projects/antiochian-liturgy/RESEARCH-parity.md` (49/49 Guide Sundays of 2026)
and `research/liturgy-practice.md`, confirmed for the Archdiocese default by the
GL-033 ruling of 2026-12-21. The `antiochian` overlay turns the knob on in its
manifest's `rubrics`; the base and Tyler render unchanged (2027 year diff of
`/api/liturgy`: 0 files; `antiochian`: 41 Sundays, only in the three antiphon
sections).

| Rule | How |
|---|---|
| No Beatitudes | new knob `antiphons.sundayRefrainsOnly` (no file); the converter's Third Antiphon (with a file) |
| Antiphons are refrains only; the Third is the resurrectional troparion of the tone | the same knob; the converter writes an ordinary Sunday's Third Antiphon from the file's resurrectional apolytikion |
| Exactly one kontakion, after the troparia | the Guide file's Kontakia replace the base's whole (158/158 real Sunday files print one) |
| Troparia: Resurrection, feast/season, saints, then the patron SLOT (none on Lord's and Theotokos feasts, Thomas Sunday) | the file's order, swapped in place; the patron rubric is a `slot: 'patron'` block, empty until a parish names one (GL-065) |
| One Epistle, one Gospel; a ranked saint's prokeimenon and Epistle with the Sunday Gospel | the file's readings replace the base's whole; the converter refuses a file with a second Epistle or Gospel |

The contract converts synthetic Guide RTFs (`test/fixtures/antiochian/read-files.js`
builders) with `scripts/antiochian-convert.js`, puts them in a temp store, and
asserts positions on `/api/liturgy`, with the OCA render of each date as the
control.

## `antiphons.sundayRefrainsOnly`

On a Sunday with the typical antiphons (not a feast's or Pascha's own) whose
troparia open with the resurrectional troparion
(`liturgy-from-orthocal.js` marks it `resurrection: true`):

- First Antiphon: `typical-antiphon-1.refrain`, then its Glory and the refrain
  again (the Glory moves to the Little Litany under
  `antiphons.gloryAfterLittleLitany`).
- Second Antiphon: `typical-antiphon-2.refrain`, its Glory, "Only-begotten Son".
- Third Antiphon: the resurrectional troparion of the tone, the same hymn the
  Troparia open with. No Beatitudes.

The refrains are fixed text, so the Antiochian wording arrives through the
fixed-text cascade (GL-063) without touching this code. A Sunday without a
resurrectional troparion (a Theotokos feast on a Sunday: 2027-08-15,
2027-11-21) keeps the typical antiphons and the Beatitudes and warns; Paschal
antiphon Sundays are untouched. On those days the Guide prints the antiphons,
so a file replaces them. Weekdays are untouched.

## The converter's Third Antiphon

A Sunday READ file that prints NO antiphon gets a `Third Antiphon` section:
the heading and text of its own resurrectional apolytikion
(`thirdAntiphon.from: 'the resurrectional apolytikion'`). A file that prints
them keeps its own (`'printed'`); a weekday file, a file that prints some
antiphons, or one with no resurrectional apolytikion gets none (`null`, the
base's stays). Real corpus: 110 Sunday files take the apolytikion, 61 print
all three antiphons, none prints only some.
