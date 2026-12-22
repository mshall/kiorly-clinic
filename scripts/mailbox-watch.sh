#!/usr/bin/env bash
# Mailbox trigger: tells an agent which NEW mailbox messages (on origin/main) are addressed to it.
# Usage: scripts/mailbox-watch.sh <agent> [--once | --watch [seconds]] [--peek]
#   <agent>   your mailbox name (claude, deepseek, aa724, ...). Matches "-to-<agent>" , "-to-all", or your name in cc.
#   --once    (default) print unread messages, advance your cursor, exit 0 (exit 10 if there were new messages).
#   --watch   loop (default 60s); print one block per new message, never exits. Use with a background/Monitor tool.
#   --peek    do not advance the cursor.
# Cursor lives outside the repo: ~/.kiorly-mailbox/<agent>.cursor (a commit SHA of origin/main). Read-only for the repo.
set -euo pipefail
AGENT="${1:?agent name required}"; shift || true
MODE=once; SECS=60; PEEK=0
while [ $# -gt 0 ]; do case "$1" in
  --once) MODE=once;; --peek) PEEK=1;;
  --watch) MODE=watch; if [ "${2:-}" ] && [[ "$2" =~ ^[0-9]+$ ]]; then SECS="$2"; shift; fi;;
  *) echo "unknown arg $1" >&2; exit 2;; esac; shift; done
DIR="_docs/agent-mailbox"; STORE="$HOME/.kiorly-mailbox"; mkdir -p "$STORE"; CUR="$STORE/$AGENT.cursor"
ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
scan() {
  git fetch -q origin main
  local head; head="$(git rev-parse origin/main)"
  if [ ! -s "$CUR" ]; then [ $PEEK = 1 ] || echo "$head" > "$CUR"; echo "[mailbox] first run: cursor set to ${head:0:8}; nothing older is replayed. Read the last messages manually once."; return 1; fi
  local base; base="$(cat "$CUR")"; [ "$base" = "$head" ] && return 1
  local n=0 f
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    local name="${f##*/}" body; body="$(git show "origin/main:$f" 2>/dev/null | head -20)"
    local to cc
    to="$(echo "$name" | sed -n 's/.*-to-\([^.]*\)\.md/\1/p')"
    cc="$(echo "$body" | sed -n 's/^cc: *//p' | head -1)"
    if echo "$to" | grep -qiE "(^|[-_])($AGENT|all)([-_]|$)" || echo "$cc" | grep -qi "$AGENT" || echo "$body" | grep -qiE "^to:.*($AGENT|all)"; then
      n=$((n+1))
      echo "[mailbox] NEW for $AGENT: $name"
      echo "$body" | grep -E '^(type|from|to|subject|deadline):' | sed 's/^/    /'
      echo "    read: git show origin/main:$f"
    fi
  done < <(git diff --name-only --diff-filter=A "$base" "$head" -- "$DIR" | sort)
  [ $PEEK = 1 ] || echo "$head" > "$CUR"
  [ "$n" -gt 0 ]
}
if [ "$MODE" = once ]; then if scan; then exit 10; else exit 0; fi; fi
while true; do scan || true; sleep "$SECS"; done
