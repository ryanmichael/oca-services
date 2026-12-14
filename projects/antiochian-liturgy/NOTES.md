# Notes: Antiochian Liturgy

A running log, newest first. Record decisions **with the reason**, and record dead ends so nobody tries them again. **Quote no licensed text here.**

## 2026-12-14
- **Permission:** Ryan says they have written permission. **Still to record here:** who granted it (HTM, the Archdiocese, or both), what it covers (display, storing and converting, which books, Vespers and Orthros), who may see the texts, and the required attribution. It does not change the first rule: licensed text never enters this public repo.
- Built Phase 1 groundwork: a private store (`JURISDICTION_PROPERS_DIR`) served only to a jurisdiction in `JURISDICTION_PUBLIC` or with the preview token, and `scripts/antiochian-check.js` for a day's file. Neither variable is set anywhere yet.
- Converter: `node scripts/antiochian-convert.js <file.rtf>` turns a Guide "Liturgy Variables" file (`READ.rtf`) into a day's file. It fills Troparia, Kontakia, Prokeimenon, Epistle, Gospel and Dismissal, and drops the base list of troparia under the communion hymn. It stops on an unknown heading. Built from one file (12-20): expect feast days to have other shapes.
- That file has no antiphons, entrance hymn text, alleluia verses or communion hymn, so those stay OCA. The second communion hymn on 12-20 is OCA's too, and whether an Antiochian parish sings one or two is open.
- Downloaded with Ryan's OK: the 12-20 `READ.rtf`. It and the converted file are in `local-sources/` in the main checkout (git-ignored).
- The page shows no attribution or copyright notice for these texts yet; the converted file carries the notice in `_notice`.
- The booklet and parish book already read `/api/liturgy`, and the server-rendered page is Vespers only, so no other Liturgy surface needs the hook. A parish-book edition on env or store texts would need `JURISDICTION_PUBLIC` (it does not pass `preview`).

## 2026-12-13
- Ryan decided to keep the demo for a future sprint instead of discarding it.
- The demo worktree `.claude/worktrees/antiochian-demo` and branch `demo/antiochian-liturgy` were removed. The branch was already in main (`cbebbee`). The worktree held the only copy of the texts outside Railway, so the file was first copied, byte for byte, to the main checkout's `local-sources/antiochian/liturgy/2026-12-13.json` (git-ignored).
- The demo file's own `_license` says "local demo only, never commit or deploy". Even so, the 12-12 shadow link served it from production through an env var behind a token that isn't secret (`demo`). Recommendation: delete both `JURISDICTION_*` variables on staging and production now that the test is over. Ryan does this.
- Learned on 12-12/13: Antiochian Sunday antiphons are refrains only, with no psalm verses. The Third Antiphon is the resurrectional troparion. There are no Beatitudes. AOCANA's daily files never print the antiphons.
