# Antiochian Vespers structure (GL-075)

Contract: `test/contracts/antiochian-vespers-structure.test.js`. Rules from
`projects/antiochian-liturgy/RESEARCH-all-services.md` ("Great and Daily
Vespers") and `projects/antiochian-liturgy/research/other-services.md` §1–2.
The `antiochian` overlay turns the knobs on in its manifest's `rubrics`; every
other overlay, the base and Tyler render unchanged (2027 year diff: 0 files).

| Rule | How | Knob |
|---|---|---|
| Saturday evening: Great Litany straight to Lord, I Call | new knob | `vespers.omitSaturdayKathisma` (registry `omitSaturdayKathisma`) |
| Weekdays: no read Kathisma | existing knob | `vespers.omitReadKathisma` ([omit-read-kathisma.md](omit-read-kathisma.md)) |
| Lord, I Call from verse 10 on Saturday evening, verse 6 on weekdays | the base already does | none |
| Aposticha end with a Theotokion in the tone of the saint's Glory | the base already does | none |
| Daily Vespers: the Octoechos drops out when the saints have enough | new knob | `lordICall.dailyMenaionUpToSix` (registry `licDailyMenaionUpToSix`) |

The stichera split at a Saturday Lord, I Call (by the saint's rank) is carried
by the jurisdiction's propers file, which keeps the base's stichoi; the
contract checks that a file's stichera land on verses 10…1 (Saturday) and 6…1
(weekday).

## `omitSaturdayKathisma`

On: plain Great Vespers on Saturday evening (content day Sunday) emits no
Kathisma, so the Little Litany goes too. An **All-Night Vigil keeps** "Blessed
is the Man": the Antiochian vigil sheet (St Raphael) prints it. A Friday
evening service is untouched.

## `dailyMenaionUpToSix`

On: at weekday Daily Vespers, when the day's Menaion rows for Lord, I Call
number **six or more** (typically two commemorations with three each), all six
stichera are the Menaion's and the Octoechos slot is dropped. With fewer the
OCA 3 + 3 stays. Deliberately all-or-nothing: a 4 + 2 or 5 + 1 split would
follow how many rows the database happens to hold, and no source appoints one.

## Rubric merge

`getOverlayRubrics` now merges namespace objects key by key down the extends
chain (`mergeRubrics`), so a parish built on `antiochian` that sets, say,
`vespers.servesLitya` keeps the jurisdiction's `vespers.omitSaturdayKathisma`.
Arrays and scalars still replace. No overlay in the repo had overlapping
namespaces before, so no render changed.

## Open

- Weekday vigils lose the read Kathisma too (that is `omitReadKathisma`'s
  defined scope). No Antiochian weekday vigil sheet has been read to confirm.
- 2027-02-25, 03-04 and 03-11 eves: the DB holds 2026's Lenten Triodion
  stichera on those fixed dates (the "movable rows keyed to a fixed date"
  class; GL-002's notes). The base already sings three of them; with
  `dailyMenaionUpToSix` the Antiochian render sings all six.
