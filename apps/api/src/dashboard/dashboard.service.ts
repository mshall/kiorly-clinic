import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  AppointmentStatus,
  ClinicRecordStatus,
  EncounterStatus,
  ExpenseStatus,
  Prisma,
  RevenueStatus,
  UserRole,
} from "@prisma/client";
import { resolveReportingRange, reportingZone } from "../common/reporting-range";
import type { JwtUser } from "../auth/jwt-user";
import { isBaseCurrency } from "../common/base-currencies";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { hasAnyRoleInSet } from "../common/effective-roles";
import { PayrollExpensesService } from "../payroll/payroll-expenses.service";
import { PrismaService } from "../prisma/prisma.service";
import { canViewDashboardFinancialKpis, canViewDashboardHrKpis } from "./dashboard-kpi-policy";
import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import { bucketByDay, clampDays, trendDates } from "./dashboard-trend";
import { moneyPosition as readMoneyPosition } from "./money-position";
import { singleCurrencyTotal } from "../common/single-currency";

/**
 * The owner finance summary is an org-wide money view, so it is limited to the owner and the finance/reporting roles that already see
 * organisation money (the same finance set used by the reports/payouts/accountant-export gates). Physicians have a reports tab for
 * their own revenue and never receive the org-wide money position; clinical/front-desk roles are refused outright.
 */
export const MONEY_POSITION_VIEW_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.GROUP_ADMIN,
  UserRole.GROUP_SUPERVISOR,
  UserRole.FINANCE_OFFICER,
  UserRole.CLINIC_ADMIN,
  UserRole.BRANCH_MANAGER,
]);

export function canViewMoneyPosition(
  user: Pick<JwtUser, "role" | "additionalRoles" | "isTenantOwner"> | undefined,
): boolean {
  if (!user) return false;
  if (user.isTenantOwner) return true;
  return hasAnyRoleInSet(user, MONEY_POSITION_VIEW_ROLES);
}

/** What each number means, shipped with the response so the owner screen and the ledger cannot drift apart. */
export const MONEY_POSITION_DEFINITIONS = {
  billed: "Charges raised in the range: collected + outstanding. Refunds are not negative charges.",
  collected: "Money received in the range: POSTED rows with a non-negative net amount, excluding rejected transfers.",
  outstanding: "Money still owed: RECEIVABLE rows with a positive net amount.",
  refunded: "Money given back: POSTED rows with a negative net amount, reported as a positive number.",
  netCollected: "collected - refunded.",
  balanced: "billed equals collected + outstanding.",
} as const;

export interface MoneyPositionResponse {
  currency: string;
  billed: number;
  collected: number;
  outstanding: number;
  refunded: number;
  netCollected: number;
  balanced: boolean;
  entryCount: number;
  from: string;
  to: string;
  timeZone: string;
  clinicId: string | null;
  source: "RevenueEntry";
  definitions: typeof MONEY_POSITION_DEFINITIONS;
}

export interface GroupOverviewKpis {
  patients: number;
  encounters30d: number;
  encountersPeriodTotal: number;
  appointmentsPeriodTotal: number;
  /** null: the period has more than one currency, so there is no single total; see the by-currency rows. */
  revenueMonth: number | null;
  expensesMonth: number | null;
  netProfitMonth: number | null;
  revenueByCurrency: { currency: string; amount: number }[];
  expensesByCurrency: { currency: string; amount: number }[];
  branches: number;
  headcount: number;
  employeeCount: number;
  periodFrom: string;
  periodTo: string;
}

function mapCurrencyTotals(
  rows: { currency: string; _sum: { netAmount?: Prisma.Decimal | null; amount?: Prisma.Decimal | null } }[],
  field: "netAmount" | "amount",
): { currency: string; amount: number }[] {
  return rows
    .map((row) => ({
      currency: row.currency,
      amount: Number(row._sum[field] ?? 0),
    }))
    .filter((row) => row.amount !== 0)
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payrollExpenses: PayrollExpensesService,
  ) {}

  async groupOverview(
    tenantId: string,
    fromStr?: string,
    toStr?: string,
    viewerRole?: UserRole,
  ): Promise<GroupOverviewKpis> {
    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, from: periodFrom, to: periodTo } = resolveReportingRange(fromStr, toStr, zone);
    await this.payrollExpenses.ensureForRange(tenantId, periodFrom, periodTo, null);

    const revenueWhere: Prisma.RevenueEntryWhereInput = {
      tenantId,
      status: RevenueStatus.POSTED,
      postedAt: { gte: start, lte: end },
    };
    const expenseWhere: Prisma.ExpenseWhereInput = {
      tenantId,
      status: { in: [ExpenseStatus.APPROVED, ExpenseStatus.PENDING] },
      incurredAt: { gte: start, lte: end },
    };

    const [
      patients,
      encountersInPeriod,
      encountersAllInRange,
      appointmentsInRange,
      revenueByCurrencyRows,
      expensesByCurrencyRows,
      branchCount,
      headcount,
      employeeCount,
    ] = await Promise.all([
      this.prisma.patient.count({ where: { tenantId, deletedAt: null, isSample: false } }),
      this.prisma.encounter.count({
        where: {
          tenantId,
          status: EncounterStatus.FINALIZED,
          finalizedAt: { gte: start, lte: end },
          patient: { isSample: false },
        },
      }),
      this.prisma.encounter.count({
        where: { tenantId, createdAt: { gte: start, lte: end }, patient: { isSample: false } },
      }),
      this.prisma.appointment.count({
        where: { tenantId, startsAt: { gte: start, lte: end }, patient: { isSample: false } },
      }),
      this.prisma.revenueEntry.groupBy({
        by: ["currency"],
        where: revenueWhere,
        _sum: { netAmount: true },
      }),
      this.prisma.expense.groupBy({
        by: ["currency"],
        where: expenseWhere,
        _sum: { amount: true },
      }),
      this.prisma.clinic.count({
        where: { tenantId, recordStatus: ClinicRecordStatus.ACTIVE },
      }),
      this.prisma.user.count({ where: { tenantId } }),
      this.safeEmployeeCount(tenantId),
    ]);

    const revenueByCurrency = mapCurrencyTotals(revenueByCurrencyRows, "netAmount");
    const expensesByCurrency = mapCurrencyTotals(expensesByCurrencyRows, "amount");
    const money = [...revenueByCurrency.map((r) => ({ ...r, signed: r.amount })), ...expensesByCurrency.map((r) => ({ ...r, signed: -r.amount }))];
    const revenueMonth = singleCurrencyTotal(revenueByCurrency, (r) => r.amount);
    const expensesMonth = singleCurrencyTotal(expensesByCurrency, (r) => r.amount);
    const netProfitMonth = singleCurrencyTotal(money, (r) => r.signed);

    const showFinancial = viewerRole == null || canViewDashboardFinancialKpis(viewerRole);
    const showHr = viewerRole == null || canViewDashboardHrKpis(viewerRole);

    return {
      patients,
      encounters30d: encountersInPeriod,
      encountersPeriodTotal: encountersAllInRange,
      appointmentsPeriodTotal: appointmentsInRange,
      revenueMonth: showFinancial ? revenueMonth : 0,
      expensesMonth: showFinancial ? expensesMonth : 0,
      netProfitMonth: showFinancial ? netProfitMonth : 0,
      revenueByCurrency: showFinancial ? revenueByCurrency : [],
      expensesByCurrency: showFinancial ? expensesByCurrency : [],
      branches: branchCount,
      headcount: showHr ? headcount : 0,
      employeeCount: showHr ? employeeCount : 0,
      periodFrom,
      periodTo,
    };
  }

  async clinicToday(tenantId: string, clinicId?: string) {
    const { start: dayStart, end: dayEnd, date } = clinicDay(await clinicDayZone(this.prisma, tenantId, clinicId));

    const apptWhere: Prisma.AppointmentWhereInput = {
      tenantId,
      patient: { isSample: false },
      startsAt: { gte: dayStart, lt: dayEnd },
      ...(clinicId ? { clinicId } : {}),
    };

    const [appointmentsTotal, checkedIn, completed, noShows, revenueToday, waitingNow] = await Promise.all([
      this.prisma.appointment.count({ where: apptWhere }),
      this.prisma.appointment.count({
        where: { ...apptWhere, status: { in: [AppointmentStatus.CHECKED_IN] } },
      }),
      this.prisma.appointment.count({
        where: { ...apptWhere, status: AppointmentStatus.COMPLETED },
      }),
      this.prisma.appointment.count({
        where: { ...apptWhere, noShowAt: { not: null } },
      }),
      this.prisma.revenueEntry.groupBy({
        by: ["currency"],
        where: {
          tenantId,
          status: RevenueStatus.POSTED,
          postedAt: { gte: dayStart, lt: dayEnd },
          ...(clinicId ? { clinicId } : {}),
        },
        _sum: { netAmount: true },
      }),
      this.prisma.appointment.count({
        where: {
          tenantId,
          ...(clinicId ? { clinicId } : {}),
          status: AppointmentStatus.CHECKED_IN,
          checkedInAt: { gte: dayStart },
          patient: { isSample: false },
        },
      }),
    ]);

    const encountersSeen = await this.prisma.encounter.count({
      where: {
        tenantId,
        status: EncounterStatus.FINALIZED,
        updatedAt: { gte: dayStart, lt: dayEnd },
        patient: { isSample: false },
        ...(clinicId ? { clinicId } : {}),
      },
    });

    const collectedByCurrency = mapCurrencyTotals(revenueToday, "netAmount");

    return {
      clinicId: clinicId ?? null,
      date,
      appointments: appointmentsTotal,
      waiting: waitingNow,
      seen: encountersSeen,
      appointmentsCompleted: completed,
      checkedIn,
      noShows,
      // Never add EGP to AED: a scalar exists only when every posted row is one currency (null otherwise).
      collected: singleCurrencyTotal(collectedByCurrency, (r) => r.amount),
      collectedByCurrency,
    };
  }

  /**
   * Visits (finalized encounters) and collected money per clinic-zone day for the last `days` days and the same number before: the dashboard chart.
   * A read of existing records only. Sample patients are excluded, a quiet day is a real zero, money appears only for roles that may see it and only
   * when every posted row in the window is one currency (never adds EGP to AED).
   */
  async trend(tenantId: string, viewerRole: UserRole | undefined, daysRaw?: string, clinicId?: string, now = new Date()) {
    const days = clampDays(daysRaw);
    const zone = await clinicDayZone(this.prisma, tenantId, clinicId);
    const dates = trendDates(zone, days, now);
    const since = clinicDay(zone, dates[0]!).start;
    const showFinancial = viewerRole == null || canViewDashboardFinancialKpis(viewerRole);
    const [enc, rev] = await Promise.all([
      this.prisma.encounter.findMany({
        where: { tenantId, status: EncounterStatus.FINALIZED, finalizedAt: { gte: since }, patient: { isSample: false }, ...(clinicId ? { clinicId } : {}) },
        select: { finalizedAt: true },
      }),
      showFinancial
        ? this.prisma.revenueEntry.findMany({
            where: { tenantId, status: RevenueStatus.POSTED, postedAt: { gte: since }, ...(clinicId ? { clinicId } : {}) },
            select: { postedAt: true, netAmount: true, currency: true },
          })
        : Promise.resolve([]),
    ]);
    const visits = bucketByDay(dates, zone, enc.map((e) => ({ at: e.finalizedAt!, value: 1 })));
    const currencies = [...new Set(rev.map((r) => r.currency))];
    const money = showFinancial && currencies.length === 1 ? bucketByDay(dates, zone, rev.map((r) => ({ at: r.postedAt, value: Number(r.netAmount) }))) : null;
    return {
      days,
      labels: dates.slice(days),
      visits: visits.slice(days),
      previousVisits: visits.slice(0, days),
      collected: money ? money.slice(days) : null,
      previousCollected: money ? money.slice(0, days) : null,
      currency: money ? currencies[0]! : null,
    };
  }

  /**
   * Owner money-position read model (billed / collected / outstanding / refunded are four different numbers).
   * - Roles: owner (isTenantOwner), GROUP_ADMIN, GROUP_SUPERVISOR, FINANCE_OFFICER, CLINIC_ADMIN, BRANCH_MANAGER; everyone else 403.
   * - Branch scope: CLINIC_ADMIN / BRANCH_MANAGER are limited to their ClinicAdminScope clinics. A clinicId outside that scope is 403;
   *   omitting clinicId aggregates only in-scope clinics and an empty scope is fail-closed (zeros, never the whole tenant).
   * - clinicId is always resolved inside the caller's tenant (a clinic of another organisation is 404, never queried).
   * - Period: `from`/`to` are inclusive YYYY-MM-DD days in the organisation's business zone, defaulting to the current calendar month;
   *   malformed, partial or reversed dates are 400 (same rules as the reports endpoints).
   * - Currency: one MoneyPosition is one currency. `currency` must be a supported ISO code; when omitted it defaults to the selected
   *   clinic's defaultCurrency, else the tenant's baseCurrency, else EGP. Ledger rows of other currencies are never added into the total.
   * The per-user money-visibility overrides (operations/encounters/appointments) are deliberately not consulted: they hide patient/visit
   * fees inside clinical modules, while this endpoint is the organisation-level ledger summary already gated by role like the reports.
   */
  async moneyPosition(
    tenantId: string,
    viewer: JwtUser,
    query: { from?: string; to?: string; clinicId?: string; currency?: string } = {},
    now: Date = new Date(),
  ): Promise<MoneyPositionResponse> {
    if (!canViewMoneyPosition(viewer)) {
      throw new ForbiddenException("You do not have permission to view the money position");
    }

    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, from, to } = resolveReportingRange(query.from, query.to, zone, now);
    const clinicId = query.clinicId?.trim() || undefined;
    const requestedCurrency = query.currency?.trim() || undefined;
    if (requestedCurrency && !isBaseCurrency(requestedCurrency)) {
      throw new BadRequestException("Invalid currency");
    }

    const clinic = clinicId
      ? await this.prisma.clinic.findFirst({
          where: { id: clinicId, tenantId },
          select: { id: true, defaultCurrency: true },
        })
      : null;
    if (clinicId && !clinic) {
      throw new NotFoundException("Clinic not found");
    }

    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, viewer);
    if (clinicId && scopeIds !== null && !scopeIds.includes(clinicId)) {
      throw new ForbiddenException("This clinic is outside your assigned scope");
    }

    let currency = requestedCurrency;
    if (!currency) {
      const fallback = clinic?.defaultCurrency?.trim();
      if (fallback) {
        currency = fallback;
      } else {
        const tenant = await this.prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { baseCurrency: true },
        });
        currency = tenant?.baseCurrency?.trim() || "EGP";
      }
    }

    // Inclusive calendar days -> a half-open [start, end) instant range so the last millisecond of `to` is not dropped.
    const endExclusive = new Date(end.getTime() + 1);
    const position = await readMoneyPosition(
      this.prisma,
      tenantId,
      { from: start, to: endExclusive },
      {
        ...(clinicId ? { clinicId } : scopeIds !== null ? { clinicIds: scopeIds } : {}),
        currency,
      },
    );

    return {
      ...position,
      from,
      to,
      timeZone: zone,
      clinicId: clinicId ?? null,
      source: "RevenueEntry",
      definitions: MONEY_POSITION_DEFINITIONS,
    };
  }

  private async safeEmployeeCount(tenantId: string): Promise<number> {
    try {
      return await this.prisma.employee.count({ where: { tenantId } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2021" || e.code === "P2022")) {
        return 0;
      }
      throw e;
    }
  }
}
