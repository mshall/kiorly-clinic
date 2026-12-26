import { Injectable } from "@nestjs/common";
import { EmployeeRecordStatus, ExpenseStatus, Prisma } from "@prisma/client";
import { effectiveEmployeeSalaryCurrency } from "../common/employee-salary-currency";
import { PrismaService } from "../prisma/prisma.service";
import { assertPostingAllowed, type PeriodGuardDb } from "../platform/adapters/accounting-period/accounting-period-guard";

export const PAYROLL_EXPENSE_CATEGORY = "PAYROLL";

function listPayrollMonths(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number) as [number, number];
  const last = to.slice(0, 7);
  for (let key = from.slice(0, 7); key <= last; key = `${y}-${String(m).padStart(2, "0")}`) {
    out.push(key);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

function monthBounds(payrollMonth: string): { start: Date; end: Date; incurredAt: Date } {
  const [y, mo] = payrollMonth.split("-").map((x) => Number.parseInt(x, 10));
  const start = new Date(y, mo - 1, 1, 0, 0, 0, 0);
  const end = new Date(y, mo, 0, 23, 59, 59, 999);
  return { start, end, incurredAt: start };
}

@Injectable()
export class PayrollExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  /** `from` / `to` are the report period as calendar dates in the business zone. */
  async ensureForRange(
    tenantId: string,
    from: string,
    to: string,
    scopeClinicIds: string[] | null,
  ): Promise<void> {
    for (const payrollMonth of listPayrollMonths(from, to)) {
      await this.ensureForMonth(tenantId, payrollMonth, scopeClinicIds);
    }
  }

  async ensureForMonth(tenantId: string, payrollMonth: string, scopeClinicIds: string[] | null): Promise<void> {
    const { start, end, incurredAt } = monthBounds(payrollMonth);
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { baseCurrency: true },
    });
    const orgBaseCurrency = effectiveEmployeeSalaryCurrency(null, tenant?.baseCurrency ?? "AED");
    const clinicFilter: Prisma.EmployeeWhereInput =
      scopeClinicIds != null ? { clinicId: { in: scopeClinicIds } } : {};

    const employees = await this.prisma.employee.findMany({
      where: {
        tenantId,
        deletedAt: null,
        recordStatus: EmployeeRecordStatus.ACTIVE,
        salaryBase: { gt: 0 },
        hireDate: { lte: end },
        OR: [{ resignationDate: null }, { resignationDate: { gte: start } }],
        ...clinicFilter,
      },
    });

    const activeIds = employees.map((e) => e.id);

    for (const emp of employees) {
      const vendorName = `Salary — ${emp.firstNameEn} ${emp.lastNameEn}`.trim();
      const currency = effectiveEmployeeSalaryCurrency(emp.salaryCurrency, orgBaseCurrency);
      // D-FIN-PERIOD-CLOSE-1 U2: closed-period guard before a payroll expense row is written.
      await assertPostingAllowed(this.prisma as unknown as PeriodGuardDb, {
        tenantId, ledgerId: emp.clinicId, occurredAt: incurredAt, intent: "POST", writeSite: "payroll.expense.upsert",
        systemJob: "payroll-expenses", amountMinor: Math.round(Number(emp.salaryBase) * 100),
      });
      await this.prisma.expense.upsert({
        where: {
          tenantId_employeeId_payrollMonth: {
            tenantId,
            employeeId: emp.id,
            payrollMonth,
          },
        },
        create: {
          tenantId,
          clinicId: emp.clinicId,
          category: PAYROLL_EXPENSE_CATEGORY,
          vendorName,
          amount: emp.salaryBase,
          currency,
          incurredAt,
          status: ExpenseStatus.APPROVED,
          employeeId: emp.id,
          payrollMonth,
        },
        update: {
          clinicId: emp.clinicId,
          vendorName,
          amount: emp.salaryBase,
          currency,
          status: ExpenseStatus.APPROVED,
        },
      });
    }

    const pruneWhere = {
      tenantId,
      payrollMonth,
      category: PAYROLL_EXPENSE_CATEGORY,
      employeeId: { not: null },
      ...(scopeClinicIds != null ? { clinicId: { in: scopeClinicIds } } : {}),
      ...(activeIds.length ? { NOT: { employeeId: { in: activeIds } } } : {}),
    };
    const pruneCandidates = await this.prisma.expense.findMany({ where: pruneWhere, select: { id: true, clinicId: true, incurredAt: true }, take: 50 });
    for (const c of pruneCandidates) {
      await assertPostingAllowed(this.prisma as unknown as PeriodGuardDb, {
        tenantId, ledgerId: c.clinicId, occurredAt: c.incurredAt, intent: "DELETE", writeSite: "payroll.expense.prune",
        systemJob: "payroll-expenses", entryRef: c.id,
      });
    }
    await this.prisma.expense.deleteMany({ where: pruneWhere });
  }
}
