# Antiochian Litia and Artoklasia (GL-076)

Contract: `test/contracts/antiochian-litia-artoklasia.test.js`. Rules from
`projects/antiochian-liturgy/research/other-services.md` §1 (the Archdiocese's
LITART insert and Saturday VESP sheets; the Typikon p.13). The `antiochian`
overlay turns the knob on in its manifest's `rubrics`; the base, Tyler and every
other overlay render unchanged (2026–2028 year diff: 0 base/Tyler changes).

## The rule

| | OCA (knob off) | Antiochian (`vespers.litiaArtoklasia`) |
|---|---|---|
| Litya / Litia | `The Litya`, after the head-bowing prayer, before the Aposticha | the same place, ONE section `Litia and Artoklasia` |
| Blessing of the loaves | `Blessing of Bread` after the Troparia | inside that one section, after the Litia |
| "Rejoice, O Virgin" | thrice (omitted at a Vigil, where the troparion is sung thrice) | ONCE, Tone 5, clergy and choir, while the loaves are censed |
| Psalm 33 | "Blessed be the Name", Psalm 33 read | the verse "Rich men have turned poor" as a troparion in Tone 7: clergy once, choir twice |
| Then | the Vigil blessing / dismissal | Vespers resumes with the Aposticha; the Vigil's hand-over to Matins sits under `Vigil Blessing` |

Texts are the base's own (`prayers.blessingTroparion`, `prayers.blessingOfBread`,
and `prayers.artoklasiaTroparion`, which is `liturgy-fixed.json` psalm-33 v10
verbatim). Only the order and the counts are Antiochian. No licensed text is in
the repo.

## Which evenings

1. **The render's own Litya days** (vigil and Litya rank, after the parish's
   `vespers.servesLitya` policy): the Litya is reshaped as above. The set of
   evenings does not change (2027: 24, 2026: 22, 2028: 22, all of them the
   evenings that had `The Litya` before).
2. **Any evening the Guide posts a Litia file for** — the Sundays the
   Archdiocese allows (the 2026 chart stars them) and the feast eves it posts a
   LITART insert for. The file's presence is the signal. The converter (GL-074) writes it to
   `antiochian/litia/<civil evening>.json`. The shared Vespers hook
   (`applyServicePropers` → `applyLitiaPropers`) reads it for every route that
   applies `vespers` propers (`/api/service`, `/service`, `/api/vigil`):
   - the render has the block → the file replaces it whole, in place;
   - it has none → the file's block goes in directly before the Aposticha
     (after the head-bowing prayer), unless the parish's `servesLitya` is not
     `always` (an optional Litia is then not added);
   - the knob is off (an overlay whose order keeps the OCA's two parts) → the
     file is skipped and reported, and the render is unchanged.
   The response's `jurisdictionPropers.litia` says `replaced`, `inserted` or
   `skipped` (with why).

## Not built here

- The chart's starred Sundays as data: not in the repo. Without a Guide file
  an ordinary Saturday evening has no Litia (the base has no Litia hymns for
  it either).
- Bright Week ("Christ is risen" in place of "Rejoice, O Virgin"): no base
  Litya day falls in Bright Week; a Guide file brings its own text.
- The title of an evening that gains a Litia only from a file stays
  "Great Vespers" (the page prints the block).
