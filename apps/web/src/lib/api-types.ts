/** API shapes not yet in OpenAPI codegen — keep aligned with Nest DTOs. */
import type { NoShowRiskView } from "./no-show-risk";

export type GenderCode = "M" | "F" | "OTHER" | "UNKNOWN";

export interface DiagnosisDto {
  id: string;
  icd10Code: string;
  descriptionEn: string;
  descriptionAr: string | null;
  isPrimary: boolean;
}

export interface EncounterMedicationDto {
  id: string;
  drugName: string;
  drugProductId?: string | null;
  safetyOverrideReason?: string | null;
  drugUnverified?: boolean;
  dosage: string | null;
  route: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string | null;
  /** eRx P1-7: as entered by the doctor; absent or null = not stated. */
  quantity?: number | null;
  quantityUnit?: string | null;
  refills?: number | null;
}

export interface EncounterDocumentDto {
  id: string;
  kind: "LAB" | "RADIOLOGY" | "PRESCRIPTION";
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface EncounterDetailDto {
  id: string;
  clinicId: string;
  clinicNameEn?: string | null;
  clinicNameAr?: string | null;
  patientId: string;
  patientMrn?: string | null;
  patientName?: string | null;
  clinicianId: string;
  status: string;
  visitType: string;
  chiefComplaint: string | null;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  vitalsJson: Record<string, unknown> | null;
  heartRate: number | null;
  spo2: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  temperature: number | null;
  weightKg: number | null;
  heightCm: number | null;
  noMedications: boolean;
  visitFeeAmount: number;
  visitFeeCurrency: string;
  visitBalanceDueAmount?: number | null;
  visitBalanceDueCurrency?: string | null;
  visitBalanceRevenueId?: string | null;
  financialsVisible?: boolean;
  appointmentId?: string | null;
  finalizedAt: string | null;
  clinicalTemplateId?: string | null;
  specialtyFormResponses?: Record<string, unknown> | null;
  followUpDueAt?: string | null;
  followUpWeeks?: number | null;
  followUpNote?: string | null;
  followUpStatus?: string;
  noteLockedAt?: string | null;
  signedAt?: string | null;
  amendReason?: string | null;
  amendedAt?: string | null;
  signedByName?: string | null;
  noteLocksAt?: string | null;
  amendments?: EncounterAmendmentDto[];
  diagnoses: DiagnosisDto[];
  medications: EncounterMedicationDto[];
  documents: EncounterDocumentDto[];
  createdAt: string;
  updatedAt: string;
}

export interface EncounterAmendmentDto {
  id: string;
  reason: string;
  amendedByName: string;
  amendedAt: string;
  wasLocked: boolean;
  resignedByName: string | null;
  resignedAt: string | null;
}

export interface ExpenseDto {
  id: string;
  clinicId: string;
  category: string;
  vendorName: string | null;
  amount: number;
  currency: string;
  incurredAt: string;
  status: string;
  hasProof: boolean;
  proofOriginalName: string | null;
}

export interface RevenueEntryDto {
  id: string;
  clinicId: string;
  clinicNameEn?: string | null;
  clinicNameAr?: string | null;
  category: string;
  description: string | null;
  grossAmount: number;
  taxAmount: number;
  netAmount: number;
  currency: string;
  postedAt: string;
  status: string;
}

export interface EmployeeEmploymentPeriodDto {
  id: string;
  startDate: string;
  endDate: string | null;
  separationReason: string | null;
}

export interface EmployeeDto {
  id: string;
  clinicId: string;
  clinicNameEn?: string | null;
  clinicNameAr?: string | null;
  hasIdDoc?: boolean;
  employeeNumber: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAr?: string | null;
  lastNameAr?: string | null;
  email: string | null;
  phone: string;
  jobTitle: string;
  employmentType: string;
  clinicalSpecialty?: string | null;
  commissionPercent?: number | null;
  hireDate: string;
  salaryBase: number;
  salaryCurrency?: string | null;
  salaryCurrencyEffective?: string;
  userId: string | null;
  linkedUserDisplayName?: string | null;
  linkedUserRole?: string | null;
  linkedUserClinicIds?: string[];
  hasUserAvatar?: boolean;
  recordStatus: "ACTIVE" | "INACTIVE";
  resignationDate: string | null;
  separationReason: string | null;
  createdAt?: string;
  deletedAt?: string | null;
  archived?: boolean;
  linkedUserCreatedAt?: string | null;
  linkedUserDeactivatedAt?: string | null;
  linkedUserDeletedAt?: string | null;
  employmentPeriods: EmployeeEmploymentPeriodDto[];
}

export interface AttendanceDto {
  id: string;
  employeeId: string;
  employeeNumber?: string | null;
  employeeFullName?: string | null;
  employeeFirstNameEn?: string | null;
  employeeLastNameEn?: string | null;
  employeeFirstNameAr?: string | null;
  employeeLastNameAr?: string | null;
  clinicNameEn?: string | null;
  workDate: string;
  clockIn: string | null;
  clockOut: string | null;
  status: string;
  notes: string | null;
}

export interface LeaveRequestDto {
  id: string;
  employeeId: string;
  type: string;
  startDate: string;
  endDate: string;
  status: string;
  reason: string | null;
}

export interface AppointmentDto {
  id: string;
  clinicId: string;
  clinicNameEn?: string | null;
  clinicNameAr?: string | null;
  patientId: string;
  /** False when the patient chart is provisional (first-visit quick book). */
  patientProfileComplete?: boolean;
  clinicianId: string;
  /** Employee first/last when linked, else user displayName */
  clinicianName?: string | null;
  clinicianFirstNameEn?: string | null;
  clinicianLastNameEn?: string | null;
  clinicianFirstNameAr?: string | null;
  clinicianLastNameAr?: string | null;
  startsAt: string;
  endsAt: string | null;
  feeAmount: number;
  scheduledCollectionMode?: "CASH_ON_VISIT" | "MONEY_TRANSFER" | null;
  scheduledTransferChannel?: string | null;
  status: string;
  notes: string | null;
  patientMrn?: string | null;
  patientName?: string | null;
  roomLabel?: string | null;
  queueStage?: string | null;
  preferredRoomLabel?: string | null;
  roomAssignedAt?: string | null;
  checkedInAt?: string | null;
  queueTicketNumber?: number | null;
  /** Draft encounter linked at check-in */
  openEncounterId?: string | null;
  visitBalanceDueAmount?: number | null;
  visitBalanceDueCurrency?: string | null;
  visitBalanceRevenueId?: string | null;
  financialsVisible?: boolean;
  whatsappConfirmedAt?: string | null;
  bookingSource?: string;
  /** ADR-039 */
  serviceLocation?: "IN_CLINIC" | "HOME" | "VIDEO";
  visitType?: "IN_PERSON" | "HOME" | "TELEHEALTH";
  telehealth?: { sessionId: string; status: string; mode: string; linkVersion: number; joinUrl?: string; opensAt: string; closesAt: string; needsStaffReview: boolean } | null;
  attributionJson?: Record<string, unknown> | null;
  isNewPatientAtBooking?: boolean | null;
  newPatientCheckedAt?: string | null;
  commissionChargeableAtBooking?: boolean;
  acquisitionOrigin?: "PROVIDER_LED" | "MARKETPLACE" | "UNATTRIBUTED" | null;
  cancelledBy?: string | null;
  cancellationReason?: string | null;
  /** FS-05 rule-based no-show risk (Pro+, upcoming bookings only) */
  noShowRisk?: NoShowRiskView | null;
  /** KX-07 / FS-04 deposit on this booking */
  deposit?: AppointmentDepositView | null;
}

export interface AppointmentDepositView {
  status: "PENDING" | "HELD" | "APPLIED" | "RELEASED" | "FORFEITED" | string;
  source: "CLINIC" | "KIORLY_PAY" | "PAYMENT_LINK" | string;
  amount: number;
  currency: string;
  /** FS-04: when an unpaid payment link runs out */
  linkExpiresAt?: string | null;
}

export interface OperationDto {
  id: string;
  clinicId: string;
  clinicNameEn?: string | null;
  clinicNameAr?: string | null;
  patientId: string;
  patientMrn?: string | null;
  patientName?: string | null;
  clinicianId: string;
  clinicianName?: string | null;
  clinicianFirstNameEn?: string | null;
  clinicianLastNameEn?: string | null;
  clinicianFirstNameAr?: string | null;
  clinicianLastNameAr?: string | null;
  operationDate: string;
  totalCost: number;
  downPayment: number;
  paidAmount: number;
  balanceDue: number;
  feeCurrency: string;
  /** Contract / تعاقد — allows zero total cost */
  isContract: boolean;
  /** How the patient found us (snapshot at booking) */
  acquisitionChannel?: string | null;
  comments: string | null;
  status: string;
  createdAt: string;
  financialsVisible?: boolean;
}

export interface OperationMedicationDto {
  id: string;
  drugName: string;
  dosage: string | null;
  route: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string | null;
}

export interface OperationDocumentDto {
  id: string;
  kind: string;
  description: string | null;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface OperationDetailDto extends OperationDto {
  noMedications: boolean;
  medications: OperationMedicationDto[];
  documents: OperationDocumentDto[];
}

export interface OperationSummaryDto {
  totalOperations: number;
  revenueByCurrency: { currency: string; paidTotal: number; contractTotal: number }[];
  byClinic: {
    clinicId: string;
    clinicNameEn: string;
    clinicNameAr: string;
    feeCurrency: string;
    operationCount: number;
    paidTotal: number;
    contractTotal: number;
  }[];
  operations: {
    id: string;
    operationDate: string;
    clinicId: string;
    clinicNameEn: string;
    clinicNameAr: string;
    patientLabel: string;
    paidAmount: number;
    totalCost: number;
    feeCurrency: string;
  }[];
}

export interface ClinicPhysicianDto {
  defaultExamRoomLabel?: string | null;
  userId: string;
  displayName: string;
  email: string | null;
  employeeId: string;
  jobTitle: string | null;
  firstNameEn?: string | null;
  lastNameEn?: string | null;
  firstNameAr?: string | null;
  lastNameAr?: string | null;
}

export interface HrSummaryDto {
  employeeCount: number;
  monthlyPayrollByCurrency: Array<{ currency: string; amount: number }>;
  pendingLeaveRequests: number;
}

export interface HrManageContextDto {
  clinicId: string | null;
  clinicNameEn: string | null;
  groupClinicIds: string[];
  assignableClinicIds: string[];
  provisionLogin: boolean;
  assignableRoles: string[] | null;
  clinicScopeRestricted: boolean;
}

export interface CreateEmployeeResultDto extends EmployeeDto {
  createdLoginEmail?: string;
  createdLoginPassword?: string;
  createdLoginRole?: string;
}

export interface ProfitLossDto {
  period: { from: string; to: string; start: string; end: string };
  revenue: number;
  expenses: number;
  netProfit: number;
}

export interface RevenueTotalsDto {
  /** null when the period has more than one currency: use byCurrency. */
  grossTotal: number | null;
  netTotal: number | null;
  byCurrency: Array<{ currency: string; grossTotal: number; netTotal: number }>;
}

export interface AdminOverviewDto {
  currentTenant: {
    id: string;
    name: string;
    baseCurrency: string;
    defaultVisitFee: number;
    defaultVisitFeeOverride: number | null;
    defaultVisitFeeUsesMarketDefault: boolean;
    defaultTaxRegistrationNumber: string | null;
    defaultTaxRegistrationNumberOverride: string | null;
    defaultTaxRegistrationNumberUsesMarketDefault: boolean;
    defaultInvoiceVatPercent: number;
    defaultInvoiceVatPercentOverride: number | null;
    defaultInvoiceVatPercentUsesMarketDefault: boolean;
    marketTaxDefaults: {
      defaultVisitFee: number;
      invoiceVatPercent: number;
      saasVatPercent: number;
    } | null;
    integrationFailureRetentionDays: number;
    operationAcquisitionRequired?: boolean;
    whatsAppRemindersEnabled?: boolean;
    appointmentReminderHoursBefore?: number;
  } | null;
  registeredTenants: number;
  featureFlags: Array<{
    key: string;
    description: string;
    globalEnabled: boolean;
    marketEnabled: boolean | null;
    tenantEnabled: boolean | null;
    effective: boolean;
  }>;
  recentAudit: Array<{ id: string; action: string; resource: string; resourceId: string | null; createdAt: string }>;
}

export interface TenantListItemDto {
  id: string;
  name: string;
  baseCurrency: string;
  defaultLocale: string;
  createdAt: string;
  counts: { users: number; clinics: number; patients: number };
}

export interface UserListItemDto {
  id: string;
  email: string;
  displayName: string;
  role: string;
  createdAt?: string;
  clinicIds?: string[];
  clinics?: { id: string; nameEn: string }[];
}

export type MarketTaxLabels = {
  taxAuthorityNameEn: string;
  taxAuthorityNameAr: string;
  taxRegistrationLabelEn: string;
  taxRegistrationLabelAr: string;
  licenseLabelEn: string;
  licenseLabelAr: string;
};

export interface ClinicDetailDto {
  id: string;
  parentClinicId: string | null;
  parentNameEn: string | null;
  parentNameAr: string | null;
  nameEn: string;
  nameAr: string;
  city: string;
  country: string;
  kind: "parent" | "branch" | "standalone";
  logoUrl: string | null;
  addressEn: string;
  addressAr: string;
  locationUrl: string;
  phone: string;
  email: string;
  licenseNumber: string;
  defaultLanguage: string;
  defaultCurrency: string;
  openingTime: string;
  closingTime: string;
  invoiceBackgroundColor: string;
  invoiceBackgroundHex: string;
  invoiceSections: string[];
  hasInvoiceLogo: boolean;
  taxRegistrationNumber: string | null;
  taxRegistrationNumberUsesMarketDefault?: boolean;
  marketTaxLabels: MarketTaxLabels;
  invoiceVatPercent: number;
  invoiceVatPercentUsesMarketDefault?: boolean;
  marketInvoiceVatPercent?: number;
  hasPrescriptionLogo: boolean;
  prescriptionHeaderDescriptionEn: string;
  prescriptionHeaderDescriptionAr: string;
  recordStatus: "ACTIVE" | "INACTIVE";
  disabledAt: string | null;
  createdAt: string;
  operatingPeriods: ClinicOperatingPeriodDto[];
  frontDeskRoomLabels: string[];
}

export interface ClinicOperatingPeriodDto {
  id: string;
  startDate: string;
  endDate: string | null;
}

export interface InvoiceLineDto {
  id: string;
  purpose: string;
  amountPaid: number;
  sortOrder: number;
}

export interface InvoiceDto {
  id: string;
  clinicId: string;
  patientId: string;
  encounterId: string | null;
  operationId: string | null;
  invoiceNumber: string;
  issueDate: string;
  currency: string;
  backgroundColor: string;
  sections: string[];
  patientName: string;
  patientMrn: string | null;
  clinicNameEn: string;
  clinicNameAr: string;
  clinicAddressEn: string;
  clinicAddressAr: string;
  clinicPhone: string;
  clinicEmail: string;
  clinicLicenseNumber: string;
  clinicTaxRegistrationNumber: string | null;
  clinicTaxRegistrationLabelEn?: string;
  clinicTaxRegistrationLabelAr?: string;
  clinicLicenseLabelEn?: string;
  clinicLicenseLabelAr?: string;
  vatPercent: number;
  subtotalExVat: number;
  vatAmount: number;
  totalAmount: number;
  lines: InvoiceLineDto[];
  createdAt: string;
}

export interface InvoiceListItemDto {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  currency: string;
  totalAmount: number;
  encounterId: string | null;
  operationId: string | null;
  createdAt: string;
}

export interface AdminAuditFieldChangeDto {
  field: string;
  before: unknown;
  after: unknown;
}

export interface AdminAuditLogItemDto {
  id: string;
  action: string;
  resource: string;
  resourceId: string | null;
  patientId: string | null;
  patientMrn: string | null;
  clinicId: string | null;
  clinicNameEn?: string | null;
  clinicNameAr?: string | null;
  createdAt: string;
  actorId?: string | null;
  actorDisplayName: string | null;
  actorEmail: string | null;
  actorRole?: string | null;
  /** SUCCESS, or DENIED when the API refused the action (403). */
  outcome?: "SUCCESS" | "DENIED" | "FAILED";
  /** Field-level changes from the masked metadata (clinical and secret values are hidden server-side). */
  changes?: AdminAuditFieldChangeDto[];
  client?: { userAgent: string | null; ipHash: string | null } | null;
  /** Masked metadata (secrets and clinical free text replaced server-side). */
  metadata: Record<string, unknown> | null;
}

export interface AdminAuditActorDto {
  id: string;
  displayName: string;
  email: string;
  role: string;
}

export interface IntegrationFailureResolutionDto {
  summary: string;
  actions: string[];
  severity: "info" | "warning" | "critical";
  likelyCause?: string;
}

export interface AdminIntegrationFailureItemDto {
  id: string;
  category: string;
  operationType: string;
  operationTypeLabel: string;
  operation: string;
  operationName: string;
  operationCode: string;
  reason: string;
  reasonDetail: string;
  fingerprint: string | null;
  workflowStatus: "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
  resolutionNote: string | null;
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  resolvedByDisplayName: string | null;
  httpMethod: string | null;
  httpPath: string | null;
  statusCode: number;
  errorCode: string | null;
  errorMessage: string;
  integrationClientId: string | null;
  integrationClientName: string | null;
  integrationClientKey: string | null;
  clinicId: string | null;
  clinicNameEn: string | null;
  clinicNameAr: string | null;
  correlationId: string | null;
  trace: Record<string, unknown>;
  requestContext: Record<string, unknown> | null;
  externalReference: string | null;
  patientId: string | null;
  patientMrn: string | null;
  canRetryWebhook: boolean;
  createdAt: string;
  resolution: IntegrationFailureResolutionDto;
}

export interface AdminIntegrationFailureSummaryDto {
  totalLast24h: number;
  failuresLastHour: number;
  openCount: number;
  byCategory: Array<{ category: string; count: number }>;
  retentionDays: number;
  spikeDetected: boolean;
  recentSpikeAlertAt: string | null;
  recentSpikeAuditAt: string | null;
}

export interface AdminIntegrationFailureGroupDto {
  fingerprint: string;
  count: number;
  openCount: number;
  lastSeenAt: string | null;
  latestFailureId: string;
  latest: AdminIntegrationFailureItemDto;
}

export interface AdminOutboxEventItemDto {
  id: string;
  type: string;
  aggregateType: string;
  aggregateId: string;
  target: string;
  status: string;
  attempts: number;
  nextAttemptAt: string;
  createdAt: string;
  sentAt: string | null;
}

export interface AdminOutboxSummaryDto {
  pending: number;
  failed: number;
  dead: number;
  oldestPendingCreatedAt: string | null;
  lagAlert: boolean;
  lagMs: number | null;
}

export interface ClinicRevenueBreakdownDto {
  items: Array<{
    clinicId: string;
    nameEn: string;
    nameAr: string;
    currency: string;
    grossTotal: number;
    netTotal: number;
    taxTotal: number;
  }>;
  grandGross: number | null;
  grandNet: number | null;
}

export interface ReportsCurrencyTotalsDto {
  currency: string;
  revenue: number;
  expenses: number;
  netProfit: number;
  encounterRevenue: number;
  operationRevenue: number;
  otherRevenue: number;
  otherBreakdown: { category: string; amount: number }[];
}

export interface ReportsMonthlySeriesItemDto {
  month: string;
  monthStart: string;
  visits: number;
  /** null when the month has more than one currency: use the by-currency rows. */
  revenue: number | null;
  expenses: number | null;
  newPatients: number;
  revenueByCurrency: { currency: string; amount: number }[];
  expensesByCurrency: { currency: string; amount: number }[];
}

export interface ReportsMonthlySeriesDto {
  period: {
    from: string;
    to: string;
    start: string;
    end: string;
  };
  clinicId: string | null;
  baseCurrency: string;
  currencies: string[];
  items: ReportsMonthlySeriesItemDto[];
}

export interface ReportsPerformanceDto {
  period: {
    from: string;
    to: string;
    start: string;
    end: string;
  };
  clinicId: string | null;
  baseCurrency: string;
  byCurrency: ReportsCurrencyTotalsDto[];
  visits: number;
  newPatients: number;
  appointmentsCompleted: number;
  /** KX-08 synced Kiorly doctor score (review-count weighted). */
  kiorlyRating?: { averageRating: number | null; reviewCount: number };
}

export interface ReportsClinicBreakdownItemDto {
  clinicId: string;
  clinicNameEn: string;
  clinicNameAr: string;
  defaultCurrency: string;
  visits: number;
  operationCount: number;
  contractOperationCount?: number;
  operationPaidTotal?: number;
  operationTotalCost?: number;
  newPatients: number;
  byCurrency: ReportsCurrencyTotalsDto[];
}

export interface ReportsClinicBreakdownDto {
  period: {
    from: string;
    to: string;
    start: string;
    end: string;
  };
  baseCurrency: string;
  items: ReportsClinicBreakdownItemDto[];
}

export interface ReportsPatientAcquisitionItemDto {
  channel: string;
  count: number;
  sharePercent: number;
}

export interface ReportsPatientAcquisitionDto {
  period: {
    from: string;
    to: string;
    start: string;
    end: string;
  };
  total: number;
  items: ReportsPatientAcquisitionItemDto[];
}

export interface ReportsOperationAcquisitionMoneyDto {
  currency: string;
  totalCost: number;
  paidAmount: number;
}

export interface ReportsOperationAcquisitionItemDto {
  channel: string;
  operationCount: number;
  contractCount: number;
  byCurrency: ReportsOperationAcquisitionMoneyDto[];
}

export interface ReportsOperationAcquisitionDto {
  period: {
    from: string;
    to: string;
    start: string;
    end: string;
  };
  clinicId: string | null;
  isContractFilter: boolean | null;
  totalOperations: number;
  totalContract: number;
  items: ReportsOperationAcquisitionItemDto[];
}

export interface ReportsEncounterAcquisitionMoneyDto {
  currency: string;
  totalCost: number;
  paidAmount: number;
}

export interface ReportsEncounterAcquisitionItemDto {
  channel: string;
  encounterCount: number;
  byCurrency: ReportsEncounterAcquisitionMoneyDto[];
}

export interface ReportsEncounterAcquisitionDto {
  period: {
    from: string;
    to: string;
    start: string;
    end: string;
  };
  clinicId: string | null;
  totalEncounters: number;
  items: ReportsEncounterAcquisitionItemDto[];
}

export interface ReportsPatientAcquisitionPatientDto {
  id: string;
  mrn: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAr: string | null;
  lastNameAr: string | null;
  phone: string;
  email: string | null;
  dob: string | null;
  gender: string;
  homeBranch: string | null;
  acquisitionChannel: string | null;
  acquisitionReferralName: string | null;
  acquisitionOtherDetail: string | null;
  createdAt: string;
}
