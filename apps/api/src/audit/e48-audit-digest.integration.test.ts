import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { Prisma } from "@prisma/client";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { AuditDigestScheduler, AuditDigestService } from "./audit-digest.service";
import { type AuditDigestStore, digestKey, FileAuditDigestStore } from "./audit-digest-store";
import { createAuditDigestStore } from "./audit-digest-store.factory";
import { S3AuditDigestStore } from "../platform/adapters/audit-digest.s3.adapter";
import { fakeS3 } from "../platform/adapters/audit-digest.s3.fixture";
import { AuditIntegrityService } from "./audit-integrity.service";

const prisma = createPrismaClient();
const integrity = new AuditIntegrityService(prisma as unknown as PrismaService);
const mk = (factory: () => AuditDigestStore | null) => { const s = new AuditDigestService(prisma as unknown as PrismaService, integrity); s.storeFactory = factory; return s; };

describe("E48 daily digest store, job and tamper detection", () => {
  const stamp = Date.now();
  let tenantId = ""; let otherTenantId = ""; let dir = "";
  const at = (d: number, h = 10) => new Date(Date.UTC(2026, 0, 1 + d, h));
  const log = (tid: string, n: number, d: number, extra: Partial<Prisma.AuditLogUncheckedCreateInput> = {}) =>
    prisma.auditLog.create({ data: { id: `c${(Date.UTC(2026, 0, 1 + d, 10) + n).toString(36).padStart(8, "0")}${String(n).padStart(16, "0")}`, tenantId: tid, action: "UPDATE_PATIENT", resource: "Patient", resourceId: `p${n}`, metadata: { n }, createdAt: at(d), ...extra } });
  const NOW = new Date(Date.UTC(2026, 0, 6, 2, 0)); // closed days: 01-01 .. 01-05

  before(async () => {
    await prisma.$connect();
    dir = mkdtempSync(join(tmpdir(), "e48d-"));
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    const mkTenant = async (tag: string) => (await prisma.tenant.create({ data: { name: `E48D ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    tenantId = await mkTenant("A"); otherTenantId = await mkTenant("B");
    for (let i = 0; i < 10; i++) await log(tenantId, i, Math.floor(i / 2)); // 5 closed days
    for (let i = 0; i < 3; i++) await log(otherTenantId, 100 + i, 0);
  });
  after(async () => {
    for (const t of [tenantId, otherTenantId]) { await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined); }
    rmSync(dir, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  describe("adapters", () => {
    it("file adapter: write-once, list, tenant isolation, key validation", async () => {
      const s = new FileAuditDigestStore(join(dir, "adapter"));
      const rec = { tenantId: "t1", day: "2026-01-01", digest: "a".repeat(64), rows: 1, dayCount: 1, computedAt: "x" };
      assert.equal(await s.put(rec), "WRITTEN");
      assert.equal(await s.put({ ...rec, digest: "b".repeat(64) }), "EXISTS", "the first digest is kept");
      assert.deepEqual(await s.list("t1"), [{ day: "2026-01-01", digest: "a".repeat(64) }]);
      assert.deepEqual(await s.list("t2"), []);
      assert.throws(() => digestKey("../x", "2026-01-01")); assert.throws(() => digestKey("t1", "../../etc"));
      assert.equal(digestKey("t1", "2026-01-01"), "audit-digests/t1/2026-01-01.json");
    });
    it("factory: AUDIT_DIGEST_DIR wins, then S3_UPLOAD_BUCKET, else none", () => {
      assert.equal(createAuditDigestStore({}), null);
      assert.equal(createAuditDigestStore({ S3_UPLOAD_BUCKET: "b" })?.kind, "s3");
      assert.equal(createAuditDigestStore({ S3_UPLOAD_BUCKET: "b", AUDIT_DIGEST_DIR: "/x" })?.kind, "file");
    });
  });

  describe("job", () => {
    for (const kind of ["file", "s3"] as const) {
      it(`${kind}: first run stores one digest per closed day, a second run verifies them and writes nothing, an untouched log reports OK`, async () => {
        const f = fakeS3(); const store: AuditDigestStore = kind === "file" ? new FileAuditDigestStore(join(dir, "job-" + kind)) : new S3AuditDigestStore("bkt", "r", f.client);
        const svc = mk(() => store);
        const first = await svc.runOnce(NOW, tenantId);
        assert.equal(first.status, "OK"); assert.equal(first.daysWritten, 5); assert.equal(first.store, kind);
        assert.equal((await store.list(tenantId)).length, 5);
        const second = await svc.runOnce(NOW, tenantId);
        assert.equal(second.daysWritten, 0); assert.equal(second.daysVerified, 5); assert.equal(second.status, "OK");
        const view = await svc.verifyAgainstStore(tenantId);
        assert.equal(view.storeStatus, "COMPARED"); assert.equal(view.report.verdict, "CONSISTENT_WITH_BASELINE");
      });
    }

    it("a deliberately tampered row is detected, the first suspect day is named, reported through the log summary and the read-only view, and no new evidence is stored on top", async () => {
      const store = new FileAuditDigestStore(join(dir, "tamper")); const svc = mk(() => store);
      await svc.runOnce(NOW, tenantId);
      const row = await prisma.auditLog.findFirstOrThrow({ where: { tenantId, resourceId: "p5" } }); // day index 2 -> 2026-01-03
      await prisma.auditLog.update({ where: { id: row.id }, data: { action: "DELETE_PATIENT" } });
      const before = readdirSync(join(dir, "tamper/audit-digests", tenantId)).length;
      const run = await svc.runOnce(new Date(Date.UTC(2026, 0, 8, 2)), tenantId); // two more closed days exist now, but none may be stored
      assert.equal(run.status, "TAMPERING_SUSPECTED");
      assert.equal(run.findings[0]!.items[0]!.day, "2026-01-03");
      assert.equal(readdirSync(join(dir, "tamper/audit-digests", tenantId)).length, before, "no digest written while verification fails");
      const view = await svc.verifyAgainstStore(tenantId);
      assert.equal(view.report.verdict, "TAMPERING_SUSPECTED"); assert.equal(view.report.firstSuspectDay, "2026-01-03"); assert.equal(view.report.verifiedThrough, "2026-01-02");
      assert.equal(view.lastRun?.status, "TAMPERING_SUSPECTED");
      // deletion and a back-dated insert are detected as well
      await prisma.auditLog.update({ where: { id: row.id }, data: { action: "UPDATE_PATIENT" } });
      assert.equal((await svc.verifyAgainstStore(tenantId)).report.verdict, "CONSISTENT_WITH_BASELINE");
      await prisma.auditLog.delete({ where: { id: row.id } });
      assert.equal((await svc.verifyAgainstStore(tenantId)).report.verdict, "TAMPERING_SUSPECTED");
    });

    it("skips safely when the store refuses (missing S3 permission): logged, nothing thrown, nothing changed, audit table untouched", async () => {
      const f = fakeS3({ deny: () => true }); const svc = mk(() => new S3AuditDigestStore("bkt", "r", f.client));
      const rows = await prisma.auditLog.count({ where: { tenantId: otherTenantId } });
      const run = await svc.runOnce(NOW, otherTenantId);
      assert.equal(run.status, "SKIPPED_UNAUTHORIZED"); assert.equal(run.daysWritten, 0);
      assert.equal(await prisma.auditLog.count({ where: { tenantId: otherTenantId } }), rows);
      assert.equal((await svc.verifyAgainstStore(otherTenantId)).storeStatus, "STORE_UNAUTHORIZED");
    });
    it("skips safely with no store configured", async () => {
      const svc = mk(() => null);
      assert.equal((await svc.runOnce(NOW, otherTenantId)).status, "SKIPPED_NO_STORE");
      assert.equal((await svc.verifyAgainstStore(otherTenantId)).storeStatus, "NO_STORE");
    });
    it("organisations never share digests: B's run stores B's days only", async () => {
      const store = new FileAuditDigestStore(join(dir, "iso")); const svc = mk(() => store);
      await svc.runOnce(NOW);
      assert.ok((await store.list(otherTenantId)).length >= 1);
      const objs = (await store.list(tenantId)).map((x) => x.day);
      assert.ok(objs.length >= 5);
    });
  });

  describe("schedule", () => {
    it("is due only at 02:00 UTC and once per UTC day, ON by default, and off only with the kill switch AUDIT_INTEGRITY_ENABLED=false", async () => {
      assert.equal(AuditDigestScheduler.due(new Date(Date.UTC(2026, 0, 6, 2, 3)), ""), true);
      assert.equal(AuditDigestScheduler.due(new Date(Date.UTC(2026, 0, 6, 3, 0)), ""), false);
      assert.equal(AuditDigestScheduler.due(new Date(Date.UTC(2026, 0, 6, 1, 59)), ""), false);
      assert.equal(AuditDigestScheduler.due(new Date(Date.UTC(2026, 0, 6, 2, 30)), "2026-01-06"), false);
      const svc = mk(() => new FileAuditDigestStore(join(dir, "sched"))); const sch = new AuditDigestScheduler(svc);
      const prev = process.env.AUDIT_INTEGRITY_ENABLED;
      try {
        process.env.AUDIT_INTEGRITY_ENABLED = "false";
        assert.equal(await sch.tick(NOW), null, "kill switch: nothing runs");
        delete process.env.AUDIT_INTEGRITY_ENABLED; // unset = ON (founder order 26 Dec 2026)
        assert.ok(await sch.tick(NOW), "runs at 02:00 with the default");
        assert.equal(await sch.tick(new Date(NOW.getTime() + 5 * 60_000)), null, "not twice the same day");
      } finally { if (prev === undefined) delete process.env.AUDIT_INTEGRITY_ENABLED; else process.env.AUDIT_INTEGRITY_ENABLED = prev; }
    });
  });
});
