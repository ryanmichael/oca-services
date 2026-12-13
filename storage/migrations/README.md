# storage/migrations — how DB changes travel

`storage/oca.db` is a git-tracked binary, and git cannot merge it. When two sessions each commit it, one side's changes are lost in the conflict. So **a committed DB change is a `.sql` file here**, which merges like code. Only the files are written by hand. The DB copy of each change comes from applying them.

The runner (`server-lib/storage/migrations.js`) applies every file not yet recorded in `_schema_migrations`, in filename order. It runs at every server boot and from `npm run migrate`. It **stops at the first failure and names it** (in the boot log, in `/healthz` → `migrations`, and with exit 1 from `npm run migrate`). Contract test `migrations.test.js` INV-1 applies every file to a copy of the committed DB, so a broken file fails `test:contracts` locally and in CI.

## Writing one

1. **Name it** `YYYY-MM-DD-<slug>.sql`, using today's date. Order is by filename, so a later file may rely on an earlier one.
2. **Explain it at the top.** Say what was wrong, the evidence (packet page, OCA order, rubric), and what the target shape is. See `2026-09-13-founding-forefeast-0913.sql`.
3. **Wrap data changes in `BEGIN; … COMMIT;`.** If a statement fails, the runner rolls the half-open transaction back, so the file leaves no trace and can be fixed and re-run.
4. **Target rows by what they ARE, not only by id**, when the id could differ in another copy of the DB. Use `WHERE id = 7801 AND text LIKE 'Rejoice, O Cross%'`, not `WHERE id = 7801` alone. Lanes branch from different staging commits.
5. **Never hard-code an id for a new row.** Another lane may have used it. Let `INTEGER PRIMARY KEY` assign it, and find the row afterwards with a subselect on its content.
6. **Apply it:** `scripts/db-merge.sh`. It refuses while a server or test run holds the DB. It migrates, checkpoints the WAL, and rebuilds the Raphaela layer if stichera changed and the corpus is present.
7. **Check it:** render the affected service before and after (`/api/service`, not just the audit), and run `npm run test:contracts`.

## Who commits what

| Where | Commits the `.sql` | Commits `oca.db` |
|---|---|---|
| **Services lane** (main checkout, `staging`) | yes | yes, with the `.sql`, after `scripts/db-merge.sh` |
| **Code lane** (a worktree) | yes | **never**. The pre-commit hook refuses an `oca.db` that differs from staging's. `db-merge.sh` leaves it unstaged. |

The services lane merges a code lane with:

```bash
git merge --no-ff --no-commit <branch> && scripts/db-merge.sh && git commit
```

If the branch committed `oca.db` anyway, `db-merge.sh` keeps **staging's** copy and says so. Any change that existed only in the branch's binary is lost unless it is also in a `.sql` file. `node scripts/db-diff-tables.js --rev MERGE_HEAD` shows which tables that branch's DB changed.

## Never

- **Edit a file that has already been applied on staging.** It is recorded and won't run again. Write a new file that corrects it.
- **Re-run `2026-08-29-n1-0718-0903-1011.sql`.** It would put Philip's Theotokion back on the Holy Fathers (see project memory `project_migrations_abort_silently`).
- Put a non-`.sql` file here and expect it to run. Only `*.sql` is read; this README is ignored.

## The exceptions (services lane only)

These DB writes stay direct and are committed by the services lane alone:

- **`corrections_log` rows and their `applied_commit` stamp** (the choir-correction skill). The stamp needs the commit's SHA, which a migration can't know in advance.
- **Parish-admin writes** (`parish_variant_picks`, `parish_settings_history`, `parish_rubrics`) made through the app or the choir-correction skill.

The pre-push hook never blocks on a DB change. It **warns** when a pushed range changes any table other than `_schema_migrations` / `corrections_log` and adds no `.sql` file. Admin writes therefore warn too. That's expected: the warning is there to make direct writes visible, not to forbid them.
