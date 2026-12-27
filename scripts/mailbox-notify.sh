#!/usr/bin/env bash
# Event push for the agent mailbox. Run ONCE right after you pushed a mailbox file to origin/main.
# Usage: scripts/mailbox-notify.sh <mailbox-file-path> [issue-number]
# Default issue is 795: #418 hit GitHub's 2500-comment cap on 27 Dec 2026 and is read-only history (pass 418 explicitly to address it).
# Option --via-bot: dispatch .github/workflows/mailbox-event.yml (bot-authored comment, appears a few seconds later); falls back to the direct comment if dispatch fails.
# Posts one metadata-only comment (from, to, type, subject, path, SHA) on the mailbox events issue.
# GitHub then notifies every subscriber; nobody polls. Needs: gh logged in. Never include findings, secrets or PHI in the subject.
set -euo pipefail
VIA_BOT=0; POS=(); for a in "$@"; do if [ "$a" = "--via-bot" ]; then VIA_BOT=1; else POS+=("$a"); fi; done
set -- "${POS[@]+"${POS[@]}"}"   # --via-bot (optional): post the comment through the mailbox-event workflow as github-actions[bot]
F="${1:?mailbox file path required}"; ISSUE="${2:-795}"; REPO="mshall/kiorly-clinic"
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
if [ "$VIA_BOT" = 1 ]; then
  REL="${F#"$(git rev-parse --show-toplevel 2>/dev/null || echo /nonexistent)"/}"
  if gh workflow run mailbox-event.yml -R "$REPO" --ref main -f file="$REL" -f issue="$ISSUE" >/dev/null 2>&1; then echo "event dispatched via bot to $REPO#$ISSUE (comment appears shortly)"; exit 0; fi
  echo "dispatch failed; falling back to direct comment" >&2
fi
fm() { sed -n "s/^$1: *//p" "$F" | head -1; }
SHA="$(git log -1 --format=%h -- "$F" 2>/dev/null || true)"
BODY="MAILBOX $(fm type) | from $(fm from) | to $(fm to) | cc $(fm cc) | subject: $(fm subject) | file: ${F} | sha: ${SHA:-unpushed} | read: git fetch && git show origin/main:${F}"
gh issue comment "$ISSUE" -R "$REPO" -b "$BODY" >/dev/null && echo "event sent to $REPO#$ISSUE"
