#!/usr/bin/env bash
# J01 connected journey — AWS TEST smoke and API slices (synthetic credentials only).
# Usage: CLINIC_TEST_BASE_URL=https://clinics.test.kiorly.com bash scripts/j01-aws-test-plan.sh <smoke|ops-depth-status|j01-api-slice|all>
set -euo pipefail

CLINIC_TEST_BASE_URL="${CLINIC_TEST_BASE_URL:-https://clinics.test.kiorly.com}"
CLINIC_TEST_BASE_URL="${CLINIC_TEST_BASE_URL%/}"
CMD="${1:-smoke}"

login() {
  local email password
  email="${SMOKE_LOGIN_EMAIL:-${CLINIC_E2E_EMAIL:-}}"
  password="${SMOKE_LOGIN_PASSWORD:-${CLINIC_E2E_PASSWORD:-}}"
  if [[ -z "$email" || -z "$password" ]]; then
    echo "::error::Set SMOKE_LOGIN_EMAIL/SMOKE_LOGIN_PASSWORD or CLINIC_E2E_EMAIL/CLINIC_E2E_PASSWORD (synthetic TEST only)"
    exit 1
  fi
  local raw http body
  raw="$(curl -sS -w "\n%{http_code}" -X POST "$CLINIC_TEST_BASE_URL/api/v1/auth/login" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"$email\",\"password\":\"$password\"}")"
  http="$(echo "$raw" | tail -1)"
  body="$(echo "$raw" | sed '$d')"
  if [[ "$http" != "200" && "$http" != "201" ]]; then
    echo "::error::Login failed HTTP $http"
    echo "$body" | head -c 1500
    exit 1
  fi
  echo "$body" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])"
}

probe_ready() {
  local body http
  body="$(curl -sS "$CLINIC_TEST_BASE_URL/api/v1/health/ready" 2>/dev/null || true)"
  http="$(curl -sS -o /dev/null -w "%{http_code}" "$CLINIC_TEST_BASE_URL/api/v1/health/ready" 2>/dev/null || echo 000)"
  if [[ "$http" == "200" ]] && echo "$body" | grep -q '"database":"ok"'; then
    echo "OK  GET /api/v1/health/ready"
  else
    echo "::error::health/ready failed HTTP $http — $body"
    exit 1
  fi
}

smoke() {
  echo "J01 TEST smoke: $CLINIC_TEST_BASE_URL"
  probe_ready
  if [[ -n "${SMOKE_LOGIN_EMAIL:-}" && -n "${SMOKE_LOGIN_PASSWORD:-}" ]]; then
    STACK_NAME="${STACK_NAME:-kiorly-clinics-management}" AWS_REGION="${AWS_REGION:-eu-central-1}" \
      SMOKE_LOGIN_EMAIL="$SMOKE_LOGIN_EMAIL" SMOKE_LOGIN_PASSWORD="$SMOKE_LOGIN_PASSWORD" \
      bash "$(dirname "$0")/cicd-post-deploy-smoke.sh"
  else
    echo "SKIP full cicd-post-deploy-smoke (SMOKE_* unset); ready probe passed"
  fi
}

ops_depth_status() {
  local token
  token="$(login)"
  local raw http body
  raw="$(curl -sS -w "\n%{http_code}" "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/status" \
    -H "Authorization: Bearer $token" -H "Accept: application/json")"
  http="$(echo "$raw" | tail -1)"
  body="$(echo "$raw" | sed '$d')"
  echo "GET /ops-depth/status HTTP $http"
  echo "$body"
  if [[ "$http" != "200" ]]; then
    exit 1
  fi
}

# Minimal API slice: marketplace-sourced book + list (staff API). Mirrors qa01-golden-flow helpers.
j01_api_slice() {
  local token
  token="$(login)"
  echo "J01 API slice: list appointments (marketplace filter)"
  local list_http
  list_http="$(curl -sS -o /tmp/j01-appts.json -w "%{http_code}" \
    "$CLINIC_TEST_BASE_URL/api/v1/appointments?limit=5" \
    -H "Authorization: Bearer $token" -H "Accept: application/json")"
  echo "GET /appointments HTTP $list_http"
  if [[ "$list_http" != "200" ]]; then
    head -c 800 /tmp/j01-appts.json
    exit 1
  fi
  ops_depth_status
  echo "OK  j01-api-slice (list + ops-depth status). Full book path: run Playwright qa01 or kiorex-v2 03-booking-golden."
}

case "$CMD" in
  smoke) smoke ;;
  ops-depth-status) ops_depth_status ;;
  j01-api-slice) j01_api_slice ;;
  all) smoke; ops_depth_status; j01_api_slice ;;
  *)
    echo "Usage: $0 smoke|ops-depth-status|j01-api-slice|all"
    exit 2
    ;;
esac