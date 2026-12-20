import { Injectable, Logger, Optional } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { assertNoPii, eventBuilders, type EventPayloads, type EventType } from "@kiorly/patient-identity";
import { AuditService } from "../audit/audit.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { OUTBOX_EVENT } from "../messaging/outbox-event-types.contract";

/** The Patient* event types the Clinic produces (contracts 1.21.0). HealthPassportRedeemed is produced by Kiorly, never by the Clinic. */
export type ClinicIdentityEventType = Exclude<EventType, "HealthPassportRedeemed">;

/**
 * PATIENT_IDENTITY_EVENTS_OUTBOX=on|off, default ON in every environment (founder decision G-XP-03 = 4A, 3 Dec 2026). Every event is also
 * enqueued on the transactional outbox for Kiorly (aggregateType PatientIdentity, data = payload + eventVersion + tenantId + correlationId,
 * exactly the contracts 1.21.0 schema). Only an explicit "off" disables it. Where the Kiorly target is not configured the rows wait PENDING
 * (see heldUntilKiorlyConfigured). The audit-trail copy is always written.
 */
export function identityOutboxEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.PATIENT_IDENTITY_EVENTS_OUTBOX?.trim().toLowerCase() !== "off";
}

/**
 * Minimal-PII identity events built with the package builders (shape check + assertNoPii). Always stored in the audit trail
 * (action PATIENT_IDENTITY_EVENT, metadata.event); also enqueued on the outbox unless PATIENT_IDENTITY_EVENTS_OUTBOX=off. Never throws into a caller.
 */
@Injectable()
export class IdentityEventsService {
  private readonly log = new Logger(IdentityEventsService.name);
  constructor(
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly outbox?: OutboxEventService,
  ) {}

  async emit<T extends ClinicIdentityEventType>(
    type: T,
    ctx: { tenantId: string; clinicId?: string | null; actorId?: string | null; correlationId?: string; resourceId: string },
    payload: EventPayloads[T],
  ): Promise<void> {
    try {
      const builder = eventBuilders[type] as (e: { eventId: string; occurredAt: string; tenantId: string; correlationId: string }, p: EventPayloads[T]) => unknown;
      const event = builder({ eventId: randomUUID(), occurredAt: new Date().toISOString(), tenantId: ctx.tenantId, correlationId: ctx.correlationId ?? randomUUID() }, payload);
      assertNoPii(event);
      let outboxEventId: string | undefined;
      if (this.outbox && identityOutboxEnabled()) {
        try {
          const { eventId: _id, eventType: _t, occurredAt: _o, ...data } = event as Record<string, unknown>;
          void _id; void _t; void _o;
          outboxEventId = await this.outbox.enqueueEvent({ tenantId: ctx.tenantId, type: OUTBOX_EVENT[toKey(type)], aggregateType: aggregateTypeOf(type), aggregateId: ctx.resourceId, payload: data });
        } catch (e) {
          this.log.warn(`identity event ${type} not enqueued on the outbox: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      await this.audit?.recordEvent({
        tenantId: ctx.tenantId,
        actorId: ctx.actorId ?? null,
        clinicId: ctx.clinicId ?? null,
        action: "PATIENT_IDENTITY_EVENT",
        resource: "PatientIdentity",
        resourceId: ctx.resourceId,
        metadata: { eventType: type, event, ...(outboxEventId ? { outboxEventId } : {}) },
      });
    } catch (e) {
      this.log.warn(`identity event ${type} not recorded: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

function toKey(type: ClinicIdentityEventType): keyof typeof OUTBOX_EVENT {
  return type.replace(/(?<!^)([A-Z])/g, "_$1").toUpperCase() as keyof typeof OUTBOX_EVENT;
}

/** The aggregateType each event schema pins (contracts 1.21.0). */
export function aggregateTypeOf(type: ClinicIdentityEventType): string {
  if (type.startsWith("PatientRegistration")) return "PatientRegistration";
  if (type.startsWith("PatientConsent")) return "PatientConsent";
  if (type === "PatientMigrationCompleted") return "PatientMigration";
  return "PatientIdentity";
}
