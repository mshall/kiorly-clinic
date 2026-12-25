/**
 * G01 S15 FG-05 (W521): the accrued practitioner share figure of the owner summary, on real Postgres. Organisation A, EGP, February 2027, collected basis.
 * Rules: A 40 % (50 % for procedures), B room rental 2000, C 150 per visit, D no rule, E no rule.
 *   A  a1 general 500.00 and a refund of 100.00 on the same visit, a2 procedure 1000.00            -> 40 % of 400 + 50 % of 1000 = 660.00
 *   B  b1 3000.00                                                                                 -> keeps 3000, pays 2000 rental = 1000.00
 *   C  c1 500.00, c2 400.00 then refunded 400.00                                                  -> one visit stayed paid = 150.00
 *   D  d1 200.00, no rule                                                                          -> 0.00 (the clinic keeps 200.00, reported apart)
 *   E  an AED 77.00 row (other currency)                                                           -> not in an EGP figure
 *   also: a collected row with no doctor 80.00; a RECEIVABLE 300.00, a rejected transfer 250.00, a March row 999.00 and a January row that never count
 *   nothing on a statement: 660 + 1000 + 150 + 0 = 1810.00
 *   A approved (locked 660.00): 1150.00 ; 100.00 more collected for A afterwards (40 % = 40.00): 1190.00
 *   B approved and paid (locked 1000.00): 190.00 ; a 150.00 refund for A drops A's live share to 640.00, below its locked 660.00: A accrues 0, total 150.00
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, Prisma, RevenueStatus, TransferVerificationStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { postRevenue } from "../compliance/post-revenue";
import { resolveMarketForTenant } from "../markets/market-resolver";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { PractitionerDuesAccruedService } from "../revenue-share/g01-w521-practitioner-dues-accrued.contract";
import { periodRange } from "../revenue-share/revenue-share-engine";
import { RevenueShareService } from "../revenue-share/revenue-share.service";
import { OwnerFinanceSummaryService, type OwnerFinanceSummary } from "./g01-s15a-owner-finance-summary.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const ps = prisma as unknown as PrismaService;
const share = new RevenueShareService(ps);
const summary = new OwnerFinanceSummaryService(ps, undefined, undefined, new PractitionerDuesAccruedService(ps, share));
const PERIOD = "2027-02";
const FEB = { from: "2027-02-01", to: "2027-02-28", currency: "EGP" };
const NOW = new Date("2027-03-05T09:00:00.000Z");
const stamp = Date.now();
const fig = (r: OwnerFinanceSummary, key: string) => r.figures.find((x) => x.key === key)!;

describe("W521 owner summary: practitioner share earned, not yet on an approved statement (real Postgres)", () => {
  let tA = "", tB = "", c1 = "", cB = "", patientId = "", patientB = "", typeId = "";
  let owner: JwtUser, ownerB: JwtUser, bm: JwtUser;
  let dA: JwtUser, dB: JwtUser, dC: JwtUser, dD: JwtUser, dE: JwtUser;
  let inPeriod: Date;
  let a1 = "";

  const mkUser = async (tenantId: string, tag: string, role: UserRole): Promise<JwtUser> => {
    const u = await prisma.user.create({ data: { tenantId, email: `w521d.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${tag}`, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false } as JwtUser;
  };
  const visit = (tenantId: string, clinicId: string, patient: string, doctor: JwtUser, typed = false) =>
    prisma.appointment.create({
      data: { tenantId, clinicId, clinicianId: doctor.userId, patientId: patient, startsAt: inPeriod, endsAt: new Date(inPeriod.getTime() + 30 * 60_000), feeAmount: new Prisma.Decimal("500"), status: AppointmentStatus.COMPLETED, appointmentTypeId: typed ? typeId : null },
    });
  const revenue = (tenantId: string, clinicId: string, patient: string, amount: number, appointmentId: string | null, extra: Partial<Parameters<typeof postRevenue>[1]> = {}) =>
    prisma.$transaction((tx) =>
      postRevenue(tx, { tenantId, clinicId, category: amount < 0 ? "REFUND" : "VISIT_FEE", grossAmount: amount, taxAmount: 0, netAmount: amount, currency: "EGP", patientId: patient, appointmentId, postedAt: inPeriod, ...extra }),
    );
  const accrued = async (user: JwtUser = owner, q: { from?: string; to?: string; currency?: string; clinicId?: string } = FEB) => fig(await summary.summary(user.tenantId!, user, q, NOW), "practitionerDuesAccrued");
  const statementOf = (doctor: JwtUser) => prisma.doctorStatement.findFirstOrThrow({ where: { tenantId: tA, clinicianId: doctor.userId, periodKey: PERIOD } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `W521d ${tag} ${stamp}`, nameAr: "حصة", deploymentCell: base.tenant.deploymentCell, marketId: market.id, baseCurrency: "EGP" } })).id;
    const mkClinic = async (tenantId: string, tag: string) =>
      (await prisma.clinic.create({ data: { tenantId, nameEn: `W521d ${tag} ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w521d", timezone: base.timezone, phone: base.phone, email: `w521d.${tag}.${stamp}@example.com`, licenseNumber: `W521D-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
    tA = await mkTenant("A"); tB = await mkTenant("B");
    c1 = await mkClinic(tA, "c1"); cB = await mkClinic(tB, "cb");
    const mkr = await resolveMarketForTenant(ps, tA);
    inPeriod = new Date(periodRange(PERIOD, mkr.timezone).start.getTime() + 5 * 86_400_000);
    owner = await mkUser(tA, "owner", UserRole.GROUP_ADMIN);
    ownerB = await mkUser(tB, "ownerb", UserRole.GROUP_ADMIN);
    bm = await mkUser(tA, "bm", UserRole.BRANCH_MANAGER);
    await prisma.clinicAdminScope.create({ data: { tenantId: tA, userId: bm.userId, clinicId: c1 } });
    dA = await mkUser(tA, "A", UserRole.PHYSICIAN); dB = await mkUser(tA, "B", UserRole.PHYSICIAN); dC = await mkUser(tA, "C", UserRole.PHYSICIAN);
    dD = await mkUser(tA, "D", UserRole.PHYSICIAN); dE = await mkUser(tA, "E", UserRole.PHYSICIAN);
    patientId = (await prisma.patient.create({ data: { tenantId: tA, mrn: `W521D-${stamp}`, firstNameEn: "Share", lastNameEn: "Patient", gender: "UNKNOWN", phone: "+201055502101" } })).id;
    patientB = (await prisma.patient.create({ data: { tenantId: tB, mrn: `W521DB-${stamp}`, firstNameEn: "Share", lastNameEn: "PatientB", gender: "UNKNOWN", phone: "+201055502102" } })).id;
    typeId = (await prisma.appointmentType.create({ data: { tenantId: tA, clinicId: c1, nameEn: "Procedure" } })).id;
    await share.createRule(tA, owner, { clinicianId: dA.userId, ruleType: "PERCENT", percent: 40 });
    await share.createRule(tA, owner, { clinicianId: dA.userId, appointmentTypeId: typeId, ruleType: "PERCENT", percent: 50 });
    await share.createRule(tA, owner, { clinicianId: dB.userId, ruleType: "ROOM_RENTAL", fixedAmount: 2000 });
    await share.createRule(tA, owner, { clinicianId: dC.userId, ruleType: "FIXED_PER_VISIT", fixedAmount: 150 });

    const va1 = await visit(tA, c1, patientId, dA); a1 = va1.id;
    const va2 = await visit(tA, c1, patientId, dA, true);
    await revenue(tA, c1, patientId, 500, a1);
    await revenue(tA, c1, patientId, -100, a1);
    await revenue(tA, c1, patientId, 1000, va2.id);
    await revenue(tA, c1, patientId, 3000, (await visit(tA, c1, patientId, dB)).id);
    const vc1 = await visit(tA, c1, patientId, dC);
    const vc2 = await visit(tA, c1, patientId, dC);
    await revenue(tA, c1, patientId, 500, vc1.id);
    await revenue(tA, c1, patientId, 400, vc2.id);
    await revenue(tA, c1, patientId, -400, vc2.id);
    await revenue(tA, c1, patientId, 200, (await visit(tA, c1, patientId, dD)).id);
    await revenue(tA, c1, patientId, 77, (await visit(tA, c1, patientId, dE)).id, { currency: "AED" });
    await revenue(tA, c1, patientId, 80, null);
    await revenue(tA, c1, patientId, 300, a1, { status: RevenueStatus.RECEIVABLE });
    await revenue(tA, c1, patientId, 250, a1, { transferVerificationStatus: TransferVerificationStatus.REJECTED });
    await revenue(tA, c1, patientId, 999, a1, { postedAt: new Date(periodRange("2027-03", mkr.timezone).start.getTime() + 3_600_000) });
    await revenue(tA, c1, patientId, 55, a1, { postedAt: new Date(periodRange("2027-01", mkr.timezone).start.getTime() + 86_400_000) });
    // organisation B: its own rule and one collected row of 100.00 -> 10.00 for a 10 % doctor
    const dBdoc = await mkUser(tB, "docb", UserRole.PHYSICIAN);
    await share.createRule(tB, ownerB, { clinicianId: dBdoc.userId, ruleType: "PERCENT", percent: 10 });
    await revenue(tB, cB, patientB, 100, (await visit(tB, cB, patientB, dBdoc)).id);
  });

  after(async () => {
    for (const t of [tA, tB]) {
      if (!t) continue;
      await prisma.doctorStatement.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
    }
    await prisma.clinicAdminScope.deleteMany({ where: { tenantId: tA } }).catch(() => undefined);
    await prisma.tenant.deleteMany({ where: { id: { in: [tA, tB] } } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("nothing on a statement: the sum of every live share by hand, an ESTIMATE, with every exclusion counted and nothing written", async () => {
    const f = await accrued();
    assert.equal(f.status, "AVAILABLE");
    assert.equal(f.value, 1810);
    assert.equal(f.kind, "ESTIMATE");
    assert.equal(f.coverage.rows, 8, "A 3 + B 1 + C 3 + D 1 attributed collected rows");
    assert.deepEqual(f.coverage.excluded.map((e) => e.rows), [1, 1, 0, 0], "one AED row; one row with no doctor; none locked above, none unreadable");
    assert.deepEqual(f.breakdown, { doctors: 4, unmatchedNetMinor: 20000, unattributedNetMinor: 8000 });
    assert.match(f.definition, /not a statutory liability/);
    assert.match(f.coverage.note ?? "", /collected revenue/);
    assert.deepEqual(f.drillDown, { route: "/revenue-share/statements", query: { period: PERIOD } });
    assert.equal(await prisma.doctorStatement.count({ where: { tenantId: tA } }), 0, "a dry run: no statement row is created by reading the figure");
    const r = await summary.summary(tA, owner, FEB, NOW);
    assert.ok(r.groups.ESTIMATE.includes("practitionerDuesAccrued") && !r.groups.LIABILITY.includes("practitionerDuesAccrued"));
  });

  it("a draft statement does not take a doctor out of it", async () => {
    await share.statements(tA, owner, PERIOD); // opening the list creates the drafts
    // Five, not four: the statements list builds one for E from the AED row because it does not filter by currency (finding FG-11, left as is: statements are not this figure).
    assert.equal(await prisma.doctorStatement.count({ where: { tenantId: tA, status: "DRAFT" } }), 5);
    assert.equal((await accrued()).value, 1810);
  });

  it("an approved statement takes its doctor out; the approved-and-unpaid figure and the accrued one stay two separate numbers", async () => {
    await share.approve(tA, owner, (await statementOf(dA)).id);
    const r = await summary.summary(tA, owner, FEB, NOW);
    assert.equal(fig(r, "practitionerDuesAccrued").value, 1150);
    assert.equal(fig(r, "practitionerDues").value, 660, "approved and unpaid: only A's statement");
  });

  it("revenue collected after the approval is accrued, and only the difference", async () => {
    await revenue(tA, c1, patientId, 100, a1);
    assert.equal((await accrued()).value, 1190);
  });

  it("an approved and paid statement takes its doctor out as well", async () => {
    const b = await statementOf(dB);
    await share.approve(tA, owner, b.id);
    await share.markPaid(tA, owner, b.id, { method: "TRANSFER", reference: "w521-b", idempotencyKey: `w521-pay-${stamp}` });
    assert.equal((await accrued()).value, 190, "A: 40.00 collected after approval, C: 150.00, D: nothing");
  });

  it("a refund after the approval that leaves the live share below the locked one accrues nothing and is counted, never netted against another doctor", async () => {
    await revenue(tA, c1, patientId, -150, a1);
    const f = await accrued();
    assert.equal(f.value, 150);
    assert.equal(f.coverage.excluded[2].rows, 1);
    assert.equal(f.coverage.complete, true);
  });

  it("an unreadable locked statement fails closed for that doctor and marks the figure incomplete", async () => {
    const c = await statementOf(dC);
    await share.approve(tA, owner, c.id);
    await prisma.doctorStatement.update({ where: { id: c.id }, data: { totalsJson: { broken: true } } });
    const f = await accrued();
    assert.equal(f.value, 0);
    assert.equal(f.coverage.excluded[3].rows, 1);
    assert.equal(f.coverage.complete, false);
    await prisma.doctorStatement.update({ where: { id: c.id }, data: { totalsJson: { doctorShare: 150 } } });
    assert.equal((await accrued()).value, 0, "C is now matched at 150.00 and A is below its lock: nothing accrued");
  });

  it("branch views, a part of a month, another currency and an unwired source are unavailable with a reason, never zero", async () => {
    const branch = await accrued(owner, { ...FEB, clinicId: c1 });
    assert.equal(branch.status, "UNAVAILABLE");
    assert.equal(branch.value, null);
    assert.match(branch.unavailableReason ?? "", /^NOT_BRANCH_SCOPED/);
    assert.match((await accrued(bm)).unavailableReason ?? "", /^NOT_BRANCH_SCOPED/);
    assert.match((await accrued(owner, { from: "2027-02-01", to: "2027-02-20", currency: "EGP" })).unavailableReason ?? "", /^NOT_A_CALENDAR_MONTH/);
    assert.match((await accrued(owner, { ...FEB, currency: "AED" })).unavailableReason ?? "", /^CURRENCY_NOT_STATEMENT_CURRENCY/);
    const unwired = fig(await new OwnerFinanceSummaryService(ps).summary(tA, owner, FEB, NOW), "practitionerDuesAccrued");
    assert.match(unwired.unavailableReason ?? "", /^SOURCE_NOT_AVAILABLE/);
    assert.equal(unwired.value, null);
  });

  it("an empty month is a real zero with zero rows; another organisation sees only its own 10.00", async () => {
    const empty = await accrued(owner, { from: "2027-05-01", to: "2027-05-31", currency: "EGP" });
    assert.equal(empty.status, "AVAILABLE");
    assert.equal(empty.value, 0);
    assert.equal(empty.coverage.rows, 0);
    assert.equal((await accrued(ownerB)).value, 10);
    // Another organisation's approved statement for the same month changes nothing here, in either direction.
    const before = (await accrued()).breakdown;
    await share.statements(tB, ownerB, PERIOD);
    await share.approve(tB, ownerB, (await prisma.doctorStatement.findFirstOrThrow({ where: { tenantId: tB, periodKey: PERIOD } })).id);
    assert.equal((await accrued(ownerB)).value, 0, "B's own doctor is now on an approved statement");
    assert.deepEqual((await accrued()).breakdown, before);
    assert.equal((await accrued()).breakdown!.doctors, 4);
  });
});
