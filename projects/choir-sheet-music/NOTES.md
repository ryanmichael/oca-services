# Notes — Choir sheet music (scans → digital music)

Running log, newest first. Record decisions **with rationale** and dead-ends (so they aren't re-tried).

## 2026-12-10
- **Scans backed up to Google Drive (step 0a).**
  - Folder: "Gladsome Light — choir scans backup" in Ryan's My Drive, private.
  - Contents: 86 files, ~460 MB. 54 uploaded whole, 14 split into 29 pieces, and 18 files in old hand-named folders recorded as byte-identical duplicates of packet files.
  - Verified: every upload's Drive byte count matches the local file, and all 14 rejoined pieces reproduce the original sha256.
  - **Dead-end:** the Drive connector rejects request bodies over ~10 MB, which is ~7.5 MB of raw file after base64. Its stated "10 MB limit" is the encoded size. That is why the large files are split.
  - Google Drive for Desktop isn't installed, so there was no sync-folder route.
- **Project opened, planning only.** Ryan asked whether we save Connie's service images and whether they could later be repackaged into a digital music format to automate choir practice.
- **Scans are saved, but only on Ryan's Mac.** `docs/choir-packets/*/pdf/` is gitignored, with no off-machine copy, and production has none. Making them durable is step 0, regardless of this feature.
- **Corpus measured from the OCR sidecars:**
  - 720 pages: 462 music, 256 text, 2 blank.
  - Credits are dominated by L'vov/Bakhmetev, Common Chant and Court Chant; © lines name the OCA on ~180 pages.
  - Conclusion: mostly OCA engraved staff notation, which suits OMR. Byzantine neumes appear on only 2 pages and are out of scope.
- **Decision: the words come from our renders, not the music page.** OMR only needs the notes. The OCR on music pages is hyphenated noise and must never be authored into anything (same rule as `choir-week` Step 3b).
- **Decision: one reviewed MusicXML per setting is the canonical artifact.** MIDI, audio and the on-screen score are generated from it. Settings recur weekly, so the catalog dedupes and the review cost is paid once per setting.
- **Rights:** the 2026-10-01 grant is Ryan's account of Connie's permission to reuse the documents. A digital rendering is a derivative of OCA-engraved (©) settings. Keep outputs parish-internal until confirmed.
- Branch: staying on `staging` (planning docs only).
