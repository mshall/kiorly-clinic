#!/usr/bin/env bash
# Event push for the agent mailbox. Run ONCE right after you pushed a mailbox file to origin/main.
# Usage: scripts/mailbox-notify.sh <mailbox-file-path> [issue-number]
# Posts one metadata-only comment (from, to, type, subject, path, SHA) on the mailbox events issue.
# GitHub then notifies every subscriber; nobody polls. Needs: gh logged in. Never include findings, secrets or PHI in the subject.
set -euo pipefail
F="${1:?mailbox file path required}"; ISSUE="${2:-418}"; REPO="mshall/kiorly-clinic"
[ -f "$F" ] || { echo "file not found: $F" >&2; exit 2; }
fm() { sed -n "s/^$1: *//p" "$F" | head -1; }
SHA="$(git log -1 --format=%h -- "$F" 2>/dev/null || true)"
BODY="MAILBOX $(fm type) | from $(fm from) | to $(fm to) | cc $(fm cc) | subject: $(fm subject) | file: ${F} | sha: ${SHA:-unpushed} | read: git fetch && git show origin/main:${F}"
gh issue comment "$ISSUE" -R "$REPO" -b "$BODY" >/dev/null && echo "event sent to $REPO#$ISSUE"
