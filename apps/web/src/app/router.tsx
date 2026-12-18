import { lazy, Suspense, type LazyExoticComponent, type ComponentType } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppShell } from "@/app/layouts/app-shell";
import { ProtectedRoute } from "@/app/layouts/protected-route";
import { RouteLoadingFallback } from "@/components/route-loading-fallback";
import { LoginPage } from "@/features/auth/login-page";
import { ClinicalTemplatesRedirect } from "@/features/clinical/clinical-templates-redirect";
import { EncounterDetailNavGate } from "@/components/encounter-detail-nav-gate";
import { NavGate } from "@/components/nav-gate";
import { NurseHomeGate } from "@/features/nurse/nurse-home-gate";
import { PlatformLayout } from "@/features/platform/platform-layout";
import { MfaEnrollmentPage } from "@/features/auth/mfa-enrollment-page";
import { ProfileGate } from "@/features/profile/profile-gate";
import { DoctorRevenueGate } from "@/features/revenue/doctor-revenue-gate";
import { RevenueGate } from "@/features/revenue/revenue-gate";
import {
  AdminPage,
  AppointmentDetailPage,
  AppointmentsPage,
  ClinicDetailPage,
  ClinicsPage,
  CustomerSupportPage,
  DashboardPage,
  EmployeeDetailPage,
  EmployeeProfilePage,
  EncounterDetailPage,
  EncountersListPage,
  LabOrdersPage,
  LabOrderDetailPage,
  LabPolicyPage,
  CommandCenterPage,
  OpsDepthPage,
  ExpensesPage,
  CashDrawerPage,
  AiReceptionistInboxPage,
  ClaimsWorkspacePage,
  InstallmentsPage,
  FrontDeskBoardPage,
  GuideBookPage,
  HelpCentrePage,
  HrPage,
  OperationsPage,
  PatientDetailPage,
  DuplicatePatientsPage,
  RegistrationRequestsPage,
  EmergencyReconciliationPage,
  OnboardingAnalyticsPage,
  PatientsPage,
  PlatformClinicsTab,
  PlatformDrugDatasetsTab,
  PlatformPlansTab,
  PlatformKiorexRatesTab,
  PlatformVerificationsTab,
  PlatformCommissionDisputesTab,
  ClinicianVerificationPage,
  PlatformInsightsTab,
  PlatformMarketsTab,
  PlatformOrganizationsTab,
  PlatformTenantConsolePage,
  MarketplaceListingProfilePage,
  KiorexPage,
  KiorexConnectPage,
  GrowthPage,
  CreditWalletPage,
  PayPage,
  KiorexCommissionsPage,
  PlatformSubscriptionsTab,
  UpgradePlanPage,
  PromotionsPage,
  PlatformOverviewPage,
  PlatformUsersTab,
  ReportsPage,
  Rp04FinanceReportsPage,
  DataPrivacyPage,
  WaitingRoomPage,
  AgencyRequestsPage,
  TodayRoutePage,
  CarePlansPage,
  SessionPlansPage,
  CarePlanDetailPage,
  VisitRecordPage,
  MarPage,
  MarIndexPage,
  NurseServicesPage,
  NurseDispatchPage,
  NurseOperationsPage,
  NurseShiftsPage,
  NurseSafetyPage,
  NurseInboxPage,
  NurseFamilyPage,
  NurseReportsPage,
  FamilySummaryPage,
  NurseOnboardingPage,
  NurseLabOrdersPage,
  NurseLabOrderDetailPage,
  NurseIncidentsPage,
  NurseWoundsPage,
  ShiftOffersPage,
  ChecklistTemplatesPage,
  PhysioWorkspacePage,
  ExerciseLibraryPage,
  GroupClassesPage,
  QualityPage,
  CredentialAlertsPage,
  DataRequestsPage,
  InsurancePage,
  FormsPage,
  FormFillPage,
  PublicFormPage,
  BranchHoursPage,
  OperatingSettingsPage,
  EnterpriseOrgPage,
  InsuranceV2Page,
  RetentionPage,
  DischargeLetterPage,
  PublicOutcomePage,
  PublicHepPage,
} from "@/lib/lazy-pages";

// Rarely used and public pages load on demand, so the sign-in screen and the app shell download less up front (UX pass, 3 Dec 2026).
const MarketplaceCallbackPage = lazy(() => import("@/features/auth/kiorly-passport").then((m) => ({ default: m.KiorexCallbackPage })));
const SignupPage = lazy(() => import("@/features/signup/signup-page").then((m) => ({ default: m.SignupPage })));
const MarketingHomePage = lazy(() => import("@/features/marketing/marketing-home-page").then((m) => ({ default: m.MarketingHomePage })));
const LegalDocumentPage = lazy(() => import("@/features/legal/legal-document-page").then((m) => ({ default: m.LegalDocumentPage })));
const ForgotPasswordPage = lazy(() => import("@/features/auth/forgot-password-page").then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import("@/features/auth/reset-password-page").then((m) => ({ default: m.ResetPasswordPage })));
const ImportWizardPage = lazy(() => import("@/features/onboarding/import-wizard-page").then((m) => ({ default: m.ImportWizardPage })));
const TeamPage = lazy(() => import("@/features/admin/team-page").then((m) => ({ default: m.TeamPage })));
const AcceptInvitationPage = lazy(() => import("@/features/auth/accept-invitation-page").then((m) => ({ default: m.AcceptInvitationPage })));
const RepConsolePage = lazy(() => import("@/features/rep/rep-console-page").then((m) => ({ default: m.RepConsolePage })));
const KiorlySwitchLandingPage = lazy(() =>
  import("@/features/business-growth/kiorly-switch-landing-page").then((m) => ({ default: m.KiorlySwitchLandingPage })),
);
const SalesCrmPage = lazy(() =>
  import("@/features/business-growth/sales-crm-page").then((m) => ({ default: m.SalesCrmPage })),
);
const PartnerPortalPage = lazy(() =>
  import("@/features/business-growth/partner-portal-page").then((m) => ({ default: m.PartnerPortalPage })),
);
const CustomerSuccessConsolePage = lazy(() =>
  import("@/features/business-growth/customer-success-console-page").then((m) => ({
    default: m.CustomerSuccessConsolePage,
  })),
);
const MigrationWizardPage = lazy(() =>
  import("@/features/migration-hub/migration-wizard-page").then((m) => ({ default: m.MigrationWizardPage })),
);
const MigrationOpsConsolePage = lazy(() =>
  import("@/features/migration-hub/migration-ops-console-page").then((m) => ({ default: m.MigrationOpsConsolePage })),
);
const OnboardingPage = lazy(() => import("@/features/onboarding/onboarding-page").then((m) => ({ default: m.OnboardingPage })));
const AvailabilitySetupPage = lazy(() => import("@/features/onboarding/availability-setup-page").then((m) => ({ default: m.AvailabilitySetupPage })));
const OfflineTodayPage = lazy(() => import("@/features/pwa/offline-today-page").then((m) => ({ default: m.OfflineTodayPage })));
const PatientJoinPage = lazy(() => import("@/features/telehealth/patient-join-page").then((m) => ({ default: m.PatientJoinPage })));
const TelehealthCallPage = lazy(() => import("@/features/telehealth/telehealth-call-page").then((m) => ({ default: m.TelehealthCallPage })));
const AppointmentReschedulePage = lazy(() => import("@/features/appointments/appointment-reschedule-page").then((m) => ({ default: m.AppointmentReschedulePage })));
const DepositPayPage = lazy(() => import("@/features/appointments/deposit-pay-page").then((m) => ({ default: m.DepositPayPage })));
const PayLinkPublicPage = lazy(() => import("@/features/pay/PayLinkPublicPage").then((m) => ({ default: m.PayLinkPublicPage })));
const PublicBookingPage = lazy(() => import("@/features/kiorly/public-booking-page").then((m) => ({ default: m.PublicBookingPage })));
const Patient360Page = lazy(() => import("@/features/passport-v2/patient-360-page").then((m) => ({ default: m.Patient360Page })));
const PortalPreviewPage = lazy(() => import("@/features/passport-portal/portal-preview-page").then((m) => ({ default: m.PortalPreviewPage })));
const PassportPortalPage = lazy(() => import("@/features/passport-portal/passport-portal-page").then((m) => ({ default: m.PassportPortalPage })));
const PublicRegistrationPage = lazy(() => import("@/features/patients/public-registration-page").then((m) => ({ default: m.PublicRegistrationPage })));
const KioskPage = lazy(() => import("@/features/kiosk/kiosk-page").then((m) => ({ default: m.KioskPage })));
const PublicShortLinkPage = lazy(() => import("@/features/growth/public-short-link").then((m) => ({ default: m.PublicShortLinkPage })));
const PublicRxVerifyPage = lazy(() => import("@/features/prescriptions/public-rx-verify-page").then((m) => ({ default: m.PublicRxVerifyPage })));
const PublicLabOrderVerifyPage = lazy(() => import("@/features/lab-orders/public-lab-order-verify-page").then((m) => ({ default: m.PublicLabOrderVerifyPage })));
const DevInboxPage = lazy(() => import("@/features/dev/dev-inbox-page").then((m) => ({ default: m.DevInboxPage })));
const PublicPrearrivalPage = lazy(() => import("@/features/front-desk/public-prearrival-page").then((m) => ({ default: m.PublicPrearrivalPage })));

// Health Twin 3D (shared engine E51). Off unless the AWS build has the private engine package (see vite.config.ts).
const HealthTwinPage =
  import.meta.env.VITE_HEALTH_TWIN === "1" ? lazy(() => import("virtual:health-twin-page").then((m) => ({ default: m.HealthTwinPage }))) : null;

function defer(Page: LazyExoticComponent<ComponentType>) {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Page />
    </Suspense>
  );
}

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/mfa-setup", element: <ProtectedRoute><MfaEnrollmentPage /></ProtectedRoute> },
  { path: "/auth/kiorex/callback", element: <Suspense fallback={<RouteLoadingFallback />}><MarketplaceCallbackPage /></Suspense> },
  { path: "/signup", element: <Suspense fallback={<RouteLoadingFallback />}><SignupPage /></Suspense> },
  { path: "/marketing", element: <Suspense fallback={<RouteLoadingFallback />}><MarketingHomePage /></Suspense> },
  { path: "/pricing", element: <Suspense fallback={<RouteLoadingFallback />}><MarketingHomePage /></Suspense> },
  { path: "/switch", element: <Suspense fallback={<RouteLoadingFallback />}><KiorlySwitchLandingPage /></Suspense> },
  { path: "/migration", element: <Suspense fallback={<RouteLoadingFallback />}><MigrationWizardPage /></Suspense> },
  { path: "/switch/migrate", element: <Suspense fallback={<RouteLoadingFallback />}><MigrationWizardPage /></Suspense> },
  { path: "/legal/:docId", element: <Suspense fallback={<RouteLoadingFallback />}><LegalDocumentPage /></Suspense> },
  { path: "/r/:token", element: <Suspense fallback={<RouteLoadingFallback />}><AppointmentReschedulePage /></Suspense> },
  // ADR-039 — public patient video-visit page (token link, works in a mobile WebView).
  { path: "/v/:token", element: <Suspense fallback={<RouteLoadingFallback />}><PatientJoinPage /></Suspense> },
  { path: "/pay/l/:token", element: <Suspense fallback={<RouteLoadingFallback />}><PayLinkPublicPage /></Suspense> },
  { path: "/pay/:token", element: <Suspense fallback={<RouteLoadingFallback />}><DepositPayPage /></Suspense> },
  { path: "/b/:slug", element: <Suspense fallback={<RouteLoadingFallback />}><PublicBookingPage /></Suspense> },
  { path: "/p/:slug", element: <Suspense fallback={<RouteLoadingFallback />}><PassportPortalPage /></Suspense> },
  { path: "/register/:token", element: <Suspense fallback={<RouteLoadingFallback />}><PublicRegistrationPage /></Suspense> },
  // Patient onboarding phase 1: self-service kiosk (public; the tablet's session secret rides in the URL fragment).
  { path: "/kiosk", element: <Suspense fallback={<RouteLoadingFallback />}><KioskPage /></Suspense> },
  { path: "/q/:code", element: <Suspense fallback={<RouteLoadingFallback />}><PublicShortLinkPage /></Suspense> },
  { path: "/rx/:token", element: <Suspense fallback={<RouteLoadingFallback />}><PublicRxVerifyPage /></Suspense> },
  { path: "/lab-order/:token", element: <Suspense fallback={<RouteLoadingFallback />}><PublicLabOrderVerifyPage /></Suspense> },
  // KNFAM01 — public family summary (token-gated, clinically minimal).
  { path: "/f/:token", element: defer(FamilySummaryPage) },
  // Wave 2 physio patient pages (token links; no sign-in, no patient data shown)
  { path: "/outcome/:token", element: defer(PublicOutcomePage) },
  { path: "/hep/:token", element: defer(PublicHepPage) },
  // FC-WC S03 patient form link (one use, no sign-in, no patient data shown)
  { path: "/form/:token", element: defer(PublicFormPage) },
  { path: "/check-in/:token", element: defer(PublicPrearrivalPage) },
  // Mock-provider dev inbox (development tool; the API answers 404 in production unless DEV_INBOX_ENABLED=1).
  { path: "/dev/inbox", element: <Suspense fallback={<RouteLoadingFallback />}><DevInboxPage /></Suspense> },
  { path: "/invite/:token", element: <Suspense fallback={<RouteLoadingFallback />}><AcceptInvitationPage /></Suspense> },
  { path: "/forgot-password", element: <Suspense fallback={<RouteLoadingFallback />}><ForgotPasswordPage /></Suspense> },
  { path: "/reset-password", element: <Suspense fallback={<RouteLoadingFallback />}><ResetPasswordPage /></Suspense> },
  // ADR-039 — clinician call page (full-viewport, authenticated).
  {
    path: "/telehealth/:sessionId",
    element: (
      <ProtectedRoute>
        <NavGate tab="appointments">
          <Suspense fallback={<RouteLoadingFallback />}><TelehealthCallPage /></Suspense>
        </NavGate>
      </ProtectedRoute>
    ),
  },
  {
    path: "/rep",
    element: (
      <ProtectedRoute>
        <Suspense fallback={<RouteLoadingFallback />}><RepConsolePage /></Suspense>
      </ProtectedRoute>
    ),
  },
  {
    path: "/rep/crm",
    element: (
      <ProtectedRoute>
        <Suspense fallback={<RouteLoadingFallback />}><SalesCrmPage /></Suspense>
      </ProtectedRoute>
    ),
  },
  {
    path: "/rep/partners",
    element: (
      <ProtectedRoute>
        <Suspense fallback={<RouteLoadingFallback />}><PartnerPortalPage /></Suspense>
      </ProtectedRoute>
    ),
  },
  {
    path: "/rep/cs",
    element: (
      <ProtectedRoute>
        <Suspense fallback={<RouteLoadingFallback />}><CustomerSuccessConsolePage /></Suspense>
      </ProtectedRoute>
    ),
  },
  {
    path: "/rep/migration-ops",
    element: (
      <ProtectedRoute>
        <Suspense fallback={<RouteLoadingFallback />}><MigrationOpsConsolePage /></Suspense>
      </ProtectedRoute>
    ),
  },
  {
    path: "/",
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <NurseHomeGate><NavGate tab="dashboard">{defer(DashboardPage)}</NavGate></NurseHomeGate> },
      { path: "onboarding", element: <Suspense fallback={<RouteLoadingFallback />}><OnboardingPage /></Suspense> },
      { path: "onboarding/import", element: <Suspense fallback={<RouteLoadingFallback />}><ImportWizardPage /></Suspense> },
      { path: "offline/today", element: <Suspense fallback={<RouteLoadingFallback />}><OfflineTodayPage /></Suspense> },
      { path: "team", element: <Suspense fallback={<RouteLoadingFallback />}><TeamPage /></Suspense> },
      { path: "patients", element: <NavGate tab="patients">{defer(PatientsPage)}</NavGate> },
      { path: "patients/emergency-reconciliation", element: <NavGate tab="patients">{defer(EmergencyReconciliationPage)}</NavGate> },
      { path: "patients/onboarding-analytics", element: <NavGate tab="patients">{defer(OnboardingAnalyticsPage)}</NavGate> },
      { path: "patients/registration-requests", element: <NavGate tab="patients">{defer(RegistrationRequestsPage)}</NavGate> },
      { path: "patients/duplicates", element: <NavGate tab="patients">{defer(DuplicatePatientsPage)}</NavGate> },
      { path: "passport-v2/patient360/:patientId", element: <NavGate tab="patients">{defer(Patient360Page)}</NavGate> },
      { path: "patients/:id", element: <NavGate tab="patients">{defer(PatientDetailPage)}</NavGate> },
      ...(HealthTwinPage ? [{ path: "patients/:id/health-twin", element: <NavGate tab="patients">{defer(HealthTwinPage)}</NavGate> }] : []),
      { path: "encounters", element: <NavGate tab="encounters">{defer(EncountersListPage)}</NavGate> },
      { path: "lab-orders", element: <NavGate tab="encounters">{defer(LabOrdersPage)}</NavGate> },
      { path: "command-center", element: <NavGate tab="reports">{defer(CommandCenterPage)}</NavGate> },
      { path: "ops-depth", element: <NavGate tab="reports">{defer(OpsDepthPage)}</NavGate> },
      { path: "lab-orders/policy", element: <NavGate tab="encounters">{defer(LabPolicyPage)}</NavGate> },
      { path: "lab-orders/:id", element: <NavGate tab="encounters">{defer(LabOrderDetailPage)}</NavGate> },
      {
        path: "encounters/:id",
        element: (
          <EncounterDetailNavGate>
            {defer(EncounterDetailPage)}
          </EncounterDetailNavGate>
        ),
      },
      {
        path: "clinical/templates",
        element: (
          <NavGate tab="clinics">
            <ClinicalTemplatesRedirect />
          </NavGate>
        ),
      },
      { path: "encounters/demo", element: <Navigate to="/encounters" replace /> },
      { path: "appointments", element: <NavGate tab="appointments">{defer(AppointmentsPage)}</NavGate> },
      { path: "appointments/session-plans", element: <NavGate tab="appointments">{defer(SessionPlansPage)}</NavGate> },
      { path: "appointments/:id", element: <NavGate tab="appointments">{defer(AppointmentDetailPage)}</NavGate> },
      { path: "front-desk/board", element: <NavGate tab="appointments">{defer(FrontDeskBoardPage)}</NavGate> },
      { path: "front-desk/cash-drawer", element: <NavGate tab="appointments">{defer(CashDrawerPage)}</NavGate> },
      { path: "front-desk/installments", element: <NavGate tab="appointments">{defer(InstallmentsPage)}</NavGate> },
      { path: "front-desk/claims", element: <NavGate tab="appointments">{defer(ClaimsWorkspacePage)}</NavGate> },
      {
        path: "messaging/ai-receptionist",
        element: <NavGate tab="appointments">{defer(AiReceptionistInboxPage)}</NavGate>,
      },
      { path: "front-desk/agency-requests", element: <NavGate tab="appointments">{defer(AgencyRequestsPage)}</NavGate> },
      { path: "front-desk/waiting-room", element: <NavGate tab="appointments">{defer(WaitingRoomPage)}</NavGate> },
      { path: "operations", element: <NavGate tab="operations">{defer(OperationsPage)}</NavGate> },
      { path: "clinics", element: <NavGate tab="clinics">{defer(ClinicsPage)}</NavGate> },
      { path: "clinics/:id", element: <NavGate tab="clinics" orTab="admin">{defer(ClinicDetailPage)}</NavGate> },
      {
        path: "clinics/:clinicId/kiorex-listings/:listingId/profile",
        element: <NavGate tab="clinics" orTab="admin">{defer(MarketplaceListingProfilePage)}</NavGate>,
      },
      { path: "kiorex", element: <NavGate tab="clinics" orTab="admin">{defer(KiorexPage)}</NavGate> },
      { path: "kiorex/connect", element: <NavGate tab="clinics" orTab="admin">{defer(KiorexConnectPage)}</NavGate> },
      { path: "kiorex/growth", element: <NavGate tab="clinics" orTab="admin">{defer(GrowthPage)}</NavGate> },
      // V4-P0-BRAND: dual-mount Kiorly path aliases (keep /kiorex* until clients migrate)
      { path: "kiorly", element: <NavGate tab="clinics" orTab="admin">{defer(KiorexPage)}</NavGate> },
      { path: "kiorly/connect", element: <NavGate tab="clinics" orTab="admin">{defer(KiorexConnectPage)}</NavGate> },
      { path: "kiorly/growth", element: <NavGate tab="clinics" orTab="admin">{defer(GrowthPage)}</NavGate> },
      { path: "plan", element: <NavGate tab="admin">{defer(UpgradePlanPage)}</NavGate> },
      { path: "kiorex-commissions", element: defer(KiorexCommissionsPage) },
      { path: "kiorly-commissions", element: defer(KiorexCommissionsPage) },
      { path: "pay", element: <NavGate tab="revenue" orTab="admin">{defer(PayPage)}</NavGate> },
      { path: "credit", element: <NavGate tab="admin">{defer(CreditWalletPage)}</NavGate> },
      { path: "promotions", element: <NavGate tab="admin">{defer(PromotionsPage)}</NavGate> },
      { path: "expenses", element: <NavGate tab="expenses">{defer(ExpensesPage)}</NavGate> },
      { path: "revenue", element: <RevenueGate /> },
      { path: "clinic-revenue", element: <Navigate to="/revenue" replace /> },
      { path: "doctor-revenue", element: <DoctorRevenueGate /> },
      { path: "profile", element: <ProfileGate /> },
      { path: "profile/availability", element: <Suspense fallback={<RouteLoadingFallback />}><AvailabilitySetupPage /></Suspense> },
      { path: "home-visits/today", element: <TodayRoutePage /> },
      // Kiorly Nurse edition screens (KNCP / KNREC / KNMAR / KNSVC / KNAG / HVSAF / KNFAM / KNRPT). The API enforces scope of practice and flags; nothing here gates safety.
      { path: "nurse/care-plans", element: defer(CarePlansPage) },
      { path: "nurse/care-plans/:id", element: defer(CarePlanDetailPage) },
      { path: "nurse/visits/:appointmentId", element: defer(VisitRecordPage) },
      { path: "nurse/mar", element: defer(MarIndexPage) },
      { path: "nurse/mar/:patientId", element: defer(MarPage) },
      { path: "nurse/services", element: defer(NurseServicesPage) },
      { path: "nurse/dispatch", element: defer(NurseDispatchPage) },
      { path: "nurse/operations", element: defer(NurseOperationsPage) },
      { path: "nurse/shifts", element: defer(NurseShiftsPage) },
      { path: "nurse/safety", element: defer(NurseSafetyPage) },
      { path: "nurse/inbox", element: defer(NurseInboxPage) },
      { path: "nurse/family", element: defer(NurseFamilyPage) },
      { path: "nurse/reports", element: defer(NurseReportsPage) },
      { path: "nurse/onboarding", element: defer(NurseOnboardingPage) },
      { path: "nurse/lab", element: defer(NurseLabOrdersPage) },
      { path: "nurse/lab/:orderId", element: defer(NurseLabOrderDetailPage) },
      { path: "nurse/incidents", element: defer(NurseIncidentsPage) },
      { path: "nurse/wounds", element: defer(NurseWoundsPage) },
      { path: "nurse/shift-offers", element: defer(ShiftOffersPage) },
      { path: "nurse/checklists", element: defer(ChecklistTemplatesPage) },
      { path: "nurse/patients/:patientId/wounds", element: defer(NurseWoundsPage) },
      { path: "physio", element: defer(PhysioWorkspacePage) },
      { path: "physio/exercises", element: defer(ExerciseLibraryPage) },
      { path: "physio/groups", element: defer(GroupClassesPage) },
      { path: "quality/feedback", element: defer(QualityPage) },
      { path: "quality/licences", element: defer(CredentialAlertsPage) },
      { path: "quality/data-requests", element: defer(DataRequestsPage) },
      { path: "quality/insurance", element: defer(InsurancePage) },
      { path: "quality/forms", element: defer(FormsPage) },
      { path: "quality/forms/:templateId/fill", element: defer(FormFillPage) },
      { path: "settings/opening-hours", element: defer(BranchHoursPage) },
      { path: "settings/page-preview", element: defer(PortalPreviewPage) },
      { path: "settings/operating", element: defer(OperatingSettingsPage) },
      { path: "organization/enterprise", element: defer(EnterpriseOrgPage) },
      { path: "quality/insurance-plans", element: defer(InsuranceV2Page) },
      { path: "quality/retention", element: defer(RetentionPage) },
      { path: "physio/plans/:planId/letter", element: defer(DischargeLetterPage) },
      { path: "privacy", element: defer(DataPrivacyPage) },
      { path: "profile/verification", element: <NavGate tab="profile">{defer(ClinicianVerificationPage)}</NavGate> },
      { path: "hr", element: <NavGate tab="hr">{defer(HrPage)}</NavGate> },
      { path: "hr/employees/:id", element: <NavGate tab="hr">{defer(EmployeeDetailPage)}</NavGate> },
      { path: "hr/employees/:id/profile", element: <NavGate tab="hr">{defer(EmployeeProfilePage)}</NavGate> },
      { path: "reports", element: <NavGate tab="reports">{defer(ReportsPage)}</NavGate> },
      {
        path: "reports/ar-aging",
        element: <NavGate tab="reports">{defer(Rp04FinanceReportsPage)}</NavGate>,
      },
      {
        path: "reports/branch-pl",
        element: <NavGate tab="reports">{defer(Rp04FinanceReportsPage)}</NavGate>,
      },
      {
        path: "customer-support",
        element: (
          <NavGate tab="customer_support">
            {defer(CustomerSupportPage)}
          </NavGate>
        ),
      },
      {
        path: "platform",
        element: <PlatformLayout />,
        children: [
          { index: true, element: defer(PlatformOverviewPage) },
          { path: "markets", element: defer(PlatformMarketsTab) },
          { path: "organizations", element: defer(PlatformOrganizationsTab) },
          { path: "organizations/:tenantId", element: defer(PlatformTenantConsolePage) },
          { path: "users", element: defer(PlatformUsersTab) },
          { path: "clinics", element: defer(PlatformClinicsTab) },
          { path: "insights", element: defer(PlatformInsightsTab) },
          { path: "drug-datasets", element: defer(PlatformDrugDatasetsTab) },
          { path: "plans", element: defer(PlatformPlansTab) },
          { path: "subscriptions", element: defer(PlatformSubscriptionsTab) },
          { path: "kiorex-rates", element: defer(PlatformKiorexRatesTab) },
          { path: "kiorly-rates", element: defer(PlatformKiorexRatesTab) },
          { path: "verifications", element: defer(PlatformVerificationsTab) },
          { path: "disputes", element: defer(PlatformCommissionDisputesTab) },
        ],
      },
      { path: "admin", element: <NavGate tab="admin">{defer(AdminPage)}</NavGate> },
      { path: "guide", element: defer(GuideBookPage) },
      { path: "help", element: defer(HelpCentrePage) },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);