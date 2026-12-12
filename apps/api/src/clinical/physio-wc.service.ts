import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pdfDocument } from "@kiorly/engines";
import { Prisma, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { activePacksFor, FeatureFlagsService, requireFeature, specialtyTemplateFlagKey } from "../feature-flags/feature-flags-public";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { PrismaService } from "../prisma/prisma.service";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../storage/upload-blob.storage.contract";
import { readClinicalMedia, storeClinicalMedia, type StoredMedia } from "./clinical-media";
import { clearedInstrumentCodes, InstrumentNotLicensedError } from "./instruments/instrument-licences";
import { improvement, InstrumentError, instrumentByCode, instrumentsFor, instrumentUsable, instrumentView, scoreInstrument, type Answers } from "./instruments/instruments";
import { PHYSIO_ENTITLEMENT, PHYSIO_TEMPLATE_FLAG_CODE, type Exercise } from "./physio-pack";
import { emitVerticalEvent, VERTICAL_EVENT } from "../common/vertical-events";

export const PHYSIO_FLAGS = { outcomes: "clinic.physio_outcomes", hepApp: "clinic.physio_hep_app", groups: "clinic.group_sessions", insurance: "clinic.physio_insurance" } as const;
export const BODY_REGIONS = ["HEAD", "NECK", "SHOULDER", "UPPER_ARM", "ELBOW", "FOREARM", "WRIST_HAND", "UPPER_BACK", "LOWER_BACK", "CHEST", "ABDOMEN", "HIP", "BUTTOCK", "THIGH", "KNEE", "LOWER_LEG", "ANKLE_FOOT"] as const;
export const BODY_MARK_KINDS = ["PAIN", "RADIATING", "NUMBNESS", "STIFFNESS"] as const;
const INVITE_TTL_DAYS = 7;
const hash = (raw: string) => createHash("sha256").update(raw, "utf8").digest("hex");
const day = (d: Date) => d.toISOString().slice(0, 10);
const t = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

export type BodyMark = { region: string; side: "LEFT" | "RIGHT" | "CENTRE"; view: "FRONT" | "BACK"; kind: string; intensity: number };

/** T04 — validate a body chart (pain map); stored with the assessment. Keyboard-entered list in the UI, never colour-only. */
export function validateBodyChart(marks: unknown): BodyMark[] {
  if (!Array.isArray(marks)) throw new BadRequestException("bodyChart must be a list");
  if (marks.length > 40) throw new BadRequestException("at most 40 marks");
  return marks.map((m) => {
    if (!(BODY_REGIONS as readonly string[]).includes(m?.region)) throw new BadRequestException(`region must be one of ${BODY_REGIONS.join(", ")}`);
    if (!["LEFT", "RIGHT", "CENTRE"].includes(m.side)) throw new BadRequestException("side must be LEFT, RIGHT or CENTRE");
    if (!["FRONT", "BACK"].includes(m.view)) throw new BadRequestException("view must be FRONT or BACK");
    if (!(BODY_MARK_KINDS as readonly string[]).includes(m.kind)) throw new BadRequestException(`kind must be one of ${BODY_MARK_KINDS.join(", ")}`);
    if (!Number.isInteger(m.intensity) || m.intensity < 0 || m.intensity > 10) throw new BadRequestException("intensity must be 0-10");
    return { region: m.region, side: m.side, view: m.view, kind: m.kind, intensity: m.intensity };
  });
}

/** T03 — adherence over the last `days` days: per exercise, the share of days ticked (times per day counted as one tick per day). */
export function adherenceSummary(exercises: { ref: string; nameEn: string; nameAr: string }[], logs: { exerciseRef: string; doneOn: Date }[], today: Date, days = 14) {
  const from = new Date(today.getTime() - (days - 1) * 86_400_000);
  const inWindow = logs.filter((l) => day(l.doneOn) >= day(from) && day(l.doneOn) <= day(today));
  const per = exercises.map((e) => {
    const done = new Set(inWindow.filter((l) => l.exerciseRef === e.ref).map((l) => day(l.doneOn)));
    return { ref: e.ref, nameEn: e.nameEn, nameAr: e.nameAr, daysDone: done.size, pct: Math.round((done.size / days) * 100), lastDone: [...done].sort().at(-1) ?? null };
  });
  const overall = per.length ? Math.round(per.reduce((s, x) => s + x.pct, 0) / per.length) : 0;
  return { windowDays: days, from: day(from), to: day(today), overallPct: overall, exercises: per };
}

/**
 * Wave 2 world-class Physiotherapy rows (contracts 1.56.0). Physiotherapy stays a Clinic pack (founder, 4 Dec 2026) with its own web workspace (T01).
 * Scope: only organisations that explicitly enabled pack_physio (activePacksFor) — a general clinic, even on a plan that includes the pack, sees no change.
 *  T01 workspace context and episode views; T02 outcome measures (shared instrument registry, licence gate, patient self-completion by one-use link);
 *  T03 exercise library with media and an adherence log from the programme page; T04 body chart; T05 group classes with capacity and waitlist;
 *  T06 discharge letter (structured, printable; Arabic server PDF with the bundled font); T07 sessions authorised by an insurer per episode.
 */
@Injectable()
export class PhysioWcService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxEventService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly storage: UploadBlobStorage,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  // ---------------------------------------------------------------- scope
  private async assertPack(tenantId: string) {
    const packs = await activePacksFor(this.prisma, tenantId);
    if (!packs.includes(PHYSIO_ENTITLEMENT)) throw new ForbiddenException({ code: "PHYSIO_PACK_REQUIRED", message: "The physiotherapy workspace is for organisations that enabled the physiotherapy pack" });
  }
  private async gate(tenantId: string, key: (typeof PHYSIO_FLAGS)[keyof typeof PHYSIO_FLAGS]) {
    // FC-WC (contracts 1.62.0): group sessions (T05) reach every clinic; the other physiotherapy rows stay with the pack
    if (key !== PHYSIO_FLAGS.groups) await this.assertPack(tenantId);
    if (this.flags) await requireFeature(this.flags, tenantId, key);
  }
  private clinical(u: JwtUser) {
    if (u.isTenantOwner || hasAnyRole(u, [UserRole.PHYSICIAN, UserRole.NURSE, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.CLINIC_ASSISTANT])) return;
    throw new ForbiddenException({ code: "CLINICAL_ROLE_REQUIRED", message: "Only clinical staff can write physiotherapy records" });
  }
  private async plan(tenantId: string, id: string) {
    const p = await this.prisma.physioTreatmentPlan.findFirst({ where: { id, tenantId } });
    if (!p) throw new NotFoundException("Plan not found");
    return p;
  }

  /** T01 — what the web workspace may show for this organisation (the nav entry is hidden unless `enabled`). */
  async workspace(tenantId: string) {
    const packs = await activePacksFor(this.prisma, tenantId);
    const enabled = packs.includes(PHYSIO_ENTITLEMENT);
    const ev = async (k: string) => (enabled && this.flags ? (await this.flags.evaluate(tenantId, k)).effective : false);
    const templateKey = specialtyTemplateFlagKey(PHYSIO_TEMPLATE_FLAG_CODE);
    return {
      enabled,
      /** Launch-locked built-in physio template (gate GPR2, board sign-off: NEEDS_HUMAN). New episodes are refused while it is not live. */
      templateLive: enabled && this.flags ? await this.flags.isSpecialtyTemplateVisible(tenantId, templateKey) : false,
      features: { outcomes: await ev(PHYSIO_FLAGS.outcomes), hepApp: await ev(PHYSIO_FLAGS.hepApp), groups: await ev(PHYSIO_FLAGS.groups), insurance: await ev(PHYSIO_FLAGS.insurance) },
    };
  }

  /** T01 — a patient's episodes: referrals, assessments (with body chart), plans with sessions used and remaining, authorisation, latest outcome scores. */
  async episodes(tenantId: string, patientId: string) {
    await this.assertPack(tenantId);
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId }, select: { id: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true } });
    if (!patient) throw new NotFoundException("Patient not found");
    const [referrals, assessments, plans, scores] = await Promise.all([
      this.prisma.physioReferral.findMany({ where: { tenantId, patientId }, orderBy: { createdAt: "desc" } }),
      this.prisma.physioAssessment.findMany({ where: { tenantId, patientId }, orderBy: { createdAt: "desc" } }),
      this.prisma.physioTreatmentPlan.findMany({ where: { tenantId, patientId }, orderBy: { createdAt: "desc" } }),
      this.prisma.physioOutcomeScore.findMany({ where: { tenantId, patientId }, orderBy: { scoredAt: "asc" } }),
    ]);
    const auths = await this.prisma.physioAuthorisation.findMany({ where: { tenantId, planId: { in: plans.map((p) => p.id) }, status: "ACTIVE" } });
    return {
      patient,
      referrals,
      assessments: assessments.map((a) => ({ ...a, bodyChart: a.bodyChartJson })),
      plans: plans.map((p) => ({ ...p, sessionsRemaining: Math.max(0, p.sessionCount - p.sessionsCompleted), authorisation: authStatus(auths.filter((a) => a.planId === p.id), p.sessionsCompleted) })),
      outcomes: outcomeSummary(scores),
    };
  }

  /** T01 — one episode with progress notes, outcome points, programme and adherence. */
  async episode(tenantId: string, planId: string) {
    await this.assertPack(tenantId);
    const plan = await this.plan(tenantId, planId);
    const [notes, points, scores, auths, logs, referral, assessment] = await Promise.all([
      this.prisma.physioProgressNote.findMany({ where: { tenantId, planId }, orderBy: { sessionNo: "asc" } }),
      this.prisma.physioOutcomeMeasure.findMany({ where: { tenantId, patientId: plan.patientId }, orderBy: { measuredAt: "asc" } }),
      this.prisma.physioOutcomeScore.findMany({ where: { tenantId, patientId: plan.patientId }, orderBy: { scoredAt: "asc" } }),
      this.prisma.physioAuthorisation.findMany({ where: { tenantId, planId }, orderBy: { createdAt: "asc" } }),
      this.prisma.hepAdherenceLog.findMany({ where: { tenantId, planId } }),
      plan.referralId ? this.prisma.physioReferral.findFirst({ where: { id: plan.referralId, tenantId } }) : null,
      plan.assessmentId ? this.prisma.physioAssessment.findFirst({ where: { id: plan.assessmentId, tenantId } }) : null,
    ]);
    const programme = programmeOf(plan.homeProgramme);
    return {
      plan: { ...plan, sessionsRemaining: Math.max(0, plan.sessionCount - plan.sessionsCompleted) },
      referral,
      assessment: assessment ? { ...assessment, bodyChart: assessment.bodyChartJson } : null,
      notes,
      points: points.map((x) => ({ kind: x.kind, label: x.label, side: x.side, value: Number(x.value), unit: x.unit, at: x.measuredAt.toISOString() })),
      outcomes: outcomeSummary(scores),
      authorisations: auths,
      authorisation: authStatus(auths.filter((a) => a.status === "ACTIVE"), plan.sessionsCompleted),
      adherence: adherenceSummary(programme, logs, new Date()),
    };
  }

  // ---------------------------------------------------------------- T04 body chart
  async setBodyChart(tenantId: string, user: JwtUser, assessmentId: string, marks: unknown) {
    await this.assertPack(tenantId);
    this.clinical(user);
    const a = await this.prisma.physioAssessment.findFirst({ where: { id: assessmentId, tenantId } });
    if (!a) throw new NotFoundException("Assessment not found");
    const chart = validateBodyChart(marks);
    const row = await this.prisma.physioAssessment.update({ where: { id: a.id }, data: { bodyChartJson: chart as unknown as Prisma.InputJsonValue } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "physio.body_chart.saved", resource: "PhysioAssessment", resourceId: a.id, metadata: { marks: chart.length } });
    return { id: row.id, bodyChart: row.bodyChartJson };
  }

  // ---------------------------------------------------------------- T02 outcome measures
  async instruments(tenantId: string) {
    await this.gate(tenantId, PHYSIO_FLAGS.outcomes);
    const cleared = await clearedInstrumentCodes(this.prisma);
    return { items: instrumentsFor("PHYSIO").map((i) => instrumentView(i, instrumentUsable(i, cleared))) };
  }

  private async usableInstrument(code: string, selfCompletion = false) {
    const inst = instrumentByCode(code);
    if (!inst || !inst.product.includes("PHYSIO")) throw new BadRequestException({ code: "UNKNOWN_INSTRUMENT", message: "Unknown physiotherapy instrument" });
    if (selfCompletion && !inst.selfCompletable) throw new BadRequestException({ code: "NOT_SELF_COMPLETABLE", message: "This measure is completed by the clinician" });
    if (!instrumentUsable(inst, await clearedInstrumentCodes(this.prisma))) throw new InstrumentNotLicensedError(inst);
    return inst;
  }

  private async saveScore(tenantId: string, b: { patientId: string; planId?: string | null; instrument: string; answers: Answers; completedBy: "PATIENT" | "CLINICIAN"; completedById?: string | null; inviteId?: string | null }, tx: Prisma.TransactionClient) {
    const inst = instrumentByCode(b.instrument)!;
    let r;
    try {
      r = scoreInstrument(inst, b.answers);
    } catch (e) {
      if (e instanceof InstrumentError) throw new BadRequestException({ code: e.code, message: e.message });
      throw e;
    }
    const row = await tx.physioOutcomeScore.create({ data: { tenantId, patientId: b.patientId, planId: b.planId ?? null, instrument: inst.code, instrumentVersion: inst.version, answersJson: r.normalised as unknown as Prisma.InputJsonValue, score: new Prisma.Decimal(r.score), band: r.band, completedBy: b.completedBy, completedById: b.completedById ?? null, inviteId: b.inviteId ?? null } });
    await emitVerticalEvent({ prisma: this.prisma, flags: this.flags, outbox: this.outbox }, { tenantId, type: VERTICAL_EVENT.ASSESSMENT_SCORED, aggregateId: row.id, data: { recordId: row.id, instrumentRef: inst.code, instrumentVersion: inst.version, completedBy: b.completedBy, patientRef: b.patientId, scoredAt: row.scoredAt.toISOString() } }, tx);
    return { id: row.id, instrument: inst.code, score: r.score, band: r.band, bandLabel: r.bandLabel, scoredAt: row.scoredAt.toISOString(), completedBy: b.completedBy };
  }

  async recordScore(tenantId: string, user: JwtUser, b: { patientId: string; planId?: string; instrument: string; answers: Answers }) {
    await this.gate(tenantId, PHYSIO_FLAGS.outcomes);
    this.clinical(user);
    await this.usableInstrument(b.instrument);
    const p = await this.prisma.patient.findFirst({ where: { id: b.patientId, tenantId }, select: { id: true } });
    if (!p) throw new NotFoundException("Patient not found");
    if (b.planId) {
      const plan = await this.plan(tenantId, b.planId);
      if (plan.patientId !== b.patientId) throw new BadRequestException("The plan belongs to another patient");
    }
    const r = await this.prisma.$transaction((tx) => this.saveScore(tenantId, { ...b, completedBy: "CLINICIAN", completedById: user.userId }, tx));
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "physio.outcome.recorded", resource: "PhysioOutcomeScore", resourceId: r.id, metadata: { instrument: r.instrument } });
    return r;
  }

  /** T02 — a one-use self-completion link (7 days). The page shows the questions and clinic name only; no patient data. */
  async createInvite(tenantId: string, user: JwtUser, b: { patientId: string; planId?: string; instrument: string }) {
    await this.gate(tenantId, PHYSIO_FLAGS.outcomes);
    this.clinical(user);
    await this.usableInstrument(b.instrument, true);
    const p = await this.prisma.patient.findFirst({ where: { id: b.patientId, tenantId }, select: { id: true } });
    if (!p) throw new NotFoundException("Patient not found");
    const raw = randomBytes(24).toString("base64url");
    const inv = await this.prisma.physioOutcomeInvite.create({ data: { tenantId, patientId: b.patientId, planId: b.planId ?? null, instrument: b.instrument, tokenHash: hash(raw), expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000), createdById: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "physio.outcome.invite_created", resource: "PhysioOutcomeInvite", resourceId: inv.id, metadata: { instrument: b.instrument } });
    return { inviteId: inv.id, token: raw, path: `/outcome/${raw}`, expiresAt: inv.expiresAt.toISOString() };
  }

  private async liveInvite(raw: string) {
    const inv = await this.prisma.physioOutcomeInvite.findUnique({ where: { tokenHash: hash(String(raw ?? "")) } });
    if (!inv || inv.expiresAt.getTime() < Date.now()) throw new NotFoundException("Link expired or invalid");
    return inv;
  }

  async publicInvite(raw: string) {
    const inv = await this.liveInvite(raw);
    const inst = instrumentByCode(inv.instrument)!;
    const tenant = await this.prisma.tenant.findUnique({ where: { id: inv.tenantId }, select: { name: true, nameAr: true } });
    return { clinicNameEn: tenant?.name ?? null, clinicNameAr: tenant?.nameAr ?? null, completed: inv.completedAt != null, expiresAt: inv.expiresAt.toISOString(), instrument: instrumentView(inst, true) };
  }

  /** T02 — the patient submits once (exactly once under parallel submits: the invite row is claimed in the transaction). */
  async publicSubmit(raw: string, answers: Answers) {
    const inv = await this.liveInvite(raw);
    if (this.flags) await requireFeature(this.flags, inv.tenantId, PHYSIO_FLAGS.outcomes);
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.physioOutcomeInvite.updateMany({ where: { id: inv.id, completedAt: null }, data: { completedAt: new Date() } });
      if (!claimed.count) throw new ConflictException({ code: "ALREADY_COMPLETED", message: "This questionnaire was already completed" });
      const r = await this.saveScore(inv.tenantId, { patientId: inv.patientId, planId: inv.planId, instrument: inv.instrument, answers, completedBy: "PATIENT", inviteId: inv.id }, tx);
      return { ok: true, scoredAt: r.scoredAt };
    });
  }

  async outcomes(tenantId: string, patientId: string) {
    await this.gate(tenantId, PHYSIO_FLAGS.outcomes);
    const scores = await this.prisma.physioOutcomeScore.findMany({ where: { tenantId, patientId }, orderBy: { scoredAt: "asc" } });
    return outcomeSummary(scores);
  }

  // ---------------------------------------------------------------- T03 exercise library + adherence
  async library(tenantId: string, q: { region?: string; includeInactive?: boolean }) {
    await this.gate(tenantId, PHYSIO_FLAGS.hepApp);
    const rows = await this.prisma.exerciseLibraryItem.findMany({ where: { tenantId, ...(q.includeInactive ? {} : { active: true }), ...(q.region ? { bodyRegion: q.region } : {}) }, orderBy: [{ bodyRegion: "asc" }, { nameEn: "asc" }] });
    return { items: rows.map(libView) };
  }

  async saveLibraryItem(tenantId: string, user: JwtUser, id: string | null, b: { nameEn: string; nameAr: string; instructionsEn: string; instructionsAr: string; bodyRegion: string; defaultSets: number; defaultReps: number; defaultHoldSeconds?: number; active?: boolean }) {
    await this.gate(tenantId, PHYSIO_FLAGS.hepApp);
    this.clinical(user);
    const nameEn = t(b.nameEn, 120), nameAr = t(b.nameAr, 120), instructionsEn = t(b.instructionsEn, 2000), instructionsAr = t(b.instructionsAr, 2000);
    if (!nameEn || !nameAr || !instructionsEn || !instructionsAr) throw new BadRequestException("English and Arabic name and instructions are required");
    if (!(BODY_REGIONS as readonly string[]).includes(b.bodyRegion)) throw new BadRequestException(`bodyRegion must be one of ${BODY_REGIONS.join(", ")}`);
    for (const [k, v, max] of [["defaultSets", b.defaultSets, 20], ["defaultReps", b.defaultReps, 200]] as const) if (!Number.isInteger(v) || v < 1 || v > max) throw new BadRequestException(`${k} must be 1-${max}`);
    if (b.defaultHoldSeconds != null && (!Number.isInteger(b.defaultHoldSeconds) || b.defaultHoldSeconds < 1 || b.defaultHoldSeconds > 600)) throw new BadRequestException("defaultHoldSeconds must be 1-600");
    const data = { nameEn, nameAr, instructionsEn, instructionsAr, bodyRegion: b.bodyRegion, defaultSets: b.defaultSets, defaultReps: b.defaultReps, defaultHoldSeconds: b.defaultHoldSeconds ?? null, ...(b.active !== undefined ? { active: b.active } : {}) };
    if (id) {
      const n = await this.prisma.exerciseLibraryItem.updateMany({ where: { id, tenantId }, data });
      if (!n.count) throw new NotFoundException("Exercise not found");
      return libView(await this.prisma.exerciseLibraryItem.findUniqueOrThrow({ where: { id } }));
    }
    return libView(await this.prisma.exerciseLibraryItem.create({ data: { tenantId, createdById: user.userId, ...data } }));
  }

  async addLibraryMedia(tenantId: string, user: JwtUser, id: string, kind: "CLINICAL_PHOTO" | "CLINICAL_VIDEO", file: { buffer?: Buffer; size?: number } | undefined) {
    await this.gate(tenantId, PHYSIO_FLAGS.hepApp);
    this.clinical(user);
    const item = await this.prisma.exerciseLibraryItem.findFirst({ where: { id, tenantId } });
    if (!item) throw new NotFoundException("Exercise not found");
    const media = (item.mediaJson as StoredMedia[] | null) ?? [];
    if (media.length >= 3) throw new ConflictException({ code: "TOO_MANY_MEDIA", message: "At most 3 images or videos per exercise" });
    const stored = await storeClinicalMedia(this.storage, tenantId, kind, file);
    await this.prisma.exerciseLibraryItem.update({ where: { id }, data: { mediaJson: [...media, stored] as unknown as Prisma.InputJsonValue } });
    return libView(await this.prisma.exerciseLibraryItem.findUniqueOrThrow({ where: { id } }));
  }

  /** Staff view of a library or programme media file (own organisation only). */
  async media(tenantId: string, key: string) {
    await this.assertPack(tenantId);
    const owned = await this.prisma.exerciseLibraryItem.findFirst({ where: { tenantId, mediaJson: { array_contains: [{ key }] } }, select: { mediaJson: true } });
    const m = ((owned?.mediaJson as StoredMedia[] | null) ?? []).find((x) => x.key === key);
    if (!m) throw new NotFoundException("File not found");
    return { stream: await readClinicalMedia(this.storage, tenantId, key), contentType: m.contentType };
  }

  /** T03 — build the plan's home programme from library items (each gets a stable ref for adherence; media keys copied). Replaces the programme. */
  async programmeFromLibrary(tenantId: string, user: JwtUser, planId: string, items: { libraryItemId: string; sets?: number; reps?: number; holdSeconds?: number; timesPerDay?: number; notesEn?: string; notesAr?: string }[]) {
    await this.gate(tenantId, PHYSIO_FLAGS.hepApp);
    this.clinical(user);
    const plan = await this.plan(tenantId, planId);
    if (plan.status !== "ACTIVE") throw new ConflictException({ code: "PHYSIO_PLAN_CLOSED", message: "The plan is discharged" });
    if (!Array.isArray(items) || !items.length || items.length > 30) throw new BadRequestException("1 to 30 exercises");
    const lib = await this.prisma.exerciseLibraryItem.findMany({ where: { tenantId, id: { in: items.map((i) => i.libraryItemId) }, active: true } });
    const prev = programmeOf(plan.homeProgramme);
    const programme: Exercise[] = items.map((i) => {
      const l = lib.find((x) => x.id === i.libraryItemId);
      if (!l) throw new BadRequestException("Unknown or inactive library exercise");
      for (const [k, v, max] of [["sets", i.sets, 20], ["reps", i.reps, 200], ["holdSeconds", i.holdSeconds, 600], ["timesPerDay", i.timesPerDay, 6]] as const) if (v != null && (!Number.isInteger(v) || v < 1 || v > max)) throw new BadRequestException(`${k} must be 1-${max}`);
      // keep the ref of an exercise that stays in the programme so its adherence history continues
      const ref = prev.find((p) => p.libraryItemId === l.id)?.ref ?? randomUUID().slice(0, 12);
      return { ref, libraryItemId: l.id, nameEn: l.nameEn, nameAr: l.nameAr, instructionsEn: l.instructionsEn, instructionsAr: l.instructionsAr, sets: i.sets ?? l.defaultSets, reps: i.reps ?? l.defaultReps, ...(i.holdSeconds ?? l.defaultHoldSeconds ? { holdSeconds: i.holdSeconds ?? l.defaultHoldSeconds! } : {}), timesPerDay: i.timesPerDay ?? 1, notesEn: t(i.notesEn, 500) || undefined, notesAr: t(i.notesAr, 500) || undefined, media: ((l.mediaJson as StoredMedia[] | null) ?? []).map((m) => ({ key: m.key, contentType: m.contentType })) };
    });
    await this.prisma.physioTreatmentPlan.update({ where: { id: planId }, data: { homeProgramme: programme as unknown as Prisma.InputJsonValue } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: plan.clinicId, action: "physio.hep.updated", resource: "PhysioTreatmentPlan", resourceId: planId, metadata: { exercises: programme.length } });
    return { planId, programme };
  }

  private async liveHep(raw: string) {
    const link = await this.prisma.physioHepLink.findUnique({ where: { tokenHash: hash(String(raw ?? "")) }, include: { plan: true } });
    if (!link || link.expiresAt.getTime() < Date.now()) throw new NotFoundException("Link expired or invalid");
    return link;
  }

  /** T03 — the patient's programme page: today's exercises, what is ticked, the last 14 days. No patient name, phone, diagnosis or notes. */
  async publicToday(raw: string, today = new Date()) {
    const link = await this.liveHep(raw);
    const programme = programmeOf(link.plan.homeProgramme);
    const logs = await this.prisma.hepAdherenceLog.findMany({ where: { planId: link.planId, doneOn: { gte: new Date(day(new Date(today.getTime() - 13 * 86_400_000))) } } });
    const doneToday = new Set(logs.filter((l) => day(l.doneOn) === day(today)).map((l) => l.exerciseRef));
    const appOn = this.flags ? (await this.flags.evaluate(link.tenantId, PHYSIO_FLAGS.hepApp)).effective : false;
    return {
      date: day(today),
      adherenceEnabled: appOn,
      exercises: programme.map((e) => ({ ref: e.ref, nameEn: e.nameEn, nameAr: e.nameAr, instructionsEn: e.instructionsEn ?? e.notesEn ?? null, instructionsAr: e.instructionsAr ?? e.notesAr ?? null, sets: e.sets ?? null, reps: e.reps ?? null, holdSeconds: e.holdSeconds ?? null, timesPerDay: e.timesPerDay ?? 1, media: (e.media ?? []).map((m) => ({ key: m.key, contentType: m.contentType })), doneToday: doneToday.has(e.ref) })),
      last14: adherenceSummary(programme, logs, today),
      expiresAt: link.expiresAt.toISOString(),
    };
  }

  /** T03 — tick an exercise done for today (or yesterday); idempotent per exercise and day. */
  async publicMarkDone(raw: string, b: { ref: string; date?: string; setsDone?: number; painDuring?: number }, now = new Date()) {
    const link = await this.liveHep(raw);
    if (this.flags) await requireFeature(this.flags, link.tenantId, PHYSIO_FLAGS.hepApp);
    const programme = programmeOf(link.plan.homeProgramme);
    if (!programme.some((e) => e.ref === b.ref)) throw new BadRequestException("Unknown exercise");
    const d = b.date ?? day(now);
    if (d !== day(now) && d !== day(new Date(now.getTime() - 86_400_000))) throw new BadRequestException("Only today or yesterday can be ticked");
    if (b.painDuring != null && (!Number.isInteger(b.painDuring) || b.painDuring < 0 || b.painDuring > 10)) throw new BadRequestException("painDuring must be 0-10");
    if (b.setsDone != null && (!Number.isInteger(b.setsDone) || b.setsDone < 0 || b.setsDone > 50)) throw new BadRequestException("setsDone must be 0-50");
    const where = { planId_exerciseRef_doneOn: { planId: link.planId, exerciseRef: b.ref, doneOn: new Date(d) } };
    const update = { setsDone: b.setsDone ?? undefined, painDuring: b.painDuring ?? undefined };
    // a double tap sends two requests at once: the losing insert of the race becomes an update (Prisma upsert is not atomic)
    await this.prisma.hepAdherenceLog
      .upsert({ where, create: { tenantId: link.tenantId, planId: link.planId, exerciseRef: b.ref, doneOn: new Date(d), setsDone: b.setsDone ?? null, painDuring: b.painDuring ?? null }, update })
      .catch((e: unknown) => {
        if ((e as { code?: string })?.code === "P2002") return this.prisma.hepAdherenceLog.update({ where, data: update });
        throw e;
      });
    return { ok: true, date: d };
  }

  /** T03 — media on the patient's page: only keys that are part of that programme. */
  async publicMedia(raw: string, key: string) {
    const link = await this.liveHep(raw);
    const m = programmeOf(link.plan.homeProgramme).flatMap((e) => e.media ?? []).find((x) => x.key === key);
    if (!m) throw new NotFoundException("File not found");
    return { stream: await readClinicalMedia(this.storage, link.tenantId, key), contentType: m.contentType };
  }

  async adherence(tenantId: string, planId: string) {
    await this.gate(tenantId, PHYSIO_FLAGS.hepApp);
    const plan = await this.plan(tenantId, planId);
    const logs = await this.prisma.hepAdherenceLog.findMany({ where: { tenantId, planId } });
    return adherenceSummary(programmeOf(plan.homeProgramme), logs, new Date());
  }

  // ---------------------------------------------------------------- T05 group sessions
  async createGroup(tenantId: string, user: JwtUser, b: { clinicId: string; clinicianId: string; title: string; startsAt: string; endsAt: string; capacity: number; feeAmount?: string }) {
    await this.gate(tenantId, PHYSIO_FLAGS.groups);
    this.clinical(user);
    const title = t(b.title, 120);
    if (!title) throw new BadRequestException("title is required");
    const startsAt = new Date(b.startsAt), endsAt = new Date(b.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) throw new BadRequestException("startsAt and endsAt must be valid and in order");
    if (!Number.isInteger(b.capacity) || b.capacity < 2 || b.capacity > 40) throw new BadRequestException("capacity must be 2-40");
    const clinic = await this.prisma.clinic.findFirst({ where: { id: b.clinicId, tenantId }, select: { id: true } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const clinician = await this.prisma.user.findFirst({ where: { id: b.clinicianId, tenantId, deletedAt: null }, select: { id: true } });
    if (!clinician) throw new NotFoundException("Clinician not found");
    const clash = await this.prisma.groupSession.findFirst({ where: { tenantId, clinicianId: b.clinicianId, status: "SCHEDULED", startsAt: { lt: endsAt }, endsAt: { gt: startsAt } }, select: { id: true } });
    if (clash) throw new ConflictException({ code: "CLINICIAN_BUSY", message: "The clinician already runs a class at that time" });
    if (b.feeAmount != null && !/^\d{1,10}(\.\d{1,2})?$/.test(b.feeAmount)) throw new BadRequestException("feeAmount must be a decimal amount");
    const g = await this.prisma.groupSession.create({ data: { tenantId, clinicId: b.clinicId, clinicianId: b.clinicianId, title, startsAt, endsAt, capacity: b.capacity, feeAmount: b.feeAmount != null ? new Prisma.Decimal(b.feeAmount) : null, createdById: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: b.clinicId, action: "physio.group.created", resource: "GroupSession", resourceId: g.id, metadata: { capacity: b.capacity } });
    return this.group(tenantId, g.id);
  }

  async listGroups(tenantId: string, q: { from?: string; to?: string }) {
    await this.gate(tenantId, PHYSIO_FLAGS.groups);
    const from = q.from ? new Date(q.from) : new Date(Date.now() - 86_400_000);
    const to = q.to ? new Date(q.to) : new Date(Date.now() + 30 * 86_400_000);
    const rows = await this.prisma.groupSession.findMany({ where: { tenantId, startsAt: { gte: from, lt: to } }, orderBy: { startsAt: "asc" }, include: { seats: true } });
    return { items: rows.map(groupView) };
  }

  async group(tenantId: string, id: string) {
    const g = await this.prisma.groupSession.findFirst({ where: { id, tenantId }, include: { seats: { orderBy: { createdAt: "asc" } } } });
    if (!g) throw new NotFoundException("Class not found");
    return groupView(g);
  }

  /** Book a patient: a seat while capacity remains, otherwise the waitlist (in order). Exact under parallel bookings (class row locked). */
  async book(tenantId: string, user: JwtUser, groupId: string, patientId: string) {
    await this.gate(tenantId, PHYSIO_FLAGS.groups);
    const p = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!p) throw new NotFoundException("Patient not found");
    const status = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "GroupSession" WHERE id = ${groupId} FOR UPDATE`;
      const g = await tx.groupSession.findFirst({ where: { id: groupId, tenantId }, include: { seats: true } });
      if (!g) throw new NotFoundException("Class not found");
      if (g.status !== "SCHEDULED" || g.startsAt.getTime() < Date.now()) throw new ConflictException({ code: "CLASS_NOT_BOOKABLE", message: "This class is not open for booking" });
      const mine = g.seats.find((s) => s.patientId === patientId);
      if (mine && mine.status !== "CANCELLED") throw new ConflictException({ code: "ALREADY_BOOKED", message: `The patient is already ${mine.status.toLowerCase()}` });
      const booked = g.seats.filter((s) => s.status === "BOOKED" || s.status === "ATTENDED").length;
      const next = booked < g.capacity ? "BOOKED" : "WAITLISTED";
      const data = { status: next, waitlistedAt: next === "WAITLISTED" ? new Date() : null, promotedAt: null };
      if (mine) await tx.groupSessionSeat.update({ where: { id: mine.id }, data });
      else await tx.groupSessionSeat.create({ data: { tenantId, groupSessionId: groupId, patientId, ...data } });
      return next;
    });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: status === "BOOKED" ? "physio.group.booked" : "physio.group.waitlisted", resource: "GroupSession", resourceId: groupId });
    return { status, group: await this.group(tenantId, groupId) };
  }

  /** Cancel a seat; a freed seat goes to the first waitlisted patient. */
  async cancelSeat(tenantId: string, user: JwtUser, groupId: string, patientId: string) {
    await this.gate(tenantId, PHYSIO_FLAGS.groups);
    const promoted = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "GroupSession" WHERE id = ${groupId} FOR UPDATE`;
      const g = await tx.groupSession.findFirst({ where: { id: groupId, tenantId }, include: { seats: { orderBy: [{ waitlistedAt: "asc" }, { createdAt: "asc" }] } } });
      if (!g) throw new NotFoundException("Class not found");
      const seat = g.seats.find((s) => s.patientId === patientId && (s.status === "BOOKED" || s.status === "WAITLISTED"));
      if (!seat) throw new NotFoundException("No booking for this patient");
      await tx.groupSessionSeat.update({ where: { id: seat.id }, data: { status: "CANCELLED" } });
      if (seat.status !== "BOOKED") return null;
      const first = g.seats.find((s) => s.status === "WAITLISTED" && s.id !== seat.id);
      if (!first) return null;
      await tx.groupSessionSeat.update({ where: { id: first.id }, data: { status: "BOOKED", promotedAt: new Date() } });
      return first.patientId;
    });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "physio.group.cancelled", resource: "GroupSession", resourceId: groupId, metadata: { promoted: promoted != null } });
    return { promotedPatientId: promoted, group: await this.group(tenantId, groupId) };
  }

  async attendance(tenantId: string, user: JwtUser, groupId: string, marks: { patientId: string; attended: boolean }[]) {
    await this.gate(tenantId, PHYSIO_FLAGS.groups);
    this.clinical(user);
    const g = await this.prisma.groupSession.findFirst({ where: { id: groupId, tenantId }, include: { seats: true } });
    if (!g) throw new NotFoundException("Class not found");
    if (g.startsAt.getTime() > Date.now()) throw new ConflictException({ code: "CLASS_NOT_STARTED", message: "Attendance is taken once the class has started" });
    for (const m of marks) {
      const s = g.seats.find((x) => x.patientId === m.patientId && (x.status === "BOOKED" || x.status === "ATTENDED" || x.status === "NO_SHOW"));
      if (!s) throw new BadRequestException("Patient is not booked in this class");
      await this.prisma.groupSessionSeat.update({ where: { id: s.id }, data: { status: m.attended ? "ATTENDED" : "NO_SHOW" } });
    }
    await this.prisma.groupSession.update({ where: { id: groupId }, data: { status: "COMPLETED" } });
    return this.group(tenantId, groupId);
  }

  // ---------------------------------------------------------------- T07 authorised sessions
  async addAuthorisation(tenantId: string, user: JwtUser, planId: string, b: { payerName: string; authRef: string; authorisedSessions: number; validFrom?: string; validTo?: string }) {
    await this.gate(tenantId, PHYSIO_FLAGS.insurance);
    this.clinical(user);
    await this.plan(tenantId, planId);
    const payerName = t(b.payerName, 120), authRef = t(b.authRef, 80);
    if (!payerName || !authRef) throw new BadRequestException("payerName and authRef are required");
    if (!Number.isInteger(b.authorisedSessions) || b.authorisedSessions < 1 || b.authorisedSessions > 100) throw new BadRequestException("authorisedSessions must be 1-100");
    const a = await this.prisma.physioAuthorisation.create({ data: { tenantId, planId, payerName, authRef, authorisedSessions: b.authorisedSessions, validFrom: b.validFrom ? new Date(b.validFrom) : null, validTo: b.validTo ? new Date(b.validTo) : null, createdById: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "physio.authorisation.added", resource: "PhysioAuthorisation", resourceId: a.id, metadata: { authorisedSessions: a.authorisedSessions } });
    return a;
  }

  async revokeAuthorisation(tenantId: string, user: JwtUser, id: string) {
    await this.gate(tenantId, PHYSIO_FLAGS.insurance);
    const n = await this.prisma.physioAuthorisation.updateMany({ where: { id, tenantId, status: "ACTIVE" }, data: { status: "REVOKED" } });
    if (!n.count) throw new ConflictException({ code: "NOT_ACTIVE", message: "Authorisation is not active" });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "physio.authorisation.revoked", resource: "PhysioAuthorisation", resourceId: id });
    return { id, status: "REVOKED" };
  }

  /**
   * T07 — called before a session is recorded or booked against the plan: with an active authorisation, a session beyond the authorised number is refused
   * (409 AUTHORISED_SESSIONS_EXCEEDED, a warning the UI shows) unless the caller acknowledges it is self-pay. No authorisation (self-pay episode): no check.
   */
  async checkSessionCap(tenantId: string, planId: string, nextSessionNo: number, acknowledgeOverCap?: boolean) {
    const auths = await this.prisma.physioAuthorisation.findMany({ where: { tenantId, planId, status: "ACTIVE" } });
    const s = authStatus(auths, nextSessionNo - 1);
    if (!s) return null;
    const today = day(new Date());
    const expired = auths.every((a) => a.validTo && day(a.validTo) < today);
    if ((nextSessionNo > s.authorisedSessions || expired) && !acknowledgeOverCap) {
      throw new ConflictException({ code: "AUTHORISED_SESSIONS_EXCEEDED", message: expired ? "The insurer's authorisation has expired" : `Session ${nextSessionNo} is beyond the ${s.authorisedSessions} sessions the insurer authorised`, authorisedSessions: s.authorisedSessions, nextSessionNo, acknowledgeToContinue: "acknowledgeOverCap" });
    }
    return { ...s, overCap: nextSessionNo > s.authorisedSessions || expired, acknowledged: !!acknowledgeOverCap };
  }

  // ---------------------------------------------------------------- S21 referrer portal
  /**
   * S21 — a read-only link for the referring doctor: plan status, sessions, discharge date and, once discharged, the letter. The patient appears by initials
   * only; the hashed token expires after 60 days and can be revoked. Flag clinic.physio_referrer_portal.
   */
  async referrerLinkCreate(tenantId: string, user: JwtUser, referralId: string) {
    await this.assertPack(tenantId);
    if (this.flags) await requireFeature(this.flags, tenantId, "clinic.physio_referrer_portal");
    this.clinical(user);
    const r = await this.prisma.physioReferral.findFirst({ where: { id: referralId, tenantId } });
    if (!r) throw new NotFoundException("Referral not found");
    const raw = randomBytes(24).toString("base64url");
    const link = await this.prisma.referrerLink.create({ data: { tenantId, referralId, tokenHash: hash(raw), expiresAt: new Date(Date.now() + 60 * 86_400_000), createdById: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "physio.referrer_link.created", resource: "ReferrerLink", resourceId: link.id });
    return { linkId: link.id, path: `/referrer/${raw}`, expiresAt: link.expiresAt.toISOString() };
  }

  async referrerLinkRevoke(tenantId: string, user: JwtUser, linkId: string) {
    await this.assertPack(tenantId);
    const n = await this.prisma.referrerLink.updateMany({ where: { id: linkId, tenantId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!n.count) throw new NotFoundException("Link not found");
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "physio.referrer_link.revoked", resource: "ReferrerLink", resourceId: linkId });
    return { linkId, revoked: true };
  }

  async referrerView(raw: string) {
    const link = await this.prisma.referrerLink.findUnique({ where: { tokenHash: hash(String(raw ?? "")) } });
    if (!link || link.revokedAt || link.expiresAt.getTime() < Date.now()) throw new NotFoundException("Link expired or invalid");
    if (this.flags) await requireFeature(this.flags, link.tenantId, "clinic.physio_referrer_portal");
    const r = await this.prisma.physioReferral.findFirstOrThrow({ where: { id: link.referralId } });
    const patient = await this.prisma.patient.findFirst({ where: { id: r.patientId }, select: { firstNameEn: true, lastNameEn: true } });
    const initials = patient ? `${patient.firstNameEn?.[0] ?? ""}${patient.lastNameEn?.[0] ?? ""}`.toUpperCase() : "";
    const plans = await this.prisma.physioTreatmentPlan.findMany({ where: { tenantId: link.tenantId, referralId: r.id }, orderBy: { createdAt: "asc" } });
    const clinic = await this.prisma.clinic.findFirst({ where: { tenantId: link.tenantId }, orderBy: { createdAt: "asc" }, select: { nameEn: true, nameAr: true } });
    const out = [];
    for (const p of plans) {
      const letter = p.status === "DISCHARGED" ? await this.dischargeLetter(link.tenantId, p.id) : null;
      out.push({ status: p.status, sessions: { planned: p.sessionCount, completed: p.sessionsCompleted }, startedAt: p.createdAt.toISOString(), dischargedAt: p.dischargedAt?.toISOString() ?? null, letter: letter ? { ...letter, patient: { initials } } : null });
    }
    await this.audit.recordEvent({ tenantId: link.tenantId, actorId: null, clinicId: null, action: "physio.referrer_link.read", resource: "ReferrerLink", resourceId: link.id });
    return { clinic, referringDoctorName: r.referringDoctorName, patientInitials: initials, referredAt: r.createdAt.toISOString(), plans: out };
  }

  // ---------------------------------------------------------------- T06 discharge letter
  async dischargeLetter(tenantId: string, planId: string) {
    await this.assertPack(tenantId);
    const plan = await this.plan(tenantId, planId);
    if (plan.status !== "DISCHARGED") throw new ConflictException({ code: "PHYSIO_PLAN_NOT_DISCHARGED", message: "Discharge the plan first" });
    const [patient, referral, clinician, clinic, scores, points] = await Promise.all([
      this.prisma.patient.findFirst({ where: { id: plan.patientId, tenantId }, select: { firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true } }),
      plan.referralId ? this.prisma.physioReferral.findFirst({ where: { id: plan.referralId, tenantId } }) : null,
      this.prisma.user.findFirst({ where: { id: plan.clinicianId }, select: { displayName: true } }),
      plan.clinicId ? this.prisma.clinic.findFirst({ where: { id: plan.clinicId, tenantId }, select: { nameEn: true, nameAr: true } }) : this.prisma.clinic.findFirst({ where: { tenantId }, select: { nameEn: true, nameAr: true }, orderBy: { createdAt: "asc" } }),
      this.prisma.physioOutcomeScore.findMany({ where: { tenantId, patientId: plan.patientId, scoredAt: { lte: plan.dischargedAt ?? new Date() } }, orderBy: { scoredAt: "asc" } }),
      this.prisma.physioOutcomeMeasure.findMany({ where: { tenantId, patientId: plan.patientId, kind: "PAIN_NRS" }, orderBy: { measuredAt: "asc" } }),
    ]);
    const outcomes = outcomeSummary(scores).items;
    const pain = points.length ? { first: Number(points[0]!.value), last: Number(points.at(-1)!.value) } : null;
    return {
      planId,
      clinic,
      clinicianName: clinician?.displayName ?? null,
      patient: patient ? { nameEn: `${patient.firstNameEn ?? ""} ${patient.lastNameEn ?? ""}`.trim(), nameAr: `${patient.firstNameAr ?? ""} ${patient.lastNameAr ?? ""}`.trim() || null } : null,
      referrer: referral ? { name: referral.referringDoctorName, diagnosis: referral.diagnosis, source: referral.source } : null,
      startedAt: plan.createdAt.toISOString(),
      dischargedAt: plan.dischargedAt?.toISOString() ?? null,
      sessions: { planned: plan.sessionCount, completed: plan.sessionsCompleted },
      pain,
      outcomes,
      summary: plan.dischargeSummary,
      homeProgramme: programmeOf(plan.homeProgramme).map((e) => ({ nameEn: e.nameEn, nameAr: e.nameAr, sets: e.sets ?? null, reps: e.reps ?? null })),
    };
  }

  /** T06 — Arabic server PDF of the letter (bundled Noto Naskh Arabic, OFL). Latin text needs the licensed bilingual font (S17): refused with 422. */
  async dischargeLetterPdf(tenantId: string, planId: string) {
    const l = await this.dischargeLetter(tenantId, planId);
    const fontPath = join(process.cwd(), "assets/fonts/NotoNaskhArabic-Regular.ttf");
    if (!existsSync(fontPath)) throw new ConflictException({ code: "FONT_MISSING", message: "The PDF font is not installed" });
    const font = pdfDocument.parseTrueType(readFileSync(fontPath), "NotoNaskhArabic");
    const blocks: pdfDocument.Block[] = [
      { kind: "title", text: "خطاب الخروج من العلاج الطبيعي" },
      { kind: "fields", rows: [["العيادة", l.clinic?.nameAr || l.clinic?.nameEn || ""], ["المريض", l.patient?.nameAr || l.patient?.nameEn || ""], ["الجهة المُحيلة", l.referrer?.name ?? "إحالة مباشرة"], ["الجلسات", `${l.sessions.completed} من ${l.sessions.planned}`]] },
      ...(l.pain ? [{ kind: "paragraph" as const, text: `الألم من ${l.pain.first} إلى ${l.pain.last} على مقياس من 10` }] : []),
      ...(l.outcomes.length ? [{ kind: "table" as const, columns: ["المقياس", "البداية", "الأخير", "التحسن"], rows: l.outcomes.map((o) => [o.nameAr, String(o.baseline), String(o.latest), String(o.improvement)]) }] : []),
      { kind: "heading", text: "الملخص" },
      { kind: "paragraph", text: l.summary ?? "" },
    ];
    try {
      return pdfDocument.renderPdf({ direction: "rtl", title: "خطاب الخروج", blocks, createdAt: new Date().toISOString(), pageSize: "A4" }, font);
    } catch (e) {
      if ((e as { code?: string }).code === "FONT_MISSING_GLYPHS") throw new ConflictException({ code: "PDF_FONT_LATIN_MISSING", message: "The letter contains Latin text; the server PDF needs the licensed bilingual font (S17). Use the print view.", needsHuman: true, detail: String((e as Error).message).slice(0, 200) });
      throw e;
    }
  }
}

export function programmeOf(json: Prisma.JsonValue): (Exercise & { ref: string })[] {
  const list = Array.isArray(json) ? (json as unknown as Exercise[]) : [];
  return list.map((e, i) => ({ ...e, ref: e.ref ?? `legacy-${i}` }));
}

function libView(r: Prisma.ExerciseLibraryItemGetPayload<object>) {
  return { ...r, media: ((r.mediaJson as StoredMedia[] | null) ?? []).map((m) => ({ key: m.key, contentType: m.contentType, sizeBytes: m.sizeBytes })) };
}

function groupView(g: Prisma.GroupSessionGetPayload<{ include: { seats: true } }>) {
  const booked = g.seats.filter((s) => s.status === "BOOKED" || s.status === "ATTENDED");
  const waitlist = g.seats.filter((s) => s.status === "WAITLISTED").sort((a, b) => (a.waitlistedAt?.getTime() ?? 0) - (b.waitlistedAt?.getTime() ?? 0));
  return { id: g.id, title: g.title, clinicId: g.clinicId, clinicianId: g.clinicianId, startsAt: g.startsAt.toISOString(), endsAt: g.endsAt.toISOString(), capacity: g.capacity, feeAmount: g.feeAmount?.toFixed(2) ?? null, status: g.status, seatsTaken: booked.length, seatsLeft: Math.max(0, g.capacity - booked.length), seats: g.seats.map((s) => ({ patientId: s.patientId, status: s.status })), waitlist: waitlist.map((s, i) => ({ patientId: s.patientId, position: i + 1 })) };
}

function authStatus(auths: { authorisedSessions: number; payerName: string; authRef: string; validTo: Date | null }[], used: number) {
  if (!auths.length) return null;
  const authorisedSessions = Math.max(...auths.map((a) => a.authorisedSessions));
  const a = auths.find((x) => x.authorisedSessions === authorisedSessions)!;
  return { payerName: a.payerName, authRef: a.authRef, authorisedSessions, used, remaining: Math.max(0, authorisedSessions - used), validTo: a.validTo?.toISOString().slice(0, 10) ?? null };
}

function outcomeSummary(scores: { instrument: string; instrumentVersion: number; score: Prisma.Decimal; band: string; scoredAt: Date; completedBy: string }[]) {
  const by = new Map<string, typeof scores>();
  for (const s of scores) by.set(s.instrument, [...(by.get(s.instrument) ?? []), s]);
  return {
    items: [...by.entries()].map(([code, list]) => {
      const inst = instrumentByCode(code, list[0]!.instrumentVersion) ?? instrumentByCode(code)!;
      const baseline = Number(list[0]!.score), latest = Number(list.at(-1)!.score);
      return { instrument: code, nameEn: inst.name.en, nameAr: inst.name.ar, higherIsBetter: inst.higherIsBetter, baseline, latest, improvement: improvement(inst, baseline, latest), points: list.map((s) => ({ at: s.scoredAt.toISOString(), score: Number(s.score), band: s.band, completedBy: s.completedBy })) };
    }),
  };
}
