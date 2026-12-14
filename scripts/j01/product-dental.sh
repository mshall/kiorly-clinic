#!/usr/bin/env bash
# J01.21 Dental connected slice (stub). Readiness probe is real; the journey step is SKIPPED until a driver exists.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_product_stub dental "${DENTAL_TEST_BASE_URL:-https://dental.test.kiorly.com}/healthz" "J01.21" \
  "run kiorly-dental e2e against kx-test (mshall/kiorly-dental); readiness is GET /healthz (same-origin SPA; not /api/v1/health/ready)"
j01_summary "product-dental"; j01_exit_code
