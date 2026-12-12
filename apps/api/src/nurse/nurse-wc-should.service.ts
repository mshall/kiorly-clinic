import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { createHash, randomInt } from "node:crypto";
import { MessageChannel, Prisma, VerificationStatus } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { readClinicalMedia, storeClinicalMedia } from "../clinical/clinical-media.contract";
import { activePacksFor, FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { MessagingService } from "../messaging/messaging.service";
import { PrismaService } from "../prisma/prisma.service";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../storage/upload-blob.storage.contract";
import { routePlanner } from "@kiorly/engines";
import { DateTime } from "luxon";
import { decryptVisitAddress } from "../home-visits/address-crypto.contract";
import { isHomeVisitDispatcher } from "../home-visits/home-visit-config.service";
import { FAMILY_UPDATES_CONSENT_PURPOSE } from "./family-update.service";
import { ShiftService } from "./shift.service";
import { assertAgencyManager, assertClinicalWriter, assertNurseEdition, isAgencyManager, trimText } from "./wc-nurse-scope";

export const NURSE_SHOULD_FLAGS = { verification: "nurse.visit_verification", offers: "nurse.shift_offers", checklists: "nurse.procedure_checklists" } as const;
const CODE_TTL_MS = 15 * 60_000;
const MAX_CODE_ATTEMPTS = 5;
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
/** About 1 km: verification proves presence at the area, never the exact door (privacy). */
export const coarse = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

export const PROCEDURES = ["IV_CANNULA", "URINARY_CATHETER", "NG_TUBE", "TRACHEOSTOMY", "INJECTION", "OTHER"] as const;
type L = { en: string; ar: string };
type Field = { key: string; en: string; ar: string; kind: "TEXT" | "NUMBER" | "DATE" };

/**
 * Built-in checklist DRAFTS (structure only). Clinical content stays OFF until the CMO reviews it (contracts note for nurse.procedure_checklists): a draft can be
 * copied into the agency's own template, where the agency's manager reviews and publishes it; a draft is never run directly.
 */
export const CHECKLIST_DRAFTS: Record<(typeof PROCEDURES)[number], { title: L; items: L[]; fields: Field[]; nextDueDays: number | null }> = {
  IV_CANNULA: { title: { en: "Peripheral IV cannula", ar: "قسطرة وريدية طرفية" }, items: [{ en: "Identity and order checked", ar: "التحقق من الهوية والأمر الطبي" }, { en: "Hand hygiene and gloves", ar: "نظافة اليدين والقفازات" }, { en: "Site chosen and cleaned", ar: "اختيار الموضع وتنظيفه" }, { en: "Cannula secured and flushed", ar: "تثبيت القسطرة وغسلها" }, { en: "Site, size and date recorded", ar: "تسجيل الموضع والمقاس والتاريخ" }], fields: [{ key: "gauge", en: "Gauge", ar: "المقاس", kind: "TEXT" }, { key: "site", en: "Site", ar: "الموضع", kind: "TEXT" }], nextDueDays: 3 },
  URINARY_CATHETER: { title: { en: "Urinary catheter change", ar: "تغيير القسطرة البولية" }, items: [{ en: "Identity and order checked", ar: "التحقق من الهوية والأمر الطبي" }, { en: "Aseptic technique", ar: "تقنية معقمة" }, { en: "Balloon filled with the stated volume", ar: "ملء البالون بالحجم المحدد" }, { en: "Urine drains; bag below bladder", ar: "تصريف البول؛ الكيس أسفل المثانة" }], fields: [{ key: "size", en: "Size (Fr)", ar: "المقاس (Fr)", kind: "NUMBER" }, { key: "balloonMl", en: "Balloon (ml)", ar: "البالون (مل)", kind: "NUMBER" }], nextDueDays: 28 },
  NG_TUBE: { title: { en: "Nasogastric tube", ar: "أنبوب أنفي معدي" }, items: [{ en: "Identity and order checked", ar: "التحقق من الهوية والأمر الطبي" }, { en: "Length measured", ar: "قياس الطول" }, { en: "Position confirmed before use", ar: "التأكد من الموضع قبل الاستخدام" }, { en: "Tube secured; mark recorded", ar: "تثبيت الأنبوب وتسجيل العلامة" }], fields: [{ key: "size", en: "Size (Fr)", ar: "المقاس (Fr)", kind: "NUMBER" }, { key: "markCm", en: "Mark at nostril (cm)", ar: "العلامة عند فتحة الأنف (سم)", kind: "NUMBER" }], nextDueDays: 30 },
  TRACHEOSTOMY: { title: { en: "Tracheostomy care", ar: "العناية بفغر الرغامى" }, items: [{ en: "Emergency equipment at bedside", ar: "معدات الطوارئ بجانب السرير" }, { en: "Suction as needed", ar: "الشفط عند الحاجة" }, { en: "Stoma cleaned; dressing changed", ar: "تنظيف الفتحة وتغيير الضماد" }, { en: "Ties checked", ar: "التحقق من الأربطة" }], fields: [{ key: "tubeSize", en: "Tube size", ar: "مقاس الأنبوب", kind: "TEXT" }], nextDueDays: null },
  INJECTION: { title: { en: "Injection", ar: "حقنة" }, items: [{ en: "Identity, order, dose and route checked", ar: "التحقق من الهوية والأمر والجرعة والطريق" }, { en: "Allergies asked", ar: "السؤال عن الحساسية" }, { en: "Site chosen and cleaned", ar: "اختيار الموضع وتنظيفه" }, { en: "Sharps disposed of safely", ar: "التخلص الآمن من الأدوات الحادة" }], fields: [{ key: "site", en: "Site", ar: "الموضع", kind: "TEXT" }], nextDueDays: null },
  OTHER: { title: { en: "Procedure", ar: "إجراء" }, items: [{ en: "Identity and order checked", ar: "التحقق من الهوية والأمر الطبي" }], fields: [], nextDueDays: null },
};

/**
 * Wave 2 SHOULD Nurse rows: N03 visit verification (time, coarse location, patient or family confirmation by one-time code or signature),
 * N07 open shift offers (first verified nurse accepts, exactly once), N08 procedure checklists (agency-authored templates, runs with details and the next change date).
 * Each is behind its org-scoped flag (general clinics: FEATURE_DISABLED).
 */
@Injectable()
export class NurseWcShouldService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly messaging: MessagingService,
    private readonly shifts: ShiftService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly storage: UploadBlobStorage,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  private async gate(tenantId: string, key: string) {
    if (this.flags) await requireFeature(this.flags, tenantId, key);
  }
  private async myVisit(tenantId: string, nurse: JwtUser, appointmentId: string) {
    const a = await this.prisma.appointment.findFirst({ where: { id: appointmentId, tenantId }, select: { id: true, patientId: true, clinicianId: true, clinicId: true } });
    if (!a) throw new NotFoundException("Visit not found");
    if (a.clinicianId !== nurse.userId) throw new ForbiddenException("This visit is not assigned to you");
    return a;
  }

  // ---------------------------------------------------------------- N03 visit verification
  async verificationStart(tenantId: string, nurse: JwtUser, appointmentId: string, b: { lat?: number; lng?: number }) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.verification);
    await this.myVisit(tenantId, nurse, appointmentId);
    const v = await this.prisma.visitVerification.upsert({
      where: { appointmentId },
      create: { tenantId, appointmentId, nurseId: nurse.userId, startedAt: new Date(), startLat: coarse(b.lat), startLng: coarse(b.lng) },
      update: {},
    });
    return this.vview(v);
  }

  /** End of visit: records the end time and sends a one-time code to the patient's phone (or the family contact) for confirmation. */
  async verificationEnd(tenantId: string, nurse: JwtUser, appointmentId: string, b: { lat?: number; lng?: number; method: "CODE" | "SIGNATURE"; sendTo?: "PATIENT" | "FAMILY" }) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.verification);
    const a = await this.myVisit(tenantId, nurse, appointmentId);
    const v = await this.prisma.visitVerification.findUnique({ where: { appointmentId } });
    if (!v?.startedAt) throw new ConflictException({ code: "VERIFICATION_NOT_STARTED", message: "Record the visit start first" });
    if (v.status === "CONFIRMED") throw new ConflictException({ code: "ALREADY_CONFIRMED", message: "This visit is already confirmed" });
    if (!["CODE", "SIGNATURE"].includes(b.method)) throw new BadRequestException("method must be CODE or SIGNATURE");
    let codeHash: string | null = null;
    let codeExpiresAt: Date | null = null;
    let sent = false;
    if (b.method === "CODE") {
      const patient = await this.prisma.patient.findFirst({ where: { id: a.patientId, tenantId }, select: { phone: true, isSample: true } });
      const phone = (b.sendTo === "FAMILY" ? await this.consentedFamilyPhone(tenantId, a.patientId) : patient?.phone)?.trim();
      if (!phone) throw new ConflictException({ code: "NO_PHONE", message: "No phone number to send the confirmation code to; use a signature instead" });
      if (patient?.isSample) throw new ConflictException({ code: "SAMPLE_PATIENT", message: "Sample patients are never messaged" });
      const raw = String(randomInt(0, 1_000_000)).padStart(6, "0");
      codeHash = sha(`${appointmentId}:${raw}`);
      codeExpiresAt = new Date(Date.now() + CODE_TTL_MS);
      // the message carries the code only: no clinical content, no names
      await this.messaging.queueMessage(tenantId, { patientId: a.patientId, appointmentId, channel: MessageChannel.WHATSAPP, toPhone: phone, templateKey: "visit_verification_code", body: `Kiorly: ${raw}`, variables: { code: raw }, metadata: { kind: "VISIT_VERIFICATION" } });
      sent = true;
    }
    const row = await this.prisma.visitVerification.update({ where: { appointmentId }, data: { endedAt: new Date(), endLat: coarse(b.lat), endLng: coarse(b.lng), method: b.method, codeHash, codeExpiresAt, codeAttempts: 0, confirmedByRole: b.method === "CODE" ? (b.sendTo === "FAMILY" ? "FAMILY" : "PATIENT") : null } });
    await this.audit.recordEvent({ tenantId, actorId: nurse.userId, clinicId: a.clinicId, action: "visit_verification.ended", resource: "VisitVerification", resourceId: row.id, metadata: { method: b.method, codeSent: sent } });
    return this.vview(row);
  }

  /** The patient or family member reads the code to the nurse (or types it on the nurse's phone). 5 attempts, 15 minutes. */
  async verificationConfirmCode(tenantId: string, nurse: JwtUser, appointmentId: string, code: string) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.verification);
    await this.myVisit(tenantId, nurse, appointmentId);
    const v = await this.prisma.visitVerification.findUnique({ where: { appointmentId } });
    if (!v || v.method !== "CODE" || !v.codeHash) throw new ConflictException({ code: "NO_CODE_SENT", message: "End the visit with a code first" });
    if (v.status === "CONFIRMED") return this.vview(v);
    if (!v.codeExpiresAt || v.codeExpiresAt.getTime() < Date.now()) throw new ConflictException({ code: "CODE_EXPIRED", message: "The code expired; send a new one" });
    const bumped = await this.prisma.visitVerification.updateMany({ where: { id: v.id, codeAttempts: { lt: MAX_CODE_ATTEMPTS } }, data: { codeAttempts: { increment: 1 } } });
    if (!bumped.count) throw new ConflictException({ code: "TOO_MANY_ATTEMPTS", message: "Too many wrong codes; send a new one or use a signature" });
    if (sha(`${appointmentId}:${String(code ?? "").trim()}`) !== v.codeHash) throw new BadRequestException({ code: "WRONG_CODE", message: "The code does not match" });
    const row = await this.prisma.visitVerification.update({ where: { id: v.id }, data: { status: "CONFIRMED", confirmedAt: new Date(), codeHash: null } });
    await this.audit.recordEvent({ tenantId, actorId: nurse.userId, clinicId: null, action: "visit_verification.confirmed", resource: "VisitVerification", resourceId: v.id, metadata: { method: "CODE", by: v.confirmedByRole } });
    return this.vview(row);
  }

  async verificationSignature(tenantId: string, nurse: JwtUser, appointmentId: string, b: { role: "PATIENT" | "FAMILY"; name?: string }, file: { buffer?: Buffer } | undefined) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.verification);
    await this.myVisit(tenantId, nurse, appointmentId);
    const v = await this.prisma.visitVerification.findUnique({ where: { appointmentId } });
    if (!v?.endedAt || v.method !== "SIGNATURE") throw new ConflictException({ code: "VERIFICATION_NOT_ENDED", message: "End the visit with a signature first" });
    if (v.status === "CONFIRMED") throw new ConflictException({ code: "ALREADY_CONFIRMED", message: "Already confirmed" });
    if (!["PATIENT", "FAMILY"].includes(b.role)) throw new BadRequestException("role must be PATIENT or FAMILY");
    const stored = await storeClinicalMedia(this.storage, tenantId, "CLINICAL_PHOTO", file);
    const row = await this.prisma.visitVerification.update({ where: { id: v.id }, data: { status: "CONFIRMED", confirmedAt: new Date(), confirmedByRole: b.role, confirmerName: trimText(b.name, 80) || null, signatureKey: stored.key } });
    await this.audit.recordEvent({ tenantId, actorId: nurse.userId, clinicId: null, action: "visit_verification.confirmed", resource: "VisitVerification", resourceId: v.id, metadata: { method: "SIGNATURE", by: b.role } });
    return this.vview(row);
  }

  /** A family contact who granted the family-updates WhatsApp consent (consent is per contact, explicit, default not granted). */
  private async consentedFamilyPhone(tenantId: string, patientId: string): Promise<string | null> {
    const links = await this.prisma.patientFamilyLink.findMany({ where: { tenantId, fromPatientId: patientId }, include: { toPatient: { select: { id: true, phone: true } } } });
    const consents = await this.prisma.messagingConsent.findMany({ where: { tenantId, patientId: { in: links.map((l) => l.toPatient.id) }, channel: MessageChannel.WHATSAPP, purpose: FAMILY_UPDATES_CONSENT_PURPOSE, granted: true } });
    return links.find((l) => consents.some((c) => c.patientId === l.toPatient.id) && l.toPatient.phone)?.toPatient.phone ?? null;
  }

  async verificationGet(tenantId: string, user: JwtUser, appointmentId: string) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.verification);
    const v = await this.prisma.visitVerification.findFirst({ where: { appointmentId, tenantId } });
    if (!v) return null;
    if (v.nurseId !== user.userId && !isAgencyManager(user)) throw new ForbiddenException("Not your visit");
    return this.vview(v);
  }

  private vview(v: Prisma.VisitVerificationGetPayload<object>) {
    const minutes = v.startedAt && v.endedAt ? Math.round((v.endedAt.getTime() - v.startedAt.getTime()) / 60_000) : null;
    return { appointmentId: v.appointmentId, status: v.status, method: v.method, startedAt: v.startedAt?.toISOString() ?? null, endedAt: v.endedAt?.toISOString() ?? null, minutes, start: v.startLat != null ? { lat: v.startLat, lng: v.startLng } : null, end: v.endLat != null ? { lat: v.endLat, lng: v.endLng } : null, confirmedByRole: v.confirmedByRole, confirmerName: v.confirmerName, confirmedAt: v.confirmedAt?.toISOString() ?? null, signature: v.signatureKey != null, codeExpiresAt: v.codeExpiresAt?.toISOString() ?? null };
  }

  // ---------------------------------------------------------------- N07 shift offers
  async offerCreate(tenantId: string, user: JwtUser, b: { patientId: string; startsAt: string; durationHours: number; zone?: string; note?: string; expiresInHours?: number }) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.offers);
    assertAgencyManager(user, "offer shifts");
    if (![8, 12, 24].includes(b.durationHours)) throw new BadRequestException("durationHours must be 8, 12 or 24");
    const startsAt = new Date(b.startsAt);
    if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() < Date.now()) throw new BadRequestException("startsAt must be in the future");
    const p = await this.prisma.patient.findFirst({ where: { id: b.patientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!p) throw new NotFoundException("Patient not found");
    const expH = b.expiresInHours ?? 24;
    if (!Number.isInteger(expH) || expH < 1 || expH > 168) throw new BadRequestException("expiresInHours must be 1-168");
    const expiresAt = new Date(Math.min(Date.now() + expH * 3_600_000, startsAt.getTime()));
    const o = await this.prisma.shiftOffer.create({ data: { tenantId, patientId: b.patientId, startsAt, endsAt: new Date(startsAt.getTime() + b.durationHours * 3_600_000), durationHours: b.durationHours, zone: trimText(b.zone, 60) || null, note: trimText(b.note, 500) || null, offeredById: user.userId, expiresAt } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "shift_offer.created", resource: "ShiftOffer", resourceId: o.id, metadata: { durationHours: b.durationHours } });
    return o;
  }

  /** Open offers a nurse may take: verified nurses only, and only offers in their zones (an offer without a zone is open to all). */
  async offersForMe(tenantId: string, nurse: JwtUser) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.offers);
    const verified = await this.prisma.clinicianVerification.findFirst({ where: { userId: nurse.userId, tenantId, status: VerificationStatus.VERIFIED }, select: { id: true } });
    const zones = await this.myZones(tenantId, nurse.userId);
    const rows = await this.prisma.shiftOffer.findMany({ where: { tenantId, status: "OPEN", expiresAt: { gt: new Date() } }, orderBy: { startsAt: "asc" } });
    return { verified: Boolean(verified), items: rows.filter((o) => !o.zone || zones.includes(o.zone)).map((o) => ({ id: o.id, startsAt: o.startsAt.toISOString(), endsAt: o.endsAt.toISOString(), durationHours: o.durationHours, zone: o.zone, note: o.note, expiresAt: o.expiresAt.toISOString() })) };
  }

  async offersList(tenantId: string, user: JwtUser) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.offers);
    assertAgencyManager(user, "see all shift offers");
    return { items: await this.prisma.shiftOffer.findMany({ where: { tenantId }, orderBy: { startsAt: "desc" }, take: 200 }) };
  }

  /** First verified nurse in zone wins: the offer is claimed atomically, then the private-duty shift is booked for that nurse. */
  async offerAccept(tenantId: string, nurse: JwtUser, id: string) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.offers);
    const o = await this.prisma.shiftOffer.findFirst({ where: { id, tenantId } });
    if (!o) throw new NotFoundException("Offer not found");
    const verified = await this.prisma.clinicianVerification.findFirst({ where: { userId: nurse.userId, tenantId, status: VerificationStatus.VERIFIED }, select: { id: true } });
    if (!verified) throw new ForbiddenException({ code: "NURSE_NOT_VERIFIED", message: "Only a verified nurse can take a shift" });
    if (o.zone && !(await this.myZones(tenantId, nurse.userId)).includes(o.zone)) throw new ForbiddenException({ code: "OUT_OF_ZONE", message: "This shift is outside your zones" });
    const claimed = await this.prisma.shiftOffer.updateMany({ where: { id, tenantId, status: "OPEN", expiresAt: { gt: new Date() } }, data: { status: "ACCEPTED", acceptedByNurseId: nurse.userId, acceptedAt: new Date() } });
    if (!claimed.count) throw new ConflictException({ code: "OFFER_TAKEN", message: "Another nurse took this shift, or it expired" });
    try {
      const shift = (await this.shifts.book(tenantId, nurse, { patientId: o.patientId, nurseId: nurse.userId, startsAt: o.startsAt.toISOString(), durationHours: o.durationHours })) as { id: string };
      await this.prisma.shiftOffer.update({ where: { id }, data: { shiftBookingId: shift.id } });
      await this.audit.recordEvent({ tenantId, actorId: nurse.userId, clinicId: null, action: "shift_offer.accepted", resource: "ShiftOffer", resourceId: id, metadata: { shiftBookingId: shift.id } });
      return { offerId: id, shiftBookingId: shift.id };
    } catch (e) {
      // the booking failed (calendar clash): give the offer back so another nurse can take it
      await this.prisma.shiftOffer.updateMany({ where: { id, acceptedByNurseId: nurse.userId, shiftBookingId: null }, data: { status: "OPEN", acceptedByNurseId: null, acceptedAt: null } });
      throw e;
    }
  }

  async offerCancel(tenantId: string, user: JwtUser, id: string) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.offers);
    assertAgencyManager(user, "cancel shift offers");
    const n = await this.prisma.shiftOffer.updateMany({ where: { id, tenantId, status: "OPEN" }, data: { status: "CANCELLED" } });
    if (!n.count) throw new ConflictException({ code: "OFFER_NOT_OPEN", message: "Only an open offer can be cancelled" });
    return { id, status: "CANCELLED" };
  }

  private async myZones(tenantId: string, userId: string): Promise<string[]> {
    const prof = await this.prisma.nurseRosterProfile.findFirst({ where: { tenantId, userId } }).catch(() => null);
    const z = (prof as { zones?: unknown } | null)?.zones;
    const home = await this.prisma.clinicianHomeSettings.findFirst({ where: { tenantId, clinicianId: userId }, select: { coverageDistrictIds: true } }).catch(() => null);
    return [...(Array.isArray(z) ? (z as string[]) : []), ...((home?.coverageDistrictIds as string[] | undefined) ?? [])];
  }

  // ---------------------------------------------------------------- N08 procedure checklists
  checklistDrafts() {
    return { cmoReviewed: false, note: "Built-in drafts are structure only; copy one into your agency's template, review it and publish it before use.", items: PROCEDURES.map((p) => ({ procedure: p, ...CHECKLIST_DRAFTS[p] })) };
  }

  async templateSave(tenantId: string, user: JwtUser, id: string | null, b: { procedure: string; titleEn: string; titleAr: string; items: L[]; fields?: Field[]; nextDueDays?: number | null; copiedFrom?: string }) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.checklists);
    assertAgencyManager(user, "author checklists");
    if (!(PROCEDURES as readonly string[]).includes(b.procedure)) throw new BadRequestException(`procedure must be one of ${PROCEDURES.join(", ")}`);
    const titleEn = trimText(b.titleEn, 120), titleAr = trimText(b.titleAr, 120);
    if (!titleEn || !titleAr) throw new BadRequestException("English and Arabic titles are required");
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 40 || b.items.some((i) => !trimText(i?.en, 300) || !trimText(i?.ar, 300))) throw new BadRequestException("1 to 40 items, each in English and Arabic");
    const fields = b.fields ?? [];
    if (fields.length > 10 || fields.some((f) => !/^[a-zA-Z][a-zA-Z0-9]{0,30}$/.test(f?.key ?? "") || !f.en || !f.ar || !["TEXT", "NUMBER", "DATE"].includes(f.kind))) throw new BadRequestException("fields: up to 10 { key, en, ar, kind TEXT | NUMBER | DATE }");
    if (b.nextDueDays != null && (!Number.isInteger(b.nextDueDays) || b.nextDueDays < 1 || b.nextDueDays > 365)) throw new BadRequestException("nextDueDays must be 1-365");
    const data = { procedure: b.procedure, titleEn, titleAr, itemsJson: b.items.map((i) => ({ en: trimText(i.en, 300), ar: trimText(i.ar, 300) })) as unknown as Prisma.InputJsonValue, detailFieldsJson: fields as unknown as Prisma.InputJsonValue, nextDueDays: b.nextDueDays ?? null };
    if (id) {
      const cur = await this.prisma.nurseChecklistTemplate.findFirst({ where: { id, tenantId } });
      if (!cur) throw new NotFoundException("Template not found");
      // a change to a published template is a new version (runs keep the version they used)
      return this.prisma.nurseChecklistTemplate.update({ where: { id }, data: { ...data, version: cur.status === "PUBLISHED" ? cur.version + 1 : cur.version, status: "DRAFT", publishedById: null } });
    }
    return this.prisma.nurseChecklistTemplate.create({ data: { tenantId, ...data, copiedFrom: b.copiedFrom ?? null, createdById: user.userId } });
  }

  async templatePublish(tenantId: string, user: JwtUser, id: string) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.checklists);
    assertAgencyManager(user, "publish checklists");
    const n = await this.prisma.nurseChecklistTemplate.updateMany({ where: { id, tenantId, status: "DRAFT" }, data: { status: "PUBLISHED", publishedById: user.userId } });
    if (!n.count) throw new ConflictException({ code: "TEMPLATE_NOT_DRAFT", message: "Only a draft can be published" });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "checklist_template.published", resource: "NurseChecklistTemplate", resourceId: id });
    return this.prisma.nurseChecklistTemplate.findUniqueOrThrow({ where: { id } });
  }

  async templates(tenantId: string, status?: string) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.checklists);
    return { items: await this.prisma.nurseChecklistTemplate.findMany({ where: { tenantId, ...(status ? { status } : { status: { not: "RETIRED" } }) }, orderBy: [{ procedure: "asc" }, { titleEn: "asc" }] }) };
  }

  /** Run a published checklist for a patient: every item answered, required details filled, the next change date computed from the template. */
  async runChecklist(tenantId: string, user: JwtUser, b: { templateId: string; patientId: string; appointmentId?: string; items: { done: boolean; note?: string }[]; details?: Record<string, string | number>; clientRef?: string }) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.checklists);
    assertClinicalWriter(user);
    if (b.clientRef) {
      const dup = await this.prisma.procedureChecklistRun.findUnique({ where: { clientRef: b.clientRef } });
      if (dup) return dup;
    }
    const tpl = await this.prisma.nurseChecklistTemplate.findFirst({ where: { id: b.templateId, tenantId } });
    if (!tpl) throw new NotFoundException("Checklist not found");
    if (tpl.status !== "PUBLISHED") throw new ConflictException({ code: "TEMPLATE_NOT_PUBLISHED", message: "Only a published checklist can be used" });
    const p = await this.prisma.patient.findFirst({ where: { id: b.patientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!p) throw new NotFoundException("Patient not found");
    const items = tpl.itemsJson as unknown as L[];
    if (!Array.isArray(b.items) || b.items.length !== items.length) throw new BadRequestException(`Answer all ${items.length} items`);
    const undone = b.items.filter((i) => !i.done && !trimText(i.note, 300));
    if (undone.length) throw new BadRequestException({ code: "ITEM_NOT_DONE_WITHOUT_NOTE", message: "An item not done needs a note saying why" });
    const fields = tpl.detailFieldsJson as unknown as Field[];
    const details: Record<string, string | number> = {};
    for (const f of fields) {
      const v = b.details?.[f.key];
      if (v === undefined || v === "") throw new BadRequestException(`${f.en} is required`);
      if (f.kind === "NUMBER" && (typeof v !== "number" || !Number.isFinite(v))) throw new BadRequestException(`${f.en} must be a number`);
      if (f.kind === "DATE" && Number.isNaN(Date.parse(String(v)))) throw new BadRequestException(`${f.en} must be a date`);
      details[f.key] = typeof v === "string" ? v.slice(0, 120) : v;
    }
    const nextDueOn = tpl.nextDueDays ? new Date(Date.now() + tpl.nextDueDays * 86_400_000) : null;
    const run = await this.prisma.procedureChecklistRun.create({ data: { tenantId, patientId: b.patientId, appointmentId: b.appointmentId ?? null, template: tpl.id, templateVersion: tpl.version, itemsJson: items.map((it, k) => ({ ...it, done: b.items[k]!.done, note: trimText(b.items[k]!.note, 300) || undefined })) as unknown as Prisma.InputJsonValue, detailsJson: details, status: "COMPLETED", nextDueOn, performedById: user.userId, completedAt: new Date(), clientRef: b.clientRef ?? null } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "procedure_checklist.completed", resource: "ProcedureChecklistRun", resourceId: run.id, metadata: { procedure: tpl.procedure, version: tpl.version } });
    return run;
  }

  /** Per patient: checklists done and what is due next (catheter, cannula, NG tube changes). */
  async checklistHistory(tenantId: string, patientId: string) {
    await this.gate(tenantId, NURSE_SHOULD_FLAGS.checklists);
    const runs = await this.prisma.procedureChecklistRun.findMany({ where: { tenantId, patientId }, orderBy: { startedAt: "desc" }, take: 100 });
    const tpls = await this.prisma.nurseChecklistTemplate.findMany({ where: { tenantId, id: { in: [...new Set(runs.map((r) => r.template))] } }, select: { id: true, procedure: true, titleEn: true, titleAr: true } });
    const latestDue = new Map<string, Date>();
    for (const r of runs) if (r.nextDueOn && !latestDue.has(r.template)) latestDue.set(r.template, r.nextDueOn);
    return {
      items: runs.map((r) => ({ id: r.id, template: tpls.find((x) => x.id === r.template) ?? null, version: r.templateVersion, details: r.detailsJson, nextDueOn: r.nextDueOn?.toISOString().slice(0, 10) ?? null, completedAt: r.completedAt?.toISOString() ?? null })),
      due: [...latestDue.entries()].map(([tid, d]) => ({ template: tpls.find((x) => x.id === tid) ?? null, dueOn: d.toISOString().slice(0, 10), overdue: d.getTime() < Date.now() })),
    };
  }

  // ---------------------------------------------------------------- N10 doctor-order photo and agency timesheet
  /** N10 — attach the photo (or PDF scan) of the doctor's paper order to a PHOTO_UPLOAD order, from the web or the phone (flag nurse.mar). */
  async orderPhoto(tenantId: string, user: JwtUser, orderId: string, file: { buffer?: Buffer } | undefined) {
    await this.gate(tenantId, "nurse.mar");
    assertClinicalWriter(user);
    const o = await this.prisma.doctorOrder.findFirst({ where: { id: orderId, tenantId } });
    if (!o) throw new NotFoundException("Order not found");
    if (o.source !== "PHOTO_UPLOAD") throw new ConflictException({ code: "NOT_A_PAPER_ORDER", message: "Only a paper order takes a photo" });
    const stored = await storeClinicalMedia(this.storage, tenantId, "DOCUMENT", file);
    await this.prisma.doctorOrder.update({ where: { id: o.id }, data: { documentKey: stored.key } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "doctor_order.photo_attached", resource: "DoctorOrder", resourceId: o.id, metadata: { contentType: stored.contentType, sizeBytes: stored.sizeBytes } });
    return { orderId: o.id, contentType: stored.contentType, sizeBytes: stored.sizeBytes };
  }

  async orderPhotoRead(tenantId: string, orderId: string) {
    await this.gate(tenantId, "nurse.mar");
    const o = await this.prisma.doctorOrder.findFirst({ where: { id: orderId, tenantId }, select: { documentKey: true } });
    if (!o?.documentKey || !o.documentKey.startsWith(`${tenantId}/`)) throw new NotFoundException("No photo for this order");
    return readClinicalMedia(this.storage, tenantId, o.documentKey);
  }

  /**
   * N10 — agency timesheet for a month (manager only, Nurse edition): one CSV row per completed shift and a per-nurse total of shift hours (from check-in to
   * check-out) and finished home visits. Staff names only; no patient names, addresses or clinical content.
   */
  async timesheet(tenantId: string, user: JwtUser, month: string) {
    await assertNurseEdition(this.prisma, tenantId, "Timesheets");
    assertAgencyManager(user, "export timesheets");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? "")) throw new BadRequestException("month must be YYYY-MM");
    const from = new Date(`${month}-01T00:00:00Z`);
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    const [shifts, visits] = await Promise.all([
      this.prisma.shiftBooking.findMany({ where: { tenantId, status: "COMPLETED", checkOutAt: { gte: from, lt: to } }, orderBy: [{ nurseId: "asc" }, { startsAt: "asc" }] }),
      this.prisma.homeVisit.groupBy({ by: ["clinicianId"], where: { tenantId, state: "FINISHED", finishedAt: { gte: from, lt: to } }, _count: true }),
    ]);
    const ids = [...new Set([...shifts.map((x) => x.nurseId), ...visits.map((v) => v.clinicianId).filter((x): x is string => Boolean(x))])];
    const users = await this.prisma.user.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, displayName: true } });
    const name = (id: string) => (users.find((u) => u.id === id)?.displayName ?? id).replace(/[",\n]/g, " ");
    const hours = (s: { checkInAt: Date | null; checkOutAt: Date | null; durationHours: number }) => (s.checkInAt && s.checkOutAt ? Math.round(((s.checkOutAt.getTime() - s.checkInAt.getTime()) / 3_600_000) * 100) / 100 : s.durationHours);
    const lines = ["nurse,date,start,end,planned_hours,worked_hours"];
    for (const s of shifts) lines.push([name(s.nurseId), s.startsAt.toISOString().slice(0, 10), s.checkInAt?.toISOString() ?? "", s.checkOutAt?.toISOString() ?? "", s.durationHours, hours(s)].join(","));
    lines.push("", "nurse,total_shift_hours,finished_home_visits");
    for (const id of ids) lines.push([name(id), shifts.filter((x) => x.nurseId === id).reduce((a, x) => a + hours(x), 0).toFixed(2), visits.find((v) => v.clinicianId === id)?._count ?? 0].join(","));
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "timesheet.exported", resource: "Tenant", resourceId: tenantId, metadata: { month, rows: shifts.length } });
    return lines.join("\n") + "\n";
  }

  // ---------------------------------------------------------------- staff app field photos (wc-staff-app)
  /** Field module scope: NURSE-edition organisations and organisations that enabled pack_physio. A general clinic gets 403 FIELD_SCOPE_REQUIRED (no change). */
  private async assertFieldScope(tenantId: string) {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { edition: true } });
    if (t?.edition === "NURSE") return;
    if ((await activePacksFor(this.prisma, tenantId)).includes("pack_physio")) return;
    throw new ForbiddenException({ code: "FIELD_SCOPE_REQUIRED", message: "Field photos are for the Nurse edition and the physiotherapy pack" });
  }

  /** A photo taken during the visit by its assigned clinician, with the patient's consent; bytes outside the database (S26 rules), never logged. */
  async visitPhotoAdd(tenantId: string, user: JwtUser, appointmentId: string, b: { kind?: string; consent?: unknown; clientRef?: string }, file: { buffer?: Buffer } | undefined) {
    await this.assertFieldScope(tenantId);
    const a = await this.myVisit(tenantId, user, appointmentId);
    if (b.consent !== true && b.consent !== "true") throw new BadRequestException({ code: "CONSENT_REQUIRED", message: "Record the patient's consent before taking a photo" });
    const kind = b.kind === "WOUND" ? "WOUND" : b.kind === "OTHER" ? "OTHER" : null;
    if (!kind) throw new BadRequestException("kind must be WOUND or OTHER");
    if (b.clientRef) {
      const dup = await this.prisma.visitPhoto.findUnique({ where: { clientRef: b.clientRef } });
      if (dup) {
        if (dup.tenantId !== tenantId || dup.appointmentId !== appointmentId) throw new ConflictException({ code: "CLIENT_REF_REUSED", message: "Idempotency-Key already used" });
        return { id: dup.id, replayed: true };
      }
    }
    const stored = await storeClinicalMedia(this.storage, tenantId, "CLINICAL_PHOTO", file);
    const row = await this.prisma.visitPhoto.create({ data: { tenantId, appointmentId, patientId: a.patientId, kind, key: stored.key, contentType: stored.contentType, sizeBytes: stored.sizeBytes, sha256: stored.sha256, consentAt: new Date(), takenById: user.userId, clientRef: b.clientRef ?? null } }).catch(async (e: unknown) => {
      if (b.clientRef && (e as { code?: string })?.code === "P2002") return this.prisma.visitPhoto.findUniqueOrThrow({ where: { clientRef: b.clientRef } });
      throw e;
    });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: a.clinicId, action: "visit_photo.added", resource: "VisitPhoto", resourceId: row.id, metadata: { kind, sizeBytes: stored.sizeBytes } });
    return { id: row.id, replayed: false };
  }

  async visitPhotos(tenantId: string, user: JwtUser, appointmentId: string) {
    await this.assertFieldScope(tenantId);
    const a = await this.prisma.appointment.findFirst({ where: { id: appointmentId, tenantId }, select: { clinicianId: true } });
    if (!a) throw new NotFoundException("Visit not found");
    if (a.clinicianId !== user.userId && !isAgencyManager(user)) throw new ForbiddenException("This visit is not assigned to you");
    const rows = await this.prisma.visitPhoto.findMany({ where: { tenantId, appointmentId }, orderBy: { createdAt: "asc" } });
    return { items: rows.map((r) => ({ id: r.id, kind: r.kind, contentType: r.contentType, sizeBytes: r.sizeBytes, createdAt: r.createdAt.toISOString() })) };
  }

  async visitPhotoRead(tenantId: string, user: JwtUser, appointmentId: string, photoId: string) {
    await this.visitPhotos(tenantId, user, appointmentId);
    const r = await this.prisma.visitPhoto.findFirst({ where: { id: photoId, tenantId, appointmentId } });
    if (!r) throw new NotFoundException("Photo not found");
    return { stream: await readClinicalMedia(this.storage, tenantId, r.key), contentType: r.contentType };
  }

  // ---------------------------------------------------------------- S25 route planning (nurse.route_planning)
  /**
   * S25 — suggest the order of a day's home visits per nurse with the shared engines route planner (cheapest insertion + 2-opt, time windows from the booked
   * times, straight-line travel estimate: maps stay mock). Read-only: nothing is moved or reassigned. Visits without a pinned location are listed, never dropped.
   */
  async routePlan(tenantId: string, user: JwtUser, date: string) {
    await this.gate(tenantId, "nurse.route_planning");
    if (!isHomeVisitDispatcher(user)) throw new ForbiddenException({ code: "DISPATCHER_REQUIRED", message: "Only a dispatcher or manager plans routes" });
    const clinic = await this.prisma.clinic.findFirst({ where: { tenantId }, select: { id: true, timezone: true } });
    const tz = clinic?.timezone ?? "Africa/Cairo";
    const day = DateTime.fromISO(date ?? "", { zone: tz }).startOf("day");
    if (!day.isValid) throw new BadRequestException("date must be YYYY-MM-DD");
    const visits = await this.prisma.homeVisit.findMany({ where: { tenantId, plannedStartsAt: { gte: day.toJSDate(), lt: day.plus({ days: 1 }).toJSDate() }, state: { notIn: ["CANCELLED"] } }, orderBy: { plannedStartsAt: "asc" } });
    const minutes = (d: Date) => Math.round(DateTime.fromJSDate(d, { zone: tz }).diff(day, "minutes").minutes);
    const noLocation: string[] = [];
    const stopsByNurse = new Map<string, routePlanner.Stop[]>();
    for (const v of visits) {
      const a = decryptVisitAddress(v.addressCiphertext, tenantId);
      if (a?.lat == null || a?.lng == null || !v.clinicianId) { noLocation.push(v.id); continue; }
      const start = minutes(v.plannedStartsAt);
      const service = Math.max(15, Math.round((v.plannedEndsAt.getTime() - v.plannedStartsAt.getTime()) / 60_000));
      const list = stopsByNurse.get(v.clinicianId) ?? [];
      list.push({ stopRef: v.id, at: { lat: a.lat, lng: a.lng }, serviceMinutes: service, window: { from: Math.max(0, start - 30), to: Math.min(1440, start + 30) } });
      stopsByNurse.set(v.clinicianId, list);
    }
    const matrix = routePlanner.estimatedMatrix();
    const routes = [];
    const unassigned: { stopRef: string; reason: string }[] = noLocation.map((x) => ({ stopRef: x, reason: "NO_LOCATION" }));
    for (const [nurseId, stops] of stopsByNurse) {
      const plan = await routePlanner.planRoutes([{ workerRef: nurseId, start: stops[0]!.at, shift: { from: 0, to: 1440 } }], stops, matrix);
      for (const r of plan.routes) routes.push({ nurseId: r.workerRef, travelMinutes: r.travelMinutes, visits: r.visits.map((x) => ({ visitId: x.stopRef, arrive: day.plus({ minutes: x.arrive }).toISO(), travelMinutes: x.travelMinutes, waitMinutes: x.waitMinutes })) });
      unassigned.push(...plan.unassigned);
    }
    return { date: day.toISODate(), basis: matrix.basis, routes, unassigned };
  }
}

