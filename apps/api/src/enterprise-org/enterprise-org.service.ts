import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  EnterpriseApprovalStatus,
  EnterprisePolicyKind,
  EnterprisePolicyVersionStatus,
  OrgStructureNodeType,
  UserRole,
} from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { hasAnyRole, hasRole } from "../common/effective-roles";
import { AuditService } from "../audit/audit.service";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { entitlementTruthy } from "../entitlements/entitlement-value";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { policyRequestHash, validateIdempotencyKey } from "./policy-publish.core";
import { approvalExceedsThreshold, parseApprovalThresholdRules } from "./approval-thresholds.core";
import { ENTERPRISE_ORG_FLAG } from "./enterprise-org.constants";
import type { CreateApprovalDto, CreateOrgNodeDto, ResolveApprovalDto, UpsertPolicyDto } from "./enterprise-org.dto";
import { ancestorScopeChain, resolveApprovalThresholds, type PublishedPolicyVersion } from "./policy-resolution.core";
import { buildStructureTree, isValidOrgStructureParent } from "./org-structure.core";

const STRUCTURE_READERS: UserRole[] = [
  UserRole.GROUP_ADMIN,
  UserRole.GROUP_SUPERVISOR,
  UserRole.CLINIC_ADMIN,
  UserRole.BRANCH_MANAGER,
  UserRole.HR_OFFICER,
  UserRole.FINANCE_OFFICER,
];
const STRUCTURE_WRITERS: UserRole[] = [UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const APPROVERS: UserRole[] = [UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER, UserRole.FINANCE_OFFICER];

@Injectable()
export class EnterpriseOrgService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly entitlements: EntitlementsService,
    private readonly audit: AuditService,
  ) {}

  private async entitled(tenantId: string): Promise<boolean> {
    const bundle = await this.entitlements.resolve(tenantId);
    return entitlementTruthy(bundle.entitlements.enterprise_org);
  }

  async status(u: JwtUser) {
    const tenantId = requireTenantId(u);
    const [flagOn, entitled, nodeCount] = await Promise.all([
      this.flags.isEnabled(tenantId, ENTERPRISE_ORG_FLAG),
      this.entitled(tenantId),
      this.prisma.orgStructureNode.count({ where: { tenantId, disabledAt: null } }),
    ]);
    return {
      flag: ENTERPRISE_ORG_FLAG,
      entitled,
      enabled: flagOn && entitled,
      mode: nodeCount === 0 ? "clinic_simple" : "enterprise_structure",
      structureNodeCount: nodeCount,
    };
  }

  private assertStructureRead(u: JwtUser) {
    if (!hasAnyRole(u, STRUCTURE_READERS) && !u.isTenantOwner) {
      throw new ForbiddenException("Not allowed to view enterprise organization data");
    }
  }

  private async assertWrites(tenantId: string) {
    if (!(await this.entitled(tenantId))) {
      throw new ForbiddenException({ code: "PLAN_UPGRADE_REQUIRED", entitlement: "enterprise_org" });
    }
    if (!(await this.flags.isEnabled(tenantId, ENTERPRISE_ORG_FLAG))) {
      throw new ForbiddenException({ code: "FEATURE_DISABLED", detail: ENTERPRISE_ORG_FLAG });
    }
  }

  async getStructure(u: JwtUser) {
    const tenantId = requireTenantId(u);
    this.assertStructureRead(u);
    const st = await this.status(u);
    const rows = await this.prisma.orgStructureNode.findMany({
      where: { tenantId },
      select: { id: true, parentId: true, nodeType: true, nameEn: true, nameAr: true, clinicId: true, sortOrder: true, disabledAt: true },
    });
    const clinics = await this.prisma.clinic.findMany({
      where: { tenantId, recordStatus: "ACTIVE" },
      select: { id: true, nameEn: true, parentClinicId: true },
    });
    return { ...st, enterpriseTree: buildStructureTree(rows), legacyClinicTree: clinics };
  }

  async createNode(u: JwtUser, body: CreateOrgNodeDto) {
    const tenantId = requireTenantId(u);
    if (!hasAnyRole(u, STRUCTURE_WRITERS) && !u.isTenantOwner) {
      throw new ForbiddenException("Only group administrators can change the organization structure");
    }
    await this.assertWrites(tenantId);
    const parentId = body.parentId?.trim() || null;
    let parentType: OrgStructureNodeType | null = null;
    if (parentId) {
      const parent = await this.prisma.orgStructureNode.findFirst({ where: { id: parentId, tenantId } });
      if (!parent || parent.disabledAt) throw new NotFoundException("Parent node not found");
      parentType = parent.nodeType;
    }
    if (!isValidOrgStructureParent(body.nodeType, parentType)) {
      throw new BadRequestException("Invalid parent for this node type");
    }
    if (body.clinicId) {
      if (body.nodeType !== OrgStructureNodeType.BRANCH) throw new BadRequestException("Only BRANCH nodes may link a clinic");
      const clinic = await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId } });
      if (!clinic) throw new NotFoundException("Clinic not found");
    }
    const node = await this.prisma.orgStructureNode.create({
      data: {
        tenantId,
        parentId,
        nodeType: body.nodeType,
        nameEn: body.nameEn.trim(),
        nameAr: (body.nameAr ?? "").trim(),
        clinicId: body.clinicId ?? null,
        sortOrder: body.sortOrder ?? 0,
      },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: u.userId,
      clinicId: body.clinicId ?? null,
      action: "enterprise.org_structure.create",
      resource: "OrgStructureNode",
      resourceId: node.id,
      metadata: { nodeType: node.nodeType },
    });
    return node;
  }

  async listPolicies(u: JwtUser) {
    const tenantId = requireTenantId(u);
    this.assertStructureRead(u);
    return this.prisma.enterprisePolicy.findMany({
      where: { tenantId },
      include: { versions: { orderBy: { version: "desc" }, take: 5 }, scopeNode: { select: { id: true, nameEn: true, nodeType: true } } },
    });
  }

  async publishPolicy(u: JwtUser, body: UpsertPolicyDto) {
    return (await this.publishPolicyIdempotent(u, body, undefined)).version;
  }

  /**
   * ADR-212. Serialised per (tenant, kind, scope) by a transaction advisory lock taken BEFORE any read; the optional
   * Idempotency-Key makes a retry return the original version (replayed = true) and a reused key with a different payload 409.
   * Without a key, a second publish for an effectiveFrom that already has a PUBLISHED version is a 409, never a silent duplicate.
   */
  async publishPolicyIdempotent(u: JwtUser, body: UpsertPolicyDto, rawKey: string | undefined) {
    const tenantId = requireTenantId(u);
    if (!hasRole(u, UserRole.GROUP_ADMIN) && !u.isTenantOwner) {
      throw new ForbiddenException("Only group administrators can publish enterprise policies");
    }
    await this.assertWrites(tenantId);
    if (body.kind !== EnterprisePolicyKind.APPROVAL_THRESHOLDS) throw new BadRequestException("Unsupported policy kind");
    const rules = parseApprovalThresholdRules(body.rules);
    if (rules === null) throw new BadRequestException("Invalid approval threshold rules");
    const idempotencyKey = validateIdempotencyKey(rawKey);
    if (idempotencyKey === "invalid") throw new BadRequestException("Idempotency-Key must be 8 to 200 visible characters");
    const scopeNodeId = body.scopeNodeId?.trim() || null;
    if (scopeNodeId) {
      const scope = await this.prisma.orgStructureNode.findFirst({ where: { id: scopeNodeId, tenantId, disabledAt: null } });
      if (!scope) throw new NotFoundException("Scope node not found");
    }
    const effectiveFrom = new Date(body.effectiveFrom);
    if (Number.isNaN(effectiveFrom.getTime())) throw new BadRequestException("effectiveFrom is invalid");
    const requestHash = policyRequestHash({ kind: body.kind, scopeNodeId, rules, effectiveFrom: effectiveFrom.toISOString() });
    const outcome = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`enterprise-policy:${tenantId}:${body.kind}:${scopeNodeId ?? ""}`}))`;
      const existing = await tx.enterprisePolicy.findFirst({ where: { tenantId, kind: body.kind, scopeNodeId } });
      const policyRow = existing ?? (await tx.enterprisePolicy.create({ data: { tenantId, kind: body.kind, scopeNodeId } }));
      if (idempotencyKey) {
        const prior = await tx.enterprisePolicyVersion.findUnique({ where: { policyId_idempotencyKey: { policyId: policyRow.id, idempotencyKey } } });
        if (prior) {
          if (prior.requestHash !== requestHash) {
            throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", detail: "Idempotency-Key was used with a different policy payload" });
          }
          return { replayed: true as const, version: prior };
        }
      }
      const sameStart = await tx.enterprisePolicyVersion.findFirst({
        where: { policyId: policyRow.id, status: EnterprisePolicyVersionStatus.PUBLISHED, effectiveFrom },
      });
      if (sameStart) {
        throw new ConflictException({ code: "POLICY_VERSION_EXISTS", detail: "A published version already starts at this effectiveFrom", existingVersion: sameStart.version });
      }
      const last = await tx.enterprisePolicyVersion.findFirst({ where: { policyId: policyRow.id }, orderBy: { version: "desc" } });
      const version = (last?.version ?? 0) + 1;
      await tx.enterprisePolicyVersion.updateMany({
        where: {
          policyId: policyRow.id,
          status: EnterprisePolicyVersionStatus.PUBLISHED,
          effectiveFrom: { lt: effectiveFrom },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: effectiveFrom } }],
        },
        data: { effectiveTo: effectiveFrom, status: EnterprisePolicyVersionStatus.SUPERSEDED },
      });
      // A back-dated publish must not stay open-ended when a later-starting version already exists: bound it at that start,
      // so exactly one PUBLISHED version is open-ended regardless of arrival order.
      const nextLater = await tx.enterprisePolicyVersion.findFirst({
        where: { policyId: policyRow.id, status: EnterprisePolicyVersionStatus.PUBLISHED, effectiveFrom: { gt: effectiveFrom } },
        orderBy: { effectiveFrom: "asc" },
      });
      const created = await tx.enterprisePolicyVersion.create({
        data: {
          policyId: policyRow.id,
          version,
          status: EnterprisePolicyVersionStatus.PUBLISHED,
          effectiveFrom,
          effectiveTo: nextLater?.effectiveFrom ?? null,
          rules: rules as object,
          publishedAt: new Date(),
          publishedByUserId: u.userId,
          createdByUserId: u.userId,
          idempotencyKey,
          requestHash,
        },
      });
      return { replayed: false as const, version: created };
    });
    if (!outcome.replayed) {
      await this.audit.recordEvent({
        tenantId,
        actorId: u.userId,
        clinicId: null,
        action: "enterprise.policy.publish",
        resource: "EnterprisePolicyVersion",
        resourceId: outcome.version.id,
        metadata: { kind: body.kind, scopeNodeId, version: outcome.version.version },
      });
    }
    return outcome;
  }

  async resolvedThresholds(tenantId: string, clinicId: string | null, at = new Date()) {
    const nodes = await this.prisma.orgStructureNode.findMany({
      where: { tenantId, disabledAt: null },
      select: { id: true, parentId: true, clinicId: true },
    });
    const nodeMap = new Map(nodes.map((n) => [n.id, { id: n.id, parentId: n.parentId }]));
    let scopeNodeId: string | null = null;
    if (clinicId) scopeNodeId = nodes.find((n) => n.clinicId === clinicId)?.id ?? null;
    const chain = ancestorScopeChain(scopeNodeId, nodeMap);
    const policies = await this.prisma.enterprisePolicy.findMany({
      where: { tenantId, kind: EnterprisePolicyKind.APPROVAL_THRESHOLDS },
      include: { versions: { where: { status: EnterprisePolicyVersionStatus.PUBLISHED } } },
    });
    const flat: PublishedPolicyVersion[] = policies.flatMap((p) =>
      p.versions.map((v) => ({ scopeNodeId: p.scopeNodeId, effectiveFrom: v.effectiveFrom, effectiveTo: v.effectiveTo, rules: v.rules })),
    );
    return resolveApprovalThresholds(flat, chain, at);
  }

  /**
   * Business-ops enforcement hook: the published enterprise `refundAmountMinor` for a clinic (child scope over parent),
   * or null when the tenant is not entitled, the flag is OFF, or no policy applies — so legacy behavior is unchanged.
   */
  async enforcedRefundThresholdMinor(tenantId: string, clinicId: string | null, at = new Date()): Promise<number | null> {
    if (!(await this.entitled(tenantId))) return null;
    if (!(await this.flags.isEnabled(tenantId, ENTERPRISE_ORG_FLAG))) return null;
    const rules = await this.resolvedThresholds(tenantId, clinicId, at);
    return rules.refundAmountMinor ?? null;
  }

  async createApproval(u: JwtUser, body: CreateApprovalDto) {
    const tenantId = requireTenantId(u);
    await this.assertWrites(tenantId);
    const prior = await this.prisma.enterpriseApprovalRequest.findUnique({ where: { idempotencyKey: body.idempotencyKey } });
    if (prior) {
      if (prior.tenantId !== tenantId) throw new ForbiddenException();
      return prior;
    }
    const thresholds = await this.resolvedThresholds(tenantId, body.clinicId ?? null);
    const discountPercent = body.kind === "DISCOUNT" ? body.amountPercent : undefined;
    const needs = approvalExceedsThreshold(body.kind, body.amountMinor ?? null, discountPercent ?? null, thresholds);
    const row = await this.prisma.enterpriseApprovalRequest.create({
      data: {
        tenantId,
        kind: body.kind,
        idempotencyKey: body.idempotencyKey,
        subjectRef: body.subjectRef,
        amountMinor: body.amountMinor ?? null,
        currency: body.currency ?? null,
        clinicId: body.clinicId ?? null,
        requesterUserId: u.userId,
        workflowExecutionId: body.workflowExecutionId ?? null,
        metadata: { needsApproval: needs, discountPercent: discountPercent ?? null },
        status: needs ? EnterpriseApprovalStatus.PENDING : EnterpriseApprovalStatus.APPROVED,
        resolvedAt: needs ? null : new Date(),
        approverUserId: needs ? null : u.userId,
      },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: u.userId,
      clinicId: body.clinicId ?? null,
      action: "enterprise.approval.create",
      resource: "EnterpriseApprovalRequest",
      resourceId: row.id,
      metadata: { kind: row.kind, subjectRef: row.subjectRef, needsApproval: needs },
    });
    return row;
  }

  async resolveApproval(u: JwtUser, id: string, body: ResolveApprovalDto) {
    const tenantId = requireTenantId(u);
    if (!hasAnyRole(u, APPROVERS) && !u.isTenantOwner) throw new ForbiddenException("Not allowed to resolve enterprise approvals");
    await this.assertWrites(tenantId);
    const row = await this.prisma.enterpriseApprovalRequest.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException();
    if (row.status !== EnterpriseApprovalStatus.PENDING) throw new BadRequestException({ code: "NOT_PENDING", status: row.status });
    if (row.requesterUserId === u.userId) throw new ForbiddenException("Approver must be a different person than the requester");
    const status = body.decision === "APPROVED" ? EnterpriseApprovalStatus.APPROVED : EnterpriseApprovalStatus.REJECTED;
    const updated = await this.prisma.enterpriseApprovalRequest.update({
      where: { id },
      data: { status, approverUserId: u.userId, resolvedAt: new Date() },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: u.userId,
      clinicId: row.clinicId,
      action: `enterprise.approval.${body.decision.toLowerCase()}`,
      resource: "EnterpriseApprovalRequest",
      resourceId: row.id,
      metadata: { kind: row.kind, subjectRef: row.subjectRef },
    });
    return updated;
  }

  async listApprovals(u: JwtUser, status?: EnterpriseApprovalStatus) {
    const tenantId = requireTenantId(u);
    this.assertStructureRead(u);
    return this.prisma.enterpriseApprovalRequest.findMany({
      where: { tenantId, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }
}
