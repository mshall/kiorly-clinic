/**
 * Migration Center patient commit materialises Patient rows idempotently (synthetic tenant only).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { AuditService } from "../audit/audit.service";
import type { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { OpsDepthMigrationService } from "./ops-depth-migration.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const suffix = `${Date.now()}`.slice(-8);

const CSV = `phone,firstNameEn,lastNameEn,openingBalanceMinor
0100555${suffix},Mig,One,0
0100666${suffix},Mig,Two,10000
`;

describe("Migration Center patient materialisation", () => {
  let w: ThWorld | undefined;
  let admin: JwtUser;
  let svc: OpsDepthMigrationService;
  let on = false;

  before(async () => {
    await prisma.$connect();
    w = await buildThWorld(prisma, suffix);
    const u = await prisma.user.create({
      data: {
        tenantId: w.tenantId,
        email: `mig.admin.${suffix}@example.com`,
        passwordHash: "x",
        displayName: "Admin",
        role: UserRole.GROUP_ADMIN,
      },
    });
    admin = { userId: u.id, tenantId: w.tenantId, email: u.email, role: UserRole.GROUP_ADMIN, additionalRoles: [], isTenantOwner: false };
    const flags = {
      isEnabled: async () => on,
      evaluate: async () => ({ effective: on, source: "global", scope: "global" }),
    } as unknown as FeatureFlagsService;
    svc = new OpsDepthMigrationService(flags, prisma as unknown as PrismaService, new AuditService(prisma as unknown as PrismaService));
  });

  after(async () => {
    if (!w) return;
    await prisma.opsMigrationPatient.deleteMany({ where: { tenantId: w.tenantId } });
    await prisma.patient.deleteMany({ where: { tenantId: w.tenantId, firstNameEn: "Mig" } });
    await prisma.opsMigrationJob.deleteMany({ where: { tenantId: w.tenantId, kind: "PATIENTS" } });
    await prisma.$disconnect();
  });

  it("commit with flag ON creates patients; repeat commit skips existing fingerprints", async () => {
    if (!w) throw new Error("missing world");
    const { clinicId, tenantId } = w;
    on = false;
    await assert.rejects(async () => svc.commitPatients(admin, CSV, [], clinicId));
    on = true;
    const first = await svc.commitPatients(admin, CSV, [], clinicId);
    assert.equal(first.patientIds.length, 2);
    assert.equal(first.plan.wouldCreate, 2);
    const countAfterFirst = await prisma.patient.count({ where: { tenantId, firstNameEn: "Mig" } });
    assert.equal(countAfterFirst, 2);

    const second = await svc.commitPatients(admin, CSV, first.nextFingerprints, clinicId);
    assert.equal(second.patientIds.length, 0);
    assert.equal(second.plan.wouldCreate, 0);
    assert.equal(second.plan.skippedExisting, 2);
    assert.equal(await prisma.patient.count({ where: { tenantId, firstNameEn: "Mig" } }), 2);
  });
});
