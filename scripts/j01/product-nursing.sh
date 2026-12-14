#!/usr/bin/env bash
# Nursing (Kiorly Nurse) connected slice (stub; not a numbered J01 step — workforce/MAR path).
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_product_stub nursing "${NURSE_TEST_BASE_URL:-https://clinics.test.kiorly.com}/api/v1/health/ready" "nurse-workforce" \
  "Nurse edition shares Clinic App Runner; nurse.test DNS may not resolve — default readiness uses clinics.test.kiorly.com"
j01_summary "product-nursing"; j01_exit_code
