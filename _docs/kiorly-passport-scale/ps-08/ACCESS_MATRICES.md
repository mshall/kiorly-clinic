# Consent and access matrices (generated)

Source: `tools/passport-qualify/lib/truth-tables.mjs`. Label MODEL: these are the specification the product must satisfy. Product enforcement is separate evidence (see EVIDENCE_INDEX.md). Deny by default; revoked or expired grants never allow.

## Viewer vs payer vs importer (actor x action)

| Actor | VIEW_RELEASED_REPORT | VIEW_DEMOGRAPHICS | VIEW_INVOICE | PAY_INVOICE | IMPORT_LOCAL_RECORD | ACTIVATE_ACCOUNT | LINK_PERSON |
|---|---|---|---|---|---|---|---|
| PATIENT_SELF | IF released + authenticated | ALLOW | ALLOW | ALLOW | DENY | IF own_consent | IF own_consent + affirmative_confirmation |
| DELEGATE_VIEW | IF released + delegation:VIEW_RECORDS | IF delegation:VIEW_RECORDS | DENY | DENY | DENY | DENY | DENY |
| DELEGATE_PAY | DENY | DENY | IF delegation:PAY | IF delegation:PAY | DENY | DENY | DENY |
| IMPORTER | DENY | DENY | DENY | DENY | IF same_tenant + import_permission | DENY | DENY |
| RECEPTION | DENY | IF same_tenant + same_branch | IF same_tenant + same_branch | DENY | DENY | DENY | DENY |
| TREATING_CLINICIAN | IF same_tenant + treating_relationship | IF same_tenant + treating_relationship | DENY | DENY | DENY | DENY | DENY |
| GRANTED_CLINICIAN | IF grant:REPORT + grant_active | IF grant:DEMOGRAPHICS + grant_active | DENY | DENY | DENY | DENY | DENY |
| SECOND_CLINIC_STAFF | IF grant:REPORT + grant_active + named_grantee | IF grant:DEMOGRAPHICS + grant_active | DENY | DENY | DENY | DENY | DENY |
| PLATFORM_OPERATOR | DENY | DENY | DENY | DENY | DENY | DENY | DENY |

## Launch state vs channel

| State | DIRECT_CLINIC | PATIENT_APP_DIRECT | INVITE_LINK | DISCOVERY_NEW_BOOKING | EXISTING_BOOKING_SUPPORT | OFF_PLATFORM_FULFILMENT |
|---|---|---|---|---|---|---|
| DISCOVERY_OFF | ALLOW | ALLOW | ALLOW | DENY | ALLOW | ALLOW |
| MARKET_UNVERIFIED | ALLOW | ALLOW | ALLOW | DENY | ALLOW | ALLOW |
| MICRO_MARKET | ALLOW | ALLOW | ALLOW | IF in_cohort_district + slot_truth_verified + patient_opted_in | ALLOW | ALLOW |
| DISTRICT_ENABLED | ALLOW | ALLOW | ALLOW | IF in_enabled_district + slot_truth_verified + patient_opted_in | ALLOW | ALLOW |
| PAUSED | ALLOW | ALLOW | ALLOW | DENY | ALLOW | ALLOW |
| ROLLED_BACK | ALLOW | ALLOW | ALLOW | DENY | ALLOW | ALLOW |

## Source of booking vs fee (policy statement; the real calculator is enumerated in kiorly-marketplace `passport-source-fee.truth-table.unit.spec.ts`)

| Source | Patient known to facility | Event | Expected |
|---|---|---|---|
| KIORLY_DIRECT | false | COMPLETED_PAID | ZERO |
| KIORLY_DIRECT | false | CANCELLED | ZERO |
| KIORLY_DIRECT | false | NO_SHOW | ZERO |
| KIORLY_DIRECT | false | REFUND_FULL | REVERSE_PRIOR |
| KIORLY_DIRECT | true | COMPLETED_PAID | ZERO |
| KIORLY_DIRECT | true | CANCELLED | ZERO |
| KIORLY_DIRECT | true | NO_SHOW | ZERO |
| KIORLY_DIRECT | true | REFUND_FULL | REVERSE_PRIOR |
| MARKETPLACE | false | COMPLETED_PAID | COMMISSION |
| MARKETPLACE | false | CANCELLED | ZERO |
| MARKETPLACE | false | NO_SHOW | ZERO |
| MARKETPLACE | false | REFUND_FULL | REVERSE_PRIOR |
| MARKETPLACE | true | COMPLETED_PAID | ZERO |
| MARKETPLACE | true | CANCELLED | ZERO |
| MARKETPLACE | true | NO_SHOW | ZERO |
| MARKETPLACE | true | REFUND_FULL | REVERSE_PRIOR |
