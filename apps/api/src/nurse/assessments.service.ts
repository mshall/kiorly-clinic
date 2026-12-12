import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { clearedInstrumentCodes, InstrumentNotLicensedError } from "../clinical/instruments/instrument-licences.contract";
import { InstrumentError, instrumentByCode, instrumentsFor, instrumentUsable, instrumentView, scoreInstrument, type Answers, type Trigger } from "../clinical/instruments/instruments.contract";
import { FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { PrismaService } from "../prisma/prisma.service";
import { ESCALATION_ACTIONS } from "./vitals";
import { assertClinicalWriter, trimText } from "./wc-nurse-scope";
import { emitVerticalEvent, VERTICAL_EVENT } from "../common/vertical-events";

export const ASSESSMENTS_FLAG = "nurse.assessments";

/**
 * N01 — standard nursing assessments with scores (falls, pressure injury, nutrition, pain, consciousness), from the shared instrument registry.
 * Flag `nurse.assessments` (orgScope NURSE: general clinics get FEATURE_DISABLED). Triggered prompts are part of scoring and never flagged (ADR-025):
 *  - their care tasks are added to the patient's open tasks once (no duplicate while one is open) and pre-fill the next visit checklist;
 *  - a CRITICAL prompt (GCS 8 or less, AVPU P/U) needs an escalation entry before the visit record can be signed (enforced in VisitRecordService.sign).
 * Emits AssessmentScored (ids, instrument and an opaque patient key; never answers or scores). Idempotent on clientRef (offline replays).
 */
@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxEventService,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  private async gate(tenantId: string) {
    if (this.flags) await requireFeature(this.flags, tenantId, ASSESSMENTS_FLAG);
  }

  async catalogue(tenantId: string) {
    await this.gate(tenantId);
    const cleared = await clearedInstrumentCodes(this.prisma);
    return { items: instrumentsFor("NURSE").map((i) => instrumentView(i, instrumentUsable(i, cleared))) };
  }

  async record(tenantId: string, user: JwtUser, b: { patientId: string; appointmentId?: string; instrument: string; answers: Answers; clientRef?: string }) {
    await this.gate(tenantId);
    assertClinicalWriter(user);
    const inst = instrumentByCode(b.instrument);
    if (!inst || !inst.product.includes("NURSE")) throw new BadRequestException({ code: "UNKNOWN_INSTRUMENT", message: "Unknown nursing instrument" });
    if (!instrumentUsable(inst, await clearedInstrumentCodes(this.prisma))) throw new InstrumentNotLicensedError(inst);
    if (b.clientRef) {
      const dup = await this.prisma.nursingAssessment.findUnique({ where: { clientRef: b.clientRef } });
      if (dup) {
        if (dup.tenantId !== tenantId || dup.assessedById !== user.userId) throw new ConflictException({ code: "CLIENT_REF_REUSED", message: "clientRef already used" });
        return { ...this.view(dup), replayed: true };
      }
    }
    const patient = await this.prisma.patient.findFirst({ where: { id: b.patientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException("Patient not found");
    if (b.appointmentId) {
      const a = await this.prisma.appointment.findFirst({ where: { id: b.appointmentId, tenantId }, select: { patientId: true } });
      if (!a) throw new NotFoundException("Visit not found");
      if (a.patientId !== b.patientId) throw new BadRequestException("The visit belongs to another patient");
      const rec = await this.prisma.visitRecord.findUnique({ where: { appointmentId: b.appointmentId }, select: { status: true } });
      if (rec?.status === "SIGNED") throw new ConflictException({ code: "VISIT_RECORD_LOCKED", message: "The visit record is signed; record the assessment without the visit or amend the record" });
    }
    let result;
    try {
      result = scoreInstrument(inst, b.answers);
    } catch (e) {
      if (e instanceof InstrumentError) throw new BadRequestException({ code: e.code, message: e.message });
      throw e;
    }
    const critical = result.triggers.some((t) => t.level === "CRITICAL");
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.nursingAssessment.create({
        data: {
          tenantId,
          patientId: b.patientId,
          appointmentId: b.appointmentId ?? null,
          instrument: inst.code,
          instrumentVersion: inst.version,
          answersJson: result.normalised as unknown as Prisma.InputJsonValue,
          score: new Prisma.Decimal(result.score),
          band: result.band,
          triggersJson: result.triggers as unknown as Prisma.InputJsonValue,
          critical,
          assessedById: user.userId,
          clientRef: b.clientRef ?? null,
        },
      });
      for (const task of result.triggers.flatMap((t) => t.tasks)) {
        const open = await tx.nursingCareTask.findFirst({ where: { tenantId, patientId: b.patientId, code: task.code, status: "OPEN" }, select: { id: true } });
        if (open) continue;
        await tx.nursingCareTask.create({ data: { tenantId, patientId: b.patientId, code: task.code, titleEn: task.title.en, titleAr: task.title.ar, frequencyEn: task.frequency?.en ?? null, frequencyAr: task.frequency?.ar ?? null, source: "ASSESSMENT", sourceId: created.id, createdById: user.userId } });
      }
      // contracts 1.64.0: sent to Kiorly only behind clinic.vertical_events (launch-locked, VE-WC)
      await emitVerticalEvent({ prisma: this.prisma, flags: this.flags, outbox: this.outbox }, { tenantId, type: VERTICAL_EVENT.ASSESSMENT_SCORED, aggregateId: created.id, data: { recordId: created.id, instrumentRef: inst.code, instrumentVersion: inst.version, completedBy: "CLINICIAN", patientRef: b.patientId, scoredAt: created.assessedAt.toISOString() } }, tx);
      return created;
    }).catch(async (e: unknown) => {
      if (b.clientRef && (e as { code?: string })?.code === "P2002") return this.prisma.nursingAssessment.findUniqueOrThrow({ where: { clientRef: b.clientRef } });
      throw e;
    });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: critical ? "assessment.critical_recorded" : "assessment.recorded", resource: "NursingAssessment", resourceId: row.id, metadata: { instrument: inst.code, band: result.band } });
    return { ...this.view(row), replayed: false };
  }

  /** Log the action taken after a CRITICAL prompt (same actions as critical vitals). Required before signing the visit. */
  async escalate(tenantId: string, user: JwtUser, id: string, b: { action: string; note?: string }) {
    await this.gate(tenantId);
    if (!(ESCALATION_ACTIONS as readonly string[]).includes(b.action)) throw new BadRequestException("action must be one of " + ESCALATION_ACTIONS.join(", "));
    const a = await this.prisma.nursingAssessment.findFirst({ where: { id, tenantId } });
    if (!a) throw new NotFoundException("Assessment not found");
    if (!a.critical) throw new BadRequestException("Only a critical assessment needs an escalation entry");
    const row = await this.prisma.nursingAssessment.update({ where: { id }, data: { escalationAction: b.action, escalationNote: trimText(b.note, 1000) || null, escalatedAt: new Date() } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "assessment.escalation_logged", resource: "NursingAssessment", resourceId: id, metadata: { action: b.action } });
    return this.view(row);
  }

  async list(tenantId: string, patientId: string, instrument?: string) {
    await this.gate(tenantId);
    const rows = await this.prisma.nursingAssessment.findMany({ where: { tenantId, patientId, ...(instrument ? { instrument } : {}) }, orderBy: { assessedAt: "asc" }, take: 300 });
    const byInstrument: Record<string, { at: string; score: number; band: string }[]> = {};
    for (const r of rows) (byInstrument[r.instrument] ??= []).push({ at: r.assessedAt.toISOString(), score: Number(r.score), band: r.band });
    return { items: rows.map((r) => this.view(r)).reverse(), trend: byInstrument };
  }

  async tasks(tenantId: string, patientId: string, status = "OPEN") {
    await this.gate(tenantId);
    const rows = await this.prisma.nursingCareTask.findMany({ where: { tenantId, patientId, status }, orderBy: { createdAt: "asc" } });
    return { items: rows.map((t) => ({ id: t.id, code: t.code, title: { en: t.titleEn, ar: t.titleAr }, frequency: t.frequencyEn ? { en: t.frequencyEn, ar: t.frequencyAr } : null, source: t.source, sourceId: t.sourceId, status: t.status, createdAt: t.createdAt.toISOString(), closedAt: t.closedAt?.toISOString() ?? null })) };
  }

  async closeTask(tenantId: string, user: JwtUser, id: string, status: "DONE" | "CANCELLED") {
    await this.gate(tenantId);
    assertClinicalWriter(user);
    const n = await this.prisma.nursingCareTask.updateMany({ where: { id, tenantId, status: "OPEN" }, data: { status, closedAt: new Date(), closedById: user.userId } });
    if (!n.count) throw new ConflictException({ code: "TASK_NOT_OPEN", message: "This task is not open" });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: `care_task.${status.toLowerCase()}`, resource: "NursingCareTask", resourceId: id });
    return { id, status };
  }

  private view(r: Prisma.NursingAssessmentGetPayload<object>) {
    const inst = instrumentByCode(r.instrument, r.instrumentVersion);
    const band = inst?.bands.find((b) => b.band === r.band);
    return {
      id: r.id,
      patientId: r.patientId,
      appointmentId: r.appointmentId,
      instrument: r.instrument,
      instrumentVersion: r.instrumentVersion,
      instrumentName: inst?.name ?? null,
      answers: r.answersJson,
      score: Number(r.score),
      band: r.band,
      bandLabel: band?.label ?? null,
      triggers: r.triggersJson as unknown as Trigger[],
      critical: r.critical,
      escalationAction: r.escalationAction,
      escalatedAt: r.escalatedAt?.toISOString() ?? null,
      assessedById: r.assessedById,
      assessedAt: r.assessedAt.toISOString(),
    };
  }
}
