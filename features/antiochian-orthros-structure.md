# Antiochian Orthros structure (GL-081)

Contract: `test/contracts/antiochian-orthros-structure.test.js`. Rules from
`projects/antiochian-liturgy/RESEARCH-all-services.md` ("Orthros"),
`projects/antiochian-liturgy/research/other-services.md` §4, and the Antiochian
typikon [S1] (tr. Bp Demetri Khoury, ed. Fr John Morris, Miami 2011; PDF page
numbers below, printed page in brackets). The `antiochian` overlay turns the
knobs on in its manifest's `rubrics.matins`; every other overlay, the base and
Tyler render unchanged (year diff 2026 and 2027, /api/matins + /api/vigil: 0
files). All five live in `assemblers/matins.js`, so /api/matins and the Matins
half of /api/vigil both follow them.

| Rule | Knob (registry id) | Source |
|---|---|---|
| No Psalter kathismata; the kathisma hymns follow the troparia together, no Little Litany between | `matins.omitPsalterKathismata` (`omitMatinsPsalterKathismata`) | sheets print kathisma hymns only [S4]; "If the Psalms are omitted, the 3 poetic kathisma are read together" (typikon IV, p.23 [20]) |
| Canon = katavasiae, ode by ode; no irmoi, no troparia | `matins.canonKatavasiaeOnly` (`matinsCanonKatavasiaeOnly`) | sheets print "only katavasiae and magnificat" (`research/guide-inventory.md`); "The katabasia are chanted according to the traditional order" (typikon intro, p.7 [4]) |
| Sunday Praises with a saint: 4 Resurrection + 4 saint | `matins.laudsFourPlusFour` (`laudsFourPlusFour`) | "Praises 8, Resurrection 4 and saint 4" [S4]; typikon XV gives 4 + 4 for a Theotokos feast on a Sunday |
| Great Doxology at a "Daily" Orthros on a feast | none: the base already sings it at doxology rank and above | Aug 1 sheet (`research/other-services.md` §4); asserted on 2026-08-01 |
| ... in the tone of the Doxastikon | `matins.greatDoxologyInDoxastikonTone` (`greatDoxologyInDoxastikonTone`) | "in the tone of the 'Glory…' of the Praises" (typikon XVIII, p.34 [31]); Readers Orthros "usually matches the tone of the Doxasticon" |
| Sunday troparion after the Doxology by tone block | `matins.troparionAfterDoxologyByToneBlock` (`troparionAfterDoxologyByToneBlock`) | "In modern North American Antiochian usage, we chant 'Today salvation…' when the Tone of the Week is 1,2,3, or 4 and 'Having risen…' when the Tone of the week is 5, 6, 7, or 8" (typikon note 25, p.35 [32]; also intro p.7 [4]) |

## Behaviour with each knob on

- **omitPsalterKathismata.** Section 6 emits only `sedalen-N` (same ids and
  sections as the base: `Kathisma 1`, `Kathisma 2`, …). No `kN-*` psalm blocks,
  no `ll-N-*` litanies. The Polyeleos, its Little Litany and the Evlogitaria are
  untouched.
- **canonKatavasiaeOnly.** Each ode gives `canon-odeN-katav` where the canon
  spec has a katavasia, else a `canon-odeN-katav-missing` rubric placeholder in
  the same place. Most dates have no katavasiae in our sources (2027 Sundays: 5
  have all eight, 5 have one or two, 42 have none), so most render placeholders: a source gap the
  jurisdiction's propers file fills. The Little Litanies after Odes 3/6/9, the
  hymns after Ode 3, the kontakion/ikos after Ode 6, the Magnificat before Ode 9
  and an Ode 9 megalynarion stay. With no canon spec the single stub rubric is
  reworded.
- **laudsFourPlusFour.** Only on an ordinary-time Sunday whose Praises are all
  the Menaion's (source address `menaion/…`), not a Great Feast of the Lord.
  Slots 1–4 = Octoechos `tone<week>.sunday.matins.laudsStichera[0..3]`, slots
  5–8 = the saint's first four (a `repeat` slot resolves to the sticheron before
  it, as in the base), all on the eight Octoechos verses in order. Glory/Now are
  untouched. A saint with fewer than four keeps the base Praises and logs a
  warning (no source says which to repeat). Triodion and Pentecostarion Sundays
  keep the base Praises (typikon XV gives them their own counts). The weekday
  and Great-Feast-of-the-Lord guards are pinned by position on 2027-01-20 (St
  Euthymius, Wednesday) and 2028-08-06 (the Transfiguration on a Sunday): both
  have four Menaion Praises and keep them slot for slot (contract INV-3c).
- **Manifest.** The five knobs live in `rubrics.matins` of the antiochian
  manifest's ONE `rubrics` block, beside `rubrics.menaion.textSource` (GL-133).
  A second `rubrics` key would parse silently with the first block lost;
  contract INV-0b asserts there is one, holding both.
- **greatDoxologyInDoxastikonTone.** `great-doxology` takes
  `spec.lauds.doxastikon.tone`; with no Doxastikon it stays toneless.
- **troparionAfterDoxologyByToneBlock.** Only the Sunday default (no
  `spec.troparionAfterDoxology`); keyed to `liturgicalContext.tone` (the tone of
  the week). A week tone outside 1–8 falls back to the base rule.

## Not done here (open)

- The base's own odd/even rule reads `spec.tone`, which is a Menaion file's tone
  when the day has one. On 11 Sundays of 2027 (02-07, 02-21, 04-04, 05-09,
  05-23, 06-06, 08-08, 08-22, 09-05, 10-31, 11-07) the OCA base and Tyler sing
  the troparion the week tone would not give. Not changed: base and Tyler
  renders are out of scope here.
- Thomas Sunday and Palm Sunday take the troparion of the feast after the
  Doxology (typikon p.35 [32]); neither the base nor this knob special-cases
  them.
- Soul Saturday Orthros prints Kathisma 17 with the Evlogetaria for the departed
  (`research/other-services.md` §4). The base builds no Soul Saturday Orthros
  (it renders an ordinary Saturday), so the knob drops Kathismata 16–17 there
  too. Phase 5 (GL-092).
- "Today salvation" is sung "in the tone of the Doxology" (typikon p.34 [31]);
  the troparion block keeps the fixed text's tone. Not sourced for "Having
  risen", so left alone.
- The Readers Orthros order lists the katavasiae after the kontakion, oikos and
  synaxarion (all together); the typikon's editor says North American books keep
  them ode by ode. The knob follows the typikon.
