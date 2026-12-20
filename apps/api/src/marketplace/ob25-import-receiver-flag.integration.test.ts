/**
 * OB-25 (contracts 1.74.0 clinic.org_import_receiver, launch-locked OFF): with the flag OFF the platform org-import receiver answers 403
 * FEATURE_DISABLED for records and rollback and provisions nothing; ON (real flag service) it works as built (signed client, ONBOARDING_IMPORT scope,
 * import batch tags, MRN, dedupe). Real database.
 */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { AuditService } from "../audit/audit.service";
import { buildKit, snapshotFor } from "../home-visits/hv-test-kit";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { LocalUploadBlobStorage } from "../storage/local-upload-blob.storage";
import { MARKETPLACE_IMPORT_SCOPE, MarketplaceImportService } from "./kiorly-import.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const code = async (x: Promise<unknown>) => {
  try { await x; return "OK"; } catch (e) {
    const r = (e as { getResponse?: () => { code?: string } | string }).getResponse?.();
    return (typeof r === "object" && r?.code) || (e as { status?: number }).status || String(e);
  }
};

describe("OB-25 org-import receiver behind clinic.org_import_receiver", () => {
  const clientId = `cli_ob25_${suffix}`; // a synthetic client id, as the receiver's own test does (the guard authenticated it already)
  const client = () => ({ id: clientId, scopes: [MARKETPLACE_IMPORT_SCOPE] }) as never;
  const svc = async (on: boolean) => new MarketplaceImportService(p, new AuditService(p), new LocalUploadBlobStorage(mkdtempSync(join(tmpdir(), "ob25-"))), (await buildKit(prisma, on ? snapshotFor({ gates: { "clinic.org_import_receiver": true } }) : snapshotFor({ off: ["clinic.org_import_receiver"] }))).flags);
  const body = { orgId: `org-${suffix}`, orgName: `OB25 ${suffix}`, entity: "patients", items: [{ idempotencyKey: `imp:b-${suffix}:patients:p1`, sourceKey: "p1", data: { fullName: "Ali Hassan", firstName: "Ali", lastName: "Hassan", phone: `+2010${suffix.slice(-8)}`, gender: "MALE" } }] };
  before(async () => {
    await prisma.$connect();
  });
  after(async () => {
    const org = await prisma.kiorlyImportOrg.findFirst({ where: { kiorlyOrgId: body.orgId } });
    await prisma.kiorlyImportOrg.deleteMany({ where: { clientId } });
    if (org) await prisma.tenant.delete({ where: { id: org.tenantId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("OFF: records and rollback answer 403 FEATURE_DISABLED and nothing is provisioned", async () => {
    const off = await svc(false);
    assert.equal(await code(off.importRecords(client(), `b-${suffix}`, body as never)), "FEATURE_DISABLED");
    assert.equal(await code(off.rollback(client(), `b-${suffix}`, { orgId: body.orgId })), "FEATURE_DISABLED");
    assert.equal(await prisma.kiorlyImportOrg.count({ where: { kiorlyOrgId: body.orgId } }), 0);
  });

  it("ON: the receiver works as built (provisions the organisation, MRN, idempotent replay)", async () => {
    const on = await svc(true);
    const r1 = (await on.importRecords(client(), `b-${suffix}`, body as never)) as { results: unknown[]; created: number };
    const r2 = (await on.importRecords(client(), `b-${suffix}`, body as never)) as { results: unknown[]; replayed: number };
    assert.deepEqual(r1.results, r2.results, "idempotent replay returns the same target");
    assert.deepEqual([r1.created, r2.replayed], [1, 1]);
    const org = await prisma.kiorlyImportOrg.findFirstOrThrow({ where: { kiorlyOrgId: body.orgId } });
    const pat = await prisma.patient.findFirstOrThrow({ where: { tenantId: org.tenantId } });
    assert.match(pat.mrn, /^MRN-\d{5}$/);
  });
});
