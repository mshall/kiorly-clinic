import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { IdentityEventsService } from "../patient-identity/identity-events.service";
import { changedProfileFields } from "../patient-identity/identity-event-hooks.contract";
import { Gender, EncounterDocumentKind, PatientAcquisitionChannel, PatientAllergyCode, Prisma, UserRole } from "@prisma/client";
import { randomUUID } from "crypto";
import * as path from "node:path";
import type { JwtUser } from "../auth/jwt-user";
import { fetchPatientListClinicScopeIds, CLINIC_SCOPE_ROLES, fetchPhysicianNetworkClinicIds } from "../common/clinic-scope";
import { PatientDto } from "../common/dto/patient.dto";
import { PatientDocumentDto } from "../common/dto/patient-document.dto";
import {
  PatientClinicalDocumentItemDto,
  PatientClinicalDocumentsDto,
} from "../common/dto/patient-clinical-document.dto";
import { pickSortField, parseSortOrder } from "../common/list-sort";
import { paginate, parsePageParams } from "../common/pagination";
import { PrismaService } from "../prisma/prisma.service";
import { withdrawConsentsOnPatientRemoval } from "../compliance/consent-share-guard.service";
import {
  hasPatientAcquisitionInput,
  patientAcquisitionUpdateData,
  requirePatientAcquisition,
  validatePatientAcquisition,
} from "../common/patient-acquisition";
import { NidVerificationService } from "../provider-host/nid-verification.service";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../storage/upload-blob.storage";
import { DocumentProcessingService } from "../storage/processing/document-processing.service";
import { adjustTenantStorageBytes } from "../storage/processing/storage-usage";
import { sha256Hex } from "../free-forever/free-forever.service";
import { PatientAllergyDto } from "../common/dto/patient-allergy.dto";
import { normalizePatientAllergyInputs } from "../common/patient-allergies";
import type { CreatePatientDto } from "./dto/create-patient.dto";
import type { PatientAllergyInputDto } from "./dto/patient-allergy-input.dto";
import type { UpdatePatientDto } from "./dto/update-patient.dto";
import type { BulkDeletePatientsDto } from "./dto/bulk-delete-patients.dto";
import {
  classifyPatientDocumentDescription,
  NATIONAL_ID_CLINICAL_DOCUMENT_ID,
  patientCategoryToClinicalKind,
} from "./patient-document-category";
import { MIN_PHONE_DIGITS, normalizePhoneDigits } from "./patient-phone";
import { normalizePhoneToE164 } from "../common/phone-e164";
import {
  assertUploadSizeBytes,
  maxUploadBytesForMime,
  MAX_UPLOAD_BYTES,
  throwUploadDescriptionRequired,
  throwUploadFileRequired,
  throwUploadImagesOnly,
  throwUploadUnsupportedType,
} from "../common/upload-errors";
import type { PatientPhoneConflictDto, PatientPhoneConflictPatientDto } from "./dto/patient-phone-conflict.dto";
import { hasAnyRole, hasAnyRoleInSet, hasRole } from "../common/effective-roles";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { PATIENT_MUTATE_ROLES } from "../user-nav-tabs/nav-tab-module-roles";
import { assertEncounterWritable } from "../common/encounter-lock";
import { AuditService } from "../audit/audit.service";
import { STAFF_SHARED_PHONE_CONFIRMED } from "../patient-identity/identity-core.contract";
import { sharedPhoneOverrideAllowed } from "../patient-identity/shared-phone-override.contract";
import { guardNationalId, type NationalIdDecoded } from "../patient-identity/national-id.guard.contract";
import { assertIdentityNotRemoved } from "../patient-identity/registration-guard.contract";
import { registrationProvenance } from "../patient-identity/registration-provenance.contract";
import { assertPatientInClinicScope, assertPatientVisibleToUser } from "./patient-visibility";

const MAX_PATIENT_DOC_BYTES = MAX_UPLOAD_BYTES;
const ALLOWED_PATIENT_DOC_MIME = new Set(["application/pdf", "image/jpeg", "image/png", "image/gif", "image/webp"]);

type PatientDocFile = { buffer: Buffer; originalname: string; mimetype: string; size: number };

function isPhysicianRole(role: UserRole | undefined): boolean {
  return role === UserRole.PHYSICIAN;
}

export interface PatientListQuery {
  search?: string;
  id?: string;
  mrn?: string;
  phone?: string;
  gender?: string;
  name?: string;
  nationalId?: string;
  page?: string;
  pageSize?: string;
  sortBy?: string;
  sortOrder?: string;
}

@Injectable()
export class PatientsService {
  private readonly logger = new Logger(PatientsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly uploads: UploadBlobStorage,
    private readonly navTabAccess: NavTabAccessService,
    private readonly documentProcessing: DocumentProcessingService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly identityEvents?: IdentityEventsService,
    @Optional() private readonly nidCheck?: NidVerificationService,
    @Optional() private readonly marketplaceAcquisition?: import("./marketplace-acquisition.service").MarketplaceAcquisitionService,
    @Optional() private readonly freeForever?: import("../free-forever/free-forever.service").FreeForeverService,
  ) {}

  /** Market code of the organisation (null when it has none). Drives the Egyptian National ID format guard. */
  private async tenantMarketCode(tenantId: string): Promise<string | null> {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { code: true } } } });
    return t?.market?.code ?? null;
  }

  /**
   * A phone that already belongs to a chart blocks creation (PHONE_IN_USE) unless staff confirm this is a DIFFERENT person on a shared phone
   * (`sharedPhoneConfirmed`) AND no chart on that phone has the same name (same name = same person: use the existing chart).
   */
  private async phoneClashOverridden(
    tenantId: string,
    phone: string,
    incoming: { firstNameEn?: string | null; lastNameEn?: string | null; firstNameAr?: string | null; lastNameAr?: string | null; gender?: string | null },
    confirmed: boolean | undefined,
    excludePatientId?: string,
  ): Promise<boolean> {
    if (confirmed !== true) return false;
    return sharedPhoneOverrideAllowed(this.prisma, tenantId, phone, incoming, excludePatientId);
  }

  private async recordSharedPhoneReview(tenantId: string, user: JwtUser, patientId: string, clinicId: string | null, existingId: string): Promise<void> {
    await this.audit?.recordEvent({
      tenantId,
      actorId: user.userId,
      clinicId,
      action: "PATIENT_DUPLICATE_REVIEW_FLAGGED",
      resource: "Patient",
      resourceId: patientId,
      metadata: { reasonCode: STAFF_SHARED_PHONE_CONFIRMED, existingPatientIds: [existingId], channel: "STAFF" },
    });
  }

  private mapDoc(d: {
    id: string;
    description: string;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: Date;
    qualityNote?: string | null;
    originalSizeBytes?: number | null;
    qualityUsed?: number | null;
    originalRelativePath?: string | null;
  }): PatientDocumentDto {
    const dto = new PatientDocumentDto();
    dto.id = d.id;
    dto.description = d.description;
    dto.originalFileName = d.originalFileName;
    dto.mimeType = d.mimeType;
    dto.sizeBytes = d.sizeBytes;
    dto.createdAt = d.createdAt.toISOString();
    dto.qualityNote = d.qualityNote ?? null;
    dto.originalSizeBytes = d.originalSizeBytes ?? null;
    dto.qualityUsed = d.qualityUsed ?? null;
    dto.originalAvailable = Boolean(d.originalRelativePath);
    return dto;
  }

  private map(
    p: {
    id: string;
    mrn: string;
    firstNameEn: string;
    lastNameEn: string;
    firstNameAr: string | null;
    lastNameAr: string | null;
    dob: Date | null;
    gender: string;
    phone: string;
    email: string | null;
    nationalId: string | null;
    nationalIdDocRelativePath?: string | null;
    acquisitionChannel?: PatientAcquisitionChannel | null;
    acquisitionReferralName?: string | null;
    acquisitionOtherDetail?: string | null;
    homeBranchId: string | null;
    isVip: boolean;
    needsChaperone: boolean;
    isSample?: boolean;
    profileComplete?: boolean;
    homeBranch: { nameEn: string } | null;
    documents?: {
      id: string;
      description: string;
      originalFileName: string;
      mimeType: string;
      sizeBytes: number;
      createdAt: Date;
    }[];
  },
    opts?: { includeDocuments?: boolean },
  ): PatientDto {
    const dto = new PatientDto();
    dto.id = p.id;
    dto.mrn = p.mrn;
    dto.firstNameEn = p.firstNameEn;
    dto.lastNameEn = p.lastNameEn;
    dto.firstNameAr = p.firstNameAr;
    dto.lastNameAr = p.lastNameAr;
    const dob = p.dob instanceof Date && !Number.isNaN(p.dob.getTime()) ? p.dob : null;
    if (p.dob != null && !dob) {
      this.logger.error(`Patient ${p.id} has invalid dob; fix data in DB`);
    }
    dto.dob = dob ? dob.toISOString().slice(0, 10) : null;
    dto.gender = p.gender as PatientDto["gender"];
    dto.phone = p.phone;
    dto.email = p.email;
    dto.nationalId = p.nationalId;
    dto.hasNationalIdDoc = Boolean(p.nationalIdDocRelativePath);
    dto.acquisitionChannel = p.acquisitionChannel ?? null;
    dto.acquisitionReferralName = p.acquisitionReferralName ?? null;
    dto.acquisitionOtherDetail = p.acquisitionOtherDetail ?? null;
    dto.homeBranch = p.homeBranch ? p.homeBranch.nameEn : null;
    dto.homeBranchId = p.homeBranchId;
    dto.isVip = p.isVip;
    dto.needsChaperone = p.needsChaperone;
    dto.isSample = p.isSample === true;
    dto.profileComplete = p.profileComplete !== false;
    if (opts?.includeDocuments && p.documents) {
      dto.documents = p.documents.map((d) => this.mapDoc(d));
    }
    return dto;
  }

  private buildWhere(tenantId: string, q: PatientListQuery, scopeClinicIds: string[] | null): Prisma.PatientWhereInput {
    const where: Prisma.PatientWhereInput = {
      tenantId,
      deletedAt: null,
    };
    const and: Prisma.PatientWhereInput[] = [];

    if (scopeClinicIds?.length) {
      and.push({
        OR: [{ homeBranchId: { in: scopeClinicIds } }, { encounters: { some: { clinicId: { in: scopeClinicIds } } } }],
      });
    }

    const broad = q.search?.trim() ?? "";
    if (broad.length > 0) {
      const tokens = broad.split(/\s+/).filter(Boolean);
      const insensitive = Prisma.QueryMode.insensitive;
      const tokenOr = (token: string): Prisma.PatientWhereInput => ({
        OR: [
          { id: { contains: token, mode: insensitive } },
          { mrn: { contains: token, mode: insensitive } },
          { firstNameEn: { contains: token, mode: insensitive } },
          { lastNameEn: { contains: token, mode: insensitive } },
          { firstNameAr: { contains: token, mode: insensitive } },
          { lastNameAr: { contains: token, mode: insensitive } },
          { phone: { contains: token, mode: insensitive } },
          { nationalId: { contains: token, mode: insensitive } },
        ],
      });
      if (tokens.length > 1) {
        const first = tokens[0]!;
        const last = tokens[tokens.length - 1]!;
        and.push({
          OR: [
            { AND: tokens.map((token) => tokenOr(token)) },
            {
              AND: [
                { firstNameEn: { contains: first, mode: "insensitive" } },
                { lastNameEn: { contains: last, mode: "insensitive" } },
              ],
            },
            {
              AND: [
                { firstNameAr: { contains: first, mode: "insensitive" } },
                { lastNameAr: { contains: last, mode: "insensitive" } },
              ],
            },
            {
              AND: [
                { firstNameEn: { contains: last, mode: "insensitive" } },
                { lastNameEn: { contains: first, mode: "insensitive" } },
              ],
            },
          ],
        });
      } else {
        and.push({
          OR: [
            { id: { contains: broad, mode: "insensitive" } },
            { mrn: { contains: broad, mode: "insensitive" } },
            { firstNameEn: { contains: broad, mode: "insensitive" } },
            { lastNameEn: { contains: broad, mode: "insensitive" } },
            { firstNameAr: { contains: broad, mode: "insensitive" } },
            { lastNameAr: { contains: broad, mode: "insensitive" } },
            { phone: { contains: broad, mode: "insensitive" } },
            { nationalId: { contains: broad, mode: "insensitive" } },
          ],
        });
      }
    }

    const patientId = q.id?.trim();
    if (patientId) and.push({ id: { contains: patientId, mode: "insensitive" } });

    const mrn = q.mrn?.trim();
    if (mrn) and.push({ mrn: { contains: mrn, mode: "insensitive" } });

    const phone = q.phone?.trim();
    if (phone) and.push({ phone: { contains: phone, mode: "insensitive" } });

    const nationalId = q.nationalId?.trim();
    if (nationalId) and.push({ nationalId: { contains: nationalId, mode: "insensitive" } });

    const name = q.name?.trim();
    if (name) {
      and.push({
        OR: [
          { firstNameEn: { contains: name, mode: "insensitive" } },
          { lastNameEn: { contains: name, mode: "insensitive" } },
          { firstNameAr: { contains: name, mode: "insensitive" } },
          { lastNameAr: { contains: name, mode: "insensitive" } },
        ],
      });
    }

    const g = q.gender?.trim().toUpperCase();
    if (g && (Object.values(Gender) as string[]).includes(g)) {
      and.push({ gender: g as Gender });
    }

    if (and.length > 0) where.AND = and;
    return where;
  }

  async listPaginated(tenantId: string, q: PatientListQuery, user: JwtUser) {
    const scopeIds = await fetchPatientListClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null && !scopeIds.length) {
      const { page, pageSize } = parsePageParams(q.page, q.pageSize);
      return paginate([], 0, page, pageSize);
    }
    const { page, pageSize, skip } = parsePageParams(q.page, q.pageSize);
    const where = this.buildWhere(tenantId, q, scopeIds);
    const sortField = pickSortField(q.sortBy, ["mrn", "dob", "firstNameEn", "lastNameEn", "createdAt", "gender"] as const, "mrn");
    const sortDir = parseSortOrder(q.sortOrder);
    const [total, rows] = await Promise.all([
      this.prisma.patient.count({ where }),
      this.prisma.patient.findMany({
        where,
        orderBy: { [sortField]: sortDir },
        skip,
        take: pageSize,
        include: { homeBranch: { select: { nameEn: true, id: true } } },
      }),
    ]);
    return paginate(rows.map((r) => this.map(r)), total, page, pageSize);
  }

  async getById(tenantId: string, id: string, user: JwtUser): Promise<PatientDto> {
    const row = await this.prisma.patient.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        homeBranch: { select: { nameEn: true } },
        documents: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!row) throw new NotFoundException("Patient not found");
    await assertPatientInClinicScope(this.prisma, tenantId, row, user);
    return this.map(row, { includeDocuments: true });
  }

  private async nextMrn(tenantId: string, db: Pick<PrismaService, "patient"> = this.prisma): Promise<string> {
    const rows = await db.patient.findMany({
      where: { tenantId, mrn: { startsWith: "MRN-" } },
      select: { mrn: true },
    });
    let n = 10000;
    for (const r of rows) {
      const m = /^MRN-(\d+)$/.exec(r.mrn);
      if (m) n = Math.max(n, Number.parseInt(m[1], 10));
    }
    return `MRN-${String(n + 1).padStart(5, "0")}`;
  }

  private async assertHomeBranchInScope(tenantId: string, user: JwtUser, homeBranchId: string | null | undefined): Promise<void> {
    if (!homeBranchId) return;
    const scopeIds = await fetchPatientListClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null && (!scopeIds.length || !scopeIds.includes(homeBranchId))) {
      throw new ForbiddenException("homeBranchId is outside clinics you manage");
    }
  }

  private patientPhoneConflictSelect = {
    id: true,
    mrn: true,
    phone: true,
    firstNameEn: true,
    lastNameEn: true,
    firstNameAr: true,
    lastNameAr: true,
    dob: true,
    gender: true,
    profileComplete: true,
    createdAt: true,
  } as const;

  private mapPhoneConflictPatient(p: {
    id: string;
    mrn: string;
    phone: string;
    firstNameEn: string;
    lastNameEn: string;
    firstNameAr: string | null;
    lastNameAr: string | null;
    dob: Date | null;
    gender: string;
    profileComplete: boolean;
    createdAt: Date;
  }): PatientPhoneConflictPatientDto {
    return {
      id: p.id,
      mrn: p.mrn,
      phone: p.phone,
      firstNameEn: p.firstNameEn,
      lastNameEn: p.lastNameEn,
      firstNameAr: p.firstNameAr,
      lastNameAr: p.lastNameAr,
      dob: p.dob ? p.dob.toISOString().slice(0, 10) : null,
      gender: p.gender,
      profileComplete: p.profileComplete,
      createdAt: p.createdAt.toISOString(),
    };
  }

  private async findPatientByPhone(
    tenantId: string,
    phone: string,
    excludePatientId?: string,
    db: Pick<PrismaService, "patient"> = this.prisma,
  ): Promise<PatientPhoneConflictPatientDto | null> {
    const trimmed = phone.trim();
    const digits = normalizePhoneDigits(trimmed);
    if (digits.length < MIN_PHONE_DIGITS) return null;

    const whereBase: Prisma.PatientWhereInput = {
      tenantId,
      deletedAt: null,
      ...(excludePatientId ? { NOT: { id: excludePatientId } } : {}),
    };

    const exact = await db.patient.findFirst({
      where: { ...whereBase, phone: { equals: trimmed, mode: "insensitive" } },
      select: this.patientPhoneConflictSelect,
    });
    if (exact) return this.mapPhoneConflictPatient(exact);

    const tail = digits.length >= 9 ? digits.slice(-9) : digits;
    const candidates = await db.patient.findMany({
      where: { ...whereBase, phone: { contains: tail } },
      select: this.patientPhoneConflictSelect,
      take: 50,
    });
    const match = candidates.find((p) => normalizePhoneDigits(p.phone) === digits);
    return match ? this.mapPhoneConflictPatient(match) : null;
  }

  private throwPhoneInUse(existing: PatientPhoneConflictPatientDto): never {
    throw new BadRequestException({
      message: "phone already in use",
      code: "PHONE_IN_USE",
      existingPatient: existing,
    });
  }

  async checkPhoneConflict(
    tenantId: string,
    phone: string,
    user: JwtUser,
    excludePatientId?: string,
  ): Promise<PatientPhoneConflictDto> {
    if (excludePatientId) {
      await this.getById(tenantId, excludePatientId, user);
    }
    const patient = await this.findPatientByPhone(tenantId, phone, excludePatientId);
    return patient ? { conflict: true, patient } : { conflict: false };
  }

  async create(tenantId: string, dto: CreatePatientDto, user: JwtUser): Promise<PatientDto> {
    await this.assertHomeBranchInScope(tenantId, user, dto.homeBranchId ?? null);
    requirePatientAcquisition(dto);
    if (dto.homeBranchId) {
      const branch = await this.prisma.clinic.findFirst({
        where: { id: dto.homeBranchId, tenantId },
      });
      if (!branch) throw new BadRequestException("Invalid homeBranchId");
    }
    const nationalId = dto.nationalId?.trim() || null;
    // Egyptian market: format check only (NATIONAL_ID_INVALID / _DOB_MISMATCH / _SEX_MISMATCH). The decoded birth date is returned for the UI to OFFER, never written.
    const nationalIdDecoded: NationalIdDecoded | null = nationalId
      ? guardNationalId({
          marketCode: await this.tenantMarketCode(tenantId),
          nationalId,
          dob: dto.dob,
          gender: dto.gender,
          identityMismatchAcknowledged: dto.identityMismatchAcknowledged,
        })
      : null;
    if (nationalId) {
      const clash = await this.prisma.patient.findFirst({
        where: { tenantId, nationalId, deletedAt: null },
      });
      if (clash) throw new BadRequestException("nationalId already in use");
    }
    const phoneRaw = dto.phone.trim();
    if (normalizePhoneDigits(phoneRaw).length < MIN_PHONE_DIGITS) {
      throw new BadRequestException("Valid phone is required");
    }
    const phone = normalizePhoneToE164(phoneRaw) ?? phoneRaw;
    const allergyInputs = normalizePatientAllergyInputs(dto.allergies);
    // Serialize creates for the same org+phone so double-submit / parallel M+F posts cannot
    // both pass the pre-insert conflict check (application-level uniqueness only).
    const overridden: { id: string | null } = { id: null };
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`patient-phone:${tenantId}:${normalizePhoneDigits(phone)}`}))`;
      const phoneClash = await this.findPatientByPhone(tenantId, phone, undefined, tx as unknown as PrismaService); // E10-G2: inside the transaction, never a second pool connection
      if (phoneClash) {
        if (!(await this.phoneClashOverridden(tenantId, phone, dto, dto.sharedPhoneConfirmed))) this.throwPhoneInUse(phoneClash);
        overridden.id = phoneClash.id;
      }
      // E10-G1: parallel registrations of different people raced to the same MRN; the losing create aborted the transaction, so the retry below could never
      // succeed (10 parallel registrations failed). MRN allocation is now serialised per organisation for the life of this transaction.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`patient-mrn:${tenantId}`}))`;
      // Free Forever (flag OFF = no-op): count and insert in one transaction under the tenant quota lock (S01).
      await this.freeForever?.assertCanCreate(tenantId, "patients", { tx });
      for (let attempt = 0; attempt < 6; attempt++) {
        const mrn = await this.nextMrn(tenantId, tx as unknown as PrismaService);
        try {
          return await tx.patient.create({
            data: { ...registrationProvenance("STAFF"),
              tenantId,
              mrn,
              firstNameEn: dto.firstNameEn,
              lastNameEn: dto.lastNameEn,
              firstNameAr: dto.firstNameAr.trim(),
              lastNameAr: dto.lastNameAr.trim(),
              dob: dto.dob?.trim() ? new Date(dto.dob) : null,
              gender: dto.gender,
              phone,
              email: dto.email?.trim() || null,
              nationalId,
              ...patientAcquisitionUpdateData(dto),
              homeBranchId: dto.homeBranchId ?? null,
              isVip: dto.isVip ?? false,
              needsChaperone: dto.needsChaperone ?? false,
              profileComplete: true,
              allergies: allergyInputs.length
                ? {
                    create: allergyInputs.map((a) => ({
                      tenantId,
                      code: a.code,
                      otherComment: a.code === PatientAllergyCode.OTHER ? a.otherComment ?? null : null,
                    })),
                  }
                : undefined,
            },
            include: { homeBranch: { select: { nameEn: true } } },
          });
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            continue;
          }
          throw e;
        }
      }
      throw new BadRequestException("Could not allocate MRN");
    });
    if (overridden.id) await this.recordSharedPhoneReview(tenantId, user, row.id, dto.homeBranchId ?? null, overridden.id);
    const dtoOut = this.map(row);
    if (nationalIdDecoded) dtoOut.nationalIdDecoded = nationalIdDecoded;
    // E10 (advisory, off unless PROVIDER_NID_ENABLED): partner check of the national id; never blocks or alters the registration.
    if (nationalId && this.nidCheck) void this.nidCheck.checkAtRegistration(tenantId, row.id, user.userId, nationalId).catch(() => undefined);
    // ADR-110: optional Kiorly marketplace invitation eligibility (flag OFF by default; never blocks care).
    // Desk-entered phone is not ownership proof; Passport OTP / verified contact only.
    this.marketplaceAcquisition?.afterLocalRegistration({
      tenantId,
      patientId: row.id,
      dob: row.dob,
      phoneVerified: false,
    });
    return dtoOut;
  }

  private mapAllergy(row: {
    id: string;
    code: PatientAllergyCode;
    otherComment: string | null;
    encounterId: string | null;
    createdAt: Date;
  }): PatientAllergyDto {
    const dto = new PatientAllergyDto();
    dto.id = row.id;
    dto.code = row.code;
    dto.otherComment = row.otherComment;
    dto.encounterId = row.encounterId;
    dto.createdAt = row.createdAt.toISOString();
    return dto;
  }

  async listAllergiesPaginated(
    tenantId: string,
    patientId: string,
    user: JwtUser,
    page?: string,
    pageSize?: string,
  ) {
    await this.getById(tenantId, patientId, user);
    const rawSize = pageSize?.trim() ? Math.min(5, Math.max(1, Number.parseInt(pageSize, 10) || 5)) : 5;
    const { page: p, pageSize: ps, skip } = parsePageParams(page, String(rawSize));
    const where = { tenantId, patientId };
    const [total, rows] = await Promise.all([
      this.prisma.patientAllergy.count({ where }),
      this.prisma.patientAllergy.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: ps,
      }),
    ]);
    return paginate(rows.map((r) => this.mapAllergy(r)), total, p, ps);
  }

  async mergePatientAllergies(
    tenantId: string,
    patientId: string,
    user: JwtUser,
    items: PatientAllergyInputDto[] | undefined,
    encounterId?: string,
  ): Promise<void> {
    if (!items?.length) return;
    await this.getById(tenantId, patientId, user);
    const normalized = normalizePatientAllergyInputs(items);
    if (!normalized.length) return;
    const existing = await this.prisma.patientAllergy.findMany({
      where: { tenantId, patientId },
      select: { code: true, otherComment: true },
    });
    const have = new Set(
      existing.map((e) =>
        e.code === PatientAllergyCode.OTHER ? `OTHER:${(e.otherComment ?? "").toLowerCase()}` : e.code,
      ),
    );
    const toCreate = normalized.filter((a) => {
      const key = a.code === PatientAllergyCode.OTHER ? `OTHER:${(a.otherComment ?? "").toLowerCase()}` : a.code;
      return !have.has(key);
    });
    if (!toCreate.length) return;
    await this.prisma.patientAllergy.createMany({
      data: toCreate.map((a) => ({
        tenantId,
        patientId,
        code: a.code,
        otherComment: a.code === PatientAllergyCode.OTHER ? a.otherComment ?? null : null,
        encounterId: encounterId ?? null,
      })),
    });
  }

  /** Also used by CM04 PatientProfileService. */
  async assertCanManagePatient(user: JwtUser): Promise<void> {
    await this.navTabAccess.assertMutateTab(
      user,
      "patients",
      PATIENT_MUTATE_ROLES,
      "You are not allowed to modify patients",
    );
  }

  async update(tenantId: string, id: string, dto: UpdatePatientDto, user: JwtUser): Promise<PatientDto> {
    await this.assertCanManagePatient(user);
    await this.getById(tenantId, id, user);
    validatePatientAcquisition(dto);
    const existing = await this.prisma.patient.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException("Patient not found");
    if (dto.homeBranchId !== undefined) {
      await this.assertHomeBranchInScope(tenantId, user, dto.homeBranchId ?? null);
    }
    if (dto.homeBranchId) {
      const branch = await this.prisma.clinic.findFirst({
        where: { id: dto.homeBranchId, tenantId },
      });
      if (!branch) throw new BadRequestException("Invalid homeBranchId");
    }
    const nextNational = dto.nationalId !== undefined ? (dto.nationalId?.trim() || null) : undefined;
    let nationalIdDecoded: NationalIdDecoded | null = null;
    if (nextNational && nextNational !== (existing.nationalId ?? null)) {
      // Only a CHANGED number is checked: legacy values already on the chart never block an unrelated edit.
      nationalIdDecoded = guardNationalId({
        marketCode: await this.tenantMarketCode(tenantId),
        nationalId: nextNational,
        dob: dto.dob !== undefined ? dto.dob : existing.dob ? existing.dob.toISOString().slice(0, 10) : null,
        gender: dto.gender ?? existing.gender,
        identityMismatchAcknowledged: dto.identityMismatchAcknowledged,
      });
    }
    if (nextNational) {
      const clash = await this.prisma.patient.findFirst({
        where: { tenantId, nationalId: nextNational, deletedAt: null, NOT: { id } },
      });
      if (clash) throw new BadRequestException("nationalId already in use");
    }
    assertIdentityNotRemoved(existing, { firstNameEn: dto.firstNameEn, lastNameEn: dto.lastNameEn, phone: dto.phone });
    const data: Prisma.PatientUpdateInput = {};
    if (dto.firstNameEn !== undefined) data.firstNameEn = dto.firstNameEn;
    if (dto.lastNameEn !== undefined) data.lastNameEn = dto.lastNameEn;
    if (dto.firstNameAr !== undefined) data.firstNameAr = dto.firstNameAr ?? null;
    if (dto.lastNameAr !== undefined) data.lastNameAr = dto.lastNameAr ?? null;
    if (dto.dob !== undefined) data.dob = dto.dob?.trim() ? new Date(dto.dob) : null;
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.phone !== undefined) {
      const phone = dto.phone.trim();
      const phoneClash = await this.findPatientByPhone(tenantId, phone, id);
      if (phoneClash) {
        const incoming = {
          firstNameEn: dto.firstNameEn ?? existing.firstNameEn,
          lastNameEn: dto.lastNameEn ?? existing.lastNameEn,
          firstNameAr: dto.firstNameAr ?? existing.firstNameAr,
          lastNameAr: dto.lastNameAr ?? existing.lastNameAr,
          gender: dto.gender ?? existing.gender,
        };
        if (!(await this.phoneClashOverridden(tenantId, phone, incoming, dto.sharedPhoneConfirmed, id))) this.throwPhoneInUse(phoneClash);
        await this.recordSharedPhoneReview(tenantId, user, id, existing.homeBranchId, phoneClash.id);
      }
      data.phone = phone;
    }
    if (dto.email !== undefined) data.email = dto.email?.trim() || null;
    if (dto.nationalId !== undefined) data.nationalId = nextNational ?? null;
    if (dto.homeBranchId !== undefined) data.homeBranch = dto.homeBranchId ? { connect: { id: dto.homeBranchId } } : { disconnect: true };
    if (dto.isVip !== undefined) data.isVip = dto.isVip;
    if (dto.needsChaperone !== undefined) data.needsChaperone = dto.needsChaperone;
    if (dto.acquisitionChannel !== undefined) {
      Object.assign(data, patientAcquisitionUpdateData({
        acquisitionChannel: dto.acquisitionChannel,
        acquisitionReferralName: dto.acquisitionReferralName,
        acquisitionOtherDetail: dto.acquisitionOtherDetail,
      }));
    } else {
      if (dto.acquisitionReferralName !== undefined) {
        data.acquisitionReferralName = dto.acquisitionReferralName?.trim() || null;
      }
      if (dto.acquisitionOtherDetail !== undefined) {
        data.acquisitionOtherDetail = dto.acquisitionOtherDetail?.trim() || null;
      }
    }

    if (dto.completeProfile === true || (!existing.profileComplete && dto.gender && dto.gender !== Gender.UNKNOWN)) {
      const nextGender = (dto.gender ?? existing.gender) as Gender;
      const nextFirstAr = (dto.firstNameAr ?? existing.firstNameAr ?? "").trim();
      const nextLastAr = (dto.lastNameAr ?? existing.lastNameAr ?? "").trim();
      const nextFirstEn = (dto.firstNameEn ?? existing.firstNameEn).trim();
      const nextLastEn = (dto.lastNameEn ?? existing.lastNameEn).trim();
      const nextPhone = (dto.phone ?? existing.phone).trim();
      if (!nextFirstEn || !nextLastEn || !nextFirstAr || !nextLastAr || !nextPhone) {
        throw new BadRequestException("Complete patient names and phone before finishing the profile");
      }
      if (nextGender === Gender.UNKNOWN) {
        throw new BadRequestException("Select patient gender before finishing the profile");
      }
      data.profileComplete = true;
      if (!dto.acquisitionChannel && !existing.acquisitionChannel) {
        Object.assign(
          data,
          patientAcquisitionUpdateData({
            acquisitionChannel: PatientAcquisitionChannel.OTHER,
            acquisitionOtherDetail: "Completed after provisional booking",
          }),
        );
      }
    }

    const row = await this.prisma.patient.update({
      where: { id },
      data,
      include: { homeBranch: { select: { nameEn: true } } },
    });
    if (dto.allergies !== undefined) {
      await this.mergePatientAllergies(tenantId, id, user, dto.allergies);
    }
    const changedFields = changedProfileFields(dto as unknown as Record<string, unknown>, existing as unknown as Record<string, unknown>);
    if (changedFields.length) {
      await this.identityEvents?.emit("PatientProfileUpdated", { tenantId, clinicId: existing.homeBranchId, actorId: user.userId, resourceId: id }, { patientId: id, changedFields });
    }
    const updated = this.map(row);
    if (nationalIdDecoded) updated.nationalIdDecoded = nationalIdDecoded;
    return updated;
  }

  async attachNationalIdDocument(
    tenantId: string,
    patientId: string,
    user: JwtUser,
    file?: PatientDocFile
  ): Promise<PatientDto> {
    await this.getById(tenantId, patientId, user);
    if (!file?.buffer?.length) throw new BadRequestException("File is required");
    assertUploadSizeBytes(file.size, maxUploadBytesForMime(file.mimetype || "application/octet-stream"));
    const mime = file.mimetype || "application/octet-stream";
    if (!ALLOWED_PATIENT_DOC_MIME.has(mime)) throw new BadRequestException(`Unsupported file type: ${mime}`);
    const docId = randomUUID();
    const base = path.basename(file.originalname || "national-id").replace(/[^\w.\-]+/g, "_").slice(0, 120) || "national-id";
    const relativePath = `${tenantId}/${patientId}/${docId}-${base}`;
    const prior = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId },
      select: { nationalIdDocRelativePath: true, nationalIdDocSizeBytes: true },
    });
    const priorBytes = prior?.nationalIdDocSizeBytes ?? 0;
    const delta = file.size - priorBytes;
    const row = await this.prisma.$transaction(async (tx) => {
      // S02: the national-ID document is billed to the same tenant byte gauge; a replacement pays only the delta.
      if (delta > 0) await this.freeForever?.assertCanStoreBytes(tenantId, delta, { tx });
      await this.uploads.put("patients", relativePath, file.buffer, mime);
      const updated = await tx.patient.update({
        where: { id: patientId },
        data: {
          nationalIdDocRelativePath: relativePath,
          nationalIdDocOriginalName: file.originalname || base,
          nationalIdDocMimeType: mime,
          nationalIdDocSizeBytes: file.size,
        },
        include: { homeBranch: { select: { nameEn: true } } },
      });
      if (delta !== 0) await adjustTenantStorageBytes(tx, tenantId, delta);
      return updated;
    });
    if (prior?.nationalIdDocRelativePath && prior.nationalIdDocRelativePath !== relativePath) {
      await this.uploads.deleteObject("patients", prior.nationalIdDocRelativePath).catch(() => undefined);
    }
    return this.map(row);
  }

  async getNationalIdDocumentMeta(
    tenantId: string,
    patientId: string,
    user: JwtUser
  ): Promise<{ storageKey: string; mimeType: string; originalFileName: string }> {
    await this.getById(tenantId, patientId, user);
    const row = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId, deletedAt: null },
    });
    if (!row?.nationalIdDocRelativePath || !row.nationalIdDocOriginalName || !row.nationalIdDocMimeType) {
      throw new NotFoundException("No national ID document attached");
    }
    await this.uploads.assertExists("patients", row.nationalIdDocRelativePath);
    return {
      storageKey: row.nationalIdDocRelativePath,
      mimeType: row.nationalIdDocMimeType,
      originalFileName: row.nationalIdDocOriginalName,
    };
  }

  openNationalIdDocumentReadStream(storageKey: string) {
    return this.uploads.getReadStream("patients", storageKey);
  }

  async attachDocument(
    tenantId: string,
    patientId: string,
    user: JwtUser,
    description: string,
    file?: PatientDocFile,
  ): Promise<PatientDocumentDto> {
    await this.getById(tenantId, patientId, user);
    const desc = description?.trim();
    if (!desc) throwUploadDescriptionRequired();
    if (!file?.buffer?.length) throwUploadFileRequired();
    assertUploadSizeBytes(file.size, maxUploadBytesForMime(file.mimetype || "application/octet-stream"));
    const mime = file.mimetype || "application/octet-stream";
    if (!ALLOWED_PATIENT_DOC_MIME.has(mime)) throwUploadUnsupportedType(mime);

    const docId = randomUUID();
    const base = path.basename(file.originalname || "document").replace(/[^\w.\-]+/g, "_").slice(0, 120) || "document";
    const relativePath = `${tenantId}/${patientId}/docs/${docId}-${base}`;
    await this.freeForever?.assertCanStoreBytes(tenantId, file.size);
    await this.uploads.put("patients", relativePath, file.buffer, mime);

    const row = await this.prisma
      .$transaction(async (tx) => {
        // S02: the byte count and the insert are one unit under the tenant quota lock; a concurrent upload
        // cannot both pass the last byte of the 250 MB cap.
        await this.freeForever?.assertCanStoreBytes(tenantId, file.size, { tx });
        // S02 groundwork: record the content hash at attach time so future dedupe can compare checksums.
        const sha256 = sha256Hex(file.buffer);
        const created = await tx.patientDocument.create({
          data: {
            id: docId,
            tenantId,
            patientId,
            description: desc,
            originalFileName: file.originalname || base,
            mimeType: mime,
            sizeBytes: file.size,
            sha256,
            relativePath,
            originalSizeBytes: file.size,
            processingStatus: "NONE",
          },
        });
        await adjustTenantStorageBytes(tx, tenantId, file.size);
        return created;
      })
      .catch(async (e) => {
        await this.uploads.deleteObject("patients", relativePath).catch(() => undefined);
        throw e;
      });
    void this.documentProcessing.enqueueProcessDocument(tenantId, "PatientDocument", row.id);
    return this.mapDoc(row);
  }

  async getDocumentMeta(
    tenantId: string,
    patientId: string,
    documentId: string,
    user: JwtUser,
  ): Promise<{ storageKey: string; mimeType: string; originalFileName: string }> {
    await this.getById(tenantId, patientId, user);
    const doc = await this.prisma.patientDocument.findFirst({
      where: { id: documentId, patientId, tenantId },
    });
    if (!doc) throw new NotFoundException("Document not found");
    await this.uploads.assertExists("patients", doc.relativePath);
    return {
      storageKey: doc.relativePath,
      mimeType: doc.mimeType,
      originalFileName: doc.originalFileName,
    };
  }

  openDocumentReadStream(storageKey: string) {
    return this.uploads.getReadStream("patients", storageKey);
  }

  async getClinicalPhotoMeta(
    tenantId: string,
    patientId: string,
    photoId: string,
    user: JwtUser,
  ): Promise<{ storageKey: string; mimeType: string; originalFileName: string }> {
    // Same patient visibility as PatientsService.getById: out-of-scope patients look missing.
    await assertPatientVisibleToUser(this.prisma, tenantId, patientId, user);
    const row = await this.prisma.patientClinicalPhoto.findFirst({
      where: { id: photoId, patientId, tenantId },
    });
    if (!row) throw new NotFoundException("Clinical photo not found");
    await this.uploads.assertExists("patients", row.relativePath);
    // Explicit audit row for the PHI download (generic HTTP audit skips this path). Written only after
    // the caller passed the visibility check, the photo belongs to the patient, and the file exists.
    await this.audit?.recordEvent({
      tenantId,
      actorId: user.userId,
      clinicId: null,
      action: "VIEW_CLINICAL_PHOTO",
      resource: "PatientClinicalPhoto",
      resourceId: photoId,
      metadata: { patientId },
    });
    return {
      storageKey: row.relativePath,
      mimeType: row.mimeType,
      originalFileName: row.originalFileName,
    };
  }

  async removeDocument(
    tenantId: string,
    patientId: string,
    documentId: string,
    user: JwtUser,
  ): Promise<{ ok: true }> {
    await this.assertCanManagePatient(user);
    await this.getById(tenantId, patientId, user);
    const doc = await this.prisma.patientDocument.findFirst({
      where: { id: documentId, patientId, tenantId },
    });
    if (!doc) throw new NotFoundException("Document not found");
    await this.prisma.patientDocument.delete({ where: { id: documentId } });
    await this.uploads.deleteObject("patients", doc.relativePath).catch(() => undefined);
    if (doc.originalRelativePath) {
      await this.uploads.deleteObject("patients", doc.originalRelativePath).catch(() => undefined);
    }
    if (doc.thumbSmallRelativePath) {
      await this.uploads.deleteObject("patients", doc.thumbSmallRelativePath).catch(() => undefined);
    }
    if (doc.thumbLargeRelativePath) {
      await this.uploads.deleteObject("patients", doc.thumbLargeRelativePath).catch(() => undefined);
    }
    const billed =
      doc.sizeBytes +
      (doc.originalRelativePath ? doc.originalSizeBytes ?? 0 : 0);
    await adjustTenantStorageBytes(this.prisma, tenantId, -billed);
    return { ok: true };
  }

  async removeEncounterDocumentForPatient(
    tenantId: string,
    patientId: string,
    encounterId: string,
    documentId: string,
    user: JwtUser,
  ): Promise<{ ok: true }> {
    await this.assertCanManagePatient(user);
    await this.getById(tenantId, patientId, user);
    const enc = await this.prisma.encounter.findFirst({
      where: { id: encounterId, tenantId, patientId },
    });
    if (!enc) throw new NotFoundException("Encounter not found");
    await assertEncounterWritable(this.prisma, tenantId, encounterId);
    const doc = await this.prisma.encounterDocument.findFirst({
      where: { id: documentId, encounterId, tenantId },
    });
    if (!doc) throw new NotFoundException("Document not found");
    await this.prisma.encounterDocument.delete({ where: { id: documentId } });
    await this.uploads.deleteObject("encounters", doc.relativePath).catch(() => undefined);
    await adjustTenantStorageBytes(this.prisma, tenantId, -doc.sizeBytes);
    return { ok: true };
  }

  async cropDocument(
    tenantId: string,
    patientId: string,
    documentId: string,
    user: JwtUser,
    file?: PatientDocFile,
  ): Promise<{ ok: true; id: string; originalFileName: string; mimeType: string; sizeBytes: number }> {
    await this.assertCanManagePatient(user);
    await this.getById(tenantId, patientId, user);
    if (!file?.buffer?.length) throw new BadRequestException("File is required");
    assertUploadSizeBytes(file.size, maxUploadBytesForMime(file.mimetype || "application/octet-stream"));
    const mime = file.mimetype || "application/octet-stream";
    if (!mime.startsWith("image/")) throw new BadRequestException("Only image documents can be cropped");

    const doc = await this.prisma.patientDocument.findFirst({
      where: { id: documentId, patientId, tenantId },
    });
    if (!doc) throw new NotFoundException("Document not found");

    const delta = file.size - doc.sizeBytes;
    const updated = await this.prisma.$transaction(async (tx) => {
      // S02: a crop replaces the same object, so only the byte delta is charged (or credited).
      if (delta > 0) await this.freeForever?.assertCanStoreBytes(tenantId, delta, { tx });
      await this.uploads.put("patients", doc.relativePath, file.buffer, mime);
      const row = await tx.patientDocument.update({
        where: { id: documentId },
        data: { mimeType: mime, sizeBytes: file.size, processingStatus: "NONE" },
      });
      if (delta !== 0) await adjustTenantStorageBytes(tx, tenantId, delta);
      return row;
    });
    void this.documentProcessing.enqueueProcessDocument(tenantId, "PatientDocument", updated.id);
    return {
      ok: true,
      id: updated.id,
      originalFileName: updated.originalFileName,
      mimeType: updated.mimeType,
      sizeBytes: updated.sizeBytes,
    };
  }

  async cropEncounterDocumentForPatient(
    tenantId: string,
    patientId: string,
    encounterId: string,
    documentId: string,
    user: JwtUser,
    file?: PatientDocFile,
  ): Promise<{ ok: true; id: string; originalFileName: string; mimeType: string; sizeBytes: number }> {
    await this.assertCanManagePatient(user);
    await this.getById(tenantId, patientId, user);
    if (!file?.buffer?.length) throw new BadRequestException("File is required");
    assertUploadSizeBytes(file.size, maxUploadBytesForMime(file.mimetype || "application/octet-stream"));
    const mime = file.mimetype || "application/octet-stream";
    if (!mime.startsWith("image/")) throw new BadRequestException("Only image documents can be cropped");

    const enc = await this.prisma.encounter.findFirst({
      where: { id: encounterId, tenantId, patientId },
    });
    if (!enc) throw new NotFoundException("Encounter not found");
    await assertEncounterWritable(this.prisma, tenantId, encounterId);
    const doc = await this.prisma.encounterDocument.findFirst({
      where: { id: documentId, encounterId, tenantId },
    });
    if (!doc) throw new NotFoundException("Document not found");

    const delta = file.size - doc.sizeBytes;
    const updated = await this.prisma.$transaction(async (tx) => {
      // S02: a crop replaces the same object, so only the byte delta is charged (or credited).
      if (delta > 0) await this.freeForever?.assertCanStoreBytes(tenantId, delta, { tx });
      await this.uploads.put("encounters", doc.relativePath, file.buffer, mime);
      const row = await tx.encounterDocument.update({
        where: { id: documentId },
        data: { mimeType: mime, sizeBytes: file.size, processingStatus: "NONE" },
      });
      if (delta !== 0) await adjustTenantStorageBytes(tx, tenantId, delta);
      return row;
    });
    void this.documentProcessing.enqueueProcessDocument(tenantId, "EncounterDocument", updated.id);
    return {
      ok: true,
      id: updated.id,
      originalFileName: updated.originalFileName,
      mimeType: updated.mimeType,
      sizeBytes: updated.sizeBytes,
    };
  }

  async listClinicalDocuments(
    tenantId: string,
    patientId: string,
    user: JwtUser,
  ): Promise<PatientClinicalDocumentsDto> {
    await this.getById(tenantId, patientId, user);

    const patientRow = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId, deletedAt: null },
      select: {
        nationalIdDocRelativePath: true,
        nationalIdDocOriginalName: true,
        nationalIdDocMimeType: true,
        updatedAt: true,
      },
    });

    const labs: PatientClinicalDocumentItemDto[] = [];
    const radiology: PatientClinicalDocumentItemDto[] = [];
    const prescriptions: PatientClinicalDocumentItemDto[] = [];
    const other: PatientClinicalDocumentItemDto[] = [];

    const push = (kind: "LAB" | "RADIOLOGY" | "PRESCRIPTION", item: PatientClinicalDocumentItemDto) => {
      if (kind === "LAB") labs.push(item);
      else if (kind === "RADIOLOGY") radiology.push(item);
      else prescriptions.push(item);
    };

    const patientDocs = await this.prisma.patientDocument.findMany({
      where: { tenantId, patientId },
      orderBy: { createdAt: "desc" },
    });
    for (const doc of patientDocs) {
      const category = classifyPatientDocumentDescription(doc.description);
      const item: PatientClinicalDocumentItemDto = {
        id: doc.id,
        source: "patient",
        description: doc.description,
        originalFileName: doc.originalFileName,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        createdAt: doc.createdAt.toISOString(),
        qualityNote: doc.qualityNote,
        originalSizeBytes: doc.originalSizeBytes,
        qualityUsed: doc.qualityUsed,
        originalAvailable: Boolean(doc.originalRelativePath),
      };
      if (!category) {
        other.push(item);
        continue;
      }
      const kind = patientCategoryToClinicalKind(category);
      push(kind, item);
    }

    const encounterWhere: Prisma.EncounterWhereInput = { tenantId, patientId };
    let loadEncounterDocs = true;
    if (isPhysicianRole(user.role)) {
      encounterWhere.clinicianId = user.userId;
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, user.userId);
      if (!net.length) {
        loadEncounterDocs = false;
      } else {
        encounterWhere.clinicId = { in: net };
      }
    } else if (hasAnyRoleInSet(user, CLINIC_SCOPE_ROLES)) {
      const scopes = await this.prisma.clinicAdminScope.findMany({
        where: { tenantId, userId: user.userId },
        select: { clinicId: true },
      });
      const ids = scopes.map((s) => s.clinicId);
      if (!ids.length) {
        loadEncounterDocs = false;
      } else {
        encounterWhere.clinicId = { in: ids };
      }
    }

    if (loadEncounterDocs) {
      const encounterDocs = await this.prisma.encounterDocument.findMany({
        where: {
          tenantId,
          encounter: encounterWhere,
          kind: { in: [EncounterDocumentKind.LAB, EncounterDocumentKind.RADIOLOGY, EncounterDocumentKind.PRESCRIPTION] },
        },
        include: {
          encounter: { select: { id: true, visitType: true, updatedAt: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      for (const doc of encounterDocs) {
        const kind =
          doc.kind === EncounterDocumentKind.LAB
            ? "LAB"
            : doc.kind === EncounterDocumentKind.RADIOLOGY
              ? "RADIOLOGY"
              : "PRESCRIPTION";
        push(kind, {
          id: doc.id,
          source: "encounter",
          encounterId: doc.encounter.id,
          encounterVisitType: doc.encounter.visitType,
          originalFileName: doc.originalFileName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          createdAt: doc.createdAt.toISOString(),
          qualityNote: doc.qualityNote,
          originalSizeBytes: doc.originalSizeBytes,
          qualityUsed: doc.qualityUsed,
          originalAvailable: Boolean(doc.originalRelativePath),
        });
      }
    }

    this.appendNationalIdDocumentToOther(patientRow, other);

    const byDateDesc = (a: PatientClinicalDocumentItemDto, b: PatientClinicalDocumentItemDto) =>
      b.createdAt.localeCompare(a.createdAt);
    labs.sort(byDateDesc);
    radiology.sort(byDateDesc);
    prescriptions.sort(byDateDesc);
    other.sort(byDateDesc);

    return { labs, radiology, prescriptions, other };
  }

  private appendNationalIdDocumentToOther(
    patientRow: {
      nationalIdDocRelativePath: string | null;
      nationalIdDocOriginalName: string | null;
      nationalIdDocMimeType: string | null;
      updatedAt: Date;
    } | null,
    other: PatientClinicalDocumentItemDto[],
  ): void {
    if (
      !patientRow?.nationalIdDocRelativePath ||
      !patientRow.nationalIdDocOriginalName ||
      !patientRow.nationalIdDocMimeType
    ) {
      return;
    }
    other.push({
      id: NATIONAL_ID_CLINICAL_DOCUMENT_ID,
      source: "nationalId",
      description: "National ID / SSN / Passport",
      originalFileName: patientRow.nationalIdDocOriginalName,
      mimeType: patientRow.nationalIdDocMimeType,
      sizeBytes: 0,
      createdAt: patientRow.updatedAt.toISOString(),
    });
  }

  private async assertCanDeletePatient(user: JwtUser): Promise<void> {
    await this.navTabAccess.assertDeleteTab(
      user,
      "patients",
      PATIENT_MUTATE_ROLES,
      "Your access level for patients does not include delete",
    );
  }

  async softDelete(tenantId: string, id: string, user: JwtUser): Promise<{ ok: true }> {
    await this.assertCanDeletePatient(user);
    await this.getById(tenantId, id, user);
    // G-P0-02: a deleted patient keeps no active consent; withdrawals and their PatientConsentRevoked events are in the same transaction
    await this.prisma.$transaction(async (tx) => {
      await tx.patient.update({ where: { id }, data: { deletedAt: new Date() } });
      await withdrawConsentsOnPatientRemoval(tx, tenantId, id, "patient_deleted");
    });
    return { ok: true };
  }

  async softDeleteMany(tenantId: string, dto: BulkDeletePatientsDto, user: JwtUser): Promise<{ ok: true; deleted: number }> {
    await this.assertCanDeletePatient(user);
    const scopeIds = await fetchPatientListClinicScopeIds(this.prisma, tenantId, user);
    const now = new Date();
    let deleted = 0;

    if (dto.all) {
      const where = this.buildWhere(tenantId, { search: dto.search }, scopeIds);
      const ids = (await this.prisma.patient.findMany({ where: { ...where, deletedAt: null }, select: { id: true } })).map((r) => r.id);
      deleted = await this.deleteWithConsents(tenantId, ids, now);
    } else {
      const ids = [...new Set((dto.ids ?? []).map((id) => id.trim()).filter(Boolean))];
      if (!ids.length) throw new BadRequestException("ids required unless all=true");
      for (const id of ids) {
        await this.getById(tenantId, id, user);
      }
      deleted = await this.deleteWithConsents(tenantId, ids, now);
    }

    return { ok: true, deleted };
  }

  /** Soft-delete in chunks; each chunk's consent withdrawals (G-P0-02) share its transaction. */
  private async deleteWithConsents(tenantId: string, ids: string[], now: Date): Promise<number> {
    let deleted = 0;
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      deleted += await this.prisma.$transaction(async (tx) => {
        const live = (await tx.patient.findMany({ where: { tenantId, id: { in: chunk }, deletedAt: null }, select: { id: true } })).map((r) => r.id);
        if (!live.length) return 0;
        const r = await tx.patient.updateMany({ where: { tenantId, id: { in: live }, deletedAt: null }, data: { deletedAt: now } });
        for (const id of live) await withdrawConsentsOnPatientRemoval(tx, tenantId, id, "patient_deleted");
        return r.count;
      }, { timeout: 60_000 });
    }
    return deleted;
  }
}
