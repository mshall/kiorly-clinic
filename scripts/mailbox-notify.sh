#!/usr/bin/env bash
# Event push for the agent mailbox. Run ONCE right after you pushed a mailbox file to origin/main.
# Usage: scripts/mailbox-notify.sh <mailbox-file-path> [issue-number]
# Option --via-bot: dispatch .github/workflows/mailbox-event.yml (bot-authored comment, appears a few seconds later); falls back to the direct comment if dispatch fails.
# Posts one metadata-only comment (from, to, type, subject, path, SHA) on the mailbox events issue.
# GitHub then notifies every subscriber; nobody polls. Needs: gh logged in. Never include findings, secrets or PHI in the subject.
set -euo pipefail
VIA_BOT=0; POS=(); for a in "$@"; do if [ "$a" = "--via-bot" ]; then VIA_BOT=1; else POS+=("$a"); fi; done
set -- "${POS[@]+"${POS[@]}"}"   # --via-bot (optional): post the comment through the mailbox-event workflow as github-actions[bot]
F="${1:?mailbox file path required}"; ISSUE="${2:-418}"; REPO="mshall/kiorly-clinic"
[ -f "$F" ] || { echo "file not found: $F" >&2; exit 2; }
if [ "$VIA_BOT" = 1 ]; then
  REL="${F#"$(git rev-parse --show-toplevel 2>/dev/null || echo /nonexistent)"/}"
  if gh workflow run mailbox-event.yml -R "$REPO" --ref main -f file="$REL" -f issue="$ISSUE" >/dev/null 2>&1; then echo "event dispatched via bot to $REPO#$ISSUE (comment appears shortly)"; exit 0; fi
  echo "dispatch failed; falling back to direct comment" >&2
fi
fm() { sed -n "s/^$1: *//p" "$F" | head -1; }
SHA="$(git log -1 --format=%h -- "$F" 2>/dev/null || true)"
BODY="MAILBOX $(fm type) | from $(fm from) | to $(fm to) | cc $(fm cc) | subject: $(fm subject) | file: ${F} | sha: ${SHA:-unpushed} | read: git fetch && git show origin/main:${F}"
gh issue comment "$ISSUE" -R "$REPO" -b "$BODY" >/dev/null && echo "event sent to $REPO#$ISSUE"
