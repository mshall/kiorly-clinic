import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from "@nestjs/common";
import { ClinicalOrderKind, ClinicalOrderStatus, LabCriticalAckStatus, LabResultImportStatus, Prisma, RecordShareScope } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { MobilePushService } from "../mobile/mobile-push.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { OUTBOX_EVENT } from "../messaging/outbox-event-types";
import { RecordShareService } from "../marketplace/record-share.service";
import { PrismaService } from "../prisma/prisma.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { CONTINUITY_EVENTS_FLAG, isResultReviewOutcome, resultReviewedData, type ResultReviewOutcome } from "../continuity/continuity-events";
import { InboundDeadLetterService, noteInboundClaim } from "./inbound-dead-letter.service";
import { InboundInboxService, inboxRunnerEnabled, LAB_EVENTS_CONSUMER } from "./inbound-inbox.service";
import { analyteKeyOf, buildTrend, normMethod, normUnit, unitFamily } from "./lab-trend";

/** Inbound events from Kiorly (contracts 1.17.0 and earlier lab events; LabReportCorrected since G-P0-01). Anything else is rejected. */
export const LAB_INBOUND_TYPES = ["LabOrderStatusChanged", "LabResultReleased", "LabStructuredResultsShared", "LabCriticalEscalated", "LabReportRevoked", "LabReportCorrected"] as const;
export type LabInboundType = (typeof LAB_INBOUND_TYPES)[number];
/**
 * G-XP-05: the Lab's consent evidence (contracts consentEvidence). "NONE" when absent (relay path), "CLINIC_IMPORT" for a valid direct Clinic
 * copy (scope names KIORLY_CLINIC_IMPORT, or KIORLY_NURSE_IMPORT for the Nurse edition; contracts 1.34.0), "OTHER" for another valid channel, "INVALID" when it
 * is revoked, expired or has no capture time. Pure.
 */
export type LabConsentEvidence = "NONE" | "CLINIC_IMPORT" | "OTHER" | "INVALID";
export function labConsentEvidence(raw: unknown, now = new Date()): LabConsentEvidence {
  if (raw === undefined || raw === null) return "NONE";
  if (typeof raw !== "object") return "INVALID";
  const ev = raw as { channel?: unknown; scope?: unknown; capturedAt?: unknown; expiresAt?: unknown; revoked?: unknown };
  if (ev.revoked === true) return "INVALID";
  const captured = typeof ev.capturedAt === "string" ? Date.parse(ev.capturedAt) : NaN;
  if (!Number.isFinite(captured) || captured > now.getTime() + 5 * 60_000) return "INVALID";
  if (ev.expiresAt !== undefined) {
    const exp = typeof ev.expiresAt === "string" ? Date.parse(ev.expiresAt) : NaN;
    if (!Number.isFinite(exp) || exp <= now.getTime()) return "INVALID";
  }
  // Lab 7ae7fb8 / contracts 1.34.0: channel and scope name the import channel; the Nurse edition (same codebase) uses KIORLY_NURSE_IMPORT
  const named = (v: unknown) => v === "KIORLY_CLINIC_IMPORT" || v === "KIORLY_NURSE_IMPORT";
  // contracts 1.34.0: "a consumer accepts only the scope that names itself" (the channel alone, or KIORLY_VAULT-only scope, is not enough)
  return Array.isArray(ev.scope) && ev.scope.some(named) ? "CLINIC_IMPORT" : "OTHER";
}

export type LabInboundBody = { type: string; eventId?: string; data: Record<string, unknown> };

const STATUS_RANK = ["DRAFT", "AWAITING_COLLECTION", "COLLECTED", "IN_LAB", "PARTIALLY_RESULTED", "AWAITING_VALIDATION", "VALIDATED", "RELEASED"];
const str = (v: unknown, max = 200): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const date = (v: unknown): Date | null => {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const baseId = (id: string) => id.replace(/:v\d+$/, "");

@Injectable()
export class LabResultsService {
  private readonly log = new Logger(LabResultsService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly recordShare: RecordShareService,
    private readonly outbox: OutboxEventService,
    @Optional() private readonly push?: MobilePushService,
    @Optional() private readonly dlq?: InboundDeadLetterService,
    @Optional() private readonly inbox?: InboundInboxService,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  // ── inbound ─────────────────────────────────────────────────────────────────────
  /**
   * Find the Clinic order an event is about: our own order id (Kiorly relays it as `labOrderId` on every event, and as sourceRef / `<id>:vN` on status),
   * or the lab's order id learned from LabOrderStatusChanged. Before G-P0-01 closure the report events looked only at the lab's id, so a release, correction
   * or revocation relayed before any status event was refused as an unknown order.
   */
  private async resolveOrder(candidates: (string | null)[], clinicId?: string | null) {
    const ids = candidates.filter((c): c is string => Boolean(c)).map(baseId);
    if (!ids.length) return null;
    // our own order id wins; a lab order id is accepted only when exactly one Clinic order holds it (an ambiguous reference resolves to nothing: fail-safe)
    let order = await this.prisma.clinicalOrder.findFirst({ where: { kind: ClinicalOrderKind.LAB, id: { in: ids } } });
    if (!order) {
      const byRef = await this.prisma.clinicalOrder.findMany({ where: { kind: ClinicalOrderKind.LAB, labOrderRef: { in: ids } }, take: 2 });
      order = byRef.length === 1 ? byRef[0]! : null;
    }
    if (!order) return null;
    if (clinicId && clinicId !== order.clinicId) return null; // a mismatching clinic never resolves
    return order;
  }

  private async dedupe(tenantId: string, eventKey: string, type: string): Promise<boolean> {
    try {
      await this.prisma.labInboundEvent.create({ data: { tenantId, eventKey: eventKey.slice(0, 300), type } });
      noteInboundClaim(tenantId, eventKey.slice(0, 300)); // E46: lets a later failure of this delivery be dead-lettered (no-op while the dead-letter is off)
      return false;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return true;
      throw e;
    }
  }

  /** E46: with the dead-letter off (INBOUND_DLQ_ENABLED=false, or no PHI cipher key) this is exactly the previous behaviour (`capture` calls straight through). */
  async handleInbound(body: LabInboundBody): Promise<{ applied: boolean; duplicate?: boolean; deadLettered?: boolean; type: string }> {
    // G-P1-05: on the shared inbox runner when INBOUND_INBOX_RUNNER=true (OFF by default); otherwise E46 capture (INBOUND_DLQ_ENABLED) or plain
    if (this.inbox && inboxRunnerEnabled()) return this.inbox.handle(LAB_EVENTS_CONSUMER, await this.tenantOfInbound(body), body, () => this.handleInboundCore(body));
    return this.dlq ? this.dlq.capture(body, () => this.handleInboundCore(body)) : this.handleInboundCore(body);
  }

  /** The organisation an inbound lab event belongs to (via the Clinic order it names), or null when it cannot be placed. */
  private async tenantOfInbound(body: LabInboundBody): Promise<string | null> {
    const d = body && typeof body === "object" && body.data && typeof body.data === "object" ? body.data : null;
    if (!d) return null;
    const order = await this.resolveOrder([str(d.labOrderId), str(d.sourceRef), str(d.orderId)], str(d.clinicId)).catch(() => null);
    return order?.tenantId ?? null;
  }

  onModuleInit() {
    // operator replay of a dead-lettered lab event re-applies the stored envelope through the normal handler (idempotent by natural key)
    this.inbox?.register(LAB_EVENTS_CONSUMER, (_orgId, payload) => this.handleInboundCore(payload as LabInboundBody));
  }

  private async handleInboundCore(body: LabInboundBody): Promise<{ applied: boolean; duplicate?: boolean; type: string }> {
    if (!body || typeof body !== "object" || !body.data || typeof body.data !== "object") throw new BadRequestException({ message: "type and data are required", errorCode: "LAB_EVENT_INVALID" });
    const type = body.type as LabInboundType;
    if (!LAB_INBOUND_TYPES.includes(type)) throw new BadRequestException({ message: `Unsupported event type; expected one of ${LAB_INBOUND_TYPES.join(", ")}`, errorCode: "LAB_EVENT_TYPE" });
    const d = body.data;
    const clinicId = str(d.clinicId);
    switch (type) {
      case "LabOrderStatusChanged": return this.onStatus(d, clinicId);
      case "LabResultReleased": return this.onReleased(d, clinicId);
      case "LabStructuredResultsShared": return this.onStructured(d, clinicId);
      case "LabCriticalEscalated": return this.onCritical(d, clinicId);
      case "LabReportRevoked": return this.onRevoked(d, clinicId);
      case "LabReportCorrected": return this.onCorrected(d, clinicId);
    }
  }

  private notFound(): never {
    throw new NotFoundException({ message: "Unknown lab order", errorCode: "LAB_ORDER_UNKNOWN" });
  }

  private async onStatus(d: Record<string, unknown>, clinicId: string | null) {
    const labOrderId = str(d.orderId);
    const next = str(d.nextStatus);
    if (!labOrderId || !next || !STATUS_RANK.concat(["CANCELLED"]).includes(next)) throw new BadRequestException({ message: "orderId and a known nextStatus are required", errorCode: "LAB_EVENT_INVALID" });
    const order = await this.resolveOrder([str(d.labOrderId), str(d.sourceRef), labOrderId], clinicId);
    if (!order) this.notFound();
    if (order.labOrderRef && order.labOrderRef !== labOrderId) throw new ConflictException({ message: "This order is already linked to a different laboratory order", errorCode: "LAB_ORDER_REF_CONFLICT" });
    const taken = await this.prisma.clinicalOrder.findFirst({ where: { labOrderRef: labOrderId, id: { not: order.id } }, select: { id: true } });
    if (taken) throw new ConflictException({ message: "That laboratory order id is already linked to another order", errorCode: "LAB_ORDER_REF_CONFLICT" });
    if (await this.dedupe(order.tenantId, `status:${labOrderId}:${next}`, "LabOrderStatusChanged")) return { applied: false, duplicate: true, type: "LabOrderStatusChanged" };
    const cur = order.labStatus;
    const regress = cur !== null && next !== "CANCELLED" && (cur === "CANCELLED" || STATUS_RANK.indexOf(next) < STATUS_RANK.indexOf(cur));
    const data: Prisma.ClinicalOrderUpdateInput = { labOrderRef: labOrderId.slice(0, 120) };
    if (str(d.orderNumber, 60)) data.labOrderNumber = str(d.orderNumber, 60);
    if (!regress) { data.labStatus = next; data.labStatusAt = new Date(); }
    if (!regress && order.status === ClinicalOrderStatus.ORDERED && next !== "DRAFT" && next !== "CANCELLED") data.status = ClinicalOrderStatus.IN_PROGRESS;
    await this.prisma.clinicalOrder.update({ where: { id: order.id }, data });
    return { applied: !regress, type: "LabOrderStatusChanged" };
  }

  private async onReleased(d: Record<string, unknown>, clinicId: string | null) {
    const reportId = str(d.reportId);
    const version = Math.trunc(num(d.reportVersion) ?? 0);
    if (!reportId || version < 1) throw new BadRequestException({ message: "reportId and reportVersion are required", errorCode: "LAB_EVENT_INVALID" });
    const order = await this.resolveOrder([str(d.labOrderId), str(d.orderId)], clinicId);
    if (!order) this.notFound();
    if (await this.dedupe(order.tenantId, `released:${reportId}:${version}`, "LabResultReleased")) return { applied: false, duplicate: true, type: "LabResultReleased" };
    const link = str(d.secureLink, 2000);
    const outcome = await this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, order.id);
      // G-P0-01: the Lab gives every report version its own reportId, so versions are compared per ORDER. A release older than an active
      // version already held is stored as SUPERSEDED (out-of-order delivery); a newer one supersedes the older active versions.
      const newer = await tx.labResultImport.findFirst({ where: { tenantId: order.tenantId, orderId: order.id, reportVersion: { gt: version }, status: { not: LabResultImportStatus.WITHDRAWN } }, orderBy: { reportVersion: "desc" }, select: { reportVersion: true } });
      const existing = await tx.labResultImport.findUnique({ where: { tenantId_reportId_reportVersion: { tenantId: order.tenantId, reportId, reportVersion: version } }, select: { status: true } });
      const late = Boolean(newer) && existing?.status !== LabResultImportStatus.WITHDRAWN;
      await tx.labResultImport.upsert({
        where: { tenantId_reportId_reportVersion: { tenantId: order.tenantId, reportId, reportVersion: version } },
        create: { tenantId: order.tenantId, orderId: order.id, patientId: order.patientId, reportId, reportVersion: version, labId: str(d.labId), secureLink: link, signedAt: date(d.signedAt), ...(late ? { status: LabResultImportStatus.SUPERSEDED, supersededAt: new Date(), supersededByVersion: newer!.reportVersion } : {}) },
        update: { secureLink: link, signedAt: date(d.signedAt), labId: str(d.labId) },
      });
      if (late) return { superseded: 0, late: true, created: !existing };
      const superseded = await this.supersedeOlder(tx, order, reportId, version);
      await tx.clinicalOrder.update({ where: { id: order.id }, data: { status: ClinicalOrderStatus.RESULTS_READY, resultsReadyAt: new Date(), labStatus: "RELEASED", labStatusAt: new Date(), performingLabId: str(d.labId) ?? order.performingLabId } });
      return { superseded, late: false, created: !existing };
    });
    if (outcome.late) return { applied: false, type: "LabResultReleased" };
    // one notice per event that changes what the doctor should rely on: a correction that superseded something, or a new result.
    // A corrected version whose LabReportCorrected already arrived (and already told the doctor) is not announced twice.
    if (outcome.superseded) await this.notifyDoctor(order, "LAB_REPORT_CORRECTED", { orderId: order.id, reportVersion: version });
    else if (version === 1 || outcome.created) await this.notifyDoctor(order, "LAB_RESULT_READY", { orderId: order.id });
    return { applied: true, type: "LabResultReleased" };
  }

  /**
   * Structured values of a released report version. G-XP-05 = 3A (founder, 3 Dec 2026; amends ADR-080): the DIRECT Lab -> Clinic path sends
   * the values of the Clinic's own order under the Lab's consent evidence `KIORLY_CLINIC_IMPORT`. Values are stored only while BOTH hold: the
   * patient's LAB_RESULTS grant at the Clinic (the one a lab order needs; G-P0-02 revocation stays immediate) and, when the Lab sends evidence,
   * that evidence is valid (not revoked, not expired). Otherwise values are withheld (audited) and the doctor keeps the report link.
   * Versions are serialised per order (same lock as release and correction): a version older than one already held is stored SUPERSEDED and
   * never becomes live; a newer version supersedes the older ones and their values leave trends in the same transaction, so corrected values
   * replace the old ones exactly once whatever order release, correction and values arrive in. Replays are deduped per reportId and version.
   */
  private async onStructured(d: Record<string, unknown>, clinicId: string | null) {
    const reportId = str(d.reportId);
    const version = Math.trunc(num(d.reportVersion) ?? 0);
    const items = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
    if (!reportId || version < 1 || !items.length) throw new BadRequestException({ message: "reportId, reportVersion and items are required", errorCode: "LAB_EVENT_INVALID" });
    const order = await this.resolveOrder([str(d.labOrderId), str(d.orderId)], clinicId);
    if (!order) this.notFound();
    if (await this.dedupe(order.tenantId, `structured:${reportId}:${version}`, "LabStructuredResultsShared")) return { applied: false, duplicate: true, type: "LabStructuredResultsShared" };
    const evidence = labConsentEvidence(d.consentEvidence);
    const grant = await this.recordShare.consentTokenFor(order.tenantId, order.patientId, RecordShareScope.LAB_RESULTS);
    const basis = !grant || evidence === "INVALID" ? null : evidence === "CLINIC_IMPORT" ? "KIORLY_CLINIC_IMPORT" : "RECORD_SHARE_LAB_RESULTS";
    const lab = (d.performingLab && typeof d.performingLab === "object" ? (d.performingLab as Record<string, unknown>) : {}) as Record<string, unknown>;
    const collectedAt = date(d.collectedAt);
    const releasedAt = date(d.releasedAt);
    const rowsFor = (importId: string) => items.slice(0, 500).flatMap((it) => {
      const analyteName = str(it.analyteName);
      if (!analyteName) return [];
      const value = it.value;
      const numeric = typeof value === "number" ? value : typeof value === "string" && it.valueType === "NUMERIC" && Number.isFinite(Number(value)) ? Number(value) : null;
      const unit = str(it.unit, 40);
      const method = str(it.method, 120);
      return [{
        tenantId: order.tenantId, importId, patientId: order.patientId, orderId: order.id,
        analyteKey: analyteKeyOf({ loincNum: str(it.loincNum, 16), testCode: str(it.testCode, 64), analyteName }),
        testCode: str(it.testCode, 64), loincNum: str(it.loincNum, 16), analyteName, valueType: str(it.valueType, 20) ?? "TEXT",
        valueNum: numeric, valueText: typeof value === "string" ? value.slice(0, 2000) : numeric !== null ? String(numeric) : null,
        unit, normUnit: normUnit(unit), unitFamily: unitFamily(unit), refLow: num(it.refLow), refHigh: num(it.refHigh), refText: str(it.refText), flag: str(it.flag, 20),
        method, normMethod: normMethod(method), performingLabId: str(lab.labId), collectedAt, releasedAt,
      }];
    });
    const meta = { labId: str(lab.labId), labName: str(lab.name), verifyRef: str(d.verifyRef, 40) };
    const outcome = await this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, order.id);
      const key = { tenantId_reportId_reportVersion: { tenantId: order.tenantId, reportId, reportVersion: version } };
      const existing = await tx.labResultImport.findUnique({ where: key, select: { status: true } });
      if (existing && existing.status !== LabResultImportStatus.ACTIVE) return { stored: false, superseded: 0, withheld: false }; // withdrawn or superseded: never live values
      const newer = await tx.labResultImport.findFirst({ where: { tenantId: order.tenantId, orderId: order.id, reportVersion: { gt: version }, status: { not: LabResultImportStatus.WITHDRAWN } }, orderBy: { reportVersion: "desc" }, select: { reportVersion: true } });
      if (newer) {
        // a late older version (out-of-order delivery): kept as SUPERSEDED, its values never reach trends
        if (existing) await tx.labResultImport.update({ where: key, data: { status: LabResultImportStatus.SUPERSEDED, supersededAt: new Date(), supersededByVersion: newer.reportVersion } });
        else await tx.labResultImport.create({ data: { tenantId: order.tenantId, orderId: order.id, patientId: order.patientId, reportId, reportVersion: version, ...meta, status: LabResultImportStatus.SUPERSEDED, supersededAt: new Date(), supersededByVersion: newer.reportVersion } });
        return { stored: false, superseded: 0, withheld: false };
      }
      const imp = await tx.labResultImport.upsert({
        where: key,
        create: { tenantId: order.tenantId, orderId: order.id, patientId: order.patientId, reportId, reportVersion: version, ...meta },
        update: { labName: meta.labName, labId: meta.labId, verifyRef: meta.verifyRef },
      });
      const superseded = await this.supersedeOlder(tx, order, reportId, version);
      if (!basis) return { stored: false, superseded, withheld: true };
      await tx.labResultValue.deleteMany({ where: { importId: imp.id } });
      await tx.labResultValue.createMany({ data: rowsFor(imp.id) });
      await tx.labResultImport.update({ where: { id: imp.id }, data: { structuredReceivedAt: new Date() } });
      await tx.auditLog.create({ data: { tenantId: order.tenantId, actorId: null, clinicId: order.clinicId, patientId: order.patientId, action: "LAB_STRUCTURED_RESULTS_STORED", resource: "ClinicalOrder", resourceId: order.id, metadata: { reportId, reportVersion: version, consentBasis: basis, superseded } } });
      return { stored: true, superseded, withheld: false };
    });
    if (outcome.withheld) {
      await this.audit.recordEvent({ tenantId: order.tenantId, actorId: null, clinicId: order.clinicId, action: "LAB_STRUCTURED_RESULTS_WITHHELD_NO_CONSENT", resource: "ClinicalOrder", resourceId: order.id, metadata: { reportId, reportVersion: version, reason: grant ? "LAB_CONSENT_EVIDENCE_INVALID" : "NO_LAB_RESULTS_GRANT" } });
    }
    // values that arrive first for a correction supersede the older version here; release and correction then find nothing left to supersede,
    // so the doctor is told exactly once whichever event lands first
    if (outcome.superseded) await this.notifyDoctor(order, "LAB_REPORT_CORRECTED", { orderId: order.id, reportVersion: version });
    return { applied: outcome.stored, type: "LabStructuredResultsShared" };
  }

  private async onCritical(d: Record<string, unknown>, clinicId: string | null) {
    const alertId = str(d.alertId);
    const level = Math.trunc(num(d.level) ?? 0);
    if (!alertId || level < 1) throw new BadRequestException({ message: "alertId and level are required", errorCode: "LAB_EVENT_INVALID" });
    const order = await this.resolveOrder([str(d.labOrderId), str(d.orderId)], clinicId);
    if (!order) this.notFound(); // the event carries no values; without an order we cannot place it with a doctor
    if (await this.dedupe(order.tenantId, `critical:${alertId}:${level}`, "LabCriticalEscalated")) return { applied: false, duplicate: true, type: "LabCriticalEscalated" };
    const existing = await this.prisma.labCriticalAlert.findUnique({ where: { tenantId_alertId: { tenantId: order.tenantId, alertId } } });
    if (existing) {
      await this.prisma.labCriticalAlert.update({ where: { id: existing.id }, data: { level: Math.max(existing.level, level) } });
    } else {
      await this.prisma.labCriticalAlert.create({ data: { tenantId: order.tenantId, alertId, orderId: str(d.orderId), clinicalOrderId: order.id, patientId: order.patientId, clinicId: order.clinicId, level } });
    }
    if (!existing || existing.status === LabCriticalAckStatus.OPEN) await this.notifyDoctor(order, "LAB_CRITICAL_ESCALATED", { orderId: order.id, alertId, level });
    return { applied: true, type: "LabCriticalEscalated" };
  }

  private async onRevoked(d: Record<string, unknown>, clinicId: string | null) {
    const reportId = str(d.reportId);
    const version = Math.trunc(num(d.reportVersion) ?? 0);
    if (!reportId || version < 1 || !str(d.revokedAt)) throw new BadRequestException({ message: "reportId, reportVersion and revokedAt are required", errorCode: "LAB_EVENT_INVALID" });
    const order = await this.resolveOrder([str(d.labOrderId), str(d.orderId)], clinicId);
    if (!order) this.notFound();
    if (await this.dedupe(order.tenantId, `revoked:${reportId}:${version}`, "LabReportRevoked")) return { applied: false, duplicate: true, type: "LabReportRevoked" };
    const revokedAt = date(d.revokedAt) ?? new Date();
    const reason = str(d.reasonCode, 40) ?? "OTHER";
    await this.prisma.$transaction(async (tx) => {
      // never deleted: the import is marked WITHDRAWN (created as withdrawn when the revocation arrives before the release)
      const imp = await tx.labResultImport.upsert({
        where: { tenantId_reportId_reportVersion: { tenantId: order.tenantId, reportId, reportVersion: version } },
        create: { tenantId: order.tenantId, orderId: order.id, patientId: order.patientId, reportId, reportVersion: version, labId: str(d.labId), status: LabResultImportStatus.WITHDRAWN, withdrawnAt: revokedAt, withdrawReasonCode: reason },
        update: { status: LabResultImportStatus.WITHDRAWN, withdrawnAt: revokedAt, withdrawReasonCode: reason },
      });
      await tx.labResultValue.updateMany({ where: { importId: imp.id }, data: { withdrawn: true } });
      const active = await tx.labResultImport.count({ where: { tenantId: order.tenantId, orderId: order.id, status: LabResultImportStatus.ACTIVE } });
      if (!active && order.status === ClinicalOrderStatus.RESULTS_READY) await tx.clinicalOrder.update({ where: { id: order.id }, data: { status: ClinicalOrderStatus.IN_PROGRESS } });
      await tx.auditLog.create({ data: { tenantId: order.tenantId, actorId: null, clinicId: order.clinicId, patientId: order.patientId, action: "LAB_REPORT_WITHDRAWN", resource: "ClinicalOrder", resourceId: order.id, metadata: { reportId, reportVersion: version, reasonCode: reason } } });
    });
    await this.notifyDoctor(order, "LAB_REPORT_REVOKED", { orderId: order.id, reportId });
    return { applied: true, type: "LabReportRevoked" };
  }

  /**
   * G-P0-01: LabReportCorrected (ids and version only; `reportId` is the corrected version's own id, `orderId` the lab's order id).
   * Every older version of the order's report becomes SUPERSEDED in one transaction (values withdrawn from trends), the corrected version is
   * held as the active one (created without a link when the correction arrives before its LabResultReleased), the ordering encounter's
   * order stays RESULTS_READY, the correction is audited against the encounter, and the ordering clinician is notified. Idempotent per
   * report id and version; tenant-scoped through the order.
   */
  private async onCorrected(d: Record<string, unknown>, clinicId: string | null) {
    const reportId = str(d.reportId);
    const version = Math.trunc(num(d.reportVersion) ?? 0);
    if (!reportId || version < 2) throw new BadRequestException({ message: "reportId, orderId and a reportVersion of 2 or more are required", errorCode: "LAB_EVENT_INVALID" });
    const order = await this.resolveOrder([str(d.labOrderId), str(d.orderId)], clinicId);
    if (!order) this.notFound();
    if (await this.dedupe(order.tenantId, `corrected:${reportId}:${version}`, "LabReportCorrected")) return { applied: false, duplicate: true, type: "LabReportCorrected" };
    const outcome = await this.prisma.$transaction(async (tx) => {
      await this.lockOrder(tx, order.id);
      const current = await tx.labResultImport.findUnique({ where: { tenantId_reportId_reportVersion: { tenantId: order.tenantId, reportId, reportVersion: version } }, select: { status: true } });
      if (current?.status === LabResultImportStatus.WITHDRAWN) return { applied: false, superseded: 0, created: false }; // the corrected version itself was already revoked
      const newer = await tx.labResultImport.findFirst({ where: { tenantId: order.tenantId, orderId: order.id, reportVersion: { gt: version }, status: LabResultImportStatus.ACTIVE }, select: { reportVersion: true } });
      if (newer) return { applied: false, superseded: 0, created: false }; // an even newer correction is already active
      const created = !current;
      if (!current) await tx.labResultImport.create({ data: { tenantId: order.tenantId, orderId: order.id, patientId: order.patientId, reportId, reportVersion: version, labId: str(d.labId) } });
      const superseded = await this.supersedeOlder(tx, order, reportId, version);
      await tx.clinicalOrder.update({ where: { id: order.id }, data: { status: ClinicalOrderStatus.RESULTS_READY, resultsReadyAt: new Date(), labStatus: "RELEASED", labStatusAt: new Date() } });
      await tx.auditLog.create({ data: { tenantId: order.tenantId, actorId: null, clinicId: order.clinicId, patientId: order.patientId, action: "LAB_REPORT_CORRECTED", resource: "ClinicalOrder", resourceId: order.id, metadata: { reportId, reportVersion: version, superseded, encounterId: order.encounterId } } });
      return { applied: true, superseded, created };
    });
    if (outcome.applied && (outcome.superseded || outcome.created)) await this.notifyDoctor(order, "LAB_REPORT_CORRECTED", { orderId: order.id, reportVersion: version });
    return { applied: outcome.applied, type: "LabReportCorrected" };
  }

  /**
   * Mark the older ACTIVE versions SUPERSEDED and withdraw their values from trends. Returns how many.
   * Two report-id models exist: the contract reads as one reportId across versions; Kiorly Lab mints a new reportId per version (one report
   * lineage per order). So: older versions with the SAME reportId when there are any, otherwise older versions of the same ORDER.
   */
  private async supersedeOlder(tx: Prisma.TransactionClient, order: { id: string; tenantId: string }, reportId: string, version: number): Promise<number> {
    const base = { tenantId: order.tenantId, orderId: order.id, reportVersion: { lt: version }, status: LabResultImportStatus.ACTIVE };
    // the reportId has its own lineage when ANY older version of it exists (whatever its status): then only that lineage is superseded, so a
    // second event for the same version (values after their release) never reaches the order's other, unrelated reports
    const lineage = await tx.labResultImport.count({ where: { tenantId: order.tenantId, orderId: order.id, reportId, reportVersion: { lt: version } } });
    const older = lineage
      ? await tx.labResultImport.findMany({ where: { ...base, reportId }, select: { id: true } })
      : await tx.labResultImport.findMany({ where: { ...base, reportId: { not: reportId } }, select: { id: true } });
    if (!older.length) return 0;
    const ids = older.map((o) => o.id);
    await tx.labResultImport.updateMany({ where: { id: { in: ids } }, data: { status: LabResultImportStatus.SUPERSEDED, supersededAt: new Date(), supersededByVersion: version } });
    await tx.labResultValue.updateMany({ where: { importId: { in: ids } }, data: { withdrawn: true } });
    return ids.length;
  }

  /** Serialise inbound report events per Clinic order (a correction and its release may arrive together). */
  private async lockOrder(tx: Prisma.TransactionClient, orderId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"lab-report:" + orderId}))`;
  }

  private async notifyDoctor(order: { id: string; tenantId: string; createdByUserId: string | null; encounterId: string | null }, template: "LAB_RESULT_READY" | "LAB_CRITICAL_ESCALATED" | "LAB_REPORT_REVOKED" | "LAB_REPORT_CORRECTED", data: Record<string, unknown>) {
    if (!this.push) return;
    try {
      const doc = order.createdByUserId ?? (order.encounterId ? (await this.prisma.encounter.findFirst({ where: { id: order.encounterId }, select: { clinicianId: true } }))?.clinicianId : undefined);
      if (doc) await this.push.notifyUsers(order.tenantId, [doc], template, data);
    } catch (e) {
      this.log.warn(`doctor notification skipped: ${(e as Error).message}`);
    }
  }

  /** Kiorly feed of laboratories a doctor may choose (verification comes from Kiorly only). */
  async upsertDirectory(body: { labs: { labId: string; name: string; nameAr?: string; city?: string; verifiedByKiorly?: boolean; acceptsHome?: boolean; active?: boolean }[] }) {
    const labs = Array.isArray(body?.labs) ? body.labs.slice(0, 500) : [];
    for (const l of labs) {
      if (!l?.labId || !l?.name) throw new BadRequestException({ message: "labId and name are required", errorCode: "LAB_DIRECTORY_INVALID" });
      const data = { name: l.name.slice(0, 200), nameAr: l.nameAr?.slice(0, 200) ?? null, city: l.city?.slice(0, 80) ?? null, verifiedByKiorly: l.verifiedByKiorly === true, acceptsHome: l.acceptsHome === true, active: l.active !== false };
      await this.prisma.labDirectoryEntry.upsert({ where: { labId: l.labId }, create: { labId: l.labId, ...data }, update: data });
    }
    return { upserted: labs.length };
  }

  // ── doctor reads ────────────────────────────────────────────────────────────────
  async patientResults(tenantId: string, patientId: string) {
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId }, select: { id: true } });
    if (!patient) throw new NotFoundException("Patient not found");
    return this.prisma.labResultImport.findMany({
      where: { tenantId, patientId },
      orderBy: { receivedAt: "desc" },
      include: { values: { orderBy: { analyteName: "asc" } }, order: { select: { id: true, labOrderNumber: true, performingLabName: true } } },
      take: 100,
    });
  }

  /** Analytes this patient has numeric values for, with how many comparable series each has. */
  async analytes(tenantId: string, patientId: string) {
    const rows = await this.prisma.labResultValue.findMany({ where: { tenantId, patientId, withdrawn: false, valueNum: { not: null } }, select: { analyteKey: true, analyteName: true } });
    const m = new Map<string, { analyteKey: string; analyteName: string; count: number }>();
    for (const r of rows) {
      const e = m.get(r.analyteKey) ?? { analyteKey: r.analyteKey, analyteName: r.analyteName, count: 0 };
      e.count++;
      m.set(r.analyteKey, e);
    }
    return [...m.values()].sort((a, b) => a.analyteName.localeCompare(b.analyteName));
  }

  /** Trend for one analyte. Only values from active reports, only the newest version of each report, and only like with like (same unit and method). */
  async trend(tenantId: string, patientId: string, analyteKey: string) {
    const rows = await this.prisma.labResultValue.findMany({ where: { tenantId, patientId, analyteKey, withdrawn: false }, include: { import: { select: { reportId: true, reportVersion: true, status: true } } } });
    const newest = new Map<string, number>();
    const all = await this.prisma.labResultImport.findMany({ where: { tenantId, patientId, status: LabResultImportStatus.ACTIVE }, select: { reportId: true, reportVersion: true } });
    for (const i of all) newest.set(i.reportId, Math.max(newest.get(i.reportId) ?? 0, i.reportVersion));
    const live = rows.filter((r) => r.import.status === LabResultImportStatus.ACTIVE && newest.get(r.import.reportId) === r.import.reportVersion);
    return buildTrend(
      live.map((r) => ({
        analyteKey: r.analyteKey, analyteName: r.analyteName, valueNum: r.valueNum === null ? null : Number(r.valueNum), valueText: r.valueText, unit: r.unit, method: r.method, collectedAt: r.collectedAt, releasedAt: r.releasedAt,
        flag: r.flag, refLow: r.refLow === null ? null : Number(r.refLow), refHigh: r.refHigh === null ? null : Number(r.refHigh), performingLabId: r.performingLabId, reportId: r.import.reportId,
      })),
    );
  }

  // ── critical acknowledgement ────────────────────────────────────────────────────
  async listCritical(tenantId: string, user: JwtUser, status?: "OPEN" | "ACKNOWLEDGED") {
    const rows = await this.prisma.labCriticalAlert.findMany({ where: { tenantId, ...(status ? { status } : {}) }, orderBy: [{ status: "asc" }, { escalatedAt: "desc" }], take: 200 });
    const orderIds = rows.map((r) => r.clinicalOrderId).filter((x): x is string => Boolean(x));
    const orders = await this.prisma.clinicalOrder.findMany({ where: { tenantId, id: { in: orderIds } }, select: { id: true, createdByUserId: true, patient: { select: { id: true, firstNameEn: true, lastNameEn: true } }, items: { select: { nameEn: true } } } });
    const byId = new Map(orders.map((o) => [o.id, o]));
    return rows.map((r) => {
      const o = r.clinicalOrderId ? byId.get(r.clinicalOrderId) : undefined;
      return { ...r, patient: o?.patient ?? null, tests: o?.items.map((i) => i.nameEn) ?? [], mine: o?.createdByUserId === user.userId };
    });
  }

  /** The doctor records that they have seen the critical result. Idempotent: the first acknowledgement stands. */
  async acknowledgeCritical(tenantId: string, user: JwtUser, id: string, note?: string) {
    const alert = await this.prisma.labCriticalAlert.findFirst({ where: { id, tenantId } });
    if (!alert) throw new NotFoundException("Critical alert not found");
    if (alert.status === LabCriticalAckStatus.ACKNOWLEDGED) return { acknowledged: true, alreadyAcknowledged: true, acknowledgedAt: alert.acknowledgedAt };
    const text = note?.trim();
    if (text && text.length > 500) throw new BadRequestException({ message: "The note is limited to 500 characters", errorCode: "LAB_ACK_NOTE_LENGTH" });
    const now = new Date();
    // contracts 1.18.0: the acknowledgement and the LabCriticalAcknowledged event are one transaction, so the lab is told exactly once per acknowledgement (ids, who, when, channel; never values or the note)
    const res = await this.prisma.$transaction(async (tx) => {
      const r = await tx.labCriticalAlert.updateMany({ where: { id, tenantId, status: LabCriticalAckStatus.OPEN }, data: { status: LabCriticalAckStatus.ACKNOWLEDGED, acknowledgedAt: now, acknowledgedByUserId: user.userId, acknowledgementNote: text || null } });
      if (r.count === 1 && alert.clinicId) {
        await this.outbox.enqueueEvent({ tenantId, type: OUTBOX_EVENT.LAB_CRITICAL_ACKNOWLEDGED, aggregateType: "CriticalAlert", aggregateId: alert.alertId, payload: { alertId: alert.alertId, orderId: alert.orderId ?? null, labOrderId: alert.clinicalOrderId ?? null, clinicId: alert.clinicId, acknowledgedBy: { id: user.userId, role: "DOCTOR" }, acknowledgedAt: now.toISOString(), channel: "CLINIC_UI" } }, tx);
      }
      return r;
    });
    if (res.count === 0) return { acknowledged: true, alreadyAcknowledged: true, acknowledgedAt: alert.acknowledgedAt };
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: alert.clinicId, action: "LAB_CRITICAL_ACKNOWLEDGED", resource: "LabCriticalAlert", resourceId: alert.id, metadata: { alertId: alert.alertId, orderId: alert.clinicalOrderId, level: alert.level } });
    return { acknowledged: true, alreadyAcknowledged: false, acknowledgedAt: now };
  }

  // ── review (Depth Master 06.07) ───────────────────────────────────────────────────
  /**
   * The ordering doctor records that they reviewed a received report version. Idempotent: the first review stands (a message or a notification
   * never counts, only this). Only an ACTIVE version can be reviewed, so an amended result needs a new review. With `clinic.continuity_events` ON
   * the Platform continuity queue is told once per (order, version): ids, a closed outcome and times only, never values or free text.
   */
  async markReviewed(tenantId: string, user: JwtUser, importId: string, outcome?: string) {
    const outcomeCode: ResultReviewOutcome = outcome === undefined ? "NO_ACTION" : isResultReviewOutcome(outcome) ? outcome : (() => { throw new BadRequestException({ message: "Unknown review outcome", errorCode: "LAB_REVIEW_OUTCOME" }); })();
    const imp = await this.prisma.labResultImport.findFirst({ where: { id: importId, tenantId }, include: { order: { select: { id: true, clinicId: true, patient: { select: { isSample: true } } } } } });
    if (!imp) throw new NotFoundException("Result not found");
    if (imp.status !== LabResultImportStatus.ACTIVE) throw new ConflictException({ message: "Only the current version of a report can be reviewed", errorCode: "LAB_REVIEW_NOT_CURRENT" });
    if (imp.acknowledgedAt) return { reviewed: true, alreadyReviewed: true, reviewedAt: imp.acknowledgedAt };
    const now = new Date();
    const send = !imp.order.patient.isSample && (await this.flags?.isEnabled(tenantId, CONTINUITY_EVENTS_FLAG)) === true;
    const claimed = await this.prisma.$transaction(async (tx) => {
      const r = await tx.labResultImport.updateMany({ where: { id: imp.id, tenantId, acknowledgedAt: null, status: LabResultImportStatus.ACTIVE }, data: { acknowledgedAt: now, acknowledgedByUserId: user.userId } });
      if (r.count === 1 && send) {
        await this.outbox.enqueueEvent({ tenantId, type: OUTBOX_EVENT.RESULT_REVIEWED, aggregateType: "Referral", aggregateId: `lab:${imp.order.id}:v${imp.reportVersion}`, payload: resultReviewedData({ orderId: imp.order.id, version: imp.reportVersion, clinicId: imp.order.clinicId, reviewedAt: now, reviewerId: user.userId, outcomeCode }) }, tx);
      }
      return r.count === 1;
    });
    if (!claimed) return { reviewed: true, alreadyReviewed: true, reviewedAt: imp.acknowledgedAt };
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: imp.order.clinicId, action: "LAB_RESULT_REVIEWED", resource: "LabResultImport", resourceId: imp.id, metadata: { orderId: imp.order.id, version: imp.reportVersion, outcomeCode, sentToPlatform: send } });
    return { reviewed: true, alreadyReviewed: false, reviewedAt: now };
  }

  // ── follow-up ───────────────────────────────────────────────────────────────────
  /** Link an appointment the doctor booked (through the normal appointment API) to a received report as its follow-up. */
  async linkFollowUp(tenantId: string, user: JwtUser, importId: string, appointmentId: string) {
    const imp = await this.prisma.labResultImport.findFirst({ where: { id: importId, tenantId } });
    if (!imp) throw new NotFoundException("Result not found");
    if (imp.status === LabResultImportStatus.WITHDRAWN) throw new ConflictException({ message: "This report was withdrawn by the laboratory", errorCode: "LAB_REPORT_WITHDRAWN" });
    const appt = await this.prisma.appointment.findFirst({ where: { id: appointmentId, tenantId }, select: { id: true, patientId: true, clinicId: true } });
    if (!appt || appt.patientId !== imp.patientId) throw new ForbiddenException({ message: "The appointment must belong to the same patient", errorCode: "LAB_FOLLOWUP_PATIENT_MISMATCH" });
    await this.prisma.labResultImport.update({ where: { id: imp.id }, data: { followUpAppointmentId: appt.id, acknowledgedAt: imp.acknowledgedAt ?? new Date(), acknowledgedByUserId: imp.acknowledgedByUserId ?? user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: appt.clinicId, action: "LAB_RESULT_FOLLOWUP_LINKED", resource: "LabResultImport", resourceId: imp.id, metadata: { appointmentId: appt.id, orderId: imp.orderId } });
    return { linked: true, appointmentId: appt.id };
  }
}
