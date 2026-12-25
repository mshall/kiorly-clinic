import { Injectable } from "@nestjs/common";
import { AppointmentStatus, BookingSource, Prisma } from "@prisma/client";
import { OutboxEventService } from "./outbox-event.service";
import { OUTBOX_EVENT } from "./outbox-event-types";
import { isReviewInvitationEligible } from "./review-invitation";
import { telehealthBlock } from "../telehealth/telehealth-events";
import { isMarketplacePatientBooking } from "../appointments/booking-source.contract";

type Tx = Pick<Prisma.TransactionClient, "outboxEvent">;

/**
 * ADR-039: appointment events of a telehealth visit carry an additive `telehealth` block (sessionId, join URL, window), so Kiorly
 * keeps the same link after reschedule/cancel. Read through the caller's transaction (the session row is created in it).
 * Absent for in-person appointments and when no transaction client is supplied.
 */
async function telehealthPayload(tx: Tx | undefined, appointmentId: string): Promise<Record<string, unknown>> {
  const c = tx as Partial<Prisma.TransactionClient> | undefined;
  if (!c?.telehealthSession) return {};
  const s = await c.telehealthSession.findUnique({ where: { appointmentId }, include: { appointment: { select: { startsAt: true, endsAt: true } } } });
  return s ? { telehealth: telehealthBlock(s, s.appointment) } : {};
}

/**
 * GRW-P1-D2 (contracts 1.10.0): every appointment status event carries `acquisitionOrigin` once it is known; absent = UNATTRIBUTED (additive, no PHI).
 * GRW-P1-J: and `isNewPatientAtBooking` when the Clinic stamped it (the contract has always allowed it on these events): Kiorly needs it to report attended NEW patients
 * (KX-32 ANP), including provider-led ones that never get a commission charge. A boolean about the visit, no identifier.
 */
async function acquisitionPayload(tx: Tx | undefined, appointmentId: string): Promise<Record<string, unknown>> {
  const c = tx as Partial<Prisma.TransactionClient> | undefined;
  if (!c?.appointment) return {};
  const a = await c.appointment.findUnique({ where: { id: appointmentId }, select: { acquisitionOrigin: true, isNewPatientAtBooking: true } });
  return { ...(a?.acquisitionOrigin ? { acquisitionOrigin: a.acquisitionOrigin } : {}), ...(typeof a?.isNewPatientAtBooking === "boolean" ? { isNewPatientAtBooking: a.isNewPatientAtBooking } : {}) };
}

/**
 * Contracts 1.13.0 (optional): the visit times Kiorly's short-visit fraud rule needs. CHECKED_IN carries `checkedInAt`; COMPLETED carries `checkedInAt` (when the patient was checked in) and
 * `completedAt` (now). Times only: never a fee input, never clinical content.
 */
export async function visitTimesPayload(tx: Tx | undefined, appointmentId: string, nextStatus: AppointmentStatus, now = new Date()): Promise<Record<string, unknown>> {
  if (nextStatus !== AppointmentStatus.CHECKED_IN && nextStatus !== AppointmentStatus.COMPLETED) return {};
  const c = tx as Partial<Prisma.TransactionClient> | undefined;
  const a = c?.appointment ? await c.appointment.findUnique({ where: { id: appointmentId }, select: { checkedInAt: true } }) : null;
  const checkedInAt = a?.checkedInAt ?? (nextStatus === AppointmentStatus.CHECKED_IN ? now : null);
  return { ...(checkedInAt ? { checkedInAt: checkedInAt.toISOString() } : {}), ...(nextStatus === AppointmentStatus.COMPLETED ? { completedAt: now.toISOString() } : {}) };
}

@Injectable()
export class AppointmentOutboxService {
  constructor(private readonly outbox: OutboxEventService) {}

  async emitStatusChange(
    params: {
      tenantId: string;
      appointmentId: string;
      clinicId: string;
      previousStatus: AppointmentStatus;
      nextStatus: AppointmentStatus;
      bookingSource: BookingSource;
      cancelledByPatient?: boolean;
      metadata?: Record<string, unknown>;
    },
    tx?: Tx,
  ): Promise<void> {
    const type = this.mapStatusToEvent(params);
    if (!type) return;
    // G01 S12-R004: the cancellation reason is free text meant for the patient of a Kiorly booking. A provider-originated booking (front desk, phone,
    // walk-in, import, integration) never sends it: the event still says it was cancelled, not why.
    const { cancellationReason: reasonForPatient, ...metadata } = params.metadata ?? {};
    const sharedMetadata = isMarketplacePatientBooking(params.bookingSource) && reasonForPatient !== undefined ? { ...metadata, cancellationReason: reasonForPatient } : metadata;
    await this.outbox.enqueueEvent(
      {
        tenantId: params.tenantId,
        type,
        aggregateType: "Appointment",
        aggregateId: params.appointmentId,
        payload: {
          appointmentId: params.appointmentId,
          clinicId: params.clinicId,
          previousStatus: params.previousStatus,
          nextStatus: params.nextStatus,
          bookingSource: params.bookingSource,
          ...sharedMetadata,
          ...(await acquisitionPayload(tx, params.appointmentId)),
          ...(await visitTimesPayload(tx, params.appointmentId, params.nextStatus)),
          ...(await telehealthPayload(tx, params.appointmentId)),
        },
      },
      tx,
    );
    if (params.previousStatus !== params.nextStatus && isReviewInvitationEligible(params.nextStatus, params.bookingSource)) {
      await this.outbox.enqueueEvent(
        {
          tenantId: params.tenantId,
          type: OUTBOX_EVENT.REVIEW_INVITATION_ELIGIBLE,
          aggregateType: "Appointment",
          aggregateId: params.appointmentId,
          payload: {
            appointmentId: params.appointmentId,
            clinicId: params.clinicId,
            bookingSource: params.bookingSource,
          },
        },
        tx,
      );
    }
  }

  private mapStatusToEvent(params: {
    nextStatus: AppointmentStatus;
    previousStatus: AppointmentStatus;
    cancelledByPatient?: boolean;
  }): string | null {
    if (params.nextStatus === AppointmentStatus.CONFIRMED && params.previousStatus !== AppointmentStatus.CONFIRMED) {
      return OUTBOX_EVENT.APPOINTMENT_CONFIRMED;
    }
    if (params.nextStatus === AppointmentStatus.CANCELLED) {
      return params.cancelledByPatient
        ? OUTBOX_EVENT.CANCELLED_BY_PATIENT
        : OUTBOX_EVENT.CANCELLED_BY_CLINIC;
    }
    // exactly-once attendance (ADR-039): CHECKED_IN -> CHECKED_IN is not a transition, so a second check-in path emits nothing
    if (params.nextStatus === AppointmentStatus.CHECKED_IN) return params.previousStatus === AppointmentStatus.CHECKED_IN ? null : OUTBOX_EVENT.CHECKED_IN;
    const prev = params.previousStatus as AppointmentStatus;
    const next = params.nextStatus as AppointmentStatus;
    if (
      prev === AppointmentStatus.CHECKED_IN &&
      next !== AppointmentStatus.CHECKED_IN &&
      next !== AppointmentStatus.COMPLETED
    ) {
      return OUTBOX_EVENT.CHECK_IN_REVERTED;
    }
    if (params.nextStatus === AppointmentStatus.COMPLETED) return OUTBOX_EVENT.COMPLETED;
    if (params.nextStatus === AppointmentStatus.NO_SHOW) return OUTBOX_EVENT.NO_SHOW;
    return null;
  }

  async emitRescheduled(
    tenantId: string,
    appointmentId: string,
    clinicId: string,
    startsAt: string,
    tx?: Tx,
  ): Promise<void> {
    await this.outbox.enqueueEvent(
      {
        tenantId,
        type: OUTBOX_EVENT.APPOINTMENT_RESCHEDULED,
        aggregateType: "Appointment",
        aggregateId: appointmentId,
        payload: { appointmentId, clinicId, startsAt, ...(await telehealthPayload(tx, appointmentId)) },
      },
      tx,
    );
  }
}