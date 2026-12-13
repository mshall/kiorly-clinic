import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { automationPolicy, workflowRuntime } from "@kiorly/engines";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { hasAnyRole } from "../common/effective-roles";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { DbExecutionStore, type ExecutionDb } from "./execution-store";
import { ACTIONS, FOLLOWUP_WORKFLOW } from "./actions";

export const WORKFLOW_FLAG = "clinic.workflow_automation";
export const STARTERS = [UserRole.RECEPTIONIST, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN] as const;
export const APPROVERS = [UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN] as const;

/** The shared V5.1 workflow runtime inside the Clinic, database-persisted, behind the launch-locked flag clinic.workflow_automation (OFF). Tenant = organisation. No patient data. */
@Injectable()
export class WorkflowAutomationService implements OnModuleInit, OnModuleDestroy {
  private store: DbExecutionStore; private rt!: workflowRuntime.WorkflowRuntime; private ready: Promise<void> | null = null; private chain: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | null = null; private readonly log = new Logger("workflow-automation");
  private readonly flagOn = new Map<string, boolean>();
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(FeatureFlagsService) private readonly flags: FeatureFlagsService) {
    this.store = new DbExecutionStore(prisma as unknown as ExecutionDb);
  }
  onModuleInit() { if (process.env.JOBS_ENABLED === "false") return; this.timer = setInterval(() => void this.tick().catch((e) => this.log.warn(`tick failed: ${(e as Error).message}`)), 60_000); this.timer.unref(); }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  /** The runtime's authorize hook is synchronous; the per-organisation flag is resolved (async) before each operation and cached for its duration. */
  private async resolveFlag(tenantId: string) { this.flagOn.set(tenantId, await this.flags.isEnabled(tenantId, WORKFLOW_FLAG)); return this.flagOn.get(tenantId)!; }
  private on(tenantId: string) { return this.flagOn.get(tenantId) === true; }

  private init(): Promise<void> {
    return (this.ready ??= (async () => {
      const reg = new automationPolicy.DomainActionRegistry(); ACTIONS.forEach((a) => reg.register(a));
      const handlers = new Map<string, workflowRuntime.ActionHandler>([
        ["clinic.frontdesk.followup_create", {
          execute: async (c) => {
            const prior = await this.prisma.frontDeskFollowUpTask.findUnique({ where: { idempotencyKey: c.idempotencyKey } }); if (prior) return { effectRef: prior.id };
            const t = await this.prisma.frontDeskFollowUpTask.create({ data: { tenantId: c.tenant, title: String((c.params as { title: string }).title).slice(0, 120), idempotencyKey: c.idempotencyKey, executionId: c.execId } });
            return { effectRef: t.id };
          },
          reconcile: async (c) => ((await this.prisma.frontDeskFollowUpTask.findUnique({ where: { idempotencyKey: c.idempotencyKey } })) ? "APPLIED" : "NOT_APPLIED"),
          compensate: async (c) => { await this.prisma.frontDeskFollowUpTask.updateMany({ where: { id: c.effectRef, tenantId: c.tenant }, data: { cancelledAt: new Date() } }); },
        }],
        ["clinic.frontdesk.followup_cancel", { execute: async (c) => { await this.prisma.frontDeskFollowUpTask.updateMany({ where: { id: String(c.params.taskId), tenantId: c.tenant }, data: { cancelledAt: new Date() } }); return { effectRef: String(c.params.taskId) }; } }],
      ]);
      this.rt = new workflowRuntime.WorkflowRuntime({
        actions: reg, handlers, store: this.store, authorize: ({ tenant, action }) => this.on(tenant) && ACTIONS.some((a) => a.id === action.id),
        audit: (e) => this.store.audit(e), now: () => new Date().toISOString(), stepTimeoutMs: 8000,
      });
      this.rt.register(FOLLOWUP_WORKFLOW as unknown as workflowRuntime.WorkflowDefinition);
    })());
  }
  private exclusive<T>(tenantId: string | null, fn: () => Promise<T> | T): Promise<T> {
    const run = async () => { await this.init(); if (tenantId) await this.resolveFlag(tenantId); await this.store.refresh(); try { return await fn(); } finally { await this.store.flush(); } };
    const p = this.chain.then(run, run); this.chain = p.catch(() => undefined); return p;
  }

  async status(u: JwtUser) { const t = requireTenantId(u); return { enabled: await this.resolveFlag(t), flag: WORKFLOW_FLAG, actions: ACTIONS.map((a) => ({ id: a.id, risk: a.risk, maxAuthority: a.maxAuthority, requiresApproval: a.requiresApproval })), taxBoundary: "PROHIBITED_BY_FOUNDER_POLICY", valueResults: "NOT_MEASURED" }; }
  executions(u: JwtUser) { const t = requireTenantId(u); return this.exclusive(t, () => this.rt.all(t).map((e) => ({ id: e.id, workflowId: e.workflowId, status: e.status, dryRun: e.dryRun, startedBy: e.startedBy, startedAt: e.startedAt, failure: e.failure, approval: e.approval, effects: e.effects, wouldHave: e.wouldHave }))); }
  center(u: JwtUser) { const t = requireTenantId(u); return this.exclusive(t, async () => { const { automationStudio } = await import("@kiorly/engines"); return automationStudio.orgCenter(t, this.rt.all(t)); }); }

  async start(u: JwtUser, b: { eventId: string; title: string; dryRun?: boolean }) {
    const t = requireTenantId(u); if (!hasAnyRole(u, STARTERS)) throw new ForbiddenException("Not allowed to start an automation");
    return this.exclusive(t, async () => {
      if (!this.on(t)) return { ok: false as const, code: "FEATURE_DISABLED", detail: WORKFLOW_FLAG };
      const dup = await this.prisma.workflowExecution.findFirst({ where: { tenantId: t, workflowId: FOLLOWUP_WORKFLOW.id, triggerKey: b.eventId } });
      if (dup) return { ok: false as const, code: "DUPLICATE_TRIGGER", detail: b.eventId };
      const s = this.rt.start(FOLLOWUP_WORKFLOW.id, { eventId: b.eventId, tenant: t, actorId: u.userId, input: { title: b.title }, dryRun: !!b.dryRun });
      if (!s.ok) return s;
      this.store.setTriggerKey(s.exec.id, b.eventId);
      const e = await this.rt.advance(s.exec.id, t); return { ok: true as const, id: e.id, status: e.status };
    });
  }
  async approve(u: JwtUser, id: string) {
    const t = requireTenantId(u); if (!hasAnyRole(u, APPROVERS)) throw new ForbiddenException("Not allowed to approve an automation");
    return this.exclusive(t, async () => {
      const e = this.rt.get(id, t); if (!e?.approval) throw new NotFoundException("NOT_WAITING_FOR_APPROVAL");
      const r = this.rt.approve(id, t, { id: u.userId, tenant: t, permissions: ["automation.approve"], active: true }, e.approval.paramsHash);
      if (!r.ok) return r; const after = await this.rt.advance(id, t); return { ok: true as const, status: after.status };
    });
  }
  async cancel(u: JwtUser, id: string) {
    const t = requireTenantId(u); if (!hasAnyRole(u, STARTERS)) throw new ForbiddenException("Not allowed to cancel an automation");
    return this.exclusive(t, async () => { if (!this.rt.get(id, t)) throw new BadRequestException("UNKNOWN_EXECUTION"); const e = await this.rt.cancel(id, t, u.userId); return { ok: true as const, status: e.status }; });
  }
  /** Timer/recovery: only for organisations with the flag ON (the authorize hook refuses the rest). */
  async tick() {
    const tenants = (await this.prisma.workflowExecution.findMany({ where: { status: { notIn: ["COMPLETED", "FAILED", "CANCELLED", "COMPENSATED", "KILLED"] } }, select: { tenantId: true }, distinct: ["tenantId"] })).map((r) => r.tenantId);
    for (const t of tenants) await this.resolveFlag(t);
    return this.exclusive(null, async () => { const w = this.rt.tick(); const r = await this.rt.recover(); return { woken: w.length, recovered: r.length }; });
  }
}
