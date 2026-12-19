# D-15 — M1–M16 data-use matrix (Clinic slice)

Status: **BUILT, FIXTURE_TESTED (unit)**. Matrix version `2026-12-19.1`.
This is the engineering register from founder decision D-15 (`APPROVED_IMPLEMENTATION`, 19 Dec 2026). It is **not** a legal opinion, a DPO approval, a product-owner sign-off, a certification claim or evidence that every route is wired to the gate. The source of truth for rows and enforcement is `apps/api/src/compliance/data-use-matrix.ts`; this file is the human-readable review copy.

## What is enforced now

- **Purpose limitation** — every row declares a permitted-purpose allowlist; an unknown purpose or a purpose not on the row is denied (`PURPOSE_NOT_ALLOWED`).
- **Consent where required** — rows that gate a purpose on a consent record (for example M1 `AI_PROCESSING`, M5 record sharing, M9 marketing/invitation, M15 continuity) deny unless that consent is present (`CONSENT_REQUIRED`). No new consent gate is invented for rows that declare none.
- **Role classification and access restriction** — each row lists the Clinic `UserRole`s proposed for it (or none for processor-only rows). Tenant identity alone, tenant ownership, and the platform-only roles `PLATFORM_SUPER_ADMIN` / `SALES_REP` never grant access; effective roles (primary + additional) are used. Classification status is `PENDING_PRODUCT_OWNER_APPROVAL`.
- **Minimisation** — each row declares a field allowlist; `minimizeData` projects a record onto it and drops every other field.
- **Retention** — every row is `PENDING_COUNSEL_DPO_APPROVAL` with `approvedMonths: null`; `decideRetention` returns `RETAIN` while no approved period exists. Proposed/coded periods are recorded for review and are never enforced. A legal hold always wins; even a synthetically approved period yields only `ELIGIBLE_FOR_DISPOSAL` (never a delete).
- **Auditability** — every row declares `audit.required: true`, the requirement and the observed evidence from the current-state matrix.
- **External approval gate** — every row requires **DPO + LEGAL + PRODUCT_OWNER** approvals. All three statuses are `PENDING` in code, `RECORDED_EXTERNAL_APPROVAL_EVIDENCE` is intentionally empty, and no code path reads approval from the environment or a request body. `REAL_DATA` use is denied (`EXTERNAL_APPROVAL_PENDING`, with the missing owners) until a reviewed code change appends a signed, dated approval entry with a reference and ISO date. `SYNTHETIC` mode skips only the external-approval check and is for dry runs/tests.
- **Live data path** — `AcquisitionInviteController` (Clinic marketplace-invitation permission/mint queue, item M9, purpose `MARKETPLACE_ACQUISITION`, `dataMode: "REAL_DATA"`) calls `assertDataUseAllowed` in its existing staff guard. Every route of that controller now fails closed with `403 EXTERNAL_APPROVAL_PENDING` before the service is called, in addition to the existing launch-locked `patients.marketplace_acquisition` feature flag and staff-role gate. No existing security gate was weakened or removed.

## Matrix rows (version 2026-12-19.1)

`Lawful basis` is proposed only — status is **PENDING_DPO_LEGAL_APPROVAL** for every row. `Retention` is proposed only — status is **PENDING_COUNSEL_DPO_APPROVAL**, `approvedMonths: null` for every row. Roles are proposed only — status is **PENDING_PRODUCT_OWNER_APPROVAL** for every row. External approvals: **DPO PENDING · LEGAL PENDING · PRODUCT_OWNER PENDING** for every row.

| ID | Data category | Permitted purposes | Consent required for | Proposed retention (not approved) | Proposed Clinic roles | Audit requirement |
|---|---|---|---|---|---|---|
| M1 | Clinic patient chart: identity/contact, MRN, appointments, encounters/notes, prescriptions, documents, invoices | CARE_DELIVERY, CLINIC_OPERATIONS, BILLING_AND_TAX, AI_PROCESSING, DATA_SUBJECT_REQUEST | AI_PROCESSING → AI_PROCESSING; DATA_PROCESSING enforced on health-twin, role-based care-read basis open (D-17) | No approved period for any market; retain, disposal disabled (CM09) | GROUP_ADMIN, GROUP_SUPERVISOR, BRANCH_MANAGER, CLINIC_ADMIN, CLINIC_ASSISTANT, PHYSICIAN, NURSE, RECEPTIONIST, CALL_CENTER, FINANCE_OFFICER | attributable access; consent/record-share/support/export audit |
| M2 | Appointment operations & commission provenance | CLINIC_OPERATIONS, BILLING_AND_TAX, COMMISSION_BILLING, ANALYTICS | none (not consent-based) | UNKNOWN; decisions append-only, outlive erasure | GROUP_ADMIN, GROUP_SUPERVISOR, BRANCH_MANAGER, CLINIC_ADMIN, CLINIC_ASSISTANT, RECEPTIONIST, CALL_CENTER, FINANCE_OFFICER, PHYSICIAN, NURSE | append-only decision trigger, outbox, audited export |
| M3 | Public provider catalogue/profile, availability & verification (no patient data) | MARKETPLACE_LISTING | none (provider data) | no approved post-disconnect period | GROUP_ADMIN, BRANCH_MANAGER, CLINIC_ADMIN | terms acceptance, profile outbox, verification/refusal audit |
| M4 | Marketplace account & bookings | MARKETPLACE_ACCOUNT, MARKETPLACE_BOOKING | MARKETPLACE_PROCESSING | no published period; anonymisation on deletion; address masked 24 h after terminal | none (processor-only) | BookingEvent/outbox, nid_check, consent outbox, access history |
| M5 | Record sharing: Clinic → Kiorly vault copy; per-scope grants to named recipient | RECORD_SHARING, CARE_DELIVERY | RECORD_SHARING_CONSENT | no approved period; vault copy follows erasure; downloaded copies not revocable | GROUP_ADMIN, CLINIC_ADMIN, BRANCH_MANAGER, PHYSICIAN, NURSE, RECEPTIONIST | RecordAccessEvent, share-consent audit, viewer token revocation |
| M6 | Consent records, preferences & suppression | CONSENT_MANAGEMENT | none (evidence itself) | no approved purge; append-only | GROUP_ADMIN, CLINIC_ADMIN, BRANCH_MANAGER, RECEPTIONIST, PHYSICIAN, NURSE | append-only record + same-transaction outbox; capture audit |
| M7 | Growth attribution | ATTRIBUTION, ANALYTICS | ANALYTICS_MEASUREMENT | PROPOSED only: IP 24 h, unlinked 13 mo, decision-cited 25 mo, decisions not purged | none (processor-only) | append-only triggers, erasure/purge audit, correction audit |
| M8 | Growth analytics & reporting (aggregate) | ANALYTICS | none (aggregate-only k≥10) | aggregates stay; events 25 mo PROPOSED; experiments 13 mo; model retention UNKNOWN | none (processor-only) | role gates, signed partner auth, k-anonymity, erasure/purge audit |
| M9 | Campaigns, lifecycle journeys, marketing messages; Clinic marketplace-invitation permission/mint records | MARKETING_MESSAGING, MARKETPLACE_ACQUISITION | MARKETING_MESSAGING → MESSAGING_MARKETING; MARKETPLACE_ACQUISITION → MARKETPLACE_INVITATION_PERMISSION | PROPOSED lifecycle decision 24 mo; campaign/invitation retention not approved | GROUP_ADMIN, CLINIC_ADMIN, BRANCH_MANAGER, RECEPTIONIST | campaign audit, append-only lifecycle decision, acquisition audits; send stays hard-blocked |
| M10 | Referrals, rewards/credit & loyalty | REFERRALS_AND_REWARDS | none declared (flags launch-locked; legal text NEEDS_HUMAN) | PROPOSED ledger 7 y, qualification 24 mo; loyalty purge NEEDS_HUMAN | none (processor-only) | append-only ledgers/constraints, maker-checker, audit rows |
| M11 | Corporate programmes/HR lists; sponsored promotions | CORPORATE_BENEFITS | none declared (contract-based) | PROPOSED HR hash window default 30 d; ledger 7 y NEEDS_HUMAN; projection UNKNOWN | none (processor-only) | two-person approval, frozen terms, append-only ledger, erasure audit |
| M12 | Commission claims, statements & terms acceptance | COMMISSION_BILLING | none (terms/contract) | UNKNOWN/MISSING; termsVersion not linked per charge (G7) | GROUP_ADMIN, CLINIC_ADMIN, BRANCH_MANAGER, FINANCE_OFFICER | commission export/statement audit; append-only decisions/statements |
| M13 | Growth recommendations & AI summaries | ANALYTICS, AI_PROCESSING | none declared (aggregate-only k≥10; mock default) | proposals/evidence immutable, period UNKNOWN | none (processor-only) | immutable evidence, recorded decisions, aggregate-only guard |
| M14 | Fraud signals, cases & identity lookup | FRAUD_PREVENTION | none declared (legal basis NEEDS_HUMAN) | PROPOSED signal 13 mo; FraudCase survives erasure; NEEDS_HUMAN | none (processor-only) | append-only decision log, identity-lookup audit, two-person money rule |
| M15 | Cross-product continuity & adoption aggregates | CROSS_PRODUCT_CONTINUITY | CROSS_PRODUCT_CONTINUITY | PROPOSED hints 30 d, entry points 60 d after expiry; adoption UNKNOWN | none (processor-only) | append-only triggers, no-clinical-data guard, erasure audit |
| M16 | Exports & downloaded copies (reports/accountant/FHIR/tenant/commission/growth/corporate/disconnect) | EXPORT_AND_REPORTING, DATA_SUBJECT_REQUEST | none declared (role/RBAC/subscription; copies not revocable) | no approved period for exported artifacts; 72 h tokens; copies cannot be recalled | GROUP_ADMIN, GROUP_SUPERVISOR, BRANCH_MANAGER, CLINIC_ADMIN, FINANCE_OFFICER, PHYSICIAN, HR_OFFICER | every export audited with actor/role/scope/row count (D-51 RP-02, accountant, FHIR, tenant, commission) |

Field allowlists per row, the lawful-basis proposal text and the source references are in the module (each row's `minimization.fields`, `lawfulBasis`, `sourceRefs`).

## External approval records — all PENDING, none fabricated

No DPO, legal or product-owner approval of this matrix is recorded at this revision. The blanks below are the record templates a reviewer fills only with a real signer, reference and date; an approved entry must then be appended to `RECORDED_EXTERNAL_APPROVAL_EVIDENCE` in the reviewed code change (never an environment variable or request value). Until all three are recorded for an item, `REAL_DATA` use of that item is denied.

| Item | DPO approval (signer, reference, dated evidence) | Legal approval (signer, reference, dated evidence) | Product-owner approval (signer, reference, dated evidence) |
|---|---|---|---|
| M1–M16 (each row separately) | **PENDING** — no signer / no reference / no date recorded | **PENDING** — no signer / no reference / no date recorded | **PENDING** — no signer / no reference / no date recorded |

What the owners are being asked to decide (from the current-state S12 matrix gaps G1/G6/G11): confirm or replace the proposed lawful basis per row, controller/processor allocation, notice/consent wording versions, approved retention period per category, the proposed Clinic role classification, and the marketing/licence position. Publishing this draft or merging the code does **not** close those decisions.

## Tests

- `apps/api/src/compliance/data-use-matrix.node.test.ts` (22 tests): matrix completeness and pending statuses; no fabricated approvals; purpose limitation; consent where required and no invented gates; role restriction (platform roles, tenant owner, additional role, processor-only rows); minimisation; retention (default retain, invalid evidence ignored, synthetic approved period, legal hold wins); external approval gate (partial evidence, junk evidence, full evidence, consent still required, SYNTHETIC dry-run); `assertDataUseAllowed` 403 codes; every `AcquisitionInviteController` route blocked before touching its service and existing staff-role refusal preserved.
- Related existing unit tests re-run: `rbac-role-check.node.test.ts`, `acquisition-invite*.node.test.ts`, `marketplace-acquisition.node.test.ts`, `authorization-matrix.node.test.ts`, `sc03-consent-policy.node.test.ts` — 70 pass / 0 fail together with the D-15 file.
- `tsc --noEmit -p apps/api/tsconfig.json` — clean with the branch-pinned `@kiorly/patient-identity@0.6.0` dependency (the shared main checkout currently has 0.5.0 installed, which fails unrelated `passport-identity` imports; our files produce zero type errors).

## Residuals / not done in this pass

- This slice wires enforcement on **one** secondary-use data path (Clinic marketplace invitation, M9). The other M-rows are declared and unit-guarded but not yet wired to their live routes; in particular no general read-time purpose gate exists on Clinic staff chart reads (S12 G2, D-17 open).
- `decideRetention` is a pure helper; `RetentionService` keeps its existing market-pack/counsel-approved logic and never deletes (CM09). No new disposal path was added.
- Marketplace-owned rows (M4, M7, M8, M10, M11, M13, M14, M15) and their operator role gates live in the Kiorly marketplace repository; Clinic declares them for completeness with no Clinic staff access and no fabricated cross-product role grants.
- Proposed lawful bases, retention periods and role classifications are drafts for DPO/legal/product-owner review; nothing here is approved.
- Approval recording is a code change to `RECORDED_EXTERNAL_APPROVAL_EVIDENCE` by design; no admin UI or signed-evidence store was added.
