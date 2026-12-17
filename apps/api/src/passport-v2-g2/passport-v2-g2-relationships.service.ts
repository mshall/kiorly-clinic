import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { decideAccess, REL_TYPES, type Grant, type Relationship, type RelType } from "./relationships.core";

const MANAGERS: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const REVIEWERS: UserRole[] = [UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER];
type Row = NonNullable<Awaited<ReturnType<PrismaService["passportV2Relationship"]["findFirst"]>>>;

/**
 * V2 section 05 on Postgres. Parties are patient ids of this tenant. Access is decided by the same pure `decideAccess` as the in-memory graph, using live
 * PassportConsentGrant rows, so a revoked grant stops access on the next call. `reconcileMpi` applies real MPI merges and unmerges (PatientMergeLineage,
 * written by the existing merge flow) to Passport state without editing that flow: it reads the lineage rows and is idempotent per lineage and kind.
 */
@Injectable()
export class PassportV2G2RelationshipsService {
  constructor(private readonly prisma: PrismaService) {}
  private assertRole(u: JwtUser, roles: UserRole[]): void { if (!u.isTenantOwner && !hasAnyRole(u, roles)) throw new ForbiddenException("Not allowed"); }
  private toRel(r: Row): Relationship {
    return { id: r.id, fromPerson: r.fromPatientId, toPerson: r.toPatientId, orgId: null, localRecordKey: null, market: r.market, type: r.type as RelType, origin: r.origin as Relationship["origin"], purpose: r.purpose, scope: r.scope, grantRefs: r.grantRefs, effectiveFrom: r.effectiveFrom.getTime(), effectiveTo: r.effectiveTo?.getTime() ?? null, status: r.status as Relationship["status"], lastPermittedInteractionAt: r.lastPermittedInteractionAt?.getTime() ?? null, revocations: (r.revocations as Relationship["revocations"]) ?? [] };
  }

  async create(tenantId: string, u: JwtUser, d: { fromPatientId: string; toPatientId: string; type: string; origin: Relationship["origin"]; purpose: string; scope: string[]; grantRefs?: string[]; effectiveTo?: string }): Promise<{ id: string }> {
    this.assertRole(u, MANAGERS);
    if (!(REL_TYPES as readonly string[]).includes(d.type)) throw new BadRequestException("BAD_TYPE");
    if (d.fromPatientId === d.toPatientId && d.type !== "SELF") throw new BadRequestException("SELF_ONLY_FOR_SELF_TYPE");
    const found = await this.prisma.patient.count({ where: { tenantId, id: { in: [d.fromPatientId, d.toPatientId] }, deletedAt: null } });
    if (found !== (d.fromPatientId === d.toPatientId ? 1 : 2)) throw new BadRequestException("PARTY_NOT_FOUND");
    const refs = d.grantRefs ?? [];
    if (refs.length) {
      const ok = await this.prisma.passportConsentGrant.count({ where: { tenantId, id: { in: refs }, subjectPatientId: d.toPatientId } });
      if (ok !== refs.length) throw new BadRequestException("GRANT_REF_INVALID"); // a reference never widens: it must be a real grant about this subject
    }
    const r = await this.prisma.passportV2Relationship.create({ data: { tenantId, fromPatientId: d.fromPatientId, toPatientId: d.toPatientId, type: d.type, origin: d.origin, purpose: d.purpose, scope: d.scope, grantRefs: refs, effectiveTo: d.effectiveTo ? new Date(d.effectiveTo) : null } });
    return { id: r.id };
  }

  async revoke(tenantId: string, u: JwtUser, id: string, reason: string): Promise<{ status: string }> {
    this.assertRole(u, REVIEWERS);
    const r = await this.prisma.passportV2Relationship.findFirst({ where: { id, tenantId } });
    if (!r) throw new BadRequestException("NOT_FOUND");
    const rev = [...((r.revocations as unknown[]) ?? []), { at: Date.now(), by: u.userId, reason }];
    await this.prisma.passportV2Relationship.update({ where: { id }, data: { status: "REVOKED", effectiveTo: new Date(), revocations: rev as never } });
    return { status: "REVOKED" };
  }

  async list(tenantId: string, u: JwtUser, patientId: string): Promise<unknown[]> {
    this.assertRole(u, MANAGERS);
    const rows = await this.prisma.passportV2Relationship.findMany({ where: { tenantId, OR: [{ fromPatientId: patientId }, { toPatientId: patientId }] }, orderBy: { createdAt: "asc" }, take: 200 });
    return rows.map((r) => ({ id: r.id, from: r.fromPatientId, to: r.toPatientId, type: r.type, origin: r.origin, purpose: r.purpose, scope: r.scope, status: r.status, effectiveTo: r.effectiveTo, lastPermittedInteractionAt: r.lastPermittedInteractionAt, revocations: r.revocations }));
  }

  /** Decides from live rows. The relationship alone never allows anything. */
  async mayAccess(tenantId: string, actor: string, subject: string, scope: string): Promise<{ allow: boolean; reason: string }> {
    const rows = await this.prisma.passportV2Relationship.findMany({ where: { tenantId, fromPatientId: actor, toPatientId: subject } });
    const refs = rows.flatMap((r) => r.grantRefs);
    const g = refs.length ? await this.prisma.passportConsentGrant.findMany({ where: { tenantId, id: { in: refs } } }) : [];
    const grants: Grant[] = g.map((x) => ({ id: x.id, subjectPerson: x.subjectPatientId, granteePerson: x.granteeUserId, scope: ((x.items as { resource: string }[]) ?? []).map((i) => i.resource.split(":")[0]), status: x.status === "ACTIVE" ? "ACTIVE" : x.status === "REVOKED" ? "REVOKED" : "EXPIRED", expiresAt: x.expiresAt?.getTime() ?? null }));
    const d = decideAccess(rows.map((r) => this.toRel(r)), grants, actor, subject, scope, Date.now());
    if (d.allow && d.relationshipId) await this.prisma.passportV2Relationship.update({ where: { id: d.relationshipId }, data: { lastPermittedInteractionAt: new Date() } });
    return { allow: d.allow, reason: d.reason };
  }

  /**
   * Applies real MPI merges and unmerges. MERGE: edges naming the retired patient are repointed to the survivor (the previous id is stored so it can be
   * reversed) and active consent grants about the retired patient are revoked (fail closed: the person must grant again). UNMERGE: repointed edges go back and
   * grants about the survivor minted after the merge are revoked. Idempotent per lineage and kind.
   */
  async reconcileMpi(tenantId: string, u: JwtUser): Promise<{ merges: number; unmerges: number }> {
    this.assertRole(u, REVIEWERS);
    const lineage = await this.prisma.patientMergeLineage.findMany({ where: { tenantId }, take: 500, orderBy: { mergedAt: "asc" } });
    let merges = 0, unmerges = 0;
    for (const l of lineage) {
      if (!(await this.prisma.passportV2MergeReconcile.findUnique({ where: { tenantId_lineageId_kind: { tenantId, lineageId: l.id, kind: "MERGE" } } }))) {
        const edges = await this.prisma.passportV2Relationship.findMany({ where: { tenantId, OR: [{ fromPatientId: l.mergedPatientId }, { toPatientId: l.mergedPatientId }] }, select: { id: true, fromPatientId: true, toPatientId: true } });
        const repointed = edges.map((e) => ({ id: e.id, side: e.fromPatientId === l.mergedPatientId ? "from" : "to", previous: l.mergedPatientId }));
        for (const e of edges) await this.prisma.passportV2Relationship.update({ where: { id: e.id }, data: e.fromPatientId === l.mergedPatientId ? { fromPatientId: l.survivorPatientId } : { toPatientId: l.survivorPatientId } });
        const revoked = await this.prisma.passportConsentGrant.findMany({ where: { tenantId, subjectPatientId: l.mergedPatientId, status: "ACTIVE" }, select: { id: true } });
        if (revoked.length) await this.prisma.passportConsentGrant.updateMany({ where: { id: { in: revoked.map((g) => g.id) } }, data: { status: "REVOKED", revokedAt: new Date(), revokedBy: "system:mpi-merge", revokeReason: "MPI_MERGE_REVALIDATE" } });
        await this.prisma.passportV2MergeReconcile.create({ data: { tenantId, lineageId: l.id, kind: "MERGE", actions: { repointed, revokedGrants: revoked.map((g) => g.id), invalidateCachesFor: [l.survivorPatientId, l.mergedPatientId], rebuildIndexesFor: [l.survivorPatientId, l.mergedPatientId], events: [{ type: "person.merged", correlation: l.id, delivered: false }] } as never } });
        merges++;
      }
      if (l.unmergedAt && !(await this.prisma.passportV2MergeReconcile.findUnique({ where: { tenantId_lineageId_kind: { tenantId, lineageId: l.id, kind: "UNMERGE" } } }))) {
        const prior = await this.prisma.passportV2MergeReconcile.findUnique({ where: { tenantId_lineageId_kind: { tenantId, lineageId: l.id, kind: "MERGE" } } });
        const repointed = ((prior?.actions as { repointed?: { id: string; side: string; previous: string }[] })?.repointed) ?? [];
        for (const e of repointed) await this.prisma.passportV2Relationship.update({ where: { id: e.id }, data: e.side === "from" ? { fromPatientId: e.previous } : { toPatientId: e.previous } }).catch(() => undefined);
        const minted = await this.prisma.passportConsentGrant.findMany({ where: { tenantId, subjectPatientId: l.survivorPatientId, status: "ACTIVE", createdAt: { gte: l.mergedAt } }, select: { id: true } });
        if (minted.length) await this.prisma.passportConsentGrant.updateMany({ where: { id: { in: minted.map((g) => g.id) } }, data: { status: "REVOKED", revokedAt: new Date(), revokedBy: "system:mpi-unmerge", revokeReason: "MPI_UNMERGE_REVALIDATE" } });
        await this.prisma.passportV2MergeReconcile.create({ data: { tenantId, lineageId: l.id, kind: "UNMERGE", actions: { restored: repointed, revokedGrants: minted.map((g) => g.id), invalidateCachesFor: [l.survivorPatientId, l.mergedPatientId], rebuildIndexesFor: [l.survivorPatientId, l.mergedPatientId], events: [{ type: "person.unmerged", correlation: l.id, delivered: false }] } as never } });
        unmerges++;
      }
    }
    return { merges, unmerges };
  }
}
