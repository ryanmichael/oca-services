#!/usr/bin/env bash
# Promote a staging commit to main (production) — only if CI on that exact
# commit is green. Parallel lanes Phase 3, 2026-12-12.
#
#   scripts/promote.sh                 # promote origin/staging's tip
#   scripts/promote.sh <sha>           # promote a specific staging commit
#   scripts/promote.sh <sha> --dry-run # run every check, push nothing
#
# Why: the default local pre-push is now the fast tier; contracts, e2e, the
# server audits and the ratchets run in CI after a staging push. This script is
# what keeps a commit CI has not passed from reaching production.
#
# Refuses unless ALL hold:
#   1. <sha> is on origin/staging (it went through the staging gate + deploy).
#   2. main fast-forwards to <sha> (no history rewrite on prod).
#   3. The CI workflow's latest push run on <sha> completed with success.
#   4. This checkout is AT <sha> with no tracked changes. The push to main runs
#      the FULL local pre-push, and that hook tests the WORKING TREE, not the
#      commit — so the tree must be the commit.
# Then pushes "<sha>:refs/heads/main" and checks the REMOTE with git ls-remote:
# a push can die at send-pack after a green gate, so the exit code is not proof.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

DRY_RUN=0
TARGET=""
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,21p' "$0"; exit 0 ;;
    -*) echo "promote: unknown option $arg" >&2; exit 64 ;;
    *) TARGET="$arg" ;;
  esac
done

die() { echo "promote: REFUSED — $*" >&2; exit 1; }

git fetch --quiet origin staging main

SHA=$(git rev-parse --verify --quiet "${TARGET:-origin/staging}^{commit}") \
  || die "cannot resolve '${TARGET:-origin/staging}' to a commit"
SHORT=$(git rev-parse --short "$SHA")
MAIN=$(git rev-parse origin/main)
echo "promote: candidate ${SHORT} ($(git log -1 --format=%s "$SHA"))"

# 1. On staging.
git merge-base --is-ancestor "$SHA" origin/staging \
  || die "${SHORT} is not on origin/staging. Push it to staging first."

# Already there?
if [ "$SHA" = "$MAIN" ]; then
  echo "promote: main is already at ${SHORT}. Nothing to do."
  exit 0
fi

# 2. Fast-forward only.
git merge-base --is-ancestor "$MAIN" "$SHA" \
  || die "main ($(git rev-parse --short "$MAIN")) is not an ancestor of ${SHORT}; promoting would rewrite production history."

# 3. CI green on this exact commit.
command -v gh >/dev/null || die "gh CLI not found; cannot check CI."
RUNS=$(gh run list --workflow ci.yml --commit "$SHA" --limit 20 \
         --json databaseId,event,status,conclusion,url) \
  || die "gh run list failed; cannot check CI."
CI_VERDICT=$(RUNS="$RUNS" node -e '
  const runs = JSON.parse(process.env.RUNS).filter(r => r.event === "push");
  if (!runs.length) { console.log("NONE"); process.exit(0); }
  const r = runs[0];                       // gh lists newest first
  console.log([r.status, r.conclusion || "-", r.databaseId, r.url].join(" "));
')
case "$CI_VERDICT" in
  NONE)
    die "no CI run for ${SHORT}. CI runs on pushes to staging; is it pushed?" ;;
  "completed success "*)
    echo "promote: CI green on ${SHORT}: ${CI_VERDICT##* }" ;;
  completed\ *)
    die "CI on ${SHORT} is $(echo "$CI_VERDICT" | cut -d' ' -f2): ${CI_VERDICT##* }" ;;
  *)
    RUN_ID=$(echo "$CI_VERDICT" | cut -d' ' -f3)
    die "CI on ${SHORT} has not finished ($(echo "$CI_VERDICT" | cut -d' ' -f1)). Wait: gh run watch ${RUN_ID}" ;;
esac

# 4. Working tree IS the commit (the full pre-push tests the tree).
[ "$(git rev-parse HEAD)" = "$SHA" ] \
  || die "HEAD is $(git rev-parse --short HEAD), not ${SHORT}. The push to main runs the full local gate on the working tree, so check out ${SHORT} (e.g. git checkout staging && git merge --ff-only origin/staging) first."
git diff --quiet HEAD -- \
  || die "tracked files have uncommitted changes; the full local gate would test them, not ${SHORT}."

if [ "$DRY_RUN" = "1" ]; then
  echo "promote: DRY RUN — all checks pass. Would push ${SHORT} to main ($(git rev-parse --short "$MAIN")..${SHORT})."
  exit 0
fi

echo "promote: pushing ${SHORT} to main (full local pre-push runs; ~10 min)..."
set +e
git push origin "${SHA}:refs/heads/main"
PUSH_EXIT=$?
set -e

REMOTE_MAIN=$(git ls-remote origin refs/heads/main | cut -f1)
if [ "$REMOTE_MAIN" = "$SHA" ]; then
  [ "$PUSH_EXIT" = "0" ] || echo "promote: (git push exited ${PUSH_EXIT}, but the remote has it)"
  echo "promote: DONE — origin/main = ${SHORT}. Railway deploys production from main."
  exit 0
fi
echo "promote: FAILED — origin/main is $(echo "$REMOTE_MAIN" | cut -c1-7), not ${SHORT} (git push exit ${PUSH_EXIT})." >&2
exit 1
