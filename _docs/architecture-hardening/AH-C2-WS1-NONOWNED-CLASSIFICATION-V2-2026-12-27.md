# AH-C2 WS1: non-owned provider models, corrected table V2 (27 Dec 2026, W720)

> Pointer (W728): `AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-2026-12-27.md` carries the adopted `expires_when` and `expiry_status` for these 152 rows; the cells below stay empty on purpose.

Supersedes the row set of `AH-C2-WS1-NONOWNED-CLASSIFICATION-2026-12-24.md` (the 24 Dec file is left untouched: its path sits under stale DeepSeek WS1/WS9 claims, so this is an additive file; the coordinator decides whether to add a pointer line there).

Evidence (CODE-READ, recomputed with `scripts/separation/ah-c2-c4-independent.mjs` from Clinic PR 754, head read from `origin/claude/c4-independent-verifier`; no MET claimed):
- Provider schema: `kiorly-provider-services` `main` `2d21d97`, `apps/api/prisma/schema.prisma` (278 models).
- Owner map: `kiorly-backend-components` `main` `src/model-databases.json` (0.35.0, published as `@kiorly/platform/model-databases.json`; the provider pins 0.32.1 in `libs.lock.json`, which already contains 0.27.0 and 0.31.0).
- Recomputed non-owned set (neither PROVIDER nor ALL): 152.

## Changelog against the 24 Dec table (153 rows)

| Change | Model | Reason |
|---|---|---|
| removed | PartnerRegistration | owner map says PROVIDER since platform 0.5.0 (V20.2 F-01, BC PR 133); stale row |
| removed | VerticalBooking | owner map says PROVIDER since platform 0.27.0 (BC PR 168, W528); stale row (found while re-measuring; not in the W717 list) |
| added | GrowthActivityPolicyVersion | owner map MARKETPLACE, present in the provider schema, was unclaimed; class `transitional` is the same first-pass default as every other row, not a new classification |
| unchanged | the other 151 rows | class text from the 24 Dec table (the 3 `explicit contract representation` citations in its tail are not re-derived here) |

Result: 153 - 2 + 1 = 152 rows = recomputed set (set equal, verified by script on the three inputs above).

## Format change for criterion 4 (owner and expiry)

Columns: `| Model | Owner | Class | expires_when | expiry_status |`.
- Owner: filled for all 152 rows; each equals the owner-map value (checked row by row, 0 mismatches).
- `expires_when`: EMPTY on purpose. No expiry is invented. The verifier counts an empty cell as missing, so criterion 4 stays NOT_MET until the coordinator decides.
- `expiry_status`: `OPEN` for all 152 (count: 152 OPEN, 0 set).

Proposed rule for the coordinator (PROPOSAL, not applied): `expires_when` = the Phase B wave id in which the model leaves the provider's non-owned set (read, port or copy removed), taken from the Phase B wave manifest (marketplace `apps/api/boundaries/phase-b-waves.json`, label PROPOSAL) for models it covers; for the rest, a measurable condition (port merged and `ah-c2-c4-independent` set difference no longer lists the model), never a calendar date (pre-launch evidence-gates rule). Note that the wave manifest classifies models the MARKETPLACE reaches, the opposite direction to this table, so a provider-side wave list is still needed.

## Table

| Model | Owner | Class | expires_when | expiry_status |
|---|---|---|---|---|
| AccountSanction | PLATFORM | transitional |  | OPEN |
| AnalyticsEvent | MARKETPLACE | transitional |  | OPEN |
| ApprovalAudit | PLATFORM | transitional |  | OPEN |
| ApprovalRecord | PLATFORM | transitional |  | OPEN |
| AuditChainCheckpoint | PLATFORM | transitional |  | OPEN |
| AuditLog | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) |  | OPEN |
| AuthSession | PLATFORM | transitional |  | OPEN |
| CareFamilyGrant | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) |  | OPEN |
| ChannelDeadLetter | PLATFORM | transitional |  | OPEN |
| CmsContentDocument | PLATFORM | transitional |  | OPEN |
| CmsContentVersion | PLATFORM | transitional |  | OPEN |
| CommissionAttempt | PLATFORM | transitional |  | OPEN |
| CommissionClaim | PLATFORM | transitional |  | OPEN |
| CommissionExportAudit | PLATFORM | transitional |  | OPEN |
| CommissionOrgProvider | PLATFORM | transitional |  | OPEN |
| CommissionOrgRateLink | PLATFORM | transitional |  | OPEN |
| CommissionPolicy | PLATFORM | transitional |  | OPEN |
| CommissionRatePolicy | PLATFORM | transitional |  | OPEN |
| CommissionRun | PLATFORM | transitional |  | OPEN |
| CommissionSavedMethod | PLATFORM | transitional |  | OPEN |
| CommissionTimeline | PLATFORM | transitional |  | OPEN |
| CommsNonce | PLATFORM | transitional |  | OPEN |
| CommsProductConfig | PLATFORM | transitional |  | OPEN |
| CommsSenderProfile | PLATFORM | transitional |  | OPEN |
| CommsTemplate | PLATFORM | transitional |  | OPEN |
| Communication | PLATFORM | transitional |  | OPEN |
| CommunicationAttempt | PLATFORM | transitional |  | OPEN |
| CommunicationDedupe | PLATFORM | transitional |  | OPEN |
| CommunicationSuppression | PLATFORM | transitional |  | OPEN |
| Complaint | MARKETPLACE | transitional |  | OPEN |
| ConductReport | PLATFORM | transitional |  | OPEN |
| ConsentRecord | PLATFORM | transitional |  | OPEN |
| ContentTranslation | PLATFORM | transitional |  | OPEN |
| ControlCenterJitGrant | PLATFORM | transitional |  | OPEN |
| ControlState | PLATFORM | transitional |  | OPEN |
| CorporateLead | MARKETPLACE | transitional |  | OPEN |
| CustomerSuccessAccount | MARKETPLACE | transitional |  | OPEN |
| DashboardLayout | PLATFORM | transitional |  | OPEN |
| DataRequest | PLATFORM | transitional |  | OPEN |
| DemoMarker | PLATFORM | transitional |  | OPEN |
| Dependant | PLATFORM | transitional |  | OPEN |
| DeviceToken | PLATFORM | transitional |  | OPEN |
| FamilyAuthority | PLATFORM | transitional |  | OPEN |
| FlagAudit | PLATFORM | transitional |  | OPEN |
| FlagChangeRequest | PLATFORM | transitional |  | OPEN |
| FlagDefinition | PLATFORM | transitional |  | OPEN |
| FlagGateEvidence | PLATFORM | transitional |  | OPEN |
| FlagValue | PLATFORM | transitional |  | OPEN |
| FollowUpReminder | MARKETPLACE | transitional |  | OPEN |
| GrowthActivityPolicyVersion | MARKETPLACE | transitional |  | OPEN |
| GrowthCampaign | MARKETPLACE | transitional |  | OPEN |
| GrowthCampaignApproval | MARKETPLACE | transitional |  | OPEN |
| GrowthConfigVersion | MARKETPLACE | transitional |  | OPEN |
| GrowthJobRun | MARKETPLACE | transitional |  | OPEN |
| GrowthProviderProspect | MARKETPLACE | transitional |  | OPEN |
| GrowthRevenueFact | MARKETPLACE | transitional |  | OPEN |
| GrowthSlug | MARKETPLACE | transitional |  | OPEN |
| GrowthVisitorConsent | MARKETPLACE | transitional |  | OPEN |
| IdentityAccountClaim | PLATFORM | transitional |  | OPEN |
| IdentityAccountDispute | PLATFORM | transitional |  | OPEN |
| IdentityChangeEvent | PLATFORM | transitional |  | OPEN |
| IdentityCredential | PLATFORM | transitional |  | OPEN |
| IdentityDispute | PLATFORM | transitional |  | OPEN |
| IdentityDuplicateCandidate | PLATFORM | transitional |  | OPEN |
| IdentityMapping | PLATFORM | transitional |  | OPEN |
| IdentityMergeRecord | PLATFORM | transitional |  | OPEN |
| IdentityMigrationItem | PLATFORM | transitional |  | OPEN |
| IdentityMigrationRun | PLATFORM | transitional |  | OPEN |
| IdentityNotice | PLATFORM | transitional |  | OPEN |
| IdentityOrgUnit | PLATFORM | transitional |  | OPEN |
| IdentityProposal | PLATFORM | transitional |  | OPEN |
| IdentityRelationship | PLATFORM | transitional |  | OPEN |
| IdentityReviewItem | PLATFORM | transitional |  | OPEN |
| InboundEventInbox | PLATFORM | transitional |  | OPEN |
| InternalStaffMember | PLATFORM | transitional |  | OPEN |
| Lead | MARKETPLACE | transitional |  | OPEN |
| LedgerEntry | PLATFORM | transitional |  | OPEN |
| LedgerTx | PLATFORM | transitional |  | OPEN |
| MarketOnboardingPlan | MARKETPLACE | transitional |  | OPEN |
| MarketplaceCommissionAccrual | PLATFORM | transitional |  | OPEN |
| MarketplaceCommissionRule | PLATFORM | transitional |  | OPEN |
| MasterOrganizationName | PLATFORM | transitional |  | OPEN |
| Message | PLATFORM | transitional |  | OPEN |
| MessageLog | PLATFORM | transitional |  | OPEN |
| MessagingChannelState | PLATFORM | transitional |  | OPEN |
| NotificationPreference | PLATFORM | transitional |  | OPEN |
| OpsStaffContact | MARKETPLACE | transitional |  | OPEN |
| OrganisationAttribute | PLATFORM | transitional |  | OPEN |
| PartnerFunnelMark | MARKETPLACE | transitional |  | OPEN |
| PartnerIntakeNonce | MARKETPLACE | transitional |  | OPEN |
| PartnerLead | MARKETPLACE | transitional |  | OPEN |
| PassportApproval | PLATFORM | transitional |  | OPEN |
| PassportShareEvent | PLATFORM | transitional |  | OPEN |
| PassportShareGrant | PLATFORM | transitional |  | OPEN |
| PassportTokenIssue | PLATFORM | transitional |  | OPEN |
| PatientInsuranceMembership | MARKETPLACE | transitional |  | OPEN |
| PatientProfile | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) |  | OPEN |
| PatientReliabilityPrefs | PLATFORM | transitional |  | OPEN |
| PayFraudAssessment | PLATFORM | transitional |  | OPEN |
| PayKillSwitch | PLATFORM | transitional |  | OPEN |
| PayLink | PLATFORM | transitional |  | OPEN |
| PayLinkIssue | PLATFORM | transitional |  | OPEN |
| PayMatchSignal | PLATFORM | transitional |  | OPEN |
| PayOrgProviderPref | PLATFORM | transitional |  | OPEN |
| PayRoutingDecision | PLATFORM | transitional |  | OPEN |
| PayWebhookInbox | PLATFORM | transitional |  | OPEN |
| PaymentAttempt | PLATFORM | transitional |  | OPEN |
| PaymentDispute | PLATFORM | transitional |  | OPEN |
| PaymentIntent | PLATFORM | transitional |  | OPEN |
| PaymentMethodToken | PLATFORM | transitional |  | OPEN |
| Payout | PLATFORM | transitional |  | OPEN |
| PolicySetting | PLATFORM | transitional |  | OPEN |
| ProductRegistration | PLATFORM | transitional |  | OPEN |
| ProviderAudit | PLATFORM | transitional |  | OPEN |
| ProviderHealth | PLATFORM | transitional |  | OPEN |
| ProviderIdempotency | PLATFORM | transitional |  | OPEN |
| ProviderModeOverride | PLATFORM | transitional |  | OPEN |
| ProviderOtp | PLATFORM | transitional |  | OPEN |
| ProviderWebhookReceipt | PLATFORM | transitional |  | OPEN |
| PspSetting | PLATFORM | transitional |  | OPEN |
| PspSettlementFile | PLATFORM | transitional |  | OPEN |
| PspSettlementLine | PLATFORM | transitional |  | OPEN |
| RaAgreement | MARKETPLACE | transitional |  | OPEN |
| RaDispute | MARKETPLACE | transitional |  | OPEN |
| RateLimitBucket | PLATFORM | transitional |  | OPEN |
| RecordAccessEvent | MARKETPLACE | transitional |  | OPEN |
| RecordShareConsent | MARKETPLACE | transitional |  | OPEN |
| Refund | PLATFORM | transitional |  | OPEN |
| RefundDestinationChoice | PLATFORM | transitional |  | OPEN |
| ReliabilityBadgeGrant | PLATFORM | transitional |  | OPEN |
| ReliabilityConfig | PLATFORM | transitional |  | OPEN |
| ReliabilityDispute | PLATFORM | transitional |  | OPEN |
| ReliabilityFact | PLATFORM | transitional |  | OPEN |
| Review | MARKETPLACE | transitional |  | OPEN |
| RewardLedgerEntry | MARKETPLACE | transitional |  | OPEN |
| SeoQualityReport | MARKETPLACE | transitional |  | OPEN |
| SeoSettingVersion | MARKETPLACE | transitional |  | OPEN |
| SharedRecord | MARKETPLACE | transitional |  | OPEN |
| SponsoredPromotionProjection | MARKETPLACE | transitional |  | OPEN |
| SurgicalActorScope | MARKETPLACE | transitional |  | OPEN |
| SurgicalCase | MARKETPLACE | transitional |  | OPEN |
| SurgicalProcedure | MARKETPLACE | transitional |  | OPEN |
| SurgicalQuotation | MARKETPLACE | transitional |  | OPEN |
| TravelAgency | MARKETPLACE | transitional |  | OPEN |
| TravelAgencyMember | MARKETPLACE | transitional |  | OPEN |
| TravelAgreement | MARKETPLACE | transitional |  | OPEN |
| TravelSupplierContract | MARKETPLACE | transitional |  | OPEN |
| WebhookReceipt | PLATFORM | transitional |  | OPEN |
| WhatsappContactWindow | PLATFORM | transitional |  | OPEN |
| WhatsappTemplate | PLATFORM | transitional |  | OPEN |
| WorkflowOpsTask | MARKETPLACE | transitional |  | OPEN |
| WorkforceIdentity | PLATFORM | transitional |  | OPEN |
