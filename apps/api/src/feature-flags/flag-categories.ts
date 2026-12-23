/**
 * Flag enable sweep (founder instruction, 22 Dec 2026): every flag that reaches the Control Center is enabled by default,
 * except the categories below. This file is the ONE place that says which category a registered Clinic flag belongs to.
 * It never changes how a flag resolves (that stays in `feature-flag-resolution.ts` and `feature-flags.service.ts`); it feeds
 * the inventory export (`scripts/export-flag-inventory.ts`) and the CI guard `ff-new-flag-default-enabled.node.test.ts`.
 *
 * Categories
 *  - PRODUCT_FEATURE          not launch-locked; resolves ON by default at every scope (rule 1 of FF02). Nothing to seed.
 *  - LAUNCH_LOCKED_PRODUCT    product capability held OFF only by a gate evidence record in the control plane.
 *  - AI_OR_CLINICAL_AI        founder rule: AI stays OFF until approved one by one. Never swept.
 *  - PROVIDER_MONEY_MESSAGING real payment, real WhatsApp/SMS/email or real provider channel. Providers stay mock. Never swept.
 *  - CLINICAL_OR_COUNSEL_GATED launch-locked, held by clinical-safety or counsel evidence. Never swept.
 *  - SECURITY_CONTROL / KILL_SWITCH / READINESS: none exist as registered flags in this repo (ADR-025 forbids security
 *    controls as flags; `ff-safety-never-flags.node.test.ts` enforces it). The categories are listed so the inventory shows 0 of N.
 */
import type { FlagDefinition } from "./feature-flag-keys";

export type FlagCategory =
  | "PRODUCT_FEATURE"
  | "LAUNCH_LOCKED_PRODUCT"
  | "AI_OR_CLINICAL_AI"
  | "PROVIDER_MONEY_MESSAGING"
  | "CLINICAL_OR_COUNSEL_GATED"
  | "SECURITY_SENSITIVE_ACCESS"
  | "SECURITY_CONTROL"
  | "KILL_SWITCH"
  | "READINESS_PREREQUISITE";

/** Real money, real messaging or real provider channels (providers stay mock). */
export const PROVIDER_MONEY_MESSAGING_KEYS: ReadonlySet<string> = new Set([
  "whatsapp_reminders",
  "clinic.whatsapp_inbound",
  "instapay",
  "fawry",
  "card_payments",
  "patients.whatsapp_onboarding",
  "nurse.family_updates",
  "clinic.whatsapp_ai_receptionist",
  "clinic.kiorly_pay_gateway",
  "clinic.kiorly_pay_deposits",
  "clinic.pay_collections",
  "clinic.comms_via_hub",
  "dental.messaging",
  "dental.comms_via_hub",
  "dental.kiorly_pay",
]);

/** Launch-locked and held by clinical-safety, clinical-governance or counsel evidence (never a founder-only gate). */
export const CLINICAL_OR_COUNSEL_GATED_KEYS: ReadonlySet<string> = new Set([
  "clinic.home_visits",
  "clinic.session_plans",
  "clinic.health_twin_marks",
  "clinic.continuity_events",
  "clinic.rx_clarification",
  "clinic.agency_requests",
  "patients.marketplace_acquisition",
  "nurse.care_plans",
  "nurse.mar",
  "nurse.replacement_suggestions",
  "nurse.payroll_draft",
  "nurse.individual_kiorly_listing",
  "dental.enabled",
  "dental.marketplace",
  "dental.imaging",
  "dental.erx_handoff",
  "dental.patient_app",
  "dental.vertical_events",
  "dental.dictation",
  "nurse.dictation",
  "clinic.physio_dictation",
  "clinic.vertical_events",
  "clinic.specialty_templates.<code>",
]);

/**
 * W104 (24 Dec 2026): flags that switch ON a NEW authentication scope or external access path. They are not safety controls
 * (ADR-025: no flag ever switches a control OFF), but a new credential surface must be enabled per environment on purpose,
 * so the enable sweep never turns it on.
 */
export const SECURITY_SENSITIVE_ACCESS_KEYS: ReadonlySet<string> = new Set(["clinic.direct_site_api_v1"]);

/** Launch-locked keys that are AI by nature although their class is not `AI`. */
const AI_BY_NATURE_KEYS: ReadonlySet<string> = new Set(["dental.ai", "dental.dictation", "nurse.dictation", "clinic.physio_dictation"]);

export function categorizeFlag(def: Pick<FlagDefinition, "key" | "class" | "launchLocked">): FlagCategory {
  if (def.class === "AI" || AI_BY_NATURE_KEYS.has(def.key)) return "AI_OR_CLINICAL_AI";
  if (PROVIDER_MONEY_MESSAGING_KEYS.has(def.key)) return "PROVIDER_MONEY_MESSAGING";
  if (def.launchLocked && SECURITY_SENSITIVE_ACCESS_KEYS.has(def.key)) return "SECURITY_SENSITIVE_ACCESS";
  if (def.launchLocked && CLINICAL_OR_COUNSEL_GATED_KEYS.has(def.key)) return "CLINICAL_OR_COUNSEL_GATED";
  return def.launchLocked ? "LAUNCH_LOCKED_PRODUCT" : "PRODUCT_FEATURE";
}

/**
 * New-flag rule (CI): a flag key that is NOT in the committed inventory baseline must be created enabled
 * (`launchLocked: false`) unless its category is exempt. Exempt categories are decided here, in review, never silently.
 */
export const NEW_FLAG_MAY_BE_LOCKED: ReadonlySet<FlagCategory> = new Set<FlagCategory>([
  "AI_OR_CLINICAL_AI",
  "PROVIDER_MONEY_MESSAGING",
  "CLINICAL_OR_COUNSEL_GATED",
  "SECURITY_SENSITIVE_ACCESS",
  "SECURITY_CONTROL",
  "KILL_SWITCH",
  "READINESS_PREREQUISITE",
]);

/**
 * DECISION RECORD (not applied at runtime): launch-locked PRODUCT flags that the founder's 22 Dec instruction would enable on
 * AWS TEST. Their only gate is a founder approval (admin write, MFA step-up) recorded in the control plane. This set is NOT
 * consulted by `FeatureFlagsService`; extending `UNMANAGED_DEFAULT_ON` with it (see `_docs/flags/FLAG_ENABLE_SWEEP_2026-12-22.md`)
 * is the proposed change and waits for the coordinator's decision. The MFA step-up on the Control Center write path is untouched.
 */
export function proposedUnmanagedUnlock(defs: readonly Pick<FlagDefinition, "key" | "class" | "launchLocked">[], alreadyUnlocked: ReadonlySet<string>): string[] {
  return defs
    .filter((d) => d.launchLocked && categorizeFlag(d) === "LAUNCH_LOCKED_PRODUCT" && !alreadyUnlocked.has(d.key))
    .map((d) => d.key)
    .sort();
}
