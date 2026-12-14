#!/usr/bin/env bash
# J01.21 Dental connected slice (stub). Readiness probe is real; the journey step is SKIPPED until a driver exists.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_product_stub dental "${DENTAL_TEST_BASE_URL:-https://dental.test.kiorly.com}/api/v1/health/ready" "J01.21" \
  "run kiorly-dental e2e against kx-test (mshall/kiorly-dental); host/health path last probed 404 in 31_AWS_TEST_DEPLOYMENT_MANIFEST"
j01_summary "product-dental"; j01_exit_code
