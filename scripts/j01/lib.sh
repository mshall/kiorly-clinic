#!/usr/bin/env bash
# J01 shared helpers: step recording (PASS | FAIL | SKIPPED), correlation-id chain, authenticated API calls.
# Sourced by scripts/j01-aws-test-plan.sh and scripts/j01/*.sh — do not execute directly.
#
# Evidence rules (never fabricate):
#   PASS    only when a real HTTP/command check ran and its assertion held.
#   FAIL    a real check ran and its assertion did not hold.
#   SKIPPED the step was not executed (missing secret, no safe API contract, owned by another product repo).
#           A SKIPPED step is NEVER counted as PASS; the journey verdict is INCOMPLETE while any step is SKIPPED.
#   BLOCKED a real check ran but an external dependency (hardware, live market gate, credentials) prevents completion.
#           BLOCKED is never PASS; with J01_STRICT=1 it fails the release gate like SKIPPED.
# Synthetic TEST tenants only: refuses production/pilot hosts and Dr Ahmed accounts.

if [[ -n "${J01_LIB_LOADED:-}" ]]; then return 0; fi
J01_LIB_LOADED=1

J01_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLINIC_TEST_BASE_URL="${CLINIC_TEST_BASE_URL:-https://clinics.test.kiorly.com}"
CLINIC_TEST_BASE_URL="${CLINIC_TEST_BASE_URL%/}"

# --- correlation chain ------------------------------------------------------------------------------------------
# One root id per run, exported so product scripts invoked by `journey` share it. Every API call sends
#   X-Correlation-Id: <root>            (chain root, identical across all steps)
#   X-Request-Id:     <root>.<step>     (unique per step)
#   X-J01-Step:       <step>
# Whether the server echoes them is recorded per step (`echoed`), never assumed.
if [[ -z "${J01_CORRELATION_ID:-}" ]]; then
  J01_CORRELATION_ID="j01-$(date -u +%Y%m%dT%H%M%SZ)-$(python3 -c 'import secrets;print(secrets.token_hex(4))')"
fi
export J01_CORRELATION_ID
J01_REPORT_DIR="${J01_REPORT_DIR:-${TMPDIR:-/tmp}/$J01_CORRELATION_ID}"
export J01_REPORT_DIR
mkdir -p "$J01_REPORT_DIR"
J01_STEPS_FILE="$J01_REPORT_DIR/steps.jsonl"
touch "$J01_STEPS_FILE"
J01_CURRENT_STEP="${J01_CURRENT_STEP:-J01.00}"

j01_count() { # status -> count of recorded steps in this run
  grep -c "\"status\": \"$1\"" "$J01_STEPS_FILE" 2>/dev/null || true
}

_j01_record() { # id status title detail
  python3 - "$J01_STEPS_FILE" "$1" "$2" "$3" "$4" "$J01_CORRELATION_ID" <<'PY'
import json, sys, datetime
path, sid, status, title, detail, cid = sys.argv[1:7]
row = {"id": sid, "status": status, "title": title, "detail": detail, "correlationId": cid,
       "requestId": f"{cid}.{sid}", "at": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")}
with open(path, "a") as f:
    # default json separators yield `"status": "PASS"` (colon + space), which j01_count greps for
    f.write(json.dumps(row, ensure_ascii=False) + "\n")
PY
}

step_pass() { printf 'PASS     %-8s %s — %s\n' "$1" "$2" "$3"; _j01_record "$1" PASS "$2" "$3"; }
step_fail() { printf 'FAIL     %-8s %s — %s\n' "$1" "$2" "$3"; _j01_record "$1" FAIL "$2" "$3"; }
# V5 closure (criterion 3): SKIPPED is not an allowed outcome for a mandatory journey step. A step that was not executed
# is recorded as BLOCKED with its reason (a reason is mandatory; an empty reason is a FAIL). step_skip is kept as a
# legacy alias so older drivers keep working, but it can no longer produce a SKIPPED row.
step_skip() {
  if [[ -z "${3// }" ]]; then step_fail "$1" "$2" "not executed and no reason given (SKIPPED is not allowed)"; return; fi
  step_block "$1" "$2" "$3"
}
step_block() { printf 'BLOCKED  %-8s %s — %s\n' "$1" "$2" "$3"; _j01_record "$1" BLOCKED "$2" "$3"; }

j01_summary() { # label
  local p f s b
  p="$(j01_count PASS)"; f="$(j01_count FAIL)"; s="$(j01_count SKIPPED)"; b="$(j01_count BLOCKED)"
  echo "------------------------------------------------------------------------"
  echo "$1 summary: PASS=$p FAIL=$f SKIPPED=$s BLOCKED=$b  correlation=$J01_CORRELATION_ID"
  echo "report: $J01_STEPS_FILE"
  if [[ "$f" -gt 0 ]]; then
    echo "VERDICT: FAILED"
  elif [[ "$s" -gt 0 || "$b" -gt 0 ]]; then
    echo "VERDICT: INCOMPLETE (SKIPPED/BLOCKED steps are not evidence of PASS)"
  elif [[ "$p" -gt 0 ]]; then
    echo "VERDICT: PASSED"
  else
    echo "VERDICT: NO_STEPS_RECORDED"
  fi
}

j01_exit_code() { # 1 on any FAIL; with J01_STRICT=1 also 1 on any SKIPPED/BLOCKED
  local f s b
  f="$(j01_count FAIL)"; s="$(j01_count SKIPPED)"; b="$(j01_count BLOCKED)"
  if [[ "$f" -gt 0 ]]; then return 1; fi
  if [[ "${J01_STRICT:-0}" == "1" && ( "$s" -gt 0 || "$b" -gt 0 ) ]]; then return 1; fi
  return 0
}

# --- synthetic-only guards --------------------------------------------------------------------------------------
j01_assert_synthetic_target() {
  case "$CLINIC_TEST_BASE_URL" in
    https://clinics.test.kiorly.com*|http://localhost*|http://127.0.0.1*) ;;
    *)
      if [[ "${J01_ALLOW_CUSTOM_HOST:-0}" != "1" ]]; then
        echo "::error::CLINIC_TEST_BASE_URL=$CLINIC_TEST_BASE_URL is not a known TEST/local host. Refusing (set J01_ALLOW_CUSTOM_HOST=1 only for another synthetic TEST host)."
        exit 3
      fi ;;
  esac
  local email
  email="$(j01_login_email)"
  if [[ "$email" == *drahmedshall* ]]; then
    echo "::error::Refusing Dr Ahmed Shall account ($email). J01 is synthetic-tenant only (e.g. owner@kx-e2e.kiorly.test)."
    exit 3
  fi
}

j01_login_email() { echo "${SMOKE_LOGIN_EMAIL:-${CLINIC_E2E_EMAIL:-}}"; }
j01_login_password() { echo "${SMOKE_LOGIN_PASSWORD:-${CLINIC_E2E_PASSWORD:-}}"; }
j01_have_creds() { [[ -n "$(j01_login_email)" && -n "$(j01_login_password)" ]]; }
j01_writes_allowed() { [[ "${J01_ALLOW_SYNTHETIC_WRITES:-0}" == "1" ]]; }

# --- HTTP -------------------------------------------------------------------------------------------------------
# j01_http <step> <METHOD> <url> [json-body]   -> sets J01_HTTP_CODE, J01_BODY_FILE, J01_ECHOED (yes|no)
j01_http() {
  local step="$1" method="$2" url="$3" body="${4:-}"
  J01_BODY_FILE="$J01_REPORT_DIR/${step}.body.json"
  local hdr_file="$J01_REPORT_DIR/${step}.headers.txt"
  local args=(-sS -o "$J01_BODY_FILE" -D "$hdr_file" -w "%{http_code}" -X "$method" "$url"
    -H "Accept: application/json"
    -H "X-Correlation-Id: $J01_CORRELATION_ID"
    -H "X-Request-Id: $J01_CORRELATION_ID.$step"
    -H "X-J01-Step: $step")
  if [[ -n "${J01_TOKEN:-}" ]]; then args+=(-H "Authorization: Bearer $J01_TOKEN"); fi
  if [[ -n "$body" ]]; then args+=(-H "Content-Type: application/json" -d "$body"); fi
  J01_HTTP_CODE="$(curl "${args[@]}" 2>/dev/null || true)"
  [[ "$J01_HTTP_CODE" =~ ^[0-9]{3}$ ]] || J01_HTTP_CODE=000
  if grep -qi "^x-correlation-id: $J01_CORRELATION_ID" "$hdr_file" 2>/dev/null; then J01_ECHOED=yes; else J01_ECHOED=no; fi
}

# j01_json <ignored> <python-expr on d>  -> prints the expression evaluated against $J01_BODY_FILE JSON ("" on error)
j01_json() {
  python3 - "$J01_BODY_FILE" "$2" <<'PY' 2>/dev/null || true
import json, sys
d = json.load(open(sys.argv[1]))
try:
    v = eval(sys.argv[2], {"d": d})
except Exception:
    v = ""
print("" if v is None else v)
PY
}

j01_login() { # sets J01_TOKEN, J01_USER_ID, J01_TENANT_ID; returns 1 on failure
  if [[ -n "${J01_TOKEN:-}" ]]; then return 0; fi
  if ! j01_have_creds; then return 1; fi
  local payload
  payload="$(python3 -c 'import json,sys;print(json.dumps({"email":sys.argv[1],"password":sys.argv[2]}))' "$(j01_login_email)" "$(j01_login_password)")"
  j01_http J01.00 POST "$CLINIC_TEST_BASE_URL/api/v1/auth/login" "$payload"
  if [[ "$J01_HTTP_CODE" != "200" && "$J01_HTTP_CODE" != "201" ]]; then
    J01_LOGIN_ERROR="HTTP $J01_HTTP_CODE"
    return 1
  fi
  J01_TOKEN="$(j01_json x "d['accessToken']")"
  J01_USER_ID="$(j01_json x "d['user']['id']")"
  J01_TENANT_ID="$(j01_json x "d['user'].get('tenantId')")"
  [[ -n "$J01_TOKEN" ]]
}

j01_probe_ready() { # step title url -> PASS/FAIL (readiness only; never counted as journey proof by name)
  local step="$1" title="$2" url="$3"
  j01_http "$step" GET "$url"
  if [[ "$J01_HTTP_CODE" == "200" ]] && grep -q '"database":"ok"' "$J01_BODY_FILE" 2>/dev/null; then
    step_pass "$step" "$title" "GET ${url#https://} HTTP 200 database:ok (readiness only; not a journey step)"
  elif [[ "$J01_HTTP_CODE" == "200" ]]; then
    step_pass "$step" "$title" "GET ${url#https://} HTTP 200 (readiness only; no database field)"
  else
    step_fail "$step" "$title" "GET ${url#https://} HTTP $J01_HTTP_CODE"
  fi
}

# --- product stubs ----------------------------------------------------------------------------------------------
# j01_product_stub <key> <readiness-url|-> <journey-step-ids> <driver-hint>
#   Records one readiness probe (PASS/FAIL, labelled readiness-only) and one SKIPPED journey step: the connected
#   slice driver for that vertical is not implemented in this repo, so it must never report PASS.
j01_product_stub() {
  local key="$1" url="$2" steps="$3" hint="$4"
  if [[ "$url" != "-" ]]; then
    j01_probe_ready "$key.ready" "$key readiness probe" "$url"
  else
    step_skip "$key.ready" "$key readiness probe" "no readiness URL (clinic-hosted surface); see journey/auth steps"
  fi
  # Inside `journey.sh` the numbered J01.NN step carries the SKIPPED record (avoids double counting).
  if [[ "${J01_IN_JOURNEY:-0}" != "1" ]]; then
    step_skip "$key.journey" "$key connected slice ($steps)" "driver not implemented in kiorly-clinic; $hint"
  fi
}
