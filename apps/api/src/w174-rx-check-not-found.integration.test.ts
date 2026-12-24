import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Gender, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { RxSafetyCheckService } from "./clinical/rx-safety-check.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";

/**
 * AH-C6 (W174): a missing id and another organisation's id answer the SAME controlled response through the tenant-scoped lookup,
 * and a malformed request is a 400, never an unhandled error. Two synthetic organisations, no real data.
 */
const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const rx = new RxSafetyCheckService(svc);
const stamp = Date.now();
const GHOST = "w174-ghost-id-that-does-not-exist";

const notFound = async (p: Promise<unknown>) => { await assert.rejects(p, (e: unknown) => e instanceof NotFoundException); };
const badRequest = async (p: Promise<unknown>) => { await assert.rejects(p, (e: unknown) => e instanceof BadRequestException); };
const msg = async (p: Promise<unknown>) => { try { await p; } catch (e) { return (e as Error).message; } return "no error"; };

describe("W174 controlled not-found for foreign or missing ids", () => {
  const ids: { a: { tenantId: string; clinicId: string; patientId: string; user: JwtUser }; b: { tenantId: string; clinicId: string; patientId: string } } = { a: {} as never, b: {} as never };

  async function org(tag: string) {
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const tenantId = (await prisma.tenant.create({ data: { name: `W174 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: `W174 ${tag}`, nameAr: "فرع", country: base.country, city: base.city, addressEn: "Street", addressAr: "شارع", locationUrl: "https://maps.example/w174", timezone: "Africa/Cairo", phone: base.phone, email: `w174.${tag}.${stamp}@example.com`, licenseNumber: `W174-${tag}-${stamp}`, defaultCurrency: "EGP" } })).id;
    const patientId = (await prisma.patient.create({ data: { tenantId, mrn: `W174-${tag}-${stamp}`, firstNameEn: "Test", lastNameEn: tag, gender: Gender.M, phone: "+200000000000" } })).id;
    const u = await prisma.user.create({ data: { tenantId, email: `w174.fin.${tag}.${stamp}@example.com`, passwordHash: "x", displayName: "fin", role: UserRole.FINANCE_OFFICER } });
    return { tenantId, clinicId, patientId, user: { userId: u.id, tenantId, email: u.email, role: UserRole.FINANCE_OFFICER, additionalRoles: [] } as unknown as JwtUser };
  }

  before(async () => {
    await prisma.$connect();
    ids.a = await org("A");
    const b = await org("B");
    ids.b = { tenantId: b.tenantId, clinicId: b.clinicId, patientId: b.patientId };
  });
  after(async () => {
    for (const t of [ids.a.tenantId, ids.b.tenantId]) {
      if (!t) continue; // never run an unscoped deleteMany if setup failed
      await prisma.user.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.patient.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.clinic.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  describe("clinical: rx check", () => {
    it("a foreign patient id and a missing patient id answer the same 404", async () => {
      await notFound(rx.assertCheckable(ids.a.tenantId, ids.b.patientId, []));
      await notFound(rx.assertCheckable(ids.a.tenantId, GHOST, []));
      assert.equal(await msg(rx.assertCheckable(ids.a.tenantId, ids.b.patientId, [])), await msg(rx.assertCheckable(ids.a.tenantId, GHOST, [])));
    });
    it("an item without a drugName is a 400, not a crash; a valid call is unchanged", async () => {
      await badRequest(rx.assertCheckable(ids.a.tenantId, ids.a.patientId, [{}]));
      await badRequest(rx.assertCheckable(ids.a.tenantId, ids.a.patientId, "x"));
      await rx.assertCheckable(ids.a.tenantId, ids.a.patientId, [{ drugName: "paracetamol" }]);
      const r = await rx.checkRx(ids.a.tenantId, ids.a.patientId, [{ drugName: "paracetamol" } as never]);
      assert.ok(Array.isArray(r.alerts));
    });
  });
});
