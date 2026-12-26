import { lazy, type ComponentType } from "react";

function lazyNamed<P extends Record<string, ComponentType>, K extends keyof P>(
  factory: () => Promise<P>,
  exportName: K,
) {
  return lazy(() => factory().then((mod) => ({ default: mod[exportName] })));
}

export const MarketplaceListingProfilePage = lazyNamed(
  () => import("@/features/clinics/marketplace-listing-profile-page"),
  "MarketplaceListingProfilePage",
);
export const KiorlyPage = lazyNamed(() => import("@/features/kiorly/kiorly-page"), "MarketplacePage");
export const GrowthPage = lazyNamed(() => import("@/features/growth/growth-page"), "GrowthPage");
export const PlatformSubscriptionsTab = lazyNamed(() => import("@/features/plan-billing/PlatformSubscriptionsTab"), "PlatformSubscriptionsTab");
export const KiorlyCommissionsPage = lazyNamed(() => import("@/features/admin/kiorly-commissions-page"), "MarketplaceCommissionsPage");
export const CreditWalletPage = lazyNamed(() => import("@/features/credits/CreditWalletPage"), "CreditWalletPage");
export const PayPage = lazyNamed(() => import("@/features/pay/PayPage"), "PayPage");
export const ProviderPayRecoveryPage = lazyNamed(() => import("@/features/pay-recovery/ProviderPayRecoveryRouteEntry"), "ProviderPayRecoveryRouteEntry");
export const UpgradePlanPage = lazyNamed(() => import("@/features/plan-billing/UpgradePlanPage"), "UpgradePlanPage");
export const PromotionsPage = lazyNamed(() => import("@/features/promotions/PromotionsPage"), "PromotionsPage");
export const KiorlyConnectPage = lazyNamed(() => import("@/features/kiorly/kiorly-connect-page"), "MarketplaceConnectPage");
export const DashboardPage = lazyNamed(() => import("@/features/dashboard/dashboard-page"), "DashboardPage");
export const PatientsPage = lazyNamed(() => import("@/features/patients/patients-page"), "PatientsPage");
export const DuplicatePatientsPage = lazyNamed(
  () => import("@/features/patients/duplicate-patients-page"),
  "DuplicatePatientsPage",
);
export const RegistrationRequestsPage = lazyNamed(
  () => import("@/features/patients/registration-requests-page"),
  "RegistrationRequestsPage",
);
export const EmergencyReconciliationPage = lazyNamed(
  () => import("@/features/patients/onboarding/emergency-reconciliation-page"),
  "EmergencyReconciliationPage",
);
export const OnboardingAnalyticsPage = lazyNamed(
  () => import("@/features/patients/onboarding/onboarding-analytics-page"),
  "OnboardingAnalyticsPage",
);
export const PatientDetailPage = lazyNamed(
  () => import("@/features/patients/patient-detail-page"),
  "PatientDetailPage",
);
export const EncountersListPage = lazyNamed(
  () => import("@/features/encounters/encounters-list-page"),
  "EncountersListPage",
);
export const EncounterDetailPage = lazyNamed(
  () => import("@/features/encounters/encounter-detail-page"),
  "EncounterDetailPage",
);
export const AppointmentsPage = lazyNamed(
  () => import("@/features/appointments/appointments-page"),
  "AppointmentsPage",
);
export const AppointmentDetailPage = lazyNamed(
  () => import("@/features/appointments/appointment-detail-page"),
  "AppointmentDetailPage",
);
export const FrontDeskBoardPage = lazyNamed(
  () => import("@/features/front-desk/front-desk-board-page"),
  "FrontDeskBoardPage",
);
export const CashDrawerPage = lazyNamed(() => import("@/features/front-desk/cash-drawer-page"), "CashDrawerPage");
export const InstallmentsPage = lazyNamed(() => import("@/features/front-desk/installments-page"), "InstallmentsPage");
export const ClaimsWorkspacePage = lazyNamed(
  () => import("@/features/front-desk/claims-workspace-page"),
  "ClaimsWorkspacePage",
);
export const AiReceptionistInboxPage = lazyNamed(
  () => import("@/features/messaging/ai-receptionist-inbox-page"),
  "AiReceptionistInboxPage",
);
export const Rp04FinanceReportsPage = lazyNamed(
  () => import("@/features/reports/rp04-finance-reports-page"),
  "Rp04FinanceReportsPage",
);
export const AgencyRequestsPage = lazyNamed(
  () => import("@/features/agency-requests/agency-requests-page"),
  "AgencyRequestsPage",
);
export const WaitingRoomPage = lazyNamed(
  () => import("@/features/front-desk/waiting-room-page"),
  "WaitingRoomPage",
);
export const OperationsPage = lazyNamed(() => import("@/features/operations/operations-page"), "OperationsPage");
export const ClinicsPage = lazyNamed(() => import("@/features/clinics/clinics-page"), "ClinicsPage");
export const ClinicDetailPage = lazyNamed(() => import("@/features/clinics/clinic-detail-page"), "ClinicDetailPage");
export const ExpensesPage = lazyNamed(() => import("@/features/expenses/expenses-page"), "ExpensesPage");
export const HrPage = lazyNamed(() => import("@/features/hr/hr-page"), "HrPage");
export const EmployeeDetailPage = lazyNamed(
  () => import("@/features/hr/employee-detail-page"),
  "EmployeeDetailPage",
);
export const EmployeeProfilePage = lazyNamed(
  () => import("@/features/hr/employee-profile-page"),
  "EmployeeProfilePage",
);
export const ReportsPage = lazyNamed(() => import("@/features/reports/reports-page"), "ReportsPage");
export const DataPrivacyPage = lazyNamed(
  () => import("@/features/privacy/data-privacy-page"),
  "DataPrivacyPage",
);
export const CustomerSupportPage = lazyNamed(
  () => import("@/features/support/customer-support-page"),
  "CustomerSupportPage",
);
export const AdminPage = lazyNamed(() => import("@/features/admin/admin-page"), "AdminPage");
export const GuideBookPage = lazyNamed(() => import("@/features/guide/guide-book-page"), "GuideBookPage");
export const HelpCentrePage = lazyNamed(() => import("@/features/help/help-centre-page"), "HelpCentrePage");
export const PlatformOverviewPage = lazyNamed(
  () => import("@/features/platform/platform-overview-page"),
  "PlatformOverviewPage",
);
export const PlatformMarketsTab = lazyNamed(
  () => import("@/features/platform/platform-markets-tab"),
  "PlatformMarketsTab",
);
export const PlatformOrganizationsTab = lazyNamed(
  () => import("@/features/platform/platform-organizations-tab"),
  "PlatformOrganizationsTab",
);
export const PlatformTenantConsolePage = lazyNamed(
  () => import("@/features/platform/platform-tenant-console-page"),
  "PlatformTenantConsolePage",
);
export const PlatformUsersTab = lazyNamed(
  () => import("@/features/platform/platform-users-tab"),
  "PlatformUsersTab",
);
export const PlatformClinicsTab = lazyNamed(
  () => import("@/features/platform/platform-clinics-tab"),
  "PlatformClinicsTab",
);
export const PlatformInsightsTab = lazyNamed(
  () => import("@/features/platform/platform-insights-tab"),
  "PlatformInsightsTab",
);
export const PlatformDrugDatasetsTab = lazyNamed(
  () => import("@/features/platform/platform-drug-datasets-tab"),
  "PlatformDrugDatasetsTab",
);
export const PlatformPlansTab = lazyNamed(
  () => import("@/features/platform/platform-plans-tab"),
  "PlatformPlansTab",
);
export const PlatformVerificationsTab = lazyNamed(
  () => import("@/features/platform/platform-verifications-tab"),
  "PlatformVerificationsTab",
);

export const PlatformCommissionDisputesTab = lazyNamed(
  () => import("@/features/platform/platform-commission-disputes-tab"),
  "PlatformCommissionDisputesTab",
);
export const ClinicianVerificationPage = lazyNamed(
  () => import("@/features/clinicians/clinician-verification-page"),
  "ClinicianVerificationPage",
);
export const PlatformKiorlyRatesTab = lazyNamed(
  () => import("@/features/platform/platform-kiorly-rates-tab"),
  "PlatformMarketplaceRatesTab",
);
export const TodayRoutePage = lazyNamed(() => import("@/features/home-visits/today-route-page"), "TodayRoutePage");

export const CarePlansPage = lazyNamed(() => import("@/features/nurse/care-plans-page"), "CarePlansPage");
export const SessionPlansPage = lazyNamed(() => import("@/features/visit-plans/session-plans-page"), "SessionPlansPage");
export const CarePlanDetailPage = lazyNamed(() => import("@/features/nurse/care-plan-detail-page"), "CarePlanDetailPage");
export const VisitRecordPage = lazyNamed(() => import("@/features/nurse/visit-record-page"), "VisitRecordPage");
export const MarPage = lazyNamed(() => import("@/features/nurse/mar-page"), "MarPage");
export const MarIndexPage = lazyNamed(() => import("@/features/nurse/mar-page"), "MarIndexPage");
export const NurseServicesPage = lazyNamed(() => import("@/features/nurse/services-page"), "ServicesPage");
export const NurseOperationsPage = lazyNamed(() => import("@/features/nurse/operations-page"), "OperationsPage");
export const NurseDispatchPage = lazyNamed(() => import("@/features/nurse/dispatch-page"), "DispatchPage");
export const NurseShiftsPage = lazyNamed(() => import("@/features/nurse/dispatch-page"), "ShiftsPage");
export const NurseSafetyPage = lazyNamed(() => import("@/features/nurse/safety-page"), "SafetyPage");
export const NurseInboxPage = lazyNamed(() => import("@/features/nurse/requests-inbox-page"), "RequestsInboxPage");
export const NurseFamilyPage = lazyNamed(() => import("@/features/nurse/family-reports-pages"), "FamilyPage");
export const NurseReportsPage = lazyNamed(() => import("@/features/nurse/family-reports-pages"), "NurseReportsPage");
export const FamilySummaryPage = lazyNamed(() => import("@/features/nurse/family-reports-pages"), "FamilySummaryPage");
export const NurseOnboardingPage = lazyNamed(() => import("@/features/nurse/onboarding-page"), "NurseOnboardingPage");
export const NurseLabOrdersPage = lazyNamed(() => import("@/features/nurse/lab-page"), "LabOrdersPage");
export const NurseLabOrderDetailPage = lazyNamed(() => import("@/features/nurse/lab-page"), "LabOrderDetailPage");
// Wave 2 world-class Nurse and Physio rows
export const NurseIncidentsPage = lazyNamed(() => import("@/features/nurse/incidents-page"), "NurseIncidentsPage");
export const NurseWoundsPage = lazyNamed(() => import("@/features/nurse/wounds-page"), "NurseWoundsPage");
export const ShiftOffersPage = lazyNamed(() => import("@/features/nurse/shift-offers-page"), "ShiftOffersPage");
export const ChecklistTemplatesPage = lazyNamed(() => import("@/features/nurse/shift-offers-page"), "ChecklistTemplatesPage");
export const PhysioWorkspacePage = lazyNamed(() => import("@/features/physio/physio-workspace-page"), "PhysioWorkspacePage");
export const ExerciseLibraryPage = lazyNamed(() => import("@/features/physio/physio-pages"), "ExerciseLibraryPage");
export const GroupClassesPage = lazyNamed(() => import("@/features/physio/physio-pages"), "GroupClassesPage");
// FC-WC shared rows opened to every clinic (S08 quality, S12 licence expiry, S19 data requests)
export const QualityPage = lazyNamed(() => import("@/features/quality/quality-pages"), "QualityPage");
export const CredentialAlertsPage = lazyNamed(() => import("@/features/quality/quality-pages"), "CredentialAlertsPage");
export const DataRequestsPage = lazyNamed(() => import("@/features/quality/quality-pages"), "DataRequestsPage");
export const InsurancePage = lazyNamed(() => import("@/features/quality/quality-pages"), "InsurancePage");
export const FormsPage = lazyNamed(() => import("@/features/quality/forms-pages"), "FormsPage");
export const FormFillPage = lazyNamed(() => import("@/features/quality/forms-pages"), "FormFillPage");
export const PublicFormPage = lazyNamed(() => import("@/features/quality/forms-pages"), "PublicFormPage");
export const OperatingSettingsPage = lazyNamed(() => import("@/features/settings/operating-settings-page"), "OperatingSettingsPage");
export const EnterpriseOrgPage = lazyNamed(() => import("@/features/enterprise-org/enterprise-org-page"), "EnterpriseOrgPage");
export const BranchHoursPage = lazyNamed(() => import("@/features/quality/branch-hours-page"), "BranchHoursPage");
export const InsuranceV2Page = lazyNamed(() => import("@/features/quality/insurance-v2-page"), "InsuranceV2Page");
export const RetentionPage = lazyNamed(() => import("@/features/quality/retention-page"), "RetentionPage");
export const DischargeLetterPage = lazyNamed(() => import("@/features/physio/physio-pages"), "DischargeLetterPage");
export const PublicOutcomePage = lazyNamed(() => import("@/features/physio/physio-public-pages"), "PublicOutcomePage");
export const PublicHepPage = lazyNamed(() => import("@/features/physio/physio-public-pages"), "PublicHepPage");

export const LabOrdersPage = lazyNamed(() => import("@/features/lab-orders/lab-orders-page"), "LabOrdersPage");
export const LabPolicyPage = lazyNamed(() => import("@/features/lab-orders/lab-policy-page"), "LabPolicyPage");
export const LabOrderDetailPage = lazyNamed(() => import("@/features/lab-orders/lab-order-detail-page"), "LabOrderDetailPage");
export const CommandCenterPage = lazyNamed(() => import("@/features/command-center/command-center-page"), "CommandCenterPage");
export const OpsDepthPage = lazyNamed(() => import("@/features/ops-depth/ops-depth-page"), "OpsDepthPage");
