import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { AuditService } from "../audit/audit.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import {
  foldSnapshots,
  netRecovered,
  summarizeRecovery,
  type RecoveryEvent,
} from "./recovery-queue.core";
import { OPS_DEPTH_FLAG } from "./ops-depth-daily-close.service";

const FINANCE_ROLES: readonly string[] = [UserRole.GROUP_ADMIN, UserRole.FINANCE_OFFICER, UserRole.CLINIC_ADMIN];

export type IngestRecoveryBody = {
  clinicId?: string;
  events: Array<{
    id: string;
    transactionId: string;
    eventVersion: number;
    kind: RecoveryEvent["kind"];
    eligible?: boolean;
    consent?: boolean;
    potentialMinor?: number;
    bookedMinor?: number;
    collectedMinor?: number;
    cancelledMinor?: number;
    refundedMinor?: number;
    currency?: string;
  }>;
};

@Injectable()
export class OpsDepthRecoveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditService,
  ) {}

  private tenantId(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Tenant required");
    return user.tenantId;
  }

  private assertFinance(user: JwtUser) {
    if (!effectiveRoles(user).some((r) => FINANCE_ROLES.includes(r as UserRole))) {
      throw new ForbiddenException("Finance role required");
    }
  }

  private async requireEnabled(tenantId: string) {
    if (!(await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG))) {
      throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: OPS_DEPTH_FLAG });
    }
  }

  async dashboard(user: JwtUser, clinicId?: string) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    const where = { tenantId, ...(clinicId ? { clinicId } : {}), status: "OPEN" as const };
    const rows = await this.prisma.opsRecoveryOpportunity.findMany({ where, orderBy: { updatedAt: "desc" }, take: 500 });
    const events: RecoveryEvent[] = rows.map((r) => ({
      id: r.eventId,
      transactionId: r.transactionId,
      eventVersion: r.eventVersion,
      kind: r.kind as RecoveryEvent["kind"],
      eligible: r.eligible,
      consent: r.consentActive,
      potentialMinor: r.potentialMinor,
      bookedMinor: r.bookedMinor,
      collectedMinor: r.collectedMinor,
      cancelledMinor: r.cancelledMinor,
      refundedMinor: r.refundedMinor,
      currency: r.currency,
    }));
    const summary = summarizeRecovery(events);
    const currencies = Object.keys(summary.confirmed.netRecoveredByCurrency);
    return {
      openCount: rows.length,
      /** Single-currency convenience; null when multiple currencies are present (never summed). */
      netRecoveredMinor:
        currencies.length > 1 ? null : (summary.confirmed.netRecoveredByCurrency[currencies[0] ?? ""] ?? 0),
      netRecoveredByCurrency: summary.confirmed.netRecoveredByCurrency,
      reconciliationStatus: summary.reconciliationStatus,
      finalized: summary.finalized,
      conflicts: summary.conflicts,
      opportunities: rows.map((r) => ({
        id: r.id,
        transactionId: r.transactionId,
        kind: r.kind,
        collectedMinor: r.collectedMinor,
        refundedMinor: r.refundedMinor,
        netMinor: netRecovered(r),
        status: r.status,
        nextAction: r.nextAction,
        currency: r.currency,
      })),
    };
  }

  async ingest(user: JwtUser, body: IngestRecoveryBody) {
    this.assertFinance(user);
    const tenantId = this.tenantId(user);
    await this.requireEnabled(tenantId);
    if (!body.events?.length) throw new BadRequestException("events required");

    const incoming: RecoveryEvent[] = body.events.map((e) => ({
      id: e.id,
      transactionId: e.transactionId,
      eventVersion: e.eventVersion,
      kind: e.kind,
      eligible: e.eligible ?? true,
      consent: e.consent ?? true,
      potentialMinor: e.potentialMinor ?? 0,
      bookedMinor: e.bookedMinor ?? 0,
      collectedMinor: e.collectedMinor ?? 0,
      cancelledMinor: e.cancelledMinor ?? 0,
      refundedMinor: e.refundedMinor ?? 0,
      currency: e.currency ?? "EGP",
    }));

    const existing = await this.prisma.opsRecoveryOpportunity.findMany({
      where: { tenantId, transactionId: { in: [...new Set(incoming.map((e) => e.transactionId))] } },
    });
    const prior: RecoveryEvent[] = existing.map((r) => ({
      id: r.eventId,
      transactionId: r.transactionId,
      eventVersion: r.eventVersion,
      kind: r.kind as RecoveryEvent["kind"],
      eligible: r.eligible,
      consent: r.consentActive,
      potentialMinor: r.potentialMinor,
      bookedMinor: r.bookedMinor,
      collectedMinor: r.collectedMinor,
      cancelledMinor: r.cancelledMinor,
      refundedMinor: r.refundedMinor,
      currency: r.currency,
    }));

    const { byTransaction, conflicts } = foldSnapshots([...prior, ...incoming]);
    let upserted = 0;
    for (const e of byTransaction.values()) {
      await this.prisma.opsRecoveryOpportunity.upsert({
        where: { tenantId_transactionId: { tenantId, transactionId: e.transactionId } },
        create: {
          tenantId,
          clinicId: body.clinicId,
          transactionId: e.transactionId,
          eventId: e.id,
          eventVersion: e.eventVersion,
          kind: e.kind,
          eligible: e.eligible,
          consentActive: e.consent,
          potentialMinor: e.potentialMinor,
          bookedMinor: e.bookedMinor,
          collectedMinor: e.collectedMinor,
          cancelledMinor: e.cancelledMinor,
          refundedMinor: e.refundedMinor,
          currency: e.currency ?? "EGP",
          status: "OPEN",
        },
        update: {
          eventId: e.id,
          eventVersion: e.eventVersion,
          kind: e.kind,
          eligible: e.eligible,
          consentActive: e.consent,
          potentialMinor: e.potentialMinor,
          bookedMinor: e.bookedMinor,
          collectedMinor: e.collectedMinor,
          cancelledMinor: e.cancelledMinor,
          refundedMinor: e.refundedMinor,
          currency: e.currency ?? "EGP",
          clinicId: body.clinicId ?? undefined,
        },
      });
      upserted++;
    }

    await this.audit.recordEvent({
      tenantId,
      actorId: user.userId,
      clinicId: body.clinicId ?? null,
      action: "OPS_RECOVERY_INGEST",
      resource: "OpsRecoveryOpportunity",
      resourceId: null,
      metadata: { upserted, conflicts: conflicts.length },
    });

    const summary = summarizeRecovery([...prior, ...incoming]);
    const currencies = Object.keys(summary.confirmed.netRecoveredByCurrency);
    return {
      upserted,
      conflicts,
      /** Single-currency convenience; null when multiple currencies are present (never summed). */
      netRecoveredMinor:
        currencies.length > 1 ? null : (summary.confirmed.netRecoveredByCurrency[currencies[0] ?? ""] ?? 0),
      netRecoveredByCurrency: summary.confirmed.netRecoveredByCurrency,
      reconciliationStatus: summary.reconciliationStatus,
      finalized: summary.finalized,
      conflictedTransactionIds: summary.conflictedTransactionIds,
    };
  }
}
