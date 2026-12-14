#!/usr/bin/env bash
# J01.18 Pharmacy connected slice (stub). Readiness probe is real; the journey step is SKIPPED until a driver exists.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_product_stub pharmacy "${PHARMACY_TEST_BASE_URL:-https://pharmacies.test.kiorly.com}/api/v1/health/ready" "J01.18" \
  "needs prescription hand-off from a J01.12 encounter + pharmacy staff token; run kiorly-pharmacy e2e / kiorex-v2 e2e"
j01_summary "product-pharmacy"; j01_exit_code
