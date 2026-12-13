import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, RegistrationSubmissionStatus } from "@prisma/client";
import { createHash } from "node:crypto";
import { stripNonDigits, toAsciiDigits } from "@kiorly/patient-identity";
import type { JwtUser } from "../auth/jwt-user";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { requireFeature } from "../feature-flags/require-feature";
import { PatientsService } from "../patients/patients.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AcceptSubmissionDto, RegistrationFieldsDto } from "./dto/registration.dto";
import { newQueueRef, REGISTRATION_CONSENT_NOTICE_VERSION, submissionRetentionDays } from "./identity-config";
import { IdentityEventsService } from "./identity-events.service";
import { emitMatchEvents } from "./identity-event-hooks";
import { IdentityMatchService } from "./identity-match.service";
import { OnboardingEventsService } from "./onboarding-events.service";
import { RegistrationInvitesService } from "./registration-invites.service";
import { REGISTRATION_LINK_UNAVAILABLE, RegistrationLinksService, type ResolvedRegistrationLink } from "./registration-links.service";

const SCRUBBED = { scrubbed: true } as const;

/** What the public page may ever learn: the queue code the patient quotes at reception, and a fixed status line. Identical for a new and an existing person. */
export interface PublicSubmissionReceipt { queueRef: string; status: "RECEIVED"; message: string; messageAr: string }
const receipt = (queueRef: string): PublicSubmissionReceipt => ({
  queueRef,
  status: "RECEIVED",
  message: "Thank you. Please tell reception this code. Staff will review your details before anything is saved to your file.",
  messageAr: "شكراً لك. من فضلك أخبر موظف الاستقبال بهذا الرمز. سيراجع الموظفون بياناتك قبل حفظ أي شيء في ملفك.",
});

/** The form fields as stored: trimmed, digits normalised, nothing else. */
export function sanitizeFields(f: RegistrationFieldsDto): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (k: string, v?: string) => { const t = v?.replace(/\s+/g, " ").trim(); if (t) out[k] = t; };
  put("nameAr", f.nameAr); put("nameEn", f.nameEn); put("locality", f.locality);
  put("phone", toAsciiDigits(f.phone ?? "").replace(/[^\d+]/g, ""));
  if (f.nationalId?.trim()) put("nationalId", stripNonDigits(toAsciiDigits(f.nationalId)));
  put("dob", f.dob); put("sex", f.sex); put("email", f.email?.toLowerCase());
  return out;
}

const digits = (v?: string | null) => stripNonDigits(toAsciiDigits(v ?? ""));
const fold = (v?: string | null) => (v ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** Did reception change what the patient typed? Compares only fields the patient actually gave. Names are compared case and space insensitively. */
export function submissionCorrected(f: Record<string, string>, p: { firstNameEn?: string; lastNameEn?: string; firstNameAr?: string; lastNameAr?: string; phone?: string; nationalId?: string; dob?: string; gender?: string }): boolean {
  const differs = (a: string, b: string) => a !== "" && a !== b;
  if (f.phone && differs(digits(f.phone).slice(-10), digits(p.phone).slice(-10))) return true;
  if (f.nationalId && differs(digits(f.nationalId), digits(p.nationalId))) return true;
  if (f.dob && differs(f.dob, (p.dob ?? "").slice(0, 10))) return true;
  if (f.sex && differs(f.sex === "female" ? "f" : "m", (p.gender ?? "").toLowerCase().slice(0, 1))) return true;
  if (f.nameEn && differs(fold(f.nameEn), fold(`${p.firstNameEn ?? ""} ${p.lastNameEn ?? ""}`))) return true;
  if (f.nameAr && differs(fold(f.nameAr), fold(`${p.firstNameAr ?? ""} ${p.lastNameAr ?? ""}`))) return true;
  return false;
}

@Injectable()
export class RegistrationSubmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: RegistrationLinksService,
    private readonly flags: FeatureFlagsService,
    private readonly events: IdentityEventsService,
    private readonly patients: PatientsService,
    private readonly match: IdentityMatchService,
    private readonly invites: RegistrationInvitesService,
    private readonly onboarding: OnboardingEventsService,
  ) {}

  // ---------------------------------------------------------------- public

  /** The one public write. Never reads a patient, so the answer cannot depend on whether the person is already registered. */
  async submit(link: ResolvedRegistrationLink, body: { fields: RegistrationFieldsDto; idempotencyKey: string; fillMs?: number }): Promise<PublicSubmissionReceipt> {
    await requireFeature(this.flags, link.tenantId, "patients.self_registration");
    const fields = sanitizeFields(body.fields);
    if (!fields.nameAr && !fields.nameEn) throw new BadRequestException({ code: "NAME_REQUIRED", message: "A name is required" });
    // Namespaced per link so a client key can never collide with, or probe, another clinic's submissions.
    const idempotencyKey = createHash("sha256").update(`${link.id}:${body.idempotencyKey}`).digest("hex");
    const prior = await this.prisma.registrationSubmission.findUnique({ where: { idempotencyKey }, select: { queueRef: true, linkId: true } });
    if (prior) return receipt(prior.queueRef);
    if (!(await this.links.claimSession(link))) throw new NotFoundException({ code: REGISTRATION_LINK_UNAVAILABLE, message: "This link is not available" });
    const now = new Date();
    try {
      const row = await this.prisma.registrationSubmission.create({
        data: {
          tenantId: link.tenantId,
          clinicId: link.clinicId,
          linkId: link.id,
          payload: fields as Prisma.InputJsonValue,
          consentNoticeVersion: REGISTRATION_CONSENT_NOTICE_VERSION,
          consentAcceptedAt: now,
          queueRef: await this.freshQueueRef(link.tenantId),
          idempotencyKey,
        },
        select: { id: true, queueRef: true },
      });
      await this.links.emitStarted(link, row.id);
      // Funnel: an invite link records its own COMPLETED; a QR link records one here. No chart exists yet (created=false until reception creates one).
      const viaInvite = await this.invites.markCompleted(link.id, row.id);
      if (!viaInvite) await this.onboarding.record({ tenantId: link.tenantId, clinicId: link.clinicId, channel: "QR", stage: "COMPLETED", durationMs: body.fillMs ?? null, created: false, origin: "STANDALONE", refId: row.id });
      return receipt(row.queueRef);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const again = await this.prisma.registrationSubmission.findUnique({ where: { idempotencyKey }, select: { queueRef: true } });
        if (again) return receipt(again.queueRef);
      }
      throw e;
    }
  }

  private async freshQueueRef(tenantId: string): Promise<string> {
    for (let i = 0; i < 8; i += 1) {
      const ref = newQueueRef();
      const taken = await this.prisma.registrationSubmission.findFirst({ where: { tenantId, queueRef: ref, status: RegistrationSubmissionStatus.PENDING_REVIEW }, select: { id: true } });
      if (!taken) return ref;
    }
    throw new ConflictException("Could not allocate a queue code");
  }

  // ----------------------------------------------------------------- staff

  /** Pending submissions past the retention window expire and their form data is deleted. */
  private async expireStale(tenantId: string): Promise<void> {
    const cutoff = new Date(Date.now() - submissionRetentionDays() * 86_400_000);
    await this.prisma.registrationSubmission.updateMany({
      where: { tenantId, status: RegistrationSubmissionStatus.PENDING_REVIEW, createdAt: { lt: cutoff } },
      data: { status: RegistrationSubmissionStatus.EXPIRED, payload: SCRUBBED as Prisma.InputJsonValue },
    });
  }

  private async scopeWhere(tenantId: string, user: JwtUser): Promise<Prisma.RegistrationSubmissionWhereInput | null> {
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scope === null) return {};
    return scope.length ? { clinicId: { in: scope } } : null;
  }

  async list(tenantId: string, user: JwtUser, q: { status?: RegistrationSubmissionStatus; clinicId?: string }) {
    await this.expireStale(tenantId);
    const scope = await this.scopeWhere(tenantId, user);
    if (scope === null) return { items: [], pendingCount: 0 };
    const where: Prisma.RegistrationSubmissionWhereInput = { tenantId, ...scope, ...(q.clinicId ? { clinicId: q.clinicId } : {}), status: q.status ?? RegistrationSubmissionStatus.PENDING_REVIEW };
    const [rows, pendingCount] = await Promise.all([
      this.prisma.registrationSubmission.findMany({ where, orderBy: { createdAt: "asc" }, take: 100, include: { clinic: { select: { nameEn: true, nameAr: true } } } }),
      this.prisma.registrationSubmission.count({ where: { tenantId, ...scope, status: RegistrationSubmissionStatus.PENDING_REVIEW } }),
    ]);
    return {
      pendingCount,
      items: rows.map((r) => ({
        id: r.id, clinicId: r.clinicId, clinicNameEn: r.clinic.nameEn, clinicNameAr: r.clinic.nameAr, status: r.status, queueRef: r.queueRef,
        fields: r.payload, consentNoticeVersion: r.consentNoticeVersion, consentAcceptedAt: r.consentAcceptedAt,
        createdPatientId: r.createdPatientId, matchedPatientId: r.matchedPatientId, reviewedAt: r.reviewedAt, createdAt: r.createdAt,
      })),
    };
  }

  private async load(tenantId: string, user: JwtUser, id: string) {
    const scope = await this.scopeWhere(tenantId, user);
    if (scope === null) throw new ForbiddenException("No branch in your scope");
    const row = await this.prisma.registrationSubmission.findFirst({ where: { id, tenantId, ...scope } });
    if (!row) throw new NotFoundException("Submission not found");
    return row;
  }

  /** Runs the matcher for the review screen. Matching happens ONLY here, on staff request, never on the public side. */
  async matchFor(tenantId: string, user: JwtUser, id: string) {
    const row = await this.load(tenantId, user, id);
    if (row.status !== RegistrationSubmissionStatus.PENDING_REVIEW) throw new BadRequestException({ code: "SUBMISSION_NOT_PENDING", message: "Already reviewed" });
    const f = row.payload as Record<string, string>;
    return this.match.search(tenantId, user, { nationalId: f.nationalId, phone: f.phone, nameAr: f.nameAr, nameEn: f.nameEn, dob: f.dob, sex: f.sex as "male" | "female" | undefined });
  }

  /** accept: staff either create a NEW patient (existing create path with all its checks) or link to ONE existing patient they picked. Never an automatic merge. */
  async accept(tenantId: string, user: JwtUser, id: string, body: AcceptSubmissionDto) {
    const row = await this.load(tenantId, user, id);
    if (body.mode === "create" && !body.patient) throw new BadRequestException({ code: "PATIENT_REQUIRED", message: "mode=create needs the reviewed patient form" });
    if (body.mode === "link" && !body.patientId) throw new BadRequestException({ code: "PATIENT_ID_REQUIRED", message: "mode=link needs patientId" });
    let existing: { id: string } | null = null;
    if (body.mode === "link") {
      const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
      existing = await this.prisma.patient.findFirst({
        where: { id: body.patientId!, tenantId, deletedAt: null, ...(scope ? { OR: [{ homeBranchId: { in: scope } }, { encounters: { some: { clinicId: { in: scope } } } }] } : {}) },
        select: { id: true },
      });
      if (!existing) throw new NotFoundException("Patient not found");
    }
    const matchRes = await this.outcomeFor(tenantId, user, row.payload as Record<string, string>);
    // Claim first so two staff cannot both accept the same request.
    const claimed = await this.prisma.registrationSubmission.updateMany({
      where: { id, tenantId, status: RegistrationSubmissionStatus.PENDING_REVIEW },
      data: { status: RegistrationSubmissionStatus.ACCEPTED, reviewedByUserId: user.userId, reviewedAt: new Date() },
    });
    if (claimed.count !== 1) throw new ConflictException({ code: "SUBMISSION_NOT_PENDING", message: "This request was already reviewed" });
    let patientId: string;
    let created = false;
    try {
      if (body.mode === "create") {
        const patient = await this.patients.create(tenantId, { ...body.patient!, homeBranchId: body.patient!.homeBranchId ?? row.clinicId }, user);
        patientId = patient.id;
        created = true;
      } else {
        patientId = existing!.id;
      }
    } catch (e) {
      await this.prisma.registrationSubmission.updateMany({
        where: { id, tenantId, status: RegistrationSubmissionStatus.ACCEPTED, createdPatientId: null, matchedPatientId: null },
        data: { status: RegistrationSubmissionStatus.PENDING_REVIEW, reviewedByUserId: null, reviewedAt: null },
      });
      throw e;
    }
    await this.prisma.registrationSubmission.update({
      where: { id },
      data: { ...(created ? { createdPatientId: patientId } : { matchedPatientId: patientId }), payload: SCRUBBED as Prisma.InputJsonValue },
    });
    const matchOutcome = matchRes?.outcome ?? null;
    const flagged = matchOutcome === "VERIFIED_EXISTING" || matchOutcome === "POSSIBLE_MATCH" || matchOutcome === "CONFLICT";
    await this.onboarding.annotateCompleted(tenantId, id, {
      matchOutcome, created,
      corrected: created ? submissionCorrected(row.payload as Record<string, string>, body.patient!) : null,
      duplicateConfirmed: flagged ? !created : null,
    });
    await this.events.emit("PatientRegistrationCompleted", { tenantId, clinicId: row.clinicId, actorId: user.userId, resourceId: id }, { registrationId: id, patientId, level: "L1", channel: "QR_LINK" });
    if (created) await this.events.emit("PatientIdentityCreated", { tenantId, clinicId: row.clinicId, actorId: user.userId, resourceId: patientId }, { patientId, identityLevel: "L1" });
    // The match ran before the patient existed, so the patient is never its own candidate. One Matched per candidate pair; hard conflicts as ConflictDetected.
    await emitMatchEvents(this.events, { tenantId, clinicId: row.clinicId, actorId: user.userId }, patientId, matchRes);
    // G-P1-02: staff linked the self-registration to an EXISTING patient they picked (never automatic): the submission record is now linked to that identity.
    if (!created) await this.events.emit("PatientRecordLinked", { tenantId, clinicId: row.clinicId, actorId: user.userId, resourceId: patientId }, { patientId, linkedRecordType: "REGISTRATION_SUBMISSION", linkedRecordId: id });
    // The public form recorded the patient's acceptance of the registration notice (version + time); that is the only consent the identity flow stores.
    if (created && row.consentAcceptedAt) await this.events.emit("PatientConsentGranted", { tenantId, clinicId: row.clinicId, actorId: user.userId, resourceId: id }, { patientId, consentId: id, purposeCode: "REGISTRATION_NOTICE", scopeCode: "REGISTRATION" });
    return { id, status: "ACCEPTED" as const, patientId, created };
  }

  /** The engine outcome for the submitted details, for the analytics funnel only. Never blocks the accept. */
  private async outcomeFor(tenantId: string, user: JwtUser, f: Record<string, string>) {
    try {
      const r = await this.match.search(tenantId, user, { nationalId: f.nationalId, phone: f.phone, nameAr: f.nameAr, nameEn: f.nameEn, dob: f.dob, sex: f.sex as "male" | "female" | undefined });
      return r;
    } catch { return null; }
  }

  async reject(tenantId: string, user: JwtUser, id: string, reason?: string) {
    const row = await this.load(tenantId, user, id);
    const done = await this.prisma.registrationSubmission.updateMany({
      where: { id, tenantId, status: RegistrationSubmissionStatus.PENDING_REVIEW },
      data: { status: RegistrationSubmissionStatus.REJECTED, reviewedByUserId: user.userId, reviewedAt: new Date(), payload: SCRUBBED as Prisma.InputJsonValue },
    });
    if (done.count !== 1) throw new ConflictException({ code: "SUBMISSION_NOT_PENDING", message: "This request was already reviewed" });
    await this.onboarding.annotateCompleted(tenantId, id, { created: false });
    await this.events.emit("PatientRegistrationFailed", { tenantId, clinicId: row.clinicId, actorId: user.userId, resourceId: id }, { registrationId: id, reasonCode: "REJECTED_BY_STAFF" });
    void reason; // an internal note is deliberately not stored: it could contain patient data
    return { id, status: "REJECTED" as const };
  }
}
