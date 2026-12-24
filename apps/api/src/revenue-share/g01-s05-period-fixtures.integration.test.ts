/**
 * S05-R054 / S05-R055 hand-calculated period fixtures on real Postgres (synthetic organisation, real RevenueShareService, real revenue ledger).
 * One practitioner, one 40 % PERCENT rule, one visit billed 1000.00.
 *
 * R054  Paid across two periods: March collects 600.00, April collects 400.00.
 *       March statement: net 600.00, share 0.40 x 600 = 240.00. April: net 400.00, share 160.00. Together 1000.00 and 400.00 = 0.40 x 1000.
 * R055  March is approved and paid (240.00). In April a partial refund of 100.00 is posted.
 *       April statement: net 400 - 100 = 300.00, share 120.00 (the correction lands in the LATER period).
 *       March stays APPROVED/PAID with net 600.00, share 240.00, one payout (closed periods are not rewritten).
 *       Over both periods: net 900.00, share 360.00 = 0.40 x 900 = payout 240.00 + April payable 120.00.
 * Compensation basis is the revenue ledger (RevenueEntry); invoice-to-ledger linkage is a separate open row (S05-R009).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { postRevenue } from "../compliance/post-revenue";
import { resolveMarketForTenant } from "../markets/market-resolver";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { periodRange } from "./revenue-share-engine";
import { RevenueShareService } from "./revenue-share.service";

const prisma = createPrismaClient();
const share = new RevenueShareService(prisma as unknown as PrismaService);
const stamp = Date.now();

describe("S05-R054 / S05-R055 compensation across periods (hand-calculated)", () => {
  let tenantId = "", clinicId = "", patientId = "", appointmentId = "";
  let owner: JwtUser, dr: JwtUser;
  let march: Date, april: Date;

  const post = (amount: number, at: Date) =>
    prisma.$transaction((tx) =>
      postRevenue(tx, { tenantId, clinicId, category: amount < 0 ? "REFUND" : "VISIT_FEE", grossAmount: amount, taxAmount: 0, netAmount: amount, currency: "EGP", patientId, appointmentId, postedAt: at }),
    );
  const stmt = async (period: string) => (await share.statements(tenantId, owner, period)).statements.find((s) => s.clinicianId === dr.userId)!;

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `G01 S05 periods ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const market = await resolveMarketForTenant(prisma as unknown as PrismaService, tenantId);
    march = new Date(periodRange("2026-03", market.timezone).start.getTime() + 5 * 86_400_000);
    april = new Date(periodRange("2026-04", market.timezone).start.getTime() + 5 * 86_400_000);
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: `G01 Branch ${stamp}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/g01", timezone: base.timezone, phone: base.phone, email: `g01.periods.${stamp}@example.com`, licenseNumber: `G01-${stamp}`, defaultCurrency: base.defaultCurrency } })).id;
    const mk = async (role: UserRole, tag: string) => {
      const u = await prisma.user.create({ data: { tenantId, email: `g01.periods.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: `Dr ${tag}`, role } });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser;
    };
    owner = await mk(UserRole.GROUP_ADMIN, "owner");
    dr = await mk(UserRole.PHYSICIAN, "dr");
    patientId = (await prisma.patient.create({ data: { tenantId, mrn: `G01P-${stamp}`, firstNameEn: "Period", lastNameEn: "Fixture", gender: "UNKNOWN", phone: "+201055502099" } })).id;
    await share.createRule(tenantId, owner, { clinicianId: dr.userId, ruleType: "PERCENT", percent: 40 });
    appointmentId = (await prisma.appointment.create({ data: { tenantId, clinicId, clinicianId: dr.userId, patientId, startsAt: march, endsAt: new Date(march.getTime() + 30 * 60_000), feeAmount: new Prisma.Decimal("1000"), status: AppointmentStatus.COMPLETED } })).id;
  });
  after(async () => {
    await prisma.doctorStatement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("R054: one visit paid 600 in March and 400 in April; each statement carries only its collected portion", async () => {
    await post(600, march);
    await post(400, april);
    const m = await stmt("2026-03");
    const a = await stmt("2026-04");
    assert.deepEqual([m.totals.collectedNet, m.totals.doctorShare], [600, 240]);
    assert.deepEqual([a.totals.collectedNet, a.totals.doctorShare], [400, 160]);
    assert.equal(m.totals.collectedNet + a.totals.collectedNet, 1000);
    assert.equal(m.totals.doctorShare + a.totals.doctorShare, 400, "0.40 x 1000");
  });

  it("R055: March paid, then a partial refund of 100 in April lands in April; March is not rewritten", async () => {
    const m = await stmt("2026-03");
    await share.approve(tenantId, owner, m.id);
    await share.markPaid(tenantId, owner, m.id, { amount: 240, reference: "TRF-MAR" });
    await post(-100, april); // partial refund posted after the March payout
    const marchAfter = await stmt("2026-03");
    const aprilAfter = await stmt("2026-04");
    assert.equal(marchAfter.status, "PAID");
    assert.deepEqual([marchAfter.totals.collectedNet, marchAfter.totals.doctorShare, marchAfter.payouts.length], [600, 240, 1], "closed period unchanged");
    assert.equal(aprilAfter.status, "DRAFT");
    assert.deepEqual([aprilAfter.totals.collectedNet, aprilAfter.totals.doctorShare], [300, 120], "400 collected - 100 refund = 300; 0.40 x 300");
    assert.equal(marchAfter.totals.collectedNet + aprilAfter.totals.collectedNet, 900);
    assert.equal(marchAfter.totals.doctorShare + aprilAfter.totals.doctorShare, 360, "0.40 x 900 = 240 paid + 120 still payable");
    assert.equal(aprilAfter.totals.netPayable, 120);
  });
});
