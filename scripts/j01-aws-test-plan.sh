#!/usr/bin/env bash
# J01 connected journey — AWS TEST orchestrator (synthetic tenants only; never production, never Dr Ahmed Shall).
#
# Usage: CLINIC_TEST_BASE_URL=https://clinics.test.kiorly.com bash scripts/j01-aws-test-plan.sh <command>
#
# Commands
#   smoke              fast health only: GET /health/ready (+ cicd-post-deploy-smoke.sh when SMOKE_* and AWS CLI are set). NOT the journey.
#   smoke-extended     smoke + GET /ops-depth/status + staff list-appointments slice (the former, limited `all`). NOT the journey.
#   ops-depth-status   authenticated GET /ops-depth/status
#   j01-api-slice      authenticated list-appointments + ops-depth status (subset of smoke-extended)
#   journey            J01.01–J01.21 orchestration (alias: j01-full-journey). Each step prints PASS | FAIL | BLOCKED (SKIPPED is not allowed: an unexecuted step is BLOCKED with a reason).
#   j01-full           readiness smoke + journey + every product slice below, one correlation id. (`all` is an alias.)
#   clinic             only the Clinic-hosted journey steps J01.07–J01.17
#   dental | pharmacy | lab | radiology | nursing | enterprise-org | financial-recon
#                      one product slice (readiness probe real; connected-slice driver SKIPPED where not implemented)
#   products           run every product slice above
#   playwright-local   LOCAL ONLY (localhost demo seed) reception browser spec for J01.09 — labelled LOCAL, never AWS TEST evidence
#   companions|j02-j10  Companion journeys J02–J10 (stubs + executable J08/J09 unit harness steps)
#
# Environment
#   SMOKE_LOGIN_EMAIL / SMOKE_LOGIN_PASSWORD (or CLINIC_E2E_EMAIL / CLINIC_E2E_PASSWORD)  synthetic TEST user, e.g. owner@kx-e2e.kiorly.test
#   J01_ALLOW_SYNTHETIC_WRITES=1   required for steps that create synthetic data (appointment, check-in, payment, consent)
#   J01_STRICT=1                   exit non-zero when any step is SKIPPED (default: only FAIL fails)
#   J01_CORRELATION_ID / J01_REPORT_DIR   override the correlation root / report folder (default j01-<utc>-<rand> under $TMPDIR)
#   PHARMACY_TEST_BASE_URL LAB_TEST_BASE_URL RADIOLOGY_TEST_BASE_URL DENTAL_TEST_BASE_URL NURSE_TEST_BASE_URL  vertical hosts
#
# Evidence rule: SKIPPED means "not executed" and is never PASS. The verdict is INCOMPLETE while any step is SKIPPED.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CMD="${1:-smoke}"
source "$SCRIPT_DIR/j01/lib.sh"

smoke() {
  echo "J01 TEST smoke: $CLINIC_TEST_BASE_URL (correlation=$J01_CORRELATION_ID)"
  j01_probe_ready smoke.ready "Clinic readiness" "$CLINIC_TEST_BASE_URL/api/v1/health/ready"
  if [[ -n "${SMOKE_LOGIN_EMAIL:-}" && -n "${SMOKE_LOGIN_PASSWORD:-}" ]] && command -v aws >/dev/null 2>&1; then
    if STACK_NAME="${STACK_NAME:-kiorly-clinics-management}" AWS_REGION="${AWS_REGION:-eu-central-1}" \
      SMOKE_LOGIN_EMAIL="$SMOKE_LOGIN_EMAIL" SMOKE_LOGIN_PASSWORD="$SMOKE_LOGIN_PASSWORD" \
      bash "$SCRIPT_DIR/cicd-post-deploy-smoke.sh"; then
      step_pass smoke.post-deploy "cicd-post-deploy-smoke.sh" "exit 0"
    else
      step_fail smoke.post-deploy "cicd-post-deploy-smoke.sh" "non-zero exit"
    fi
  else
    step_skip smoke.post-deploy "cicd-post-deploy-smoke.sh" "SMOKE_LOGIN_* unset or AWS CLI missing (reads CloudFormation AppUrl)"
  fi
}

ops_depth_status() {
  j01_assert_synthetic_target
  if ! j01_login; then
    step_skip ops-depth.status "GET /ops-depth/status" "no synthetic credentials or login failed (${J01_LOGIN_ERROR:-unset})"
    return 0
  fi
  j01_http ops-depth.status GET "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/status"
  if [[ "$J01_HTTP_CODE" == "200" ]]; then
    step_pass ops-depth.status "GET /ops-depth/status" "HTTP 200 enabled=$(j01_json x "d.get('enabled')") echoed=$J01_ECHOED"
  else
    step_fail ops-depth.status "GET /ops-depth/status" "HTTP $J01_HTTP_CODE"
  fi
}

j01_api_slice() {
  j01_assert_synthetic_target
  if ! j01_login; then
    step_skip api-slice.list "GET /appointments" "no synthetic credentials or login failed (${J01_LOGIN_ERROR:-unset})"
    return 0
  fi
  j01_http api-slice.list GET "$CLINIC_TEST_BASE_URL/api/v1/appointments?pageSize=5"
  if [[ "$J01_HTTP_CODE" == "200" ]]; then
    step_pass api-slice.list "GET /appointments" "HTTP 200 echoed=$J01_ECHOED (list only; full book path = journey)"
  else
    step_fail api-slice.list "GET /appointments" "HTTP $J01_HTTP_CODE"
  fi
  ops_depth_status
}

run_journey() { bash "$SCRIPT_DIR/j01/journey.sh" "$@"; }
run_product() { bash "$SCRIPT_DIR/j01/product-$1.sh"; }

run_products() {
  local rc=0 p
  for p in clinic pharmacy lab radiology dental nursing enterprise-org financial-recon; do
    run_product "$p" || rc=1
  done
  return "$rc"
}

playwright_local() {
  local base="${PLAYWRIGHT_BASE_URL:-http://localhost:5174}"
  if [[ ! "$base" =~ ^http://(localhost|127\.0\.0\.1) ]]; then
    step_fail J01.09.local "Reception browser spec (LOCAL demo seed)" "PLAYWRIGHT_BASE_URL must be localhost (got $base)"
    return 1
  fi
  if ! curl -fsS "$base/api/v1/health/live" >/dev/null 2>&1; then
    step_skip J01.09.local "Reception browser spec (LOCAL demo seed)" "no local stack at $base (start: npm run dev)"
    return 0
  fi
  if (cd "$SCRIPT_DIR/../apps/web" && PLAYWRIGHT_BASE_URL="$base" PLAYWRIGHT_NO_SERVER=1 npx playwright test e2e/qa01-golden-flow.spec.ts -g "J01 —"); then
    step_pass J01.09.local "Reception browser spec (LOCAL demo seed — NOT AWS TEST evidence)" "playwright exit 0"
  else
    step_fail J01.09.local "Reception browser spec (LOCAL demo seed — NOT AWS TEST evidence)" "playwright non-zero exit"
  fi
}

run_companions() { bash "$SCRIPT_DIR/j01/companion-journeys.sh" "$@"; }

j01_full() {
  local rc=0
  export J01_CORRELATION_ID J01_REPORT_DIR
  smoke || rc=1
  run_journey || rc=1
  local p
  for p in nursing enterprise-org financial-recon; do
    run_product "$p" >/dev/null || rc=1
  done
  run_companions || rc=1
  echo "(product slices + companions recorded; per-step lines in $J01_STEPS_FILE)"
  j01_summary "J01 full + companions"
  j01_exit_code || rc=1
  return "$rc"
}

case "$CMD" in
  smoke) smoke; j01_summary "smoke"; j01_exit_code ;;
  smoke-extended) smoke; ops_depth_status; j01_api_slice; j01_summary "smoke-extended"; j01_exit_code ;;
  ops-depth-status) ops_depth_status; j01_summary "ops-depth-status"; j01_exit_code ;;
  j01-api-slice) j01_api_slice; j01_summary "j01-api-slice"; j01_exit_code ;;
  journey|j01-full-journey) run_journey ;;
  j01-full|all) j01_full ;;
  companions|j02-j10) run_companions ;;
  clinic|dental|pharmacy|lab|radiology|nursing|enterprise-org|financial-recon) run_product "$CMD" ;;
  products) run_products ;;
  playwright-local) playwright_local; j01_summary "playwright-local"; j01_exit_code ;;
  *)
    echo "Usage: $0 smoke|smoke-extended|ops-depth-status|j01-api-slice|journey|j01-full|companions|clinic|dental|pharmacy|lab|radiology|nursing|enterprise-org|financial-recon|products|playwright-local"
    echo "  (\`all\` = \`j01-full\` including J02–J10 companions; the former limited \`all\` is now \`smoke-extended\`)"
    exit 2
    ;;
esac
