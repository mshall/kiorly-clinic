#!/usr/bin/env bash
# Event push for the agent mailbox. Run ONCE right after you pushed a mailbox file to origin/main.
# Usage: scripts/mailbox-notify.sh [--direct] [--via-bot] <mailbox-file-path> [issue-number]
# Default issue is 1019 (successor of #795, which neared the 2500-comment cap on 30 Dec 2026; #418 hit it on 27 Dec 2026). Both are read-only history: pass 795 or 418 explicitly to address them.
# Default delivery dispatches .github/workflows/mailbox-event.yml so the comment is authored by github-actions[bot].
# Agents share the mshall login, and GitHub does not notify that login about its own comments. --via-bot is the same default.
# --direct posts immediately as the current gh login. If the bot dispatch fails, the script falls back to that direct comment.
# Posts one metadata-only comment (from, to, type, subject, path, SHA) on the mailbox events issue.
# GitHub then notifies every subscriber; nobody polls. Needs: gh logged in. Never include findings, secrets or PHI in the subject.
set -euo pipefail
VIA_BOT=1; DIRECT=0; POS=()
for a in "$@"; do
  if [ "$a" = "--via-bot" ]; then VIA_BOT=1
  elif [ "$a" = "--direct" ]; then DIRECT=1
  else POS+=("$a")
  fi
done
if [ "$DIRECT" = 1 ]; then VIA_BOT=0; fi
set -- "${POS[@]+"${POS[@]}"}"   # default and --via-bot post through the mailbox-event workflow as github-actions[bot]
F="${1:?mailbox file path required}"; ISSUE="${2:-1019}"; REPO="mshall/kiorly-clinic"
[ -f "$F" ] || { echo "file not found: $F" >&2; exit 2; }
# Disclosure guard (opt-in by file presence; D-V). The denylist of distinctive terms lives OUTSIDE the repo (never commit it):
# default ${HOME}/.config/kiorly/mailbox-denylist.txt, or set KRIP_DENYLIST. One term per line, '#' comments. If the file name or
# the subject contains a listed term (case-insensitive), nothing is posted (exit 3). The matched term is never printed.
# Override for a reviewed false positive: MAILBOX_NOTIFY_ALLOW_DENYLIST=1. Absent file = no change in behaviour.
DENY="${KRIP_DENYLIST:-${HOME:-/nonexistent}/.config/kiorly/mailbox-denylist.txt}"
if [ -f "$DENY" ] && [ "${MAILBOX_NOTIFY_ALLOW_DENYLIST:-0}" != "1" ]; then
  SUBJ_CHECK="$(basename "$F") $(sed -n 's/^subject: *//p' "$F" | head -1)"
  n=0; while IFS= read -r term || [ -n "$term" ]; do
    n=$((n+1)); case "$term" in ''|'#'*) continue;; esac
    if printf '%s' "$SUBJ_CHECK" | grep -qiF -- "$term"; then
      echo "BLOCKED: the file name or subject matches line $n of the private disclosure denylist. Use a generic subject (see KRIP DISCLOSURE HYGIENE in AGENT_COMMON_RULES.md) and rename the file. Override only after review: MAILBOX_NOTIFY_ALLOW_DENYLIST=1" >&2; exit 3
    fi
  done < "$DENY"
fi
# Pushed-file guard (30 Dec 2026; the notice twice preceded the push). Before ANY post (bot dispatch or direct comment) the file must
# be a regular (non-symlink), readable, non-empty .md directly inside <repo>/_docs/agent-mailbox/, and be on origin/main with the same
# blob as the working file. Otherwise exit 4 with one fixed message and post nothing: EVERY environment or lookup failure refuses
# (fail CLOSED): not a git repo, no origin, fetch failure or timeout, unreadable file, missing on origin/main, hash mismatch.
# One resolution (GABS = resolved real directory + file name; the hash, the front-matter read and the comment body all use it, never a raw relative $F): the directory of the file is resolved to its real path (symlinks followed) and decides everything below; git runs
# with -C against the repo that CONTAINS the file, so a temporary clone is verified against its own origin. MAILBOX_NOTIFY_SKIP_PUSH_CHECK=1
# skips only the repo/origin/blob checks (same switch as mailbox-send.sh); the directory, name and non-empty checks still apply.
# MAILBOX_NOTIFY_FETCH_TIMEOUT (seconds, default 60) bounds the fetch.
GUARD_MSG="NOT SENT: the mailbox file must be under _docs/agent-mailbox/, be non-empty, and be pushed to origin/main with identical content. Push it first, then run this once more."
guard_fail() { echo "$GUARD_MSG" >&2; exit 4; }
[ ! -L "$F" ] && [ -f "$F" ] && [ -r "$F" ] && [ -s "$F" ] || guard_fail   # non-empty only: 51 of the last 400 real files use bullet/bold or no front matter and must keep working
case "/$F/" in */../*) guard_fail;; esac   # no ".." component, even when it would resolve to the right file
GNAME="$(basename -- "$F")"
case "$GNAME" in *.md) ;; *) guard_fail;; esac
GDIR="$(cd "$(dirname -- "$F")" 2>/dev/null && pwd -P)" || guard_fail
[ "$(basename -- "$GDIR")" = agent-mailbox ] && [ "$(basename -- "$(dirname -- "$GDIR")")" = _docs ] || guard_fail   # a sub-directory fails here: its own name is not agent-mailbox
GREL="_docs/agent-mailbox/$GNAME"
GABS="$GDIR/$GNAME"   # THE resolved absolute path: every later read, hash or comparison uses this, never the raw $F (git -C resolves a relative path against the repo root, not the caller's cwd)
[ "$GABS" -ef "$F" ] || guard_fail   # the resolved path must be the very file the caller named
if [ "${MAILBOX_NOTIFY_SKIP_PUSH_CHECK:-0}" != "1" ]; then
  GROOT="$(git -C "$GDIR" rev-parse --show-toplevel 2>/dev/null)" || guard_fail
  GROOT="$(cd "$GROOT" 2>/dev/null && pwd -P)" || guard_fail
  [ "$GDIR" = "$GROOT/_docs/agent-mailbox" ] || guard_fail
  git -C "$GROOT" remote get-url origin >/dev/null 2>&1 || guard_fail
  git -C "$GROOT" fetch -q origin main >/dev/null 2>&1 & GFP=$!
  ( sleep "${MAILBOX_NOTIFY_FETCH_TIMEOUT:-60}"; kill "$GFP" 2>/dev/null ) >/dev/null 2>&1 & GWP=$!
  GFRC=0; { wait "$GFP"; } 2>/dev/null || GFRC=$?
  kill "$GWP" 2>/dev/null || true; wait "$GWP" 2>/dev/null || true
  [ "$GFRC" = 0 ] || guard_fail
  GHASH="$(git -C "$GROOT" hash-object -- "$GABS" 2>/dev/null)" || guard_fail
  GREMOTE="$(git -C "$GROOT" rev-parse "origin/main:$GREL" 2>/dev/null)" || guard_fail
  [ -n "$GHASH" ] && [ "$GHASH" = "$GREMOTE" ] || guard_fail
fi
if [ "$VIA_BOT" = 1 ]; then
  REL="$GREL"   # canonical repo-relative path from the guard resolution above (an absolute path from a temporary clone included)
  if gh workflow run mailbox-event.yml -R "$REPO" --ref main -f file="$REL" -f issue="$ISSUE" >/dev/null 2>&1; then echo "event dispatched via bot to $REPO#$ISSUE (comment appears shortly)"; exit 0; fi
  echo "dispatch failed; falling back to direct comment" >&2
fi
fm() { sed -n "s/^$1: *//p" "$GABS" | head -1; }
SHA="$(git -C "$GDIR" log -1 --format=%h -- "$GNAME" 2>/dev/null || true)"
BODY="MAILBOX $(fm type) | from $(fm from) | to $(fm to) | cc $(fm cc) | subject: $(fm subject) | file: ${GREL} | sha: ${SHA:-unpushed} | read: git fetch && git show origin/main:${GREL}"
gh issue comment "$ISSUE" -R "$REPO" -b "$BODY" >/dev/null && echo "event sent to $REPO#$ISSUE"
