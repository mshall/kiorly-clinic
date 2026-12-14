#!/usr/bin/env bash
# Financial reconciliation slice: read-only daily-close preview for the first clinic of the synthetic tenant.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_assert_synthetic_target
if ! j01_login; then
  step_skip financial-recon.preview "ops-depth daily-close preview" "no synthetic credentials or login failed (${J01_LOGIN_ERROR:-unset})"
else
  j01_http financial-recon.clinics GET "$CLINIC_TEST_BASE_URL/api/v1/clinics"
  clinic_id=""
  if [[ "$J01_HTTP_CODE" == "200" ]]; then clinic_id="$(j01_json x "(d if isinstance(d,list) else d.get('items',[]))[0]['id']")"; fi
  if [[ -z "$clinic_id" ]]; then
    step_skip financial-recon.preview "ops-depth daily-close preview" "no clinic resolved (GET /clinics HTTP $J01_HTTP_CODE)"
  else
    day="$(date -u +%Y-%m-%d)"
    j01_http financial-recon.preview GET "$CLINIC_TEST_BASE_URL/api/v1/ops-depth/daily-close/preview?clinicId=$clinic_id&day=$day"
    if [[ "$J01_HTTP_CODE" == "200" ]]; then
      step_pass financial-recon.preview "ops-depth daily-close preview (read-only)" "HTTP 200 clinic=$clinic_id day=$day echoed=$J01_ECHOED"
    else
      step_fail financial-recon.preview "ops-depth daily-close preview (read-only)" "HTTP $J01_HTTP_CODE"
    fi
  fi
fi
step_skip financial-recon.journey "close/reopen + accountant export reconciliation" "mutating T22 close not driven on TEST; see j01-money-invoice.integration.test.ts (FIXTURE_TESTED)"
j01_summary "product-financial-recon"; j01_exit_code
