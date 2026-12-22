/**
 * 08B / J08 — flag effective-state export (code defaults; no secrets).
 * Usage: npx tsx scripts/export-flag-effective-state.ts > _docs/enterprise-launch-v2/FLAG_EFFECTIVE_STATE.json
 */
import { CLINIC_FLAG_DEFINITIONS, getFlagDefinition } from "../apps/api/src/feature-flags/feature-flag-keys";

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
  // 22 Dec 2026 founder instruction ("turn ALL flags on automatically"): product flags gated only by a founder approval.
  // Unmanaged deployments only; a managed deployment still needs the gate evidence (MFA step-up write in the Control Center).
  "clinic.free_forever_v1",
  "clinic.passport_portal_v1",
  "clinic.passport_signin_v1",
  "clinic.passport_identity_v1",
  "clinic.passport_consent_v1",
  "clinic.passport_v2_g2",
  "clinic.passport_v2_commerce_v1",
  "platform.i18n_fr",
  "platform.i18n_es",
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

function unmanagedUnlock(key: string, className: string): boolean {
  if (UNMANAGED_KEEP_LOCKED.has(key)) return false;
  if (className === "AI") return false;
  if (UNMANAGED_DEFAULT_ON.has(key)) return true;
  return className === "Module" || className === "Commercial";
}

const EXTERNAL_SCOPE_KEYS = new Set([
  "clinic.migration_hub_v1",
  // Kiorly Switch / MH execution surfaces — owned by the parallel Migration Hub assignment (V3 §00).
]);

const rows = CLINIC_FLAG_DEFINITIONS.filter((d) => !d.keyPattern).map((d) => {
  const unlock = unmanagedUnlock(d.key, d.class);
  const external = EXTERNAL_SCOPE_KEYS.has(d.key) || d.key.startsWith("migration.");
  return {
    id: d.key,
    key: d.key,
    class: d.class,
    launchLocked: d.launchLocked,
    gate: d.gate,
    unmanagedDefaultOn: unlock,
    safeguardKeepLocked: UNMANAGED_KEEP_LOCKED.has(d.key) || d.class === "AI",
    scopeOwner: external ? "EXTERNAL_SCOPE_migration_hub" : "kiorly-product",
    note: external
      ? "EXTERNAL_SCOPE — Migration Hub session owns enablement/tests; listed for inventory only"
      : d.launchLocked && unlock
        ? "Launch-locked but unmanaged TEST unlock (08B); explicit admin OFF still wins"
        : d.launchLocked
          ? "Remains OFF until snapshot/gate or KEEP_LOCKED safeguard"
          : "Commercial/Module inherit resolveFlag defaults",
  };
});

const inScope = rows.filter((r) => r.scopeOwner === "kiorly-product");
const out = {
  exportedAt: new Date().toISOString(),
  environment: "code-defaults-unmanaged",
  rule: "08B product capabilities default ON unmanaged; AI/Pay/live messaging KEEP_LOCKED; explicit admin OFF survives; MH flags EXTERNAL_SCOPE",
  counts: {
    total: rows.length,
    inScope: inScope.length,
    unmanagedDefaultOn: inScope.filter((r) => r.unmanagedDefaultOn).length,
    safeguardKeepLocked: inScope.filter((r) => r.safeguardKeepLocked).length,
    externalScope: rows.filter((r) => r.scopeOwner !== "kiorly-product").length,
  },
  rows,
};

// Sanity: named 08B keys present
for (const k of ["clinic.enterprise_org", "clinic.business_growth_v1", "clinic.migration_hub_v1"]) {
  if (!getFlagDefinition(k)) throw new Error(`missing flag ${k}`);
}

process.stdout.write(JSON.stringify(out, null, 2) + "\n");
