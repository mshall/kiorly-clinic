import { BadRequestException, Injectable } from "@nestjs/common";
import { AppointmentQueueStage, AppointmentStatus, Prisma, type PrismaClient } from "@prisma/client";
import { parseFrontDeskRoomLabels } from "../common/front-desk-room-labels";
import { PrismaService } from "../prisma/prisma.service";
import { resolveExamRoomLabel } from "./front-desk-room-assign";
import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";

type Tx = Prisma.TransactionClient;

@Injectable()
export class FrontDeskFlowService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * E14-G1: MAX+1 without a lock handed the same ticket to every simultaneous check-in. The lock is transaction-scoped, so it is released when the
   * caller commits the appointment update that stores the ticket. Kill switch: QUEUE_TICKET_LOCK=off restores the previous behaviour.
   * S05-R005: the same per-branch lock also serialises exam-room assignment (see `onEncounterStarted`). Lock order everywhere: queue lock, then the
   * per-appointment draft-encounter lock, so check-in and start-visit can never wait on each other in a cycle.
   */
  async lockQueue(tx: Tx, tenantId: string, clinicId: string): Promise<void> {
    if ((process.env.QUEUE_TICKET_LOCK ?? "").trim().toLowerCase() !== "off") {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`queue-ticket:${tenantId}:${clinicId}`}))`;
    }
  }

  async nextQueueTicket(tx: Tx, tenantId: string, clinicId: string): Promise<number> {
    const { start: dayStart, end: dayEnd } = clinicDay(await clinicDayZone(tx as unknown as PrismaService, tenantId, clinicId));
    await this.lockQueue(tx, tenantId, clinicId);
    const maxTicket = await tx.appointment.aggregate({
      where: {
        tenantId,
        clinicId,
        checkedInAt: { gte: dayStart, lt: dayEnd },
        queueTicketNumber: { not: null },
      },
      _max: { queueTicketNumber: true },
    });
    return (maxTicket._max.queueTicketNumber ?? 0) + 1;
  }

  /** Ticket + CHECKED_IN + waiting queue (no exam room until start visit). */
  async buildCheckInStatusPatch(
    tx: Tx,
    tenantId: string,
    clinicId: string,
    input: { preferredRoomLabel?: string | null; existingPreferred?: string | null },
  ): Promise<{
    status: AppointmentStatus;
    checkedInAt: Date;
    queueTicketNumber: number;
    queueStage: AppointmentQueueStage;
    roomLabel: null;
    roomAssignedAt: null;
    preferredRoomLabel: string | null;
  }> {
    const ticket = await this.nextQueueTicket(tx, tenantId, clinicId);
    const now = new Date();
    const queueFields = this.applyCheckInQueueFields(input);
    return {
      status: AppointmentStatus.CHECKED_IN,
      checkedInAt: now,
      queueTicketNumber: ticket,
      queueStage: (queueFields.queueStage ?? AppointmentQueueStage.WAITING) as AppointmentQueueStage,
      roomLabel: null,
      roomAssignedAt: null,
      preferredRoomLabel: (queueFields.preferredRoomLabel as string | null | undefined) ?? null,
    };
  }

  /** Check-in queue: waiting area, no exam room occupancy yet. */
  applyCheckInQueueFields(input: {
    preferredRoomLabel?: string | null;
    existingPreferred?: string | null;
  }): Prisma.AppointmentUpdateInput {
    const preferred = input.preferredRoomLabel?.trim() || input.existingPreferred?.trim() || null;
    return {
      queueStage: AppointmentQueueStage.WAITING,
      roomLabel: null,
      roomAssignedAt: null,
      preferredRoomLabel: preferred,
    };
  }

  async markCalled(tx: Tx, appointmentId: string): Promise<void> {
    await tx.appointment.update({
      where: { id: appointmentId },
      data: { queueStage: AppointmentQueueStage.CALLED, calledAt: new Date(), skippedAt: null },
    });
  }

  /** Slice C: the patient was called but is not here. Leaves the live queue (nobody waits behind them); a re-call or a new check-in brings them back. */
  async markSkipped(tx: Tx, tenantId: string, appointmentId: string): Promise<boolean> {
    const r = await tx.appointment.updateMany({
      where: { id: appointmentId, tenantId, status: AppointmentStatus.CHECKED_IN, queueStage: { in: [AppointmentQueueStage.WAITING, AppointmentQueueStage.CALLED] } },
      data: { queueStage: AppointmentQueueStage.SKIPPED, skippedAt: new Date() },
    });
    return r.count === 1;
  }

  /**
   * Ensures the appointment is checked in (issues ticket if needed) then assigns a free exam room.
   * Called when an encounter is opened for the visit.
   */
  async onEncounterStarted(
    tx: Tx,
    tenantId: string,
    appointmentId: string,
  ): Promise<{ roomLabel: string | null; queueStage: AppointmentQueueStage }> {
    const probe = await tx.appointment.findFirst({ where: { id: appointmentId, tenantId }, select: { clinicId: true } });
    if (!probe) throw new BadRequestException("Appointment not found");
    // S05-R005: read the occupied rooms and write the assignment under the branch queue lock, so two simultaneous visits never take the same room.
    await this.lockQueue(tx, tenantId, probe.clinicId);
    const apt = await tx.appointment.findFirst({
      where: { id: appointmentId, tenantId },
      include: { clinic: { select: { frontDeskRoomLabels: true } } },
    });
    if (!apt) throw new BadRequestException("Appointment not found");

    if (apt.status === AppointmentStatus.CANCELLED || apt.status === AppointmentStatus.COMPLETED) {
      throw new BadRequestException("Cannot start visit for this appointment");
    }

    if (apt.queueStage === AppointmentQueueStage.IN_EXAM && apt.roomLabel) {
      return { roomLabel: apt.roomLabel, queueStage: AppointmentQueueStage.IN_EXAM };
    }

    const now = new Date();
    const checkInPatch: Prisma.AppointmentUpdateInput = {};
    if (apt.status !== AppointmentStatus.CHECKED_IN) {
      const ticket = await this.nextQueueTicket(tx, tenantId, apt.clinicId);
      checkInPatch.status = AppointmentStatus.CHECKED_IN;
      checkInPatch.checkedInAt = apt.checkedInAt ?? now;
      checkInPatch.queueTicketNumber = apt.queueTicketNumber ?? ticket;
      checkInPatch.queueStage = AppointmentQueueStage.WAITING;
    }

    const occupied = await this.occupiedExamRoomLabels(tx, tenantId, apt.clinicId, appointmentId);
    const clinicianDefault = await this.clinicianDefaultRoom(tx, tenantId, apt.clinicId, apt.clinicianId);
    const roomLabels = parseFrontDeskRoomLabels(apt.clinic.frontDeskRoomLabels);
    const roomLabel = resolveExamRoomLabel({
      roomLabels,
      occupiedLabels: occupied,
      preferred: apt.preferredRoomLabel,
      clinicianDefault,
    });

    await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        ...checkInPatch,
        queueStage: AppointmentQueueStage.IN_EXAM,
        examStartedAt: now,
        examEndedAt: null,
        roomLabel,
        roomAssignedAt: roomLabel ? now : null,
      },
    });

    return { roomLabel, queueStage: AppointmentQueueStage.IN_EXAM };
  }

  /** Finalize encounter — release exam room; appointment completion is handled separately. */
  async onEncounterEnded(tx: Tx, appointmentId: string): Promise<void> {
    await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        roomLabel: null,
        roomAssignedAt: null,
        queueStage: null,
        examEndedAt: new Date(),
      },
    });
  }

  /** Encounter deleted — return patient to waiting queue if appointment still active. */
  async onEncounterCancelled(tx: Tx, tenantId: string, appointmentId: string): Promise<void> {
    const apt = await tx.appointment.findFirst({ where: { id: appointmentId, tenantId } });
    if (!apt) return;
    if (apt.status !== AppointmentStatus.CHECKED_IN) return;

    await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        roomLabel: null,
        roomAssignedAt: null,
        queueStage: apt.calledAt ? AppointmentQueueStage.CALLED : AppointmentQueueStage.WAITING,
        examStartedAt: null,
      },
    });
  }

  async occupiedExamRoomLabels(
    tx: Tx | PrismaClient,
    tenantId: string,
    clinicId: string,
    excludeAppointmentId?: string,
  ): Promise<Set<string>> {
    // read through the caller's transaction: a second pool connection here starves concurrent check-ins
    const { start: dayStart } = clinicDay(await clinicDayZone(tx as unknown as PrismaService, tenantId, clinicId));
    const rows = await tx.appointment.findMany({
      where: {
        tenantId,
        clinicId,
        status: AppointmentStatus.CHECKED_IN,
        queueStage: AppointmentQueueStage.IN_EXAM,
        roomLabel: { not: null },
        checkedInAt: { gte: dayStart },
        ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      },
      select: { roomLabel: true },
    });
    return new Set(rows.map((r) => r.roomLabel!).filter(Boolean));
  }

  private async clinicianDefaultRoom(
    tx: Tx | PrismaClient,
    tenantId: string,
    clinicId: string,
    clinicianUserId: string,
  ): Promise<string | null> {
    const emp = await tx.employee.findFirst({
      where: { tenantId, clinicId, userId: clinicianUserId, recordStatus: "ACTIVE" },
      select: { defaultExamRoomLabel: true },
    });
    return emp?.defaultExamRoomLabel?.trim() ?? null;
  }
}