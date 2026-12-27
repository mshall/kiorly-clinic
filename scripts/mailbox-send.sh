#!/usr/bin/env bash
# Guarded event send: the one command a sender runs after pushing a mailbox file.
# Usage: scripts/mailbox-send.sh <mailbox-file> [notify options and issue number, passed to mailbox-notify.sh]
# Adds the checks that mailbox-notify.sh does not make (trigger fix, 27 Dec 2026), then calls it once:
#  1. exactly one mailbox file (an unquoted glob such as *w955* expands to several paths; the second would land in the issue
#     slot and post events for other agents' files),
#  2. the file name is <UTC>-<from>-to-<to>.md,
#  3. the file is already on origin/main (race fix: notify run before the push landed produced 'sha: unpushed' events the receiver
#     could not read). Waits up to ~20 s for the push to be visible. MAILBOX_NOTIFY_SKIP_PUSH_CHECK=1 overrides; a checkout
#     without an origin remote cannot verify and continues with a warning.
# Exit: 2 bad arguments, 4 file not on origin/main yet (push, then run again), otherwise the exit code of mailbox-notify.sh.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
FILES=(); OPTS=()
for a in "$@"; do if [[ "$a" == --* || "$a" =~ ^[0-9]+$ ]]; then OPTS+=("$a"); else FILES+=("$a"); fi; done
[ "${#FILES[@]}" -eq 1 ] || { echo "exactly one mailbox file expected (got ${#FILES[@]}; quote globs, one file per call)" >&2; exit 2; }
F="${FILES[0]}"
[ -f "$F" ] || { echo "file not found: $F" >&2; exit 2; }
[ "${#OPTS[@]}" -le 3 ] || { echo "too many arguments" >&2; exit 2; }
case "${F##*/}" in [0-9]*Z-*-to-*.md) ;; *) echo "not a mailbox file name (<UTC>-<from>-to-<to>.md): ${F##*/}" >&2; exit 2;; esac
if [ "${MAILBOX_NOTIFY_SKIP_PUSH_CHECK:-0}" != "1" ] && git rev-parse --show-toplevel >/dev/null 2>&1; then
  if git remote get-url origin >/dev/null 2>&1; then
    TOP="$(cd "$(git rev-parse --show-toplevel)" && pwd -P)"; ABS="$(cd "$(dirname "$F")" && pwd -P)/$(basename "$F")"; REL="${ABS#"$TOP"/}"
    on_main=0
    for try in 1 2 3 4 5 6 7 8; do
      git fetch -q origin main 2>/dev/null || true
      if git cat-file -e "origin/main:$REL" 2>/dev/null; then on_main=1; break; fi
      [ "$try" -lt 8 ] && sleep "${MAILBOX_NOTIFY_RETRY_SECS:-3}"
    done
    [ "$on_main" = 1 ] || { echo "NOT SENT: $REL is not on origin/main yet. Push it (normal push, rebase first), then run this once more." >&2; exit 4; }
  else echo "warning: no origin remote, cannot verify the file is pushed" >&2; fi
fi
exec "$HERE/mailbox-notify.sh" "$F" "${OPTS[@]+"${OPTS[@]}"}"
