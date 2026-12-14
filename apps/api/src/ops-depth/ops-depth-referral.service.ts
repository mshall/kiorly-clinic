import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { AuditService } from "../audit/audit.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import {
  applyTransition,
  destinationSeesResult,
  revokeConsent,
  type Referral,
  type ReferralState,
} from "../continuity/referral-loop.core";
import { OPS_DEPTH_FLAG } from "./ops-depth-daily-close.service";

const STAFF_ROLES: readonly string[] = [
  UserRole.GROUP_ADMIN,
  UserRole.CLINIC_ADMIN,
  UserRole.PHYSICIAN,
  UserRole.RECEPTIONIST,
  UserRole.NURSE,
  UserRole.CLINIC_ASSISTANT,
  UserRole.BRANCH_MANAGER,
];

@Injectable()
export class OpsDepthReferralService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditService,
  ) {}

  private tenantId(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Tenant required");
    return user.tenantId;
  }

  private assertStaff(user: JwtUser) {
    if (!effectiveRoles(user).some((r) => STAFF_ROLES.includes(r as UserRole))) {
      throw new ForbiddenException("Clinical staff role required");
    }
  }

  private async requireEnabled(tenantId: string) {
    if (!(await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG))) {
      throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: OPS_DEPTH_FLAG });
    }
  }

  private toDomain(row: {
    id: string;
    state: string;
    requesterId: string;
    destinationId: string;
    consentVersion: string;
    consentActive: boolean;
    serviceCode: string | null;
    purpose: string | null;
  }): Referral {
    return {
      id: row.id,
      state: row.state as ReferralState,
      requesterId: row.requesterId,
      destinationId: row.destinationId,
      consentVersion: row.consentVersion,
      consentActive: row.consentActive,
      serviceCode: row.serviceCode ?? undefined,
      purpose: row.purpose ?? undefined,
    };
  }

  async list(user: JwtUser, clinicId?: string) {
    this.assertStaff(user);
    const tenantId = this.tenantId(user);
    const rows = await this.prisma.opsClinicalReferral.findMany({
      where: { tenantId, ...(clinicId ? { clinicId } : {}) },
      orderBy: { updatedAt: "desc" },
      take: 200,
    });
    return {
      items: rows.map((r) => ({
        ...r,
        destinationSeesResult: destinationSeesResult(this.toDomain(r)),
      })),
    };
  }

  async create(
    user: JwtUser,
    body: {
      clinicId?: string;
      destinationId: string;
      patientId?: string;
      serviceCode?: string;
      purpose?: string;
      state?: ReferralState;
    },
  ) {
    this.assertStaff(user);
    const tenantId = this.tenantId(user);
    await this.requireEnabled(tenantId);
    if (!body.destinationId) throw new BadRequestException("destinationId required");
    const state = body.state ?? "requested";
    const row = await this.prisma.opsClinicalReferral.create({
      data: {
        tenantId,
        clinicId: body.clinicId,
        state,
        requesterId: user.userId,
        destinationId: body.destinationId,
        patientId: body.patientId,
        serviceCode: body.serviceCode,
        purpose: body.purpose,
        consentVersion: "1",
        consentActive: true,
        history: [{ at: new Date().toISOString(), to: state, by: user.userId }],
      },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: user.userId,
      clinicId: body.clinicId ?? null,
      action: "OPS_REFERRAL_CREATE",
      resource: "OpsClinicalReferral",
      resourceId: row.id,
    });
    return row;
  }

  async transition(user: JwtUser, id: string, to: ReferralState) {
    this.assertStaff(user);
    const tenantId = this.tenantId(user);
    await this.requireEnabled(tenantId);
    const row = await this.prisma.opsClinicalReferral.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException("Referral not found");
    let next: Referral;
    try {
      next = applyTransition(this.toDomain(row), to);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const history = Array.isArray(row.history) ? [...(row.history as object[])] : [];
    history.push({ at: new Date().toISOString(), to, by: user.userId });
    const updated = await this.prisma.opsClinicalReferral.update({
      where: { id },
      data: { state: next.state, history },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: user.userId,
      clinicId: row.clinicId,
      action: "OPS_REFERRAL_TRANSITION",
      resource: "OpsClinicalReferral",
      resourceId: id,
      metadata: { to },
    });
    return updated;
  }

  /** Consent revoke always allowed (safety) even when flag is OFF. */
  async revoke(user: JwtUser, id: string) {
    this.assertStaff(user);
    const tenantId = this.tenantId(user);
    const row = await this.prisma.opsClinicalReferral.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException("Referral not found");
    const next = revokeConsent(this.toDomain(row));
    const history = Array.isArray(row.history) ? [...(row.history as object[])] : [];
    history.push({ at: new Date().toISOString(), to: next.state, by: user.userId, consent: false });
    const updated = await this.prisma.opsClinicalReferral.update({
      where: { id },
      data: { state: next.state, consentActive: false, history },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: user.userId,
      clinicId: row.clinicId,
      action: "OPS_REFERRAL_CONSENT_REVOKE",
      resource: "OpsClinicalReferral",
      resourceId: id,
    });
    return {
      ...updated,
      destinationSeesResult: destinationSeesResult(this.toDomain(updated)),
    };
  }
}
