# Notes: Texts picker

## 2026-12-13: research and plan
- Audit: 11 listed choices in prod `/api/translations`. OCA, ROCOR/Jordanville (partly) and Myrrh-bearers change the words; Antiochian, AOCANA, Hapgood, HTM Boston and Default render the base; Serbian, Georgian and Julian are calendar only; GOA has no entries.
- Bug: the client always sends `&pronoun=` (default `tt`), and `resolvePronoun` lets it beat the parish's `defaultPronoun`. Inaudible today (Tyler = `tt`).
- UX consult chose Option 2 of 3. Pushback, adopted:
  - the OCA default is set in the client only, so audit baselines don't move;
  - Myrrh-bearers is labelled as OCA + Sunday hymns, not a church;
  - "Partly ready", not "Preview";
  - log lines, not DB counters (prod DB writes don't survive a deploy).
- Coordination: `projects/antiochian-liturgy` PLAN asks "how a parish selects it: the antiochian pill…". This project retires the pill; Antiochian becomes Coming until that project's licence step lands, then flips to `ready` in `churches.js`.
