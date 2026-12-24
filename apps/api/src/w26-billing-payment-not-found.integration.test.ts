import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NotFoundException } from "@nestjs/common";
import { Gender, PaymentMethod, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { BillingService } from "./billing/billing.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";

/**
 * AH-C6 / AH-C1 (W26): the cashier payment write (`POST billing/payments`) takes a clinicId and a patientId from the body. A missing id and another
 * organisation's id must answer the SAME controlled 404 through a tenant-scoped lookup BEFORE anything is written (it used to be a 5xx from the
 * foreign-key check), and a same-organisation call is unchanged (same payment, same total, same allocations). No money-flow change. Synthetic data only.
 */
const prisma = createPrismaClient();
const billing = new BillingService(prisma as unknown as PrismaService);
const stamp = Date.now();
const GHOST = "w26-ghost-id-that-does-not-exist";

const msg = async (p: Promise<unknown>) => { try { await p; } catch (e) { assert.ok(e instanceof NotFoundException, `expected a 404, got ${(e as Error)?.constructor?.name}: ${(e as Error)?.message}`); return (e as Error).message; } assert.fail("expected a 404, the call succeeded"); };

describe("W26 billing payment: foreign or missing clinic and patient ids are a controlled 404", () => {
  const ids: { a: { tenantId: string; clinicId: string; patientId: string; user: JwtUser }; b: { tenantId: string; clinicId: string; patientId: string } } = { a: {} as never, b: {} as never };

  async function org(tag: string) {
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const tenantId = (await prisma.tenant.create({ data: { name: `W26 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: `W26 ${tag}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w26", timezone: "Africa/Cairo", phone: base.phone, email: `w26.${tag}.${stamp}@example.com`, licenseNumber: `W26-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
    const patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W26-${tag}-${stamp}`, firstNameEn: "Test", lastNameEn: tag, gender: Gender.M, phone: "+200000000000" } })).id;
    const u = await prisma.user.create({ data: { tenantId, email: `w26.fin.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: "fin", role: UserRole.FINANCE_OFFICER } });
    return { tenantId, clinicId, patientId, user: { userId: u.id, tenantId, email: u.email, role: UserRole.FINANCE_OFFICER, additionalRoles: [] } as unknown as JwtUser };
  }

  const body = (clinicId: string, patientId: string) => ({ clinicId, patientId, currency: "EGP", allocations: [{ method: PaymentMethod.CASH, amount: 80 }, { method: PaymentMethod.CARD, amount: 70 }] });
  const paymentCount = (tenantId: string) => prisma.billingPayment.count({ where: { tenantId } });

  before(async () => {
    await prisma.$connect();
    ids.a = await org("A");
    const b = await org("B");
    ids.b = { tenantId: b.tenantId, clinicId: b.clinicId, patientId: b.patientId };
  });
  after(async () => {
    for (const t of [ids.a.tenantId, ids.b.tenantId]) {
      if (!t) continue; // never run an unscoped deleteMany if setup failed
      await prisma.billingPayment.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.patient.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.clinic.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("a foreign clinicId and a missing clinicId answer the same 404 and write nothing", async () => {
    const before = [await paymentCount(ids.a.tenantId), await paymentCount(ids.b.tenantId)];
    const foreign = await msg(billing.recordPayment(ids.a.tenantId, ids.a.user, body(ids.b.clinicId, ids.a.patientId)));
    const missing = await msg(billing.recordPayment(ids.a.tenantId, ids.a.user, body(GHOST, ids.a.patientId)));
    assert.equal(foreign, missing);
    assert.deepEqual([await paymentCount(ids.a.tenantId), await paymentCount(ids.b.tenantId)], before);
  });

  it("a foreign patientId and a missing patientId answer the same 404 and write nothing", async () => {
    const before = [await paymentCount(ids.a.tenantId), await paymentCount(ids.b.tenantId)];
    const foreign = await msg(billing.recordPayment(ids.a.tenantId, ids.a.user, body(ids.a.clinicId, ids.b.patientId)));
    const missing = await msg(billing.recordPayment(ids.a.tenantId, ids.a.user, body(ids.a.clinicId, GHOST)));
    assert.equal(foreign, missing);
    assert.deepEqual([await paymentCount(ids.a.tenantId), await paymentCount(ids.b.tenantId)], before);
  });

  it("an own clinic and an own patient are unchanged: one payment, the same total, both allocations", async () => {
    const before = await paymentCount(ids.a.tenantId);
    const p = await billing.recordPayment(ids.a.tenantId, ids.a.user, body(ids.a.clinicId, ids.a.patientId));
    assert.equal(p.tenantId, ids.a.tenantId);
    assert.equal(p.clinicId, ids.a.clinicId);
    assert.equal(p.patientId, ids.a.patientId);
    assert.equal(Number(p.totalAmount), 150);
    assert.equal(p.allocations.length, 2);
    assert.equal(p.currency, "EGP");
    assert.equal(await paymentCount(ids.a.tenantId), before + 1);
  });
});
