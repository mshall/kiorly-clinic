#!/usr/bin/env bash
# HOST-SIDE revert for AH-F1 experiments. Installed on the TEST host by fi-window.sh open (never by hand, never into the repo/release dir).
# Usage: fi-revert.sh <run-id> [--containers-only]
#   --containers-only : unpause/start the containers this run stopped (used after each fault cycle).
#   (default, the dead-man timer) : the above, then end the host flock unit and delete the S3 deploy lock ONLY if its body names this run.
# Idempotent and safe to run twice. Evidence label: BUILT (not executed).
set -u
ID="${1:?run id}"; MODE="${2:-full}"; D=/run/kx-fi
case "$ID" in *[!a-zA-Z0-9-]*) echo "bad run id" >&2; exit 64 ;; esac

if [ -f "$D/$ID.svcs" ]; then
  for s in $(sort -u "$D/$ID.svcs"); do
    for c in $(docker ps -aq -f label=com.docker.compose.project=kx-test -f label=com.docker.compose.service="$s"); do
      docker unpause "$c" >/dev/null 2>&1 || true
      docker start "$c" >/dev/null 2>&1 && echo "REVERTED $s"
    done
  done
fi
[ "$MODE" = "--containers-only" ] && exit 0

systemctl stop "kx-fi-flock-$ID.service" >/dev/null 2>&1 && echo "FLOCK_UNIT_STOPPED"
if [ -f "$D/$ID.env" ]; then
  # shellcheck disable=SC1090
  . "$D/$ID.env"   # provides FI_BUCKET (host-only file, written by fi-window.sh open)
  body="$(aws s3 cp "s3://$FI_BUCKET/locks/gha-deploy.lock" - 2>/dev/null || true)"
  if printf '%s' "$body" | grep -q "run=fi-$ID"; then
    aws s3 rm "s3://$FI_BUCKET/locks/gha-deploy.lock" >/dev/null 2>&1 && echo "LOCK_RELEASED" || echo "LOCK_NOT_RELEASED_BY_HOST (run: fi-window.sh close --abort from the runner)"
  else
    echo "LOCK_NOT_OURS_OR_ABSENT (left untouched)"
  fi
fi
exit 0
