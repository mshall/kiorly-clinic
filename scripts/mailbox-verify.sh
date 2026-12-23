#!/usr/bin/env bash
# Read-only audit: every mailbox file on origin/main must have a matching event comment on the events issue.
# Usage: scripts/mailbox-verify.sh [--since YYYYMMDDTHHMMZ] [--issue N] [--all]
#   --since  only check files whose name timestamp is >= this (default 20261222T1600Z = first event comment on #418, 22 Dec 2026)
#   --all    check every file (older ones predate notify and will all be missing)
# Matching is by file base name inside the comment (notify posts "file: <path>"), so absolute or relative paths both match.
# Exit: 0 all matched, 1 some missing (printed), 2 gh/git failure (cannot verify). Never writes to the repo, never posts.
# See _docs/agent-mailbox/README.md section 3b for the failure modes this detects.
set -euo pipefail
SINCE="20261222T1600Z"; ISSUE=418; REPO="mshall/kiorly-clinic"; DIR="_docs/agent-mailbox"
while [ $# -gt 0 ]; do case "$1" in
  --since) SINCE="${2:?}"; shift;; --issue) ISSUE="${2:?}"; shift;; --all) SINCE="";;
  *) echo "unknown arg $1" >&2; exit 2;; esac; shift; done
cd "$(git rev-parse --show-toplevel)"
git fetch -q origin main || { echo "[verify] git fetch failed" >&2; exit 2; }
command -v gh >/dev/null || { echo "[verify] gh not installed" >&2; exit 2; }
STATE="$(gh api "repos/$REPO/issues/$ISSUE" --jq '.state + " " + (.comments|tostring)' 2>&1)" || { echo "[verify] cannot read $REPO#$ISSUE (gh auth, rate limit or wrong issue): $STATE" >&2; exit 2; }
case "$STATE" in open*) ;; *) echo "[verify] WARNING: $REPO#$ISSUE is not open ($STATE); subscribers may not be notified" >&2;; esac
BODIES="$(gh api --paginate "repos/$REPO/issues/$ISSUE/comments?per_page=100" --jq '.[].body' 2>&1)" || { echo "[verify] comments fetch failed: $BODIES" >&2; exit 2; }
checked=0; missing=0
while IFS= read -r f; do
  name="${f##*/}"
  case "$name" in *.md) ;; *) continue;; esac
  [ "$name" = README.md ] && continue
  ts="${name%%-*}"
  case "$ts" in [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T*Z) ;; *) continue;; esac
  cmp="${ts/#2027/2026}"   # some files carry a mistyped 2027 year prefix; compare as 2026 and note it
  if [ -n "$SINCE" ] && [[ "$cmp" < "$SINCE" ]]; then continue; fi
  [ "$cmp" != "$ts" ] && echo "NOTE     $name has a 2027 year prefix (typo for 2026?); matched by base name anyway"
  checked=$((checked+1))
  if ! grep -qF -- "$name" <<<"$BODIES"; then
    missing=$((missing+1)); echo "MISSING  $f  (no event comment on #$ISSUE; author runs: scripts/mailbox-notify.sh $f)"
  fi
done < <(git ls-tree -r --name-only origin/main -- "$DIR" | sort)
echo "[verify] checked $checked file(s) since ${SINCE:-the beginning}: $missing missing, issue state: $STATE"
[ "$missing" -eq 0 ]
