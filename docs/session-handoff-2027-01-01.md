# Session handoff — 2027-01-01

Connie's blast of 2026-12-31 was pulled, reviewed against our renders, applied, and promoted. It covers the weekend of
2027-01-02/03 and the Theophany (2027-01-05 evening, 2027-01-06). Written in a cloud session, which could not write the local memory folder.

**State: main = staging = `2f3c6a6`, CI green on both, Railway production deploy succeeded (2027-01-01 04:54 UTC).**
This file and a one-line fix to the packet review are on `claude/magical-sagan-dt4e7v`, not merged.

## READ FIRST

1. **Nobody has looked at the live pages yet.** The cloud session could not reach gladsomelight.org. With Tyler selected, check:
   - 01-02 Vespers: "Lord, I Have Cried" opens "Behold the Enlightenment of the faithful!"; no Gordius in the hymns
   - 01-03 Liturgy: Malachi's kontakion at the Glory; Alleluia Tone 8
   - 01-06 Liturgy: the Great Blessing of Waters near the end
2. **Rebuilding the Raphaela layer may change Saturday's hymns.** It was not rebuilt (the corpus is only on your computer), and
   the renders were checked against the sheets without it. A rebuild may pair Raphaela wording with the new 01-03 stichera.
   Rebuild, then compare 01-02 Vespers with Connie's sheet before pushing. If it is close to Saturday 6 PM, leave it until after.
3. **`scripts/db-merge.sh` stages `storage/oca.db`.** Before pulling staging, check `git status`: if your `oca.db` has local
   changes, git will refuse the pull or conflict. The DB change is also in `storage/migrations/2027-01-01-sunday-before-theophany-0103.sql`.

## When you sit down

```bash
git status                      # oca.db clean?
git checkout staging && git pull
scripts/db-merge.sh             # rebuilds the Raphaela layer if stale, and stages it
git diff --cached --stat
node server.js                  # compare 01-02 Vespers, Tyler, with the sheet
```

## By when

| When | What |
|---|---|
| Sat 01-02, 6 PM | Live check of Vespers. Ask Connie whether DL 01-03 p.11 (a Jan 2 Vespers sheet) is misfiled |
| Sun 01-03, 10 AM | Compare the two Alleluia verses (Ps 66:1–2) with your own book. The OCA order confirms the tone, not our wording |
| Tue 01-05, evening | Connie's answers on the Theophany (below) |

## Questions for Connie, and where each answer goes

Tyler's files are under `variable-sources/translations/st-john-damascus-tyler/`. All nine questions: `docs/choir-packets/2026-12-31/review.md`.

| Question | We print | If not, change |
|---|---|---|
| Matins exapostilarion, once or three times? | once | `menaion/january-06.json` → `matins.exapostilarion.repeat` |
| Blessing of Waters: "Let us the faithful" after the kontakion? | after | `great-feast-variants.json` → `theophany.postAmbonRite.order.closingSticheronLast` |
| Alleluia 01-06: Tone 4 (sheet) or Tone 1? | Tone 1 | add `theophany.alleluia` to `great-feast-variants.json` |
| Third Antiphon: house-of-Aaron verse out? | out, three verses | `theophany.antiphons.third.verses`, same file |

`test/contracts/theophany-packet-2027.test.js` pins some of these (INV-8 the Blessing's order, INV-9 the three verses); update it with the change.

## Commit arc

- `a7c45b3` the packet: weekend propers and Theophany fixes for all parishes; Connie's Theophany wording for Tyler; Blessing of Waters
  after the 01-06 Liturgy; audit rules L15/L20 now expect the Sunday Before's own tones on Jan 2–5
- `dc63845` merge to staging with the migration applied. **CI failed here**
- `a1dd76a` the fix: `choir-index-build.js` took the year of year-less filenames from today's date, so rebuilding on 2027-01-01 moved
  117 July 2026 sheets to 2027. The folder's year is now pinned, with a test
- `2f3c6a6` merge of that fix; promoted

## Deferred

- **Scans:** the six PDFs are git-ignored, so a pull does not bring them. Get them from the choir site (or this session's chat) and put them in
  `docs/choir-packets/2026-12-31/pdf/` under the names in `manifest.json`.
- **OCR:** not run (macOS only). With the scans in place, `npm run choir:ocr`; until then the packet-fidelity check does not measure this packet.
- **`corrections_log`:** not stamped for this packet (services lane only).
- **Baselines:** packet-diff, provenance, movable-projection and paschal-commemorations all report better than baseline. Refresh deliberately, or leave.
- **Seen, not fixed:** the list at the end of `review.md` (Ode 9 notes printed as if sung, no Gospel dialogue at Theophany Matins, the base entrance
  verse with an unsourced ending, and others). No GL tickets filed.

## Lanes

- `claude/magical-sagan-dt4e7v`: code merged and live; only this handoff is left. Merge it, then the branch can go.
- No worktrees left from this session.

## Cloud environment

Your Default environment now also allows `sites.google.com`, `drive.google.com`, `drive.usercontent.google.com` and `orthocal.info`.
To run the full gate there: `NODE_USE_ENV_PROXY=1` (Node ignores the proxy without it, and three contract tests fail), `sqlite3` installed,
and a Playwright browser matching the project's version.
