import { BadRequestException, ConflictException, ForbiddenException, HttpException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { Gender, PatientAcquisitionChannel, Prisma } from "@prisma/client";
import { rankCandidates, type PatientRecord } from "@kiorly/patient-identity";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { fetchPatientListClinicScopeIds } from "../common/clinic-scope";
import { CreatePatientDto } from "../patients/create-patient.dto.contract";
import { IdentityMatchService, withLinkingGateFields, type IdentityMatchCandidate } from "../patient-identity/identity-match.service";
import { IdentityRateLimiter } from "../patient-identity/identity-rate-limiter.service";
import { maskedIdentifiers, toIdentityRecord } from "../patient-identity/identity-core.contract";
import { PatientsService } from "../patients/patients.service";
import { PrismaService } from "../prisma/prisma.service";
import type { PassportConfirmDto, PassportRedeemDto } from "./passport.dto";
import { MARKETPLACE_PASSPORT_CLIENT, type MarketplacePassportClient, type PassportField, type PassportGranted, type PassportRefusalCode, type PassportReleasedFields } from "./kiorly-passport.client";
import { PASSPORT_REF_SYSTEM, PASSPORT_REQUESTED_FIELDS, PASSPORT_SCAN_TTL_MS } from "./onboarding-config";

const REFUSAL_HTTP: Record<PassportRefusalCode, number> = {
  PASSPORT_TOKEN_INVALID: 400, PASSPORT_TOKEN_EXPIRED: 410, PASSPORT_TOKEN_REPLAYED: 409, PASSPORT_TOKEN_REVOKED: 403, PASSPORT_WRONG_SCOPE: 403,
  PASSPORT_WRONG_PURPOSE: 403, PASSPORT_SUBJECT_UNAVAILABLE: 403, PASSPORT_GRANT_REQUIRED: 403, PARTNER_RATE_LIMITED: 429, PASSPORT_UNAVAILABLE: 503,
};
const REFUSAL_TEXT: Record<PassportRefusalCode, string> = {
  PASSPORT_TOKEN_INVALID: "This code is not a valid Health Passport code",
  PASSPORT_TOKEN_EXPIRED: "This code has expired. Ask the patient to show a fresh one",
  PASSPORT_TOKEN_REPLAYED: "This code was already used. Ask the patient to show a fresh one",
  PASSPORT_TOKEN_REVOKED: "The patient cancelled this code. Ask the patient to show a fresh one",
  PASSPORT_WRONG_SCOPE: "This code was issued for a different provider",
  PASSPORT_WRONG_PURPOSE: "This code was issued for a different purpose",
  PASSPORT_SUBJECT_UNAVAILABLE: "This person's passport is no longer available",
  PASSPORT_GRANT_REQUIRED: "The patient has not shared their details with this clinic yet",
  PARTNER_RATE_LIMITED: "Too many scans. Wait a moment and try again",
  PASSPORT_UNAVAILABLE: "The Kiorly Health Passport is not available right now",
};
export const passportRefusal = (code: PassportRefusalCode, retryAfterSec?: number): HttpException =>
  new HttpException({ statusCode: REFUSAL_HTTP[code], code, message: REFUSAL_TEXT[code], ...(retryAfterSec ? { retryAfterSec } : {}) }, REFUSAL_HTTP[code]);

const clean = (s?: string | null) => (s ?? "").replace(/\s+/g, " ").trim();
export function splitName(full?: string): { first: string; last: string } {
  const parts = clean(full).split(" ").filter(Boolean);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}
const GENDER: Record<string, Gender> = { MALE: Gender.M, FEMALE: Gender.F };

/** What the released fields look like as a registration draft. Nothing is invented: an absent field stays absent; the Arabic and English names are never copied into each other. */
export function draftFromReleased(f: PassportReleasedFields) {
  const ar = splitName(f.name?.ar), en = splitName(f.name?.en);
  return {
    nameAr: clean(f.name?.ar) || undefined, nameEn: clean(f.name?.en) || undefined,
    firstNameAr: ar.first || undefined, lastNameAr: ar.last || undefined, firstNameEn: en.first || undefined, lastNameEn: en.last || undefined,
    dob: f.dob, gender: f.sex ? GENDER[f.sex] : undefined, phone: f.phone, nationalIdLast4: f.nationalIdLast4, nationalId: f.nationalIdFull,
  };
}
export type PassportDraft = ReturnType<typeof draftFromReleased>;

const REQUIRED_FOR_CREATE = ["firstNameEn", "lastNameEn", "firstNameAr", "lastNameAr", "phone", "gender"] as const;
export const missingForCreate = (d: Partial<Record<(typeof REQUIRED_FOR_CREATE)[number], unknown>>): string[] => REQUIRED_FOR_CREATE.filter((k) => !d[k]);

type ScanRow = Prisma.PassportScanGetPayload<Record<string, never>>;

@Injectable()
export class PassportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly match: IdentityMatchService,
    private readonly patients: PatientsService,
    private readonly limiter: IdentityRateLimiter,
    private readonly audit: AuditService,
    @Inject(MARKETPLACE_PASSPORT_CLIENT) private readonly client: MarketplacePassportClient,
  ) {}

  /** Released fields older than the scan window are scrubbed (data minimisation); done lazily on every call, per tenant. */
  private async scrubExpired(tenantId: string): Promise<void> {
    await this.prisma.passportScan.updateMany({
      where: { tenantId, expiresAt: { lt: new Date() }, OR: [{ payload: { not: Prisma.DbNull } }, { status: { in: ["PENDING_PATIENT_APPROVAL", "RELEASED"] } }] },
      data: { payload: Prisma.DbNull, status: "EXPIRED" },
    });
  }

  private async load(tenantId: string, user: JwtUser, id: string): Promise<ScanRow> {
    const row = await this.prisma.passportScan.findFirst({ where: { id, tenantId, userId: user.userId } });
    if (!row) throw new NotFoundException({ code: "PASSPORT_SCAN_NOT_FOUND", message: "Scan not found" });
    return row;
  }

  async redeem(tenantId: string, user: JwtUser, body: PassportRedeemDto) {
    await this.limiter.enforce(`pid-passport:u:${user.userId}`, 20, 60_000);
    await this.limiter.enforce(`pid-passport:t:${tenantId}`, 120, 60_000);
    await this.scrubExpired(tenantId);
    if (body.clinicId) {
      const scope = await fetchPatientListClinicScopeIds(this.prisma, tenantId, user);
      const ok = await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId }, select: { id: true } });
      if (!ok || (scope !== null && !scope.includes(body.clinicId))) throw new ForbiddenException("This branch is outside your scope");
    }
    const requested = [...PASSPORT_REQUESTED_FIELDS] as PassportField[];
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
    const r = await this.client.redeem({ tenantId, token: body.token.trim(), requestedFields: requested, purpose: body.workflow === "check_in" ? "CHECK_IN" : undefined, providerName: tenant?.name });
    if (r.kind === "REFUSED") {
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: body.clinicId ?? null, action: "PASSPORT_SCAN_REFUSED", resource: "PassportScan", resourceId: null, metadata: { code: r.code, workflow: body.workflow } });
      throw passportRefusal(r.code, r.code === "PARTNER_RATE_LIMITED" ? 30 : undefined);
    }
    const expiresAt = new Date(Date.now() + PASSPORT_SCAN_TTL_MS);
    if (r.kind === "PENDING") {
      const scan = await this.prisma.passportScan.create({ data: { tenantId, clinicId: body.clinicId ?? null, userId: user.userId, workflow: body.workflow, status: "PENDING_PATIENT_APPROVAL", kiorexApprovalId: r.approvalId, grantedFields: [], expiresAt: new Date(Math.min(expiresAt.getTime(), Date.parse(r.expiresAt) || expiresAt.getTime())) } });
      await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: body.clinicId ?? null, action: "PASSPORT_SCAN_STARTED", resource: "PassportScan", resourceId: scan.id, metadata: { workflow: body.workflow, status: "PENDING_PATIENT_APPROVAL" } });
      return { approvalRef: scan.id, status: "PENDING_PATIENT_APPROVAL" as const, expiresAt: scan.expiresAt.toISOString(), pollAfterSeconds: r.pollAfterSeconds };
    }
    const scan = await this.prisma.passportScan.create({ data: { tenantId, clinicId: body.clinicId ?? null, userId: user.userId, workflow: body.workflow, status: "RELEASED", grantedFields: r.grantedFields, kiorexPatientRef: r.kiorexPatientRef, payload: r.fields as Prisma.InputJsonValue, expiresAt } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: body.clinicId ?? null, action: "PASSPORT_SCAN_STARTED", resource: "PassportScan", resourceId: scan.id, metadata: { workflow: body.workflow, status: "RELEASED" } });
    return this.releasedView(tenantId, user, scan, r);
  }

  async poll(tenantId: string, user: JwtUser, approvalRef: string) {
    await this.limiter.enforce(`pid-passport-poll:u:${user.userId}`, 90, 60_000);
    await this.scrubExpired(tenantId);
    const scan = await this.load(tenantId, user, approvalRef);
    if (scan.status === "RELEASED") return this.releasedView(tenantId, user, scan);
    if (scan.status === "CONFIRMED") return { approvalRef: scan.id, status: "CONFIRMED" as const, outcome: scan.outcome, patientId: scan.confirmedPatientId };
    if (scan.status !== "PENDING_PATIENT_APPROVAL") return { approvalRef: scan.id, status: scan.status };
    if (!scan.kiorexApprovalId) return { approvalRef: scan.id, status: "FAILED" as const };
    const p = await this.client.poll({ tenantId, approvalId: scan.kiorexApprovalId });
    if (p.kind === "PENDING") return { approvalRef: scan.id, status: "PENDING_PATIENT_APPROVAL" as const, expiresAt: scan.expiresAt.toISOString(), pollAfterSeconds: p.pollAfterSeconds };
    if (p.kind === "GRANTED") {
      const claimed = await this.prisma.passportScan.updateMany({ where: { id: scan.id, status: "PENDING_PATIENT_APPROVAL" }, data: { status: "RELEASED", grantedFields: p.grantedFields, kiorexPatientRef: p.kiorexPatientRef, payload: p.fields as Prisma.InputJsonValue } });
      const fresh = await this.load(tenantId, user, approvalRef);
      // the platform releases the data ONCE: if a parallel poll got it first, we read it from the row it stored
      if (claimed.count === 0 && fresh.status !== "RELEASED") return { approvalRef: scan.id, status: fresh.status };
      return this.releasedView(tenantId, user, fresh, claimed.count === 1 ? p : undefined);
    }
    if (p.kind === "REFUSED") { throw passportRefusal(p.code); }
    const terminal = p.kind === "NOT_FOUND" ? "FAILED" : p.kind === "ALREADY_DELIVERED" ? "FAILED" : p.kind;
    await this.prisma.passportScan.updateMany({ where: { id: scan.id, status: "PENDING_PATIENT_APPROVAL" }, data: { status: terminal } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: scan.clinicId, action: "PASSPORT_SCAN_ENDED", resource: "PassportScan", resourceId: scan.id, metadata: { status: terminal, kiorexStatus: p.kind } });
    return { approvalRef: scan.id, status: terminal };
  }

  /** Match candidates for released fields: the per-provider reference is an external id (strong), the rest is the ordinary name/DOB/phone evidence (never verifies alone). */
  private async matchReleased(tenantId: string, user: JwtUser, ref: string, f: PassportReleasedFields) {
    const draft = draftFromReleased(f);
    const country = await this.match.marketCountry(tenantId);
    const scopeIds = await fetchPatientListClinicScopeIds(this.prisma, tenantId, user);
    const query: PatientRecord = this.match.toQueryRecord({ nationalId: draft.nationalId, phone: draft.phone, nameAr: draft.nameAr, nameEn: draft.nameEn, dob: draft.dob, sex: f.sex === "MALE" ? "male" : f.sex === "FEMALE" ? "female" : undefined }, country);
    query.externalIds = [{ system: PASSPORT_REF_SYSTEM, value: ref }];
    const found = await this.prisma.patientExternalRef.findFirst({ where: { tenantId, system: PASSPORT_REF_SYSTEM, value: ref }, select: { patientId: true } });
    const rows = await this.match.retrieve(tenantId, { nationalId: draft.nationalId, phone: draft.phone, nameAr: draft.nameAr, nameEn: draft.nameEn }, scopeIds);
    let refOutOfScope = false;
    if (found && !rows.some((r) => r.id === found.patientId)) {
      const own = await this.prisma.patient.findFirst({
        where: { id: found.patientId, tenantId, deletedAt: null, ...(scopeIds ? { OR: [{ homeBranchId: { in: scopeIds } }, { encounters: { some: { clinicId: { in: scopeIds } } } }] } : {}) },
        select: { id: true, mrn: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true, dob: true, gender: true, phone: true, nationalId: true },
      });
      if (own) rows.push(own); else refOutOfScope = true;
    }
    const records = rows.map((r) => ({ ...toIdentityRecord(r, country), ...(found && r.id === found.patientId ? { externalIds: [{ system: PASSPORT_REF_SYSTEM, value: ref }] } : {}) }));
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ranked = rankCandidates(query, records, undefined, { now: new Date() }).filter((m) => m.outcome !== "NO_MATCH" && m.outcome !== "INSUFFICIENT_INFO").slice(0, 5);
    const candidates: IdentityMatchCandidate[] = ranked.map((m) => {
      const r = byId.get(m.candidateId)!;
      return withLinkingGateFields({
        patientId: r.id, mrn: r.mrn, fullNameEn: `${r.firstNameEn} ${r.lastNameEn}`.trim(), fullNameAr: r.firstNameAr || r.lastNameAr ? `${r.firstNameAr ?? ""} ${r.lastNameAr ?? ""}`.trim() : null,
        birthYear: r.dob ? r.dob.getUTCFullYear() : null, sex: r.gender, nationalIdMasked: maskedIdentifiers(r).nationalIdMasked, phoneMasked: maskedIdentifiers(r).phoneMasked,
        outcome: m.outcome, score: m.score, reasons: m.reasons.filter((x) => x.result !== "missing").map((x) => ({ attribute: x.attribute, result: x.result, ...(x.similarity !== undefined ? { similarity: x.similarity } : {}) })),
      });
    });
    return { outcome: candidates[0]?.outcome ?? "NO_MATCH", candidates, refAlreadyLinked: Boolean(found), refOutOfScope, draft };
  }

  private async releasedView(tenantId: string, user: JwtUser, scan: ScanRow, fresh?: PassportGranted) {
    const fields = (scan.payload ?? {}) as PassportReleasedFields;
    const m = await this.matchReleased(tenantId, user, scan.kiorexPatientRef!, fields);
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: scan.clinicId, action: "PASSPORT_SCAN_RELEASED", resource: "PassportScan", resourceId: scan.id, metadata: { grantedFields: scan.grantedFields, candidateCount: m.candidates.length, outcome: m.outcome } });
    return {
      approvalRef: scan.id, status: "RELEASED" as const, expiresAt: scan.expiresAt.toISOString(), grantedFields: scan.grantedFields,
      notGrantedFields: fresh?.notGrantedFields ?? PASSPORT_REQUESTED_FIELDS.filter((f) => !scan.grantedFields.includes(f)),
      match: { outcome: m.outcome, candidates: m.candidates, refAlreadyLinked: m.refAlreadyLinked, refOutOfScope: m.refOutOfScope, formatCheckOnly: true as const },
      draft: m.draft, missingForCreate: missingForCreate(m.draft),
      /** Nothing was created or linked: staff confirm with POST /patients/passport/confirm. */
      autoActions: "NONE" as const,
    };
  }

  /** Staff decision. `create` goes through the normal create path (all its checks, MRN generated); `link` only stores the external reference. Neither ever merges. */
  async confirm(tenantId: string, user: JwtUser, body: PassportConfirmDto) {
    await this.scrubExpired(tenantId);
    const scan = await this.load(tenantId, user, body.approvalRef);
    if (scan.status === "CONFIRMED") throw new ConflictException({ code: "PASSPORT_SCAN_ALREADY_CONFIRMED", message: "This scan was already confirmed" });
    if (scan.status !== "RELEASED" || !scan.payload || !scan.kiorexPatientRef) throw new BadRequestException({ code: "PASSPORT_SCAN_NOT_RELEASED", message: "The patient has not released their details (or the scan expired)" });
    if (body.action === "link" && !body.patientId) throw new BadRequestException({ code: "PATIENT_ID_REQUIRED", message: "action=link needs patientId" });
    const ref = scan.kiorexPatientRef;
    // claim first so two staff cannot both act on one scan
    const claimed = await this.prisma.passportScan.updateMany({ where: { id: scan.id, status: "RELEASED" }, data: { status: "CONFIRMED", confirmedAt: new Date(), outcome: body.action } });
    if (claimed.count !== 1) throw new ConflictException({ code: "PASSPORT_SCAN_ALREADY_CONFIRMED", message: "This scan was already confirmed" });
    let patientId: string;
    try {
      if (body.action === "link") {
        const p = await this.patients.getById(tenantId, body.patientId!, user); // tenant and branch scoped; 404 otherwise
        patientId = p.id;
        await this.storeRef(tenantId, user, patientId, ref);
      } else {
        const holder = await this.prisma.patientExternalRef.findFirst({ where: { tenantId, system: PASSPORT_REF_SYSTEM, value: ref }, select: { patientId: true } });
        if (holder) throw new ConflictException({ code: "PASSPORT_REF_ALREADY_LINKED", message: "This Health Passport is already linked to a patient in your organisation. Link to that patient instead of creating a new one" });
        const d = draftFromReleased(scan.payload as PassportReleasedFields);
        const o = body.overrides ?? {};
        const merged = { firstNameEn: o.firstNameEn ?? d.firstNameEn, lastNameEn: o.lastNameEn ?? d.lastNameEn, firstNameAr: o.firstNameAr ?? d.firstNameAr, lastNameAr: o.lastNameAr ?? d.lastNameAr, phone: o.phone ?? d.phone, gender: o.gender ?? d.gender };
        const missing = missingForCreate(merged);
        if (missing.length) throw new BadRequestException({ code: "PASSPORT_DRAFT_INCOMPLETE", message: "Some details the patient did not release are needed to register them", missing });
        const dto = Object.assign(new CreatePatientDto(), {
          ...merged, dob: d.dob, nationalId: d.nationalId, homeBranchId: o.homeBranchId ?? scan.clinicId ?? undefined,
          acquisitionChannel: o.acquisitionChannel ?? PatientAcquisitionChannel.KIOREX,
        });
        const created = await this.patients.create(tenantId, dto, user);
        patientId = created.id;
        await this.storeRef(tenantId, user, patientId, ref);
      }
    } catch (e) {
      // nothing was committed: put the scan back so staff can correct and retry
      await this.prisma.passportScan.updateMany({ where: { id: scan.id, status: "CONFIRMED", confirmedPatientId: null }, data: { status: "RELEASED", confirmedAt: null, outcome: null } });
      throw e;
    }
    await this.prisma.passportScan.update({ where: { id: scan.id }, data: { confirmedPatientId: patientId, payload: Prisma.DbNull } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: scan.clinicId, action: "PASSPORT_SCAN_CONFIRMED", resource: "PassportScan", resourceId: scan.id, metadata: { action: body.action, patientId, grantedFields: scan.grantedFields } });
    return { approvalRef: scan.id, status: "CONFIRMED" as const, action: body.action, patientId, created: body.action === "create" };
  }

  private async storeRef(tenantId: string, user: JwtUser, patientId: string, value: string): Promise<void> {
    const mine = await this.prisma.patientExternalRef.findFirst({ where: { patientId, system: PASSPORT_REF_SYSTEM }, select: { value: true } });
    if (mine) {
      if (mine.value === value) return; // already linked: idempotent
      throw new ConflictException({ code: "PATIENT_ALREADY_HAS_PASSPORT_LINK", message: "This patient is already linked to a different Health Passport" });
    }
    try {
      await this.prisma.patientExternalRef.create({ data: { tenantId, patientId, system: PASSPORT_REF_SYSTEM, value, createdByUserId: user.userId } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new ConflictException({ code: "PASSPORT_REF_ALREADY_LINKED", message: "This Health Passport is already linked to another patient" });
      throw e;
    }
  }
}
