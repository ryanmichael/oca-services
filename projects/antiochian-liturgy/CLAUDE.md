# Project: Antiochian Liturgy

**Goal:** Grow the one-date Antiochian Divine Liturgy demo into something an Antiochian parish can use every Sunday, without ever putting licensed texts in this public repo.
**Status:** active (agent rounds) · started 2026-12-13 · branch: staging (cut a lane worktree when the sprint starts)

## Context boundary
In scope: the jurisdiction-propers path, which swaps whole Liturgy sections per jurisdiction and date. That covers the `antiochian` overlays and the two text sources: git-ignored `local-sources/` (dev) and the private store (`JURISDICTION_PROPERS_DIR`, a Railway volume at `/data/jurisdiction-propers`, served only when `JURISDICTION_PUBLIC` lists the jurisdiction). The env-var bundle and the `?preview=` token were removed in GL-057.
Also in scope since 2026-12-19 (`design/any-date.md`): the seams the any-date work rides: the private fixed root (GL-058), the variable-source overlays (GL-119), the Menaion layer mechanism (GL-133, shared with Tyler's Raphaela layer: its render must stay byte-identical), and block source addresses (GL-134).
Out of scope: the OCA base texts and the Tyler parish overlay's content. Leave them alone; any shared-code change proves base and Tyler renders unchanged with a year diff.

## THE rule: licensed text never enters git
The texts come from AOCANA's Online Liturgical Guide. They carry Holy Transfiguration Monastery translations that the Archdiocese uses with permission, "not for redistribution", and the GitHub repo is **public**.
- Texts live only in `local-sources/` (git-ignored) or the private store on the Railway volume (GL-056 ruling). Before any commit, check with `git check-ignore -v local-sources/...`.
- Use no real text in tests, fixtures, docs, NOTES.md, or commit messages. Write synthetic placeholders.
- **Permission (2026-12-19, written reply from BOTH the Archdiocese and HTM): full permission to use HTM's whole liturgical library (Menaion, Octoechos, Triodion, Pentecostarion, Horologion, Psalter) and the Archdiocese's texts, for any date, for free ministry (Ryan: "free use of all as long as we use for free ministry"), on condition that we note their rights in their words, as ONE footnote at the end of each booklet or service page, never per section: "All rights and permissions owned by Antiochian Orthodox Christian Archdiocese of North America and of Holy Transfiguration Monastery."** (The notice lives in `server-lib/overlays/attribution.js`.) We keep the terms our request offered: non-commercial (no paywall, subscription, ads, paid tier or sale of anything carrying these texts), shown only as services for a day, never downloadable or published as open data, and **no licensed text in git** (the repo is public). Serve them only from the private store. The only text from another publisher in the plan is AHOS's *The Services of Initiation* (Baptism, GL-111).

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
A ticket's notes go in `notes/GL-NNN.md`, one file per ticket (`notes/README.md`); never add a ticket's entry to NOTES.md. The older log, rulings and permissions are in NOTES.md, and the plan and open questions are in PLAN.md. Read both first.
