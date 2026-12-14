#!/usr/bin/env bash
# Nursing (Kiorly Nurse) connected slice (stub; not a numbered J01 step — workforce/MAR path).
set -euo pipefail
source "$(dirname "$0")/lib.sh"
j01_product_stub nursing "${NURSE_TEST_BASE_URL:-https://nurse.test.kiorly.com}/api/v1/health/ready" "nurse-workforce" \
  "Nurse stack is gated (GKN1); local drivers: scripts/nurse-e2e-stack.sh + nurse-*.spec.ts; TEST host not confirmed"
j01_summary "product-nursing"; j01_exit_code
