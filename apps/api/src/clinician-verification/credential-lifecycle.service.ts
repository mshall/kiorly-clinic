import { randomUUID } from "node:crypto";
import { Injectable, Logger, Optional } from "@nestjs/common";
import { validateEvent } from "@kiorly/contracts";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { ClinicOnboardingWorkflowService, type CredentialChange } from "../onboarding/workflow/clinic-onboarding-workflow.service";
import { PrismaService } from "../prisma/prisma.service";

export const CREDENTIAL_EVENTS_FLAG = "clinic.credential_events";
export const CREDENTIAL_EVENT = "ProviderCredentialStatusChanged";

/**
 * Wave 3: the one place PRVER reports a clinician credential change (submitted, verified, rejected, lapsed, revoked). It is called after the change
 * is committed and never throws into the caller.
 *  - onboarding workflow (clinic.onboarding_engine): the principal clinician's licence moves the organisation's engine record;
 *  - OB-24 (clinic.credential_events): every clinician's verified / rejected / expired / revoked licence is sent to Kiorex as
 *    ProviderCredentialStatusChanged (contracts 1.72.0) through the outbox: opaque ids, the credential kind, status, validity date and source only
 *    (no name, no licence number, no document). correlationId = the organisation's onboarding application; causationId = the PRVER event.
 */
@Injectable()
export class CredentialLifecycleService {
  private readonly log = new Logger(CredentialLifecycleService.name);
  constructor(
    @Optional() private readonly workflow?: ClinicOnboardingWorkflowService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly flags?: FeatureFlagsService,
    @Optional() private readonly outbox?: OutboxEventService,
  ) {}

  async changed(tenantId: string, userId: string, change: CredentialChange, ctx: { actorId: string | null; eventRef: string }): Promise<void> {
    await this.workflow?.onPrincipalCredential(tenantId, userId, change, { actorId: ctx.actorId ?? "system", eventRef: ctx.eventRef }).catch(() => undefined);
    await this.emit(tenantId, userId, change, ctx).catch((e) => this.log.warn(`${CREDENTIAL_EVENT} not queued: ${e instanceof Error ? e.message.slice(0, 160) : "error"}`));
  }

  private async emit(tenantId: string, userId: string, change: CredentialChange, ctx: { actorId: string | null; eventRef: string }): Promise<boolean> {
    if (change === "SUBMITTED" || !this.prisma || !this.outbox || !this.flags || !(await this.flags.isEnabled(tenantId, CREDENTIAL_EVENTS_FLAG))) return false;
    const [v, reg, t] = await Promise.all([
      this.prisma.clinicianVerification.findFirst({ where: { tenantId, userId }, select: { id: true } }),
      this.prisma.professionalRegistration.findFirst({ where: { tenantId, userId }, orderBy: { updatedAt: "desc" }, select: { expiresAt: true } }),
      this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { edition: true } }),
    ]);
    if (!v) return false;
    const evidenceId = `prver:${v.id}`;
    const aggregateType = "ProviderCredential";
    const data: Record<string, unknown> = {
      evidenceId, subjectType: "PROFESSIONAL", subjectRef: userId, orgRef: tenantId, product: t?.edition === "NURSE" ? "NURSE" : "CLINIC",
      credentialKind: "PROFESSIONAL_LICENCE", status: change, ...(reg?.expiresAt ? { validUntil: reg.expiresAt.toISOString().slice(0, 10) } : {}),
      verificationSource: "HUMAN", at: new Date().toISOString(), eventVersion: 1, correlationId: `kiorly-clinic:${tenantId}`, causationId: ctx.eventRef.slice(0, 128),
      actor: change === "EXPIRED" ? { type: "SYSTEM" } : { type: "OPS", ...(ctx.actorId ? { ref: ctx.actorId.slice(0, 128) } : {}) },
    };
    const envelope = { eventId: randomUUID(), type: CREDENTIAL_EVENT, aggregateType, aggregateId: evidenceId, target: "KIOREX", occurredAt: new Date().toISOString(), data: { ...data, aggregateType, aggregateId: evidenceId } };
    const check = validateEvent(CREDENTIAL_EVENT, envelope);
    if (!check.valid) throw new Error(`does not match the contract: ${check.errors.join("; ")}`);
    await this.outbox.enqueueEvent({ tenantId, type: CREDENTIAL_EVENT, aggregateType, aggregateId: evidenceId, payload: data });
    return true;
  }
}
