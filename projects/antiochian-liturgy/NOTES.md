# Notes: Antiochian Liturgy

A running log, newest first. Record decisions **with the reason**, and record dead ends so nobody tries them again. **Quote no licensed text here.**

## 2026-12-13
- Ryan decided to keep the demo for a future sprint instead of discarding it.
- The demo worktree `.claude/worktrees/antiochian-demo` and branch `demo/antiochian-liturgy` were removed. The branch was already in main (`cbebbee`). The worktree held the only copy of the texts outside Railway, so the file was first copied, byte for byte, to the main checkout's `local-sources/antiochian/liturgy/2026-12-13.json` (git-ignored).
- The demo file's own `_license` says "local demo only, never commit or deploy". Even so, the 12-12 shadow link served it from production through an env var behind a token that isn't secret (`demo`). Recommendation: delete both `JURISDICTION_*` variables on staging and production now that the test is over. Ryan does this.
- Learned on 12-12/13: Antiochian Sunday antiphons are refrains only, with no psalm verses. The Third Antiphon is the resurrectional troparion. There are no Beatitudes. AOCANA's daily files never print the antiphons.
