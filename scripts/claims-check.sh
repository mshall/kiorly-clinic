#!/usr/bin/env bash
# Read-only claims check against the table in _docs/LLM_HANDOFF.md section 0b (reads origin/main by default).
# Usage: scripts/claims-check.sh [--local] [--stale-hours N] [--all] <path> [<path> ...]
# Exit: 0 clean, 1 overlap, 3 stale only, 2 usage error. See scripts/claims-check.mjs.
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"; cd "$ROOT"
SRC="_docs/LLM_HANDOFF.md"; ARGS=()
if [ "${1:-}" = "--local" ]; then shift; else
  TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
  git fetch -q origin main && git show "origin/main:$SRC" > "$TMP" && SRC="$TMP" || echo "[claims] fetch failed, using local file" >&2
fi
exec node "$ROOT/scripts/claims-check.mjs" --file "$SRC" "$@"
