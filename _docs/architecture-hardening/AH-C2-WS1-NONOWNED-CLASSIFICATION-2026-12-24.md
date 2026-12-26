# AH-C2 WS1 — non-owned provider models classification (first pass, 24 Dec 2026)

> SUPERSEDED (27 Dec 2026): this first pass lists 153 rows and is stale (it still carries PartnerRegistration and VerticalBooking, which are PROVIDER-owned, and lacks GrowthActivityPolicyVersion). Use `AH-C2-WS1-NONOWNED-CLASSIFICATION-V2-2026-12-27.md` (152 rows, owner per row, expiry still OPEN; criterion 4 stays NOT_MET). Pointer added by claude-coordinator; the table below is unchanged.

Evidence: MEASURED parse of provider schema e81e55c + bc model-databases 409d25c. Total 274 = PROVIDER 116 + ALL 5 + PLATFORM 112 + MARKETPLACE 41; non-owned 153.

Classes (V20.2): authorized projection | governed shared reference | explicit contract representation | transitional dependency | unauthorized dependency.

First pass: all 153 are TRANSITIONAL DEPENDENCY by default (they are materialised in the provider ledger but owned by another domain; the split must move the read to the owner API/outbox or delete the copy). Reclassification to "explicit contract representation" or "authorized projection" needs a per-model citation of the owner contract (non-trivial; to do). None is claimed as authorized yet.

| Model | Owner map | Class |
|---|---|---|
| AccountSanction | PLATFORM | transitional |
| AnalyticsEvent | MARKETPLACE | transitional |
| ApprovalAudit | PLATFORM | transitional |
| ApprovalRecord | PLATFORM | transitional |
| AuditChainCheckpoint | PLATFORM | transitional |
| AuditLog | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) |
| AuthSession | PLATFORM | transitional |
| CareFamilyGrant | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) |
| ChannelDeadLetter | PLATFORM | transitional |
| CmsContentDocument | PLATFORM | transitional |
| CmsContentVersion | PLATFORM | transitional |
| CommissionAttempt | PLATFORM | transitional |
| CommissionClaim | PLATFORM | transitional |
| CommissionExportAudit | PLATFORM | transitional |
| CommissionOrgProvider | PLATFORM | transitional |
| CommissionOrgRateLink | PLATFORM | transitional |
| CommissionPolicy | PLATFORM | transitional |
| CommissionRatePolicy | PLATFORM | transitional |
| CommissionRun | PLATFORM | transitional |
| CommissionSavedMethod | PLATFORM | transitional |
| CommissionTimeline | PLATFORM | transitional |
| CommsNonce | PLATFORM | transitional |
| CommsProductConfig | PLATFORM | transitional |
| CommsSenderProfile | PLATFORM | transitional |
| CommsTemplate | PLATFORM | transitional |
| Communication | PLATFORM | transitional |
| CommunicationAttempt | PLATFORM | transitional |
| CommunicationDedupe | PLATFORM | transitional |
| CommunicationSuppression | PLATFORM | transitional |
| Complaint | MARKETPLACE | transitional |
| ConductReport | PLATFORM | transitional |
| ConsentRecord | PLATFORM | transitional |
| ContentTranslation | PLATFORM | transitional |
| ControlCenterJitGrant | PLATFORM | transitional |
| ControlState | PLATFORM | transitional |
| CorporateLead | MARKETPLACE | transitional |
| CustomerSuccessAccount | MARKETPLACE | transitional |
| DashboardLayout | PLATFORM | transitional |
| DataRequest | PLATFORM | transitional |
| DemoMarker | PLATFORM | transitional |
| Dependant | PLATFORM | transitional |
| DeviceToken | PLATFORM | transitional |
| FamilyAuthority | PLATFORM | transitional |
| FlagAudit | PLATFORM | transitional |
| FlagChangeRequest | PLATFORM | transitional |
| FlagDefinition | PLATFORM | transitional |
| FlagGateEvidence | PLATFORM | transitional |
| FlagValue | PLATFORM | transitional |
| FollowUpReminder | MARKETPLACE | transitional |
| GrowthCampaign | MARKETPLACE | transitional |
| GrowthCampaignApproval | MARKETPLACE | transitional |
| GrowthConfigVersion | MARKETPLACE | transitional |
| GrowthJobRun | MARKETPLACE | transitional |
| GrowthProviderProspect | MARKETPLACE | transitional |
| GrowthRevenueFact | MARKETPLACE | transitional |
| GrowthSlug | MARKETPLACE | transitional |
| GrowthVisitorConsent | MARKETPLACE | transitional |
| IdentityAccountClaim | PLATFORM | transitional |
| IdentityAccountDispute | PLATFORM | transitional |
| IdentityChangeEvent | PLATFORM | transitional |
| IdentityCredential | PLATFORM | transitional |
| IdentityDispute | PLATFORM | transitional |
| IdentityDuplicateCandidate | PLATFORM | transitional |
| IdentityMapping | PLATFORM | transitional |
| IdentityMergeRecord | PLATFORM | transitional |
| IdentityMigrationItem | PLATFORM | transitional |
| IdentityMigrationRun | PLATFORM | transitional |
| IdentityNotice | PLATFORM | transitional |
| IdentityOrgUnit | PLATFORM | transitional |
| IdentityProposal | PLATFORM | transitional |
| IdentityRelationship | PLATFORM | transitional |
| IdentityReviewItem | PLATFORM | transitional |
| InboundEventInbox | PLATFORM | transitional |
| InternalStaffMember | PLATFORM | transitional |
| Lead | MARKETPLACE | transitional |
| LedgerEntry | PLATFORM | transitional |
| LedgerTx | PLATFORM | transitional |
| MarketOnboardingPlan | MARKETPLACE | transitional |
| MarketplaceCommissionAccrual | PLATFORM | transitional |
| MarketplaceCommissionRule | PLATFORM | transitional |
| MasterOrganizationName | PLATFORM | transitional |
| Message | PLATFORM | transitional |
| MessageLog | PLATFORM | transitional |
| MessagingChannelState | PLATFORM | transitional |
| NotificationPreference | PLATFORM | transitional |
| OpsStaffContact | MARKETPLACE | transitional |
| OrganisationAttribute | PLATFORM | transitional |
| PartnerFunnelMark | MARKETPLACE | transitional |
| PartnerIntakeNonce | MARKETPLACE | transitional |
| PartnerLead | MARKETPLACE | transitional |
| PartnerRegistration | MARKETPLACE | transitional |
| PassportApproval | PLATFORM | transitional |
| PassportShareEvent | PLATFORM | transitional |
| PassportShareGrant | PLATFORM | transitional |
| PassportTokenIssue | PLATFORM | transitional |
| PatientInsuranceMembership | MARKETPLACE | transitional |
| PatientProfile | PLATFORM | explicit contract representation (documented DATA_OWNERSHIP.json exception: ACCEPTED_PER_SERVICE_COPY) |
| PatientReliabilityPrefs | PLATFORM | transitional |
| PayFraudAssessment | PLATFORM | transitional |
| PayKillSwitch | PLATFORM | transitional |
| PayLink | PLATFORM | transitional |
| PayLinkIssue | PLATFORM | transitional |
| PayMatchSignal | PLATFORM | transitional |
| PayOrgProviderPref | PLATFORM | transitional |
| PayRoutingDecision | PLATFORM | transitional |
| PayWebhookInbox | PLATFORM | transitional |
| PaymentAttempt | PLATFORM | transitional |
| PaymentDispute | PLATFORM | transitional |
| PaymentIntent | PLATFORM | transitional |
| PaymentMethodToken | PLATFORM | transitional |
| Payout | PLATFORM | transitional |
| PolicySetting | PLATFORM | transitional |
| ProductRegistration | PLATFORM | transitional |
| ProviderAudit | PLATFORM | transitional |
| ProviderHealth | PLATFORM | transitional |
| ProviderIdempotency | PLATFORM | transitional |
| ProviderModeOverride | PLATFORM | transitional |
| ProviderOtp | PLATFORM | transitional |
| ProviderWebhookReceipt | PLATFORM | transitional |
| PspSetting | PLATFORM | transitional |
| PspSettlementFile | PLATFORM | transitional |
| PspSettlementLine | PLATFORM | transitional |
| RaAgreement | MARKETPLACE | transitional |
| RaDispute | MARKETPLACE | transitional |
| RateLimitBucket | PLATFORM | transitional |
| RecordAccessEvent | MARKETPLACE | transitional |
| RecordShareConsent | MARKETPLACE | transitional |
| Refund | PLATFORM | transitional |
| RefundDestinationChoice | PLATFORM | transitional |
| ReliabilityBadgeGrant | PLATFORM | transitional |
| ReliabilityConfig | PLATFORM | transitional |
| ReliabilityDispute | PLATFORM | transitional |
| ReliabilityFact | PLATFORM | transitional |
| Review | MARKETPLACE | transitional |
| RewardLedgerEntry | MARKETPLACE | transitional |
| SeoQualityReport | MARKETPLACE | transitional |
| SeoSettingVersion | MARKETPLACE | transitional |
| SharedRecord | MARKETPLACE | transitional |
| SponsoredPromotionProjection | MARKETPLACE | transitional |
| SurgicalActorScope | MARKETPLACE | transitional |
| SurgicalCase | MARKETPLACE | transitional |
| SurgicalProcedure | MARKETPLACE | transitional |
| SurgicalQuotation | MARKETPLACE | transitional |
| TravelAgency | MARKETPLACE | transitional |
| TravelAgencyMember | MARKETPLACE | transitional |
| TravelAgreement | MARKETPLACE | transitional |
| TravelSupplierContract | MARKETPLACE | transitional |
| VerticalBooking | MARKETPLACE | transitional |
| WebhookReceipt | PLATFORM | transitional |
| WhatsappContactWindow | PLATFORM | transitional |
| WhatsappTemplate | PLATFORM | transitional |
| WorkflowOpsTask | MARKETPLACE | transitional |
| WorkforceIdentity | PLATFORM | transitional |

Counts after citations: transitional 150; explicit contract representation 3 (AuditLog, CareFamilyGrant, PatientProfile — provider docs/DATA_OWNERSHIP.json exceptions ACCEPTED_PER_SERVICE_COPY, each with reason/removal note; per-service append-only audit, family grant, patient profile); authorized projection 0; governed shared reference 0 (ALL-5 kernel is out of scope and owned/replicated); unauthorized dependency 0 confirmed. Evidence label: CODE-READ (provider docs/DATA_OWNERSHIP.json, 3 exceptions).
