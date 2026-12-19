# Project: Antiochian Liturgy

**Goal:** Grow the one-date Antiochian Divine Liturgy demo into something an Antiochian parish can use every Sunday, without ever putting licensed texts in this public repo.
**Status:** parked for a future sprint · started 2026-12-13 · branch: staging (cut a lane worktree when the sprint starts)

## Context boundary
In scope: the jurisdiction-propers path, which swaps whole Liturgy sections per jurisdiction and date. That covers the `antiochian` overlays and the two text sources: git-ignored `local-sources/` (dev) and the private store (`JURISDICTION_PROPERS_DIR`, a Railway volume at `/data/jurisdiction-propers`, served only when `JURISDICTION_PUBLIC` lists the jurisdiction). The env-var bundle and the `?preview=` token were removed in GL-057.
Out of scope: the OCA base texts, the Tyler parish overlay, and the fixed-text cascade (`fixed-texts/translations/` beyond the two `antiochian*` overlays). Leave all of these alone.

## THE rule: licensed text never enters git
The texts come from AOCANA's Online Liturgical Guide. They carry Holy Transfiguration Monastery translations that the Archdiocese uses with permission, "not for redistribution", and the GitHub repo is **public**.
- Texts live only in `local-sources/` (git-ignored) or the private store on the Railway volume (GL-056 ruling). Before any commit, check with `git check-ignore -v local-sources/...`.
- Use no real text in tests, fixtures, docs, NOTES.md, or commit messages. Write synthetic placeholders.
- **Permission (2026-12-18): the Archdiocese AND HTM allow us to use the texts, including storing and converting them, on condition that we do not monetize.** So: no paywall, subscription, ads, paid tier or sale of anything carrying these texts, and no licensed text in git (the repo is public; the permission is to use, not to republish as open data). Serve them only from the private store.

## Key files
- `server-lib/overlays/jurisdiction-propers.js`: the whole mechanism. Its header comment documents the file shape (`sections`, `keep`, `keepPrefix`), the store and its fail-closed statuses.
- `server-lib/routes/api-liturgy.js`: the only caller.
- `test/contracts/jurisdiction-propers.test.js`: the contract test, which uses synthetic texts.
- `fixed-texts/translations/antiochian/`, `fixed-texts/translations/antiochian-aocana/`: the jurisdiction overlay and its AOCANA parent (fixed texts).
- `local-sources/antiochian/liturgy/2026-12-13.json`: the ONLY demo file, git-ignored. It has 12 sections, from First Antiphon through Dismissal.

## Related memory / docs
- [[project-antiochian-shadow-demo]]: what shipped on 12-12, the shadow link, the env vars, and where the texts came from
- [[jurisdiction-axis]]: the `kind: "jurisdiction"` overlays (oca/rocor/antiochian) and the picker pills
- [[project-translation-cascade]]: why the overlay cascade can't carry these texts (it covers fixed texts only)
- [[project-strategic-posture]]: the multi-jurisdiction north star this project serves

## Done when
- An Antiochian Sunday renders correctly for any date that has a source file, with no code change per date.
- The texts' licence status is settled in writing and recorded in NOTES.md.
- Antiochian practice that differs from OCA (antiphon refrains, the Third Antiphon, no Beatitudes) is asserted by position in a contract test and falsified.

## Notes
The running log is in NOTES.md, and the plan and open questions are in PLAN.md. Read both first.
