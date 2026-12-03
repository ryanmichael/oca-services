# Feature: Lazarus Saturday is not a fixed April 4 commemoration

**Status:** shipped 2026-12-03
**Contract test:** `test/contracts/lazarus-not-on-april-4.test.js`
**Ledger (restorable):** `audit/lazarus-0404-projection-removed.json`

Commemoration 668 "The Raising of Lazarus (Lazarus Saturday)" sat on FIXED 4-4,
because Lazarus Saturday fell on 2026-04-04. It was the first 4-4 commemoration
with a troparion and stichera, so it ranked principal every year. On Cross
Sunday 2027-04-04 the Liturgy sang the Lazarus troparion and kontakion, and the
04-03 eve named Lazarus as principal.

## Fix (DB)
- Comm 668 and its 4 troparia rows (tt/yy troparion and kontakion) are deleted. Lazarus Saturday Vespers is served from the Triodion (`lent.js` `generateLazarusSaturday`). Its **Liturgy is a separate open gap**: on 2027-04-24 the Liturgy prints St Savva's troparion, not Lazarus's, both before and after this fix.
- Stichera 7161–7165 are deleted. They were the Lenten Thursday service (scraped 2024-04-04) and are also in `blocks` under `lent.week.3.thursday`.
- Stichera 7166–7168 are Ven. Joseph the Hymnographer's own OCA stichera ("from the Menaion, for Ven. Joseph"; also in `blocks` `lent.week.5.friday`, the 2026-04-03 eve). They move to Joseph's comm 669 as orders 1–3. There they replace Lambertsen rows 9722–9724, the same three hymns. That gap-fill existed only because the OCA rows were mis-keyed.
- Tyler's Raphaela layer is rebuilt: its 3 Joseph entries re-anchor from the Lazarus title to Joseph.

## Invariants (tested)
- **INV-1:** 2027-04-04 Liturgy (base and Tyler): the troparion after the Resurrection troparion is not Lazarus's, no Lazarus text appears in Troparia/Kontakia/Communion, and the principal is not Lazarus.
- **INV-2:** the 2027-04-03 eve names Joseph the Hymnographer as principal.
- **INV-3:** the real Lazarus Saturday Vespers (2027-04-23 eve) still sings "By raising Lazarus".
- **INV-4:** the rule rejects the pre-fix Liturgy shape.

**Same class, open:** about 40 more 2026 movable-cycle commemorations sit on fixed
dates (e.g. 3-21 "4th Saturday of Great Lent", 4-5 Palm Sunday, 4-11 Great and
Holy Saturday, 4-17 Bright Friday). The 2027 Liturgy on 03-21 and 04-11 sings
them.
