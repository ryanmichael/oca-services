# Plan — Choir sheet music (scans → digital music)

## Goal
When Connie's packet arrives, each singer can open the coming week's services and hear their own part. Each hymn should have a soprano, alto, tenor or bass track, with that voice brought forward and adjustable tempo, generated from the actual setting the choir will sing. Someone checks the music once per setting, and the setting is reused every week it recurs.

## What we have (measured 2026-12-10)
- 20 weekly packets since 2026-08-01, 65 PDFs, ~380 MB, plus ~21 files in older hand-named `docs/` folders.
- 720 OCR'd pages:
  - 462 `[music]`, 256 `[text]`, 2 `[blank]`.
- Music-page credits (OCR counts, so approximate):
  - L'vov/Bakhmetev ~170.
  - Common Chant ~130.
  - Russian Imperial / Court Chant ~90.
  - Znamenny ~40, Greek ~30, Obikhod ~26, Kievan 6.
  - Byzantine 2.
- © lines name the Orthodox Church in America on ~180 pages. Most of the corpus is **OCA Music Department engravings in western staff notation, mostly 4-part (SA treble / TB bass)**, which is the best case for optical music recognition (OMR).
- The words are already ours: every hymn's text is in the service render. **OMR only has to get the notes right.** Lyrics are aligned from our text, never trusted from OCR of a music page.

## Approach

**One canonical artifact per setting: a reviewed MusicXML file.** Everything else is generated from it: MIDI, per-voice audio, on-screen score.

```
scan page ─► page inventory ─► setting catalog (dedupe) ─► OMR draft ─► human review ─► MusicXML (canonical)
                                                                                         │
                       our service render (words) ──► lyric alignment ───────────────────┤
                                                                                         ▼
                                       MIDI ─► per-voice rehearsal audio ─► choir-prep view
```

Key design choices, to confirm in the spike:
1. **Catalog settings, not pages.** The same engraved settings recur every week: Common Chant responses, the L'vov/Bakhmetev troparia in each tone, Obikhod hymns. Convert a setting once and match recurrences by image hash and title. Expect ~462 pages to collapse to a much smaller set; measure it (step 2).
2. **Prefer born-digital sources over scans.** Ask Connie whether she has the original PDFs, and check what the OCA Music Department publishes. A clean vector PDF recognizes far better than a photocopy carrying pen marks. Use scans as the fallback.
3. **OMR is a draft, never the answer.** A person corrects each setting once in a notation editor (MuseScore), and that review is what makes the score trustworthy. The same rule as the OCR sidecar: an index, never a source.
4. **Chant needs its own handling.** Obikhod / Common Chant recitative has long reciting notes carrying many syllables, often unbarred. OMR engines expect meter. Lyric alignment from our text is what makes these usable; the spike must include them.
5. **Practice output is generated, not stored by hand.** Per voice: the full mix with that part louder, and that part alone. Tempo control and looping happen in the browser player, not in rendered files.

## Steps
- [x] **0a. Back up the scans off this Mac:** done 2026-12-10, to Ryan's Google Drive, folder "Gladsome Light — choir scans backup" (private, not shared).
  - All 86 files through the 2026-12-10 packet.
  - 14 files over the connector's ~7.5 MB upload limit are stored as `NAME.partNNofMM` pieces; rejoin with `cat`.
  - `BACKUP-MANIFEST.txt` in the folder lists every file's sha256 and how to restore it.
  - **New packets are NOT backed up automatically.** Each intake must add its new files.
- [ ] **0b. Decide production storage** (object store or parish-admin upload), per `choir-asset-addressing-design.md` §5. Decision: Ryan.
- [ ] **1. Ask Connie for sources:** original PDFs, any Finale/Sibelius/MuseScore files, and whether a choir member would review scores.
- [ ] **2. Page inventory + dedupe estimate.** Hash every `[music]` page and group by setting (title line, tone, page-image similarity). Output: unique settings, pages per setting, and how many recur within a month. This sizes the whole project.
- [ ] **3. OMR spike** on ~12 pages chosen to span the hard cases:
  - a clean OCA 4-part page;
  - a pen-marked page;
  - a skewed photocopy;
  - unbarred Obikhod recitative;
  - Znamenny unison;
  - a multi-system page with verse repeats.

  Candidate engines (check current versions and licences at spike time):
  - Audiveris (open source, MusicXML out);
  - oemer and homr (open-source ML engines);
  - one commercial engine for comparison (e.g. Soundslice, PlayScore, ScanScore, SmartScore).

  Measure note/rhythm/pitch errors per page against a hand-corrected reference. Record the minutes of correction each page needs; that, not the raw accuracy, is the real cost.
- [ ] **4. Lyric alignment:** map our rendered hymn text (syllabified) onto the note stream. Use the OCR'd hyphenation from the music page only as a hint for where syllables break.
- [ ] **5. Catalog + storage format:** per setting, `setting.musicxml`, metadata (title, tone, composer/arranger, chant family, source page sha256 + packet, OMR engine, reviewer, review date), and bindings to service blocks reusing `index.json` asset ids.
- [ ] **6. Practice outputs:**
  - MIDI per voice.
  - Rehearsal audio rendered headless (e.g. MuseScore CLI or FluidSynth): all four voices, plus one track per voice with that part emphasized.
  - In-browser score rendering (e.g. Verovio or OpenSheetMusicDisplay) with playback.
- [ ] **7. Wire into choir prep:** `/api/choir-prep?date=` returns, per bound block, the setting id and its practice-track URLs. The choir-mode view gets a per-voice player.
- [ ] **8. Intake automation:** `choir:fetch` / `choir:index` report each new packet's music pages as *catalogued*, *recurring but unbound*, or *new: needs conversion*. A weekly "to convert" list replaces re-reading every page.
- [ ] **9. Side benefit:** feed note-level scores to packet-diff so music-heavy booklets stop scoring "0 pieces compared".

## Open questions
- **Where do scans and scores live in production?** Decide this with step 0. (Ryan)
- **Who reviews corrected scores?** Connie, a section leader, or Ryan. This bounds throughput. (Ryan / Connie)
- **Rights scope.** The 2026-10-01 grant is Ryan's account of Connie's permission, covering reuse of the documents. A MusicXML/audio rendering is a derivative of OCA-engraved (© OCA) and other settings.
  - Keep outputs behind the parish login.
  - Confirm before anything is public or shared beyond St John's.
  - Ask whether the OCA Music Department would give permission or source files directly. (Ryan)
- **Should MusicXML be committed to git?** It's text and diffable, but the repo's visibility matters for the rights question above. It may belong with the scans instead. (Ryan)
- **Voices:** strictly SATB, or also a melody-only track for unison Znamenny? Are octave-doubled parts common? (Connie)
- **Byzantine settings** (2 pages): skip, or link Connie's own recordings if she has them? (Connie)

## Verification
- OMR accuracy: per-page error counts on the held-out spike set, re-run whenever the engine or preprocessing changes.
- Catalog integrity: every bound block's setting has a reviewed MusicXML, and no binding points at an unreviewed draft. This becomes an audit rule.
- Practice output: a contract test that `/api/choir-prep?date=<a Saturday>` returns a track URL for each bound hymn, and that each URL serves audio.
- `npm run test:contracts` before any UI push. Sing-test one week with the choir before trusting it.
