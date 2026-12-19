# Notes: Antiochian Liturgy

A running log, newest first. Record decisions **with the reason**, and record dead ends so nobody tries them again. **Quote no licensed text here.**

## 2026-12-19 — Full permission (Archdiocese AND HTM)
- **Reply to our 12-19 letters (Ryan):** both the Archdiocese and HTM give **full permission**: HTM's whole library (Menaion, Octoechos, Triodion, Pentecostarion, Horologion, Psalter) and the Archdiocese's texts, **any date**, stored and converted, on one condition: every page states their rights in their words: "All rights and permissions owned by Antiochian Orthodox Christian Archdiocese of North America and of Holy Transfiguration Monastery."
- **Ryan, later 12-19:** "We have free use of all as long as we use for free ministry, which we are." The rights note is **one general footnote at the end of the booklet, not in every section** (GL-122).
- We keep the terms our letters offered: non-commercial, private store, no download or bulk export, never in git. Still to file here: who signed and the date (keep the replies themselves outside the repo).
- Consequences: GL-116 done (licence); GL-117 decided GO (Ryan 12-19: "serve more parts of the liturgical year"), on the shared engine per the design note; GL-054 resolved KEEP with the notice (the 5 HTM places on the OCA side). What remains is sourcing, not permission: texts the Guide never printed exist only in HTM's books (GL-124, GL-132). Only AHOS's Baptism book is another publisher's (GL-111).

## 2026-12-19 — Scripture translation in the Guide
- **Gospel = RSV.** Luke 14:16, Luke 18:11 and John 17:1 in three 2026 READ files match the RSV exactly, and not ESV, NRSV, NKJV or KJV. RSV rights: National Council of the Churches of Christ, so NOT covered by the Archdiocese/HTM grant on its face.
- **Epistle:** one sample (2 Tim 3:10-15) is no standard Bible: a liturgical text, probably the Archdiocese's *Book of the Epistles*.
- Until the Archdiocese says how it holds the RSV (and whether that reaches us) or NCC grants it: reading references only (GL-118). Ryan did not know the translation (12-19).

## 2026-12-18
- **Permission granted (Ryan, 12-18, later the same day):** both the **Archdiocese and HTM** allow us to use the service texts, **including storing and converting them**, on condition that we **do not monetize**. Still worth filing here: the written grants themselves (who signed, date, any attribution wording). Consequences: Gladsome Light stays free for anything carrying these texts (no paywall, subscription, ads or sales); licensed text still never enters the public repo.
- **Permission (Ryan, 12-18):** the written permission reported on 12-14 came from the **Archdiocese** and covers **display only**. Not yet recorded: the grantor's name, date, exact wording, attribution required. Not covered: HTM's translations inside the Guide's files (the Archdiocese uses them under its own HTM permission, which does not pass to us; *Society of the Holy Transfiguration Monastery v. Archbishop Gregory of Denver*, 1st Cir. 2012), and storing or converting the files (ask the Archdiocese whether display includes them).
- Parity research done: `RESEARCH-parity.md` and `research/`. Phase plan in `PLAN.md`; tickets under GL-031 and the later phase milestones.
- The demo is no longer served: both `JURISDICTION_*` Railway variables were deleted on staging and production and both redeployed (18:35); `?preview=demo` returns OCA only on both (GL-023 done). A CLI variable delete does not redeploy, and a dashboard delete needs its staged change deployed.
- Branch `claude/antiochian-liturgy-p1` (`0704dae`: the 12-14 converter, check script and private store, and the 12-14 entry below) merged into staging 12-18 (GL-055). Reviewed on a trial merge: Liturgy and Vespers renders 2026-11-29..2027-01-31 identical for base, Tyler and Antiochian (both demo files applied on both sides); 14/14 tests, 5 falsifications each failed a test. `JURISDICTION_PUBLIC` and `JURISDICTION_PROPERS_DIR` are set on neither Railway environment, so the merge exposes nothing new.

## 2026-12-14
- **Permission:** Ryan says they have written permission. **Still to record here:** who granted it (HTM, the Archdiocese, or both), what it covers (display, storing and converting, which books, Vespers and Orthros), who may see the texts, and the required attribution. It does not change the first rule: licensed text never enters this public repo.
- Built Phase 1 groundwork: a private store (`JURISDICTION_PROPERS_DIR`) served only to a jurisdiction in `JURISDICTION_PUBLIC` or with the preview token, and `scripts/antiochian-check.js` for a day's file. Neither variable is set anywhere yet.
- Converter: `node scripts/antiochian-convert.js <file.rtf>` turns a Guide "Liturgy Variables" file (`READ.rtf`) into a day's file. It fills Troparia, Kontakia, Prokeimenon, Epistle, Gospel and Dismissal, and drops the base list of troparia under the communion hymn. It stops on an unknown heading. Built from one file (12-20): expect feast days to have other shapes.
- That file has no antiphons, entrance hymn text, alleluia verses or communion hymn, so those stay OCA. The second communion hymn on 12-20 is OCA's too, and whether an Antiochian parish sings one or two is open.
- Downloaded with Ryan's OK: the 12-20 `READ.rtf`. It and the converted file are in `local-sources/` in the main checkout (git-ignored).
- Attribution (GL-067, 12-18): every render carrying Antiochian text (a swapped propers section, or pew-book fixed text) prints a notice after the service on the page, booklet and Parish Book, and each such block's provenance names its source (the Guide date file's `_source`, or "Antiochian pew book"), never OCA. The wording is ONE constant in `server-lib/overlays/attribution.js`, a PLACEHOLDER until the grants' attribution wording is filed here. The Guide's own `_notice` (one personal copy only) is deliberately not printed. Spec: `features/attribution-notice.md`.
- The booklet and parish book already read `/api/liturgy`, and the server-rendered page is Vespers only, so no other Liturgy surface needs the hook. A parish-book edition on env or store texts would need `JURISDICTION_PUBLIC` (it does not pass `preview`).

## 2026-12-13
- Ryan decided to keep the demo for a future sprint instead of discarding it.
- The demo worktree `.claude/worktrees/antiochian-demo` and branch `demo/antiochian-liturgy` were removed. The branch was already in main (`cbebbee`). The worktree held the only copy of the texts outside Railway, so the file was first copied, byte for byte, to the main checkout's `local-sources/antiochian/liturgy/2026-12-13.json` (git-ignored).
- The demo file's own `_license` says "local demo only, never commit or deploy". Even so, the 12-12 shadow link served it from production through an env var behind a token that isn't secret (`demo`). Recommendation: delete both `JURISDICTION_*` variables on staging and production now that the test is over. Ryan does this.
- Learned on 12-12/13: Antiochian Sunday antiphons are refrains only, with no psalm verses. The Third Antiphon is the resurrectional troparion. There are no Beatitudes. AOCANA's daily files never print the antiphons.

## 2026-12-18 — GL-057: private store only
- `jurisdiction-propers.js` reads `local-sources/` (dev) and `JURISDICTION_PROPERS_DIR` only; the env bundle and `?preview=` token are gone (code, tests, front end). The store is read only for a jurisdiction `JURISDICTION_PUBLIC` lists.
- Fails closed and says why: `/api/liturgy` for a non-OCA jurisdiction carries `jurisdictionPropers.status` (`local`, `store`, `not-public`, `no-store`, `no-file`, `unreadable`) and `applied`.
- `/healthz` carries `jurisdictionPropers: { store: unset|mounted|missing, jurisdictions: { <jur>: { nextSundays: 4, withFile, missing: [dates] } } }` when either variable is set.
- Contract tests: `jurisdiction-propers.test.js` (loader), `jurisdiction-propers-store.test.js` (HTTP, listed), `church-list.test.js` INV-19e (HTTP, not listed). Synthetic text only.
- Provisioning the volume and setting the two variables is GL-121 (services lane). The two leftover demo Railway variables can be deleted: nothing reads them.
