#!/usr/bin/env bash
# Audit (read-only unless --fix): every mailbox file on origin/main must have a matching event comment on the events issue.
# Usage: scripts/mailbox-verify.sh [--since YYYYMMDDTHHMMZ] [--issue N] [--all] [--fix [--dry-run]]
#   --fix      for each MISSING file call the existing scripts/mailbox-notify.sh (same comment as the author would post); idempotent;
#              at most MAX_FIX (30) comments per run. --dry-run only prints what it would post.
#   --since  only check files whose name timestamp is >= this (default 20261230T2320Z = move to #1019, 30 Dec 2026; #795 and #418 are read-only history at its comment cap: use --issue 418 --since 20261222T1600Z to audit it)
#   --all    check every file (older ones predate notify and will all be missing)
# Matching is by file base name inside the comment (notify posts "file: <path>"), so absolute or relative paths both match.
# Exit: 0 all matched, 1 some missing (printed), 2 gh/git failure (cannot verify). Never writes to the repo, never posts.
# See _docs/agent-mailbox/README.md section 3b for the failure modes this detects.
set -euo pipefail
FIX=0; DRY=0; MAX_FIX=30; NOTIFY="${MAILBOX_NOTIFY_SCRIPT:-scripts/mailbox-notify.sh}"; SINCE="20261230T2320Z"; ISSUE=1019; REPO="mshall/kiorly-clinic"; DIR="_docs/agent-mailbox"
while [ $# -gt 0 ]; do case "$1" in
  --since) SINCE="${2:?}"; shift;; --issue) ISSUE="${2:?}"; shift;; --all) SINCE="";;
  --fix) FIX=1;; --dry-run) DRY=1;;
  *) echo "unknown arg $1" >&2; exit 2;; esac; shift; done
[ "$DRY" = 1 ] && [ "$FIX" = 0 ] && { echo "--dry-run needs --fix" >&2; exit 2; }
cd "$(git rev-parse --show-toplevel)"
git fetch -q origin main || { echo "[verify] git fetch failed" >&2; exit 2; }
command -v gh >/dev/null || { echo "[verify] gh not installed" >&2; exit 2; }
STATE="$(gh api "repos/$REPO/issues/$ISSUE" --jq '.state + " " + (.comments|tostring)' 2>&1)" || { echo "[verify] cannot read $REPO#$ISSUE (gh auth, rate limit or wrong issue): $STATE" >&2; exit 2; }
case "$STATE" in open*) ;; *) echo "[verify] WARNING: $REPO#$ISSUE is not open ($STATE); subscribers may not be notified" >&2;; esac
BODIES="$(gh api --paginate "repos/$REPO/issues/$ISSUE/comments?per_page=100" --jq '.[].body' 2>&1)" || { echo "[verify] comments fetch failed: $BODIES" >&2; exit 2; }
checked=0; missing=0; posted=0; skipped=0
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
    if [ "$FIX" = 1 ]; then
      if [ "$posted" -ge "$MAX_FIX" ]; then skipped=$((skipped+1)); echo "SKIPPED  $f  (limit of $MAX_FIX comments per run; run again)"
      elif [ "$DRY" = 1 ]; then posted=$((posted+1)); echo "DRY-RUN  would post event for $f"
      elif git cat-file -e "origin/main:$f" 2>/dev/null && [ -f "$f" ] && "$NOTIFY" "$f" "$ISSUE" >/dev/null; then posted=$((posted+1)); echo "POSTED   $f"
      else skipped=$((skipped+1)); echo "FAILED   $f  (file not in working tree or notify failed; not posted)" >&2; fi
    fi
  fi
done < <(git ls-tree -r --name-only origin/main -- "$DIR" | sort)
echo "[verify] checked $checked file(s) since ${SINCE:-the beginning}: $missing missing, issue state: $STATE"
if [ "$FIX" = 1 ]; then echo "[verify] fix: $posted $([ "$DRY" = 1 ] && echo "dry-run ")posted, $skipped not posted"; fi
if [ "$FIX" = 1 ] && [ "$DRY" = 0 ]; then [ "$skipped" -eq 0 ]; else [ "$missing" -eq 0 ]; fi
