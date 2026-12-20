/**
 * GM-03 / S22 R002 — branch-scope coverage for the two roles branch scope is claimed for:
 * CLINIC_ADMIN and BRANCH_MANAGER (see `common/clinic-scope.ts` CLINIC_SCOPE_ROLES).
 *
 * Real Postgres, real services, synthetic tenant:
 *   - branch A admin/manager are scoped to clinic c1 (ClinicAdminScope row only for c1)
 *   - branch B admin/manager are scoped to clinic c2 (ClinicAdminScope row only for c2)
 *   - GROUP_ADMIN and RECEPTIONIST have no ClinicAdminScope row and are tenant-wide by design
 *     (`fetchClinicScopeIds` returns null for any role outside CLINIC_SCOPE_ROLES).
 *
 * Covered: patients list/get/search, appointments list/get, encounters list/get, reports
 * (profit-loss, performance, clinic breakdown, monthly series, branch P&L, operations,
 * patient-acquisition breakdown + drill-down, arAging, payouts),
 * exports (payments + patient-acquisition report exports, accountant export; organisation
 * export is owner/group-admin only), and fail-closed empty scope (a branch-scoped role with
 * no ClinicAdminScope row sees no report rows at all).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  AppointmentStatus,
  ClaimBatchStatus,
  ClaimLineStatus,
  EmploymentType,
  EncounterStatus,
  ExpenseStatus,
  Prisma,
  UserRole,
} from "@prisma/client";
import { AppointmentsService } from "../appointments/appointments.service";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { DrugCatalogService } from "../clinical/drug-catalog.service";
import { RxSafetyCheckService } from "../clinical/rx-safety-check.service";
import { EncountersService } from "../encounters/encounters.service";
import { TenantExportService } from "../exports/tenant-export.service";
import { PatientsService } from "../patients/patients.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { AccountantExportService } from "../reports/accountant-export.service";
import { ReportsExportService } from "../reports/reports-export.service";
import { ReportsService } from "../reports/reports.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const navTabs = { assertViewTab: async () => undefined, assertMutateTab: async () => undefined, assertDeleteTab: async () => undefined } as never;

const patientsSvc = new PatientsService(p, {} as never, navTabs, {} as never, audit);
const appointmentsSvc = new AppointmentsService(
  p,
  { recordFreedSlot: async () => null } as never,
  {} as never,
  { isEnabled: async () => false } as never,
  {} as never,
  {} as never,
  { onCancelOrNoShow: async () => null, applyCreditIntents: async () => undefined } as never,
  { invalidateAndNotify: async () => undefined } as never,
  { emitStatusChange: async () => undefined } as never,
  { isEntitled: async () => false } as never,
  { settleAppointmentDepositsTx: async () => ({ outcome: "WAIT", settled: 0 }) } as never,
);
const encountersSvc = new EncountersService(
  p,
  patientsSvc,
  {} as never,
  { isEnabled: async () => false } as never,
  new DrugCatalogService(p),
  new RxSafetyCheckService(p),
  audit,
  { put: async () => undefined, deleteObject: async () => undefined } as never,
  {} as never,
  { shareAfterSignOff: async () => null } as never,
  { emitStatusChange: async () => undefined } as never,
  { enqueueProcessDocument: async () => undefined } as never,
);
const reportsSvc = new ReportsService(p, { ensureForRange: async () => undefined } as never);
const reportsExportSvc = new ReportsExportService(p, reportsSvc, audit);
const accountantExportSvc = new AccountantExportService(p, audit);
const tenantExportSvc = new TenantExportService(p);

const statusOf = (e: unknown): number => {
  const x = e as { getStatus?: () => number; status?: number };
  return x.getStatus?.() ?? x.status ?? 0;
};
const denied = (e: unknown): boolean => [403, 404].includes(statusOf(e));

describe("GM-03 branch scope for CLINIC_ADMIN / BRANCH_MANAGER (patients, appointments, encounters, reports, exports)", () => {
  const stamp = `${Date.now()}`.slice(-9);
  const from = "2027-02-01";
  const to = "2027-02-28";
  const asOf = "2027-03-01";
  const month = "2027-02";
  const feb = (day: number, hour = 10) => new Date(`2027-02-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00.000Z`);

  let tenantId = "";
  let c1 = "";
  let c2 = "";
  let p1 = "";
  let p2 = "";
  let enc1 = "";
  let enc2 = "";
  let apt1 = "";
  let apt2 = "";
  let payer1 = "";
  let payer2 = "";
  let kp1 = "";
  let kp2 = "";
  let kpNull = "";
  let stmt1 = "";
  let stmt2 = "";
  let pay1 = "";
  let pay2 = "";
  let caA: JwtUser;
  let bmA: JwtUser;
  let caB: JwtUser;
  let bmB: JwtUser;
  let bmNone: JwtUser;
  let group: JwtUser;
  let reception: JwtUser;

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (
      await prisma.tenant.create({
        data: { name: `W106 branch scope ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId },
      })
    ).id;
    const mkClinic = async (tag: string) =>
      (
        await prisma.clinic.create({
          data: {
            tenantId,
            nameEn: `W106 ${tag} ${stamp}`,
            nameAr: "فرع",
            country: base.country,
            city: base.city,
            addressEn: "Street",
            addressAr: "شارع",
            locationUrl: "https://maps.example/w106",
            timezone: base.timezone,
            phone: base.phone,
            email: `w106.${tag}.${stamp}@example.com`,
            licenseNumber: `W106-${tag}-${stamp}`,
            defaultCurrency: base.defaultCurrency,
          },
        })
      ).id;
    c1 = await mkClinic("c1");
    c2 = await mkClinic("c2");

    const mkUser = (tag: string, role: UserRole) =>
      prisma.user.create({
        data: { tenantId, email: `w106.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `W106 ${tag}`, role },
      });
    const jwtOf = (u: { id: string; email: string }, role: UserRole): JwtUser =>
      ({ userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false }) as JwtUser;

    const doc = await mkUser("doc", UserRole.PHYSICIAN);
    const doc2 = await mkUser("doc2", UserRole.PHYSICIAN);
    const groupRow = await mkUser("group", UserRole.GROUP_ADMIN);
    const recRow = await mkUser("rec", UserRole.RECEPTIONIST);
    const caARow = await mkUser("ca-a", UserRole.CLINIC_ADMIN);
    const bmARow = await mkUser("bm-a", UserRole.BRANCH_MANAGER);
    const caBRow = await mkUser("ca-b", UserRole.CLINIC_ADMIN);
    const bmBRow = await mkUser("bm-b", UserRole.BRANCH_MANAGER);
    const bmNoneRow = await mkUser("bm-none", UserRole.BRANCH_MANAGER);
    // Branch A admins/managers see c1 only; branch B admins/managers see c2 only.
    await prisma.clinicAdminScope.createMany({
      data: [
        { tenantId, userId: caARow.id, clinicId: c1 },
        { tenantId, userId: bmARow.id, clinicId: c1 },
        { tenantId, userId: caBRow.id, clinicId: c2 },
        { tenantId, userId: bmBRow.id, clinicId: c2 },
      ],
    });
    caA = jwtOf(caARow, UserRole.CLINIC_ADMIN);
    bmA = jwtOf(bmARow, UserRole.BRANCH_MANAGER);
    caB = jwtOf(caBRow, UserRole.CLINIC_ADMIN);
    bmB = jwtOf(bmBRow, UserRole.BRANCH_MANAGER);
    // BRANCH_MANAGER with no ClinicAdminScope row: must be fail-closed (sees nothing), never tenant-wide.
    bmNone = jwtOf(bmNoneRow, UserRole.BRANCH_MANAGER);
    group = jwtOf(groupRow, UserRole.GROUP_ADMIN);
    reception = jwtOf(recRow, UserRole.RECEPTIONIST);

    // The payouts report links doctor statements to a branch through the doctor's HR record.
    await prisma.employee.createMany({
      data: [
        {
          tenantId,
          clinicId: c1,
          employeeNumber: `W106-D1-${stamp}`,
          firstNameEn: "Doc",
          lastNameEn: "One",
          phone: "+201000000001",
          jobTitle: "Physician",
          employmentType: EmploymentType.FULL_TIME,
          hireDate: new Date("2027-01-01"),
          salaryBase: 0,
          userId: doc.id,
        },
        {
          tenantId,
          clinicId: c2,
          employeeNumber: `W106-D2-${stamp}`,
          firstNameEn: "Doc",
          lastNameEn: "Two",
          phone: "+201000000002",
          jobTitle: "Physician",
          employmentType: EmploymentType.FULL_TIME,
          hireDate: new Date("2027-01-01"),
          salaryBase: 0,
          userId: doc2.id,
        },
      ],
    });

    const mkPatient = async (tag: string, homeBranchId: string, lastEn: string, phone: string) =>
      (
        await prisma.patient.create({
          data: {
            tenantId,
            mrn: `W106-${tag}-${stamp}`,
            firstNameEn: "Branchprobe",
            lastNameEn: lastEn,
            gender: "UNKNOWN",
            phone,
            homeBranchId,
            createdAt: feb(15),
          },
        })
      ).id;
    p1 = await mkPatient("A", c1, "Alphaonly", `+20106${stamp.slice(0, 7)}1`);
    p2 = await mkPatient("B", c2, "Betaonly", `+20106${stamp.slice(0, 7)}2`);

    const mkEnc = (clinicId: string, patientId: string, finalizedHour: number) =>
      prisma.encounter
        .create({
          data: {
            tenantId,
            clinicId,
            patientId,
            clinicianId: doc.id,
            visitType: "CONSULTATION",
            status: EncounterStatus.FINALIZED,
            finalizedAt: feb(15, finalizedHour),
            visitFeeAmount: 100,
            visitFeeCurrency: "EGP",
          } as never,
        })
        .then((e) => e.id);
    enc1 = await mkEnc(c1, p1, 10);
    enc2 = await mkEnc(c2, p2, 11);

    const mkApt = (clinicId: string, patientId: string, startsHour: number) =>
      prisma.appointment
        .create({
          data: {
            tenantId,
            clinicId,
            patientId,
            clinicianId: doc.id,
            startsAt: feb(15, startsHour),
            endsAt: feb(15, startsHour + 1),
            feeAmount: new Prisma.Decimal("300"),
            status: AppointmentStatus.CONFIRMED,
          },
        })
        .then((a) => a.id);
    apt1 = await mkApt(c1, p1, 10);
    apt2 = await mkApt(c2, p2, 11);

    const mkRevenue = (clinicId: string, netAmount: number) =>
      prisma.revenueEntry.create({
        data: {
          tenantId,
          clinicId,
          category: "VISIT_FEE",
          grossAmount: netAmount,
          taxAmount: 0,
          netAmount,
          currency: "EGP",
          postedAt: feb(15),
          status: "POSTED",
        },
      });
    await mkRevenue(c1, 111);
    await mkRevenue(c2, 222);

    await prisma.expense.create({
      data: { tenantId, clinicId: c1, category: "RENT", amount: 50, currency: "EGP", incurredAt: feb(15), status: ExpenseStatus.APPROVED },
    });
    await prisma.expense.create({
      data: { tenantId, clinicId: c2, category: "RENT", amount: 60, currency: "EGP", incurredAt: feb(15), status: ExpenseStatus.APPROVED },
    });

    // --- AR aging: one open claim line per branch (different payers, so rows reveal the branch) ---
    const mkPayer = async (tag: string) =>
      (await prisma.payerCompany.create({ data: { tenantId, nameEn: `W106 payer ${tag} ${stamp}`, nameAr: "جهة" } })).id;
    payer1 = await mkPayer("one");
    payer2 = await mkPayer("two");
    const mkOpenClaim = async (tag: string, clinicId: string, patientId: string, payerId: string, amount: number) => {
      const inv = await prisma.invoice.create({
        data: {
          tenantId,
          clinicId,
          patientId,
          payerCompanyId: payerId,
          invoiceNumber: `W106-INV-${tag}-${stamp}`,
          issueDate: feb(10),
          currency: "EGP",
          backgroundColor: "#fff",
          sectionsSnapshot: {},
          patientName: "Branchprobe",
          clinicNameEn: "W106 clinic",
          clinicNameAr: "عيادة",
          clinicAddressEn: "Street",
          clinicAddressAr: "شارع",
          clinicPhone: "+201000000000",
          clinicEmail: `w106.${tag}.${stamp}@example.com`,
          clinicLicenseNumber: `W106-${tag}-${stamp}`,
          vatPercentSnapshot: new Prisma.Decimal(0),
        },
      });
      const batch = await prisma.claimBatch.create({
        data: {
          tenantId,
          payerCompanyId: payerId,
          periodFrom: new Date("2027-02-01"),
          periodTo: new Date("2027-02-28"),
          status: ClaimBatchStatus.SUBMITTED,
          currency: "EGP",
          submittedAt: feb(11),
        },
      });
      await prisma.claimLine.create({
        data: {
          tenantId,
          batchId: batch.id,
          invoiceId: inv.id,
          patientId,
          externalRef: inv.invoiceNumber,
          amountClaimed: new Prisma.Decimal(amount),
          amountCopay: new Prisma.Decimal(0),
          status: ClaimLineStatus.SUBMITTED,
        },
      });
    };
    await mkOpenClaim("A", c1, p1, payer1, 500);
    await mkOpenClaim("B", c2, p2, payer2, 900);

    // --- payouts: Kiorly payouts per branch (+ one unattributed) and doctors' statements ---
    kp1 = (await prisma.kiorlyPayout.create({ data: { tenantId, clinicId: c1, payoutRef: `W106-KP1-${stamp}`, amount: 40, currency: "EGP", paidAt: feb(16) } })).id;
    kp2 = (await prisma.kiorlyPayout.create({ data: { tenantId, clinicId: c2, payoutRef: `W106-KP2-${stamp}`, amount: 70, currency: "EGP", paidAt: feb(16) } })).id;
    kpNull = (await prisma.kiorlyPayout.create({ data: { tenantId, clinicId: null, payoutRef: `W106-KPN-${stamp}`, amount: 55, currency: "EGP", paidAt: feb(16) } })).id;
    stmt1 = (await prisma.doctorStatement.create({ data: { tenantId, clinicianId: doc.id, periodKey: "2027-02", currency: "EGP", totalsJson: { netPayable: 200 }, status: "PAID", paidAt: feb(17) } })).id;
    stmt2 = (await prisma.doctorStatement.create({ data: { tenantId, clinicianId: doc2.id, periodKey: "2027-02", currency: "EGP", totalsJson: { netPayable: 300 }, status: "PAID", paidAt: feb(17) } })).id;

    // --- payments export: one payment per branch ---
    pay1 = (await prisma.billingPayment.create({ data: { tenantId, clinicId: c1, patientId: p1, totalAmount: new Prisma.Decimal(111), currency: "EGP", createdAt: feb(18, 9) } })).id;
    pay2 = (await prisma.billingPayment.create({ data: { tenantId, clinicId: c2, patientId: p2, totalAmount: new Prisma.Decimal(222), currency: "EGP", createdAt: feb(18, 10) } })).id;
  });

  after(async () => {
    if (tenantId) {
      // KiorlyPayout and DoctorStatement have no tenant relation: clean them up explicitly.
      await prisma.kiorlyPayout.deleteMany({ where: { tenantId } }).catch(() => undefined);
      await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("patients: list, get and search only see the caller's branch for scoped CLINIC_ADMIN / BRANCH_MANAGER", async () => {
    const cases: [JwtUser, string, string][] = [
      [caA, p1, p2],
      [bmA, p1, p2],
      [caB, p2, p1],
      [bmB, p2, p1],
    ];
    for (const [u, own, other] of cases) {
      const list = await patientsSvc.listPaginated(tenantId, { page: "1", pageSize: "50" }, u);
      const ids = list.items.map((x) => x.id);
      assert.ok(ids.includes(own), `${u.role} ${u.email} must list own-branch patient`);
      assert.ok(!ids.includes(other), `${u.role} ${u.email} must not list the other branch's patient: ${ids.join(",")}`);
      assert.equal((await patientsSvc.getById(tenantId, own, u)).id, own);
      await assert.rejects(() => patientsSvc.getById(tenantId, other, u), denied, "other branch patient read");

      // Search is the same `listPaginated` path the front-desk quick search uses (`quickSearch` passes {search}).
      const otherSearch = await patientsSvc.listPaginated(tenantId, { search: other === p2 ? "Betaonly" : "Alphaonly", page: "1", pageSize: "8" }, u);
      assert.deepEqual(otherSearch.items, [], "search must not reveal the other branch's patient");
      const ownSearch = await patientsSvc.listPaginated(tenantId, { search: own === p1 ? "Alphaonly" : "Betaonly", page: "1", pageSize: "8" }, u);
      assert.ok(ownSearch.items.some((x) => x.id === own), "search must still find own-branch patient");
    }
  });

  it("patients: non-branch roles (RECEPTIONIST, GROUP_ADMIN) stay tenant-wide", async () => {
    for (const u of [reception, group]) {
      const ids = (await patientsSvc.listPaginated(tenantId, { page: "1", pageSize: "50" }, u)).items.map((x) => x.id);
      assert.ok(ids.includes(p1) && ids.includes(p2), `${u.role} sees both branches`);
      assert.equal((await patientsSvc.getById(tenantId, p2, u)).id, p2);
      const found = await patientsSvc.listPaginated(tenantId, { search: "Betaonly", page: "1", pageSize: "8" }, u);
      assert.deepEqual(found.items.map((x) => x.id), [p2]);
    }
  });

  it("appointments: list and getById are branch-scoped for scoped CLINIC_ADMIN / BRANCH_MANAGER", async () => {
    const cases: [JwtUser, string, string, string][] = [
      [caA, apt1, apt2, c2],
      [bmA, apt1, apt2, c2],
      [caB, apt2, apt1, c1],
      [bmB, apt2, apt1, c1],
    ];
    for (const [u, own, other, otherClinic] of cases) {
      const listed = await appointmentsSvc.list(tenantId, "1", "50", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, u);
      const ids = listed.items.map((a) => a.id);
      assert.ok(ids.includes(own) && !ids.includes(other), `${u.role} appointment list: ${ids.join(",")}`);
      assert.equal((await appointmentsSvc.getById(tenantId, own, u)).id, own);
      await assert.rejects(() => appointmentsSvc.getById(tenantId, other, u), denied, "other branch appointment read");
      // An explicit clinicId for the other branch is not a way around the scope: empty page.
      const filtered = await appointmentsSvc.list(tenantId, "1", "50", undefined, undefined, undefined, undefined, undefined, undefined, otherClinic, undefined, undefined, undefined, undefined, u);
      assert.deepEqual(filtered.items, [], "explicit out-of-scope clinicId must return an empty page");
    }
    const all = await appointmentsSvc.list(tenantId, "1", "50", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, reception);
    const allIds = all.items.map((a) => a.id);
    assert.ok(allIds.includes(apt1) && allIds.includes(apt2), "RECEPTIONIST is tenant-wide");
    assert.equal((await appointmentsSvc.getById(tenantId, apt2, reception)).id, apt2);
  });

  it("encounters: list and getById are branch-scoped for scoped CLINIC_ADMIN / BRANCH_MANAGER", async () => {
    const cases: [JwtUser, string, string][] = [
      [caA, enc1, enc2],
      [bmA, enc1, enc2],
      [caB, enc2, enc1],
      [bmB, enc2, enc1],
    ];
    for (const [u, own, other] of cases) {
      const listed = await encountersSvc.listForTenant(tenantId, undefined, undefined, undefined, undefined, "1", "50", undefined, undefined, u);
      const ids = listed.items.map((e) => e.id);
      assert.ok(ids.includes(own) && !ids.includes(other), `${u.role} encounter list: ${ids.join(",")}`);
      assert.equal((await encountersSvc.getById(tenantId, own, u)).id, own);
      await assert.rejects(() => encountersSvc.getById(tenantId, other, u), denied, "other branch encounter read");
    }
    const all = await encountersSvc.listForTenant(tenantId, undefined, undefined, undefined, undefined, "1", "50", undefined, undefined, reception);
    const allIds = all.items.map((e) => e.id);
    assert.ok(allIds.includes(enc1) && allIds.includes(enc2), "RECEPTIONIST is tenant-wide");
    assert.equal((await encountersSvc.getById(tenantId, enc2, reception)).id, enc2);
  });

  it("reports: profit-loss, performance, clinic breakdown, monthly series, branch P&L and operations only cover the scoped branch", async () => {
    for (const u of [caA, bmA]) {
      const pl = await reportsSvc.profitLoss(tenantId, from, to, undefined, u);
      assert.equal(pl.revenue, 111, `${u.role} profit-loss revenue excludes branch B`);
      assert.equal(pl.expenses, 50, `${u.role} profit-loss expenses exclude branch B`);
      assert.equal((await reportsSvc.profitLoss(tenantId, from, to, c1, u)).revenue, 111, "explicit own clinic allowed");
      await assert.rejects(() => reportsSvc.profitLoss(tenantId, from, to, c2, u), denied, "explicit other clinic denied");

      const perf = await reportsSvc.performanceSummary(tenantId, from, to, undefined, u);
      assert.equal(perf.visits, 1, `${u.role} performance visits`);
      assert.equal(perf.newPatients, 1, `${u.role} performance new patients`);
      await assert.rejects(() => reportsSvc.performanceSummary(tenantId, from, to, c2, u), denied);

      const cb = await reportsSvc.clinicBreakdown(tenantId, from, to, u);
      assert.deepEqual(cb.items.map((x) => x.clinicId), [c1], `${u.role} clinic breakdown`);
      const monthly = await reportsSvc.monthlySeries(tenantId, from, to, undefined, u);
      assert.equal(monthly.items.reduce((s, i) => s + i.visits, 0), 1, `${u.role} monthly series visits`);
      const bpl = await reportsSvc.branchPl(tenantId, from, to, u);
      assert.deepEqual(bpl.branches.map((b) => b.clinicId), [c1], `${u.role} branch P&L`);

      const ops = await reportsSvc.operationsReport(tenantId, from, to, undefined, u);
      assert.equal(ops.appointmentCount, 1, `${u.role} operations report uses only own branch`);
      await assert.rejects(() => reportsSvc.operationsReport(tenantId, from, to, c2, u), denied, "operations report explicit other clinic denied");
    }

    // GROUP_ADMIN is not branch-scoped.
    assert.equal((await reportsSvc.profitLoss(tenantId, from, to, undefined, group)).revenue, 333);
    assert.equal((await reportsSvc.profitLoss(tenantId, from, to, undefined, group)).expenses, 110);
    const allPerf = await reportsSvc.performanceSummary(tenantId, from, to, undefined, group);
    assert.equal(allPerf.visits, 2);
    assert.equal(allPerf.newPatients, 2);
    const allCb = await reportsSvc.clinicBreakdown(tenantId, from, to, group);
    assert.deepEqual(allCb.items.map((x) => x.clinicId).sort(), [c1, c2].sort());
  });

  it("exports: accountant export is branch-scoped; organisation export is owner/GROUP_ADMIN only (not branch-scoped)", async () => {
    for (const u of [caA, bmA]) {
      const own = await accountantExportSvc.export(tenantId, u, { clinicId: c1, month });
      assert.ok(own.filename.includes(c1.slice(-6)), `own branch export: ${own.filename}`);
      await assert.rejects(() => accountantExportSvc.export(tenantId, u, { clinicId: c2, month }), denied, "other branch accountant export");
      // Tenant-wide organisation export is role-gated (owner / GROUP_ADMIN) before any branch logic; branch roles are refused.
      await assert.rejects(() => tenantExportSvc.requestTenantExport(tenantId, u), (e: unknown) => statusOf(e) === 403, "organisation export refused for branch role");
      await assert.rejects(() => tenantExportSvc.requestPatientExport(tenantId, u, p1), (e: unknown) => statusOf(e) === 403, "patient export refused for branch role");
    }
    // GROUP_ADMIN is tenant-wide for the branch-parametrised accountant export.
    const groupOwn = await accountantExportSvc.export(tenantId, group, { clinicId: c2, month });
    assert.ok(groupOwn.filename.includes(c2.slice(-6)));
  });

  it("patient acquisition: breakdown and patient drill-down only cover the caller's branch", async () => {
    const cases: [JwtUser, string, string][] = [
      [caA, p1, p2],
      [bmA, p1, p2],
      [caB, p2, p1],
      [bmB, p2, p1],
    ];
    for (const [u, own, other] of cases) {
      const breakdown = await reportsSvc.patientAcquisitionBreakdown(tenantId, from, to, u);
      assert.equal(breakdown.total, 1, `${u.role} acquisition breakdown counts own branch only`);
      assert.deepEqual(breakdown.items, [{ channel: "UNKNOWN", count: 1, sharePercent: 100 }]);

      const page = await reportsSvc.patientAcquisitionPatients(
        tenantId,
        { channel: "UNKNOWN", from, to, page: "1", pageSize: "50" },
        u,
      );
      assert.deepEqual(page.items.map((x: { id: string }) => x.id), [own], `${u.role} acquisition patients list`);

      // A branch-name filter naming the other branch cannot widen the scope.
      const otherBranchName = other === p2 ? "W106 c2" : "W106 c1";
      const filtered = await reportsSvc.patientAcquisitionPatients(
        tenantId,
        { channel: "UNKNOWN", from, to, branch: otherBranchName, page: "1", pageSize: "50" },
        u,
      );
      assert.deepEqual(filtered.items, [], `${u.role} cannot filter into the other branch`);
    }
    for (const u of [group, reception]) {
      const breakdown = await reportsSvc.patientAcquisitionBreakdown(tenantId, from, to, u);
      assert.equal(breakdown.total, 2, `${u.role} stays tenant-wide`);
      const page = await reportsSvc.patientAcquisitionPatients(
        tenantId,
        { channel: "UNKNOWN", from, to, page: "1", pageSize: "50" },
        u,
      );
      assert.deepEqual(page.items.map((x: { id: string }) => x.id).sort(), [p1, p2].sort());
    }
    // Internal / unauthenticated callers (no viewer) keep their tenant-wide meaning.
    assert.equal((await reportsSvc.patientAcquisitionBreakdown(tenantId, from, to)).total, 2);
  });

  it("arAging: open claim lines are scoped through their invoice's branch", async () => {
    const cases: [JwtUser, string, string, number][] = [
      [caA, payer1, payer2, 500],
      [bmA, payer1, payer2, 500],
      [caB, payer2, payer1, 900],
      [bmB, payer2, payer1, 900],
    ];
    for (const [u, ownPayer, otherPayer, ownTotal] of cases) {
      const aging = await reportsSvc.arAging(tenantId, asOf, u);
      assert.deepEqual(aging.rows.map((r) => r.payerCompanyId), [ownPayer], `${u.role} arAging rows`);
      assert.equal(aging.grandTotal, ownTotal, `${u.role} arAging total`);
      assert.ok(!aging.rows.some((r) => r.payerCompanyId === otherPayer));
      assert.equal(aging.reconcilesWithClaimLines, true, `${u.role} reconciles within its scope`);
      assert.equal(aging.openClaimLineTotal, ownTotal);
    }
    for (const u of [group, reception]) {
      const aging = await reportsSvc.arAging(tenantId, asOf, u);
      assert.deepEqual(aging.rows.map((r) => r.payerCompanyId).sort(), [payer1, payer2].sort(), `${u.role} sees both branches`);
      assert.equal(aging.grandTotal, 1400);
      assert.equal(aging.reconcilesWithClaimLines, true);
    }
  });

  it("payouts: Kiorly payouts and doctor statements only cover the caller's branch", async () => {
    const cases: [JwtUser, string, number, string, number][] = [
      [caA, kp1, 40, stmt1, 200],
      [bmA, kp1, 40, stmt1, 200],
      [caB, kp2, 70, stmt2, 300],
      [bmB, kp2, 70, stmt2, 300],
    ];
    for (const [u, ownKp, ownKpAmount, ownStmt, ownStmtAmount] of cases) {
      const report = await reportsSvc.payouts(tenantId, from, to, u);
      assert.deepEqual(report.kiorlyPayouts.map((x) => x.id), [ownKp], `${u.role} Kiorly payouts`);
      assert.ok(!report.kiorlyPayouts.some((x) => x.id === kpNull), "unattributed payout is hidden from scoped roles");
      assert.deepEqual(report.doctorPayouts.map((x) => x.id), [ownStmt], `${u.role} doctor payouts`);
      assert.equal(report.totals.kiorly, ownKpAmount);
      assert.equal(report.totals.doctor, ownStmtAmount);
      assert.equal(report.totals.combined, ownKpAmount + ownStmtAmount);
    }
    for (const u of [group, reception]) {
      const report = await reportsSvc.payouts(tenantId, from, to, u);
      assert.deepEqual(report.kiorlyPayouts.map((x) => x.id).sort(), [kp1, kp2, kpNull].sort(), `${u.role} sees all Kiorly payouts`);
      assert.deepEqual(report.doctorPayouts.map((x) => x.id).sort(), [stmt1, stmt2].sort(), `${u.role} sees all statements`);
      assert.equal(report.totals.kiorly, 165);
      assert.equal(report.totals.doctor, 500);
      assert.equal(report.totals.combined, 665);
    }
  });

  it("exports: payments and patient-acquisition exports honour branch scope; explicit other-branch clinicId is refused", async () => {
    const cases: [JwtUser, string, string, string, string][] = [
      [caA, pay1, pay2, c1, c2],
      [bmA, pay1, pay2, c1, c2],
      [caB, pay2, pay1, c2, c1],
      [bmB, pay2, pay1, c2, c1],
    ];
    for (const [u, ownPay, otherPay, ownClinic, otherClinic] of cases) {
      const rows = await reportsExportSvc.buildRows(tenantId, "payments", from, to, undefined, u);
      assert.deepEqual(rows.map((r) => r.paymentId), [ownPay], `${u.role} payments export rows`);
      assert.ok(rows.every((r) => r.clinicId === ownClinic), `${u.role} export rows carry own clinic`);
      assert.ok(!rows.some((r) => r.paymentId === otherPay), `${u.role} export hides other branch payment`);
      await assert.rejects(
        () => reportsExportSvc.buildRows(tenantId, "payments", from, to, otherClinic, u),
        denied,
        `${u.role} explicit other-branch clinicId must be refused`,
      );

      const acqRows = await reportsExportSvc.buildRows(tenantId, "patient-acquisition", from, to, undefined, u);
      assert.deepEqual(acqRows.map((r) => r.count), [1], `${u.role} patient-acquisition export counts own branch only`);
    }
    for (const u of [group, reception]) {
      const rows = await reportsExportSvc.buildRows(tenantId, "payments", from, to, undefined, u);
      assert.deepEqual(rows.map((r) => r.paymentId).sort(), [pay1, pay2].sort(), `${u.role} payments export is tenant-wide`);
      const acqRows = await reportsExportSvc.buildRows(tenantId, "patient-acquisition", from, to, undefined, u);
      assert.deepEqual(acqRows.map((r) => r.count), [2], `${u.role} patient-acquisition export is tenant-wide`);
    }

    // End-to-end export(): CLINIC_ADMIN passes the default money gate; rows are scoped and an out-of-scope clinicId is refused
    // before anything is written. (BRANCH_MANAGER's default money-visibility gate is a separate RBAC check.)
    const ownExport = await reportsExportSvc.export(tenantId, "payments", "xlsx", from, to, undefined, caA);
    assert.ok(ownExport.rowCount >= 1, "own-branch payments export produces rows");
    const acqExport = await reportsExportSvc.export(tenantId, "patient-acquisition", "xlsx", from, to, undefined, caA);
    assert.equal(acqExport.rowCount, 1);
    const auditBefore = await prisma.auditLog.count({ where: { tenantId, action: "reports.export_downloaded" } });
    await assert.rejects(
      () => reportsExportSvc.export(tenantId, "payments", "xlsx", from, to, c2, caA),
      denied,
      "export refuses explicit other-branch clinicId",
    );
    assert.equal(
      await prisma.auditLog.count({ where: { tenantId, action: "reports.export_downloaded" } }),
      auditBefore,
      "a refused export leaves no audit row",
    );
  });

  it("empty scope: a BRANCH_MANAGER with no ClinicAdminScope row sees nothing (fail closed) and non-scoped roles are unaffected", async () => {
    assert.equal((await reportsSvc.profitLoss(tenantId, from, to, undefined, bmNone)).revenue, 0);
    assert.equal((await reportsSvc.profitLoss(tenantId, from, to, undefined, bmNone)).expenses, 0);
    const perf = await reportsSvc.performanceSummary(tenantId, from, to, undefined, bmNone);
    assert.equal(perf.visits, 0);
    assert.equal(perf.newPatients, 0);
    assert.equal(perf.appointmentsCompleted, 0);
    assert.deepEqual((await reportsSvc.clinicBreakdown(tenantId, from, to, bmNone)).items, []);
    const monthly = await reportsSvc.monthlySeries(tenantId, from, to, undefined, bmNone);
    assert.equal(monthly.items.reduce((s, i) => s + i.visits, 0), 0);
    assert.equal(monthly.items.reduce((s, i) => s + i.newPatients, 0), 0);
    const opAcq = await reportsSvc.operationAcquisitionRevenue(tenantId, from, to, undefined, undefined, bmNone);
    assert.equal(opAcq.totalOperations, 0);
    assert.deepEqual(opAcq.items, []);
    const encAcq = await reportsSvc.encounterAcquisitionRevenue(tenantId, from, to, undefined, bmNone);
    assert.equal(encAcq.totalEncounters, 0);
    assert.deepEqual(encAcq.items, []);
    const acq = await reportsSvc.patientAcquisitionBreakdown(tenantId, from, to, bmNone);
    assert.equal(acq.total, 0);
    assert.deepEqual(acq.items, []);
    const acqPage = await reportsSvc.patientAcquisitionPatients(
      tenantId,
      { channel: "UNKNOWN", from, to, page: "1", pageSize: "50" },
      bmNone,
    );
    assert.deepEqual(acqPage.items, []);
    assert.equal((await reportsSvc.operationsReport(tenantId, from, to, undefined, bmNone)).appointmentCount, 0);
    const aging = await reportsSvc.arAging(tenantId, asOf, bmNone);
    assert.deepEqual(aging.rows, []);
    assert.equal(aging.grandTotal, 0);
    assert.equal(aging.openClaimLineTotal, 0);
    const payouts = await reportsSvc.payouts(tenantId, from, to, bmNone);
    assert.deepEqual(payouts.kiorlyPayouts, []);
    assert.deepEqual(payouts.doctorPayouts, []);
    assert.equal(payouts.totals.kiorly, 0);
    assert.equal(payouts.totals.doctor, 0);
    assert.equal(payouts.totals.combined, 0);
    const bpl = await reportsSvc.branchPl(tenantId, from, to, bmNone);
    assert.deepEqual(bpl.branches, []);
    assert.equal(bpl.totals.revenue, 0);
    assert.deepEqual(await reportsExportSvc.buildRows(tenantId, "payments", from, to, undefined, bmNone), []);
    const acqExport = await reportsExportSvc.buildRows(tenantId, "patient-acquisition", from, to, undefined, bmNone);
    assert.ok(acqExport.every((r) => r.count === undefined), "empty-scope acquisition export has no patient counts");

    // Non-scoped roles keep the tenant-wide view.
    assert.equal((await reportsSvc.profitLoss(tenantId, from, to, undefined, group)).revenue, 333);
    assert.equal((await reportsSvc.branchPl(tenantId, from, to, group)).branches.length, 2);
  });
});
