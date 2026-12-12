import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, RegistrationSubmissionStatus } from "@prisma/client";
import { stripNonDigits, toAsciiDigits } from "@kiorex/patient-identity";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { requireFeature } from "../feature-flags/require-feature";
import { REGISTRATION_CONSENT_NOTICE_VERSION, newQueueRef, submissionRetentionDays } from "../patient-identity/identity-config.contract";
import { canonicalPhone } from "../patient-identity/identity-core.contract";
import { phoneVariants } from "../patient-identity/identity-match.service";
import { sanitizeFields } from "../patient-identity/registration-submissions.service";
import { PrismaService } from "../prisma/prisma.service";
import type { CreateKioskSessionDto, KioskCheckInDto, KioskIdentifyDto, KioskNewPatientDto, KioskPassportRedeemDto } from "./kiosk.dto";
import { MARKETPLACE_PASSPORT_CLIENT, type MarketplacePassportClient, type PassportField, type PassportReleasedFields } from "./kiorex-passport.client";
import { assist, assistEnabled } from "../receptionist/kiosk-assist";
import { FLAG_KIOSK, PASSPORT_REQUESTED_FIELDS, PASSPORT_SCAN_TTL_MS, dayKey, kioskSessionTtlMs, newKioskToken, sha256Hex } from "./onboarding-config";
import { passportRefusal } from "./passport.service";
import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";

export interface ResolvedKioskSession { id: string; tenantId: string; clinicId: string }

/** What a kiosk may ever tell its user. Fixed wording: it never carries a name, a count, or a hint about whether anyone is registered. */
export const KIOSK_SEE_RECEPTION = {
  status: "SEE_RECEPTION" as const,
  message: "We could not complete this here. Please see reception.",
  messageAr: "تعذّر إتمام هذا الإجراء هنا. من فضلك توجّه إلى الاستقبال.",
};

export interface KioskReceipt { status: "RECEIVED"; queueNumber: number; queueRef: string; message: string; messageAr: string }
const receipt = (queueNumber: number, queueRef: string): KioskReceipt => ({
  status: "RECEIVED", queueNumber, queueRef,
  message: "Thank you. Please take a seat. Reception will call your number.",
  messageAr: "شكراً لك. تفضّل بالجلوس. سينادي الاستقبال رقمك.",
});

const digits = (s?: string) => stripNonDigits(toAsciiDigits(s ?? ""));

/**
 * Pure rule of the confirm-your-identity step: how many DIFFERENT kinds of evidence the visitor typed, and is it a pair we accept?
 * Pairs: phone + date of birth, phone + national id, national id + date of birth, booking reference + date of birth. One factor never identifies anyone.
 */
export function identityPairKind(i: KioskIdentifyDto): "PHONE_DOB" | "PHONE_NID" | "NID_DOB" | "BOOKING_DOB" | null {
  const has = { phone: digits(i.phone).length >= 7, dob: !!i.dob, nid: digits(i.nationalId).length >= 8, booking: !!i.bookingRef?.trim() };
  if (has.phone && has.dob) return "PHONE_DOB";
  if (has.nid && has.dob) return "NID_DOB";
  if (has.phone && has.nid) return "PHONE_NID";
  if (has.booking && has.dob) return "BOOKING_DOB";
  return null;
}

/** Idle timeout of the kiosk page (seconds). The page enforces it; the constant lives here so the API docs and tests share one number. */
export const KIOSK_IDLE_SECONDS = 60;

@Injectable()
export class KioskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditService,
    @Inject(MARKETPLACE_PASSPORT_CLIENT) private readonly passport: MarketplacePassportClient,
  ) {}

  // ----------------------------------------------------------------------------------------------------------------- staff: sessions

  private async assertClinicInScope(tenantId: string, user: JwtUser, clinicId: string) {
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { id: true, nameEn: true, nameAr: true } });
    if (!clinic) throw new BadRequestException({ code: "CLINIC_NOT_FOUND", message: "Unknown branch" });
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scope !== null && !scope.includes(clinicId)) throw new ForbiddenException("This branch is outside your scope");
    return clinic;
  }

  private view(r: { id: string; clinicId: string; label: string | null; expiresAt: Date; revokedAt: Date | null; createdAt: Date }) {
    const status = r.revokedAt ? "REVOKED" : r.expiresAt.getTime() <= Date.now() ? "EXPIRED" : "ACTIVE";
    return { id: r.id, clinicId: r.clinicId, label: r.label, status, expiresAt: r.expiresAt, revokedAt: r.revokedAt, createdAt: r.createdAt };
  }

  /** Staff enable a kiosk on a branch tablet. The secret is shown ONCE (only its hash is stored). */
  async createSession(tenantId: string, user: JwtUser, body: CreateKioskSessionDto) {
    await requireFeature(this.flags, tenantId, FLAG_KIOSK);
    await this.assertClinicInScope(tenantId, user, body.clinicId);
    const token = newKioskToken();
    const row = await this.prisma.kioskSession.create({
      data: { tenantId, clinicId: body.clinicId, tokenHash: sha256Hex(token), label: body.label?.trim() || null, expiresAt: new Date(Date.now() + kioskSessionTtlMs(body.hours)), createdByUserId: user.userId },
    });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: body.clinicId, action: "KIOSK_SESSION_CREATED", resource: "KioskSession", resourceId: row.id, metadata: { expiresAt: row.expiresAt.toISOString() } });
    const base = (process.env.APP_WEB_URL ?? "http://localhost:5174").replace(/\/+$/, "");
    // the secret rides in the URL fragment: it is never sent to a server or a referrer by the browser
    return { ...this.view(row), token, url: `${base}/kiosk#${token}` };
  }

  async listSessions(tenantId: string, user: JwtUser, clinicId?: string) {
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scope !== null && scope.length === 0) return { items: [] };
    const rows = await this.prisma.kioskSession.findMany({
      where: { tenantId, ...(clinicId ? { clinicId } : {}), ...(scope ? { clinicId: clinicId ? (scope.includes(clinicId) ? clinicId : "__none__") : { in: scope } } : {}) },
      orderBy: { createdAt: "desc" }, take: 50,
    });
    return { items: rows.map((r) => this.view(r)) };
  }

  async revokeSession(tenantId: string, user: JwtUser, id: string) {
    const row = await this.prisma.kioskSession.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException("Kiosk session not found");
    await this.assertClinicInScope(tenantId, user, row.clinicId);
    const updated = row.revokedAt ? row : await this.prisma.kioskSession.update({ where: { id }, data: { revokedAt: new Date() } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: row.clinicId, action: "KIOSK_SESSION_REVOKED", resource: "KioskSession", resourceId: id });
    return this.view(updated);
  }

  /** Pending kiosk requests for the reception badge (branch scoped). Counts and queue numbers only; the form data is read through the registration inbox. */
  async pending(tenantId: string, user: JwtUser) {
    const scope = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scope !== null && scope.length === 0) return { pendingCount: 0, items: [] };
    const where: Prisma.RegistrationSubmissionWhereInput = { tenantId, channel: "KIOSK", status: RegistrationSubmissionStatus.PENDING_REVIEW, ...(scope ? { clinicId: { in: scope } } : {}) };
    const [pendingCount, rows] = await Promise.all([
      this.prisma.registrationSubmission.count({ where }),
      this.prisma.registrationSubmission.findMany({ where, orderBy: { createdAt: "asc" }, take: 50, select: { id: true, clinicId: true, queueNumber: true, queueRef: true, createdAt: true, payload: true } }),
    ]);
    return { pendingCount, items: rows.map((r) => ({ id: r.id, clinicId: r.clinicId, queueNumber: r.queueNumber, queueRef: r.queueRef, createdAt: r.createdAt, intent: ((r.payload as Record<string, unknown> | null)?.intent as string | undefined) ?? "NEW_PATIENT" })) };
  }

  // ---------------------------------------------------------------------------------------------------------------- public: session

  /** Every failure (unknown, revoked, expired, wrong secret) is null: the caller cannot tell why. */
  async resolve(token: string | undefined): Promise<ResolvedKioskSession | null> {
    if (!token || token.length < 20 || token.length > 200 || !token.startsWith("kxk1_")) return null;
    const row = await this.prisma.kioskSession.findUnique({ where: { tokenHash: sha256Hex(token) } });
    if (!row || row.revokedAt || row.expiresAt.getTime() <= Date.now()) return null;
    return { id: row.id, tenantId: row.tenantId, clinicId: row.clinicId };
  }

  /** V5.1 receptionist at the kiosk: OFF unless RECEPTIONIST_ASSIST_ENABLED=true (and the kiosk flag is on). Branch facts only; see receptionist/kiosk-assist.ts. */
  async assist(s: ResolvedKioskSession, text: string) {
    await requireFeature(this.flags, s.tenantId, FLAG_KIOSK);
    if (!assistEnabled()) throw new NotFoundException({ code: "KIOSK_ASSIST_UNAVAILABLE", message: "This kiosk is not available" });
    const [clinic, hours] = await Promise.all([
      this.prisma.clinic.findFirst({ where: { id: s.clinicId, tenantId: s.tenantId }, select: { nameEn: true, nameAr: true, addressEn: true, addressAr: true, locationUrl: true } }),
      this.prisma.clinicOpeningHours.findMany({ where: { tenantId: s.tenantId, clinicId: s.clinicId }, orderBy: { weekday: "asc" }, select: { weekday: true, opensAt: true, closesAt: true, closed: true } }),
    ]);
    if (!clinic) throw new NotFoundException({ code: "KIOSK_ASSIST_UNAVAILABLE", message: "This kiosk is not available" });
    return assist(text, { ...clinic, hours });
  }

  async publicInfo(s: ResolvedKioskSession) {
    await requireFeature(this.flags, s.tenantId, FLAG_KIOSK);
    const clinic = await this.prisma.clinic.findFirst({ where: { id: s.clinicId, tenantId: s.tenantId }, select: { nameEn: true, nameAr: true, tenant: { select: { name: true, nameAr: true } } } });
    if (!clinic) return null;
    return {
      clinicNameEn: clinic.tenant.name || clinic.nameEn, clinicNameAr: clinic.tenant.nameAr || clinic.nameAr, branchNameEn: clinic.nameEn, branchNameAr: clinic.nameAr,
      locales: ["ar", "en"], defaultLocale: "ar", consentNoticeVersion: REGISTRATION_CONSENT_NOTICE_VERSION, idleSeconds: KIOSK_IDLE_SECONDS,
    };
  }

  // ------------------------------------------------------------------------------------------------------------- public: submissions

  /** Next number of the branch's daily queue (atomic increment; the day is the branch's local day). */
  async nextQueueNumber(clinicId: string): Promise<number> {
    const clinic = await this.prisma.clinic.findUnique({ where: { id: clinicId }, select: { timezone: true } });
    const day = dayKey(new Date(), clinic?.timezone || "Africa/Cairo");
    for (let i = 0; i < 4; i += 1) {
      try {
        const row = await this.prisma.kioskQueueCounter.upsert({ where: { clinicId_day: { clinicId, day } }, create: { clinicId, day, lastNumber: 1 }, update: { lastNumber: { increment: 1 } }, select: { lastNumber: true } });
        return row.lastNumber;
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      }
    }
    throw new BadRequestException({ code: "QUEUE_BUSY", message: "Please try again" });
  }

  private idemKey(s: ResolvedKioskSession, key: string): string {
    // namespaced per kiosk session: a key can never collide with, or probe, another session's or clinic's submissions
    return sha256Hex(`kiosk:${s.id}:${key}`);
  }

  private async freshQueueRef(tenantId: string): Promise<string> {
    for (let i = 0; i < 8; i += 1) {
      const ref = newQueueRef();
      const taken = await this.prisma.registrationSubmission.findFirst({ where: { tenantId, queueRef: ref, status: RegistrationSubmissionStatus.PENDING_REVIEW }, select: { id: true } });
      if (!taken) return ref;
    }
    throw new BadRequestException({ code: "QUEUE_BUSY", message: "Please try again" });
  }

  /** The one write all kiosk flows share: a request for reception (channel KIOSK) with a queue number. Replay with the same key returns the first answer. */
  private async land(s: ResolvedKioskSession, key: string, payload: Record<string, unknown>, extra: { matchedPatientId?: string } = {}): Promise<KioskReceipt> {
    const idempotencyKey = this.idemKey(s, key);
    const prior = await this.prisma.registrationSubmission.findUnique({ where: { idempotencyKey }, select: { queueRef: true, queueNumber: true, tenantId: true } });
    if (prior && prior.tenantId === s.tenantId) return receipt(prior.queueNumber ?? 0, prior.queueRef);
    const queueNumber = await this.nextQueueNumber(s.clinicId);
    try {
      const row = await this.prisma.registrationSubmission.create({
        data: {
          tenantId: s.tenantId, clinicId: s.clinicId, linkId: null, channel: "KIOSK", kioskSessionId: s.id, queueNumber,
          payload: payload as Prisma.InputJsonValue, consentNoticeVersion: REGISTRATION_CONSENT_NOTICE_VERSION, consentAcceptedAt: new Date(),
          queueRef: await this.freshQueueRef(s.tenantId), idempotencyKey, ...(extra.matchedPatientId ? { matchedPatientId: extra.matchedPatientId } : {}),
        },
        select: { id: true, queueRef: true },
      });
      await this.audit.recordEvent({ tenantId: s.tenantId, actorId: null, clinicId: s.clinicId, action: "KIOSK_SUBMISSION_RECEIVED", resource: "RegistrationSubmission", resourceId: row.id, metadata: { intent: payload.intent ?? "NEW_PATIENT", queueNumber, kioskSessionId: s.id } });
      return receipt(queueNumber, row.queueRef);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const again = await this.prisma.registrationSubmission.findUnique({ where: { idempotencyKey }, select: { queueRef: true, queueNumber: true } });
        if (again) return receipt(again.queueNumber ?? 0, again.queueRef);
      }
      throw e;
    }
  }

  /** New patient: minimal fields, consent. Never reads patients, so the answer is identical for a known and a new person. */
  async newPatient(s: ResolvedKioskSession, body: KioskNewPatientDto): Promise<KioskReceipt> {
    await requireFeature(this.flags, s.tenantId, FLAG_KIOSK);
    const fields = sanitizeFields(body.fields);
    if (!fields.nameAr && !fields.nameEn) throw new BadRequestException({ code: "NAME_REQUIRED", message: "A name is required" });
    return this.land(s, body.idempotencyKey, { ...fields, intent: "NEW_PATIENT" });
  }

  // ------------------------------------------------------------------------------------------------------- public: identify (2 factors)

  /**
   * Finds the ONE patient the evidence points at and requires the second factor to agree with THAT patient's chart. Returns the patient id only
   * (never shown to the kiosk). Ambiguity (two charts on one phone) is resolved only by the second factor; if it matches none or several: null.
   */
  async identify(s: ResolvedKioskSession, i: KioskIdentifyDto): Promise<{ patientId: string; appointmentId: string | null; startsAt: Date | null; nameAr: string; nameEn: string } | null> {
    const pair = identityPairKind(i);
    if (!pair) return null;
    const dob = i.dob && /^\d{4}-\d{2}-\d{2}$/.test(i.dob) ? i.dob : undefined;
    const nid = digits(i.nationalId);
    const select = { id: true, dob: true, nationalId: true, phone: true, firstNameAr: true, lastNameAr: true, firstNameEn: true, lastNameEn: true } as const;
    const base: Prisma.PatientWhereInput = { tenantId: s.tenantId, deletedAt: null };
    let rows: Array<Prisma.PatientGetPayload<{ select: typeof select }>> = [];
    if (pair === "BOOKING_DOB") {
      const apt = await this.prisma.appointment.findMany({ where: { tenantId: s.tenantId, clinicId: s.clinicId, externalReference: i.bookingRef!.trim(), status: { in: ["SCHEDULED", "CONFIRMED", "CHECKED_IN"] } }, select: { patient: { select } }, take: 2 });
      rows = apt.map((a) => a.patient);
    } else if (pair === "NID_DOB" || pair === "PHONE_NID") {
      rows = await this.prisma.patient.findMany({ where: { ...base, nationalId: { in: [...new Set([i.nationalId!.trim(), nid])] } }, select, take: 3 });
    } else {
      const { variants, tail } = phoneVariants(i.phone!);
      rows = await this.prisma.patient.findMany({ where: { ...base, OR: [{ phone: { in: variants } }, ...(tail ? [{ phone: { endsWith: tail } }] : [])] }, select, take: 10 });
    }
    const wantPhone = canonicalPhone(i.phone);
    const agree = rows.filter((p) => {
      const dobOk = !dob || (p.dob ? p.dob.toISOString().slice(0, 10) === dob : false);
      const nidOk = !nid || (p.nationalId ? digits(p.nationalId) === nid : false);
      const phoneOk = !i.phone || (wantPhone !== undefined && canonicalPhone(p.phone) === wantPhone);
      return dobOk && nidOk && phoneOk;
    });
    if (agree.length !== 1) return null; // none, or ambiguous: never pick for the visitor
    const p = agree[0]!;
    const { start, end } = clinicDay(await clinicDayZone(this.prisma, s.tenantId, s.clinicId));
    const apt = await this.prisma.appointment.findFirst({
      where: { tenantId: s.tenantId, clinicId: s.clinicId, patientId: p.id, startsAt: { gte: start, lt: end }, status: { in: ["SCHEDULED", "CONFIRMED", "CHECKED_IN"] } },
      orderBy: { startsAt: "asc" }, select: { id: true, startsAt: true },
    });
    return { patientId: p.id, appointmentId: apt?.id ?? null, startsAt: apt?.startsAt ?? null, nameAr: `${p.firstNameAr ?? ""} ${p.lastNameAr ?? ""}`.trim(), nameEn: `${p.firstNameEn} ${p.lastNameEn}`.trim() };
  }

  /** Check-in: only when the identity pair agrees AND there is a booking for today does the kiosk say so and hand out a queue number; reception is notified. Anything else: please see reception. */
  async checkIn(s: ResolvedKioskSession, body: KioskCheckInDto): Promise<KioskReceipt & { found: true } | typeof KIOSK_SEE_RECEPTION> {
    await requireFeature(this.flags, s.tenantId, FLAG_KIOSK);
    const hit = await this.identify(s, body);
    if (!hit || !hit.appointmentId) return KIOSK_SEE_RECEPTION;
    const r = await this.land(s, body.idempotencyKey, { intent: "CHECK_IN", nameAr: hit.nameAr || undefined, nameEn: hit.nameEn || undefined, appointmentId: hit.appointmentId }, { matchedPatientId: hit.patientId });
    return { ...r, found: true, message: "We found your booking. Please take a seat. Reception will call your number.", messageAr: "وجدنا حجزك. تفضّل بالجلوس. سينادي الاستقبال رقمك." };
  }

  /** Appointment lookup: same rule; the verified visitor sees today's time only. No queue number, nothing is written. */
  async appointmentLookup(s: ResolvedKioskSession, body: KioskIdentifyDto) {
    await requireFeature(this.flags, s.tenantId, FLAG_KIOSK);
    const hit = await this.identify(s, body);
    if (!hit || !hit.appointmentId || !hit.startsAt) return KIOSK_SEE_RECEPTION;
    return { status: "FOUND" as const, startsAt: hit.startsAt.toISOString(), message: "We found a booking for you today.", messageAr: "وجدنا حجزاً لك اليوم." };
  }

  // ------------------------------------------------------------------------------------------------------------------ public: passport

  /** The kiosk user scans their own Health Passport. Released details go to reception as a request (no candidate list is ever shown here). */
  async passportRedeem(s: ResolvedKioskSession, body: KioskPassportRedeemDto) {
    await requireFeature(this.flags, s.tenantId, FLAG_KIOSK);
    const requested = [...PASSPORT_REQUESTED_FIELDS] as PassportField[];
    const tenant = await this.prisma.tenant.findUnique({ where: { id: s.tenantId }, select: { name: true } });
    const r = await this.passport.redeem({ tenantId: s.tenantId, token: body.token.trim(), requestedFields: requested, providerName: tenant?.name });
    if (r.kind === "REFUSED") throw passportRefusal(r.code);
    if (r.kind === "GRANTED") return this.landPassport(s, body.idempotencyKey, r.fields, r.kiorexPatientRef);
    const scan = await this.prisma.passportScan.create({ data: { tenantId: s.tenantId, clinicId: s.clinicId, userId: `kiosk:${s.id}`, workflow: "registration", status: "PENDING_PATIENT_APPROVAL", kiorexApprovalId: r.approvalId, grantedFields: [], expiresAt: new Date(Date.now() + PASSPORT_SCAN_TTL_MS) } });
    return { status: "PENDING_PATIENT_APPROVAL" as const, approvalRef: scan.id, pollAfterSeconds: r.pollAfterSeconds, message: "Please approve the request on your phone.", messageAr: "من فضلك وافق على الطلب على هاتفك." };
  }

  async passportPoll(s: ResolvedKioskSession, approvalRef: string, idempotencyKey: string) {
    await requireFeature(this.flags, s.tenantId, FLAG_KIOSK);
    const scan = await this.prisma.passportScan.findFirst({ where: { id: approvalRef, tenantId: s.tenantId, userId: `kiosk:${s.id}` } });
    if (!scan || scan.expiresAt.getTime() <= Date.now()) return KIOSK_SEE_RECEPTION;
    if (scan.status === "CONFIRMED") return this.land(s, idempotencyKey, { intent: "PASSPORT" }); // replay of an already delivered scan returns the first receipt
    if (scan.status !== "PENDING_PATIENT_APPROVAL" || !scan.kiorexApprovalId) return KIOSK_SEE_RECEPTION;
    const p = await this.passport.poll({ tenantId: s.tenantId, approvalId: scan.kiorexApprovalId });
    if (p.kind === "PENDING") return { status: "PENDING_PATIENT_APPROVAL" as const, approvalRef, pollAfterSeconds: p.pollAfterSeconds };
    if (p.kind !== "GRANTED") {
      await this.prisma.passportScan.updateMany({ where: { id: scan.id, status: "PENDING_PATIENT_APPROVAL" }, data: { status: p.kind === "REFUSED" ? "FAILED" : p.kind === "NOT_FOUND" || p.kind === "ALREADY_DELIVERED" ? "FAILED" : p.kind } });
      return KIOSK_SEE_RECEPTION;
    }
    const claimed = await this.prisma.passportScan.updateMany({ where: { id: scan.id, status: "PENDING_PATIENT_APPROVAL" }, data: { status: "CONFIRMED", confirmedAt: new Date(), outcome: "kiosk", grantedFields: p.grantedFields, kiorexPatientRef: p.kiorexPatientRef } });
    if (claimed.count !== 1) return KIOSK_SEE_RECEPTION;
    return this.landPassport(s, idempotencyKey, p.fields, p.kiorexPatientRef);
  }

  private landPassport(s: ResolvedKioskSession, key: string, f: PassportReleasedFields, ref: string) {
    const payload: Record<string, unknown> = { intent: "PASSPORT", passportRef: ref };
    if (f.name?.ar) payload.nameAr = f.name.ar;
    if (f.name?.en) payload.nameEn = f.name.en;
    if (f.dob) payload.dob = f.dob;
    if (f.sex) payload.sex = f.sex === "MALE" ? "male" : "female";
    if (f.phone) payload.phone = f.phone;
    return this.land(s, key, payload);
  }

  /** Stale requests older than the retention window lose their form data (same rule as the registration inbox). */
  async expireStale(tenantId: string): Promise<void> {
    const cutoff = new Date(Date.now() - submissionRetentionDays() * 86_400_000);
    await this.prisma.registrationSubmission.updateMany({ where: { tenantId, channel: "KIOSK", status: RegistrationSubmissionStatus.PENDING_REVIEW, createdAt: { lt: cutoff } }, data: { status: RegistrationSubmissionStatus.EXPIRED, payload: { scrubbed: true } as Prisma.InputJsonValue } });
  }
}
