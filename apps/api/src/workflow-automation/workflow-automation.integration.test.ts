/**
 * V5.1 workflow runtime in the Clinic, real Postgres, real service (flag clinic.workflow_automation).
 * Proves: OFF refuses to act; ON waits for approval by a DIFFERENT, authorised person, then creates exactly one internal task;
 * state survives a restart (a second service instance over the same database); tenants never see each other; dry run and cancel create nothing.
 * No patient data: the task holds a short staff-written title only. Synthetic organisations, cleaned up afterwards.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { WorkflowAutomationService } from "./workflow-automation.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
process.env.JOBS_ENABLED = "false";
const prisma = createPrismaClient();
const suffix = `${Date.now()}`.slice(-9);

describe("V5.1 workflow automation in the Clinic", () => {
  let w: ThWorld, other: ThWorld; let on = false;
  const flags = { isEnabled: async () => on } as never;
  const mk = () => new WorkflowAutomationService(prisma as unknown as PrismaService, flags);
  let svc: WorkflowAutomationService;
  const user = (world: ThWorld, id: string, role: UserRole): JwtUser => ({ userId: id, tenantId: world.tenantId, email: `${id}@t.test`, role, additionalRoles: [], isTenantOwner: false });
  const front = () => user(w, "u-reception", UserRole.RECEPTIONIST);
  const manager = () => user(w, "u-manager", UserRole.BRANCH_MANAGER);

  before(async () => { await prisma.$connect(); w = await buildThWorld(prisma, suffix); other = await buildThWorld(prisma, `${suffix}9`.slice(-9)); svc = mk(); });
  after(async () => {
    for (const x of [w, other]) if (x) {
      await prisma.frontDeskFollowUpTask.deleteMany({ where: { tenantId: x.tenantId } }); await prisma.workflowAuditEvent.deleteMany({ where: { tenantId: x.tenantId } }); await prisma.workflowExecution.deleteMany({ where: { tenantId: x.tenantId } });
      await prisma.tenant.delete({ where: { id: x.tenantId } }).catch(() => undefined); await prisma.market.delete({ where: { id: x.marketId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });
  const tasks = (world: ThWorld) => prisma.frontDeskFollowUpTask.count({ where: { tenantId: world.tenantId } });

  it("OFF: status says so and a start cannot act", async () => {
    on = false;
    const st = await svc.status(front()); assert.deepEqual({ e: st.enabled, t: st.taxBoundary, v: st.valueResults }, { e: false, t: "PROHIBITED_BY_FOUNDER_POLICY", v: "NOT_MEASURED" });
    const r = await svc.start(front(), { eventId: "off-1", title: "Call back list" }); assert.equal(r.ok, false);
    assert.equal(await tasks(w), 0);
  });

  it("ON: waits for approval; the starter cannot approve; a manager approves; exactly one task; durable across a restart; tenants isolated", async () => {
    on = true;
    const s = await svc.start(front(), { eventId: "ev-1", title: "Call back list" }); assert.ok(s.ok, JSON.stringify(s)); assert.equal((s as { status: string }).status, "WAITING_APPROVAL");
    const id = (s as { id: string }).id;
    assert.equal(await tasks(w), 0, "nothing before approval");
    assert.equal(((await svc.start(front(), { eventId: "ev-1", title: "Call back list" })) as { code?: string }).code, "DUPLICATE_TRIGGER");
    await assert.rejects(() => svc.approve(front(), id), /Not allowed/);
    const restarted = mk();
    const same = await restarted.approve(user(w, "u-reception", UserRole.BRANCH_MANAGER), id);
    assert.equal(same.ok, false, "the starter, even as manager, cannot approve their own run (separation of duties)");
    const ok = await restarted.approve(manager(), id); assert.deepEqual({ ok: ok.ok, st: (ok as { status: string }).status }, { ok: true, st: "COMPLETED" });
    assert.equal(await tasks(w), 1);
    const row = await prisma.workflowExecution.findUnique({ where: { id } }); assert.equal(row?.status, "COMPLETED"); assert.ok(row!.version > 1);
    assert.ok((await prisma.workflowAuditEvent.count({ where: { execId: id } })) >= 4);
    assert.equal((await mk().executions(manager())).length, 1);
    assert.equal((await mk().executions(user(other, "o-mgr", UserRole.BRANCH_MANAGER))).length, 0, "tenant isolation");
    await assert.rejects(() => mk().approve(user(other, "o-mgr", UserRole.BRANCH_MANAGER), id), /NOT_WAITING_FOR_APPROVAL/);
  });

  it("cancel and dry run create no task", async () => {
    on = true; const before = await tasks(w);
    const s = await svc.start(front(), { eventId: "ev-2", title: "Recall list" }); const c = await svc.cancel(front(), (s as { id: string }).id); assert.equal(c.ok, true);
    await svc.start(front(), { eventId: "ev-3", title: "Recall list", dryRun: true });
    assert.equal(await tasks(w), before);
  });
});
