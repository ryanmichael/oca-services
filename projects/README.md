# Projects — focused per-feature workspaces

Each `projects/<slug>/` is a self-contained workspace for one feature, created by the `new-project` skill (`/new-project <name>`). A folder holds:

- **`CLAUDE.md`** — the scoped context boundary. Claude Code loads it *on top of* the repo-root `CLAUDE.md` when working with files in that folder, so a session stays focused on the feature.
- **`PLAN.md`** — goal, approach, step checklist, open questions.
- **`NOTES.md`** — running decision/finding log.

To resume a project, say *"we're working on `projects/<slug>`"* — the session reads that folder's `CLAUDE.md` + `PLAN.md` first.

When a feature ships, the `session-handoff` skill distills the folder into a durable memory file + a `MEMORY.md` line; the folder is then marked `done` below (or removed — its knowledge lives in memory).

## Active

<!-- new-project appends here: - [Title](slug/) — goal · started YYYY-MM-DD · status: active -->
- [Choir sheet music](choir-sheet-music/) — turn the choir's scanned music pages into MusicXML + per-voice practice tracks · started 2026-12-10 · status: planning
- [Parallel lanes](parallel-lanes/) — let 3–4 Claude sessions work the repo at once without colliding on oca.db, ports, or the push gate · started 2026-12-12 · status: active
- [Antiochian Liturgy](antiochian-liturgy/) — grow the one-date Antiochian Liturgy demo into every-Sunday use; licensed texts never enter git · started 2026-12-13 · status: parked

## Done

<!-- move an entry here (status: done) when the feature ships and is distilled to memory -->
- [Texts picker](texts-picker/) — one sheet chooses the texts; only real choices listed (the OCA one row, Myrrh-bearers its Sunday-hymns sub-choice); Settings → Texts shows each value's source · started 2026-12-13 · shipped 2026-12-13 (`46fc2a6`) · status: done · memory: `project_texts_picker.md`
