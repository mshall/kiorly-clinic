#!/usr/bin/env bash
# Stop stale local dev processes so `npm run dev` can bind this branch's ports.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=scripts/local-dev-ports.sh
source "$ROOT/scripts/local-dev-ports.sh"

kill_port() {
  local port="$1"
  local pids
  pids="$(lsof -ti ":$port" 2>/dev/null || true)"
  if [ -z "$pids" ]; then
    return 0
  fi
  echo "Stopping process(es) on port $port..."
  # shellcheck disable=SC2086
  kill $pids 2>/dev/null || true
  local i
  for i in $(seq 1 24); do
    if ! lsof -ti ":$port" >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.25
  done
  pids="$(lsof -ti ":$port" 2>/dev/null || true)"
  if [ -n "$pids" ]; then
    echo "Force-stopping stubborn process(es) on port $port..."
    # shellcheck disable=SC2086
    kill -9 $pids 2>/dev/null || true
    sleep 0.5
  fi
}

# Free only this branch's own ports so a main stack (3020/5190/5191) and a kiorly
# stack (3010/5174/5175) can keep running side by side.
# Opt in to a wide sweep with KIORLY_FREE_ALL_PORTS=1.
ports=("$API_PORT" "$WEB_PORT" "$DOCS_PORT")
if [ "${KIORLY_FREE_ALL_PORTS:-}" = "1" ]; then
  ports+=(3000 3010 3020 5173 5174 5175 5190 5191 4175)
fi
for port in "${ports[@]}"; do
  kill_port "$port"
done

bash "$ROOT/scripts/wait-tcp-port-free.sh" "$API_PORT" 15
bash "$ROOT/scripts/wait-tcp-port-free.sh" "$WEB_PORT" 10
echo "Local ports ready: API :${API_PORT} · web :${WEB_PORT} · docs :${DOCS_PORT}"
