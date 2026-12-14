#!/usr/bin/env bash
# J01.20 Radiology connected slice (stub). Readiness probe is real; the journey step is SKIPPED until a driver exists.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_product_stub radiology "${RADIOLOGY_TEST_BASE_URL:-https://radiology.test.kiorly.com}/healthz" "J01.20" \
  "needs imaging order + radiology token; readiness is GET /healthz (same-origin SPA; not /api/v1/health/ready)"
j01_summary "product-radiology"; j01_exit_code
