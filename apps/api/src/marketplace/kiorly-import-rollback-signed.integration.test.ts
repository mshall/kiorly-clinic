/**
 * Founder-approved safety fix (A): rolling back a Kiorly import never deletes signed clinical records. A patient (or visit) that has clinical data since
 * the import (a lab order with its signed snapshot here) is kept and reported as kept; everything else of the batch is removed as before.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { AuditService } from "../audit/audit.service";
import { bypassImmutable } from "../common/test-immutable-bypass.fixture";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { LocalUploadBlobStorage } from "../storage/local-upload-blob.storage";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";
import { MarketplaceImportService } from "./kiorly-import.service";

const prisma = createPrismaClient();
const root = mkdtempSync(path.join(tmpdir(), "kx-imp-signed-"));
const sfx = `${Date.now().toString(36)}s`;
// OB-25: the receiver is behind clinic.org_import_receiver (OFF answers 403); these tests exercise it switched ON
const onFlags = { evaluate: async () => ({ effective: true, scope: "global" }), isEnabled: async () => true } as never;
const svc = new MarketplaceImportService(prisma as unknown as PrismaService, new AuditService(prisma as unknown as PrismaService), new LocalUploadBlobStorage(root), onFlags);
const client = { id: `cli_${sfx}`, scopes: ["MARKETPLACE", "ONBOARDING_IMPORT"] } as unknown as PlatformIntegrationPrincipal;
const batchId = `b${sfx}`;
const orgId = `org_${sfx}`;
const key = (s: string) => `imp:${batchId}:patients:${s}`;

describe("Kiorly import rollback keeps signed clinical records", () => {
  let tenantId = "";
  before(() => prisma.$connect());
  after(async () => {
    if (tenantId) {
      await bypassImmutable(prisma, (tx) => tx.labOrderSnapshot.deleteMany({ where: { tenantId } })).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined);
    }
    await prisma.kiorexImportOrg.deleteMany({ where: { clientId: client.id } });
    await prisma.$disconnect();
    rmSync(root, { recursive: true, force: true });
  });

  it("a patient with an issued lab order survives the rollback with its signed snapshot; the untouched patient is removed; the kept one is reported", async () => {
    const r = await svc.importRecords(client, batchId, { orgId, orgName: "Signed Clinic", entity: "patients", items: [
      { idempotencyKey: key("1"), sourceKey: "1", data: { fullName: "Kept Patient", phone: "01011110001", gender: "FEMALE" } },
      { idempotencyKey: key("2"), sourceKey: "2", data: { fullName: "Removed Patient", phone: "01011110002", gender: "MALE" } },
    ] });
    const [kept, gone] = [r.results[0]!.targetId, r.results[1]!.targetId];
    tenantId = (await prisma.kiorexImportOrg.findFirstOrThrow({ where: { clientId: client.id, kiorexOrgId: orgId } })).tenantId;
    const clinic = await prisma.clinic.findFirstOrThrow({ where: { tenantId } });
    // a doctor issued a lab order for the imported patient after the import: the order and its signed snapshot
    const order = await prisma.clinicalOrder.create({ data: { tenantId, clinicId: clinic.id, patientId: kept, kind: "LAB", status: "ORDERED", orderedAt: new Date() } as never });
    const snap = await prisma.labOrderSnapshot.create({ data: { tenantId, orderId: order.id, version: 1, canonicalJson: "{}", digestSha256: "0".repeat(64), issuedAt: new Date(), validUntil: new Date(Date.now() + 30 * 86_400_000) } });

    const res = await svc.rollback(client, batchId, { orgId });
    assert.ok(await prisma.labOrderSnapshot.findUnique({ where: { id: snap.id } }), "the signed snapshot survives");
    assert.ok(await prisma.patient.findUnique({ where: { id: kept } }), "the patient with clinical data is kept");
    assert.equal(await prisma.patient.findUnique({ where: { id: gone } }), null, "the untouched patient is removed as before");
    assert.equal(res.removed, 1);
    assert.deepEqual((res as { kept?: Record<string, number> }).kept, { patients: 1 });
  });
});
