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
 * (profit-loss, performance, clinic breakdown, monthly series, branch P&L, operations),
 * exports (accountant export is branch-scoped; organisation export is owner/group-admin only).
 *
 * Known gaps observed in current code (asserted as-is below, labelled KNOWN GAP): the
 * patient-acquisition report endpoints take no viewer and stay tenant-wide; see the test
 * comments and the worker report for the other report surfaces that cannot be exercised
 * cheaply here (arAging, payouts — code inspection only).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, EncounterStatus, ExpenseStatus, Prisma, UserRole } from "@prisma/client";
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
  let caA: JwtUser;
  let bmA: JwtUser;
  let caB: JwtUser;
  let bmB: JwtUser;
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
    const groupRow = await mkUser("group", UserRole.GROUP_ADMIN);
    const recRow = await mkUser("rec", UserRole.RECEPTIONIST);
    const caARow = await mkUser("ca-a", UserRole.CLINIC_ADMIN);
    const bmARow = await mkUser("bm-a", UserRole.BRANCH_MANAGER);
    const caBRow = await mkUser("ca-b", UserRole.CLINIC_ADMIN);
    const bmBRow = await mkUser("bm-b", UserRole.BRANCH_MANAGER);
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
    group = jwtOf(groupRow, UserRole.GROUP_ADMIN);
    reception = jwtOf(recRow, UserRole.RECEPTIONIST);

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
  });

  after(async () => {
    if (tenantId) {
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

  it("KNOWN GAP (GM-03): patient-acquisition report endpoints ignore branch scope (no viewer parameter in code)", async () => {
    // reports.controller.ts calls these without the authenticated user:
    //   patientAcquisitionBreakdown(requireTenantId(user), from, to)
    //   patientAcquisitionPatients(requireTenantId(user), { ... })
    // So a branch-scoped CLINIC_ADMIN / BRANCH_MANAGER requesting this report sees the whole tenant.
    const breakdown = await reportsSvc.patientAcquisitionBreakdown(tenantId, from, to);
    assert.equal(breakdown.total, 2, "both branches' patients are counted for a tenant-wide call");
    const page = await reportsSvc.patientAcquisitionPatients(tenantId, { channel: "UNKNOWN", from, to, page: "1", pageSize: "50" });
    assert.deepEqual(page.items.map((x: { id: string }) => x.id).sort(), [p1, p2].sort(), "both branches' patients are listed");
  });
});
