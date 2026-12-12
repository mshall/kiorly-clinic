import { Injectable, NotFoundException, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { FeatureFlagsService, flagOn } from "../feature-flags/feature-flags-public";
import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import { estimateWait, type QueueRow, type WaitEstimate } from "../front-desk/queue-wait-estimate";
import type { PlatformIntegrationPrincipal } from "./platform-integration-client.service";

const QUEUE_FLAG = "clinic.queue_display_v2";
/** How many of the clinician's most recent finished visits feed the estimate. */
const HISTORY = 12;

export type PatientQueueEstimate =
  | { available: false; reason: "FEATURE_DISABLED" }
  | ({ available: true; timezone: string } & WaitEstimate);

/**
 * Slice C (06.2): the patient's own queue position and wait range, for the marketplace booking screen. Anonymous by construction:
 * the response carries a count and minutes, never another patient's ticket, name, id or room. Behind CM12 (clinic.queue_display_v2, OFF).
 */
@Injectable()
export class MarketplaceQueueEstimateService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  async forBooking(client: PlatformIntegrationPrincipal, externalRef: string, now = new Date()): Promise<PatientQueueEstimate> {
    const mine = await this.prisma.appointment.findFirst({ where: { platformIntegrationClientId: client.id, externalReference: externalRef.trim() } });
    if (!mine) throw new NotFoundException("Booking not found");
    if (!(await flagOn(this.flags, mine.tenantId, QUEUE_FLAG))) return { available: false, reason: "FEATURE_DISABLED" };

    const zone = await clinicDayZone(this.prisma, mine.tenantId, mine.clinicId);
    const { start, end } = clinicDay(zone, now);
    const day = await this.prisma.appointment.findMany({
      where: { tenantId: mine.tenantId, clinicId: mine.clinicId, clinicianId: mine.clinicianId, startsAt: { gte: start, lt: end } },
      select: { id: true, startsAt: true, status: true, queueStage: true, queueTicketNumber: true, checkedInAt: true, calledAt: true, examStartedAt: true, skippedAt: true },
    });
    const toRow = (r: (typeof day)[number]): QueueRow => ({ id: r.id, startsAt: r.startsAt, status: r.status as QueueRow["status"], queueStage: r.queueStage as QueueRow["queueStage"], queueTicketNumber: r.queueTicketNumber, checkedInAt: r.checkedInAt, calledAt: r.calledAt });
    const rows = day.map(toRow);
    const mineRow = rows.find((r) => r.id === mine.id) ?? toRow({ ...mine, examStartedAt: null, skippedAt: null });

    const finished = await this.prisma.appointment.findMany({
      where: { tenantId: mine.tenantId, clinicianId: mine.clinicianId, examStartedAt: { not: null }, examEndedAt: { not: null } },
      orderBy: { examEndedAt: "desc" },
      take: HISTORY,
      select: { examStartedAt: true, examEndedAt: true },
    });
    const recentVisitMinutes = finished.reverse().map((f) => (f.examEndedAt!.getTime() - f.examStartedAt!.getTime()) / 60_000);

    const stamps = day.flatMap((r) => [r.checkedInAt, r.calledAt, r.examStartedAt, r.skippedAt]).filter((d): d is Date => !!d);
    const lastQueueEventAt = stamps.length ? new Date(Math.max(...stamps.map((d) => d.getTime()))) : null;
    const scheduledVisitMinutes = Math.max(5, Math.round(((mine.endsAt ?? mine.startsAt).getTime() - mine.startsAt.getTime()) / 60_000));

    const est = estimateWait({ now, mine: mineRow, day: rows, recentVisitMinutes, scheduledVisitMinutes, lastQueueEventAt });
    return { available: true, timezone: zone, ...est };
  }
}
