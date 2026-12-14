# Project: Texts picker

**Goal:** One place, the parish sheet, chooses whose texts a visitor prays with. The app never offers a choice that doesn't change the words. Settings → Texts shows Church / Language / Calendar, each with where its value comes from.
**Status:** done · started and shipped 2026-12-13 (LIVE `46fc2a6`) · two code lanes, merged and closed · knowledge in memory `project_texts_picker.md`

## Context boundary
In scope: the parish sheet, Settings → Texts, `/api/translations` (additive `churches` + parish fields), `/api/interest`, manifest `listed` flags, client pronoun/style provenance.
Out of scope: any text content, the cascade loader, `storage/oca.db`, parish-admin, the Antiochian demo mechanism (`projects/antiochian-liturgy`), and the server's default translation.

## THE rules
- **Stay in your lane's files.** PLAN.md → Lanes lists every file each lane owns. If you need another file, stop and ask; don't edit it.
- **The contract in PLAN.md is the only interface between lanes.** Change it only by editing PLAN.md and telling the other lane.
- `listed:false` hides an id; it never deletes one. Saved choices and `?translation=` links (the Antiochian `?preview=demo` link) must keep resolving.
- Assert positions and request URLs, not labels; falsify every new invariant ([[feedback_assert_structure_not_labels]]).
- UI change → `npm run test:contracts` + `npm run test:e2e` before handing back ([[project-custom-domain-gladsomelight]]). Two Inks: never grey or gold, no floating buttons, no badges or fills on rows.

## Key files
- `public/scripts/app.js`: `serviceUrl` (l.256), `renderParishOptions`, `maybeWelcome`, `renderServiceTextView`, `syncTranslationSummary`, `setTranslation`, `setPronoun`, print tail (~l.2420), Panikhida (~1665), Baptism (~1784), choir prep (~2354)
- `server-lib/overlays/manifest.js` `getTranslationManifests`; `server-lib/routes/api-translations.js`; `server-lib/assemble/pronouns.js` `resolvePronoun`; `server-lib/overlays/style.js` `resolveStyle`
- `features/parish-switcher.md` (INV-1..18); `test/contracts/parish-switcher.test.js` (port 3151)

## Related memory / docs
- [[project-parish-switcher]], [[version-picker-axes]], [[project-translation-cascade]], [[jurisdiction-axis]], [[old-style-axis]], [[project_modern_register_default]], [[project-strategic-posture]], [[feedback_parallel_lanes]]
- Design record: `front-end/mockups/translation-picker/proposal.html`

## Done when
- Every selectable non-parish choice renders different text from the base (INV-19). A Coming pick sends one beacon and saves nothing (INV-21).
- With nothing chosen, no request carries `pronoun=`/`style=` (INV-20). A parish's `defaultPronoun` reaches the page.
- `#view-service-text` is gone. Settings → Texts and the sheet are the only choosers (INV-7).
- Merged on staging, full gate green, promoted, worktrees removed, memory updated.

## Notes
Read PLAN.md (lanes, contract, invariants, decisions) and NOTES.md first.
