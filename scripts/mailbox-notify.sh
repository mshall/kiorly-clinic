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
# be under _docs/agent-mailbox/, carry front matter with from/to/type/subject, and be on origin/main with the same blob as the working
# file. Otherwise exit 4 with one fixed message and post nothing. MAILBOX_NOTIFY_SKIP_PUSH_CHECK=1 skips only the origin/main check
# (same switch as mailbox-send.sh); a checkout with no origin remote cannot verify and continues with a warning.
GUARD_MSG="NOT SENT: the mailbox file must be under _docs/agent-mailbox/, have from/to/type/subject front matter, and be pushed to origin/main with identical content. Push it first, then run this once more."
guard_fail() { echo "$GUARD_MSG" >&2; exit 4; }
case "$F" in /*) GREL="$F"; case "$GREL" in */_docs/agent-mailbox/*.md) GREL="_docs/agent-mailbox/$(basename "$GREL")";; esac;; *) GREL="${F#./}";; esac
case "$GREL" in _docs/agent-mailbox/*.md) ;; *) guard_fail;; esac
case "${GREL#_docs/agent-mailbox/}" in */*|*..*) guard_fail;; esac
for k in from to type subject; do grep -q "^$k: *[^ ]" "$F" || guard_fail; done
if [ "${MAILBOX_NOTIFY_SKIP_PUSH_CHECK:-0}" != "1" ]; then
  if git remote get-url origin >/dev/null 2>&1; then
    git fetch -q origin main >/dev/null 2>&1 || guard_fail
    # absent on origin/main: rev-parse prints nothing and fails, so the blob compare below also covers existence
    [ "$(git rev-parse "origin/main:$GREL" 2>/dev/null)" = "$(git hash-object -- "$F")" ] || guard_fail
  else echo "warning: no origin remote, cannot verify the file is pushed" >&2; fi
fi
if [ "$VIA_BOT" = 1 ]; then
  REL="${F#"$(git rev-parse --show-toplevel 2>/dev/null || echo /nonexistent)"/}"
  # A caller in a temporary clone or another directory passes an absolute path that is not under this checkout; the workflow
  # rightly rejects any path outside _docs/agent-mailbox/<name>.md (12 of 40 runs failed that way on 29 Dec 2026). Normalise to
  # the canonical relative path only for a file that lives under an _docs/agent-mailbox/ directory; anything else still fails closed.
  case "$REL" in /*) case "$REL" in */_docs/agent-mailbox/*.md) REL="_docs/agent-mailbox/$(basename "$REL")";; esac;; esac
  if gh workflow run mailbox-event.yml -R "$REPO" --ref main -f file="$REL" -f issue="$ISSUE" >/dev/null 2>&1; then echo "event dispatched via bot to $REPO#$ISSUE (comment appears shortly)"; exit 0; fi
  echo "dispatch failed; falling back to direct comment" >&2
fi
fm() { sed -n "s/^$1: *//p" "$F" | head -1; }
SHA="$(git log -1 --format=%h -- "$F" 2>/dev/null || true)"
BODY="MAILBOX $(fm type) | from $(fm from) | to $(fm to) | cc $(fm cc) | subject: $(fm subject) | file: ${F} | sha: ${SHA:-unpushed} | read: git fetch && git show origin/main:${F}"
gh issue comment "$ISSUE" -R "$REPO" -b "$BODY" >/dev/null && echo "event sent to $REPO#$ISSUE"
