# Plan: Antiochian Liturgy

## Goal
An Antiochian parish opens Gladsome Light on any Sunday and gets its own Divine Liturgy: its antiphons, troparia, kontakia, prokeimenon, readings and dismissal, in the translation it uses.

## Where it stands (2026-12-13)
- **Built and on main since 12-12** (`2265b04`, `cbebbee`). `jurisdiction-propers.js` replaces whole Liturgy sections per jurisdiction and date. The texts come from the git-ignored `local-sources/` folder (in dev) or from `JURISDICTION_PROPERS_GZ_B64` (deployed), and the deployed path only answers a request whose `?preview=` matches `JURISDICTION_PREVIEW_TOKEN`.
- **One date exists:** 2026-12-13. A member of an Antiochian parish tested it at Liturgy that morning.
- **Still OCA in that demo:** the alleluia verses, the communion hymn, the litanies, and the hierarch's name in the commemorations.
- **The demo worktree and branch were removed on 12-13.** Nothing was lost: the code is on main, and the text file was copied to the main checkout's `local-sources/`.

## Steps
- [ ] **Licence first.** Ryan reports written permission (2026-12-14); its terms still need recording in NOTES.md. Ask HTM, through the Archdiocese, for written permission to display the texts. The contact is Fr. Peter Samore, OLG@antiochian.org. Record the answer in NOTES.md. Until it comes, the texts stay local only.
- [ ] Decide the source pipeline. AOCANA publishes one RTF per date ("Divine Liturgy Variables on …"), and its daily files never print the antiphons. Write a converter from RTF to the `sections` JSON. Run it locally and write its output only to `local-sources/`.
- [ ] Antiphon refrains: find a parish or Archdiocese source that covers every Sunday. The 12-13 demo took them from one parish's web page.
- [ ] Fill the sections that are still OCA: the alleluia, the communion hymn, and the hierarch's name.
- [ ] Turn the Antiochian structural rules into contract assertions: antiphons are refrains only, the Third Antiphon is the resurrectional troparion, and there are no Beatitudes. Assert by position, and falsify each one.
- [ ] Decide how a parish selects it: the `antiochian` jurisdiction pill, a parish overlay, or both.
- [ ] Only after permission: serve the texts from a deployed server, either the env var with a real secret token or a store that is not git.

## Open questions
Researched 2026-12-14 for all services: [RESEARCH-all-services.md](RESEARCH-all-services.md) has the findings, a phased plan, and the questions only Ryan or the Archdiocese can answer.
- Licence: will HTM allow display (Ryan, via the Archdiocese)?
- Which parish or parishes is this for, and do they use AOCANA texts verbatim?
- Is Matins or Vespers wanted, or the Liturgy only?

## Run it locally
The file in `local-sources/antiochian/liturgy/` is enough. Start the server and open
`/?date=2026-12-13&svc=liturgy&translation=antiochian` (no token is needed locally).

## Verification
- npm run test:contracts   (`jurisdiction-propers.test.js`)
- Render the date with and without the source file: with no file, nothing should change.
