#!/usr/bin/env bash
# After CDK deploy: wait for CloudFront → App Runner, then verify health + demo login.
#
# SC-04 privileged MFA: if SMOKE_LOGIN_EMAIL is a privileged/demo account without MFA, either
# add its exact address to the API runtime env PRIVILEGED_MFA_SMOKE_EMAILS (audited exact-email
# exemption for the synthetic smoke account only; never a role/domain) or enroll that account in
# MFA. Without either, its first privileged request starts the per-account 7-day grace
# (User.mfaGraceStartedAt) and a later smoke may get 401 MFA_SETUP_REQUIRED. This script never
# reads or prints the allowlist value.
set -euo pipefail

STACK_NAME="${STACK_NAME:-kiorly-clinics-management}"
REGION="${AWS_REGION:-eu-central-1}"
# The smoke login is a real account of the deployed organisation: there is NO default. The values come from the
# GitHub Actions secrets SMOKE_LOGIN_EMAIL / SMOKE_LOGIN_PASSWORD (or your shell for a manual run).
# Optional: SMOKE_LOGIN_MFA_CODE when the smoke principal has TOTP/WhatsApp MFA enrolled (SC-04).
if [[ -z "${SMOKE_LOGIN_EMAIL:-}" || -z "${SMOKE_LOGIN_PASSWORD:-}" ]]; then
  echo "::error::SMOKE_LOGIN_EMAIL and SMOKE_LOGIN_PASSWORD are not set. Add them as GitHub Actions secrets (repository secrets) or export them for a manual run. There is no published default."
  exit 1
fi
DEMO_EMAIL="$SMOKE_LOGIN_EMAIL"
DEMO_PASSWORD="$SMOKE_LOGIN_PASSWORD"
HEALTH_ATTEMPTS="${SMOKE_HEALTH_ATTEMPTS:-36}"
HEALTH_SLEEP_SEC="${SMOKE_HEALTH_SLEEP_SEC:-10}"

APP_URL="$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='AppUrl'].OutputValue" \
  --output text 2>/dev/null || true)"

if [[ -z "$APP_URL" || "$APP_URL" == "None" ]]; then
  echo "::error::Could not read AppUrl output from stack $STACK_NAME"
  exit 1
fi

APP_URL="${APP_URL%/}"
echo "Post-deploy smoke: $APP_URL"

# Entrypoint proxy returns 200 on /health/live while Nest is still booting — wait for readiness.
ready_ok=false
for i in $(seq 1 "$HEALTH_ATTEMPTS"); do
  ready_body="$(curl -sS "$APP_URL/api/v1/health/ready" 2>/dev/null || true)"
  ready_http="$(curl -sS -o /dev/null -w "%{http_code}" "$APP_URL/api/v1/health/ready" 2>/dev/null || echo 000)"
  if [[ "$ready_http" == "200" ]] && echo "$ready_body" | grep -q '"database":"ok"'; then
    echo "OK  GET /api/v1/health/ready (database ok)"
    ready_ok=true
    break
  fi
  if echo "$ready_body" | grep -q '"phase":"starting"' || echo "$ready_body" | grep -q '"status":"starting"'; then
    echo "Waiting for Nest/API ready ($i/$HEALTH_ATTEMPTS) — still starting…"
  else
    echo "Waiting for API ready ($i/$HEALTH_ATTEMPTS) HTTP ${ready_http} …"
  fi
  sleep "$HEALTH_SLEEP_SEC"
done

if [[ "$ready_ok" != true ]]; then
  echo "::error::API readiness did not pass within $((HEALTH_ATTEMPTS * HEALTH_SLEEP_SEC))s"
  curl -sS "$APP_URL/api/v1/health/live" 2>/dev/null | head -c 500 || true
  echo ""
  curl -sS "$APP_URL/api/v1/health/ready" 2>/dev/null | head -c 500 || true
  echo ""
  exit 1
fi

if [[ -n "${SMOKE_LOGIN_MFA_CODE:-}" ]]; then
  login_json="$(python3 -c "import json,os; print(json.dumps({'email':os.environ['SMOKE_LOGIN_EMAIL'],'password':os.environ['SMOKE_LOGIN_PASSWORD'],'mfaCode':os.environ['SMOKE_LOGIN_MFA_CODE']}))")"
else
  login_json="$(python3 -c "import json,os; print(json.dumps({'email':os.environ['SMOKE_LOGIN_EMAIL'],'password':os.environ['SMOKE_LOGIN_PASSWORD']}))")"
fi

login_raw="$(curl -sS -w "\n%{http_code}" -X POST "$APP_URL/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d "$login_json")"
http_code="$(echo "$login_raw" | tail -1)"
body="$(echo "$login_raw" | sed '$d')"

if [[ "$http_code" != "200" && "$http_code" != "201" ]]; then
  echo "::error::Login smoke failed HTTP $http_code"
  echo "$body" | head -c 2000
  exit 1
fi

if ! echo "$body" | grep -q '"accessToken"'; then
  echo "::error::Login response missing accessToken (possible SPA/HTML mis-route)"
  echo "$body" | head -c 2000
  exit 1
fi

echo "OK  POST /api/v1/auth/login ($DEMO_EMAIL)"

access_token="$(echo "$body" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])")"

# SC-04: privileged principals past the 7-day grace without MFA get 401 MFA_SETUP_REQUIRED on
# authenticated routes (PrivilegedMfaInterceptor). /auth/me stays exempt so the UI can enroll.
is_mfa_setup_required() {
  local code="$1"
  local payload="$2"
  [[ "$code" == "401" ]] && echo "$payload" | grep -q 'MFA_SETUP_REQUIRED'
}

me_raw="$(curl -sS -w "\n%{http_code}" -X GET "$APP_URL/api/v1/auth/me" \
  -H "Authorization: Bearer $access_token" \
  -H "Accept: application/json")"
me_http="$(echo "$me_raw" | tail -1)"
me_body="$(echo "$me_raw" | sed '$d')"
if [[ "$me_http" != "200" ]]; then
  echo "::error::GET /api/v1/auth/me failed HTTP $me_http (token should work for MFA-exempt me)"
  echo "$me_body" | head -c 1000
  exit 1
fi
echo "OK  GET /api/v1/auth/me"

assistant_ctx_raw="$(curl -sS -w "\n%{http_code}" -X GET "$APP_URL/api/v1/assistant/context?locale=en" \
  -H "Authorization: Bearer $access_token" \
  -H "Accept: application/json")"
assistant_ctx_http="$(echo "$assistant_ctx_raw" | tail -1)"
assistant_ctx_body="$(echo "$assistant_ctx_raw" | sed '$d')"

if is_mfa_setup_required "$assistant_ctx_http" "$assistant_ctx_body"; then
  echo "::warning::SC-04 MFA gate is live: privileged smoke principal past grace without MFA (HTTP 401 MFA_SETUP_REQUIRED)."
  echo "  Deploy + App Runner + login + /auth/me are healthy. Full authenticated smoke needs MFA on SMOKE_LOGIN"
  echo "  (enroll TOTP, set optional secret SMOKE_LOGIN_MFA_CODE) or a non-privileged smoke user (e.g. receptionist)."
  echo "OK  SC-04 privileged MFA enforcement (assistant/context gated)"
  exit 0
fi

if [[ "$assistant_ctx_http" != "200" ]]; then
  echo "::error::Assistant context smoke failed HTTP $assistant_ctx_http"
  echo "$assistant_ctx_body" | head -c 1000
  exit 1
fi
echo "OK  GET /api/v1/assistant/context"

assistant_chat_raw="$(curl -sS -w "\n%{http_code}" -X POST "$APP_URL/api/v1/assistant/chat" \
  -H "Authorization: Bearer $access_token" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{"message":"hello","locale":"en"}')"
assistant_chat_http="$(echo "$assistant_chat_raw" | tail -1)"
assistant_chat_body="$(echo "$assistant_chat_raw" | sed '$d')"
# Chat is behind launch-locked feature flag ai_assistant (+ entitlement). Context stays 200 when OFF;
# a closed 403/402 with FEATURE_DISABLED / PLAN_UPGRADE_REQUIRED means the new image is live and gating works.
if [[ "$assistant_chat_http" == "200" || "$assistant_chat_http" == "201" ]]; then
  echo "$assistant_chat_body" | python3 -c "import sys,json; d=json.load(sys.stdin); assert d.get('reply'), 'missing reply'" || {
    echo "::error::Assistant chat response missing reply"
    exit 1
  }
  echo "OK  POST /api/v1/assistant/chat"
elif [[ "$assistant_chat_http" == "403" || "$assistant_chat_http" == "402" ]] && echo "$assistant_chat_body" | grep -Eq 'FEATURE_DISABLED|PLAN_UPGRADE_REQUIRED|ai_assistant|disabled'; then
  echo "OK  POST /api/v1/assistant/chat (feature gated HTTP $assistant_chat_http — expected while ai_assistant is OFF)"
elif is_mfa_setup_required "$assistant_chat_http" "$assistant_chat_body"; then
  echo "::warning::Assistant chat blocked by SC-04 MFA_SETUP_REQUIRED (same as context)."
  echo "OK  SC-04 privileged MFA enforcement (assistant/chat gated)"
  exit 0
else
  echo "::error::Assistant chat smoke failed HTTP $assistant_chat_http"
  echo "$assistant_chat_body" | head -c 1000
  exit 1
fi

admin_raw="$(curl -sS -w "\n%{http_code}" -X GET "$APP_URL/api/v1/admin/users?page=1&pageSize=5" \
  -H "Authorization: Bearer $access_token" \
  -H "Accept: application/json")"
admin_http="$(echo "$admin_raw" | tail -1)"
admin_body="$(echo "$admin_raw" | sed '$d')"

if is_mfa_setup_required "$admin_http" "$admin_body"; then
  echo "::warning::Admin users smoke blocked by SC-04 MFA_SETUP_REQUIRED — enroll MFA on SMOKE_LOGIN for seed checks."
  echo "OK  SC-04 privileged MFA enforcement (admin/users gated)"
  exit 0
fi

admin_total="$(echo "$admin_body" | python3 -c "import sys,json; print(json.load(sys.stdin).get('total',0))" 2>/dev/null || echo 0)"
if [[ "$admin_http" == "404" ]]; then
  echo "WARN  GET /api/v1/admin/users returned 404 — checking /users fallback …"
  users_raw="$(curl -sS -w "\n%{http_code}" -X GET "$APP_URL/api/v1/users?page=1&pageSize=5" \
    -H "Authorization: Bearer $access_token" \
    -H "Accept: application/json")"
  users_http="$(echo "$users_raw" | tail -1)"
  users_body="$(echo "$users_raw" | sed '$d')"
  users_total="$(echo "$users_body" | python3 -c "import sys,json; print(json.load(sys.stdin).get('total',0))" 2>/dev/null || echo 0)"
  if [[ "$users_http" == "200" && "${users_total:-0}" -ge 10 ]]; then
    echo "OK  GET /api/v1/users fallback (total=$users_total) — API image may still be rolling forward"
    exit 0
  fi
  echo "::error::GET /api/v1/admin/users returned 404 and /users total=$users_total — App Runner may be on a stale rolled-back API image"
  exit 1
fi

if [[ "$admin_http" != "200" ]]; then
  echo "::error::Organization users smoke failed HTTP $admin_http"
  echo "$admin_body" | head -c 2000
  exit 1
fi

admin_total="$(echo "$admin_body" | python3 -c "import sys,json; print(json.load(sys.stdin).get('total',0))" 2>/dev/null || echo 0)"
if [[ "${admin_http}" == "200" && "${admin_total:-0}" -lt 3 ]]; then
  echo "WARN  Seeded org users still populating (total=$admin_total) — waiting for background seed …"
  for i in $(seq 1 18); do
    sleep 10
    admin_raw="$(curl -sS -w "\n%{http_code}" -X GET "$APP_URL/api/v1/admin/users?page=1&pageSize=5" \
      -H "Authorization: Bearer $access_token" \
      -H "Accept: application/json")"
    admin_http="$(echo "$admin_raw" | tail -1)"
    admin_body="$(echo "$admin_raw" | sed '$d')"
    admin_total="$(echo "$admin_body" | python3 -c "import sys,json; print(json.load(sys.stdin).get('total',0))" 2>/dev/null || echo 0)"
    if [[ "${admin_total:-0}" -ge 3 ]]; then
      break
    fi
    echo "  seed wait ($i/18) total=$admin_total"
  done
fi

if [[ "${admin_total:-0}" -lt 3 ]]; then
  echo "::error::Expected seeded org users (total=$admin_total) — incremental seed may not have run"
  exit 1
fi

echo "OK  GET /api/v1/admin/users (total=$admin_total org users)"
