#!/usr/bin/env bash
# Enterprise-org slice: authenticated synthetic group admin reads ops-depth status + tenant feature flags on the TEST clinic.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_assert_synthetic_target
if ! j01_login; then
  step_skip enterprise-org.status "ops-depth status (clinic.ops_depth_v4)" "no synthetic credentials (SMOKE_LOGIN_* / CLINIC_E2E_*) or login failed (${J01_LOGIN_ERROR:-unset})"
else
  J01_CURRENT_STEP=enterprise-org.status
  j01_http enterprise-org.status GET "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/status"
  if [[ "$J01_HTTP_CODE" == "200" ]]; then
    en="$(j01_json x "d.get('enabled')")"
    step_pass enterprise-org.status "ops-depth status (clinic.ops_depth_v4)" "HTTP 200 enabled=$en echoed=$J01_ECHOED"
  else
    step_fail enterprise-org.status "ops-depth status (clinic.ops_depth_v4)" "HTTP $J01_HTTP_CODE"
  fi
fi
step_skip enterprise-org.journey "multi-clinic org / policy / compensation slice" "driver not implemented; covered by Docs + integration tests in apps/api (no TEST driver)"
j01_summary "product-enterprise-org"; j01_exit_code
