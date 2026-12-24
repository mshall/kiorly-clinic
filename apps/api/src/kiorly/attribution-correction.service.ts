import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { AcquisitionOrigin, type Prisma } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { isPlatformSuperAdmin } from "../common/platform-super-admin";
import { PrismaService } from "../prisma/prisma.service";
import { CommissionChargeService, type BilledReversalCreditIntent } from "./commission-charge.service";

export interface AttributionCorrectionBody {
  appointmentId?: string;
  toOrigin?: string;
  reason?: string;
  evidenceRef?: string;
  /** Reference to the recorded approval for a retroactive charge (never inferred). */
  authorizationRef?: string;
  /** Explicitly ask to calculate a commission for an attended visit after correcting to MARKETPLACE. Needs `authorizationRef`. */
  retroactiveCharge?: boolean;
}

/**
 * D-AP Option B: authorised, audited attribution correction. Platform super admin only. Append-only record + audit log. A correction to a non-marketplace origin
 * removes an active charge through the existing audited reversal path; a correction to MARKETPLACE never charges by itself: a retroactive charge needs the explicit
 * flag AND an authorization reference, and still passes the normal gate (verified attribution, applicable accepted agreement, configured rate).
 */
@Injectable()
export class AttributionCorrectionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly charges: CommissionChargeService,
  ) {}

  async correct(user: JwtUser, body: AttributionCorrectionBody) {
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("Platform super admin required");
    const to = String(body.toOrigin ?? "").toUpperCase();
    if (!(Object.values(AcquisitionOrigin) as string[]).includes(to)) throw new BadRequestException(`toOrigin must be one of ${Object.values(AcquisitionOrigin).join(", ")}`);
    const toOrigin = to as AcquisitionOrigin;
    const reason = body.reason?.trim() ?? "";
    if (reason.length < 5) throw new BadRequestException("A reason of at least 5 characters is required");
    const evidenceRef = body.evidenceRef?.trim() ?? "";
    if (!evidenceRef) throw new BadRequestException("evidenceRef is required (a correction without evidence is refused)");
    const retro = body.retroactiveCharge === true;
    const authorizationRef = body.authorizationRef?.trim() || null;
    if (retro && !authorizationRef) throw new BadRequestException("A retroactive charge needs an authorizationRef");
    if (retro && toOrigin !== AcquisitionOrigin.MARKETPLACE) throw new BadRequestException("A retroactive charge only applies to a correction to MARKETPLACE");

    // tenant-scope: by-id-verified platform super admin (checked above) resolves the appointment across organisations; every later write is scoped to that appointment's own tenantId
    const apt = await this.prisma.appointment.findFirst({ where: { id: body.appointmentId ?? "" }, select: { id: true, tenantId: true, clinicId: true, acquisitionOrigin: true, checkedInAt: true } });
    if (!apt) throw new NotFoundException("Appointment not found");
    if (apt.acquisitionOrigin === toOrigin) throw new BadRequestException("The appointment already has this attribution");
    if (retro && !apt.checkedInAt) throw new BadRequestException("The visit was not attended: nothing to charge");

    let intent: BilledReversalCreditIntent | null = null;
    const correctionId = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const prior = await tx.kiorlyAttributionCorrection.count({ where: { tenantId: apt.tenantId, appointmentId: apt.id } });
      await tx.appointment.update({ where: { id: apt.id, tenantId: apt.tenantId }, data: { acquisitionOrigin: toOrigin } });
      const row = await tx.kiorlyAttributionCorrection.create({
        data: { tenantId: apt.tenantId, clinicId: apt.clinicId, appointmentId: apt.id, fromOrigin: apt.acquisitionOrigin, toOrigin, reason, evidenceRef, actorId: user.userId, authorizationRef, retroactiveCharge: retro },
      });
      await tx.auditLog.create({
        data: {
          tenantId: apt.tenantId,
          actorId: user.userId,
          action: "kiorly.attribution.corrected",
          resource: "Appointment",
          resourceId: apt.id,
          metadata: { from: apt.acquisitionOrigin, to: toOrigin, reason, evidenceRef, authorizationRef, retroactiveCharge: retro, correctionId: row.id } as Prisma.InputJsonValue,
        },
      });
      if (toOrigin !== AcquisitionOrigin.MARKETPLACE) {
        // removal direction: an active charge is reversed through the same audited path as a platform override (append-only decision, CommissionAdjusted, credit if billed)
        const active = await tx.kiorlyCommissionCharge.findFirst({ where: { tenantId: apt.tenantId, appointmentId: apt.id, status: { in: ["PENDING", "CONFIRMED", "BILLED"] } }, select: { id: true } });
        if (active) intent = await this.charges.onOverrideWaive(tx, apt.tenantId, apt.id, "POLICY_CORRECTION", user.userId);
      } else if (retro) {
        await this.charges.onCheckIn(tx, apt.tenantId, apt.id, apt.checkedInAt!, { policyTag: `ATTR${prior + 1}` });
      }
      return row.id;
    });
    if (intent) await this.charges.grantLateReversalCredit(intent);
    return { ok: true, correctionId };
  }
}
