# AH-C2 WS1: non-owned provider models, table V3.1 with adopted expiry (27 Dec 2026, W728)

> Revision (W742): V3.1 of `AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-2026-12-27.md`. Only the wave and `expires_when` of 10 rows change (RefundDestinationChoice, RewardLedgerEntry, GrowthConfigVersion, MarketOnboardingPlan, OpsStaffContact, SeoSettingVersion, FollowUpReminder, PatientInsuranceMembership, RecordAccessEvent, PartnerIntakeNonce): PV1 to PV2, because typed platform call sites hold them, not the delegate lists alone (`AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md`). Wave counts are PV1 20, PV2 20. Owner and class cells are untouched. `expiry_status` stays PROPOSED_ADOPTED; criterion 4 stays NOT_MET.

Carries the `expires_when` column for the 152 rows of `AH-C2-WS1-NONOWNED-CLASSIFICATION-V2-2026-12-27.md`. V2 and the 24 Dec file are not edited by this change except for one pointer line in V2. Owner and class of every row are copied unchanged from V2 (checked by script, see Evidence).

Decision source: the coordinator adopted the wave proposal in `AH-C2-WS1-EXPIRY-PROPOSAL-2026-12-27.md` (W725, PV0 to PV9) as the working expiry rule for the V2 table, with three decisions:
- (a) `expires_when` is the wave id plus its measurable exit condition (the model is no longer emitted by provider `derive-schema` and is absent from the `ah-c2-c4-independent` set difference). Never a calendar date.
- (b) `AuditLog` and `AuditChainCheckpoint` get wave `PV8-PENDING-N5` with exit condition "audit writes moved to same-transaction outbox events per Phase B W5 and the N5 spike result recorded". No further waves are invented.
- (c) `expiry_status` is `PROPOSED_ADOPTED` for all 152 rows. It is not CLOSED: criterion 4 still needs the independent different-family verification record.

## Status

- AH-C2 criterion 4 stays **NOT_MET**. This file fills the expiry column; it does not supply the independent different-family verifier record.
- Wave ids are the adopted working names; the enabling changes are designs from the Phase B plan, not measurements. Whether a Phase B library change really removes a closure hold is UNVERIFIED until derive and the C4 verifier are re-run on a new pin.
- Nothing here is a code change, deploy, flag, gate or default change. Evidence label: CODE-READ.

## Wave exit conditions

Common exit test for every wave: after the enabling change is published and pinned in provider `libs.lock.json`, provider `node scripts/derive-schema.mjs` no longer emits the model, `node scripts/derive-schema.mjs --check` is green, and `scripts/separation/ah-c2-c4-independent.mjs` no longer lists it, so the non-owned count falls by the wave size. Per-wave holds that must reach 0, the enabling change and the dependencies are in section 2 and section 3 of `AH-C2-WS1-EXPIRY-PROPOSAL-2026-12-27.md` (per-model evidence pointers stay there).

| Wave | Exit condition (adds to the common test) |
|---|---|
| PV0 | provider tests reference the model 0 times |
| PV1 | closure check lists 0 files for the model and 0 provider test files (delegate-name lists no longer name it) |
| PV2 | provider call sites 0 and no caller of the marketplace-owned read bridge is left for the model |
| PV3 | 0 control-plane files in the closure touch the model; provider flag parity suite green with 0 differences; flag defaults unchanged |
| PV4 | 0 comms and messaging files in the closure touch the model; suppressed recipient never sent to (fixture matrix 0 differences) |
| PV5 | 0 files in the closure touch the model; policy parity 0 differences |
| PV6 | provider call sites 0, 0 identity files in the closure touch the model, 0 writes to PLATFORM-owned tables in `scripts/data-ownership-check.mjs` |
| PV7 | 0 pay and commissions files in the closure touch the model; provider call sites 0; ledger double-entry difference 0 on the Pay owner; money stays MOCK |
| PV8-PENDING-N5 | audit writes moved to same-transaction outbox events per Phase B W5 and the N5 spike result recorded (spike N5 has not run) |
| PV9 | 0 files in the closure touch the model, provider call sites 0 |

## Counts per wave

| Wave | Models |
|---|---|
| PV0 | 1 |
| PV1 | 20 |
| PV2 | 20 |
| PV3 | 10 |
| PV4 | 18 |
| PV5 | 7 |
| PV6 | 31 |
| PV7 | 31 |
| PV8-PENDING-N5 | 2 |
| PV9 | 12 |
| Total | 152 |

`expiry_status`: PROPOSED_ADOPTED 152, OPEN 0, CLOSED 0. `expires_when` empty: 0.

## Table

Columns: `| Model | Owner | Class | expires_when | expiry_status |` (same as V2; the verifier reads the first five cells).

| Model | Owner | Class | expires_when | expiry_status |
|---|---|---|---|---|
| AccountSanction | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| AnalyticsEvent | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| ApprovalAudit | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| ApprovalRecord | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| AuditChainCheckpoint | PLATFORM | transitional | PV8-PENDING-N5: audit writes moved to same-transaction outbox events per Phase B W5 and the N5 spike result recorded | PROPOSED_ADOPTED |
| AuditLog | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) | PV8-PENDING-N5: audit writes moved to same-transaction outbox events per Phase B W5 and the N5 spike result recorded | PROPOSED_ADOPTED |
| AuthSession | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| CareFamilyGrant | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| ChannelDeadLetter | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| CmsContentDocument | PLATFORM | transitional | PV5: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV5, section 3) | PROPOSED_ADOPTED |
| CmsContentVersion | PLATFORM | transitional | PV5: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV5, section 3) | PROPOSED_ADOPTED |
| CommissionAttempt | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionClaim | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionExportAudit | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionOrgProvider | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionOrgRateLink | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionPolicy | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionRatePolicy | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionRun | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionSavedMethod | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommissionTimeline | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| CommsNonce | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| CommsProductConfig | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| CommsSenderProfile | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| CommsTemplate | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| Communication | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| CommunicationAttempt | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| CommunicationDedupe | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| CommunicationSuppression | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| Complaint | MARKETPLACE | transitional | PV0: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV0, section 3) | PROPOSED_ADOPTED |
| ConductReport | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| ConsentRecord | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| ContentTranslation | PLATFORM | transitional | PV5: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV5, section 3) | PROPOSED_ADOPTED |
| ControlCenterJitGrant | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| ControlState | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| CorporateLead | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| CustomerSuccessAccount | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| DashboardLayout | PLATFORM | transitional | PV5: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV5, section 3) | PROPOSED_ADOPTED |
| DataRequest | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| DemoMarker | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| Dependant | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| DeviceToken | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| FamilyAuthority | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| FlagAudit | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| FlagChangeRequest | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| FlagDefinition | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| FlagGateEvidence | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| FlagValue | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| FollowUpReminder | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| GrowthActivityPolicyVersion | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| GrowthCampaign | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| GrowthCampaignApproval | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| GrowthConfigVersion | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| GrowthJobRun | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| GrowthProviderProspect | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| GrowthRevenueFact | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| GrowthSlug | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| GrowthVisitorConsent | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| IdentityAccountClaim | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityAccountDispute | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityChangeEvent | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityCredential | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityDispute | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityDuplicateCandidate | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityMapping | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityMergeRecord | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityMigrationItem | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityMigrationRun | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityNotice | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityOrgUnit | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityProposal | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityRelationship | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| IdentityReviewItem | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| InboundEventInbox | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| InternalStaffMember | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| Lead | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| LedgerEntry | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| LedgerTx | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| MarketOnboardingPlan | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| MarketplaceCommissionAccrual | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| MarketplaceCommissionRule | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| MasterOrganizationName | PLATFORM | transitional | PV5: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV5, section 3) | PROPOSED_ADOPTED |
| Message | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| MessageLog | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| MessagingChannelState | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| NotificationPreference | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| OpsStaffContact | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| OrganisationAttribute | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| PartnerFunnelMark | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| PartnerIntakeNonce | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| PartnerLead | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| PassportApproval | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| PassportShareEvent | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| PassportShareGrant | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| PassportTokenIssue | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| PatientInsuranceMembership | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| PatientProfile | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| PatientReliabilityPrefs | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |
| PayFraudAssessment | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PayKillSwitch | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PayLink | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PayLinkIssue | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PayMatchSignal | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PayOrgProviderPref | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PayRoutingDecision | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PayWebhookInbox | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PaymentAttempt | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PaymentDispute | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PaymentIntent | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PaymentMethodToken | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| Payout | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PolicySetting | PLATFORM | transitional | PV5: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV5, section 3) | PROPOSED_ADOPTED |
| ProductRegistration | PLATFORM | transitional | PV3: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV3, section 3) | PROPOSED_ADOPTED |
| ProviderAudit | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| ProviderHealth | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| ProviderIdempotency | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| ProviderModeOverride | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| ProviderOtp | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| ProviderWebhookReceipt | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| PspSetting | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PspSettlementFile | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| PspSettlementLine | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| RaAgreement | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| RaDispute | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| RateLimitBucket | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| RecordAccessEvent | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| RecordShareConsent | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| Refund | PLATFORM | transitional | PV7: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV7, section 3) | PROPOSED_ADOPTED |
| RefundDestinationChoice | PLATFORM | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| ReliabilityBadgeGrant | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| ReliabilityConfig | PLATFORM | transitional | PV5: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV5, section 3) | PROPOSED_ADOPTED |
| ReliabilityDispute | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| ReliabilityFact | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| Review | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| RewardLedgerEntry | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| SeoQualityReport | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| SeoSettingVersion | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference, and the typed platform call sites that hold the model are removed (provider call sites 0; wave exit PV2, section 3; AH-C2-PV1-DELEGATE-LISTS-DESIGN-2026-12-27.md) | PROPOSED_ADOPTED |
| SharedRecord | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| SponsoredPromotionProjection | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| SurgicalActorScope | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| SurgicalCase | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| SurgicalProcedure | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| SurgicalQuotation | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| TravelAgency | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| TravelAgencyMember | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| TravelAgreement | MARKETPLACE | transitional | PV2: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV2, section 3) | PROPOSED_ADOPTED |
| TravelSupplierContract | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| WebhookReceipt | PLATFORM | transitional | PV9: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV9, section 3) | PROPOSED_ADOPTED |
| WhatsappContactWindow | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| WhatsappTemplate | PLATFORM | transitional | PV4: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV4, section 3) | PROPOSED_ADOPTED |
| WorkflowOpsTask | MARKETPLACE | transitional | PV1: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV1, section 3) | PROPOSED_ADOPTED |
| WorkforceIdentity | PLATFORM | transitional | PV6: model absent from provider derive-schema output and from the ah-c2-c4-independent set difference (wave exit PV6, section 3) | PROPOSED_ADOPTED |

## Evidence

- Owner and class byte-identical to V2 for all 152 rows, same order, same set (script comparison of the first three cells of each row; result recorded in the PR description).
- `expires_when` wave per model copied from the W725 proposal table (section 3), except the two audit rows which take decision (b).
- Independent verifier (`scripts/separation/ah-c2-c4-independent.mjs`) output against this file is in the PR description; criterion 4 is expected and reported as NOT_MET or AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD, never MET.
