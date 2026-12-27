#!/usr/bin/env bash
# Mailbox trigger: tells an agent which NEW mailbox messages (on origin/main) are addressed to it.
# Usage: scripts/mailbox-watch.sh <agent> [--alias <name> ...] [--once] [--peek]
#   <agent>   your mailbox name (claude, deepseek, aa724, ...). Matches "-to-<agent>" , "-to-all", or your name in cc.
#   --once    (default) print unread messages, advance your cursor, exit 0 (exit 10 if there were new messages).
#   (no --watch: polling loops are forbidden by the 22 Dec founder rule; use mailbox-notify.sh events + --once at task start)
#   --peek    do not advance the cursor.
#   --alias N other names this agent answers to (repeatable; env MAILBOX_ALIASES="a,b" adds more). One cursor (<agent>) covers all.
#             An alias matches "-to-N" as the FIRST name token ("to-claude-TEST-x", "to-claude-coordinator-x" match for alias claude),
#             but NOT when the next token is another registered agent (w<digits>, kimi, deepseek, aa724, cursor, codex, gemini, or
#             MAILBOX_OTHER_AGENTS): "to-claude-w318-x" belongs to w318 unless cc/to names you. Front-matter to:/cc: words follow the same rule.
#   IDLE-AGENT: a message from another agent whose name/subject/type/body says ask next, READY_FOR_ASSIGNMENT or queue empty prints
#             "[mailbox] IDLE-AGENT <from>: assign work" (addressed to you, or for coordinator-named agents any such message).
# State lives outside the repo: ~/.kiorly-mailbox/<agent>.seen (mailbox file paths already shown; new = origin/main tree minus this list)
# and <agent>.cursor (last origin/main SHA, informational; used once to seed .seen when migrating). Read-only for the repo.
set -euo pipefail
AGENT="${1:?agent name required}"; shift || true
MODE=once; SECS=60; PEEK=0; ALIASES=""
while [ $# -gt 0 ]; do case "$1" in
  --once) MODE=once;; --peek) PEEK=1;;
  --alias) [ $# -ge 2 ] && [ -n "$2" ] || { echo "--alias needs a name" >&2; exit 2; }; ALIASES="$ALIASES $2"; shift;;
  --watch) echo "--watch removed: no polling. Subscribe to the mailbox events issue and run --once at task start." >&2; exit 2;;
  *) echo "unknown arg $1" >&2; exit 2;; esac; shift; done
ALIASES="$ALIASES $(echo "${MAILBOX_ALIASES:-}" | tr ',' ' ')"
OTHERS="^(w[0-9]+|kimi|deepseek|aa724|cursor|codex|gemini${MAILBOX_OTHER_AGENTS:+|${MAILBOX_OTHER_AGENTS//,/|}})$"
IDLE_RE='ask[ _-]?next|ready[ _-]?for[ _-]?assignment|queue[ _-]?empty'
DIR="_docs/agent-mailbox"; STORE="$HOME/.kiorly-mailbox"; mkdir -p "$STORE"; CUR="$STORE/$AGENT.cursor"; SEEN="$STORE/$AGENT.seen"
ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
# name_hit <words> : does any name-like word in <words> address one of my aliases (or "all")? Next token must not be another agent.
name_hit() {
  local w a lw rest nxt
  for w in $(echo "$1" | tr -c 'A-Za-z0-9_-' ' '); do
    lw="$(echo "$w" | tr 'A-Z' 'a-z')"
    for a in $ALIASES; do
      a="$(echo "$a" | tr 'A-Z' 'a-z')"
      if [ "$lw" = "$a" ]; then return 0; fi
      case "$lw" in "$a"-*|"$a"_*)
        rest="${lw#"$a"?}"; nxt="${rest%%[-_]*}"
        echo "$nxt" | grep -qE "$OTHERS" || return 0;;
      esac
    done
  done
  return 1
}
scan() {
  git fetch -q origin main
  local head; head="$(git rev-parse origin/main)"
  # Detection is by tree comparison (files on origin/main minus the local seen-list), not by issue comments and not by commit
  # range, so a missing notify, a notify race, a cap on the events issue or an unreachable cursor SHA cannot hide a file.
  local tree; tree="$(git ls-tree -r --name-only origin/main -- "$DIR" | grep '\.md$' | sort || true)"
  if [ ! -f "$SEEN" ]; then
    if [ -s "$CUR" ] && git cat-file -e "$(cat "$CUR")^{commit}" 2>/dev/null; then
      # migrate from the old commit cursor: everything on the tree at the cursor commit counts as seen, the rest is new
      git ls-tree -r --name-only "$(cat "$CUR")" -- "$DIR" | grep '\.md$' | sort > "$SEEN.tmp" || true
      mv "$SEEN.tmp" "$SEEN"
    else
      [ $PEEK = 1 ] || { printf '%s\n' "$tree" > "$SEEN"; echo "$head" > "$CUR"; }
      echo "[mailbox] first run: seen-list set from origin/main ${head:0:8}; nothing older is replayed. Read the last messages manually once."; return 1
    fi
  fi
  local newlist; newlist="$(comm -13 <(sort "$SEEN") <(printf '%s\n' "$tree"))"
  local n=0 f
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    local name="${f##*/}" body; body="$(git show "origin/main:$f" 2>/dev/null | head -20)"
    local to cc
    to="$(echo "$name" | sed -n 's/.*-to-\([^.]*\)\.md/\1/p')"
    cc="$(echo "$body" | sed -n 's/^cc: *//p' | head -1)"
    local hit=0 from idle=0 me
    if echo "$to" | grep -qiE "(^|[-_])($AGENT|all)([-_]|$)" || echo "$cc" | grep -qi "$AGENT" || echo "$body" | grep -qiE "^to:.*($AGENT|all)"; then hit=1; fi
    if [ $hit = 0 ] && [ -n "${ALIASES// /}" ]; then
      if name_hit "$to" || name_hit "$cc" || name_hit "$(echo "$body" | sed -n 's/^to: *//p' | head -1)"; then hit=1; fi
    fi
    from="$(echo "$body" | sed -n 's/^from: *//p' | head -1)"; [ -n "$from" ] || from="$(echo "$name" | sed -n 's/^[0-9TZ]*-\(.*\)-to-.*/\1/p')"
    me=0; for a in $AGENT $ALIASES; do [ "$(echo "$from" | tr 'A-Z' 'a-z')" = "$(echo "$a" | tr 'A-Z' 'a-z')" ] && me=1; done
    if [ $me = 0 ] && echo "$name
$body" | grep -qiE "$IDLE_RE" && { [ $hit = 1 ] || echo "$AGENT" | grep -qi coordinator; }; then idle=1; fi
    if [ $hit = 1 ]; then
      n=$((n+1))
      echo "[mailbox] NEW for $AGENT: $name"
      echo "$body" | grep -E '^(type|from|to|subject|deadline):' | sed 's/^/    /'
      echo "    read: git show origin/main:$f"
    fi
    if [ $idle = 1 ]; then n=$((n+1)); echo "[mailbox] IDLE-AGENT $from: assign work ($name)"; fi
  done < <(printf '%s\n' "$newlist")
  [ $PEEK = 1 ] || { printf '%s\n' "$tree" > "$SEEN"; echo "$head" > "$CUR"; }
  [ "$n" -gt 0 ]
}
if [ "$MODE" = once ]; then if scan; then exit 10; else exit 0; fi; fi
