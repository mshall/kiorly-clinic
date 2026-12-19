import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { SupportAccessStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { isPlatformSuperAdmin } from "../common/platform-super-admin";
import { hasRole, isTenantOwnerPrincipal } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import type { SupportPhiAccess } from "./support-access";
import { maskMrn, maskName, maskNationalId, maskPhone } from "./support-mask";

const DEFAULT_DURATION_MIN = 60;
const MAX_DURATION_MIN = 8 * 60;

@Injectable()
export class SupportAccessSessionService {
  constructor(private readonly prisma: PrismaService) {}

  private assertPlatform(user: JwtUser) {
    if (!isPlatformSuperAdmin(user)) {
      throw new ForbiddenException("Only platform support can request tenant access");
    }
  }

  private assertOwnerApprover(user: JwtUser, tenantId: string) {
    if (user.tenantId !== tenantId) {
      throw new ForbiddenException("Only the organization owner/admin can decide support access");
    }
    const ok = isTenantOwnerPrincipal(user) || hasRole(user, UserRole.GROUP_ADMIN);
    if (!ok) {
      throw new ForbiddenException("Only the organization owner/admin can decide support access");
    }
  }

  private mapSession(row: {
    id: string;
    tenantId: string;
    requesterUserId: string;
    reason: string;
    status: SupportAccessStatus;
    durationMinutes: number;
    requestedUnmaskPhi: boolean;
    phiUnmasked: boolean;
    approverUserId: string | null;
    decidedAt: Date | null;
    expiresAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: row.id,
      tenantId: row.tenantId,
      requesterUserId: row.requesterUserId,
      reason: row.reason,
      status: row.status,
      durationMinutes: row.durationMinutes,
      requestedUnmaskPhi: row.requestedUnmaskPhi,
      phiUnmasked: row.phiUnmasked,
      approverUserId: row.approverUserId,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async expireIfNeeded(id: string) {
    const row = await this.prisma.supportAccessSession.findUnique({ where: { id } });
    if (!row) return null;
    if (
      row.status === SupportAccessStatus.APPROVED &&
      row.expiresAt &&
      row.expiresAt.getTime() <= Date.now()
    ) {
      return this.prisma.supportAccessSession.update({
        where: { id },
        data: { status: SupportAccessStatus.EXPIRED },
      });
    }
    return row;
  }

  async requestAccess(
    user: JwtUser,
    body: {
      tenantId: string;
      reason: string;
      durationMinutes?: number;
      requestedUnmaskPhi?: boolean;
    },
  ) {
    this.assertPlatform(user);
    const tenantId = body.tenantId.trim();
    const reason = body.reason.trim();
    if (!tenantId) throw new BadRequestException("tenantId is required");
    if (!reason) throw new BadRequestException("reason is required");
    const durationMinutes = Math.min(
      Math.max(Number(body.durationMinutes ?? DEFAULT_DURATION_MIN) || DEFAULT_DURATION_MIN, 15),
      MAX_DURATION_MIN,
    );
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } });
    if (!tenant) throw new NotFoundException("Organization not found");

    const row = await this.prisma.supportAccessSession.create({
      data: {
        tenantId,
        requesterUserId: user.userId,
        reason,
        durationMinutes,
        requestedUnmaskPhi: Boolean(body.requestedUnmaskPhi),
        status: SupportAccessStatus.PENDING,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorId: user.userId,
        action: "support.access_requested",
        resource: "SupportAccessSession",
        resourceId: row.id,
        metadata: { reason, durationMinutes, requestedUnmaskPhi: Boolean(body.requestedUnmaskPhi) },
      },
    });
    return this.mapSession(row);
  }

  /**
   * D-48 — tenant-side support staff ask for time-boxed unmasking of support-ticket
   * patient identifiers. The request is always for PHI unmasking, must carry a
   * reason and is recorded in the audit log. It has no effect until the tenant
   * owner / group admin approves it through the existing decide() path; the
   * requester can never approve their own request.
   */
  async requestTicketUnmask(
    user: JwtUser,
    body: {
      reason: string;
      durationMinutes?: number;
    },
  ) {
    const tenantId = user.tenantId?.trim();
    if (!tenantId) throw new ForbiddenException("Tenant membership required");
    const reason = (body.reason ?? "").trim();
    if (!reason) throw new BadRequestException("reason is required");
    const durationMinutes = Math.min(
      Math.max(Number(body.durationMinutes ?? DEFAULT_DURATION_MIN) || DEFAULT_DURATION_MIN, 15),
      MAX_DURATION_MIN,
    );
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } });
    if (!tenant) throw new NotFoundException("Organization not found");

    const row = await this.prisma.supportAccessSession.create({
      data: {
        tenantId,
        requesterUserId: user.userId,
        reason,
        durationMinutes,
        requestedUnmaskPhi: true,
        status: SupportAccessStatus.PENDING,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorId: user.userId,
        action: "support.ticket_unmask_requested",
        resource: "SupportAccessSession",
        resourceId: row.id,
        metadata: { reason, durationMinutes, requestedUnmaskPhi: true, scope: "support_tickets" },
      },
    });
    return this.mapSession(row);
  }

  /** D-48 — a tenant support user lists their own ticket-unmasking requests (status, expiry). */
  async listMyTicketUnmaskRequests(user: JwtUser) {
    const tenantId = user.tenantId?.trim();
    if (!tenantId) throw new ForbiddenException("Tenant membership required");
    const rows = await this.prisma.supportAccessSession.findMany({
      where: { tenantId, requesterUserId: user.userId, requestedUnmaskPhi: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const mapped = [];
    for (const row of rows) {
      const fresh = (await this.expireIfNeeded(row.id)) ?? row;
      mapped.push(this.mapSession(fresh));
    }
    return mapped;
  }

  /**
   * D-48 — resolves whether the calling user may see raw patient identifiers in the
   * support ticket / tracking views for this tenant. Masked unless the caller holds
   * an APPROVED, phiUnmasked session for the same tenant that has not expired.
   * Sessions past their expiry are lazily marked EXPIRED and never authorize a read.
   */
  async resolveTicketPhiAccess(user: JwtUser, tenantId: string): Promise<SupportPhiAccess> {
    const masked: SupportPhiAccess = { actorUserId: user.userId, unmasked: false, sessionId: null };
    if (!tenantId || user.tenantId !== tenantId) return masked;
    const sessions = await this.prisma.supportAccessSession.findMany({
      where: {
        tenantId,
        requesterUserId: user.userId,
        status: SupportAccessStatus.APPROVED,
        phiUnmasked: true,
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    for (const s of sessions) {
      const fresh = await this.expireIfNeeded(s.id);
      if (
        fresh &&
        fresh.status === SupportAccessStatus.APPROVED &&
        fresh.phiUnmasked &&
        fresh.expiresAt &&
        fresh.expiresAt.getTime() > Date.now()
      ) {
        return { actorUserId: user.userId, unmasked: true, sessionId: fresh.id };
      }
    }
    return masked;
  }

  async listForTenant(user: JwtUser, tenantId: string) {
    this.assertOwnerApprover(user, tenantId);
    const rows = await this.prisma.supportAccessSession.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const mapped = [];
    for (const row of rows) {
      const fresh = (await this.expireIfNeeded(row.id)) ?? row;
      mapped.push(this.mapSession(fresh));
    }
    return mapped;
  }

  async listMine(user: JwtUser) {
    this.assertPlatform(user);
    const rows = await this.prisma.supportAccessSession.findMany({
      where: { requesterUserId: user.userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const mapped = [];
    for (const row of rows) {
      const fresh = (await this.expireIfNeeded(row.id)) ?? row;
      mapped.push(this.mapSession(fresh));
    }
    return mapped;
  }

  async decide(
    user: JwtUser,
    sessionId: string,
    body: { approved: boolean; allowUnmaskPhi?: boolean },
  ) {
    const row = await this.prisma.supportAccessSession.findUnique({ where: { id: sessionId } });
    if (!row) throw new NotFoundException("Support access request not found");
    this.assertOwnerApprover(user, row.tenantId);
    // Separation of duties: an approver can never approve (or deny) their own request.
    if (row.requesterUserId === user.userId) {
      throw new ForbiddenException("A support access request cannot be decided by its requester");
    }
    if (row.status !== SupportAccessStatus.PENDING) {
      throw new BadRequestException("Request is no longer pending");
    }
    const now = new Date();
    if (!body.approved) {
      const denied = await this.prisma.supportAccessSession.update({
        where: { id: sessionId },
        data: {
          status: SupportAccessStatus.DENIED,
          approverUserId: user.userId,
          decidedAt: now,
          phiUnmasked: false,
        },
      });
      await this.prisma.auditLog.create({
        data: {
          tenantId: row.tenantId,
          actorId: user.userId,
          action: "support.access_denied",
          resource: "SupportAccessSession",
          resourceId: sessionId,
        },
      });
      return this.mapSession(denied);
    }

    const expiresAt = new Date(now.getTime() + row.durationMinutes * 60_000);
    const phiUnmasked = Boolean(body.allowUnmaskPhi) && row.requestedUnmaskPhi;
    const approved = await this.prisma.supportAccessSession.update({
      where: { id: sessionId },
      data: {
        status: SupportAccessStatus.APPROVED,
        approverUserId: user.userId,
        decidedAt: now,
        expiresAt,
        phiUnmasked,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId: row.tenantId,
        actorId: user.userId,
        action: "support.access_approved",
        resource: "SupportAccessSession",
        resourceId: sessionId,
        metadata: { expiresAt: expiresAt.toISOString(), phiUnmasked },
      },
    });
    return this.mapSession(approved);
  }

  async revoke(user: JwtUser, sessionId: string) {
    const row = await this.prisma.supportAccessSession.findUnique({ where: { id: sessionId } });
    if (!row) throw new NotFoundException("Support access request not found");
    const sameTenant = user.tenantId === row.tenantId;
    // The requester may always withdraw their own request/session (platform or tenant side);
    // any other caller must be the owning tenant's owner / group admin.
    const isRequester = user.userId === row.requesterUserId;
    if (!isRequester) {
      if (sameTenant) this.assertOwnerApprover(user, row.tenantId);
      else throw new ForbiddenException("Cannot revoke this session");
    }
    if (row.status !== SupportAccessStatus.APPROVED && row.status !== SupportAccessStatus.PENDING) {
      throw new BadRequestException("Session cannot be revoked");
    }
    const updated = await this.prisma.supportAccessSession.update({
      where: { id: sessionId },
      data: { status: SupportAccessStatus.REVOKED, decidedAt: new Date(), approverUserId: user.userId },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId: row.tenantId,
        actorId: user.userId,
        action: "support.access_revoked",
        resource: "SupportAccessSession",
        resourceId: sessionId,
      },
    });
    return this.mapSession(updated);
  }

  /** AC: support cannot open a patient chart without an active approved session. */
  async openPatientChart(user: JwtUser, tenantId: string, patientId: string) {
    this.assertPlatform(user);
    const tid = tenantId.trim();
    const pid = patientId.trim();
    if (!tid || !pid) throw new BadRequestException("tenantId and patientId are required");

    const sessions = await this.prisma.supportAccessSession.findMany({
      where: {
        tenantId: tid,
        requesterUserId: user.userId,
        status: SupportAccessStatus.APPROVED,
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    let active = null as (typeof sessions)[number] | null;
    for (const s of sessions) {
      const fresh = await this.expireIfNeeded(s.id);
      if (fresh?.status === SupportAccessStatus.APPROVED) {
        active = fresh;
        break;
      }
    }
    if (!active) {
      throw new ForbiddenException({
        code: "SUPPORT_ACCESS_REQUIRED",
        message: "Support cannot open a patient chart without an active approved session",
      });
    }

    const patient = await this.prisma.patient.findFirst({
      where: { id: pid, tenantId: tid, deletedAt: null },
      select: {
        id: true,
        mrn: true,
        firstNameEn: true,
        lastNameEn: true,
        firstNameAr: true,
        lastNameAr: true,
        phone: true,
        nationalId: true,
        dob: true,
        gender: true,
        email: true,
      },
    });
    if (!patient) throw new NotFoundException("Patient not found");

    const masked = !active.phiUnmasked;
    // S22-R028: the default (masked) support view must not hand out identifiable patient
    // details. Names, MRN, gender, DOB, phone, national id and email are all masked/null.
    // The patient record id is an opaque internal database identifier that the caller
    // already knows (it is the path parameter) and no support UI needs it echoed back, so
    // it is nulled in the masked view too rather than leaking a correlatable identifier.
    // The only id kept is supportSessionId, which is the operator's own access-session
    // reference required for audit correlation and is not patient-derived.
    const chart = {
      id: masked ? null : patient.id,
      mrn: masked ? maskMrn(patient.mrn) : patient.mrn,
      firstNameEn: masked ? maskName(patient.firstNameEn) : patient.firstNameEn,
      lastNameEn: masked ? maskName(patient.lastNameEn) : patient.lastNameEn,
      firstNameAr: masked ? maskName(patient.firstNameAr) : patient.firstNameAr,
      lastNameAr: masked ? maskName(patient.lastNameAr) : patient.lastNameAr,
      gender: masked ? null : patient.gender,
      dateOfBirth: masked ? null : (patient.dob?.toISOString().slice(0, 10) ?? null),
      phone: masked ? maskPhone(patient.phone) : patient.phone,
      nationalId: masked ? maskNationalId(patient.nationalId) : patient.nationalId,
      email: masked ? null : patient.email,
      phiMasked: masked,
      supportSessionId: active.id,
    };

    await this.prisma.supportAccessReadLog.create({
      data: {
        sessionId: active.id,
        patientId: patient.id,
        resource: "Patient",
        resourceId: patient.id,
        action: "patient.chart.read",
        masked,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId: tid,
        actorId: user.userId,
        action: "support.patient_chart_read",
        resource: "Patient",
        resourceId: patient.id,
        metadata: { sessionId: active.id, masked },
      },
    });
    return chart;
  }
}
