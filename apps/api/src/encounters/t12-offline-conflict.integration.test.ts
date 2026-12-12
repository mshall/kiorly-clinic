/**
 * Depth Master slice C, T12 (offline staff sync): two devices edit the same draft note from the same base version while offline.
 * Deterministic outcome, no silent overwrite: the first sync wins, the second gets 409 ENCOUNTER_CONFLICT with the server's values, an identical resend is applied once.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { DrugCatalogService } from "../clinical/drug-catalog.service";
import { RxSafetyCheckService } from "../clinical/rx-safety-check.service";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { EncountersService } from "./encounters.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const stamp = Date.now();
const svc = () => new EncountersService(p, {} as never, {} as never, {} as never, new DrugCatalogService(p), new RxSafetyCheckService(p), new AuditService(p), { put: async () => undefined, deleteObject: async () => undefined } as never, {} as never, { shareAfterSignOff: async () => null } as never, { emitStatusChange: async () => undefined } as never, { enqueueProcessDocument: async () => undefined } as never);

describe("T12 offline edits of one draft note", () => {
  let tenantId: string, doctor: JwtUser, encId: string;
  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `T12 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    const clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "T12", nameAr: "فرع", country: base.country, city: base.city, addressEn: "St", addressAr: "ش", locationUrl: "https://maps.example/t12", timezone: base.timezone, phone: base.phone, email: `t12.${stamp}@example.com`, licenseNumber: "T12", defaultCurrency: base.defaultCurrency } })).id;
    const u = await prisma.user.create({ data: { tenantId, email: `t12.dr.${stamp}@example.com`, passwordHash: "x", displayName: "Dr T12", role: UserRole.PHYSICIAN } });
    doctor = { userId: u.id, tenantId, email: u.email, role: UserRole.PHYSICIAN, additionalRoles: [], isTenantOwner: false };
    const patientId = (await prisma.patient.create({ data: { tenantId, mrn: `T12-${stamp}`, firstNameEn: "Sync", lastNameEn: "Patient", gender: "UNKNOWN", phone: `+2010666${String(stamp).slice(-5)}` } })).id;
    encId = (await prisma.encounter.create({ data: { tenantId, clinicId, patientId, clinicianId: u.id, visitType: "CONSULTATION", subjective: "initial" } as never })).id;
  });
  after(async () => { await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined); await prisma.$disconnect(); });

  const row = () => prisma.encounter.findUniqueOrThrow({ where: { id: encId } });

  it("two devices from the same base: exactly one wins, the other is told with the server values, and nothing is silently overwritten", async () => {
    const base = (await row()).updatedAt.toISOString();
    const a = svc().update(tenantId, encId, { subjective: "device A: cough 3 days", baseUpdatedAt: base }, doctor);
    const b = svc().update(tenantId, encId, { subjective: "device B: fever", plan: "rest", baseUpdatedAt: base }, doctor);
    const res = await Promise.allSettled([a, b]);
    assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
    const lost = res.find((r) => r.status === "rejected") as PromiseRejectedResult;
    const body = (lost.reason as { getResponse(): { code: string; serverValues: Record<string, unknown>; serverUpdatedAt: string; yourFields: string[] } }).getResponse();
    assert.equal(body.code, "ENCOUNTER_CONFLICT");
    const final = await row();
    assert.ok(["initial", final.subjective].includes(body.serverValues.subjective as string)); // what is stored, or (winner still writing) the version before it: the answer says refetch
    assert.equal((body as unknown as { refetch: boolean }).refetch, true);
    assert.ok(final.subjective === "device A: cough 3 days" || final.subjective === "device B: fever");
    if (final.subjective === "device A: cough 3 days") assert.equal(final.plan, null, "the loser's other field was not applied either: all or nothing");
  });

  it("a resend of the edit that already won is a harmless 200 and changes nothing (lost response, repeated sync)", async () => {
    const before = await row();
    const out = await svc().update(tenantId, encId, { subjective: before.subjective ?? "", baseUpdatedAt: new Date(before.updatedAt.getTime() - 5000).toISOString() }, doctor);
    assert.equal(out.subjective, before.subjective);
    assert.equal((await row()).updatedAt.getTime(), before.updatedAt.getTime());
  });

  it("an edit made against the current version applies, and a validation failure leaves the version where the client had it", async () => {
    const cur = await row();
    const ok = await svc().update(tenantId, encId, { assessment: "viral URTI", baseUpdatedAt: cur.updatedAt.toISOString() }, doctor);
    assert.equal(ok.assessment, "viral URTI");
    const cur2 = await row();
    await assert.rejects(() => svc().update(tenantId, encId, { visitFeeAmount: -5, baseUpdatedAt: cur2.updatedAt.toISOString() } as never, doctor));
    assert.equal((await row()).updatedAt.getTime(), cur2.updatedAt.getTime(), "a refused edit must not make the client's next retry conflict with itself");
  });

  it("without baseUpdatedAt the old behaviour holds (last write wins)", async () => {
    const out = await svc().update(tenantId, encId, { plan: "legacy client" }, doctor);
    assert.equal(out.plan, "legacy client");
  });
});
