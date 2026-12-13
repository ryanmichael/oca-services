#!/usr/bin/env bash
# Which lanes are open, and which are merged but not closed?  (parallel lanes Phase 6)
#
#   scripts/lanes-status.sh
#
# Read-only. One line per git worktree:
#   branch · merged into staging? · commits not in staging · dirty files ·
#   a process running inside it (a dev server, a test run) · its port offset
# then the services lane's state: staging vs origin vs main, and CI on the tip.
#
# A lane is CLOSED only when merged AND its worktree removed AND its session
# archived (root CLAUDE.md, "Parallel Work"). "merged, still on disk" lines
# are what a handoff must list for the user to close. This script never
# removes anything.
set -uo pipefail

cd "$(git rev-parse --show-toplevel)"
MAIN_DIR=$(cd "$(git rev-parse --git-common-dir)/.." && pwd -P)
git fetch --quiet origin staging main 2>/dev/null || echo "(fetch failed — origin refs may be stale)"

printf '%-44s %-6s %5s %5s  %-20s %-8s %s\n' "WORKTREE / BRANCH" "MERGED" "AHEAD" "DIRTY" "RUNNING" "OFFSET" "STATE"
git worktree list --porcelain | awk '/^worktree /{p=substr($0,10)} /^branch /{print p "\t" substr($0,8)} /^detached/{print p "\tDETACHED"}' |
while IFS=$'\t' read -r WT REF; do
  BR=${REF#refs/heads/}
  [ "$(cd "$WT" && pwd -P)" = "$MAIN_DIR" ] && continue
  if [ "$BR" = DETACHED ]; then MERGED="-"; AHEAD="-"
  elif git merge-base --is-ancestor "$REF" staging 2>/dev/null; then MERGED=yes; AHEAD=0
  else MERGED=no; AHEAD=$(git rev-list --count "staging..$REF" 2>/dev/null || echo "?")
  fi
  DIRTY=$(git -C "$WT" status --porcelain --untracked-files=no 2>/dev/null | wc -l | tr -d ' ')
  RUNNING=""
  for PID in $(pgrep -f "node" 2>/dev/null); do
    CWD=$(lsof -a -p "$PID" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')
    case "$CWD" in "$WT"|"$WT"/*)
      CMD=$(ps -o command= -p "$PID" | awk '{for(i=1;i<=NF;i++) if ($i ~ /server\.js|--test|playwright/) {print $i; exit}}')
      RUNNING="${RUNNING}${CMD:-node}(${PID}) " ;;
    esac
  done
  # A worktree whose code predates port offsets (Phase 2) runs on the SHARED
  # base ports and collides with the main checkout's test runs.
  OFFSET=$(cd "$WT" && node test/_shared/port-offset.js --offset 2>/dev/null || echo "none")
  if [ "$AHEAD" != 0 ] || [ "$DIRTY" != 0 ] || [ -n "$RUNNING" ]; then STATE=open
  else STATE="closable?"; fi
  NAME="$(basename "$WT") [$BR]"
  printf '%-44s %-6s %5s %5s  %-20s %-8s %s\n' "${NAME:0:44}" "$MERGED" "$AHEAD" "$DIRTY" "${RUNNING:--}" "$OFFSET" "$STATE"
done

echo "  closable? = merged, clean, nothing running. A lane that has not committed yet looks"
echo "  the same: check its session is idle/archived before removing (git worktree remove)."
echo "  OFFSET none = predates per-worktree ports: shares the base test ports with this checkout."
echo
S=$(git rev-parse --short staging); OS=$(git rev-parse --short origin/staging 2>/dev/null || echo "?"); OM=$(git rev-parse --short origin/main 2>/dev/null || echo "?")
echo "services lane: staging ${S} · origin/staging ${OS} · origin/main ${OM}"
[ "$S" = "$OS" ] || echo "  staging is not pushed (local ${S} vs origin ${OS})"
if git merge-base --is-ancestor origin/staging origin/main 2>/dev/null; then echo "  prod = staging (nothing to promote)"
else echo "  $(git rev-list --count origin/main..origin/staging) commit(s) on staging not in prod — promote with scripts/promote.sh"; fi
git diff --quiet -- storage/oca.db || echo "  storage/oca.db has UNCOMMITTED changes in the main checkout"
if command -v gh >/dev/null; then
  CI=$(gh run list --workflow ci.yml --commit "$(git rev-parse origin/staging)" --limit 1 \
         --json status,conclusion,url --jq '.[0] | "\(.status) \(.conclusion // "-") \(.url)"' 2>/dev/null)
  echo "  CI on origin/staging: ${CI:-no run found}"
fi
