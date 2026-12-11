# Project: Choir sheet music (scans → digital music)

**Goal:** Turn the choir director's scanned music pages into digital scores (MusicXML, with MIDI and audio derived from them) so choir practice can be automated: per-voice rehearsal tracks for the coming week's services.
**Status:** planning only · started 2026-12-10 · branch: staging · no implementation yet

## Context boundary
In scope:
- the music pages of the choir packets (`docs/choir-packets/*/pdf/`, tagged `[music]` in `ocr/`);
- a catalog of unique musical settings;
- recognizing notes from the scans (OMR) and correcting them by hand;
- generating practice outputs;
- binding settings to service blocks via the existing choir-asset index.

Out of scope:
- service-text correctness. Words come from our renders; this project never edits liturgical text, the DB, or `fixed-texts/`.
- Byzantine neume notation.
- Akathists ([[feedback_ignore_akathist_services]]).
- Public redistribution of the music (see Rights).

Don't wander outside this without saying so.

## Key files
- `docs/choir-packets/<date>/pdf/` — the scans. **Gitignored: they exist only on Ryan's Mac.** Durable storage is step 0.
- `docs/choir-packets/<date>/manifest.json` — each sheet → service, apiDate, contentDate, apiUrl.
- `docs/choir-packets/<date>/ocr/*.txt` — per-page OCR, each page tagged `[text]`, `[music]` or `[blank]`. Lyrics on music pages come out hyphenated and noisy.
- `docs/choir-packets/index.json` + `scripts/choir-index-build.js` — the asset index (`assets`, `bindings`, `unbound`): which sheet/page serves which block.
- `server-lib/routes/api-choir-asset.js`, `server-lib/routes/api-choir-prep.js`, `server-lib/search/choir-assets.js` — serving and binding today. Practice outputs plug in here.
- `scripts/choir-ocr.js`, `scripts/choir-mail-fetch.js` — the intake pipeline that a conversion step would follow.

## Related memory / docs
- [[project_choir_document_permission]] — Connie's 2026-10-01 reuse grant, incl. third-party settings (the user's representation of it).
- [[project_choir_blast_google_sites]] — since 2026-10-14 the scans arrive as Google Sites/Drive links, not attachments.
- [[project_choir_mode]] / [[project_choir_mode_hymn_toggles]] — the choir-prep view practice tracks would live in.
- [[project_packet_diff_music_page_blindspot]] — music pages are invisible to packet-diff today. A note-level score would fix that as a side effect.
- [[project_choir_site_corpus_2026_08_29]] — the choir site's text corpus; Connie may also post music there.
- [[project_parish_st_john_damascus_tyler]] — the parish this serves first.
- `docs/choir-asset-addressing-design.md` — asset ids, binding, §5 permission and the "production has no copies" gap.
- `docs/choir-email-pipeline-design.md` — intake design.

## Done when
- Every music setting used in a month of Tyler services has a reviewed MusicXML in the catalog.
- The choir-prep view offers per-voice practice audio for each bound hymn.
- A new packet's intake reports which settings are already catalogued and which need converting.
- Conversion accuracy is measured on a held-out page set, not asserted. Each reviewed score records its source page sha and reviewer.

## Notes
Running log lives in NOTES.md. Plan + open questions in PLAN.md — read both first.
