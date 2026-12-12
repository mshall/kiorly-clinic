import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { OUTBOX_EVENT } from "../messaging/outbox-event-types";
import { PrismaService } from "../prisma/prisma.service";
import { ErxNoticeService } from "./erx-notices.service";

/**
 * Depth Master 06.06 (contracts 1.87.0), flag `clinic.rx_clarification` (launch-locked, default OFF): a pharmacy asks the prescriber to clarify an issued
 * prescription; the prescriber answers with a closed outcome. Closed codes and ids only: no free text, no drug or patient data. The pharmacy never changes,
 * substitutes or fills on its own: a changed prescription is a new version (PrescriptionSuperseded) or a cancellation (PrescriptionCancelled), sent by the existing flows.
 */
export const CLARIFICATION_REASONS = ["ILLEGIBLE_OR_INCOMPLETE", "DOSE_OR_QUANTITY_QUERY", "INTERACTION_OR_SAFETY_QUERY", "NOT_AVAILABLE_ALTERNATIVE_NEEDED", "OTHER"] as const;
export const CLARIFICATION_OUTCOMES = ["CONFIRMED_AS_WRITTEN", "AMENDED_NEW_VERSION", "CANCELLED", "DECLINED_TO_CLARIFY"] as const;
export type ClarificationOutcome = (typeof CLARIFICATION_OUTCOMES)[number];
const RX_CLARIFICATION_FLAG = "clinic.rx_clarification";
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

@Injectable()
export class RxClarificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notices: ErxNoticeService,
    private readonly audit: AuditService,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  private async on(tenantId: string): Promise<boolean> {
    return (await this.flags?.isEnabled(tenantId, "clinic.rx_clarification")) === true;
  }

  /** Inbound from Kiorly (signed): PrescriptionClarificationRequested. Idempotent on (tenant, clarificationId); unknown prescription, clinic mismatch or a closed list violation is ignored (a retry cannot help). */
  async handleRequested(body: { eventId?: string; data?: Record<string, unknown> }): Promise<{ outcome: "APPLIED" | "DUPLICATE" | "IGNORED" | "DISABLED" }> {
    const d = body.data ?? {};
    const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : "");
    const rxId = str(d.prescriptionId), clinicId = str(d.clinicId), clarificationId = str(d.clarificationId), pharmacyRef = str(d.pharmacyRef);
    const m = /^(.+?)(?::v(\d+))?$/.exec(rxId);
    const version = typeof d.version === "number" && Number.isInteger(d.version) && d.version >= 1 ? d.version : m?.[2] ? Number(m[2]) : 1;
    const requestedAt = typeof d.requestedAt === "string" ? new Date(d.requestedAt) : null;
    if (!m || !clinicId || !clarificationId || !pharmacyRef || !oneOf(CLARIFICATION_REASONS, d.reasonCode) || !requestedAt || Number.isNaN(requestedAt.getTime())) return { outcome: "IGNORED" };
    const encounterId = m[1]!;
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, clinicId }, select: { tenantId: true, clinicId: true, clinicianId: true } });
    if (!enc) return { outcome: "IGNORED" };
    if (!(await this.on(enc.tenantId))) return { outcome: "DISABLED" };
    try {
      await this.prisma.rxClarification.create({ data: { tenantId: enc.tenantId, clinicId: enc.clinicId, encounterId, rxId, version, clarificationId, pharmacyRef, reasonCode: d.reasonCode as string, requestedAt } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { outcome: "DUPLICATE" };
      throw e;
    }
    await this.notices.notify({ tenantId: enc.tenantId, clinicId: enc.clinicId, encounterId, version, kind: "RX_CLARIFICATION_REQUESTED", recipientUserId: enc.clinicianId, dedupeKey: `clr:${clarificationId}` });
    return { outcome: "APPLIED" };
  }

  /** Open and recent requests on the signed in doctor's own prescriptions. Own rows only. */
  async list(tenantId: string, user: JwtUser, status?: "OPEN" | "ANSWERED") {
    if (!(await this.on(tenantId))) return { enabled: false, items: [] };
    const rows = await this.prisma.rxClarification.findMany({ where: { tenantId, ...(status ? { status } : {}) }, orderBy: { requestedAt: "desc" }, take: 100 });
    const encs = await this.prisma.encounter.findMany({ where: { tenantId, id: { in: rows.map((r) => r.encounterId) }, clinicianId: user.userId }, select: { id: true } });
    const mine = new Set(encs.map((e) => e.id));
    return { enabled: true, items: rows.filter((r) => mine.has(r.encounterId)).map((r) => ({ id: r.id, encounterId: r.encounterId, rxId: r.rxId, version: r.version, reasonCode: r.reasonCode, requestedAt: r.requestedAt, status: r.status, outcome: r.outcome, answeredAt: r.answeredAt })) };
  }

  /** The prescriber answers with a closed outcome. Only the prescriber of the encounter. The first answer stands (idempotent). Sends PrescriptionClarificationAnswered in the same transaction. */
  async answer(tenantId: string, user: JwtUser, id: string, outcome: string) {
    if (!(await this.on(tenantId))) throw new NotFoundException("Clarification not found");
    if (!oneOf(CLARIFICATION_OUTCOMES, outcome)) throw new BadRequestException({ message: "Unknown outcome", errorCode: "RX_CLARIFICATION_OUTCOME" });
    const row = await this.prisma.rxClarification.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException("Clarification not found");
    const enc = await this.prisma.encounter.findFirst({ where: { id: row.encounterId, tenantId }, select: { clinicianId: true } });
    if (!enc || enc.clinicianId !== user.userId) throw new NotFoundException("Clarification not found"); // not the prescriber: same answer as unknown
    if (row.status === "ANSWERED") return { answered: true, alreadyAnswered: true, outcome: row.outcome };
    const now = new Date();
    const won = await this.prisma.$transaction(async (tx) => {
      const r = await tx.rxClarification.updateMany({ where: { id: row.id, tenantId, status: "OPEN" }, data: { status: "ANSWERED", outcome, answeredAt: now, answeredByUserId: user.userId } });
      if (r.count !== 1) return false;
      const payload = { clarificationId: row.clarificationId, prescriptionId: row.rxId, clinicId: row.clinicId, pharmacyRef: row.pharmacyRef, outcome, answeredAt: now.toISOString(), answeredBy: { id: user.userId }, aggregateType: "Prescription", aggregateId: row.rxId };
      await tx.outboxEvent.create({ data: { tenantId, type: OUTBOX_EVENT.PRESCRIPTION_CLARIFICATION_ANSWERED, aggregateType: "Prescription", aggregateId: row.rxId, payload: payload as Prisma.InputJsonValue, target: "KIOREX", status: "PENDING", attempts: 0, nextAttemptAt: now } });
      return true;
    });
    if (!won) return { answered: true, alreadyAnswered: true, outcome };
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: row.clinicId, action: "RX_CLARIFICATION_ANSWERED", resource: "RxClarification", resourceId: row.id, metadata: { outcome, version: row.version } });
    return { answered: true, alreadyAnswered: false, outcome, hint: outcome === "AMENDED_NEW_VERSION" ? "Amend and re-sign the prescription: the new version is sent as usual." : outcome === "CANCELLED" ? "Cancel the prescription from the visit: the cancellation is sent as usual." : undefined };
  }
}
