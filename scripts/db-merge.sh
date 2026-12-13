#!/usr/bin/env bash
# Bring storage/oca.db up to date after a merge or a new migration file.
# Parallel lanes Phase 5, 2026-12-12.
#
#   scripts/db-merge.sh
#
# DB changes travel as storage/migrations/*.sql (text, merges like code), not
# as the binary oca.db (git cannot merge it). This script is the one step that
# turns merged .sql files into DB state:
#
#   1. Refuses while any process holds oca.db open (a server, a test run).
#   2. Checkpoints the WAL into the file, so no stale -wal frames can later be
#      replayed onto a different DB.
#   3. If oca.db is CONFLICTED (a branch committed the binary anyway), takes
#      the services lane's copy:
#        - on staging:                      --ours   (staging's DB)
#        - merging staging into a lane:     --theirs (staging's DB)
#      and drops the lane's binary edits. They must exist as a .sql file, or
#      they are lost — the script says so.
#   4. npm run migrate (stops and names the file on the first failure).
#   5. Checkpoints again.
#   6. Raphaela parish layer: if the migration changed stichera the generated
#      variable-sources/parish-texts/raphaela-menaion.json goes stale. Rebuilds
#      it where the corpus exists (main checkout); in a worktree (no corpus)
#      says the services lane must.
#   7. Staging the result:
#        - main checkout (services lane): git add oca.db (+ the layer JSON).
#        - worktree (code lane): leaves oca.db UNSTAGED. Code lanes commit the
#          .sql only; the pre-commit hook refuses an oca.db that differs from
#          staging's.
#
# Services lane, merging a lane branch:
#   git merge --no-ff --no-commit <branch> && scripts/db-merge.sh && git commit
# Any checkout, after writing a new migration:
#   scripts/db-merge.sh
# Code lane, taking staging's latest (its local oca.db is dirty from its own
# migrations, so git refuses the merge until that derived copy is dropped):
#   scripts/db-merge.sh --reset && git merge staging && scripts/db-merge.sh
#
#   --reset   worktree only: checkpoint, then restore oca.db to the branch's
#             committed copy and stop. Safe because a code lane's local DB is
#             derived (committed DB + migrations); db-merge re-applies them.
#
# DB_MERGE_STAGING_BRANCH overrides "staging" (used by the Phase 5 sandbox test).
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
DB=storage/oca.db
STAGING_BRANCH="${DB_MERGE_STAGING_BRANCH:-staging}"
GIT_DIR=$(git rev-parse --git-dir)
COMMON_DIR=$(git rev-parse --git-common-dir)
if [ "$(cd "$GIT_DIR" && pwd -P)" = "$(cd "$COMMON_DIR" && pwd -P)" ]; then
  MAIN=1; WHERE="main checkout (services lane)"
else
  MAIN=0; WHERE="worktree (code lane)"
fi
BRANCH=$(git symbolic-ref --quiet --short HEAD || echo DETACHED)
RESET=0
for arg in "$@"; do
  case "$arg" in
    --reset) RESET=1 ;;
    -h|--help) sed -n '2,46p' "$0"; exit 0 ;;
    *) echo "db-merge: unknown argument $arg" >&2; exit 64 ;;
  esac
done

die() { echo "db-merge: STOPPED — $*" >&2; exit 1; }
checkpoint() {
  node -e '
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(process.argv[1]);
    const r = db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get();
    db.close();
    if (r.busy) { console.error("db-merge: checkpoint BUSY — something holds the DB"); process.exit(1); }
  ' "$DB"
}

echo "db-merge: ${WHERE}, branch ${BRANCH}"
[ -f "$DB" ] || die "no ${DB} here."

# 1. Nothing may hold the DB open.
if HOLDERS=$(lsof -t "$DB" "$DB-wal" 2>/dev/null) && [ -n "$HOLDERS" ]; then
  ps -o pid=,command= -p $(echo "$HOLDERS" | sort -u | tr '\n' ',' | sed 's/,$//') >&2 || true
  die "the processes above hold ${DB} open. Stop them (servers, test runs) first."
fi

# 2. Checkpoint the current file.
checkpoint

if [ "$RESET" = 1 ]; then
  [ "$MAIN" = 0 ] || die "--reset is for code lanes. In the main checkout oca.db holds real (services-lane) changes."
  git diff --cached --quiet -- "$DB" || die "${DB} is staged; unstage it first (git restore --staged ${DB})."
  git checkout -- "$DB"
  rm -f "$DB-wal" "$DB-shm"
  echo "db-merge: ${DB} restored to this branch's committed copy. Merge now, then run scripts/db-merge.sh."
  exit 0
fi

# 3. Resolve a binary conflict, if any.
if [ -n "$(git ls-files -u -- "$DB")" ]; then
  if [ "$BRANCH" = "$STAGING_BRANCH" ]; then
    SIDE=--ours
  elif [ -f "$GIT_DIR/MERGE_HEAD" ] \
       && [ "$(head -1 "$GIT_DIR/MERGE_HEAD")" = "$(git rev-parse "$STAGING_BRANCH")" ]; then
    SIDE=--theirs
  else
    die "${DB} is conflicted, but this is neither ${STAGING_BRANCH} nor a merge OF ${STAGING_BRANCH}. Resolve it by hand."
  fi
  git checkout "$SIDE" -- "$DB"
  rm -f "$DB-wal" "$DB-shm"
  git add "$DB"
  echo "db-merge: conflict resolved with ${STAGING_BRANCH}'s ${DB} (${SIDE})."
  echo "db-merge:   The other side's BINARY edits are dropped. Anything it changed must be in a"
  echo "db-merge:   storage/migrations/*.sql file, or it is lost. Compare with:"
  echo "db-merge:   node scripts/db-diff-tables.js --rev MERGE_HEAD   (or ORIG_HEAD)"
fi

# 4. Apply pending migrations.
if ! node scripts/migrate.js; then
  die "a migration failed (named above). Nothing after it ran. Fix the .sql and run this again."
fi

# 5. Checkpoint the result.
checkpoint

# 6. Raphaela parish layer.
set +e
node scripts/menaion-ingest/raphaela-parish-build.js --check >/dev/null 2>&1
RAPH=$?
set -e
case "$RAPH" in
  0) echo "db-merge: Raphaela layer current." ;;
  1)
    if [ "$MAIN" = 1 ]; then
      echo "db-merge: Raphaela layer stale after the migration -> rebuilding."
      node scripts/menaion-ingest/raphaela-parish-build.js >/dev/null \
        || die "Raphaela rebuild failed; run node scripts/menaion-ingest/raphaela-parish-build.js to see why."
      git add variable-sources/parish-texts/raphaela-menaion.json
    else
      echo "db-merge: WARNING — Raphaela layer is stale; this worktree cannot rebuild it."
    fi ;;
  3) echo "db-merge: Raphaela check SKIPPED (no corpus here). The services lane's db-merge rebuilds it after merging." ;;
  *) die "raphaela-parish-build.js --check exited ${RAPH}." ;;
esac

# 7. Stage (services lane) or leave unstaged (code lane).
if git diff --quiet -- "$DB"; then
  echo "db-merge: ${DB} unchanged by migrations."
elif [ "$MAIN" = 1 ]; then
  git add "$DB"
  echo "db-merge: ${DB} staged. Commit it with the merge / the migration file."
else
  echo "db-merge: ${DB} updated locally and left UNSTAGED. Code lanes commit the .sql only;"
  echo "db-merge:   the services lane applies it to staging's DB when it merges this branch."
fi
