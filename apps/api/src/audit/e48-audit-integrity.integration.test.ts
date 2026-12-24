import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NotFoundException, UnauthorizedException } from "@nestjs/common";
import { Prisma, UserRole } from "@prisma/client";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { AuditIntegrityService } from "./audit-integrity.service";

const prisma = createPrismaClient();
const svc = new AuditIntegrityService(prisma as unknown as PrismaService);

/** E48: the verifier against real Postgres: consistent log, then edit / delete / back-dated insert are each detected; org scoping, admin only, flag off; read-only. */
describe("E48 audit tamper evidence (real database)", () => {
  const stamp = Date.now();
  const O: { id: string; admin: JwtUser; desk: JwtUser }[] = [];
  const at = (d: number, h = 10) => new Date(Date.UTC(2026, 0, 1 + d, h));
  const log = (tenantId: string, n: number, d: number, extra: Partial<Prisma.AuditLogUncheckedCreateInput> = {}) =>
    prisma.auditLog.create({ data: { id: `c${(Date.UTC(2026, 0, 1 + d, 10) + n).toString(36).padStart(8, "0")}${String(n).padStart(16, "0")}`, tenantId, action: "UPDATE_PATIENT", resource: "Patient", resourceId: `p${n}`, metadata: { n }, createdAt: at(d, 10), ...extra } });

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    for (const tag of ["A", "B"]) {
      const tenantId = (await prisma.tenant.create({ data: { name: `E48 ${tag} ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
      const mk = async (role: UserRole, n: string) => { const u = await prisma.user.create({ data: { tenantId, email: `e48.${tag}.${n}.${stamp}@example.com`, passwordHash: "x", displayName: n, role } }); return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [] } as unknown as JwtUser; };
      O.push({ id: tenantId, admin: await mk(UserRole.GROUP_ADMIN, "admin"), desk: await mk(UserRole.RECEPTIONIST, "desk") });
    }
    for (let i = 0; i < 9; i++) await log(O[0]!.id, i, Math.floor(i / 3));
    for (let i = 0; i < 4; i++) await log(O[1]!.id, 100 + i, 0);
  });
  after(async () => {
    delete process.env.AUDIT_INTEGRITY_ENABLED;
    for (const o of O) { await prisma.auditLog.deleteMany({ where: { tenantId: o.id } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: o.id } }).catch(() => undefined); }
    await prisma.$disconnect();
  });

  it("fingerprint without a baseline is honest about what it proves; same log twice gives the same digests", async () => {
    const a = await svc.verify(O[0]!.id); const b = await svc.verify(O[0]!.id);
    assert.equal(a.verdict, "NO_BASELINE_FINGERPRINT_ONLY");
    assert.equal(a.rows, 9);
    assert.deepEqual(a.days.map((d) => d.count), [3, 3, 3]);
    assert.equal(a.headDigest, b.headDigest);
  });

  it("an untouched log is CONSISTENT_WITH_BASELINE, and organisations are separate chains", async () => {
    const base = (await svc.verify(O[0]!.id)).days.map((d) => ({ day: d.day, digest: d.digest }));
    const again = await svc.verify(O[0]!.id, base);
    assert.equal(again.verdict, "CONSISTENT_WITH_BASELINE");
    assert.equal(again.verifiedThrough, "2026-01-03");
    assert.equal((await svc.verify(O[1]!.id)).rows, 4);
    assert.notEqual((await svc.verify(O[1]!.id)).headDigest, again.headDigest);
  });

  it("detects an edited row, a deleted row and a back-dated insert, and localises the first suspect day", async () => {
    const base = (await svc.verify(O[0]!.id)).days.map((d) => ({ day: d.day, digest: d.digest }));
    const t = O[0]!.id;
    const target = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: t, resourceId: "p4" } });
    const orig = { action: target.action, metadata: target.metadata };
    await prisma.auditLog.update({ where: { id: target.id }, data: { action: "DELETE_PATIENT", metadata: { n: 4, edited: true } } });
    let r = await svc.verify(t, base);
    assert.equal(r.verdict, "TAMPERING_SUSPECTED");
    assert.equal(r.firstSuspectDay, "2026-01-02");
    assert.equal(r.verifiedThrough, "2026-01-01");
    await prisma.auditLog.update({ where: { id: target.id }, data: { action: orig.action, metadata: orig.metadata as Prisma.InputJsonValue } });
    assert.equal((await svc.verify(t, base)).verdict, "CONSISTENT_WITH_BASELINE", "restoring the row restores the proof");

    const gone = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: t, resourceId: "p8" } });
    await prisma.auditLog.delete({ where: { id: gone.id } });
    r = await svc.verify(t, base);
    assert.equal(r.verdict, "TAMPERING_SUSPECTED"); assert.equal(r.firstSuspectDay, "2026-01-03");
    await prisma.auditLog.create({ data: { ...gone } as Prisma.AuditLogUncheckedCreateInput });

    await log(t, 77, 0, { id: `cbackdated${stamp.toString(36).padEnd(15, "0")}`, createdAt: at(0, 11) });
    r = await svc.verify(t, base);
    assert.equal(r.verdict, "TAMPERING_SUSPECTED"); assert.equal(r.firstSuspectDay, "2026-01-01");
  });

  it("endpoint rules: ON by default, 404 only with the kill switch AUDIT_INTEGRITY_ENABLED=false, administrators of the caller's own organisation only", async () => {
    process.env.AUDIT_INTEGRITY_ENABLED = "false";
    await assert.rejects(svc.verifyForUser(O[0]!.admin), NotFoundException);
    delete process.env.AUDIT_INTEGRITY_ENABLED; // founder order 26 Dec 2026: unset means ON
    assert.equal((await svc.verifyForUser(O[1]!.admin)).rows, 4, "unset = on");
    await assert.rejects(svc.verifyForUser(O[0]!.desk), UnauthorizedException, "still administrators only with the default");
    process.env.AUDIT_INTEGRITY_ENABLED = "true";
    await assert.rejects(svc.verifyForUser(O[0]!.desk), UnauthorizedException);
    assert.equal((await svc.verifyForUser(O[1]!.admin)).rows, 4, "B's administrator sees only B's log");
    assert.equal((await svc.verifyForUser(O[0]!.admin)).tenantId, O[0]!.id);
  });

  it("is read-only: verifying changes no row", async () => {
    const t = O[1]!.id;
    const snap = async () => JSON.stringify(await prisma.auditLog.findMany({ where: { tenantId: t }, orderBy: { id: "asc" } }));
    const before = await snap();
    await svc.verify(t); await svc.verify(t);
    assert.equal(await snap(), before);
  });

  it("the job script writes a baseline with --out and exits 1 when a later run finds tampering", () => {
    const dir = mkdtempSync(join(tmpdir(), "e48-"));
    const f = join(dir, "baseline.json");
    const run = (args: string[]) => spawnSync("npx", ["tsx", "scripts/audit-integrity-verify.ts", "--tenant", O[1]!.id, ...args], { cwd: join(__dirname, "../.."), env: process.env, encoding: "utf8" });
    const first = run(["--out", f]);
    assert.equal(first.status, 0, first.stdout + first.stderr);
    assert.match(first.stdout, /NO_BASELINE_FINGERPRINT_ONLY/);
    const ok = run(["--baseline", f]);
    assert.equal(ok.status, 0); assert.match(ok.stdout, /CONSISTENT_WITH_BASELINE/);
    const b = JSON.parse(readFileSync(f, "utf8")) as Record<string, { day: string; digest: string }[]>;
    b[O[1]!.id]![0]!.digest = "f".repeat(64); writeFileSync(f, JSON.stringify(b));
    const bad = run(["--baseline", f]);
    assert.equal(bad.status, 1); assert.match(bad.stdout, /TAMPERING_SUSPECTED/);
  });
});
