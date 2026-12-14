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

if maybe J02; then
  run_one J02.01 "Nursing staff absence + reassignment" "driver not implemented (needs nurse TEST host + synthetic roster)"
  run_one J02.02 "Nursing visit + family scope" "driver not implemented"
  if (cd "$(dirname "$0")/../../apps/api" && node --import tsx --test src/enterprise/nursing-agency-quote.node.test.ts >/dev/null 2>&1); then
    step_pass J02.03 "Nursing agency quote net (L2)" "1000−200−600=200 net; 6 periods × 200 recover 1200 setup"
  else
    step_fail J02.03 "Nursing agency quote net (L2)" "nursing-agency-quote.node.test.ts failed"
  fi
fi
# Dental §04 display example (also runnable under companions for evidence)
if maybe J02 || maybe J06; then
  if (cd "$(dirname "$0")/../../apps/api" && node --import tsx --test src/dental/staged-balance.node.test.ts >/dev/null 2>&1); then
    step_pass J02.04 "Dental staged balance display (L2)" "EGP 35000/15000/20000 across six stages"
  else
    step_fail J02.04 "Dental staged balance display (L2)" "staged-balance.node.test.ts failed"
  fi
fi
if maybe J03; then
  run_one J03.01 "Enterprise two branches + inherited policy" "partial: enterprise-org refund-policy fixtures exist; journey driver not wired"
  run_one J03.02 "Denied override + approved refund" "driver not implemented"
  run_one J03.03 "Restrictions + audit + group totals" "driver not implemented"
fi
if maybe J04; then
  run_one J04.01 "Financial recon invoice+tenders+partial refund" "partial: product-financial-recon daily-close preview only"
  run_one J04.02 "Commission + payout simulation + reversal" "driver not implemented (Gate D: no live payout)"
  run_one J04.03 "Reopened exception + closed period" "driver not implemented"
fi
if maybe J05; then
  run_one J05.01 "Basic signup → contact verify" "driver not implemented"
  run_one J05.02 "Delegated setup → correction → approval" "driver not implemented"
  run_one J05.03 "Activation → renewal" "driver not implemented"
fi
if maybe J06; then
  run_one J06.01 "Six-sector migration rehearsal" "partial: Migration Hub cores FIXTURE_TESTED; adapters SCAFFOLD"
  run_one J06.02 "Rollback / partial rollback labels" "cutover/rollback cores FIXTURE_TESTED; live worker SCAFFOLD"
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
  run_one J10.02 "Failed migration recovery" "partial: rollback cores FIXTURE_TESTED; drill NOT_RUN"
fi

j01_summary "J02–J10 companion"
j01_exit_code
