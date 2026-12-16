import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ClinicRecordStatus, EmploymentType, Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { activeSchedulingPhysicianAndClauses } from "../common/active-scheduling-physician";
import { CLINIC_SCOPE_ROLES, fetchClinicScopeIds, fetchPhysicianNetworkClinicIds } from "../common/clinic-scope";
import { PrismaService } from "../prisma/prisma.service";
import { lockTenantQuota } from "../common/tenant-quota-lock";
import type { CreateClinicDto } from "./dto/create-clinic.dto";
import type { PatchClinicDto } from "./dto/patch-clinic.dto";
import type { DeactivateClinicDto } from "./dto/deactivate-clinic.dto";
import type { ReactivateClinicDto } from "./dto/reactivate-clinic.dto";
import type { ClinicDetailDto } from "./dto/clinic-detail.dto";
import type { ClinicOperatingPeriodDto } from "./dto/clinic-operating-period.dto";
import { isBaseCurrency } from "../common/base-currencies";
import { defaultCurrencyForCountry } from "../common/country-default-currency";
import type { ClinicPhysicianDto } from "./dto/clinic-physician.dto";
import type { ClinicKind } from "./clinic-kind";
import { resolveClinicKind } from "./clinic-kind";
import { clinicInvoiceSettingsFromRow } from "../common/invoice-config";
import { clinicPrescriptionSettingsFromRow } from "../common/prescription-config";
import {
  DEFAULT_CLINIC_CLOSING_TIME,
  DEFAULT_CLINIC_OPENING_TIME,
  assertValidClinicHours,
  normalizeClinicTime,
} from "../common/clinic-hours";
import { normalizeFrontDeskRoomLabels, parseFrontDeskRoomLabels } from "../common/front-desk-room-labels";
import { resolveMarketTaxLabels } from "../common/market-tax-labels";
import { normalizeOrgTaxRegistrationNumber } from "../common/sync-clinic-invoice-tax";
import {
  assertTrnForMarket,
  clinicInvoiceDefaultsFromTenant,
  clinicRegulatoryEffective,
  requireMarketTaxPack,
} from "../markets/market-tax-pack";
import { TtlCache } from "../common/ttl-cache";
import { hasAnyRole, hasAnyRoleInSet, hasRole } from "../common/effective-roles";
import { EntitlementsService } from "../entitlements/entitlements.service";

const clinicListCache = new TtlCache<ClinicDto[]>(60_000);

function bustClinicListCache(tenantId: string): void {
  clinicListCache.deletePrefix(`clinics:${tenantId}:`);
}

export interface ClinicDto {
  id: string;
  parentClinicId: string | null;
  parentNameEn: string | null;
  nameEn: string;
  nameAr: string;
  city: string;
  country: string;
  kind: ClinicKind;
  logoUrl: string | null;
  defaultCurrency: string;
  openingTime: string;
  closingTime: string;
  recordStatus: ClinicRecordStatus;
  disabledAt: string | null;
  createdAt: string;
  /** Opted out of Kiorly marketplace listing for this branch. */
  kiorexExcludedFromMarketplace?: boolean;
}

@Injectable()
export class ClinicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
  ) {}

  private static readonly CLINIC_MANAGE_ROLES: ReadonlySet<UserRole> = new Set([
    UserRole.GROUP_ADMIN,
    UserRole.CLINIC_ADMIN,
    UserRole.BRANCH_MANAGER,
  ]);

  private static readonly CLINIC_PHYSICIAN_MANAGE_ROLES: ReadonlySet<UserRole> = new Set([
    UserRole.GROUP_ADMIN,
    UserRole.CLINIC_ADMIN,
    UserRole.BRANCH_MANAGER,
  ]);

  private static readonly SCHEDULING_ROLES: ReadonlySet<UserRole> = new Set([
    UserRole.GROUP_ADMIN,
    UserRole.GROUP_SUPERVISOR,
    UserRole.CLINIC_ADMIN,
    UserRole.BRANCH_MANAGER,
    UserRole.CLINIC_ASSISTANT,
    UserRole.RECEPTIONIST,
    UserRole.CALL_CENTER,
  ]);

  private assertCanManageClinicLifecycle(viewer: JwtUser): void {
    if (!hasAnyRoleInSet(viewer, ClinicsService.CLINIC_MANAGE_ROLES)) {
      throw new ForbiddenException("You do not have permission to change clinic status");
    }
  }

  private parseYmdDate(value: string | undefined, label: string): Date {
    const raw = value?.trim();
    const d = raw ? new Date(raw) : new Date();
    if (Number.isNaN(d.getTime())) throw new BadRequestException(`Invalid ${label}`);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private formatYmd(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  private mapOperatingPeriod(p: { id: string; startDate: Date; endDate: Date | null }): ClinicOperatingPeriodDto {
    return {
      id: p.id,
      startDate: this.formatYmd(p.startDate),
      endDate: p.endDate ? this.formatYmd(p.endDate) : null,
    };
  }

  private mapClinicRow(c: {
    id: string;
    parentClinicId: string | null;
    nameEn: string;
    nameAr: string;
    city: string;
    country: string;
    logoUrl: string | null;
    defaultCurrency: string;
    openingTime: string;
    closingTime: string;
    recordStatus: ClinicRecordStatus;
    disabledAt: Date | null;
    createdAt: Date;
    providerSettings?: unknown;
    parent?: { nameEn: string } | null;
    _count?: { branches: number };
  }): ClinicDto {
    const ps = (c.providerSettings ?? {}) as { kiorexExcludedFromMarketplace?: boolean };
    return {
      id: c.id,
      parentClinicId: c.parentClinicId,
      parentNameEn: c.parent?.nameEn ?? null,
      nameEn: c.nameEn,
      nameAr: c.nameAr,
      city: c.city,
      country: c.country,
      kind: resolveClinicKind(c.parentClinicId, c._count?.branches ?? 0),
      logoUrl: c.logoUrl ?? null,
      defaultCurrency: c.defaultCurrency,
      openingTime: c.openingTime,
      closingTime: c.closingTime,
      recordStatus: c.recordStatus,
      disabledAt: c.disabledAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
      kiorexExcludedFromMarketplace: Boolean(ps.kiorexExcludedFromMarketplace),
    };
  }

  private async assertClinicVisible(tenantId: string, clinicId: string, user: JwtUser): Promise<void> {
    const row = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { id: true } });
    if (!row) throw new NotFoundException("Clinic not found");
    // an organisation owner (physician + GROUP_ADMIN) sees every clinic of the organisation, not only the ones they practise in
    if (hasRole(user, UserRole.GROUP_ADMIN)) return;
    if (hasRole(user, UserRole.PHYSICIAN)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, user.userId);
      if (!net.includes(clinicId)) throw new NotFoundException("Clinic not found");
      return;
    }
    if (hasAnyRoleInSet(user, CLINIC_SCOPE_ROLES)) {
      const scope = await this.prisma.clinicAdminScope.findFirst({
        where: { tenantId, userId: user.userId, clinicId },
      });
      if (!scope) throw new NotFoundException("Clinic not found");
    }
  }

  private mapPhysicianEmployee(e: {
    id: string;
    jobTitle: string;
    firstNameEn: string;
    lastNameEn: string;
    firstNameAr: string | null;
    lastNameAr: string | null;
    email: string | null;
    defaultExamRoomLabel?: string | null;
    user: { id: string; displayName: string; email: string } | null;
  }): ClinicPhysicianDto {
    const u = e.user!;
    const enName = `${e.firstNameEn ?? ""} ${e.lastNameEn ?? ""}`.trim();
    return {
      userId: u.id,
      displayName: enName || u.displayName,
      email: u.email ?? e.email,
      employeeId: e.id,
      jobTitle: e.jobTitle,
      firstNameEn: e.firstNameEn,
      lastNameEn: e.lastNameEn,
      firstNameAr: e.firstNameAr,
      lastNameAr: e.lastNameAr,
      defaultExamRoomLabel: e.defaultExamRoomLabel ?? null,
    };
  }

  private physicianSearchFilter(search?: string): Prisma.EmployeeWhereInput | undefined {
    const q = search?.trim();
    if (!q) return undefined;
    return {
      OR: [
        { firstNameEn: { contains: q, mode: "insensitive" } },
        { lastNameEn: { contains: q, mode: "insensitive" } },
        { firstNameAr: { contains: q, mode: "insensitive" } },
        { lastNameAr: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { user: { is: { displayName: { contains: q, mode: "insensitive" } } } },
        { user: { is: { email: { contains: q, mode: "insensitive" } } } },
      ],
    };
  }

  async listClinicPhysicians(
    tenantId: string,
    clinicId: string,
    user: JwtUser,
    search?: string
  ): Promise<ClinicPhysicianDto[]> {
    await this.assertClinicVisible(tenantId, clinicId, user);
    const searchFilter = this.physicianSearchFilter(search);
    const rows = await this.prisma.employee.findMany({
      where: {
        tenantId,
        clinicId,
        userId: { not: null },
        user: { is: { role: UserRole.PHYSICIAN } },
        ...(searchFilter ?? {}),
      },
      include: { user: { select: { id: true, displayName: true, email: true } } },
      orderBy: [{ user: { displayName: "asc" } }],
    });
    return rows.filter((r) => r.user).map((r) => this.mapPhysicianEmployee(r as typeof r & { user: NonNullable<typeof r.user> }));
  }

  /** Physicians available in the tenant but not yet assigned to this clinic. */
  async listAvailablePhysicians(
    tenantId: string,
    clinicId: string,
    user: JwtUser,
    search?: string
  ): Promise<ClinicPhysicianDto[]> {
    if (!hasAnyRoleInSet(user, ClinicsService.CLINIC_PHYSICIAN_MANAGE_ROLES)) {
      throw new ForbiddenException("You do not have permission to assign physicians");
    }
    await this.assertClinicVisible(tenantId, clinicId, user);

    const assigned = await this.prisma.employee.findMany({
      where: { tenantId, clinicId, userId: { not: null }, user: { is: { role: UserRole.PHYSICIAN } } },
      select: { userId: true },
    });
    const assignedIds = assigned.map((a) => a.userId!).filter(Boolean);

    const q = search?.trim();
    const userWhere: Prisma.UserWhereInput = {
      tenantId,
      role: UserRole.PHYSICIAN,
      ...(assignedIds.length ? { id: { notIn: assignedIds } } : {}),
      ...(q
        ? {
            OR: [
              { displayName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              {
                employee: {
                  is: {
                    OR: [
                      { firstNameEn: { contains: q, mode: "insensitive" } },
                      { lastNameEn: { contains: q, mode: "insensitive" } },
                      { firstNameAr: { contains: q, mode: "insensitive" } },
                      { lastNameAr: { contains: q, mode: "insensitive" } },
                      { email: { contains: q, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };

    const users = await this.prisma.user.findMany({
      where: userWhere,
      include: {
        employee: {
          select: {
            id: true,
            jobTitle: true,
            firstNameEn: true,
            lastNameEn: true,
            firstNameAr: true,
            lastNameAr: true,
            email: true,
          },
        },
      },
      orderBy: { displayName: "asc" },
      take: 50,
    });

    return users.map((u) => {
      const emp = u.employee;
      if (emp) {
        return this.mapPhysicianEmployee({
          ...emp,
          user: { id: u.id, displayName: u.displayName, email: u.email },
        } as Parameters<typeof this.mapPhysicianEmployee>[0]);
      }
      const parts = u.displayName.trim().split(/\s+/);
      return {
        userId: u.id,
        displayName: u.displayName,
        email: u.email,
        employeeId: "",
        jobTitle: null,
        firstNameEn: parts[0] ?? u.displayName,
        lastNameEn: parts.length > 1 ? parts.slice(1).join(" ") : "",
        firstNameAr: null,
        lastNameAr: null,
        defaultExamRoomLabel: null,
      };
    });
  }

  async assignPhysician(tenantId: string, clinicId: string, userId: string, viewer: JwtUser): Promise<ClinicPhysicianDto> {
    if (!hasAnyRoleInSet(viewer, ClinicsService.CLINIC_PHYSICIAN_MANAGE_ROLES)) {
      throw new ForbiddenException("You do not have permission to assign physicians");
    }
    await this.assertClinicVisible(tenantId, clinicId, viewer);

    const physician = await this.prisma.user.findFirst({
      where: { id: userId, tenantId, role: UserRole.PHYSICIAN },
    });
    if (!physician) throw new BadRequestException("User must be a physician in your organization");

    await this.entitlements.assertCanAddClinician(tenantId, physician.id);

    const existingAtClinic = await this.prisma.employee.findFirst({
      where: { tenantId, clinicId, userId: physician.id },
      include: { user: { select: { id: true, displayName: true, email: true } } },
    });
    if (existingAtClinic?.user) {
      return this.mapPhysicianEmployee(existingAtClinic as typeof existingAtClinic & { user: NonNullable<typeof existingAtClinic.user> });
    }

    const existingLinked = await this.prisma.employee.findFirst({
      where: { tenantId, userId: physician.id },
      include: { user: { select: { id: true, displayName: true, email: true } } },
    });
    if (existingLinked?.user) {
      const row = await this.prisma.employee.update({
        where: { id: existingLinked.id },
        data: { clinicId, email: physician.email },
        include: { user: { select: { id: true, displayName: true, email: true } } },
      });
      return this.mapPhysicianEmployee(row as typeof row & { user: NonNullable<typeof row.user> });
    }

    const existingStub = await this.prisma.employee.findFirst({
      where: { tenantId, clinicId, userId: null, email: physician.email },
      include: { user: { select: { id: true, displayName: true, email: true } } },
    });
    if (existingStub) {
      const row = await this.prisma.$transaction(async (tx) => {
        await lockTenantQuota(tx, tenantId);
        await this.entitlements.assertCanAddClinician(tenantId, physician.id, tx);
        return tx.employee.update({
          where: { id: existingStub.id },
          data: { userId: physician.id },
          include: { user: { select: { id: true, displayName: true, email: true } } },
        });
      });
      return this.mapPhysicianEmployee(row as typeof row & { user: NonNullable<typeof row.user> });
    }

    const parts = physician.displayName.trim().split(/\s+/);
    const firstNameEn = parts[0] ?? "Physician";
    const lastNameEn = parts.length > 1 ? parts.slice(1).join(" ") : "Staff";
    const row = await this.prisma.$transaction(async (tx) => {
      await lockTenantQuota(tx, tenantId);
      await this.entitlements.assertCanAddClinician(tenantId, physician.id, tx);
      const employeeNumber = await this.nextPhysicianEmployeeNumber(tenantId, tx);
      return tx.employee.create({
        data: {
          tenantId,
          clinicId,
          employeeNumber,
          firstNameEn,
          lastNameEn,
          email: physician.email,
          phone: "0000000000",
          jobTitle: "Attending Physician",
          employmentType: EmploymentType.FULL_TIME,
          hireDate: new Date(),
          salaryBase: 0,
          userId: physician.id,
        },
        include: { user: { select: { id: true, displayName: true, email: true } } },
      });
    });
    return this.mapPhysicianEmployee(row as typeof row & { user: NonNullable<typeof row.user> });
  }

  async patchPhysicianExamRoom(
    tenantId: string,
    clinicId: string,
    userId: string,
    viewer: JwtUser,
    defaultExamRoomLabel?: string | null,
  ) {
    if (!hasAnyRoleInSet(viewer, ClinicsService.CLINIC_PHYSICIAN_MANAGE_ROLES)) {
      throw new ForbiddenException("You do not have permission to update physicians");
    }
    await this.assertClinicVisible(tenantId, clinicId, viewer);
    const row = await this.prisma.employee.findFirst({
      where: { tenantId, clinicId, userId },
      include: { user: { select: { id: true, displayName: true, email: true } } },
    });
    if (!row?.user) throw new NotFoundException("Physician is not assigned to this clinic");
    const label = defaultExamRoomLabel === undefined ? undefined : defaultExamRoomLabel?.trim() || null;
    const updated = await this.prisma.employee.update({
      where: { id: row.id },
      data: { defaultExamRoomLabel: label },
      include: { user: { select: { id: true, displayName: true, email: true } } },
    });
    return this.mapPhysicianEmployee(updated as typeof updated & { user: NonNullable<typeof updated.user> });
  }

  async removePhysician(tenantId: string, clinicId: string, userId: string, viewer: JwtUser): Promise<void> {
    if (!hasAnyRoleInSet(viewer, ClinicsService.CLINIC_PHYSICIAN_MANAGE_ROLES)) {
      throw new ForbiddenException("You do not have permission to remove physician assignments");
    }
    await this.assertClinicVisible(tenantId, clinicId, viewer);
    const row = await this.prisma.employee.findFirst({
      where: { tenantId, clinicId, userId, user: { is: { role: UserRole.PHYSICIAN } } },
    });
    if (!row) throw new NotFoundException("Physician is not assigned to this clinic");
    await this.prisma.employee.update({
      where: { id: row.id },
      data: { userId: null },
    });
  }

  private mapPhysicianFromUser(u: { id: string; displayName: string; email: string }): ClinicPhysicianDto {
    const parts = u.displayName.trim().split(/\s+/);
    return {
      userId: u.id,
      displayName: u.displayName,
      email: u.email,
      employeeId: "",
      jobTitle: null,
      firstNameEn: parts[0] ?? u.displayName,
      lastNameEn: parts.length > 1 ? parts.slice(1).join(" ") : "",
      firstNameAr: null,
      lastNameAr: null,
      defaultExamRoomLabel: null,
    };
  }

  /** Roster for scheduling (operations, appointments) — all org physicians; clinicId prioritizes matches. */
  async listSchedulingPhysicians(
    tenantId: string,
    user: JwtUser,
    clinicId?: string,
    search?: string
  ): Promise<ClinicPhysicianDto[]> {
    if (!hasAnyRoleInSet(user, ClinicsService.SCHEDULING_ROLES)) {
      throw new ForbiddenException("You do not have permission to list physicians");
    }

    const clinicFilter = clinicId?.trim();
    if (clinicFilter) {
      await this.assertClinicVisible(tenantId, clinicFilter, user);
    }

    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    const q = search?.trim();

    const searchOr: Prisma.UserWhereInput[] | undefined = q
      ? [
          { displayName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          {
            employee: {
              is: {
                OR: [
                  { firstNameEn: { contains: q, mode: "insensitive" } },
                  { lastNameEn: { contains: q, mode: "insensitive" } },
                  { firstNameAr: { contains: q, mode: "insensitive" } },
                  { lastNameAr: { contains: q, mode: "insensitive" } },
                  { email: { contains: q, mode: "insensitive" } },
                ],
              },
            },
          },
        ]
      : undefined;

    const userWhere: Prisma.UserWhereInput = {
      tenantId,
      role: UserRole.PHYSICIAN,
      deletedAt: null,
      deactivatedAt: null,
      ...(searchOr ? { OR: searchOr } : {}),
      AND: activeSchedulingPhysicianAndClauses(scopeIds),
    };

    const users = await this.prisma.user.findMany({
      where: userWhere,
      include: {
        employee: {
          select: {
            id: true,
            clinicId: true,
            jobTitle: true,
            firstNameEn: true,
            lastNameEn: true,
            firstNameAr: true,
            lastNameAr: true,
            email: true,
          },
        },
      },
      orderBy: { displayName: "asc" },
      take: 150,
    });

    const atClinic: ClinicPhysicianDto[] = [];
    const other: ClinicPhysicianDto[] = [];
    const seen = new Set<string>();

    for (const u of users) {
      if (seen.has(u.id)) continue;
      seen.add(u.id);
      const dto = u.employee
        ? this.mapPhysicianEmployee({
            id: u.employee.id,
            jobTitle: u.employee.jobTitle,
            firstNameEn: u.employee.firstNameEn,
            lastNameEn: u.employee.lastNameEn,
            firstNameAr: u.employee.firstNameAr,
            lastNameAr: u.employee.lastNameAr,
            email: u.employee.email,
            user: { id: u.id, displayName: u.displayName, email: u.email },
          })
        : this.mapPhysicianFromUser(u);

      if (clinicFilter && u.employee?.clinicId === clinicFilter) {
        atClinic.push(dto);
      } else {
        other.push(dto);
      }
    }

    return [...atClinic, ...other].slice(0, 100);
  }

  private async nextPhysicianEmployeeNumber(
    tenantId: string,
    db: PrismaService | Prisma.TransactionClient = this.prisma,
  ): Promise<string> {
    for (let n = 1; n < 10000; n += 1) {
      const candidate = `EMP-PHYS-${String(n).padStart(4, "0")}`;
      const exists = await db.employee.findFirst({
        where: { tenantId, employeeNumber: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
    }
    throw new BadRequestException("Could not allocate employee number");
  }

  async getOne(tenantId: string, id: string, user: JwtUser): Promise<ClinicDetailDto> {
    const row = await this.prisma.clinic.findFirst({
      where: { id, tenantId },
      include: {
        parent: { select: { id: true, nameEn: true, nameAr: true } },
        _count: { select: { branches: true } },
        operatingPeriods: { orderBy: { startDate: "asc" } },
      },
    });
    if (!row) throw new NotFoundException("Clinic not found");
    if (hasRole(user, UserRole.PHYSICIAN) && !hasRole(user, UserRole.GROUP_ADMIN)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, user.userId);
      if (!net.includes(id)) throw new NotFoundException("Clinic not found");
    }
    if (hasAnyRole(user, [UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER])) {
      const scope = await this.prisma.clinicAdminScope.findFirst({
        where: { tenantId, userId: user.userId, clinicId: id },
      });
      if (!scope) throw new NotFoundException("Clinic not found");
    }
    const marketTaxLabels = await this.marketTaxLabelsForTenant(tenantId);
    const tenantRow = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { market: true },
    });
    return {
      id: row.id,
      parentClinicId: row.parentClinicId,
      parentNameEn: row.parent?.nameEn ?? null,
      parentNameAr: row.parent?.nameAr ?? null,
      nameEn: row.nameEn,
      nameAr: row.nameAr,
      city: row.city,
      country: row.country,
      kind: resolveClinicKind(row.parentClinicId, row._count.branches),
      logoUrl: row.logoUrl ?? null,
      addressEn: row.addressEn,
      addressAr: row.addressAr,
      locationUrl: row.locationUrl,
      phone: row.phone,
      email: row.email,
      licenseNumber: row.licenseNumber,
      defaultLanguage: row.defaultLanguage,
      defaultCurrency: row.defaultCurrency,
      openingTime: row.openingTime,
      closingTime: row.closingTime,
      recordStatus: row.recordStatus,
      disabledAt: row.disabledAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      operatingPeriods: row.operatingPeriods.map((p) => this.mapOperatingPeriod(p)),
      frontDeskRoomLabels: parseFrontDeskRoomLabels(row.frontDeskRoomLabels),
      ...clinicInvoiceSettingsFromRow(
        row,
        tenantRow?.market
          ? clinicRegulatoryEffective(row, tenantRow.market, tenantRow)
          : undefined,
      ),
      marketTaxLabels,
      ...clinicPrescriptionSettingsFromRow(row),
    };
  }

  async list(tenantId: string, user: JwtUser, includeInactive = false): Promise<ClinicDto[]> {
    const cacheKey = `clinics:${tenantId}:${user.userId}:${includeInactive ? "all" : "active"}`;
    const cached = clinicListCache.get(cacheKey);
    if (cached) return cached;

    let where: Prisma.ClinicWhereInput = { tenantId };
    if (!includeInactive) {
      where.recordStatus = ClinicRecordStatus.ACTIVE;
    }
    if (hasRole(user, UserRole.PHYSICIAN)) {
      const ids = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, user.userId);
      if (!ids.length) return [];
      where = { ...where, id: { in: ids } };
    } else if (hasAnyRole(user, [UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER])) {
      const scopes = await this.prisma.clinicAdminScope.findMany({
        where: { tenantId, userId: user.userId },
        select: { clinicId: true },
      });
      const ids = scopes.map((s) => s.clinicId);
      if (!ids.length) return [];
      where = { ...where, id: { in: ids } };
    }
    const rows = await this.prisma.clinic.findMany({
      where,
      orderBy: [{ parentClinicId: "asc" }, { nameEn: "asc" }],
      include: { parent: { select: { nameEn: true } }, _count: { select: { branches: true } } },
    });
    const mapped = rows.map((c) => this.mapClinicRow(c));
    clinicListCache.set(cacheKey, mapped);
    return mapped;
  }

  async create(tenantId: string, dto: CreateClinicDto): Promise<ClinicDto> {
    const tenantForMarket = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        baseCurrency: true,
        defaultTaxRegistrationNumber: true,
        defaultInvoiceVatPercent: true,
        defaultVisitFee: true,
        deploymentCell: true,
        market: {
          select: {
            id: true,
            code: true,
            taxConfig: true,
            hostCell: true,
            defaultPhoneRegion: true,
            defaultTimezone: true,
            weekendDays: true,
          },
        },
      },
    });
    if (!tenantForMarket?.market) {
      throw new BadRequestException("Organization must belong to a country market before adding clinics");
    }
    const clinicTax = clinicInvoiceDefaultsFromTenant(tenantForMarket.market, tenantForMarket);
    // Founder decision A (27 Nov 2026): an organisation belongs to its country market for life, so every clinic of it is in that country.
    const marketCode = tenantForMarket.market.code?.trim().toUpperCase() ?? "";
    const marketIsCountry = /^[A-Z]{2}$/.test(marketCode);
    const requestedCountry = dto.country?.trim().toUpperCase();
    if (marketIsCountry && requestedCountry && requestedCountry !== marketCode) {
      throw new ConflictException({
        code: "ORG_MARKET_MISMATCH",
        message: `This organisation belongs to the ${marketCode} market; a clinic cannot be created in ${requestedCountry}`,
      });
    }
    const country =
      (marketIsCountry ? marketCode : undefined) ||
      dto.country?.trim() ||
      tenantForMarket?.market?.defaultPhoneRegion?.trim() ||
      "EG";
    const addressEn = dto.addressEn?.trim() || "Address pending";
    const addressAr = dto.addressAr?.trim() || "العنوان قيد التحديث";
    const locationUrl = dto.locationUrl?.trim() || "https://maps.google.com/";
    const phone = dto.phone?.trim() || "0000000000";
    const email = dto.email?.trim().toLowerCase() || "clinic@local.invalid";
    const licenseNumber = dto.licenseNumber?.trim() || "LIC-PENDING";

    let parentClinicId: string | null = null;
    const rawParent = dto.parentClinicId as unknown;
    if (rawParent !== undefined && rawParent !== null) {
      const s = typeof rawParent === "string" ? rawParent.trim() : String(rawParent).trim();
      if (s.length > 64) throw new BadRequestException("parentClinicId is too long");
      if (s) parentClinicId = s;
    }
    if (parentClinicId) {
      const parent = await this.prisma.clinic.findFirst({
        where: { id: parentClinicId, tenantId },
      });
      if (!parent) throw new BadRequestException("Invalid parentClinicId");
      if (parent.recordStatus === ClinicRecordStatus.INACTIVE) {
        throw new BadRequestException("Cannot create a branch under a disabled clinic");
      }
      if (parent.parentClinicId) {
        throw new BadRequestException("Branches can only be created under a root-level clinic");
      }
    }

    const logoUrl = dto.logoUrl?.trim() || null;

    const tenant = tenantForMarket;
    const defaultCurrency =
      dto.defaultCurrency?.trim() && isBaseCurrency(dto.defaultCurrency.trim())
        ? dto.defaultCurrency.trim()
        : defaultCurrencyForCountry(country) || tenant?.baseCurrency || "EGP";

    const openingTime = normalizeClinicTime(dto.openingTime, DEFAULT_CLINIC_OPENING_TIME);
    const closingTime = normalizeClinicTime(dto.closingTime, DEFAULT_CLINIC_CLOSING_TIME);
    try {
      assertValidClinicHours(openingTime, closingTime);
    } catch {
      throw new BadRequestException("Invalid clinic opening or closing time");
    }

    const openedAt = new Date();
    openedAt.setHours(0, 0, 0, 0);

    const { clinic: row } = await this.prisma.$transaction(async (tx) => {
      await lockTenantQuota(tx, tenantId);
      const clinicCount = await tx.clinic.count({ where: { tenantId } });
      await this.entitlements.assertWithinLimit(tenantId, "max_branches", clinicCount + 1);
      const clinic = await tx.clinic.create({
        data: {
          tenantId,
          parentClinicId,
          nameEn: dto.nameEn.trim(),
          nameAr: dto.nameAr.trim(),
          country,
          city: dto.city.trim(),
          addressEn,
          addressAr,
          locationUrl,
          phone,
          email,
          licenseNumber,
          logoUrl,
          defaultCurrency,
          clinicalSpecialty: dto.clinicalSpecialty ?? undefined,
          taxRegistrationNumber: clinicTax.taxRegistrationNumber,
          invoiceVatPercent: clinicTax.invoiceVatPercent,
          openingTime,
          closingTime,
          timezone: tenant?.market?.defaultTimezone ?? undefined,
          weekendDays: tenant?.market?.weekendDays
            ? (tenant.market.weekendDays as Prisma.InputJsonValue)
            : undefined,
          operatingPeriods: {
            create: { startDate: openedAt },
          },
        },
        include: { parent: { select: { nameEn: true } }, _count: { select: { branches: true } } },
      });
      return { clinic };
    });

    bustClinicListCache(tenantId);
    const mapped = this.mapClinicRow(row);
    return mapped;
  }

  async update(tenantId: string, id: string, dto: PatchClinicDto, user?: JwtUser) {
    if (user) await this.assertClinicVisible(tenantId, id, user);
    const existing = await this.prisma.clinic.findFirst({
      where: { id, tenantId },
      include: { _count: { select: { branches: true } } },
    });
    if (!existing) throw new NotFoundException("Clinic not found");

    const data: Record<string, string | null | Prisma.InputJsonValue> = {};
    if (dto.parentClinicId !== undefined) {
      if (dto.parentClinicId === null) {
        if (existing._count.branches > 0) {
          throw new BadRequestException("Cannot detach parent: this clinic has branches assigned to it");
        }
        data.parentClinicId = null;
      } else {
        if (dto.parentClinicId === id) throw new BadRequestException("A clinic cannot be its own parent");
        const parent = await this.prisma.clinic.findFirst({
          where: { id: dto.parentClinicId, tenantId },
        });
        if (!parent) throw new BadRequestException("Invalid parentClinicId");
        if (parent.recordStatus === ClinicRecordStatus.INACTIVE) {
          throw new BadRequestException("Cannot attach a branch to a disabled clinic");
        }
        if (parent.parentClinicId) {
          throw new BadRequestException("Branches can only be attached under a root-level clinic");
        }
        data.parentClinicId = dto.parentClinicId;
      }
    }
    if (dto.nameEn !== undefined) data.nameEn = dto.nameEn.trim();
    if (dto.nameAr !== undefined) data.nameAr = dto.nameAr.trim();
    if (dto.country !== undefined) {
      // The country is fixed at creation (founder decision A): the same value is accepted (forms resend it), any other is refused.
      if (dto.country.trim().toUpperCase() !== (existing.country ?? "").trim().toUpperCase()) {
        throw new ConflictException({
          code: "ORG_COUNTRY_IMMUTABLE",
          message: "An organisation belongs to its country for life; the country cannot be changed. A correction is a documented super-admin data fix.",
        });
      }
    }
    if (dto.city !== undefined) data.city = dto.city.trim();
    if (dto.addressEn !== undefined) data.addressEn = dto.addressEn.trim();
    if (dto.addressAr !== undefined) data.addressAr = dto.addressAr.trim();
    if (dto.locationUrl !== undefined) data.locationUrl = dto.locationUrl.trim();
    if (dto.phone !== undefined) data.phone = dto.phone.trim();
    if (dto.email !== undefined) data.email = dto.email.trim().toLowerCase();
    if (dto.licenseNumber !== undefined) data.licenseNumber = dto.licenseNumber.trim();
    if (dto.taxRegistrationNumber !== undefined) {
      const tenantRow = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        include: { market: true },
      });
      const normalized = normalizeOrgTaxRegistrationNumber(dto.taxRegistrationNumber);
      if (tenantRow?.market) {
        assertTrnForMarket(normalized, requireMarketTaxPack(tenantRow.market));
      }
      data.taxRegistrationNumber = normalized;
    }
    if (dto.logoUrl !== undefined) data.logoUrl = dto.logoUrl.trim() || null;
    if (dto.defaultCurrency !== undefined) {
      if (!isBaseCurrency(dto.defaultCurrency.trim())) {
        throw new BadRequestException("Invalid default currency");
      }
      data.defaultCurrency = dto.defaultCurrency.trim();
    }
    if (dto.defaultLanguage !== undefined) {
      const lang = dto.defaultLanguage.trim();
      if (lang !== "en" && lang !== "ar") throw new BadRequestException("defaultLanguage must be en or ar");
      data.defaultLanguage = lang;
    }
    const nextOpening =
      dto.openingTime !== undefined
        ? normalizeClinicTime(dto.openingTime, DEFAULT_CLINIC_OPENING_TIME)
        : existing.openingTime;
    const nextClosing =
      dto.closingTime !== undefined
        ? normalizeClinicTime(dto.closingTime, DEFAULT_CLINIC_CLOSING_TIME)
        : existing.closingTime;
    if (dto.openingTime !== undefined || dto.closingTime !== undefined) {
      try {
        assertValidClinicHours(nextOpening, nextClosing);
      } catch {
        throw new BadRequestException("Invalid clinic opening or closing time");
      }
    }
    if (dto.openingTime !== undefined) data.openingTime = nextOpening;
    if (dto.closingTime !== undefined) data.closingTime = nextClosing;
    if (dto.openingTime !== undefined || dto.closingTime !== undefined) {
      // Quick setup: saving the hours is the explicit confirmation (even when the owner keeps the defaults).
      data.providerSettings = {
        ...(((existing as { providerSettings?: unknown }).providerSettings ?? {}) as Prisma.JsonObject),
        setupHoursConfirmedAt: new Date().toISOString(),
      };
    }
    if (dto.kiorexExcludedFromMarketplace !== undefined) {
      const prev = ((data.providerSettings as Prisma.JsonObject | undefined) ??
        (((existing as { providerSettings?: unknown }).providerSettings ?? {}) as Prisma.JsonObject)) as Prisma.JsonObject;
      data.providerSettings = {
        ...prev,
        kiorexExcludedFromMarketplace: Boolean(dto.kiorexExcludedFromMarketplace),
        ...(dto.kiorexExcludedFromMarketplace
          ? { kiorexExcludedFromMarketplaceAt: new Date().toISOString() }
          : { kiorexExcludedFromMarketplaceAt: null }),
      };
    }
    if (dto.frontDeskRoomLabels !== undefined) {
      try {
        data.frontDeskRoomLabels = normalizeFrontDeskRoomLabels(dto.frontDeskRoomLabels);
      } catch {
        throw new BadRequestException("Invalid front-desk room labels");
      }
    }
    if (!Object.keys(data).length) throw new BadRequestException("No supported fields to update");

    const row = await this.prisma.clinic.update({
      where: { id },
      data,
      include: {
        parent: { select: { nameEn: true, nameAr: true } },
        _count: { select: { branches: true } },
        operatingPeriods: { orderBy: { startDate: "asc" } },
      },
    });

    bustClinicListCache(tenantId);
    const marketTaxLabels = await this.marketTaxLabelsForTenant(tenantId);
    return {
      id: row.id,
      parentClinicId: row.parentClinicId,
      parentNameEn: row.parent?.nameEn ?? null,
      parentNameAr: row.parent?.nameAr ?? null,
      nameEn: row.nameEn,
      nameAr: row.nameAr,
      city: row.city,
      country: row.country,
      kind: resolveClinicKind(row.parentClinicId, row._count.branches),
      logoUrl: row.logoUrl ?? null,
      addressEn: row.addressEn,
      addressAr: row.addressAr,
      locationUrl: row.locationUrl,
      phone: row.phone,
      email: row.email,
      licenseNumber: row.licenseNumber,
      defaultLanguage: row.defaultLanguage,
      defaultCurrency: row.defaultCurrency,
      openingTime: row.openingTime,
      closingTime: row.closingTime,
      recordStatus: row.recordStatus,
      disabledAt: row.disabledAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      operatingPeriods: row.operatingPeriods.map((p) => this.mapOperatingPeriod(p)),
      frontDeskRoomLabels: parseFrontDeskRoomLabels(row.frontDeskRoomLabels),
      ...clinicInvoiceSettingsFromRow(row),
      marketTaxLabels,
      ...clinicPrescriptionSettingsFromRow(row),
    };
  }

  private async marketTaxLabelsForTenant(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { market: { select: { taxConfig: true, code: true } } },
    });
    return resolveMarketTaxLabels(tenant?.market?.taxConfig, tenant?.market?.code ?? null);
  }

  private async closeOperatingPeriod(tx: Prisma.TransactionClient, clinicId: string, endDate: Date): Promise<void> {
    const openPeriod = await tx.clinicOperatingPeriod.findFirst({
      where: { clinicId, endDate: null },
      orderBy: { startDate: "desc" },
    });
    if (openPeriod) {
      if (endDate < openPeriod.startDate) {
        throw new BadRequestException("Effective date cannot be before the clinic started operating");
      }
      await tx.clinicOperatingPeriod.update({
        where: { id: openPeriod.id },
        data: { endDate },
      });
      return;
    }
    const clinic = await tx.clinic.findFirst({ where: { id: clinicId }, select: { createdAt: true } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const startDate = new Date(clinic.createdAt);
    startDate.setHours(0, 0, 0, 0);
    await tx.clinicOperatingPeriod.create({
      data: { clinicId, startDate, endDate },
    });
  }

  private async deactivateClinicRecord(
    tx: Prisma.TransactionClient,
    clinicId: string,
    effectiveDate: Date,
  ): Promise<void> {
    const clinic = await tx.clinic.findFirst({ where: { id: clinicId } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    if (clinic.recordStatus === ClinicRecordStatus.INACTIVE) return;

    await this.closeOperatingPeriod(tx, clinicId, effectiveDate);
    await tx.clinic.update({
      where: { id: clinicId },
      data: {
        recordStatus: ClinicRecordStatus.INACTIVE,
        disabledAt: new Date(),
      },
    });
  }

  async deactivateClinic(
    tenantId: string,
    id: string,
    dto: DeactivateClinicDto,
    viewer: JwtUser,
  ): Promise<ClinicDetailDto> {
    this.assertCanManageClinicLifecycle(viewer);
    await this.assertClinicVisible(tenantId, id, viewer);

    const clinic = await this.prisma.clinic.findFirst({
      where: { id, tenantId },
      include: { branches: { where: { recordStatus: ClinicRecordStatus.ACTIVE }, select: { id: true } } },
    });
    if (!clinic) throw new NotFoundException("Clinic not found");
    if (clinic.recordStatus === ClinicRecordStatus.INACTIVE) {
      throw new BadRequestException("Clinic is already disabled");
    }

    const effectiveDate = this.parseYmdDate(dto.effectiveDate, "effective date");
    const idsToDisable = [clinic.id, ...clinic.branches.map((b) => b.id)];

    await this.prisma.$transaction(async (tx) => {
      for (const clinicId of idsToDisable) {
        await this.deactivateClinicRecord(tx, clinicId, effectiveDate);
      }
    });

    bustClinicListCache(tenantId);
    return this.getOne(tenantId, id, viewer);
  }

  async reactivateClinic(
    tenantId: string,
    id: string,
    dto: ReactivateClinicDto,
    viewer: JwtUser,
  ): Promise<ClinicDetailDto> {
    this.assertCanManageClinicLifecycle(viewer);
    await this.assertClinicVisible(tenantId, id, viewer);

    const clinic = await this.prisma.clinic.findFirst({
      where: { id, tenantId },
      include: { parent: { select: { recordStatus: true } } },
    });
    if (!clinic) throw new NotFoundException("Clinic not found");
    if (clinic.recordStatus === ClinicRecordStatus.ACTIVE) {
      throw new BadRequestException("Clinic is already active");
    }
    if (clinic.parentClinicId && clinic.parent?.recordStatus === ClinicRecordStatus.INACTIVE) {
      throw new BadRequestException("Reactivate the parent clinic before reactivating this branch");
    }

    const startDate = this.parseYmdDate(dto.startDate, "start date");
    const lastPeriod = await this.prisma.clinicOperatingPeriod.findFirst({
      where: { clinicId: id },
      orderBy: { startDate: "desc" },
    });
    if (lastPeriod?.endDate && startDate <= lastPeriod.endDate) {
      throw new BadRequestException("Reactivation date must be after the last operating period ended");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.clinicOperatingPeriod.create({
        data: { clinicId: id, startDate },
      });
      await tx.clinic.update({
        where: { id },
        data: {
          recordStatus: ClinicRecordStatus.ACTIVE,
          disabledAt: null,
        },
      });
    });

    bustClinicListCache(tenantId);
    return this.getOne(tenantId, id, viewer);
  }
}
