# Feature: Eve of the Nativity — Royal Hours + Vesperal Liturgy of St Basil

**Status:** built 2026-12-11
**Contract test:** `test/contracts/nativity-eve-services.test.js`
**Session context:** Tyler serves both on the morning of 12-24 (decided 2026-12-11). Connie may send her packet the week of 12-14; Tyler-specific wording then goes through the choir-correction routes, not this file.

## Purpose

The Eve of the Nativity has the same two services as Great Friday and Great Saturday: the Royal Hours, then Vespers with the Liturgy of St Basil. Until this feature, both builders served only Holy Week, and 12-24 offered a plain St Basil Liturgy with no Vespers, no readings, and no Hours.

## Interface

- `GET /api/royal-hours?date=YYYY-MM-DD` returns `royalHoursKind`: `greatFriday` | `nativity`.
- `GET /api/vesperal-liturgy?date=…` returns `vesperalLiturgyKind`: `holySaturday` | `nativity`, and honours `translation=`.
- Day rules: `getRoyalHoursKind(date, style)` and `getVesperalLiturgyKind(date, style)` in `calendar/holy-week-services.js`. `isRoyalHoursDay` and `isVesperalLiturgyDay` wrap them.
- Texts:
  - `fixed-texts/royal-hours-nativity-fixed.json`
  - `fixed-texts/vesperal-liturgy-nativity-fixed.json`
  - Sources:
    - Hymns: the OCA service-text files in `reference/oca-service-texts/`.
    - Readings: `data/orthocal/2026-12-24.json`.

## Behaviour table

| 12-24 falls on | Royal Hours | Vesperal Liturgy | Plain Liturgy listed |
|---|---|---|---|
| Mon–Fri | 12-24 | 12-24 | no |
| Saturday | Friday 12-23 | — (not built: Vespers alone) | yes |
| Sunday | Friday 12-22 | — (not built) | yes |

## Shape

**Royal Hours.** Each Hour runs in this order:

1. The three psalms
2. The troparion of the forefeast
3. One "Glory… now and ever", then the Theotokion of the Hour
4. Three stichera, each sung twice; the Ninth Hour's third is sung once under Glory/Now
5. The prokeimenon
6. The prophecy, the Epistle and the Gospel
7. The Trisagion through Our Father
8. The kontakion of the forefeast
9. Lord, have mercy ×40

After the Ninth Hour comes the Typika. Only its rubric and kontakion are rendered. Then the dismissal.

**Vesperal Liturgy.**

1. Psalm 103 and the Great Litany.
2. Lord, I Call on 8: four stichera, each sung twice. Then Cassia's "When Augustus" under a single "Glory… now and ever".
3. The entrance and Gladsome Light.
4. The evening prokeimenon of the weekday, from the parish's stack.
5. Eight readings:
   - readings 1–3, then "In the secrecy of a cave" with Psalm 86 verses;
   - readings 4–6, then "From a virgin Thou didst rise" with Psalm 92 verses;
   - readings 7–8.
6. The Little Litany and the ordinary Trisagion.
7. Prokeimenon Tone 1, Hebrews 1:1-12, Alleluia Tone 5, Luke 2:1-20.
8. The ordinary Cherubic Hymn.
9. The St Basil anaphora with "All of creation rejoices".
10. Communion Hymn: "Praise the Lord from the heavens".
11. The ordinary St Basil dismissal, naming the day's patron.
12. Before the icon: the feast's troparion and kontakion.

## Invariants (test/contracts/nativity-eve-services.test.js)

- **INV-1** Day rules as in the table. Theophany Eve (01-05) is its own kind, `theophany` (below).
- **INV-2** On 12-24, the `/api/days` list has `royalHours` and `vesperalLiturgy`, and `liturgy` is false.
- **INV-3** Each Hour runs Psalms → Troparia → Stichera → Prokeimenon → Readings, with psalms 5/44/45, 66/86/50, 71/131/90 and 109/110/85 (LXX). Each Hour has the troparion "Mary was of David's seed" in Tone 4, and the forefeast kontakion.
- **INV-4** The Nativity stichera, prokeimena and readings, and the Typika after the Ninth Hour.
- **INV-5** Great Friday keeps its own texts (129 blocks). Its stichera now also precede the prokeimenon.
- **INV-6** Vespers: the 8 Lord, I Call stichera, then Cassia under one Glory/Now; the prokeimenon between Gladsome Light and the first reading; the readings in three groups with the two troparia.
- **INV-7** The Liturgy part:
  - the Trisagion, not the baptismal hymn;
  - one "Peace be unto all" before the prokeimenon;
  - the Alleluia and Luke 2;
  - the ordinary Cherubic Hymn;
  - "All of creation";
  - "Praise the Lord from the heavens";
  - the feast's troparion and kontakion after the dismissal.
- **INV-8** Tyler's layer reaches it: the trilingual Trisagion and "Establish, O God".
- **INV-9** Holy Saturday keeps its own service.

## Edge cases and known gaps

- **The Isaiah lesson** (6th Hour, and the 8th reading): OCA cites 8:1-4, 8-10, but the orthocal text is 8:1-4, 9-10. Not resolved.
- **Dismissal:** the OCA file prints none, so the ordinary dismissal is used. The festal "Who was born in a cave" form is not in our corpus.
- **Weekend 24th:** the Vespers-alone form, and St Basil on the feast, are not built for the base.
  For Antiochian (GL-088) the rule is built: `getLordsFeastEveForm` in `calendar/liturgy-day.js`
  says `greatVespersWithReadings` for a Saturday or Sunday Eve, the Eve's Liturgy is Chrysostom and
  the feast's is Basil, and the feast reads the Guide's `<date>.basil.json` / `<date>.john.json`.
  The Vespers-with-readings evening (GL-153) reads the Guide's weekend file (`2 Nativity VESP`, `2-Theophany VESP`)
  through the VESP converter: no prokeimenon, the lessons, the troparia with their stichoi, the Epistle and the Gospel
  placed after O Gladsome Light, every lesson in the KJV for its printed reference
  (`scripts/lib/antiochian-vespers.js`, `test/contracts/antiochian-weekend-eve-vespers.test.js`;
  notes `projects/antiochian-liturgy/notes/GL-153.md`). The base's weekend Eve keeps its Vigil Vespers.
- **Theophany Eve:** built 2026-12-22, see below.
- **Tyler (12-23, Ryan: "use her wording"):** sings the hymns its choir sheets print, from
  `variable-sources/parish-texts/{royal-hours,vesperal-liturgy}-nativity-st-john-damascus-tyler.json`
  (merged by `server-lib/overlays/parish-texts.js`) and, for Matins,
  `variable-sources/translations/st-john-damascus-tyler/menaion/december-25.json`. At the Royal Hours each
  sticheron is sung once. What the sheets do not print stays OCA. The Matins irmoi on the sheet are a licensed
  translation, so they stay OCA too. Contract: `test/contracts/tyler-nativity-eve-wording.test.js`.

## Theophany Eve (built 2026-12-22)

The same two builders, kind `theophany` (`getRoyalHoursKind`, `getVesperalLiturgyKind`), with the same day rules on 01-05: both services Mon–Fri; on a Saturday or Sunday 5th, the Royal Hours alone on the Friday (the 4th or 3rd) and no Vesperal Liturgy (the weekend form is not built).

- **Sources:** OCA `reference/oca-service-texts/2026-0105-texts-royalhours-tt.docx`, `2026-0105-texts-vesplit-tt.docx` and `2025-0106-texts-grtblesswaters-tt.docx`. Readings: orthocal `data/orthocal/2027-01-05.json`; every citation matches the OCA files'.
- **Files:** `fixed-texts/royal-hours-theophany-fixed.json`, `fixed-texts/vesperal-liturgy-theophany-fixed.json`. Opening, hour structure, Gospel dialogue and dismissal are the Nativity file's.
- **Royal Hours:** psalms 5/22/26, 28/41/50, 73/76/90, 92/113/85 (LXX). A reading that is not "to the <Hebrews>" names its own announcement (`epistle.announce`): Acts at the 1st and 3rd Hours, Titus at the 9th.
- **Vesperal Liturgy:** 8 Lord, I Call stichera + Byzas; thirteen lessons, the Tone 5 troparion after the 3rd and the Tone 6 after the 6th; 1 Corinthians 9, Alleluia Tone 6, Luke 3; no troparion and kontakion after the dismissal (the OCA file prints none).
- **The Great Blessing of Waters** (`greatBlessingOfWaters`, assembler `assembleBlessingOfWaters`): right after the prayer behind the ambo, before "Blessed be the Name". The litany and the priest's prayers are in no held source: one rubric stands in their place.
- **Tyler:** on 12-13 Ryan said Tyler serves neither service on Theophany Eve; the services appear for every parish (no parish switch hides a service).
- Contract: `test/contracts/theophany-eve-services.test.js` (INV-1..7).

## Keep in sync

- `calendar/holy-week-services.js` (rules)
- `server-lib/search/service-catalog.js` (day rows and search)
- `server-lib/render/dashboard.js`
- `server-lib/routes/api-royal-hours.js` and `api-vesperal-liturgy.js`
- the audit rules HW5, V2–V5 (Holy Saturday only) and HW10 (all three psalm sets)
