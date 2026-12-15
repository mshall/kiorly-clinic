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

source "$(dirname "$0")/l2.sh"
record() { l2_record "$@"; }

echo "E01–E20 matrix: correlation=$J01_CORRELATION_ID"

l2_gate_preflight
# E01 runs in an isolated bookable synthetic market; the public Egypt page stays closed (PRELAUNCH).
if ! curl -fsS --max-time 20 "https://test.kiorly.com/api/v1/availability/decision?market=EG" \
  | python3 -c 'import sys,json; d=json.load(sys.stdin); assert d.get("bookingOpen") is False and d.get("state")=="PRELAUNCH"'; then
  record E01.public-closed FAIL "public EG page must stay closed (bookingOpen=false, PRELAUNCH)"
else
  record E01.public-closed PASS "public EG page closed as required"
fi
if [[ -z "${J01_E01_SYNTHETIC_MARKET:-}" ]]; then
  record E01 BLOCKED "isolated bookable synthetic tenant/market not provisioned: set J01_E01_SYNTHETIC_MARKET"
elif curl -fsS --max-time 20 "https://test.kiorly.com/api/v1/availability/decision?market=${J01_E01_SYNTHETIC_MARKET}" \
  | python3 -c 'import sys,json; d=json.load(sys.stdin); assert d.get("bookingOpen") is True'; then
  record E01 PASS "synthetic market ${J01_E01_SYNTHETIC_MARKET} bookingOpen=true (decision probe; booking driver is J01.07)"
else
  record E01 FAIL "synthetic market ${J01_E01_SYNTHETIC_MARKET} not bookable"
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

try_l2 E19 "Standalone resilience L2" src/ops-depth/standalone-resilience.node.test.ts

try_l2 E20 "Daily close L2" src/ops-depth/daily-close.node.test.ts

try_l2 E02 "Reschedule + patient notify L2" src/appointments/reschedule-guard-env.node.test.ts src/messaging/outbox-delivery.node.test.ts
try_l2 E03 "Cancel prepaid + refund L2" src/enterprise-org/refund-policy.node.test.ts
try_l2 E04 "eRx -> pharmacy fulfil L2" src/clinical/e16-erx-claims.node.test.ts src/clinical/erx-policy.node.test.ts src/ops-depth/pharmacy-dispense.node.test.ts
try_l2 E12 "Price publish approval L2" src/plans/price-approval.node.test.ts
try_l2 E13 "Staff role/revoke L2" src/common/rbac-role-check.node.test.ts src/admin/admin-user-role-reset.node.test.ts
try_l2 E15 "Notification fail/retry L2" src/messaging/outbox-delivery.node.test.ts src/messaging/outbox-lag.node.test.ts
try_l2 E17 "Concurrent slot / optimistic concurrency L2" src/common/optimistic-concurrency.node.test.ts src/scheduling/kx03-slot-engine.node.test.ts
# Hosted (credentialed) proof of the above is separate and BLOCKED until prerequisites exist:
for id in E02 E03 E04 E12 E13 E15 E17; do
  record "$id.hosted" BLOCKED "hosted credentialed driver needs SMOKE_LOGIN synthetic tenant + J01_ALLOW_SYNTHETIC_WRITES=1 (L2 above is fixture-only)"
done

echo "E01–E20 jsonl: $MATRIX_JSON"
echo "VERDICT: L2 + hosted probes only; hosted E2E incomplete until credentials"

j01_summary "E01-E20"
j01_exit_code
