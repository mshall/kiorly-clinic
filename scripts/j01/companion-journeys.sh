#!/usr/bin/env bash
# Companion journeys J02–J10 (Enterprise Launch V2).
# Each journey records PASS | FAIL | SKIPPED via lib.sh. Drivers start as SKIPPED until wired.
#
#   bash scripts/j01/companion-journeys.sh            # all J02–J10
#   bash scripts/j01/companion-journeys.sh J05         # one journey
#
set -uo pipefail
source "$(dirname "$0")/lib.sh"
j01_assert_synthetic_target

run_one() {
  local id="$1" title="$2" reason="$3"
  step_skip "$id" "$title" "$reason"
}

ONLY="${1:-}"

maybe() {
  local id="$1"
  if [[ -n "$ONLY" && "$ONLY" != "$id" && "$ONLY" != "${id%%.*}" ]]; then
    return 1
  fi
  return 0
}

echo "Companion journeys: correlation=$J01_CORRELATION_ID host=$CLINIC_TEST_BASE_URL"

API_ROOT="$(cd "$(dirname "$0")/../../apps/api" && pwd)"
run_l2() {
  local id="$1" title="$2" rel="$3" detail="$4"
  if (cd "$API_ROOT" && node --import tsx --test "$rel" >/dev/null 2>&1); then
    step_pass "$id" "$title" "$detail"
  else
    step_fail "$id" "$title" "$rel failed"
  fi
}

if maybe J02; then
  # L2 pure fixtures only — nurse.test DNS + live roster remain BLOCKED_EXTERNAL
  if (cd "$API_ROOT" && node --import tsx --test \
      src/enterprise/workforce-availability.node.test.ts \
      src/nurse/nurse-workforce.logic.node.test.ts >/dev/null 2>&1); then
    step_pass J02.01 "Nursing staff absence + reassignment (L2)" \
      "approved leave + expired licence block assignment; workforce credentials/replan FIXTURE_TESTED; nurse TEST host still NXDOMAIN"
  else
    step_fail J02.01 "Nursing staff absence + reassignment (L2)" "workforce-availability / nurse-workforce.logic failed"
  fi
  if (cd "$API_ROOT" && node --import tsx --test \
      src/enterprise/nursing-visit-billing.node.test.ts \
      src/patient-identity/family-delegation.node.test.ts >/dev/null 2>&1); then
    step_pass J02.02 "Nursing visit + family scope (L2)" \
      "visit bill + travel reconcile FIXTURE_TESTED; family delegation purpose/revoke FIXTURE_TESTED; live nurse visit AWS still BLOCKED"
  else
    step_fail J02.02 "Nursing visit + family scope (L2)" "nursing-visit-billing / family-delegation failed"
  fi
  run_l2 J02.03 "Nursing agency quote net (L2)" "src/enterprise/nursing-agency-quote.node.test.ts" \
    "1000−200−600=200 net; 6 periods × 200 recover 1200 setup"
fi
# Dental §04 display example (also runnable under companions for evidence)
if maybe J02 || maybe J06; then
  run_l2 J02.04 "Dental staged balance display (L2)" "src/dental/staged-balance.node.test.ts" \
    "EGP 35000/15000/20000 across six stages"
fi

if maybe J03; then
  run_l2 J03.01 "Enterprise inherited refund policy (L2)" "src/enterprise-org/refund-policy.node.test.ts" \
    "refund-policy fixtures FIXTURE_TESTED; live two-branch AWS driver still SKIPPED"
  run_l2 J03.02 "Maker-checker approve/deny thresholds (L2)" "src/enterprise/maker-checker.node.test.ts" \
    "denied override + approve paths FIXTURE_TESTED; live refund journey still needs SMOKE_LOGIN"
  run_l2 J03.03 "Enterprise org group surfaces (L2)" "src/enterprise-org/enterprise-org.node.test.ts" \
    "org/group fixtures FIXTURE_TESTED; live audit totals AWS NOT_RUN"
fi
if maybe J04; then
  run_l2 J04.01 "Daily close + tender preview (L2)" "src/ops-depth/daily-close.node.test.ts" \
    "daily-close core FIXTURE_TESTED; live invoice+partial refund AWS needs staff token"
  if (cd "$API_ROOT" && node --import tsx --test \
      src/enterprise/practitioner-compensation.node.test.ts \
      src/kiorly/commission-decision.node.test.ts \
      src/business-growth/channels/commission-milestones.node.test.ts >/dev/null 2>&1); then
    step_pass J04.02 "Commission + payout simulation + reversal (L2)" \
      "compensation + gate/recon with REVERSED charges + milestone ledger FIXTURE_TESTED; Gate D live payout NOT_RUN"
  else
    step_fail J04.02 "Commission + payout simulation + reversal (L2)" "compensation/commission/milestones failed"
  fi
  run_l2 J04.03 "Exceptions inbox reopen/close (L2)" "src/ops-depth/exceptions-inbox.node.test.ts" \
    "exceptions inbox FIXTURE_TESTED; live closed-period AWS NOT_RUN"
fi
if maybe J05; then
  run_l2 J05.01 "Basic signup → contact verify (L2)" "src/signup/on01-signup.node.test.ts" \
    "phone normalize + disposable email + specialty seeds FIXTURE_TESTED; live OTP AWS needs anti-abuse + SMS"
  if (cd "$API_ROOT" && node --import tsx --test \
      src/onboarding/on04-onboarding.node.test.ts \
      src/enterprise/maker-checker.node.test.ts >/dev/null 2>&1); then
    step_pass J05.02 "Delegated setup → correction → approval (L2)" \
      "onboarding sync/CR-01 steps + maker-checker material-edit invalidate FIXTURE_TESTED; live delegated AWS NOT_RUN"
  else
    step_fail J05.02 "Delegated setup → correction → approval (L2)" "on04-onboarding / maker-checker failed"
  fi
  if (cd "$API_ROOT" && node --import tsx --test \
      src/subscriptions/cr01-trial.node.test.ts \
      src/subscriptions/sub01-policy.node.test.ts >/dev/null 2>&1); then
    step_pass J05.03 "Activation → renewal (L2)" \
      "trial activation progress + renewal reminder policy FIXTURE_TESTED; live renewal AWS needs SMOKE_LOGIN"
  else
    step_fail J05.03 "Activation → renewal (L2)" "cr01-trial / sub01-policy failed"
  fi
fi
if maybe J06; then
  run_l2 J06.01 "Migration Hub cutover checklist (L2)" "src/migration-hub/cutover/cutover-checklist.node.test.ts" \
    "cutover checklist FIXTURE_TESTED; six-sector live rehearsal EXTERNAL_SCOPE / SCAFFOLD"
  run_l2 J06.02 "Migration Hub rollback plan labels (L2)" "src/migration-hub/cutover/rollback-plan.node.test.ts" \
    "rollback plan FIXTURE_TESTED; live worker SCAFFOLD"
fi
# Lab / radiology §04 L2 administrative fixtures (also under companions for evidence)
if maybe J04 || [[ -z "$ONLY" ]]; then
  if (cd "$(dirname "$0")/../../apps/api" && node --import tsx --test src/ops-depth/lab-report-versions.node.test.ts >/dev/null 2>&1); then
    step_pass J04.04 "Lab report v1→v2 lineage (L2)" "original SUPERSEDED; authorised view = v2"
  else
    step_fail J04.04 "Lab report v1→v2 lineage (L2)" "lab-report-versions.node.test.ts failed"
  fi
  if (cd "$(dirname "$0")/../../apps/api" && node --import tsx --test src/ops-depth/radiology-resource-lock.node.test.ts >/dev/null 2>&1); then
    step_pass J04.05 "Radiology room race (L2)" "arrival order wins; not lexicographic holdId"
  else
    step_fail J04.05 "Radiology room race (L2)" "radiology-resource-lock.node.test.ts failed"
  fi
fi
if maybe J07; then
  if (cd "$(dirname "$0")/../../apps/api" && node --import tsx --test src/ops-depth/pos-device-picker.node.test.ts >/dev/null 2>&1); then
    step_pass J07.01 "Device picker states (L2)" "CONNECTED/SIMULATED/OFFLINE/BUSY; no silent nearby pick"
  else
    step_fail J07.01 "Device picker states (L2)" "pos-device-picker.node.test.ts failed"
  fi
  if (cd "$(dirname "$0")/../../apps/api" && node --import tsx --test src/ops-depth/pharmacy-dispense.node.test.ts >/dev/null 2>&1); then
    step_pass J07.02 "Pharmacy partial dispense FEFO (L2)" "recalled excluded; one movement per line"
  else
    step_fail J07.02 "Pharmacy partial dispense FEFO (L2)" "pharmacy-dispense.node.test.ts failed"
  fi
  run_one J07.03 "Physical terminal reconciliation" "simulator ≠ hardware proof (BLOCKED until device lab)"
fi
if maybe J08; then
  # Executable local assertion via unit suite; remote effective-state export separate.
  if (cd "$(dirname "$0")/../../apps/api" && node --import tsx --test src/feature-flags/unmanaged-default-on.node.test.ts >/dev/null 2>&1); then
    step_pass J08.01 "Flag default-ON unit policy" "unmanaged-default-on.node.test.ts PASS (L2); AWS effective export NOT_RUN"
  else
    step_fail J08.01 "Flag default-ON unit policy" "unmanaged-default-on.node.test.ts failed"
  fi
  run_one J08.02 "Admin override + preserved explicit OFF on TEST" "needs Control Center admin credentials + effective-state export"
fi
if maybe J09; then
  if bash "$(dirname "$0")/../egypt-market-scan.sh" >/dev/null 2>&1; then
    step_pass J09.01 "Competitor snapshot → undercut recalculation" "egypt-market-scan.sh PASS (L2 harness); PlanPrice publish NOT_PUBLISHED"
  else
    step_fail J09.01 "Competitor snapshot → undercut recalculation" "egypt-market-scan.sh failed"
  fi
  run_one J09.02 "Catalog → selected plan → contract on TEST" "Ops maker-checker publish required"
fi
if maybe J10; then
  run_one J10.01 "Disaster recovery restore drill" "BLOCKED: isolated restore environment + backup credentials"
  run_l2 J10.02 "Failed migration recovery labels (L2)" "src/migration-hub/cutover/rollback-plan.node.test.ts" \
    "rollback eligibility FIXTURE_TESTED; isolated restore drill BLOCKED_EXTERNAL"
fi
if maybe J04 || [[ -z "$ONLY" ]]; then
  run_l2 J04.06 "Standalone resilience ops (L2)" "src/ops-depth/standalone-resilience.node.test.ts" \
    "standalone resilience FIXTURE_TESTED"
fi

j01_summary "J02–J10 companion"
j01_exit_code
