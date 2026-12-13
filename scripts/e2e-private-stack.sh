#!/usr/bin/env bash
# Private Playwright stack: own database (kiorly_e2e_erx on the local 5433 cluster), API :3041, web :5241 (+ :5285 for the nurse-open project),
# Kiorly flag-snapshot fixture :4141 (every launch gate satisfied, fixture only). Never touches the shared dev DB or the 3010/5174 ports.
# Usage: bash scripts/e2e-private-stack.sh            (starts everything, Ctrl+C stops)
# Then, in another shell (DATABASE_URL must point at the SAME private DB because several specs use Prisma fixtures):
#   export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5433/kiorly_e2e_erx?schema=public"
#   cd apps/web && PLAYWRIGHT_NO_SERVER=1 PLAYWRIGHT_BASE_URL=http://localhost:5241 NURSE_OPEN_URL=http://localhost:5285 npx playwright test --project=chromium cl03-rx-verify
# The API keeps per-IP signup/OTP counters in memory: restart the stack between large spec groups.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/Users/postgres/bin:$PATH"
# Overridable so two private stacks (e.g. eRx and Lab specs) can run side by side: E2E_DB, E2E_API_PORT, E2E_WEB_PORT, E2E_NURSE_PORT, E2E_FLAGS_PORT.
DB="${E2E_DB:-kiorly_e2e_erx}"
API_PORT="${E2E_API_PORT:-3041}"
WEB_PORT="${E2E_WEB_PORT:-5241}"
NURSE_PORT="${E2E_NURSE_PORT:-5285}"
FLAGS_PORT="${E2E_FLAGS_PORT:-4141}"
export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5433/$DB?schema=public"
export NODE_ENV=development
if ! psql -h 127.0.0.1 -p 5433 -U postgres -d postgres -tAc "select 1 from pg_database where datname='$DB'" | grep -q 1; then
  createdb -h 127.0.0.1 -p 5433 -U postgres "$DB"
  (cd apps/api && npx prisma migrate deploy && PRISMA_SEED_ENSURE_DEMO_PASSWORDS=true npm run db:seed && npm run db:seed:nurse)
fi
(cd apps/api && npx prisma migrate deploy >/dev/null && npm run build >/dev/null)
(cd apps/web && NURSE_E2E_FLAGS_PORT=$FLAGS_PORT NURSE_E2E_LOCKED_FLAGS= npx tsx e2e/support/nurse-flag-snapshot-server.ts) &
sleep 2
(cd apps/api && PORT=$API_PORT API_PORT=$API_PORT APP_WEB_URL=http://localhost:$WEB_PORT KIORLY_CONTROL_PLANE_URL=http://127.0.0.1:$FLAGS_PORT KIORLY_FLAGS_SECRET=e2e_flags_secret KIORLY_FLAGS_POLL_MS=1000 node --enable-source-maps dist/src/main.js) &
(cd apps/web && API_PROXY_TARGET=http://127.0.0.1:$API_PORT VITE_DEV_API_PORT=$API_PORT npx vite --port $WEB_PORT --strictPort --host localhost) &
(cd apps/web && API_PROXY_TARGET=http://127.0.0.1:$API_PORT VITE_DEV_API_PORT=$API_PORT npx vite --port $NURSE_PORT --strictPort --host localhost) &
wait
