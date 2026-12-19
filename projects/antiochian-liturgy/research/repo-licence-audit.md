# Repo licence audit (A4), 2026-12-18 — structure only, no text quoted
Tracked files with text labelled as Holy Transfiguration Monastery (HTM):
1. variable-sources/octoechos.json — 8 Sunday Beatitudes nodes, `source: htm-octoechos-sunday-beatitudes` (from saintjonah.org). Served on 37 of 49 Sundays (features/antiphon-translation-family.md); copied into calendar files e.g. variable-sources/calendar/2026-03-15.json.
2. server-lib/sources/liturgy-from-orthocal.js:38 MENAION_HYMN_OVERRIDES['Synaxis of All Saints'] — troparion + kontakion, `_source: 'HTM-Boston'`.
3. fixed-texts/variant-library/pre-communion-prayer.json — variant `htm` (~1.1 KB).
4. fixed-texts/variant-library/blessed-is-the-man.json — variant `htm-boston` (Boston Psalter, ~0.8 KB).
5. fixed-texts/translations/htm-boston/vespers-fixed.json — Psalm 1 verses (Boston Psalter), added 5846b39 2026-05-30.
Not found: AOCANA Guide text, antiochianprodsa URLs, in tracked files outside projects/antiochian-liturgy (local-sources/ is git-ignored, 2 files: 2026-12-13, 2026-12-20).
storage/oca.db: no source/translation column mentions htm/antioch (source_files has filename/date/pronoun/file_type only — provenance of DB rows NOT checked row-by-row).
Production: ?preview=demo still applies jurisdictionPropers with the AOCANA 12-13 file (checked 2026-12-18).
