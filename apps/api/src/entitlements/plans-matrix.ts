import { PlanKey } from "@prisma/client";
import type { FeatureFlagKey } from "../feature-flags/feature-flag-keys";

/** Canonical entitlement keys (PL-04). Source for seed, docs, and controller map. */
export const MODULE_ENTITLEMENT_KEYS = [
  "mod_clinical",
  "mod_front_desk",
  "mod_operations",
  "mod_invoices",
  "mod_revenue",
  "mod_expenses",
  "mod_hr",
  "mod_payroll",
  "mod_reports",
  "mod_messaging",
  "mod_integrations",
  "mod_data_explorer",
  "ai_assistant",
  "ai_scribe",
  "deposits",
  /** ADR-039 telehealth (P2P WebRTC): ON for every plan for now; flip per plan here (no code change elsewhere). */
  "telehealth_video",
  "multi_branch",
  "enterprise_org",
  "whatsapp_reminders",
  "card_payments",
  "instapay",
  "fawry",
  "dedicated_support",
  "pack_dental",
  "pack_aesthetics",
  "pack_physio",
  /** Rev 2.3 home visits: booking/execution/safety are in EVERY tier (P5); route view + dispatch are tiered (KX-05 plans table). */
  "home_route_view",
  "home_dispatch",
  /** KX-23 §05 Nurse edition (only true on the NURSE_* plans and Enterprise). */
  "nurse_family_updates",
  "nurse_private_duty_shifts",
  /** KNLAB01: sample collection against a lab order handed to Kiorly Lab (Nurse Pro and above). */
  "nurse_lab_samples",
  "nurse_agency",
  /** Kiorly staff mobile app (commercial entitlement, NOT a safety control: the safety-alert inbox works on every plan). */
  "mobile_staff_app",
  "max_clinicians",
  "max_branches",
  "max_assistant_seats",
] as const;

export type ModuleEntitlementKey = (typeof MODULE_ENTITLEMENT_KEYS)[number];

export type EntitlementSeedValue = boolean | number | string | Record<string, unknown>;

export type ControllerPolicy =
  | { kind: "open" }
  | { kind: "platform" }
  | { kind: "webhook" }
  | { kind: "gated"; entitlement: string }
  | { kind: "mixed"; entitlement: string; minDecorators: number };

/** Relative path under `apps/api/src`. */
export const CONTROLLER_ENTITLEMENT_POLICIES: Record<string, ControllerPolicy> = {
  "admin/platform-admin.controller.ts": { kind: "platform" },
  /** Kiorly: gated by MobileInterceptor (`mobile_staff_app`), with the ADR-025 safety-alert routes open on every plan. */
  "mobile/mobile.controller.ts": { kind: "open" },
  "mobile/growth-marketing-mobile.controller.ts": { kind: "open" }, // GRW-P2-C: same /mobile/* plan gate; Growth module scoping and doctor-own-profile rule in the service
  "growth/provider-marketing/provider-marketing.controller.ts": { kind: "open" }, // GRW-P2-C: growth.provider_marketing_v2 on the new actions; Growth role matrix in the services
  "credits/credits.controller.ts": { kind: "open" }, // GRW-P2-W: clinic.provider_credit_v2 / clinic.usage_bundles via @RequiresFeature; owner/finance roles in the controller
  "marketplace/marketplace-provider-verification.controller.ts": { kind: "webhook" }, // GRW-P2-C: HMAC marketplace client (Kiorly ops reads a request and delivers the decision)
  "mobile/growth-mobile.controller.ts": { kind: "open" }, // /mobile/* is plan-gated by MobilePlanGuard (mobile_staff_app); the module key clinic.growth scopes roles
  "admin/admin.controller.ts": { kind: "open" },
  "workflow-automation/workflow-automation.controller.ts": { kind: "open" }, // v5.1 durable workflows: flag OFF, 403 while off; main was red without this entry
  "enterprise-org/enterprise-org.controller.ts": { kind: "gated", entitlement: "enterprise_org" },
  "passport-identity/passport-identity.controller.ts": { kind: "open" }, // clinic.passport_identity_v1 (launch-locked, OFF) on every action; role checks and two-person decisions in the service
  "passport-consent/passport-consent.controller.ts": { kind: "open" }, // clinic.passport_consent_v1 (launch-locked, OFF) on every action; role, authority and consent checks in the services
  "passport-v2-g2/passport-v2-g2.controller.ts": { kind: "open" }, // clinic.passport_v2_g2 (launch-locked, OFF) on every action; role checks in the service
  "passport-v2-g3/passport-v2-g3.controller.ts": { kind: "open" }, // clinic.passport_v2_commerce_v1 (launch-locked, OFF) on every action; staff role checks and tenant scope in the services
  "passport-portal/passport-portal.controller.ts": { kind: "open" }, // clinic.passport_portal_v1 (launch-locked, OFF) on every action; role checks in the service. The public route only serves PUBLISHED portals
  "patient-crm/patient-crm.controller.ts": { kind: "gated", entitlement: "enterprise_org" }, // clinic.patient_crm_v1 + Enterprise plan; read-only segment counts
  "admin/data-explorer/admin-data-explorer.controller.ts": { kind: "gated", entitlement: "mod_data_explorer" },
  /** Token download only (no JWT); token proves access to a READY org backup artifact. */
  "admin/data-explorer/org-backup-download.controller.ts": { kind: "open" },
  "appointments/appointments.controller.ts": { kind: "open" },
  "appointments/deposit-links.controller.ts": { kind: "gated", entitlement: "deposits" },
  "appointments/public-deposit-link.controller.ts": { kind: "open" },
  "assistant/assistant.controller.ts": { kind: "gated", entitlement: "ai_assistant" },
  "auth/auth.controller.ts": { kind: "open" },
  "auth/kiorly-oidc.controller.ts": { kind: "open" },
  "billing/billing.controller.ts": { kind: "open" },
  "ops-depth/ops-depth.controller.ts": { kind: "open" }, // clinic.ops_depth_v4 Module ON (14 Dec 2026); writes still feature-gated in services when OFF
  "business-growth/business-growth.controller.ts": { kind: "open" }, // clinic.business_growth_v1 OFF; sales/platform roles; no PHI; public Switch/ROI in same file
  "migration-hub/migration-hub.controller.ts": { kind: "open" }, // clinic.migration_hub_v1 OFF; reuses ImportJob/OpsMigrationJob; no PHI surface
  "free-forever/free-forever.controller.ts": { kind: "open" }, // clinic.free_forever_v1 OFF (403 FEATURE_DISABLED); owner/admin roles in the service; overlay on the entitlement map, no payment
  "enterprise-mpi/enterprise-mpi.controller.ts": { kind: "open" },
  "enterprise-interop/enterprise-interop.controller.ts": { kind: "open" },
  "appointments/recall-queue.controller.ts": { kind: "open" }, // clinic.ops_depth_v4; preview-only ordering
  "billing/patient-money.controller.ts": { kind: "gated", entitlement: "mod_invoices" },
  "billing/cashier-shifts.controller.ts": { kind: "gated", entitlement: "mod_invoices" },
  "billing/split-payments.controller.ts": { kind: "gated", entitlement: "mod_invoices" },
  "kiorly/commission-collections.controller.ts": { kind: "open" }, // COM-1: provider-side commission transparency; access is decided by the finance/owner/admin rule of CommissionCollectionsService (GET /access), not by a plan entitlement
  "billing/pay/pay-collections.controller.ts": { kind: "open" }, // LG-INT-PAY-12..16: no plan entitlement today (role checks are in PayCollectionsService); gating it by plan is a pricing decision for the founder
  "provider-host/insurance-provider.controller.ts": { kind: "gated", entitlement: "mod_invoices" }, // E34: also off by default (PROVIDER_INSURANCE_ENABLED, 404)
  "billing/claims.controller.ts": { kind: "gated", entitlement: "mod_invoices" },
  "revenue-share/revenue-share.controller.ts": { kind: "gated", entitlement: "mod_revenue" },
  "revenue-share/g01-w329-invoice-ledger-reconcile.controller.ts": { kind: "gated", entitlement: "mod_revenue" },
  "dev-inbox/dev-inbox.controller.ts": { kind: "open" },
  "feature-flags/feature-flags.controller.ts": { kind: "open" },
  "scope-of-practice/scope-of-practice.controller.ts": { kind: "open" },
  "feature-flags/kiorly-flag-webhook.controller.ts": { kind: "webhook" },
  "comms-hub/comms-hub.controller.ts": { kind: "webhook" }, // ADR-101: signed Kiorly hub status callbacks (fails closed without a configured secret)
  "growth/growth-referral.controller.ts": { kind: "open" },
  /** GRW-P1-D1: links work standalone (no Kiorly entitlement); plan limits are applied in the service (growth-plan-limits.ts). */
  "growth/provider-links/provider-links.controller.ts": { kind: "open" },
  "growth/b2b/b2b-referral.controller.ts": { kind: "open" }, // GRW-P4-C: growth.provider_marketing_v2 on send; Growth role matrix in the service; company data only
  "growth/b2b/b2b-mobile.controller.ts": { kind: "open" }, // GRW-P4-C: /mobile/* is plan-gated by MobilePlanGuard (mobile_staff_app)
  "growth/provider-links/public-link.controller.ts": { kind: "open" },
  "billing-platform/kiorly-invoices.controller.ts": { kind: "open" },
  "billing-platform/kiorly-billing-payments.controller.ts": { kind: "open" },
  "billing-platform/kiorly-payments-webhook.controller.ts": { kind: "webhook" },
  "billing-platform/settlement.controller.ts": { kind: "open" },
  "billing-platform/kiorly-progress.controller.ts": { kind: "open" },
  "billing-platform/monthly-statement.controller.ts": { kind: "open" },
  "billing-platform/pay-booking-matrix.controller.ts": { kind: "open" }, // sandbox simulate only; finance roles in controller; no live PSP
  "clinic-ai/clinic-ai.controller.ts": { kind: "mixed", entitlement: "ai_scribe", minDecorators: 4 },
  "clinical/clinical.controller.ts": { kind: "gated", entitlement: "mod_clinical" },
  "health-twin/health-twin.controller.ts": { kind: "gated", entitlement: "mod_clinical" }, // E51: also off by default (clinic.health_twin_marks); role, clinic scope and consent checked in the service, audited
  "clinical/rx-share.controller.ts": { kind: "open" },
  "clinical/rx-jwks.controller.ts": { kind: "open" }, // ADR-066: public key set, public keys only, 404 while ERX_JWKS_ENABLED is off
  "clinical/erx-notices.controller.ts": { kind: "open" }, // own eRx notices (JWT) and the signed Kiorly pharmacy-chosen event; both off unless ERX_DOCTOR_NOTICES
  "clinical/care-pathway/care-pathway.controller.ts": { kind: "gated", entitlement: "mod_clinical" }, // E21: also off by default (CARE_PATHWAY_ENABLED, 404); tenant from the token, role-checked in the service
  "fhir/fhir.controller.ts": { kind: "gated", entitlement: "mod_clinical" }, // E12: ON by default (FHIR_EXPORT_ENABLED=false is the kill switch, 404); role- and scope-checked in the service, audited, rate limited
  "clinical/lab-orders.controller.ts": { kind: "mixed", entitlement: "mod_clinical", minDecorators: 1 }, // L-P1-1: staff routes gated by mod_clinical; the public verify route in the same file is open (token + throttle)
  "clinical/radiology-referrals.controller.ts": { kind: "mixed", entitlement: "mod_clinical", minDecorators: 1 }, // Radiology referrals: staff routes gated by mod_clinical; the public verify route in the same file is open (opaque reference + throttle)
  "cohorts/public-cohorts.controller.ts": { kind: "open" },
  "clinician-verification/clinician-verification.controller.ts": { kind: "open" },
  "clinician-verification/profession.controller.ts": { kind: "open" },
  "clinical/physio.controller.ts": { kind: "mixed", entitlement: "pack_physio", minDecorators: 1 },
  /** Wave 2 physio rows: the service requires an explicitly enabled pack_physio (activePacksFor), stricter than the plan entitlement. */
  "clinical/physio-wc.controller.ts": { kind: "open" },
  "clinician-verification/platform-verifications.controller.ts": { kind: "platform" },
  "clinics/clinics.controller.ts": { kind: "open" },
  "compliance/compliance.controller.ts": { kind: "open" },
  "exports/exports.controller.ts": { kind: "open" },
  "dashboard/dashboard.controller.ts": { kind: "open" },
  "dashboard/g01-s15a-owner-finance-summary.controller.ts": { kind: "open" },
  "dashboard/g01-w432-cash-movements.controller.ts": { kind: "open" },
  "encounters/encounters.controller.ts": { kind: "open" },
  "expenses/expenses.controller.ts": { kind: "gated", entitlement: "mod_expenses" },
  "supplier-payables/g01-w521-supplier-payables.controller.ts": { kind: "gated", entitlement: "mod_expenses" },
  "agency-requests/agency-requests.controller.ts": { kind: "gated", entitlement: "mod_front_desk" }, // also off by default (clinic.agency_requests)
  "front-desk/front-desk.controller.ts": { kind: "gated", entitlement: "mod_front_desk" },
  "receptionist/desk-assist.controller.ts": { kind: "gated", entitlement: "mod_front_desk" }, // V5.1 staff decision support, also off by default (RECEPTIONIST_ASSIST_ENABLED)
  "health/health.controller.ts": { kind: "open" },
  /** Owner and group admin only; available on every plan (checked in the controller). */
  "org-settings/operating-settings.controller.ts": { kind: "open" },
  "hr/hr.controller.ts": { kind: "gated", entitlement: "mod_hr" },
  "integrations/integration-admin.controller.ts": { kind: "gated", entitlement: "mod_integrations" },
  "integrations/integration-webhooks-admin.controller.ts": { kind: "gated", entitlement: "mod_integrations" },
  "integrations/integrations-appointments.controller.ts": { kind: "gated", entitlement: "mod_integrations" },
  "integrations/integrations-operations.controller.ts": { kind: "gated", entitlement: "mod_integrations" },
  "invoices/invoices.controller.ts": { kind: "gated", entitlement: "mod_invoices" },
  "invoices/g01-s15a-invoice-document.controller.ts": { kind: "gated", entitlement: "mod_invoices" },
  "invoices/g01-w432-invoice-terms.controller.ts": { kind: "gated", entitlement: "mod_invoices" },
  "legal/legal.controller.ts": { kind: "open" },
  "legal/public-legal.controller.ts": { kind: "open" },
  "markets/markets.controller.ts": { kind: "platform" },
  "markets/tenant-market.controller.ts": { kind: "open" },
  "messaging/installment-reminders.controller.ts": { kind: "gated", entitlement: "mod_invoices" },
  "messaging/digests.controller.ts": { kind: "open" },
  "push/push.controller.ts": { kind: "open" },
  "messaging/messaging.controller.ts": { kind: "gated", entitlement: "mod_messaging" },
  "messaging/whatsapp-ai-receptionist.controller.ts": { kind: "gated", entitlement: "mod_messaging" },
  "onboarding/onboarding.controller.ts": { kind: "open" },
  "onboarding/imports/imports.controller.ts": { kind: "open" },
  "users/invitations/invitations.controller.ts": { kind: "open" },
  "sales-reps/sales-reps.controller.ts": { kind: "open" },
  "audit/audit-integrity.controller.ts": { kind: "open" }, // E48: read-only audit tamper evidence; AUDIT_INTEGRITY_ENABLED (default ON, =false is the kill switch) and organisation-administrator check in the service; no plan entitlement
  "financial-intelligence/command-center.controller.ts": { kind: "gated", entitlement: "mod_reports" },
  "clinical/inbound-events.controller.ts": { kind: "open" }, // E46: inbound dead-letter view and replay; INBOUND_DLQ_ENABLED (default ON when the PHI cipher key is present, =false is the kill switch) and organisation-administrator check in the service; no plan entitlement
  "observability/slo/slo.controller.ts": { kind: "open" }, // E50: platform operators only (isPlatformSuperAdmin) and SLO_STATS_ENABLED (default ON, =false turns it off); not an organisation feature
  "messaging/whatsapp-webhook.controller.ts": { kind: "webhook" },
  "messaging/email-bounce.controller.ts": { kind: "webhook" },
  "messaging/providers/provider-webhooks.controller.ts": { kind: "webhook" },
  "messaging/public-appointment-reschedule.controller.ts": { kind: "open" },
  "operations/operations.controller.ts": { kind: "gated", entitlement: "mod_operations" },
  "patients/patients.controller.ts": { kind: "open" },
  // ADR-110: launch-locked patients.marketplace_acquisition (OFF → FEATURE_DISABLED); no plan entitlement
  "patients/acquisition-invite.controller.ts": { kind: "open" },
  "patient-identity/identity.controller.ts": { kind: "open" },
  "patient-identity/registration.controller.ts": { kind: "open" },
  "patient-identity/public-registration.controller.ts": { kind: "open" },
  "patient-onboarding/emergency.controller.ts": { kind: "open" },
  "patient-onboarding/kiosk.controller.ts": { kind: "open" },
  "patient-onboarding/kiosk-public.controller.ts": { kind: "open" },
  "patient-onboarding/offline-drafts.controller.ts": { kind: "open" },
  "patient-onboarding/passport.controller.ts": { kind: "open" },
  "patient-identity/registration-invites.controller.ts": { kind: "open" },
  "patient-identity/onboarding-analytics.controller.ts": { kind: "open" },
  "patient-identity/patient-relationships.controller.ts": { kind: "open" },
  "plans/platform-plans.controller.ts": { kind: "platform" },
  "subscriptions/platform-subscriptions.controller.ts": { kind: "platform" },
  "billing-platform/kiorly-pay-refunds.controller.ts": { kind: "platform" },
  "plans/public-plans.controller.ts": { kind: "open" },
  "kiorly/platform-kiorly-rates.controller.ts": { kind: "platform" },
  "kiorly/platform-commission-disputes.controller.ts": { kind: "platform" },
  "kiorly/public-kiorly-fees.controller.ts": { kind: "open" },
  "kiorly/kiorly-billing-charges.controller.ts": { kind: "open" },
  "kiorly/commission-decisions.controller.ts": { kind: "open" },
  "marketplace/marketplace.controller.ts": { kind: "webhook" },
  "direct-site/direct-site.controller.ts": { kind: "webhook" }, // W104: HMAC-signed machine API like /marketplace/v1; flag + clinic allowlist enforced in the service
  "marketplace/marketplace-lab-events.controller.ts": { kind: "webhook" }, // L-P1-1: signed Kiorly lab events (HMAC marketplace client)
  "promotions/promotions.controller.ts": { kind: "open" }, // GRW-P2-S: gated by the flag clinic.provider_credit_v2 and the owner and admin roles in the controller
  "promotions/promotions-marketplace.controller.ts": { kind: "webhook" }, // GRW-P2-S: signed Kiorly commands (HMAC marketplace client)
  "marketplace/marketplace-referral-links.controller.ts": { kind: "webhook" }, // HMAC marketplace client (link registry lookup for Kiorly), same guard as marketplace.controller.ts
  "marketplace/marketplace-staff-phone-match.controller.ts": { kind: "webhook" }, // HMAC marketplace client (RF_PROVIDER_COLLUSION: keyed phone hashes in, one boolean out)
  "marketplace/kiorly-import.controller.ts": { kind: "webhook" },
  "marketplace/kiorly-connection.controller.ts": { kind: "webhook" },
  "marketplace/kiorly-admin-markets.controller.ts": { kind: "webhook" },
  "marketplace/kiorly-admin-plans.controller.ts": { kind: "webhook" }, // signed Kiorly admin route (MARKET_ADMIN scope), same as markets
  "marketplace/billing-projection.controller.ts": { kind: "webhook" }, // FINAL-017 FIN-01 signed billing-projection read (MARKET_ADMIN)
  "marketplace/adoption-signals.controller.ts": { kind: "webhook" }, // CLOSE-020 signed adoption aggregates (MARKET_ADMIN)
  "marketplace/kiorly-connect.controller.ts": { kind: "open" },
  "marketplace/kiorly-front-door.controller.ts": { kind: "open" },
  "home-visits/home-visits.controller.ts": { kind: "open" },
  "home-visits/home-visit-internal.controller.ts": { kind: "webhook" },
  /** ADR-039: telehealth_video + telehealth.video are checked inside the service so already-scheduled visits stay reachable (flag OFF never hides data). */
  "telehealth/telehealth.controller.ts": { kind: "open" },
  "telehealth/telehealth-public.controller.ts": { kind: "open" },
  "telehealth/telehealth-internal.controller.ts": { kind: "webhook" },
  "nurse/nurse-edition.controller.ts": { kind: "open" },
  "nurse/nurse-clinical.controller.ts": { kind: "open" },
  "nurse/visit-plans.controller.ts": { kind: "open" },
  "nurse/nurse-mar.controller.ts": { kind: "open" },
  "nurse/nurse-lab.controller.ts": { kind: "open" },
  "nurse/nurse-agency.controller.ts": { kind: "open" },
  "nurse/nurse-workforce.controller.ts": { kind: "open" }, // V5: nurse.replacement_suggestions and nurse.payroll_draft (launch-locked OFF) and the manager/dispatcher roles checked in the service
  "nurse/nurse-wc.controller.ts": { kind: "open" },
  "document-capture/document-capture.controller.ts": { kind: "open" }, // DC-07: every route is tenant-scoped, role- and ownership-checked in the service; kill switch DOCUMENT_CAPTURE_UPLOADS
  "nurse/clinic-wc.controller.ts": { kind: "open" },
  "nurse/clinic-insurance-v2.controller.ts": { kind: "open" }, // CM06: clinic.insurance_v2 (launch-locked OFF) and the staff/manager roles checked in the service
  "compliance/retention.controller.ts": { kind: "open" }, // CM09: clinic.data_retention_v2 (launch-locked OFF) and the owner role checked in the service
  "reports/accountant-export.controller.ts": { kind: "open" }, // CM10: clinic.accountant_export (launch-locked OFF) and the owner/manager/finance roles checked in the service
  "patients/patient-profile.controller.ts": { kind: "open" }, // CM04: clinic.patient_profile_v2 (launch-locked OFF) checked in the service; patient read/edit rules as today
  "scheduling/branch-hours.controller.ts": { kind: "open" }, // CM03: clinic.branch_hours_v2 (launch-locked OFF) and the manager role checked in the service // FC-WC shared rows for every clinic: clinic.feedback / credential_alerts / data_requests / insurance_claims checked in the services; manager and front-desk roles there
  "scheduling/prearrival.controller.ts": { kind: "open" }, // CM11: clinic.prearrival_checkin (launch-locked OFF); staff role in the service; the public link is a hashed token
  /** contracts 1.57.0 /vertical/v1: HMAC-signed Kiorly calls (marketplace guard); NURSE edition and pack_physio organisations only. */
  "nurse/vertical-v1.controller.ts": { kind: "webhook" },
  "marketplace/marketplace-org.controller.ts": { kind: "open" },
  "marketplace/marketplace-listings-profile.controller.ts": { kind: "open" },
  "marketplace/kiorly-settings.controller.ts": { kind: "open" },
  "marketplace/public-booking-page.controller.ts": { kind: "open" },
  "marketplace/record-share-clinic.controller.ts": { kind: "open" },
  "reports/reports.controller.ts": { kind: "gated", entitlement: "mod_reports" },
  "revenue/revenue.controller.ts": { kind: "gated", entitlement: "mod_revenue" },
  "scheduling/scheduling.controller.ts": { kind: "open" },
  "signup/public-signup.controller.ts": { kind: "open" },
  "support/support.controller.ts": { kind: "open" },
  "user-clinic-privilege-grants/user-clinic-privilege-grants.controller.ts": { kind: "open" },
  "user-money-visibility/user-money-visibility.controller.ts": { kind: "open" },
  "user-nav-tabs/tenant-role-nav-tabs.controller.ts": { kind: "open" },
  "user-nav-tabs/user-nav-tabs.controller.ts": { kind: "open" },
  "users/users.controller.ts": { kind: "open" },
  "users/dashboard-layout.controller.ts": { kind: "open" },
  "users/user-preferences.controller.ts": { kind: "open" },
  "usage/usage.controller.ts": { kind: "open" },
};

export const FEATURE_FLAG_ENTITLEMENT: Record<FeatureFlagKey, string> = {
  ai_assistant: "ai_assistant",
  whatsapp_reminders: "whatsapp_reminders",
  card_payments: "card_payments",
  instapay: "instapay",
  fawry: "fawry",
};

export const ENTITLEMENT_MIN_PLAN: Record<string, PlanKey> = {
  mod_clinical: PlanKey.LITE,
  mod_front_desk: PlanKey.LITE,
  mod_operations: PlanKey.CLINIC,
  mod_invoices: PlanKey.LITE,
  mod_revenue: PlanKey.LITE,
  mod_expenses: PlanKey.PRO,
  mod_hr: PlanKey.PRO,
  mod_payroll: PlanKey.CLINIC,
  mod_reports: PlanKey.LITE,
  mod_messaging: PlanKey.PRO,
  mod_integrations: PlanKey.CLINIC,
  mod_data_explorer: PlanKey.CLINIC,
  ai_assistant: PlanKey.PRO,
  ai_scribe: PlanKey.PRO,
  deposits: PlanKey.LITE,
  telehealth_video: PlanKey.LITE,
  multi_branch: PlanKey.CLINIC,
  whatsapp_reminders: PlanKey.PRO,
  card_payments: PlanKey.LITE,
  instapay: PlanKey.LITE,
  fawry: PlanKey.LITE,
  dedicated_support: PlanKey.ENTERPRISE,
  enterprise_org: PlanKey.ENTERPRISE,
  pack_dental: PlanKey.PRO,
  pack_aesthetics: PlanKey.PRO,
  pack_physio: PlanKey.LITE,
  home_route_view: PlanKey.PRO,
  home_dispatch: PlanKey.CLINIC,
  nurse_family_updates: PlanKey.NURSE_PRO,
  nurse_private_duty_shifts: PlanKey.NURSE_PRO,
  nurse_lab_samples: PlanKey.NURSE_PRO,
  nurse_agency: PlanKey.NURSE_AGENCY,
  mobile_staff_app: PlanKey.LITE,
  max_clinicians: PlanKey.PRO,
  max_branches: PlanKey.CLINIC,
  max_assistant_seats: PlanKey.PRO,
};

/** Sidebar tab → entitlement required (PL-06 presets). `profile` / core clinical tabs are not listed. */
export const NAV_TAB_ENTITLEMENT: Record<string, string> = {
  operations: "mod_operations",
  expenses: "mod_expenses",
  revenue: "mod_revenue",
  hr: "mod_hr",
  reports: "mod_reports",
  doctor_revenue: "mod_revenue",
};

/** PL-06 marketing nav presets (intersected with role/user grants on `/auth/me`). */
export const PLAN_NAV_TAB_PRESETS: Record<PlanKey, readonly string[]> = {
  [PlanKey.LITE]: [
    "dashboard",
    "appointments",
    "patients",
    "encounters",
    "revenue",
    "admin",
    "customer_support",
    "profile",
  ],
  [PlanKey.PRO]: [
    "dashboard",
    "appointments",
    "patients",
    "encounters",
    "revenue",
    "admin",
    "customer_support",
    "profile",
    "reports",
    "clinics",
    "expenses",
    // mod_hr is true on Pro — sidebar must expose HR (was Clinic-only; admins lost the tab).
    "hr",
  ],
  [PlanKey.CLINIC]: [
    "dashboard",
    "appointments",
    "patients",
    "encounters",
    "revenue",
    "admin",
    "customer_support",
    "profile",
    "reports",
    "clinics",
    "expenses",
    "operations",
    "hr",
  ],
  /** Nurse edition (KX-23 §03): Today · Visits · Patients · Care plans · Payments · Reports · Settings (Team/Dispatch for agencies). Tab ids reuse the existing nav keys; labels are edition terminology in the web. */
  [PlanKey.NURSE_LITE]: ["dashboard", "appointments", "patients", "encounters", "revenue", "admin", "customer_support", "profile"],
  [PlanKey.NURSE_PRO]: ["dashboard", "appointments", "patients", "encounters", "revenue", "reports", "admin", "customer_support", "profile"],
  [PlanKey.NURSE_AGENCY]: ["dashboard", "appointments", "patients", "encounters", "revenue", "reports", "hr", "admin", "customer_support", "profile"],
  [PlanKey.ENTERPRISE]: [
    "dashboard",
    "patients",
    "encounters",
    "appointments",
    "operations",
    "clinics",
    "expenses",
    "revenue",
    "hr",
    "reports",
    "customer_support",
    "admin",
    "doctor_revenue",
    "profile",
  ],
};

export const PLAN_MATRIX = {
  /** Solo (EG launch): 1 doctor, 1 branch, 2 staff. Clinical modules ON for paid Solo (was marketplace-gated OFF — see Docs/EG_LAUNCH_PRICING.md). */
  [PlanKey.LITE]: {
    max_clinicians: 1,
    max_branches: 1,
    max_assistant_seats: 2,
    mod_clinical: true,
    mod_front_desk: true,
    mod_operations: false,
    mod_invoices: true,
    mod_revenue: true,
    mod_expenses: false,
    mod_hr: false,
    mod_payroll: false,
    mod_reports: true,
    mod_messaging: false,
    mod_integrations: false,
    mod_data_explorer: false,
    ai_assistant: false,
    ai_scribe: false,
    deposits: true,
    telehealth_video: true,
    multi_branch: false,
    enterprise_org: false,
    whatsapp_reminders: false,
    card_payments: true,
    instapay: true,
    fawry: true,
    dedicated_support: false,
    pack_dental: false,
    pack_aesthetics: false,
    pack_physio: false,
    home_route_view: false,
    home_dispatch: false,
    nurse_family_updates: false,
    nurse_private_duty_shifts: false,
    nurse_lab_samples: false,
    nurse_agency: false,
    mobile_staff_app: true,
  },
  /** Team (highlighted): up to 5 doctors, 1 branch. */
  [PlanKey.PRO]: {
    max_clinicians: 5,
    max_branches: 1,
    max_assistant_seats: 10,
    mod_clinical: true,
    mod_front_desk: true,
    mod_operations: false,
    mod_invoices: true,
    mod_revenue: true,
    mod_expenses: true,
    mod_hr: true,
    mod_payroll: false,
    mod_reports: true,
    mod_messaging: true,
    mod_integrations: false,
    mod_data_explorer: false,
    ai_assistant: true,
    /** Ambient scribe is a paid add-on — enable via tenant override / catalog add-on. */
    ai_scribe: false,
    deposits: true,
    telehealth_video: true,
    multi_branch: false,
    enterprise_org: false,
    whatsapp_reminders: true,
    card_payments: true,
    instapay: true,
    fawry: true,
    dedicated_support: false,
    pack_dental: false,
    pack_aesthetics: false,
    pack_physio: false,
    home_route_view: true,
    home_dispatch: false,
    nurse_family_updates: false,
    nurse_private_duty_shifts: false,
    nurse_lab_samples: false,
    nurse_agency: false,
    mobile_staff_app: true,
  },
  /** Center: up to 10 doctors, 2 branches. */
  [PlanKey.CLINIC]: {
    max_clinicians: 10,
    max_branches: 2,
    max_assistant_seats: 20,
    mod_clinical: true,
    mod_front_desk: true,
    mod_operations: true,
    mod_invoices: true,
    mod_revenue: true,
    mod_expenses: true,
    mod_hr: true,
    mod_payroll: true,
    mod_reports: true,
    mod_messaging: true,
    mod_integrations: true,
    mod_data_explorer: true,
    ai_assistant: true,
    ai_scribe: true,
    deposits: true,
    telehealth_video: true,
    multi_branch: true,
    enterprise_org: false,
    whatsapp_reminders: true,
    card_payments: true,
    instapay: true,
    fawry: true,
    dedicated_support: false,
    pack_dental: false,
    pack_aesthetics: false,
    pack_physio: false,
    home_route_view: true,
    home_dispatch: true,
    nurse_family_updates: false,
    nurse_private_duty_shifts: false,
    nurse_lab_samples: false,
    nurse_agency: false,
    mobile_staff_app: true,
  },
  [PlanKey.ENTERPRISE]: {
    max_clinicians: -1,
    max_branches: -1,
    max_assistant_seats: -1,
    mod_clinical: true,
    mod_front_desk: true,
    mod_operations: true,
    mod_invoices: true,
    mod_revenue: true,
    mod_expenses: true,
    mod_hr: true,
    mod_payroll: true,
    mod_reports: true,
    mod_messaging: true,
    mod_integrations: true,
    mod_data_explorer: true,
    ai_assistant: true,
    ai_scribe: true,
    deposits: true,
    telehealth_video: true,
    multi_branch: true,
    enterprise_org: true,
    whatsapp_reminders: true,
    card_payments: true,
    instapay: true,
    fawry: true,
    dedicated_support: true,
    pack_dental: false,
    pack_aesthetics: false,
    pack_physio: true,
    home_route_view: true,
    home_dispatch: true,
    nurse_family_updates: true,
    nurse_private_duty_shifts: true,
    nurse_lab_samples: true,
    nurse_agency: true,
    mobile_staff_app: true,
  },
} as unknown as Record<PlanKey, Record<string, EntitlementSeedValue>>;

/** Nurse edition plans (KX-23 §05). Seat limits: Lite/Pro = one nurse; Agency = 10 included (+ per extra nurse). */
function nursePlan(over: Record<string, EntitlementSeedValue>): Record<string, EntitlementSeedValue> {
  return {
    max_clinicians: 1,
    max_branches: 1,
    max_assistant_seats: 2,
    mod_clinical: true,
    mod_front_desk: true,
    mod_operations: false,
    mod_invoices: true,
    mod_revenue: true,
    mod_expenses: false,
    mod_hr: false,
    mod_payroll: false,
    mod_reports: true,
    mod_messaging: false,
    mod_integrations: false,
    mod_data_explorer: false,
    ai_assistant: false,
    ai_scribe: false,
    deposits: true,
    telehealth_video: true,
    multi_branch: false,
    enterprise_org: false,
    whatsapp_reminders: false,
    card_payments: false,
    instapay: false,
    fawry: false,
    dedicated_support: false,
    pack_dental: false,
    pack_aesthetics: false,
    pack_physio: false,
    home_route_view: false,
    home_dispatch: false,
    nurse_family_updates: false,
    nurse_private_duty_shifts: false,
    nurse_lab_samples: false,
    nurse_agency: false,
    mobile_staff_app: false,
    ...over,
  };
}

PLAN_MATRIX[PlanKey.NURSE_LITE] = nursePlan({});
PLAN_MATRIX[PlanKey.NURSE_PRO] = nursePlan({
  home_route_view: true,
  whatsapp_reminders: true,
  card_payments: true,
  instapay: true,
  fawry: true,
  mod_messaging: true,
  nurse_family_updates: true,
  nurse_private_duty_shifts: true,
  mobile_staff_app: true,
  nurse_lab_samples: true,
});
PLAN_MATRIX[PlanKey.NURSE_AGENCY] = nursePlan({
  max_clinicians: 10,
  max_branches: 5,
  max_assistant_seats: 30,
  multi_branch: true,
  enterprise_org: false,
  home_route_view: true,
  home_dispatch: true,
  whatsapp_reminders: true,
  card_payments: true,
  instapay: true,
  fawry: true,
  mod_messaging: true,
  mod_expenses: true,
  mod_hr: true,
  mod_payroll: true,
  nurse_family_updates: true,
  nurse_private_duty_shifts: true,
  nurse_lab_samples: true,
  nurse_agency: true,
  mobile_staff_app: true,
});

/** CL-07 — specialty packs sold as billed add-ons (enable via tenant override after purchase). */
export const SPECIALTY_PACK_ADDONS = [
  { key: "pack_dental", nameEn: "Dental chart pack", nameAr: "باقة مخطط الأسنان", monthlyAmount: 299 },
  { key: "pack_aesthetics", nameEn: "Aesthetics before/after pack", nameAr: "باقة التجميل قبل/بعد", monthlyAmount: 249 },
  {
    key: "pack_physio",
    nameEn: "Physiotherapy pack",
    nameAr: "باقة العلاج الطبيعي",
    /** PROPOSED (KX-05 Rev 2.3 §07, KX-12): EGP 300 / org / month. NEEDS_HUMAN: pricing owner confirms before any billing. */
    monthlyAmount: 300,
    currency: "EGP",
    priceStatus: "PROPOSED",
    needsHuman: "NEEDS_HUMAN",
    /** Plans on which it is an add-on; Enterprise includes it. */
    addOnFor: ["LITE", "PRO", "CLINIC"],
    includedIn: ["ENTERPRISE"],
    /** Template flag (launch-locked, gate GPR2: never recorded by code). */
    flagKey: "clinic.specialty_templates.physio",
  },
] as const;

export function planEntitlementRowsForSeed(): Record<PlanKey, Array<{ key: string; value: EntitlementSeedValue }>> {
  const out = {} as Record<PlanKey, Array<{ key: string; value: EntitlementSeedValue }>>;
  for (const plan of Object.values(PlanKey)) {
    const row = PLAN_MATRIX[plan];
    out[plan] = Object.keys(row)
      .sort((a, b) => a.localeCompare(b))
      .map((key) => ({ key, value: row[key]! }));
  }
  return out;
}

export function entitlementTruthyForNav(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  return false;
}

export function filterNavTabsByEntitlements(
  tabKeys: string[],
  entitlements: Record<string, unknown> | undefined | null,
): string[] {
  if (!entitlements) return tabKeys;
  const out: string[] = [];
  for (const tab of tabKeys) {
    const required = NAV_TAB_ENTITLEMENT[tab];
    if (!required) {
      out.push(tab);
      continue;
    }
    if (entitlementTruthyForNav(entitlements[required])) out.push(tab);
  }
  return out;
}

/** Markdown table rows for Docs/PLANS_AND_ENTITLEMENTS.md section 02 (module × plan). */
export function matrixModulePlanMarkdownRows(): string[] {
  const moduleKeys = MODULE_ENTITLEMENT_KEYS.filter((k) => !k.startsWith("max_"));
  const plans = [PlanKey.LITE, PlanKey.PRO, PlanKey.CLINIC, PlanKey.ENTERPRISE];
  return moduleKeys.map((key) => {
    const cells = plans.map((p) => formatMarkdownCell(PLAN_MATRIX[p][key]));
    return `| \`${key}\` | ${cells.join(" | ")} |`;
  });
}

function formatMarkdownCell(value: EntitlementSeedValue | undefined): string {
  if (value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value < 0 ? "Unlimited" : String(value);
  return "`object`";
}

export const PLAN_GATED_FEATURE_FLAGS: Partial<Record<FeatureFlagKey, string>> = FEATURE_FLAG_ENTITLEMENT;