#!/bin/bash
# Disk guard (W586). Local, no model tokens. Run by a launchd user agent every 20 minutes.
# Measures real free space on the data volume. Below PRUNE_GIB: `docker builder prune -f` only
# (never -a, never volumes, containers, images). Below LIST_GIB: also LISTS merged-clean worktrees
# (dry run of wt-clean.py, never --apply) for the coordinator. Logs to GUARD_LOG (set at install time, outside any repo).
# Flags: --dry-run (measure and say what would run, delete nothing). Env overrides for tests:
# PRUNE_GIB, LIST_GIB, GUARD_LOG, GUARD_VOL.
set -u
VOL="${GUARD_VOL:-/System/Volumes/Data}"
PRUNE_GIB="${PRUNE_GIB:-175}"
LIST_GIB="${LIST_GIB:-155}"
LOG="${GUARD_LOG:-$HOME/.kiorly-disk-guard/disk-guard.log}"
DOCKER="${DOCKER:-/usr/local/bin/docker}"
HERE="$(cd "$(dirname "$0")" && pwd)"
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
free_gib() { df -k "$VOL" | awk 'NR==2{printf "%.2f", $4/1048576}'; }
log() { printf '%s %s\n' "$(date '+%Y-%m-%dT%H:%M:%S%z')" "$*" >> "$LOG"; echo "$*"; }
mkdir -p "$(dirname "$LOG")"
B="$(free_gib)"
if ! awk -v b="$B" -v t="$PRUNE_GIB" 'BEGIN{exit !(b<t)}'; then
  log "ok free=${B}GiB threshold=${PRUNE_GIB} action=none"; exit 0
fi
if [ "$DRY" = 1 ]; then
  log "DRY-RUN free=${B}GiB below ${PRUNE_GIB}: would run: docker builder prune -f"
else
  if "$DOCKER" info >/dev/null 2>&1; then
    OUT="$("$DOCKER" builder prune -f 2>&1 | tail -1)"
    sleep 25   # the host file shrinks shortly after the daemon trims
    A="$(free_gib)"
    log "pruned free_before=${B}GiB free_after=${A}GiB docker=\"${OUT}\""
  else
    log "SKIP docker daemon not reachable free=${B}GiB"
  fi
fi
CUR="$(free_gib)"
if awk -v b="$CUR" -v t="$LIST_GIB" 'BEGIN{exit !(b<t)}'; then
  log "LOW free=${CUR}GiB below ${LIST_GIB}: merged-clean worktree candidates (LIST ONLY, nothing deleted) follow"
  if ! ls /Users/shall/Documents/Peraonal/Work/_worktrees >/dev/null 2>&1; then
    log "  LIST unavailable: macOS blocks this background job from Documents (grant Full Disk Access to /bin/bash, or run wt-clean.py by hand)"
  elif [ -f "$HERE/wt-clean.py" ]; then
    /usr/bin/python3 "$HERE/wt-clean.py" 2>&1 | grep -v SKIP | head -40 | while IFS= read -r l; do log "  cand: $l"; done
  fi
fi
