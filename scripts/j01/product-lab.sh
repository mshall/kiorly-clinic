#!/usr/bin/env bash
# J01.19 Lab connected slice (stub). Readiness probe is real; the journey step is SKIPPED until a driver exists.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_product_stub lab "${LAB_TEST_BASE_URL:-https://labs.test.kiorly.com}/api/v1/health/ready" "J01.19" \
  "needs lab order from a J01.12 encounter + lab staff token; run kiorly-lab e2e / kiorly-v2 e2e"
j01_summary "product-lab"; j01_exit_code
