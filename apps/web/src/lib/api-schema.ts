import type { components } from "@/lib/openapi-types.gen";

export type { components, paths, webhooks } from "@/lib/openapi-types.gen";

export type PatientDto = components["schemas"]["PatientDto"] & {
  dob?: string | null;
  homeBranchId?: string | null;
  nationalId?: string | null;
  hasNationalIdDoc?: boolean;
  isVip?: boolean;
  needsChaperone?: boolean;
  isSample?: boolean;
  profileComplete?: boolean;
  acquisitionChannel?: string | null;
  acquisitionReferralName?: string | null;
  acquisitionOtherDetail?: string | null;
  documents?: PatientDocumentDto[];
};

export type PatientDocumentDto = {
  id: string;
  description: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};
export type ClinicDto = components["schemas"]["ClinicDto"] & {
  parentNameEn?: string | null;
  defaultCurrency?: string;
  openingTime?: string;
  closingTime?: string;
  recordStatus?: "ACTIVE" | "INACTIVE";
  disabledAt?: string | null;
  createdAt?: string;
  /** Branch opted out of Kiorly marketplace listing (clinic settings / quick setup). */
  kiorlyExcludedFromMarketplace?: boolean;
};
/** OpenAPI snapshot + fields added in API after last codegen */
export type GroupOverviewKpisDto = components["schemas"]["GroupOverviewKpisDto"] & {
  netProfitMonth?: number;
  employeeCount?: number;
  periodFrom?: string;
  periodTo?: string;
  encountersPeriodTotal?: number;
  appointmentsPeriodTotal?: number;
  revenueByCurrency?: Array<{ currency: string; amount: number }>;
  expensesByCurrency?: Array<{ currency: string; amount: number }>;
};
export type LoginResponseDto = components["schemas"]["LoginResponseDto"];
export type AuthUserDto = components["schemas"]["AuthUserDto"] & {
  navTabKeys?: string[] | null;
  roleNavTabKeys?: string[] | null;
  navTabAccessModes?: Record<string, "read" | "edit" | "write"> | null;
  platformSuperAdmin?: boolean;
  hasAvatar?: boolean;
  mfaEnabled?: boolean;
  tenantBaseCurrency?: string | null;
  operationAcquisitionRequired?: boolean;
  tenantName?: string | null;
  tenantNameAr?: string | null;
  clinicalSpecialty?: string | null;
  employeePrivilegeGrants?: import("@/lib/employee-manage-policy").EmployeePrivilegeGrantSummary[];
  moneyVisibilityOverrides?: import("@/lib/money-visibility-policy").MoneyVisibilityOverrides | null;
  plan?: { key: string; status: string };
  entitlements?: Record<string, unknown>;
};
