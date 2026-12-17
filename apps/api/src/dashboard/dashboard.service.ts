import { Injectable } from "@nestjs/common";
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
import { PayrollExpensesService } from "../payroll/payroll-expenses.service";
import { PrismaService } from "../prisma/prisma.service";
import { canViewDashboardFinancialKpis, canViewDashboardHrKpis } from "./dashboard-kpi-policy";
import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import { bucketByDay, clampDays, trendDates } from "./dashboard-trend";
import { singleCurrencyTotal } from "../common/single-currency";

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
