#!/usr/bin/env bash
# G13 window: read-only host state, executed ON the TEST host through scripts/failure-isolation/ssm-exec.sh (stdin). Prints a few lines, never logs, never secrets (W263).
#   C <container> <id12> <StartedAt> <image>     one line per running container
#   F <file> <sha256-12>                         identity of the applied release files
#   E <KEY>=<value>                              the *_TAG keys and KX_MARKETPLACE_SCALE of releases/current/release.env (no other key is printed)
# Evidence label: BUILT (never executed against TEST).
set -euo pipefail
docker ps --format '{{.Names}}' | sort | while read -r n; do
  echo "C $n $(docker inspect -f '{{printf "%.12s" .Id}} {{.State.StartedAt}} {{.Config.Image}}' "$n")"
done
for f in release.env docker-compose.yml RELEASE_ID; do
  p="/opt/kx/releases/current/$f"; [ -f "$p" ] && echo "F $f $(sha256sum "$p" | cut -c1-12)"
done
grep -E '^([A-Z0-9_]+_TAG|KX_MARKETPLACE_SCALE)=' /opt/kx/releases/current/release.env | sed 's/^/E /' | sort
echo "R $(cat /opt/kx/releases/current/RELEASE_ID 2>/dev/null || echo none)"
