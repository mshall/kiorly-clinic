import { AgencyRequestsModule } from "./agency-requests/agency-requests.module";
import { Module } from "@nestjs/common";
import { MobileModule } from "./mobile/mobile.module";
import { MobilePushModule } from "./mobile/mobile-push.module";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { WorkspaceGateInterceptor } from "./identity-adoption/workspace-gate.interceptor";
import { ConfigModule } from "@nestjs/config";
import { AuditModule } from "./audit/audit.module";
import { AdminModule } from "./admin/admin.module";
import { AppointmentsModule } from "./appointments/appointments.module";
import { AuthModule } from "./auth/auth.module";
import { ClinicsModule } from "./clinics/clinics.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { CommandCenterModule } from "./financial-intelligence/command-center.module";
import { EncountersModule } from "./encounters/encounters.module";
import { ExpensesModule } from "./expenses/expenses.module";
import { SupplierPayablesModule } from "./supplier-payables/g01-w521-supplier-payables.module";
import { HealthModule } from "./health/health.module";
import { HrModule } from "./hr/hr.module";
import { OperationsModule } from "./operations/operations.module";
import { InvoicesModule } from "./invoices/invoices.module";
import { PatientsModule } from "./patients/patients.module";
import { PatientIdentityModule } from "./patient-identity/patient-identity.module";
import { PatientOnboardingModule } from "./patient-onboarding/patient-onboarding.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ReportsModule } from "./reports/reports.module";
import { RevenueModule } from "./revenue/revenue.module";
import { RevenueShareModule } from "./revenue-share/revenue-share.module";
import { StorageModule } from "./storage/storage.module";
import { UserNavTabsModule } from "./user-nav-tabs/user-nav-tabs.module";
import { UserMoneyVisibilityModule } from "./user-money-visibility/user-money-visibility.module";
import { UserClinicPrivilegeGrantsModule } from "./user-clinic-privilege-grants/user-clinic-privilege-grants.module";
import { SupportModule } from "./support/support.module";
import { IntegrationsModule } from "./integrations/integrations.module";
import { UsersModule } from "./users/users.module";
import { AssistantModule } from "./assistant/assistant.module";
import { ClinicalModule } from "./clinical/clinical.module";
import { HealthTwinModule } from "./health-twin/health-twin.module";
import { RxShareModule } from "./clinical/rx-share.module";
import { ProviderHostModule } from "./provider-host/provider-host.module";
import { CommsHubModule } from "./comms-hub/comms-hub.module";
import { FhirModule } from "./fhir/fhir.module";
import { CarePathwayModule } from "./clinical/care-pathway/care-pathway.module";
import { LabOrdersModule } from "./clinical/lab-orders.module";
import { RadiologyReferralsModule } from "./clinical/radiology-referrals.module";
import { DevInboxModule } from "./dev-inbox/dev-inbox.module";
import { SchedulingModule } from "./scheduling/scheduling.module";
import { FrontDeskModule } from "./front-desk/front-desk.module";
import { ReceptionistModule } from "./receptionist/receptionist.module";
import { WorkflowAutomationModule } from "./workflow-automation/workflow-automation.module";
import { OpsDepthModule } from "./ops-depth/ops-depth.module";
import { EnterpriseMpiModule } from "./enterprise-mpi/enterprise-mpi.module";
import { EnterpriseInteropModule } from "./enterprise-interop/enterprise-interop.module";
import { BillingModule } from "./billing/billing.module";
import { ComplianceModule } from "./compliance/compliance.module";
import { ExportsModule } from "./exports/exports.module";
import { MessagingModule } from "./messaging/messaging.module";
import { ClinicAiModule } from "./clinic-ai/clinic-ai.module";
import { MarketsModule } from "./markets/markets.module";
import { FeatureFlagsModule } from "./feature-flags/feature-flags.module";
import { ScopeOfPracticeModule } from "./scope-of-practice/scope-of-practice.module";
import { FieldVisitModule } from "./field-visit/field-visit.module";
import { HomeVisitsModule } from "./home-visits/home-visits.module";
import { TelehealthModule } from "./telehealth/telehealth.module";
import { NurseModule } from "./nurse/nurse.module";
import { DocumentCaptureModule } from "./document-capture/document-capture.module";
import { ProvidersModule } from "./providers/providers.module";
import { PlansModule } from "./plans/plans.module";
import { EntitlementsModule } from "./entitlements/entitlements.module";
import { PrivilegedMfaInterceptor } from "./auth/privileged-mfa.interceptor";
import { SignupModule } from "./signup/signup.module";
import { OnboardingModule } from "./onboarding/onboarding.module";
import { SalesRepsModule } from "./sales-reps/sales-reps.module";
import { BusinessGrowthModule } from "./business-growth/business-growth.module";
import { FreeForeverModule } from "./free-forever/free-forever.module";
import { MigrationHubModule } from "./migration-hub/migration-hub.module";
import { LegalModule } from "./legal/legal.module";
import { KiorlyModule } from "./kiorly/kiorly.module";
import { MarketplaceModule } from "./marketplace/marketplace.module";
import { DirectSiteModule } from "./direct-site/direct-site.module";
import { ClinicianVerificationModule } from "./clinician-verification/clinician-verification.module";
import { CreditsModule } from "./credits/credits.module";
import { PromotionsModule } from "./promotions/promotions.module";
import { BillingPlatformModule } from "./billing-platform/billing-platform.module";
import { ObservabilityModule } from "./observability/observability.module";
import { UsageModule } from "./usage/usage.module";
import { CohortsModule } from "./cohorts/cohorts.module";
import { GrowthModule } from "./growth/growth.module";
import { ProviderLinksModule } from "./growth/provider-links/provider-links.module";
import { ProviderMarketingModule } from "./growth/provider-marketing/provider-marketing.module";
import { PushModule } from "./push/push.module";
import { OperatingSettingsModule } from "./org-settings/operating-settings.module";
import { EnterpriseOrgModule } from "./enterprise-org/enterprise-org.module";
import { PassportConsentModule } from "./passport-consent/passport-consent.module";
import { PassportIdentityModule } from "./passport-identity/passport-identity.module";
import { PassportV2G2Module } from "./passport-v2-g2/passport-v2-g2.module";
import { PassportV2G3Module } from "./passport-v2-g3/passport-v2-g3.module";
import { PassportPortalModule } from "./passport-portal/passport-portal.module";
import { PatientCrmModule } from "./patient-crm/patient-crm.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ObservabilityModule,
    AuditModule,
    StorageModule,
    PrismaModule,
    AuthModule,
    PatientsModule,
    PatientIdentityModule,
    PatientOnboardingModule,
    AgencyRequestsModule,
    ClinicsModule,
    DashboardModule,
    CommandCenterModule,
    HealthModule,
    EncountersModule,
    ExpensesModule,
    SupplierPayablesModule,
    RevenueModule,
    RevenueShareModule,
    HrModule,
    AppointmentsModule,
    OperationsModule,
    InvoicesModule,
    AdminModule,
    ReportsModule,
    UsersModule,
    UserNavTabsModule,
    UserMoneyVisibilityModule,
    UserClinicPrivilegeGrantsModule,
    SupportModule,
    IntegrationsModule,
    AssistantModule,
    ClinicalModule,
    HealthTwinModule,
    RxShareModule,
    CarePathwayModule,
    FhirModule,
    ProviderHostModule,
    CommsHubModule,
    LabOrdersModule,
    RadiologyReferralsModule,
    DevInboxModule,
    SchedulingModule,
    FrontDeskModule,
    ReceptionistModule,
    WorkflowAutomationModule,
    OpsDepthModule,
    EnterpriseMpiModule,
    EnterpriseInteropModule,
    BillingModule,
    ComplianceModule,
    ExportsModule,
    MessagingModule,
    ClinicAiModule,
    MarketsModule,
    FeatureFlagsModule,
    ScopeOfPracticeModule,
    FieldVisitModule,
    HomeVisitsModule,
    TelehealthModule,
    OperatingSettingsModule,
    EnterpriseOrgModule,
    PassportPortalModule,
    PassportIdentityModule,
    PassportV2G2Module,
    PassportConsentModule,
    PassportV2G3Module,
    PatientCrmModule,
    NurseModule,
    DocumentCaptureModule,
    ProvidersModule,
    PlansModule,
    EntitlementsModule,
    SignupModule,
    OnboardingModule,
    SalesRepsModule,
    BusinessGrowthModule,
    FreeForeverModule,
    MigrationHubModule,
    LegalModule,
    KiorlyModule,
    MarketplaceModule,
    DirectSiteModule,
    ClinicianVerificationModule,
    CreditsModule,
    PromotionsModule,
    BillingPlatformModule,
    UsageModule,
    CohortsModule,
    GrowthModule,
    ProviderLinksModule,
    ProviderMarketingModule,
    PushModule,
    MobilePushModule,
    MobileModule,
  ],
  // Both run after every guard (so JwtAuthGuard has populated req.user). Privileged MFA is checked
  // first: a privileged principal past grace without MFA gets 401 before the workspace-gate lookup.
  providers: [
    { provide: APP_INTERCEPTOR, useClass: PrivilegedMfaInterceptor },
    { provide: APP_INTERCEPTOR, useClass: WorkspaceGateInterceptor },
  ],
})
export class AppModule {}
