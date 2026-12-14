#!/usr/bin/env bash
# J01 clinic product journey (J01.07–J01.17 Clinic-side) — executable subset lives in journey.sh; this entry runs ONLY those steps.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
J01_PRODUCT_ONLY=clinic bash "$J01_DIR/journey.sh" --clinic-only
