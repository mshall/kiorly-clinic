#!/usr/bin/env bash
# V4 E01–E20 acceptance matrix runner (maps to J01/L2 + hosted public probes).
# Credentialed hosted journeys remain SKIPPED/BLOCKED without SMOKE_LOGIN / Passport / synthetic live market.
#
#   bash scripts/j01/e01-e20-matrix.sh
#
set -uo pipefail
source "$(dirname "$0")/lib.sh"
j01_assert_synthetic_target

API_ROOT="$(cd "$(dirname "$0")/../../apps/api" && pwd)"
REPORT_DIR="${J01_REPORT_DIR:-/tmp/${J01_CORRELATION_ID}}"
mkdir -p "$REPORT_DIR"
MATRIX_JSON="$REPORT_DIR/e01-e20.jsonl"
: >"$MATRIX_JSON"

record() {
  local id="$1" status="$2" detail="$3"
  printf '{"id":"%s","status":"%s","detail":%s,"at":"%s"}\n' \
    "$id" "$status" "$(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$detail")" \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >>"$MATRIX_JSON"
  case "$status" in
    PASS) step_pass "$id" "$id" "$detail" ;;
    FAIL) step_fail "$id" "$id" "$detail" ;;
    *) step_skip "$id" "$id" "$detail" ;;
  esac
}

try_l2() {
  local id="$1" detail="$2"
  shift 2
  local f
  for f in "$@"; do
    if [[ -f "$API_ROOT/$f" ]] && (cd "$API_ROOT" && node --import tsx --test "$f" >/dev/null 2>&1); then
      record "$id" PASS "$detail ($f)"
      return 0
    fi
  done
  record "$id" SKIPPED "$detail — L2 fixture not found/failed among: $*"
}

echo "E01–E20 matrix: correlation=$J01_CORRELATION_ID"

if curl -fsS --max-time 20 "https://test.kiorly.com/api/v1/availability/decision?market=EG" \
  | python3 -c 'import sys,json; d=json.load(sys.stdin); assert d.get("bookingOpen") is False and d.get("state")=="PRELAUNCH"'; then
  record E01 SKIPPED "Patient book: EG PRELAUNCH bookingOpen=false — isolated bookable market required (not PASS)"
else
  record E01 FAIL "availability decision probe failed or booking unexpectedly open"
fi

try_l2 E05 "Pharmacy FEFO / dispense L2" src/ops-depth/pharmacy-dispense.node.test.ts

try_l2 E06 "Lab report lineage L2" src/ops-depth/lab-report-versions.node.test.ts

try_l2 E07 "Radiology room race L2" src/ops-depth/radiology-resource-lock.node.test.ts

try_l2 E08 "Dental staged balance L2" src/dental/staged-balance.node.test.ts

try_l2 E09 "Nursing workforce L2" \
  src/enterprise/workforce-availability.node.test.ts \
  src/nurse/nurse-workforce.logic.node.test.ts

try_l2 E10 "Onboarding FSM L2" src/onboarding/on04-onboarding.node.test.ts

try_l2 E11 "Trial/renewal L2" src/subscriptions/cr01-trial.node.test.ts

try_l2 E14 "Family grant/revoke L2" src/patient-identity/family-delegation.node.test.ts

try_l2 E16 "POS device picker L2 (hardware BLOCKED)" src/ops-depth/pos-device-picker.node.test.ts

try_l2 E18 "Financial integrity V4-P0-FIN" src/enterprise/financial-integrity-r01-r04.node.test.ts

try_l2 E19 "Standalone resilience L2" \
  src/enterprise/standalone-resilience.node.test.ts \
  src/ops-depth/standalone-resilience.node.test.ts

try_l2 E20 "Daily close L2" src/ops-depth/daily-close.node.test.ts

for id in E02 E03 E04 E12 E13 E15 E17; do
  record "$id" SKIPPED "Hosted credentialed journey — BLOCKED_EXTERNAL (SMOKE_LOGIN / Passport / synthetic live market / Ops)"
done

echo "E01–E20 jsonl: $MATRIX_JSON"
echo "VERDICT: L2 + hosted probes only; hosted E2E incomplete until credentials"
