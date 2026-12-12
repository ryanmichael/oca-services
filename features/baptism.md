# Feature: Holy Baptism and Chrismation

**Status:** built 2026-12-12 (not yet served from in church)
**Contract test:** `test/contracts/baptism.test.js`
**Route:** `GET /api/baptism`
**Assembler:** `assemblers/baptism.js`
**Texts:** `fixed-texts/baptism-fixed.json`
**UI:** a form view reached from SEARCH ("baptism", "chrismation", "godparent", …): age, Ablution & Tonsure, Churching

## Purpose

A one-off service the faithful attend and want to follow in a printed booklet.
Not calendar-bound: the only inputs are a few options (children or adults, Tonsure, Churching).

## Source

OCA Department of Liturgical Music, *Baptism — Text and Music* (2012),
`oca.org/PDF/Music/Baptism/baptism-service.pdf`. Wording as printed, including
its RSV Psalm 31, Romans 6:3-11 and Matthew 28:16-20. The book is written for
an infant; its rubrics are re-worded per `age` so they also read for an adult.

## Interface

```
GET /api/baptism
  ?age=child|adult        who answers and says the Creed: Sponsors | catechumens (default child;
                          the form defaults to adult)
  &tonsure=0              omit the Ablution and Tonsure (default: included, modern practice)
  &churching=1            add the Churching before the dismissal (child only)
  &date=YYYY-MM-DD        optional; heading only
  &pronoun=tt|yy &translation=<id> &format=html   as on every route
```

Deep link: `/?svc=baptism&age=adult`.

## Generic by design (decided 2026-12-12)

No names, genders or sponsors are entered: a parish may receive thirty at
once. The first version took names and inflected for them; it was asked for
generic instead. So:

- Prayers, petitions and the Many Years are in the **plural**, with `N.`:
  "I lay my hand upon Thy servants, N., who have been found worthy…"
  (`forms.plural`).
- Formulas said over **each** person (anointing, immersion, robe, tonsure,
  churching) print **once**, after an "Over each in turn" rubric, in the OCA
  book's own singular: "The servant of God, N., is baptized…", "That he (she)
  may walk…" (`forms.each`).
- Rubrics that differ for children and adults are `{child, adult}` objects.

## Order

Catechumenate (laying on of hands, three exorcisms, fourth prayer) →
Renunciation → Union with Christ → Creed → prayer → "Blessed is the Kingdom" →
Great Litany with baptismal petitions → Blessing of the Water → Blessing of
the Oil → Anointing → Triple immersion → Psalm 31 → Robe of light + troparion →
Chrismation prayer and seal → "As many as have been baptized" → Prokeimenon T3
→ Epistle → Gospel → [Ablution + Tonsure] → Augmented Litany → [Churching] →
Dismissal → Many Years.

## Booklet

Speakers: `sponsor` and `catechumens` are new speaker values (schema updated).
Priest and Reader prayers over 250 characters print one step down (`compact`),
the litany rule as usual. PRINT → booklet previously refused any service with
no date ("No service loaded.") — the Panikhida's booklet included; it now
passes the form's own query as `src`.

## Not modeled

- **Reception by Chrismation alone** of one already baptized — a different order.
- Hierarch names and the temple/day saints in the dismissal print as `[N.]`.
- Music: the OCA book's settings (Bakhmetev, Znamenny) are not carried.
