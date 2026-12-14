# Feature: Route pronoun (the parish register reaches every service)

**Status:** fixed 2026-12-13
**Contract test:** `test/contracts/route-pronoun.test.js` (in process, no port)

## Purpose

Each service is rendered in one register: Thee/Thy (`tt`) or You/Your (`yy`). An explicit `?pronoun=` wins; it is sent when the visitor chooses one in Settings → Texts. Otherwise the chosen parish's `defaultPronoun` rubric decides, through its extends chain. With neither, the register is `tt`.

The Liturgy, Vespers, Vigil and Matins have always used `resolvePronoun()`. Fourteen other routes read `q.pronoun` themselves and fell back to `tt`:
- Panikhida, Baptism, Typika, Akathist of Thanksgiving, choir prep;
- the Presanctified Liturgy, the Vesperal Liturgy and the Royal Hours;
- Kneeling Vespers;
- Bridegroom Matins, the Passion Gospels and the Lamentations;
- the Paschal Hours and the Pascha collection.

That was harmless while the client sent `pronoun=` on every request. It stopped doing so with the texts picker (texts-picker INV-20, `features/parish-switcher.md`), and from then on a You/Your parish would have got Thee/Thy at every one of those services.

## Interface

`routePronoun(q)` in `server-lib/overlays/route-pronoun.js` = `resolvePronoun(q, getOverlayRubrics(resolveTranslation(q)))`. Every route that renders a service calls it.

## Invariants

- **INV-1** No file in `server-lib/routes/` reads `q.pronoun` itself.
- **INV-2** `routePronoun`: an explicit pronoun wins, then the parish default, then `tt`.
- **INV-3** A fixture parish at `yy` gets the same Panikhida and Baptism with no `pronoun=` as with `pronoun=yy`. The result differs from `pronoun=tt`, which shows the test can fail.

Falsified 2026-12-13: restoring the inline read in `api-panikhida.js` fails INV-1, which names the file, and INV-3.

## Keep in sync

A new service route must call `routePronoun(q)`. INV-1 fails if it reads `q.pronoun` instead.
