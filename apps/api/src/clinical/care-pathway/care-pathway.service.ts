import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, UserRole } from "@prisma/client";
import { AuditService } from "../../audit/audit.service";
import type { JwtUser } from "../../auth/jwt-user";
import { hasAnyRoleInSet } from "../../common/effective-roles";
import { PrismaService } from "../../prisma/prisma.service";
import { pathway as engine } from "@kiorly/engines";

type Instance = engine.Instance;
type Pathway = engine.Pathway;
type Step = engine.Step;
const { complete, next, overdue, validatePathway } = engine;

/**
 * E21 Care Pathway (Phase 0 engine integration). Versioned pathways (post-op, chronic care) with guarded steps, due offsets and owners, run per patient.
 * OFF by default: `CARE_PATHWAY_ENABLED` unset means the endpoints answer 404 and nothing is written. Purely additive: no existing table,
 * route or workflow reads these rows, and completing a step creates no order, invoice, message or clinical record.
 * Pathway decisions come from the shared `@kiorly/engines` pathway runtime, not from local rules.
 */
export const carePathwayEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => env.CARE_PATHWAY_ENABLED === "true";

const DEFINE_ROLES: ReadonlySet<UserRole> = new Set([UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN]);
const RUN_ROLES: ReadonlySet<UserRole> = new Set([UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.PHYSICIAN, UserRole.NURSE]);
const OWNERS = new Set(["DOCTOR", "NURSE", "PATIENT", "SYSTEM"]);
const MAX_STEPS = 100;

export type PathwayInput = { code: string; name: string; steps: Step[] };

/** Shape check for client-supplied steps (the engine validates graph rules). Returns problems, empty when fine. */
export function stepShapeErrors(steps: unknown): string[] {
  if (!Array.isArray(steps) || steps.length === 0) return ["steps must be a non-empty array"];
  if (steps.length > MAX_STEPS) return [`at most ${MAX_STEPS} steps`];
  const errs: string[] = [];
  steps.forEach((s, i) => {
    const o = s as Record<string, unknown> | null;
    if (!o || typeof o !== "object") return void errs.push(`step ${i} is not an object`);
    if (typeof o.id !== "string" || !/^[A-Za-z0-9._-]{1,64}$/.test(o.id)) errs.push(`step ${i}: bad id`);
    if (typeof o.title !== "string" || !o.title.trim() || o.title.length > 200) errs.push(`step ${i}: bad title`);
    if (typeof o.owner !== "string" || !OWNERS.has(o.owner)) errs.push(`step ${i}: bad owner`);
    if (typeof o.dueAfterHours !== "number" || !Number.isFinite(o.dueAfterHours) || o.dueAfterHours < 0 || o.dueAfterHours > 24 * 365 * 5) errs.push(`step ${i}: bad dueAfterHours`);
    if (!Array.isArray(o.requires) || o.requires.some((r) => typeof r !== "string")) errs.push(`step ${i}: bad requires`);
    if (o.optional !== undefined && typeof o.optional !== "boolean") errs.push(`step ${i}: bad optional`);
  });
  return errs;
}

@Injectable()
export class CarePathwayService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private tenant(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Organisation context required");
    return user.tenantId;
  }
  private needRun(user: JwtUser) {
    if (!hasAnyRoleInSet(user, RUN_ROLES)) throw new ForbiddenException("Not allowed to run care pathways");
  }
  private toPathway(row: { code: string; version: number; steps: Prisma.JsonValue }): Pathway {
    return { id: row.code, version: row.version, steps: row.steps as unknown as Step[] };
  }
  private toInstance(row: { tenantId: string; patientId: string; version: number; startedAt: Date; done: Prisma.JsonValue }, code: string): Instance {
    return { pathwayId: code, version: row.version, patientId: row.patientId, tenantId: row.tenantId, startedAt: row.startedAt.getTime(), done: row.done as Record<string, number> };
  }

  async definePathway(user: JwtUser, input: PathwayInput) {
    const tenantId = this.tenant(user);
    if (!hasAnyRoleInSet(user, DEFINE_ROLES)) throw new ForbiddenException("Only organisation administrators define pathways");
    if (typeof input.code !== "string" || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(input.code)) throw new BadRequestException("code must be lowercase letters, digits, - or _");
    if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 200) throw new BadRequestException("name required");
    const shape = stepShapeErrors(input.steps);
    if (shape.length) throw new BadRequestException({ message: "Invalid pathway", errors: shape });
    const errors = validatePathway({ id: input.code, version: 0, steps: input.steps });
    if (errors.length) throw new BadRequestException({ message: "Invalid pathway", errors });
    // A new definition is always a new version; existing instances keep running the version they started on.
    for (let attempt = 0; attempt < 3; attempt++) {
      const last = await this.prisma.carePathway.findFirst({ where: { tenantId, code: input.code }, orderBy: { version: "desc" }, select: { version: true } });
      try {
        const row = await this.prisma.carePathway.create({
          data: { tenantId, code: input.code, version: (last?.version ?? 0) + 1, name: input.name.trim(), steps: input.steps as unknown as Prisma.InputJsonValue, createdBy: user.userId },
        });
        await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "CARE_PATHWAY_DEFINED", resource: "CarePathway", resourceId: row.id, metadata: { code: row.code, version: row.version, steps: input.steps.length } });
        return row;
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      }
    }
    throw new ConflictException("Concurrent pathway edit, retry");
  }

  async listPathways(user: JwtUser) {
    this.needRun(user);
    return this.prisma.carePathway.findMany({ where: { tenantId: this.tenant(user) }, orderBy: [{ code: "asc" }, { version: "desc" }] });
  }

  async startInstance(user: JwtUser, patientId: string, code: string) {
    this.needRun(user);
    const tenantId = this.tenant(user);
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException("Patient not found");
    const pathway = await this.prisma.carePathway.findFirst({ where: { tenantId, code }, orderBy: { version: "desc" } });
    if (!pathway) throw new NotFoundException("Pathway not found");
    const open = await this.prisma.carePathwayInstance.findFirst({ where: { tenantId, patientId, status: "ACTIVE", pathway: { code } }, select: { id: true } });
    if (open) throw new ConflictException("Patient is already on this pathway");
    const row = await this.prisma.carePathwayInstance.create({ data: { tenantId, pathwayId: pathway.id, patientId, version: pathway.version, startedBy: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "CARE_PATHWAY_STARTED", resource: "CarePathwayInstance", resourceId: row.id, metadata: { code, version: pathway.version } });
    return this.view(row.id, tenantId);
  }

  async completeStep(user: JwtUser, instanceId: string, stepId: string) {
    this.needRun(user);
    const tenantId = this.tenant(user);
    const row = await this.prisma.carePathwayInstance.findFirst({ where: { id: instanceId, tenantId }, include: { pathway: true } });
    if (!row) throw new NotFoundException("Instance not found");
    if (row.status !== "ACTIVE") throw new ConflictException("Instance is not active");
    const pathway = this.toPathway(row.pathway);
    let updated: Instance;
    try {
      updated = complete(pathway, this.toInstance(row, row.pathway.code), stepId, Date.now());
    } catch (e) {
      const m = e instanceof Error ? e.message : "rejected";
      if (m === "unknown step") throw new NotFoundException(m);
      throw new ConflictException(m);
    }
    const finished = pathway.steps.every((s) => s.optional || updated.done[s.id] !== undefined);
    // Compare-and-set on the previous `done` so two concurrent completions cannot both pass the guard.
    const res = await this.prisma.carePathwayInstance.updateMany({
      where: { id: row.id, tenantId, status: "ACTIVE", done: { equals: row.done as Prisma.InputJsonValue } },
      data: { done: updated.done as unknown as Prisma.InputJsonValue, ...(finished ? { status: "COMPLETED", completedAt: new Date() } : {}) },
    });
    if (res.count !== 1) throw new ConflictException("Instance changed, retry");
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "CARE_PATHWAY_STEP_COMPLETED", resource: "CarePathwayInstance", resourceId: row.id, metadata: { stepId, finished } });
    return this.view(row.id, tenantId);
  }

  async view(instanceId: string, tenantId: string) {
    const row = await this.prisma.carePathwayInstance.findFirst({ where: { id: instanceId, tenantId }, include: { pathway: true } });
    if (!row) throw new NotFoundException("Instance not found");
    const pathway = this.toPathway(row.pathway);
    const inst = this.toInstance(row, row.pathway.code);
    return { id: row.id, patientId: row.patientId, code: row.pathway.code, version: row.version, status: row.status, startedAt: row.startedAt, completedAt: row.completedAt, done: inst.done, next: next(pathway, inst), overdue: row.status === "ACTIVE" ? overdue(pathway, inst, Date.now()) : [] };
  }

  async getInstance(user: JwtUser, instanceId: string) {
    this.needRun(user);
    return this.view(instanceId, this.tenant(user));
  }

  async forPatient(user: JwtUser, patientId: string) {
    this.needRun(user);
    const tenantId = this.tenant(user);
    const rows = await this.prisma.carePathwayInstance.findMany({ where: { tenantId, patientId }, select: { id: true }, orderBy: { startedAt: "desc" }, take: 50 });
    return Promise.all(rows.map((r) => this.view(r.id, tenantId)));
  }

  async cancel(user: JwtUser, instanceId: string) {
    this.needRun(user);
    const tenantId = this.tenant(user);
    const res = await this.prisma.carePathwayInstance.updateMany({ where: { id: instanceId, tenantId, status: "ACTIVE" }, data: { status: "CANCELLED", completedAt: new Date() } });
    if (res.count !== 1) throw new NotFoundException("Active instance not found");
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "CARE_PATHWAY_CANCELLED", resource: "CarePathwayInstance", resourceId: instanceId });
    return this.view(instanceId, tenantId);
  }
}
