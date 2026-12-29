import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { FinancialVisibilityOverride, PlanKey, SubscriptionStatus, UserRole } from "@prisma/client";

export class MoneyVisibilityOverridesDto {
  @ApiProperty({ enum: FinancialVisibilityOverride })
  operations!: FinancialVisibilityOverride;

  @ApiProperty({ enum: FinancialVisibilityOverride })
  encounters!: FinancialVisibilityOverride;

  @ApiProperty({ enum: FinancialVisibilityOverride })
  appointments!: FinancialVisibilityOverride;
}

export class EmployeePrivilegeGrantSummaryDto {
  @ApiProperty()
  clinicId!: string;

  @ApiProperty()
  canManageEmployees!: boolean;

  @ApiProperty()
  canArchiveEmployees!: boolean;

  @ApiProperty()
  hrProvisionLogin!: boolean;
}

export class AuthUserPlanDto {
  @ApiProperty({ enum: PlanKey })
  key!: PlanKey;

  @ApiProperty({ enum: SubscriptionStatus })
  status!: SubscriptionStatus;
}

export class AuthUserDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ type: String, nullable: true, description: "Null for platform super administrators" })
  tenantId!: string | null;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiProperty({ type: [String], enum: UserRole, description: "Primary + additional roles" })
  roles!: UserRole[];

  @ApiProperty({ type: [String], enum: UserRole })
  additionalRoles!: UserRole[];

  @ApiProperty({ description: "Single tenant owner (billing / ownership transfer)" })
  isTenantOwner!: boolean;

  @ApiPropertyOptional({
    description: "Subset of sidebar tabs allowed for this user; omit or null = role defaults",
    type: [String],
    nullable: true,
  })
  navTabKeys?: string[] | null;

  @ApiPropertyOptional({
    description: "Organization override for this user's role sidebar tabs; omit or null = platform role defaults",
    type: [String],
    nullable: true,
  })
  roleNavTabKeys?: string[] | null;

  @ApiPropertyOptional({
    description: "Per-tab access from the user nav grant: read (view), edit (view & edit, no delete), write (full)",
    type: "object",
    additionalProperties: { type: "string", enum: ["read", "edit", "write"] },
  })
  navTabAccessModes?: Record<string, "read" | "edit" | "write">;

  @ApiPropertyOptional({
    type: String,
    description: "Organization display name (English)",
    nullable: true,
  })
  tenantName?: string | null;

  @ApiPropertyOptional({
    type: String,
    description: "Organization display name (Arabic)",
    nullable: true,
  })
  tenantNameAr?: string | null;

  @ApiPropertyOptional({
    type: String,
    description: "Organization clinical specialty for top-bar identity (from clinics)",
    nullable: true,
  })
  clinicalSpecialty?: string | null;

  @ApiPropertyOptional({
    type: String,
    description: "Organization base currency (tenant default for clinics that inherit org settings)",
    nullable: true,
  })
  tenantBaseCurrency?: string | null;

  @ApiPropertyOptional({
    description:
      "When true, creating an operation requires How did they find us? Default false (optional).",
  })
  operationAcquisitionRequired?: boolean;

  @ApiPropertyOptional({
    description: "True for PLATFORM_SUPER_ADMIN role or when email is listed in PLATFORM_SUPER_ADMIN_EMAILS",
  })
  platformSuperAdmin?: boolean;

  @ApiPropertyOptional({ description: "Whether the user uploaded a profile picture" })
  hasAvatar?: boolean;

  @ApiPropertyOptional({ description: "Whether TOTP MFA is enabled for this account" })
  mfaEnabled?: boolean;

  @ApiPropertyOptional({
    description: "Privileged role must complete MFA setup before using the app (token allows /auth/mfa/* only)",
  })
  mfaEnrollmentRequired?: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: "ISO time the per-account privileged-MFA enrollment grace ends (display only); null when not applicable",
  })
  mfaGraceEndsAt?: string | null;

  @ApiPropertyOptional({
    type: [EmployeePrivilegeGrantSummaryDto],
    description: "Clinics where the user is assigned as HR (full clinic-scoped HR permissions)",
  })
  employeePrivilegeGrants?: EmployeePrivilegeGrantSummaryDto[];

  @ApiPropertyOptional({
    type: MoneyVisibilityOverridesDto,
    description: "Per-user override for showing money on operations, encounters, and appointments",
  })
  moneyVisibilityOverrides?: MoneyVisibilityOverridesDto;

  @ApiPropertyOptional({ description: "Resolved SaaS plan for the organization", type: () => AuthUserPlanDto })
  plan?: { key: PlanKey; status: SubscriptionStatus };

  @ApiPropertyOptional({
    description: "Merged plan entitlements and ops overrides for the tenant",
    type: "object",
    additionalProperties: true,
  })
  entitlements?: Record<string, unknown>;
}

export class LoginResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiPropertyOptional({ description: "Rotating refresh token (ON-02)" })
  refreshToken?: string;

  @ApiPropertyOptional()
  sessionId?: string;

  @ApiProperty({ type: AuthUserDto })
  user!: AuthUserDto;
}
