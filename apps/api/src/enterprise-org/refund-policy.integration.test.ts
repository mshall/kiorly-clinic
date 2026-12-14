import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Prisma, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { PatientMoneyService } from "../billing/patient-money.service";
import { postRevenue } from "../compliance/post-revenue";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import type { EnterpriseOrgService } from "./enterprise-org.service";

const prisma = createPrismaClient();

/** Business-op enforcement: PatientMoneyService.createRefund consults the enterprise refund policy (stubbed resolver, real DB). */
describe("Enterprise refund policy enforcement in createRefund", () => {
  const stamp = Date.now();
  let tenantId = "";
  let clinicId = "";
  let patientId = "";
  let appointmentId = "";
  let desk: JwtUser;
  let policyMinor: number | null = null;
  const stub = { enforcedRefundThresholdMinor: async () => policyMinor } as unknown as EnterpriseOrgService;
  const money = new PatientMoneyService(prisma as unknown as PrismaService, stub);

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const tenant = await prisma.tenant.create({
      data: { name: `ERP ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId },
    });
    tenantId = tenant.id;
    const clinic = await prisma.clinic.create({
      data: {
        tenantId,
        nameEn: `ERP Branch ${stamp}`,
        nameAr: "فرع",
        country: base.country,
        city: base.city,
        addressEn: "Street",
        addressAr: "شارع",
        locationUrl: "https://maps.example/erp",
        timezone: base.timezone,
        phone: base.phone,
        email: `erp.${stamp}@example.com`,
        licenseNumber: `ERP-${stamp}`,
        defaultCurrency: base.defaultCurrency,
      },
    });
    clinicId = clinic.id;
    const mk = async (role: UserRole, tag: string) => {
      const u = await prisma.user.create({
        data: { tenantId, email: `erp.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: tag, role },
      });
      return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false } as unknown as JwtUser;
    };
    desk = await mk(UserRole.RECEPTIONIST, "desk");
    const doc = await mk(UserRole.PHYSICIAN, "doc");
    const p = await prisma.patient.create({
      data: { tenantId, mrn: `ERP-${stamp}`, firstNameEn: "Eva", lastNameEn: "Policy", gender: "UNKNOWN", phone: "+201055502002" },
    });
    patientId = p.id;
    const startsAt = new Date(Date.now() - 2 * 3_600_000);
    const apt = await prisma.appointment.create({
      data: {
        tenantId,
        clinicId,
        clinicianId: doc.userId,
        patientId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60_000),
        feeAmount: new Prisma.Decimal("600"),
      },
    });
    appointmentId = apt.id;
  });

  after(async () => {
    await prisma.billingRefund.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.cashMovement.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  async function collect(amount: number): Promise<string> {
    return prisma.$transaction(async (tx) => {
      const { revenueEntryId } = await postRevenue(tx, {
        tenantId,
        clinicId,
        category: "VISIT",
        grossAmount: amount,
        taxAmount: 0,
        netAmount: amount,
        appointmentId,
        collectionMode: "CASH_ON_VISIT",
      });
      return revenueEntryId;
    });
  }

  it("without a policy a 600 refund by the front desk stays under the market threshold and completes", async () => {
    policyMinor = null;
    const rev = await collect(600);
    const r = await money.createRefund(tenantId, desk, { revenueEntryId: rev, amount: 600, reason: "No policy" });
    assert.equal(r.status, "COMPLETED");
  });

  it("a stricter enterprise policy (100.00 major) forces approval for a 150 refund and is audited", async () => {
    policyMinor = 10_000;
    const rev = await collect(600);
    const r = await money.createRefund(tenantId, desk, { revenueEntryId: rev, amount: 150, reason: "Policy gate" });
    assert.equal(r.status, "PENDING_APPROVAL");
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { tenantId, resourceId: r.id, action: "REFUND_REQUESTED" } });
    assert.equal((audit.metadata as { thresholdSource?: string }).thresholdSource, "enterprise_policy");
    // At/below the policy value still completes.
    const small = await money.createRefund(tenantId, desk, { revenueEntryId: rev, amount: 100, reason: "Within policy" });
    assert.equal(small.status, "COMPLETED");
  });

  it("a looser enterprise policy cannot raise the market threshold", async () => {
    policyMinor = 100_000_000;
    const rev = await collect(5000);
    const r = await money.createRefund(tenantId, desk, { revenueEntryId: rev, amount: 4000, reason: "Loose policy" });
    assert.equal(r.status, "PENDING_APPROVAL");
  });
});
