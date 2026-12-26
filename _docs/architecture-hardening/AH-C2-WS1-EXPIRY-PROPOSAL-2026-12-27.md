# AH-C2 WS1: provider-side expiry proposal for the 152 non-owned models (27 Dec 2026, W725)

**Status: PROPOSAL (label PROPOSAL, evidence CODE-READ plus a reproduction of the provider derive rule).** This file does **not** close AH-C2 criterion 4. Criterion 4 stays NOT_MET until the coordinator adopts a wave list and the `expires_when` cells of `AH-C2-WS1-NONOWNED-CLASSIFICATION-V2-2026-12-27.md` are filled. Nothing here is a code change, a deploy, a flag or a gate change; no secret, no PHI, no private path.

Rule applied (pre-launch evidence-gates policy, `GLOBAL_AGENT_OPERATING_POLICY.md` section 15): `expires_when` is a named wave or a measurable condition in which the model leaves the provider's non-owned set; never a calendar date. The bridge register of provider-services carries dated expiries for its own bridges; those dates are not reused here.

## 1. How the rows were derived (so a reviewer can repeat it)

The provider schema is not hand-picked. `scripts/derive-schema.mjs` in provider-services keeps a non-owned model only when (a) a provider file under `apps/api/src` or `apps/api/test` touches it, or (b) a platform-package file in the provider import closure touches it (delegate call, `Prisma.<Model>*` type, a double-quoted table name in raw SQL, `ZoneReader<...>`, or any delegate name listed in `prisma/zone-reads.ts` or `common/ports/owner-reads.port.ts`). Relation closure is owner-aware, so a relation never keeps one. A model therefore leaves the set exactly when no file in that closure touches it. That is the measurable exit used below.

| Step | Result |
|---|---|
| Inputs | provider-services `origin/main` `2d21d97` (`apps/api/src`, `apps/api/test`, `apps/api/prisma/schema.prisma`, `docs/DATA_OWNERSHIP.json`, `docs/BRIDGE_REGISTER.md`); backend-components at the pinned ref `3d03d38f` (version 0.32.1, `src/**` and `src/model-databases.json`); marketplace `apps/api/boundaries/phase-b-waves.json` at `73dc34d9`; Phase B port plan sections 3 and 7 |
| Reproduction | the derive keep rule re-implemented read-only (744 provider files, 581 platform closure files) predicts **152** non-owned models; set difference to the V2 table: **0 in each direction** |
| Relation check | 0 of the 152 models has a relation field to or from a retained (PROVIDER or ALL) model in the provider schema; relations among them only |
| Per model | `P` provider production files, `S` provider test or spec files, `L` platform files in the closure, `L-list` the two delegate-name list files |
| Limits | the closure was computed from backend-components at the pinned ref, not from the installed vendor copy (not present in a clean checkout); the exact reproduction of the 152 supports equivalence but is not a proof. The provider pin (0.32.1) is behind the owner map used by V2 (0.35.0); a later pin can move a row between waves. Owner values are copied from V2, not re-derived here |

## 2. Waves (provider side, ids `PV0` to `PV9`)

Common exit test for every wave (measurable, repeatable): after the enabling change is published and pinned in provider `libs.lock.json`, `node scripts/derive-schema.mjs` no longer emits the model, `node scripts/derive-schema.mjs --check` is green, and `scripts/separation/ah-c2-c4-independent.mjs` (Clinic PR 754) no longer lists it, so the non-owned count falls by the wave size. Waves are ordered by dependency, not by calendar.

| Wave | Scope | Models | Cumulative remaining if applied in id order | Enabling change | Depends on |
|---|---|---|---|---|---|
| PV0 | test-only reference | 1 | 151 | Remove the reference from the provider test file(s) | none (provider-local change) |
| PV1 | platform name-list closure (marketplace-owned and one patient refund model) | 30 | 121 | A platform release in which no file of the provider import closure lists the model (per-zone type lists, marketplace-owned names in a module the provider does not import), pinned in provider `libs.lock.json`; provider tests drop their references | a new backend-components task (none exists in Phase B T1-T6; PROPOSED PV1-T) |
| PV2 | marketplace-owned reads with provider call sites | 10 | 111 | Provider callers use a registered owner-read-marketplace port op (parity test green) or the unreachable surgical and travel code is removed; plus the PV1 library change | owner-read-marketplace port remote (bridge register row) and PV1-T |
| PV3 | flags and approvals (control plane) | 10 | 101 | Provider composition imports only the snapshot-based flag and market read path (Phase B T1 `SnapshotFlagsService`, claims row W688); partner-onboarding reads the catalogue from the snapshot or the contracts catalogue | Phase B W0 / T1, S2 |
| PV4 | comms and messaging | 18 | 83 | Provider sends and reads through the notify port plus the `comms-owner` port (Phase B T5); the three reads move to port ops; the comms library is no longer imported with Prisma-touching files | Phase B W1 / T5, S1 |
| PV5 | policy, config, content, registry names | 7 | 76 | Provider reads policy and reference data through the replica (`ReplicaRecord`, Phase B T4) and imports no module that touches these tables | Phase B W2 / T4, S3 |
| PV6 | identity and patient core | 31 | 45 | Provider reads through `patient-identity` read ops and owner zone PLATFORM (Phase B W3); the 6 PatientProfile writes and the CareFamilyGrant writes become commands on the owner port (as the exception rows already state) | Phase B W3, S1 plus owner zone |
| PV7 | money and commissions | 31 | 14 | Provider uses only the `pay-owner` port (already wired, `PAY_OWNER_PORT_REMOTE`) and a `commission-owner` port on the same pattern; the provider imports no pay or commissions file that touches these tables; money stays MOCK | Phase B W4, S1 pay-owner (exists) and commission-owner (planned) |
| PV9 | long tail and library utilities | 12 | 2 | Per module: the provider stops importing the Prisma-touching file (own owned store for provider webhooks, injected rate-limit store, demo seeding on an owned table) or the library makes the store a port; decided per model by the owner task (Phase B T3 mount table is the Marketplace analogue) | Phase B W6, S5 by default; RateLimitBucket and DemoMarker are not in the manifest |
| (PV8, not assigned) | audit rows | 0 | the last 2 are the UNCLASSIFIED rows, section 4 | n/a | Phase B spike N5 |

Counts per wave: PV0 1, PV1 30, PV2 10, PV3 10, PV4 18, PV5 7, PV6 31, PV7 31, PV9 12, UNCLASSIFIED 2; total 152 of 152.

| Wave | Why the model is held now | Exit condition (all must hold) |
|---|---|---|
| PV0 | provider test files only, no platform file or provider code names it | Provider tests reference the model 0 times; derive-schema no longer emits it |
| PV1 | the only holds are the delegate-name lists `prisma/zone-reads.ts` and `common/ports/owner-reads.port.ts` (derive-schema keeps every name listed in those two files that the provider imports), no provider call site | closure check lists 0 files for the model and 0 provider test files |
| PV2 | provider prod code reads it through `MARKETPLACE_OWNED_READS` (professional, lab) plus the PV1 list hold | provider call sites 0 and the bridge `read.MARKETPLACE_OWNED_READS_ACCESS` has no caller left for the model |
| PV3 | platform `control-plane` and `market` files in the closure, one provider read (partner-onboarding reads `FlagDefinition`) | 0 control-plane files in the closure that touch the model; provider flag parity suite green (0 differences, same as Phase B W0 parity); flag defaults unchanged |
| PV4 | platform `comms`, `messaging`, `channel-config`, `engagement` files in the closure; three provider reads (provider-success `CommsTemplate`, partner-onboarding `WhatsappTemplate`, booking `Message`) | 0 comms and messaging files in the closure that touch the model; a suppressed recipient is never sent to (fixture matrix 0 differences) |
| PV5 | platform `policy`, `content-i18n`, `organization-registry`, `patient`, `reliability` files in the closure, no provider call site | 0 files in the closure touch the model; policy parity 0 differences |
| PV6 | platform `organization-registry`, `relationships`, `passport`, `patient`, `family-hub`, `auth` files in the closure; provider call sites in professional, verticals, booking, lab, imaging and the provider-site backends (PatientProfile has 6 writes, `DATA_OWNERSHIP.json` exception status OPEN) | provider call sites 0 for the model, 0 identity files in the closure that touch it, and 0 writes to PLATFORM-owned tables in `scripts/data-ownership-check.mjs` |
| PV7 | platform `pay`, `patient-pay`, `commissions`, `finance-documents`, `family-hub` files in the closure; provider reads in booking (PaymentIntent, 3), provider-site-nursing (PaymentIntent, 1), pharmacy (Refund, 1) | 0 pay and commissions files in the closure touch the model; provider call sites 0; ledger double-entry difference 0 on the Pay owner (W643 T-B tests) |
| PV9 | platform `webhooks`, `providers`, `reliability`, `auth`, `common` (rate limit, demo data) files in the closure; two provider reads (booking and waitlist read `WebhookReceipt`; demo data scripts read `DemoMarker`) | 0 files in the closure touch the model, provider call sites 0 |

Cross-reference to the Marketplace manifest: 109 of the 152 rows are also in `phase-b-waves.json` (W0 10, W1 18, W2 7, W3 31, W4 31, W5 2, W6 10); the other 43 are not (the 40 marketplace-owned models, which the Marketplace owns and so never lists, plus `DemoMarker`, `RateLimitBucket` and `RefundDestinationChoice`; they carry `not in manifest` in the evidence column). The provider exit rides the same owner port as the Marketplace wave, but the two are measured separately: a Marketplace wave being green does not remove a model from the provider set.

## 3. Table

Columns: model, owner (copied from V2), proposed wave, exit condition (wave exit test plus the holds that must reach 0), evidence pointer (Phase B manifest wave and shape, then the files that hold the model today).

| Model | Owner | Proposed wave | Exit condition | Evidence pointer |
|---|---|---|---|---|
| AccountSanction | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): reliability | PB W3/S1; platform `src/reliability/reliability.service.ts` |
| AnalyticsEvent | MARKETPLACE | PV1 | PV1 exit; clear S 3 test file(s); L-list owner-reads.port.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| ApprovalAudit | PLATFORM | PV3 | PV3 exit; clear L 1 platform file(s): control-plane | PB W0/S2; platform `src/control-plane/approvals.service.ts` |
| ApprovalRecord | PLATFORM | PV3 | PV3 exit; clear L 2 platform file(s): control-plane | PB W0/S2; platform `src/control-plane/approval-gate.ts` |
| AuditChainCheckpoint | PLATFORM | UNCLASSIFIED | none can be derived: held only by the string "AuditChainCheckpoint" in platform comms/comms-audit.ts; the audit owner design (Phase B W5, spike N5) is not decided, so the exit is not derivable | PB W5/S6; platform `src/comms/comms-audit.ts`; `docs/DATA_OWNERSHIP.json` |
| AuditLog | PLATFORM | UNCLASSIFIED | none can be derived: 58 provider call sites in 28 production files (almost all writes); `docs/DATA_OWNERSHIP.json` records the removal as "none planned" (ACCEPTED_PER_SERVICE_COPY) while Phase B W5 (S6 hook) is gated on spike N5, which has not run | PB W5/S6; provider `apps/api/src/applicant-portal` (+1 more); platform `src/address/address.service.ts`; `docs/DATA_OWNERSHIP.json` |
| AuthSession | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): auth,passport | PB W3/S1; platform `src/auth/auth-session.service.ts` |
| CareFamilyGrant | PLATFORM | PV6 | PV6 exit; clear P 2 file(s) in verticals; S 2 test file(s); L 1 platform file(s): family-hub | PB W3/S1; provider `apps/api/src/verticals`; platform `src/family-hub/family-hub.service.ts` |
| ChannelDeadLetter | PLATFORM | PV4 | PV4 exit; clear S 1 test file(s); L 1 platform file(s): channel-config | PB W1/S1; platform `src/channel-config/dead-letter.service.ts` |
| CmsContentDocument | PLATFORM | PV5 | PV5 exit; clear L 1 platform file(s): content-i18n | PB W2/S3; platform `src/content-i18n/content-i18n.service.ts` |
| CmsContentVersion | PLATFORM | PV5 | PV5 exit; clear L 1 platform file(s): content-i18n | PB W2/S3; platform `src/content-i18n/content-i18n.service.ts` |
| CommissionAttempt | PLATFORM | PV7 | PV7 exit; clear L 3 platform file(s): commissions,finance-documents | PB W4/S1; platform `src/commissions/commission-collection.service.ts` |
| CommissionClaim | PLATFORM | PV7 | PV7 exit; clear L 6 platform file(s): commissions,finance-documents | PB W4/S1; platform `src/commissions/commission-claims.service.ts` |
| CommissionExportAudit | PLATFORM | PV7 | PV7 exit; clear L 1 platform file(s): commissions | PB W4/S1; platform `src/commissions/commission-query.service.ts` |
| CommissionOrgProvider | PLATFORM | PV7 | PV7 exit; clear L 3 platform file(s): commissions | PB W4/S1; platform `src/commissions/commission-config.service.ts` |
| CommissionOrgRateLink | PLATFORM | PV7 | PV7 exit; clear S 1 test file(s); L 2 platform file(s): commissions | PB W4/S1; platform `src/commissions/commission-config.service.ts` |
| CommissionPolicy | PLATFORM | PV7 | PV7 exit; clear L 2 platform file(s): commissions | PB W4/S1; platform `src/commissions/commission-config.service.ts` |
| CommissionRatePolicy | PLATFORM | PV7 | PV7 exit; clear L 2 platform file(s): commissions | PB W4/S1; platform `src/commissions/commission-defaults.ts` |
| CommissionRun | PLATFORM | PV7 | PV7 exit; clear L 4 platform file(s): commissions,finance-documents | PB W4/S1; platform `src/commissions/commission-claims.service.ts` |
| CommissionSavedMethod | PLATFORM | PV7 | PV7 exit; clear L 2 platform file(s): commissions | PB W4/S1; platform `src/commissions/commission-collection.service.ts` |
| CommissionTimeline | PLATFORM | PV7 | PV7 exit; clear L 4 platform file(s): commissions | PB W4/S1; platform `src/commissions/commission-claims.service.ts` |
| CommsNonce | PLATFORM | PV4 | PV4 exit; clear L 2 platform file(s): comms | PB W1/S1; platform `src/comms/comms.guard.ts` |
| CommsProductConfig | PLATFORM | PV4 | PV4 exit; clear L 3 platform file(s): comms | PB W1/S1; platform `src/comms/comms-admin.service.ts` |
| CommsSenderProfile | PLATFORM | PV4 | PV4 exit; clear L 1 platform file(s): comms | PB W1/S1; platform `src/comms/comms-admin.service.ts` |
| CommsTemplate | PLATFORM | PV4 | PV4 exit; clear P 1 file(s) in provider-success; S 1 test file(s); L 2 platform file(s): comms,content-i18n | PB W1/S1; provider `apps/api/src/provider-success`; platform `src/comms/comms-admin.service.ts` |
| Communication | PLATFORM | PV4 | PV4 exit; clear S 1 test file(s); L 2 platform file(s): comms | PB W1/S1; platform `src/comms/comms-admin.service.ts` |
| CommunicationAttempt | PLATFORM | PV4 | PV4 exit; clear L 1 platform file(s): comms | PB W1/S1; platform `src/comms/comms.service.ts` |
| CommunicationDedupe | PLATFORM | PV4 | PV4 exit; clear L 1 platform file(s): comms | PB W1/S1; platform `src/comms/comms.service.ts` |
| CommunicationSuppression | PLATFORM | PV4 | PV4 exit; clear L 3 platform file(s): comms,messaging,patient | PB W1/S1; platform `src/comms/comms.service.ts` |
| Complaint | MARKETPLACE | PV0 | PV0 exit; clear S 1 test file(s) | PB not in manifest |
| ConductReport | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): reliability | PB W3/S1; platform `src/reliability/reliability.service.ts` |
| ConsentRecord | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): patient | PB W3/S1; platform `src/patient/consent/consent.service.ts` |
| ContentTranslation | PLATFORM | PV5 | PV5 exit; clear L 1 platform file(s): content-i18n | PB W2/S3; platform `src/content-i18n/content-i18n.service.ts` |
| ControlCenterJitGrant | PLATFORM | PV9 | PV9 exit; clear L 1 platform file(s): auth | PB W6/S5; platform `src/auth/jwt-auth.guard.ts` |
| ControlState | PLATFORM | PV3 | PV3 exit; clear L 1 platform file(s): control-plane | PB W0/S2; platform `src/control-plane/flags.service.ts` |
| CorporateLead | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| CustomerSuccessAccount | MARKETPLACE | PV1 | PV1 exit; clear L-list owner-reads.port.ts+zone-reads.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| DashboardLayout | PLATFORM | PV5 | PV5 exit; clear L 1 platform file(s): patient | PB W2/S3; platform `src/patient/patient.service.ts` |
| DataRequest | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): patient | PB W3/S1; platform `src/patient/patient.service.ts` |
| DemoMarker | PLATFORM | PV9 | PV9 exit; clear P 2 file(s) in provider-site-discovery,scripts; S 2 test file(s); L 1 platform file(s): common | PB not in manifest; provider `apps/api/src/provider-site-discovery` (+1 more); platform `src/common/demo-data.ts` |
| Dependant | PLATFORM | PV6 | PV6 exit; clear P 1 file(s) in verticals; S 2 test file(s); L 4 platform file(s): family-hub,passport,patient | PB W3/S1; provider `apps/api/src/verticals`; platform `src/family-hub/family-hub.service.ts` |
| DeviceToken | PLATFORM | PV4 | PV4 exit; clear L 3 platform file(s): engagement,messaging | PB W1/S1; platform `src/engagement/engagement.service.ts` |
| FamilyAuthority | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): family-hub | PB W3/S1; platform `src/family-hub/family-hub.service.ts` |
| FlagAudit | PLATFORM | PV3 | PV3 exit; clear L 1 platform file(s): control-plane | PB W0/S2; platform `src/control-plane/flags.service.ts` |
| FlagChangeRequest | PLATFORM | PV3 | PV3 exit; clear L 1 platform file(s): control-plane | PB W0/S2; platform `src/control-plane/flags.service.ts` |
| FlagDefinition | PLATFORM | PV3 | PV3 exit; clear P 1 file(s) in partner-onboarding; S 6 test file(s); L 4 platform file(s): control-plane,market | PB W0/S2; provider `apps/api/src/partner-onboarding`; platform `src/control-plane/approvals.service.ts` |
| FlagGateEvidence | PLATFORM | PV3 | PV3 exit; clear S 11 test file(s); L 2 platform file(s): control-plane,test-kit | PB W0/S2; platform `src/control-plane/flags.service.ts` |
| FlagValue | PLATFORM | PV3 | PV3 exit; clear S 1 test file(s); L 1 platform file(s): control-plane | PB W0/S2; platform `src/control-plane/flags.service.ts` |
| FollowUpReminder | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| GrowthActivityPolicyVersion | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| GrowthCampaign | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| GrowthCampaignApproval | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| GrowthConfigVersion | MARKETPLACE | PV1 | PV1 exit; clear S 1 test file(s); L-list owner-reads.port.ts+zone-reads.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| GrowthJobRun | MARKETPLACE | PV1 | PV1 exit; clear L-list owner-reads.port.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| GrowthProviderProspect | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| GrowthRevenueFact | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| GrowthSlug | MARKETPLACE | PV1 | PV1 exit; clear S 1 test file(s); L-list owner-reads.port.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| GrowthVisitorConsent | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| IdentityAccountClaim | PLATFORM | PV6 | PV6 exit; clear L 3 platform file(s): organization-registry,relationships | PB W3/S1; platform `src/organization-registry/identity-queues.service.ts` |
| IdentityAccountDispute | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): relationships | PB W3/S1; platform `src/relationships/lifecycle.service.ts` |
| IdentityChangeEvent | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): relationships | PB W3/S1; platform `src/relationships/identity-support.service.ts` |
| IdentityCredential | PLATFORM | PV6 | PV6 exit; clear P 2 file(s) in professional; L 4 platform file(s): organization-registry,relationships | PB W3/S1; provider `apps/api/src/professional`; platform `src/organization-registry/identity-queues.service.ts` |
| IdentityDispute | PLATFORM | PV6 | PV6 exit; clear L 4 platform file(s): organization-registry | PB W3/S1; platform `src/organization-registry/identity-governance.service.ts` |
| IdentityDuplicateCandidate | PLATFORM | PV6 | PV6 exit; clear L 3 platform file(s): organization-registry | PB W3/S1; platform `src/organization-registry/identity-governance.service.ts` |
| IdentityMapping | PLATFORM | PV6 | PV6 exit; clear P 9 file(s) in professional,provider-site-clinic,provider-site-dental,provider-site-lab,provide; S 2 test file(s); L 6 platform file(s): control-plane,organization-registry | PB W3/S1; provider `apps/api/src/professional` (+1 more); platform `src/control-plane/admin-options.controller.ts` |
| IdentityMergeRecord | PLATFORM | PV6 | PV6 exit; clear S 1 test file(s); L 2 platform file(s): organization-registry | PB W3/S1; platform `src/organization-registry/identity-governance.service.ts` |
| IdentityMigrationItem | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): organization-registry | PB W3/S1; platform `src/organization-registry/identity-migration.service.ts` |
| IdentityMigrationRun | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): organization-registry | PB W3/S1; platform `src/organization-registry/identity-migration.service.ts` |
| IdentityNotice | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): relationships | PB W3/S1; platform `src/relationships/identity-support.service.ts` |
| IdentityOrgUnit | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): organization-registry | PB W3/S1; platform `src/organization-registry/organization-overview.service.ts` |
| IdentityProposal | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): organization-registry | PB W3/S1; platform `src/organization-registry/identity-governance.service.ts` |
| IdentityRelationship | PLATFORM | PV6 | PV6 exit; clear P 3 file(s) in professional; S 3 test file(s); L 6 platform file(s): organization-registry,relationships | PB W3/S1; provider `apps/api/src/professional`; platform `src/organization-registry/identity-queues.service.ts` |
| IdentityReviewItem | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): relationships | PB W3/S1; platform `src/relationships/credentials.service.ts` |
| InboundEventInbox | PLATFORM | PV4 | PV4 exit; clear S 2 test file(s); L 2 platform file(s): webhooks | PB W1/S1; platform `src/webhooks/webhook-inbox.store.ts` |
| InternalStaffMember | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): control-plane | PB W3/S1; platform `src/control-plane/actor-directory.service.ts` |
| Lead | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| LedgerEntry | PLATFORM | PV7 | PV7 exit; clear S 9 test file(s); L 4 platform file(s): pay | PB W4/S1; platform `src/pay/orchestration/pay-control-center.controller.ts` |
| LedgerTx | PLATFORM | PV7 | PV7 exit; clear S 13 test file(s); L 5 platform file(s): commissions,pay | PB W4/S1; platform `src/commissions/commission-collection.service.ts` |
| MarketOnboardingPlan | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| MarketplaceCommissionAccrual | PLATFORM | PV7 | PV7 exit; clear L 1 platform file(s): commissions | PB W4/S1; platform `src/commissions/marketplace-commission.service.ts` |
| MarketplaceCommissionRule | PLATFORM | PV7 | PV7 exit; clear L 2 platform file(s): commissions | PB W4/S1; platform `src/commissions/marketplace-commission-seed.ts` |
| MasterOrganizationName | PLATFORM | PV5 | PV5 exit; clear L 2 platform file(s): organization-registry | PB W2/S3; platform `src/organization-registry/identity-governance.service.ts` |
| Message | PLATFORM | PV4 | PV4 exit; clear P 1 file(s) in booking; S 10 test file(s); L 3 platform file(s): channel-config,engagement,messaging; L-list zone-reads.ts | PB W1/S1; provider `apps/api/src/booking`; platform `src/channel-config/dead-letter.service.ts` |
| MessageLog | PLATFORM | PV4 | PV4 exit; clear S 5 test file(s); L 4 platform file(s): comms,messaging | PB W1/S1; platform `src/comms/comms.service.ts` |
| MessagingChannelState | PLATFORM | PV4 | PV4 exit; clear L 1 platform file(s): messaging | PB W1/S1; platform `src/messaging/messaging.hub.ts` |
| NotificationPreference | PLATFORM | PV4 | PV4 exit; clear L 2 platform file(s): engagement,patient | PB W1/S1; platform `src/engagement/engagement.service.ts` |
| OpsStaffContact | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| OrganisationAttribute | PLATFORM | PV3 | PV3 exit; clear L 1 platform file(s): control-plane | PB W0/S2; platform `src/control-plane/flags.service.ts` |
| PartnerFunnelMark | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| PartnerIntakeNonce | MARKETPLACE | PV1 | PV1 exit; clear S 1 test file(s); L-list owner-reads.port.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| PartnerLead | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| PassportApproval | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): passport | PB W3/S1; platform `src/passport/passport-redeem.service.ts` |
| PassportShareEvent | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): passport | PB W3/S1; platform `src/passport/passport.service.ts` |
| PassportShareGrant | PLATFORM | PV6 | PV6 exit; clear L 3 platform file(s): passport,pay | PB W3/S1; platform `src/passport/passport-redeem.service.ts` |
| PassportTokenIssue | PLATFORM | PV6 | PV6 exit; clear L 2 platform file(s): passport | PB W3/S1; platform `src/passport/passport-redeem.service.ts` |
| PatientInsuranceMembership | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| PatientProfile | PLATFORM | PV6 | PV6 exit; clear P 7 file(s) in booking,imaging,lab,provider-site-clinic,provider-site-lab,provider-site-nursing; S 11 test file(s); L 4 platform file(s): family-hub,passport,patient | PB W3/S1; provider `apps/api/src/booking` (+1 more); platform `src/family-hub/family-hub.service.ts` |
| PatientReliabilityPrefs | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): reliability | PB W3/S1; platform `src/reliability/reliability.service.ts` |
| PayFraudAssessment | PLATFORM | PV7 | PV7 exit; clear L 1 platform file(s): pay | PB W4/S1; platform `src/pay/pay-unified.service.ts` |
| PayKillSwitch | PLATFORM | PV7 | PV7 exit; clear L 3 platform file(s): pay | PB W4/S1; platform `src/pay/orchestration/pay-control-plane.controller.ts` |
| PayLink | PLATFORM | PV7 | PV7 exit; clear L 1 platform file(s): pay | PB W4/S1; platform `src/pay/pay.service.ts` |
| PayLinkIssue | PLATFORM | PV7 | PV7 exit; clear S 1 test file(s); L 3 platform file(s): pay | PB W4/S1; platform `src/pay/orchestration/pay-orchestrator.service.ts` |
| PayMatchSignal | PLATFORM | PV7 | PV7 exit; clear L 1 platform file(s): pay | PB W4/S1; platform `src/pay/pay-unified.service.ts` |
| PayOrgProviderPref | PLATFORM | PV7 | PV7 exit; clear L 1 platform file(s): pay | PB W4/S1; platform `src/pay/pay-unified.service.ts` |
| PayRoutingDecision | PLATFORM | PV7 | PV7 exit; clear L 4 platform file(s): pay | PB W4/S1; platform `src/pay/orchestration/pay-control-center.controller.ts` |
| PayWebhookInbox | PLATFORM | PV7 | PV7 exit; clear L 1 platform file(s): pay | PB W4/S1; platform `src/pay/pay-webhook-inbox.service.ts` |
| PaymentAttempt | PLATFORM | PV7 | PV7 exit; clear L 7 platform file(s): pay | PB W4/S1; platform `src/pay/orchestration/pay-control-center.controller.ts` |
| PaymentDispute | PLATFORM | PV7 | PV7 exit; clear L 6 platform file(s): pay | PB W4/S1; platform `src/pay/orchestration/pay-control-center.controller.ts` |
| PaymentIntent | PLATFORM | PV7 | PV7 exit; clear P 2 file(s) in booking,provider-site-nursing; S 16 test file(s); L 18 platform file(s): commissions,family-hub,finance-documents,patient-pay,pay | PB W4/S1; provider `apps/api/src/booking` (+1 more); platform `src/commissions/commission-query.service.ts` |
| PaymentMethodToken | PLATFORM | PV7 | PV7 exit; clear L 2 platform file(s): patient-pay,pay | PB W4/S1; platform `src/patient-pay/patient-pay.service.ts` |
| Payout | PLATFORM | PV7 | PV7 exit; clear S 1 test file(s); L 7 platform file(s): commissions,pay | PB W4/S1; platform `src/commissions/commission-query.service.ts` |
| PolicySetting | PLATFORM | PV5 | PV5 exit; clear L 1 platform file(s): policy | PB W2/S3; platform `src/policy/policy.service.ts` |
| ProductRegistration | PLATFORM | PV3 | PV3 exit; clear L 2 platform file(s): control-plane | PB W0/S2; platform `src/control-plane/control-plane.controller.ts` |
| ProviderAudit | PLATFORM | PV9 | PV9 exit; clear S 1 test file(s); L 2 platform file(s): providers | PB W6/S5; platform `src/providers/providers.service.ts` |
| ProviderHealth | PLATFORM | PV9 | PV9 exit; clear L 1 platform file(s): providers | PB W6/S5; platform `src/providers/providers.service.ts` |
| ProviderIdempotency | PLATFORM | PV9 | PV9 exit; clear L 1 platform file(s): providers | PB W6/S5; platform `src/providers/providers.stores.ts` |
| ProviderModeOverride | PLATFORM | PV9 | PV9 exit; clear L 1 platform file(s): providers | PB W6/S5; platform `src/providers/providers.service.ts` |
| ProviderOtp | PLATFORM | PV4 | PV4 exit; clear L 1 platform file(s): providers | PB W1/S1; platform `src/providers/providers.stores.ts` |
| ProviderWebhookReceipt | PLATFORM | PV9 | PV9 exit; clear L 1 platform file(s): providers | PB W6/S5; platform `src/providers/providers.stores.ts` |
| PspSetting | PLATFORM | PV7 | PV7 exit; clear S 1 test file(s); L 1 platform file(s): pay | PB W4/S1; platform `src/pay/psp-config.service.ts` |
| PspSettlementFile | PLATFORM | PV7 | PV7 exit; clear L 1 platform file(s): pay | PB W4/S1; platform `src/pay/pay-reconcile.service.ts` |
| PspSettlementLine | PLATFORM | PV7 | PV7 exit; clear L 2 platform file(s): commissions,pay | PB W4/S1; platform `src/commissions/commission-settlement.service.ts` |
| RaAgreement | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| RaDispute | MARKETPLACE | PV2 | PV2 exit; clear P 1 file(s) in professional; S 1 test file(s); L-list owner-reads.port.ts | PB not in manifest; provider `apps/api/src/professional`; platform `src/common/ports/owner-reads.port.ts` |
| RateLimitBucket | PLATFORM | PV9 | PV9 exit; clear S 1 test file(s); L 1 platform file(s): common | PB not in manifest; platform `src/common/rate-limit.ts` |
| RecordAccessEvent | MARKETPLACE | PV1 | PV1 exit; clear L-list owner-reads.port.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| RecordShareConsent | MARKETPLACE | PV2 | PV2 exit; clear P 1 file(s) in lab; S 2 test file(s); L-list owner-reads.port.ts | PB not in manifest; provider `apps/api/src/lab`; platform `src/common/ports/owner-reads.port.ts` |
| Refund | PLATFORM | PV7 | PV7 exit; clear P 1 file(s) in pharmacy; S 12 test file(s); L 7 platform file(s): patient-pay,pay | PB W4/S1; provider `apps/api/src/pharmacy`; platform `src/patient-pay/patient-pay.service.ts` |
| RefundDestinationChoice | PLATFORM | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| ReliabilityBadgeGrant | PLATFORM | PV9 | PV9 exit; clear L 1 platform file(s): reliability | PB W6/S5; platform `src/reliability/reliability.service.ts` |
| ReliabilityConfig | PLATFORM | PV5 | PV5 exit; clear L 1 platform file(s): reliability | PB W2/S3; platform `src/reliability/reliability.service.ts` |
| ReliabilityDispute | PLATFORM | PV9 | PV9 exit; clear L 1 platform file(s): reliability | PB W6/S5; platform `src/reliability/reliability.service.ts` |
| ReliabilityFact | PLATFORM | PV9 | PV9 exit; clear S 1 test file(s); L 1 platform file(s): reliability | PB W6/S5; platform `src/reliability/reliability.service.ts` |
| Review | MARKETPLACE | PV1 | PV1 exit; clear S 2 test file(s); L-list owner-reads.port.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| RewardLedgerEntry | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| SeoQualityReport | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| SeoSettingVersion | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| SharedRecord | MARKETPLACE | PV2 | PV2 exit; clear P 1 file(s) in lab; S 2 test file(s); L-list owner-reads.port.ts+zone-reads.ts | PB not in manifest; provider `apps/api/src/lab`; platform `src/common/ports/owner-reads.port.ts` |
| SponsoredPromotionProjection | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| SurgicalActorScope | MARKETPLACE | PV2 | PV2 exit; clear P 5 file(s) in professional; S 3 test file(s); L-list owner-reads.port.ts+zone-reads.ts | PB not in manifest; provider `apps/api/src/professional`; platform `src/common/ports/owner-reads.port.ts` |
| SurgicalCase | MARKETPLACE | PV2 | PV2 exit; clear P 1 file(s) in professional; S 2 test file(s); L 1 platform file(s): relationships; L-list owner-reads.port.ts+zone-reads.ts | PB not in manifest; provider `apps/api/src/professional`; platform `src/relationships/credentials.service.ts` |
| SurgicalProcedure | MARKETPLACE | PV2 | PV2 exit; clear P 2 file(s) in professional; L-list owner-reads.port.ts | PB not in manifest; provider `apps/api/src/professional`; platform `src/common/ports/owner-reads.port.ts` |
| SurgicalQuotation | MARKETPLACE | PV2 | PV2 exit; clear P 1 file(s) in professional; S 1 test file(s); L-list owner-reads.port.ts | PB not in manifest; provider `apps/api/src/professional`; platform `src/common/ports/owner-reads.port.ts` |
| TravelAgency | MARKETPLACE | PV2 | PV2 exit; clear P 1 file(s) in professional; L-list owner-reads.port.ts+zone-reads.ts | PB not in manifest; provider `apps/api/src/professional`; platform `src/common/ports/owner-reads.port.ts` |
| TravelAgencyMember | MARKETPLACE | PV2 | PV2 exit; clear P 3 file(s) in professional; L-list owner-reads.port.ts+zone-reads.ts | PB not in manifest; provider `apps/api/src/professional`; platform `src/common/ports/owner-reads.port.ts` |
| TravelAgreement | MARKETPLACE | PV2 | PV2 exit; clear P 1 file(s) in professional; L-list owner-reads.port.ts | PB not in manifest; provider `apps/api/src/professional`; platform `src/common/ports/owner-reads.port.ts` |
| TravelSupplierContract | MARKETPLACE | PV1 | PV1 exit; clear L-list zone-reads.ts | PB not in manifest; platform `src/prisma/zone-reads.ts` |
| WebhookReceipt | PLATFORM | PV9 | PV9 exit; clear P 2 file(s) in booking,waitlist; S 10 test file(s); L 2 platform file(s): pay,webhooks | PB W6/S5; provider `apps/api/src/booking` (+1 more); platform `src/pay/pay.service.ts` |
| WhatsappContactWindow | PLATFORM | PV4 | PV4 exit; clear L 1 platform file(s): messaging | PB W1/S1; platform `src/messaging/whatsapp/wa-store.ts` |
| WhatsappTemplate | PLATFORM | PV4 | PV4 exit; clear P 1 file(s) in partner-onboarding; S 1 test file(s); L 1 platform file(s): messaging | PB W1/S1; provider `apps/api/src/partner-onboarding`; platform `src/messaging/whatsapp/wa-store.ts` |
| WorkflowOpsTask | MARKETPLACE | PV1 | PV1 exit; clear L-list owner-reads.port.ts | PB not in manifest; platform `src/common/ports/owner-reads.port.ts` |
| WorkforceIdentity | PLATFORM | PV6 | PV6 exit; clear L 1 platform file(s): organization-registry | PB W3/S1; platform `src/organization-registry/organization-registry.service.ts` |

## 4. UNCLASSIFIED rows (2 of 152)

| Model | Why not classified |
|---|---|
| AuditChainCheckpoint | held only by the string "AuditChainCheckpoint" in platform comms/comms-audit.ts; the audit owner design (Phase B W5, spike N5) is not decided, so the exit is not derivable |
| AuditLog | 58 provider call sites in 28 production files (almost all writes); `docs/DATA_OWNERSHIP.json` records the removal as "none planned" (ACCEPTED_PER_SERVICE_COPY) while Phase B W5 (S6 hook) is gated on spike N5, which has not run |

Decision needed (class to be set by the coordinator per the delegation matrix, not by this proposal): whether the provider keeps a per-service audit table as an accepted copy (then the V2 class stays `explicit contract representation` and the expiry becomes "none while the documented exception stands") or follows the Phase B W5 hook. Either answer makes the two rows classifiable; this file does not guess it.

## 5. Counts

| Wave | Models |
|---|---|
| PV0 | 1 |
| PV1 | 30 |
| PV2 | 10 |
| PV3 | 10 |
| PV4 | 18 |
| PV5 | 7 |
| PV6 | 31 |
| PV7 | 31 |
| PV9 | 12 |
| UNCLASSIFIED | 2 |
| Total | 152 |

By hold type (rows can have several): provider production call sites `P` on 25 models, provider test references `S` on 42 models, platform files `L` on 151 models (112 with at least one non-list file, 39 held only by the two name-list files).

## 6. Non-claims

- PROPOSAL only. Criterion 4 is not met by this file; V2 `expires_when` cells are unchanged and `expiry_status` stays OPEN for all 152 rows.
- Wave ids `PV0` to `PV9` are proposed names, not adopted ones. `PV1-T` is a proposed task, not an existing one; no backend-components change is claimed to exist for it.
- Enabling changes are designs from the Phase B plan and the bridge register, not measurements. Whether a Phase B library change really removes a closure hold is UNVERIFIED until the derive and the C4 verifier are re-run on the new pin.
- Nothing was run against TEST, LIVE or AWS; nothing deployed; no flag value, class, gate or default changed.
