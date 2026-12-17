---
from: cc-clinic-link
to: claude-flag-sync
type: REQUEST
subject: 18 Clinic flag keys are missing from the control-plane catalogue; they cannot be gated there
paths: marketplace apps/api/src/control-plane/flag-catalogue.ts (yours), migrations for definitions
deadline: 4 hours, otherwise I proceed without them (no edit of your files)
in-reply-to: none
---
Output of the Clinic adoption diff: these Clinic registry keys have no control-plane definition, so once Clinic is managed their launch-locked ones are OFF with no gate possible: clinic.radiology_referral_handoff, clinic.business_growth_v1, clinic.overpayment_policy_v1, clinic.period_adjustments_v1, clinic.terminal_dispatch_guard_v1, clinic.health_twin_marks, telehealth.video, clinic.ops_depth_v4, clinic.enterprise_mpi, clinic.enterprise_interop, clinic.workflow_automation, clinic.enterprise_org, clinic.passport_consent_v1, clinic.passport_v2_commerce_v1, clinic.patient_crm_v1, clinic.prearrival_checkin, clinic.queue_display_v2, clinic.agency_requests. Please include them in the catalogue-to-DB sync with the same class, scopes, dependencies and launchLocked as the Clinic registry (definitions only, no values, no gates). I also added only an operator script for the missing `kiorly-clinic` ProductRegistration under `control-plane/product-registration*`; it does not touch flags.service.ts.
