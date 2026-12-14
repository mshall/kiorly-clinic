import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getFlagDefinition } from "./feature-flag-keys";

/**
 * Mirrors FeatureFlagsService.unmanagedProductUnlock policy (08B) without Nest DI.
 * Keep in sync with feature-flags.service.ts UNMANAGED_* sets.
 */
const UNMANAGED_DEFAULT_ON = new Set([
  "clinic.ops_depth_v4",
  "clinic.branch_hours_v2",
  "clinic.patient_profile_v2",
  "clinic.insurance_v2",
  "clinic.invoice_lifecycle",
  "clinic.accountant_export",
  "clinic.credential_expiry_v2",
  "clinic.data_retention_v2",
  "clinic.workflow_automation",
  "clinic.prearrival_checkin",
  "clinic.queue_display_v2",
  "clinic.onboarding_provider_policy",
  "clinic.onboarding_engine",
  "clinic.credential_events",
  "clinic.org_import_receiver",
  "clinic.enterprise_org",
  "clinic.patient_crm_v1",
  "clinic.enterprise_mpi",
  "clinic.enterprise_interop",
  "clinic.business_growth_v1",
  "clinic.migration_hub_v1",
]);

const UNMANAGED_KEEP_LOCKED = new Set([
  "clinic.ai_scribe",
  "clinic.whatsapp_ai_receptionist",
  "clinic.health_twin_marks",
  "clinic.kiorly_pay_gateway",
  "clinic.kiorly_pay_deposits",
  "clinic.pay_collections",
  "clinic.session_plans",
  "dental.kiorly_pay",
  "dental.messaging",
  "dental.comms_via_hub",
  "clinic.comms_via_hub",
  "clinic.continuity_events",
  "clinic.rx_clarification",
  "clinic.agency_requests",
]);

function unmanagedUnlock(key: string): boolean {
  const def = getFlagDefinition(key);
  if (!def) return false;
  if (UNMANAGED_KEEP_LOCKED.has(key)) return false;
  if (def.class === "AI") return false;
  if (UNMANAGED_DEFAULT_ON.has(key)) return true;
  return def.class === "Module" || def.class === "Commercial";
}

describe("08B unmanaged default-ON policy", () => {
  it("unlocks enterprise_org / patient_crm / mpi / growth / migration hub", () => {
    for (const k of [
      "clinic.enterprise_org",
      "clinic.patient_crm_v1",
      "clinic.enterprise_mpi",
      "clinic.business_growth_v1",
      "clinic.migration_hub_v1",
    ]) {
      assert.equal(unmanagedUnlock(k), true, k);
    }
  });

  it("keeps AI and live Pay / messaging safeguards locked", () => {
    for (const k of [
      "clinic.ai_scribe",
      "clinic.kiorly_pay_gateway",
      "clinic.pay_collections",
      "dental.messaging",
      "clinic.continuity_events",
    ]) {
      assert.equal(unmanagedUnlock(k), false, k);
    }
  });
});
