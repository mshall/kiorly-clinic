#!/usr/bin/env bash
# V5 closure: executable L2 (fixture) test for every journey step that has no hosted driver able to run without
# credentials. One record per step, ALL listed files required, no fallback, zero-test/skip-hides-coverage = FAIL
# (see l2.sh). L2 is FIXTURE_TESTED only; it is never hosted proof.
#
#   bash scripts/j01/j01-l2.sh
#
set -uo pipefail
source "$(dirname "$0")/lib.sh"
j01_assert_synthetic_target

API_ROOT="$(cd "$(dirname "$0")/../../apps/api" && pwd)"
REPORT_DIR="${J01_REPORT_DIR:-/tmp/${J01_CORRELATION_ID}}"
mkdir -p "$REPORT_DIR"
MATRIX_JSON="$REPORT_DIR/j01-l2.jsonl"
: >"$MATRIX_JSON"
source "$(dirname "$0")/l2.sh"

echo "J01 L2 fixtures: correlation=$J01_CORRELATION_ID"
l2_gate_preflight

try_l2 J01.01.l2 "Passport bearer accepted, identity claims mapped" src/auth/kiorly-bearer.node.test.ts src/auth/kiorly-oidc-config.node.test.ts
try_l2 J01.04.l2 "Slot query: slot engine" src/scheduling/kx03-slot-engine.node.test.ts src/scheduling/fs01-scheduling.node.test.ts
try_l2 J01.05.l2 "Slot hold: provisional booking + optimistic concurrency" src/appointments/provisional-booking.node.test.ts src/common/optimistic-concurrency.node.test.ts
try_l2 J01.06.l2 "Marketplace booking policy + attribution" src/marketplace/kx06-booking-policy.node.test.ts src/appointments/cr02-booking-attribution.node.test.ts
try_l2 J01.07.l2 "Clinic Appointment SoT: marketplace attribution" src/appointments/cr02-booking-attribution.node.test.ts
try_l2 J01.08.l2 "Reception list after reload (scope)" src/marketplace/j01-reception-browser-scope.node.test.ts
try_l2 J01.09.l2 "Reception UI scope contract (browser run is apps/web/e2e/qa01-golden-flow.spec.ts, local only)" src/marketplace/j01-reception-browser-scope.node.test.ts
try_l2 J01.10.l2 "Confirm: appointment state machine" src/common/e44-state-machines.node.test.ts
try_l2 J01.11.l2 "Check-in idempotent" src/front-desk/check-in-idempotent.node.test.ts
try_l2 J01.12.l2 "Encounter opened by check-in / revert" src/front-desk/appointment-check-in-revert.node.test.ts src/encounters/cl05-encounter-lock.node.test.ts
try_l2 J01.13.l2 "Payment: split allocation, cash" src/billing/mn06-split-payments.node.test.ts
try_l2 J01.14.l2 "Receipt: thermal document" src/billing-platform/ux04-thermal-print.node.test.ts
try_l2 J01.15.l2 "Consent policy" src/compliance/sc03-consent-policy.node.test.ts
try_l2 J01.16.l2 "Access revoke stops future reads" src/marketplace/kx11-record-share.node.test.ts
try_l2 J01.17.l2 "Waitlist offer, expiry, single winner" src/messaging/fs03-waitlist-autofill.node.test.ts src/ops-depth/waitlist-recovery.node.test.ts
try_l2 J08.02.l2 "Admin flag override; explicit OFF preserved" src/feature-flags/ff-admin-toggle.node.test.ts src/feature-flags/ff02-resolution.node.test.ts
try_l2 J09.02.l2 "Price publish approval (maker-checker)" src/plans/price-approval.node.test.ts
try_l2 J04.07.l2 "Money: no duplicate posting, no cross-currency totals" src/enterprise/v5-money-closure.node.test.ts src/enterprise/overpayment.node.test.ts src/enterprise/financial-integrity-r01-r04.node.test.ts src/ops-depth/daily-close.node.test.ts

echo "J01 L2 jsonl: $MATRIX_JSON"
j01_summary "J01-L2"
j01_exit_code
