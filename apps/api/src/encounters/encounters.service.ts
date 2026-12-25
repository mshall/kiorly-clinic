import { NOTE_PROVENANCE, writeNoteSnapshot } from "./note-snapshot";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { syncHomeVisitWithAppointmentStatus } from "../home-visits/home-visit-sync";
import {
  AppointmentStatus,
  EncounterDocumentKind,
  EncounterFollowUpStatus,
  EncounterStatus,
  Prisma,
  RxSnapshotProvenance,
  UserRole,
  VisitCollectionMode,
  type TransferVerificationStatus,
} from "@prisma/client";
import { randomUUID } from "crypto";
import { CommissionChargeService } from "../kiorly/commission-charge.service";
import * as path from "path";
import { pickSortField, parseSortOrder } from "../common/list-sort";
import { assertOrgClinicalDeleteRole } from "../common/org-clinical-delete-roles";
import { resolveLedgerListingRange, reportingZone } from "../common/reporting-range";
import { paginate, parsePageParams } from "../common/pagination";
import type { JwtUser } from "../auth/jwt-user";
import { assertActiveSchedulingPhysician } from "../common/active-scheduling-physician";
import { assertClinicianBillingSeatActive } from "../subscriptions/billing-seat-access";
import { CLINIC_SCOPE_ROLES, fetchPhysicianNetworkClinicIds } from "../common/clinic-scope";
import { isBaseCurrency } from "../common/base-currencies";
import { resolveClinicCurrency } from "../common/clinic-currency";
import {
  getEncounterVisitFeeReceivableSummary,
  upsertEncounterVisitFeeRevenue,
} from "../common/visit-fee-ledger";
import {
  detachRevenueFromEncounter,
  voidPostedRevenuesWithFiscalReturns,
} from "../compliance/void-revenue-adjustments";
import { parseVisitCollectionForAmount } from "../common/visit-collection";
import { resolveTransferVerification } from "../common/visit-collection-transfer";
import {
  DEFAULT_MONEY_VISIBILITY_OVERRIDES,
  canEditEncounterFeesForViewer,
  encounterFinancialsVisible,
  loadUserMoneyVisibilityOverrides,
  type UserMoneyVisibilityOverrides,
} from "../common/user-money-visibility";
import { effectiveTenantVisitFee } from "../common/effective-tenant-visit-fee";
import { PrismaService } from "../prisma/prisma.service";
import { FrontDeskFlowService } from "../front-desk/front-desk-flow.service";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { CONTINUITY_EVENTS_FLAG, recallApprovalRef, recallInstructionData } from "../continuity/continuity-events";
import { OUTBOX_EVENT } from "../messaging/outbox-event-types";
import { applyPrescriberGate, type ErxWarning } from "../clinical/erx-prescriber-gate";
import { assertNoControlledMedication, assertRxTrust, erxTrustEnforced } from "../clinical/erx-policy";
import { loadSnapshotSource, supersedeOnAmend, writeSnapshot } from "../clinical/rx-snapshot";
import { writeErxNotice } from "../clinical/erx-notices.service";
import { ErxSigningError, getRxSigner, rxRetentionHold, signSnapshot } from "../clinical/rx-signing.contract";
import { enqueueRxLifecycleEvent, prescriptionSupersededData, rxPrescriptionId } from "../clinical/rx-lifecycle-events";
import { PatientsService } from "../patients/patients.service";
import { assertPatientProfileComplete } from "../patients/patient-profile.guard";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../storage/upload-blob.storage";
import { DocumentProcessingService } from "../storage/processing/document-processing.service";
import { adjustTenantStorageBytes } from "../storage/processing/storage-usage";
import { MAX_UPLOAD_BYTES as SHARED_MAX_UPLOAD_BYTES } from "../common/upload-errors";
import type { AddDiagnosisDto } from "./dto/add-diagnosis.dto";
import type { AddEncounterMedicationDto } from "./dto/add-encounter-medication.dto";
import type { CreateEncounterDto } from "./dto/create-encounter.dto";
import {
  hasPatientAcquisitionInput,
  patientAcquisitionUpdateData,
  validatePatientAcquisition,
} from "../common/patient-acquisition";
import type {
  DiagnosisDto,
  EncounterDetailDto,
  EncounterDocumentDto,
  EncounterMedicationDto,
} from "./dto/encounter-response.dto";
import type { UpdateEncounterDto } from "./dto/update-encounter.dto";
import { hasAnyRole, hasAnyRoleInSet, hasRole } from "../common/effective-roles";
import { AuditService } from "../audit/audit.service";
import { assertEncounterWritable, autoLockHours, encounterLockAt, syncEncounterLock } from "../common/encounter-lock";
import { DrugCatalogService } from "../clinical/drug-catalog.service";
import { RxSafetyCheckService } from "../clinical/rx-safety-check.service";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { RecordShareService } from "../marketplace/record-share.service";

const MAX_UPLOAD_BYTES = SHARED_MAX_UPLOAD_BYTES;
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "text/plain",
]);

const encounterIncludeDef: Prisma.EncounterInclude = {
  diagnoses: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
  medications: { orderBy: { createdAt: "asc" } },
  documents: { orderBy: { createdAt: "asc" } },
  clinic: { select: { nameEn: true, nameAr: true } },
  patient: { select: { mrn: true, firstNameEn: true, lastNameEn: true } },
  amendments: { orderBy: { amendedAt: "asc" } },
  signedBy: { select: { displayName: true } },
  tenant: { select: { encounterAutoLockHours: true } },
};

type EncounterRow = Prisma.EncounterGetPayload<{ include: typeof encounterIncludeDef }>;

function isPhysicianRole(role: UserRole | undefined): boolean {
  return role === UserRole.PHYSICIAN || String(role) === "PHYSICIAN";
}

function assertPhysicianEncounterAccess(viewer: JwtUser | undefined, encounter: { clinicianId: string }): void {
  if (viewer && isPhysicianRole(viewer.role) && encounter.clinicianId !== viewer.userId) {
    throw new ForbiddenException("You can only work on encounters assigned to you");
  }
}

@Injectable()
export class EncountersService {
  private readonly logger = new Logger(EncountersService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly patients: PatientsService,
    private readonly frontDeskFlow: FrontDeskFlowService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly drugCatalog: DrugCatalogService,
    private readonly rxSafety: RxSafetyCheckService,
    private readonly audit: AuditService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly uploads: UploadBlobStorage,
    private readonly commissionCharges: CommissionChargeService,
    private readonly recordShare: RecordShareService,
    private readonly appointmentOutbox: AppointmentOutboxService,
    private readonly documentProcessing: DocumentProcessingService,
    @Optional() private readonly freeForever?: import("../free-forever/free-forever.service").FreeForeverService,
  ) {}

  private mapDiag(d: {
    id: string;
    icd10Code: string;
    descriptionEn: string;
    descriptionAr: string | null;
    isPrimary: boolean;
  }): DiagnosisDto {
    return {
      id: d.id,
      icd10Code: d.icd10Code,
      descriptionEn: d.descriptionEn,
      descriptionAr: d.descriptionAr,
      isPrimary: d.isPrimary,
    };
  }

  private mapMed(m: {
    id: string;
    drugName: string;
    drugProductId: string | null;
    drugUnverified: boolean;
    safetyOverrideReason: string | null;
    dosage: string | null;
    route: string | null;
    frequency: string | null;
    duration: string | null;
    instructions: string | null;
    quantity?: number | null;
    quantityUnit?: string | null;
    refills?: number | null;
  }): EncounterMedicationDto {
    return {
      id: m.id,
      drugName: m.drugName,
      drugProductId: m.drugProductId,
      drugUnverified: m.drugUnverified,
      safetyOverrideReason: m.safetyOverrideReason,
      dosage: m.dosage,
      route: m.route,
      frequency: m.frequency,
      duration: m.duration,
      instructions: m.instructions,
      quantity: m.quantity ?? null,
      quantityUnit: m.quantityUnit ?? null,
      refills: m.refills ?? null,
    };
  }

  private mapDoc(d: {
    id: string;
    kind: EncounterDocumentKind;
    originalFileName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: Date;
  }): EncounterDocumentDto {
    return {
      id: d.id,
      kind: d.kind,
      originalFileName: d.originalFileName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      createdAt: d.createdAt.toISOString(),
    };
  }

  private async enrichVisitBalanceDue(
    tenantId: string,
    encounterId: string,
    dto: EncounterDetailDto,
  ): Promise<EncounterDetailDto> {
    if (dto.financialsVisible === false) {
      dto.visitBalanceDueAmount = null;
      dto.visitBalanceDueCurrency = null;
      dto.visitBalanceRevenueId = null;
      return dto;
    }
    const receivable = await getEncounterVisitFeeReceivableSummary(this.prisma, tenantId, encounterId);
    if (receivable) {
      dto.visitBalanceDueAmount = receivable.amount;
      dto.visitBalanceDueCurrency = receivable.currency;
      dto.visitBalanceRevenueId = receivable.revenueEntryId;
    } else {
      dto.visitBalanceDueAmount = null;
      dto.visitBalanceDueCurrency = null;
      dto.visitBalanceRevenueId = null;
    }
    return dto;
  }

  private async sendRecallInstruction(tenantId: string, enc: { id: string; clinicId: string; patientId: string }, due: Date | null | undefined, issuedAt: Date): Promise<void> {
    if (!due) return;
    try {
      if (!this.featureFlags || !(await this.featureFlags.isEnabled(tenantId, CONTINUITY_EVENTS_FLAG))) return;
      const patient = await this.prisma.patient.findFirst({ where: { id: enc.patientId, tenantId }, select: { isSample: true } });
      if (!patient || patient.isSample) return;
      const aggregateId = recallApprovalRef(enc.id);
      const dup = await this.prisma.outboxEvent.findFirst({ where: { tenantId, type: OUTBOX_EVENT.RECALL_INSTRUCTION_ISSUED, aggregateType: "Recall", aggregateId }, select: { id: true } });
      if (dup) return;
      const payload = { ...recallInstructionData({ encounterId: enc.id, clinicId: enc.clinicId, patientRef: enc.patientId, dueAt: due, issuedAt }), aggregateType: "Recall", aggregateId };
      await this.prisma.outboxEvent.create({ data: { tenantId, type: OUTBOX_EVENT.RECALL_INSTRUCTION_ISSUED, aggregateType: "Recall", aggregateId, payload: payload as Prisma.InputJsonValue, target: "KIORLY", status: "PENDING", attempts: 0, nextAttemptAt: new Date() } });
    } catch (e) {
      this.logger.warn(`recall instruction not queued for encounter ${enc.id}: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`);
    }
  }

  private async moneyOverrides(tenantId: string, viewer?: JwtUser): Promise<UserMoneyVisibilityOverrides> {
    return loadUserMoneyVisibilityOverrides(this.prisma, tenantId, viewer?.userId);
  }

  private mapEncounter(
    e: EncounterRow,
    opts?: { lite?: boolean; viewer?: JwtUser; overrides?: UserMoneyVisibilityOverrides },
  ): EncounterDetailDto {
    const lite = opts?.lite ?? false;
    const overrides = opts?.overrides ?? DEFAULT_MONEY_VISIBILITY_OVERRIDES;
    const financialsVisible = opts?.viewer
      ? encounterFinancialsVisible(opts.viewer, e.clinicianId, overrides)
      : true;
    const patient = e.patient;
    return {
      id: e.id,
      clinicId: e.clinicId,
      clinicNameEn: e.clinic?.nameEn ?? null,
      clinicNameAr: e.clinic?.nameAr ?? null,
      patientId: e.patientId,
      ...(patient
        ? {
            patientMrn: patient.mrn,
            patientName: `${patient.firstNameEn} ${patient.lastNameEn}`.trim(),
          }
        : {}),
      clinicianId: e.clinicianId,
      status: e.status,
      visitType: e.visitType,
      chiefComplaint: e.chiefComplaint,
      subjective: e.subjective,
      objective: e.objective,
      assessment: e.assessment,
      plan: e.plan,
      vitalsJson:
        e.vitalsJson && typeof e.vitalsJson === "object" && !Array.isArray(e.vitalsJson)
          ? (e.vitalsJson as Record<string, unknown>)
          : null,
      heartRate: e.heartRate ?? null,
      spo2: e.spo2 ?? null,
      bpSystolic: e.bpSystolic ?? null,
      bpDiastolic: e.bpDiastolic ?? null,
      temperature: e.temperature != null ? Number(e.temperature) : null,
      weightKg: e.weightKg != null ? Number(e.weightKg) : null,
      heightCm: e.heightCm != null ? Number(e.heightCm) : null,
      noMedications: e.noMedications,
      visitFeeAmount: financialsVisible ? Number(e.visitFeeAmount) : 0,
      visitFeeCurrency: e.visitFeeCurrency,
      financialsVisible,
      appointmentId: e.appointmentId ?? null,
      finalizedAt: e.finalizedAt ? e.finalizedAt.toISOString() : null,
      clinicalTemplateId: e.clinicalTemplateId ?? null,
      specialtyFormResponses:
        e.specialtyFormResponses && typeof e.specialtyFormResponses === "object" && !Array.isArray(e.specialtyFormResponses)
          ? (e.specialtyFormResponses as Record<string, unknown>)
          : null,
      noteLockedAt: e.noteLockedAt ? e.noteLockedAt.toISOString() : null,
      signedAt: e.signedAt ? e.signedAt.toISOString() : null,
      amendReason: e.amendReason ?? null,
      amendedAt: e.amendedAt ? e.amendedAt.toISOString() : null,
      signedByName: e.signedBy?.displayName ?? null,
      noteLocksAt: encounterLockAt(e, autoLockHours(e.tenant.encounterAutoLockHours))?.toISOString() ?? null,
      amendments: e.amendments.map((a) => ({
        id: a.id,
        reason: a.reason,
        amendedByName: a.amendedByName,
        amendedAt: a.amendedAt.toISOString(),
        wasLocked: a.wasLocked,
        resignedByName: a.resignedByName ?? null,
        resignedAt: a.resignedAt ? a.resignedAt.toISOString() : null,
      })),
      followUpDueAt: e.followUpDueAt ? e.followUpDueAt.toISOString() : null,
      followUpWeeks: e.followUpWeeks ?? null,
      followUpNote: e.followUpNote ?? null,
      followUpStatus: e.followUpStatus,
      diagnoses: e.diagnoses.map((d) => this.mapDiag(d)),
      medications: lite ? [] : e.medications.map((m) => this.mapMed(m)),
      documents: lite ? [] : e.documents.map((d) => this.mapDoc(d)),
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    };
  }

  async listForTenant(
    tenantId: string,
    patientId: string | undefined,
    patientSearchStr: string | undefined,
    fromStr: string | undefined,
    toStr: string | undefined,
    pageStr?: string,
    pageSizeStr?: string,
    sortByStr?: string,
    sortOrderStr?: string,
    viewer?: JwtUser
  ) {
    const { page, pageSize, skip } = parsePageParams(pageStr, pageSizeStr);
    const sortField = pickSortField(sortByStr, ["createdAt", "updatedAt", "visitType", "status"] as const, "createdAt");
    const sortDir = parseSortOrder(sortOrderStr);
    /** Patient chart: show all encounters for the patient (no reporting-period slice). */
    const where: Prisma.EncounterWhereInput = {
      tenantId,
      ...(patientId ? { patientId } : {}),
    };
    if (viewer && isPhysicianRole(viewer.role)) {
      where.clinicianId = viewer.userId;
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, viewer.userId);
      if (!net.length) {
        return paginate([], 0, page, pageSize);
      }
      where.clinicId = { in: net };
    } else if (viewer && hasAnyRoleInSet(viewer, CLINIC_SCOPE_ROLES)) {
      const scopes = await this.prisma.clinicAdminScope.findMany({
        where: { tenantId, userId: viewer.userId },
        select: { clinicId: true },
      });
      const ids = scopes.map((s) => s.clinicId);
      if (!ids.length) {
        return paginate([], 0, page, pageSize);
      }
      where.clinicId = { in: ids };
    }
    const ps = patientSearchStr?.trim();
    if (ps && !patientId) {
      where.patient = {
        is: {
          deletedAt: null,
          OR: [
            { firstNameEn: { contains: ps, mode: "insensitive" } },
            { lastNameEn: { contains: ps, mode: "insensitive" } },
            { mrn: { contains: ps, mode: "insensitive" } },
          ],
        },
      };
    }
    if (!patientId) {
      const zone = await reportingZone(this.prisma, tenantId);
      const { start, end, to: periodTo } = resolveLedgerListingRange(fromStr, toStr, zone);
      where.createdAt = { gte: start, lte: end };
    }
    const [total, rows] = await Promise.all([
      this.prisma.encounter.count({ where }),
      this.prisma.encounter.findMany({
        where,
        orderBy: { [sortField]: sortDir },
        skip,
        take: pageSize,
        include: encounterIncludeDef,
      }),
    ]);
    const moneyVis = await this.moneyOverrides(tenantId, viewer);
    return paginate(
      rows.map((r) => this.mapEncounter(r, { lite: true, viewer, overrides: moneyVis })),
      total,
      page,
      pageSize
    );
  }

  /**
   * Branch scope for clinic-scoped roles (CLINIC_ADMIN / BRANCH_MANAGER): these roles may only read or act on an
   * encounter whose clinic is one of their ClinicAdminScope rows. Other roles are not restricted here (physicians
   * are handled by assertPhysicianEncounterAccess, group roles see the whole tenant).
   */
  private async assertEncounterInBranchScope(
    tenantId: string,
    viewer: JwtUser | undefined,
    clinicId: string,
  ): Promise<void> {
    if (!viewer || !hasAnyRoleInSet(viewer, CLINIC_SCOPE_ROLES)) return;
    const scope = await this.prisma.clinicAdminScope.findFirst({
      where: { tenantId, userId: viewer.userId, clinicId },
      select: { id: true },
    });
    if (!scope) {
      throw new ForbiddenException("This encounter is outside your assigned clinics");
    }
  }

  async getById(tenantId: string, id: string, viewer?: JwtUser): Promise<EncounterDetailDto> {
    const row = await this.prisma.encounter.findFirst({
      where: { id, tenantId },
      include: encounterIncludeDef,
    });
    if (!row) throw new NotFoundException("Encounter not found");
    if (viewer && isPhysicianRole(viewer.role) && row.clinicianId !== viewer.userId) {
      throw new ForbiddenException("You can only open encounters assigned to you");
    }
    await this.assertEncounterInBranchScope(tenantId, viewer, row.clinicId);
    await this.applyAutoNoteLockIfDue(tenantId, row.id);
    const fresh = await this.prisma.encounter.findFirst({ where: { id, tenantId }, include: encounterIncludeDef });
    const moneyVis = await this.moneyOverrides(tenantId, viewer);
    return this.enrichVisitBalanceDue(
      tenantId,
      id,
      this.mapEncounter(fresh ?? row, { viewer, overrides: moneyVis }),
    );
  }

  private async applyAutoNoteLockIfDue(tenantId: string, encounterId: string): Promise<void> {
    await syncEncounterLock(this.prisma, tenantId, encounterId);
  }

  /**
   * CARE_PLAN_SUGGESTED (contracts 1.13.0): enforces clinic branch scope for clinic-scoped roles (CLINIC_ADMIN /
   * BRANCH_MANAGER) before delegating to the record-share service, which owns the consent check and the outbox write.
   */
  async suggestCarePlan(tenantId: string, encounterId: string, viewer?: JwtUser) {
    const enc = await this.prisma.encounter.findFirst({
      where: { id: encounterId, tenantId },
      select: { clinicId: true },
    });
    if (!enc) throw new NotFoundException("Encounter not found");
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    return this.recordShare.suggestCarePlan(tenantId, encounterId);
  }

  async create(tenantId: string, actor: JwtUser, dto: CreateEncounterDto): Promise<EncounterDetailDto> {
    let clinicianId: string;
    if (isPhysicianRole(actor.role)) {
      clinicianId = actor.userId;
    } else {
      let raw = dto.clinicianId?.trim() || null;
      const aptId = dto.appointmentId?.trim();
      if (!raw && aptId) {
        const apt = await this.prisma.appointment.findFirst({
          where: { id: aptId, tenantId, patientId: dto.patientId },
          select: { clinicianId: true },
        });
        raw = apt?.clinicianId ?? null;
      }
      if (!raw) throw new BadRequestException("clinicianId is required (or link a booked appointment to infer the physician)");
      await assertActiveSchedulingPhysician(this.prisma, tenantId, raw);
      clinicianId = raw;
    }

    const moneyVisCreate = await this.moneyOverrides(tenantId, actor);
    const canSetVisitFees = canEditEncounterFeesForViewer(actor, clinicianId, moneyVisCreate);
    if (!canSetVisitFees) {
      dto.visitFeeAmount = undefined;
      dto.visitFeeCurrency = undefined;
      dto.visitCollection = undefined;
    }

    const [clinic, patient] = await Promise.all([
      this.prisma.clinic.findFirst({ where: { id: dto.clinicId, tenantId } }),
      this.prisma.patient.findFirst({ where: { id: dto.patientId, tenantId, deletedAt: null } }),
    ]);
    if (!clinic) throw new BadRequestException("Invalid clinicId");
    if (!patient) throw new BadRequestException("Invalid patientId");
    // Clinic-scoped roles may only create encounters in the branches assigned to them (deny by default).
    await this.assertEncounterInBranchScope(tenantId, actor, dto.clinicId);
    await assertPatientProfileComplete(this.prisma, tenantId, dto.patientId);

    if (hasPatientAcquisitionInput(dto)) {
      validatePatientAcquisition(dto);
    }

    const appointmentIdOpt = dto.appointmentId?.trim() || null;

    const tenantRow = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { defaultVisitFee: true, market: true },
    });
    const orgDefaultVisitFee = effectiveTenantVisitFee(
      tenantRow ?? { defaultVisitFee: null },
      tenantRow?.market ?? null,
    );
    const visitFeeCurrencyPreview = await this.resolveVisitFeeCurrency(tenantId, dto.clinicId, dto.visitFeeCurrency);
    let linkedAppointmentFeePreview: number | null = null;
    if (appointmentIdOpt) {
      const apt = await this.prisma.appointment.findFirst({
        where: { id: appointmentIdOpt, tenantId },
        select: { feeAmount: true },
      });
      linkedAppointmentFeePreview = apt ? Number(apt.feeAmount) : null;
    }
    const visitFeeFromDtoPreview =
      dto.visitFeeAmount !== undefined && dto.visitFeeAmount !== null ? Number(dto.visitFeeAmount) : null;
    const visitFeePreview =
      visitFeeFromDtoPreview != null && Number.isFinite(visitFeeFromDtoPreview) && visitFeeFromDtoPreview >= 0
        ? visitFeeFromDtoPreview
        : linkedAppointmentFeePreview != null && linkedAppointmentFeePreview >= 0
          ? linkedAppointmentFeePreview
          : orgDefaultVisitFee;
    const { resolveTenantTransferCollectionContext } = await import("../common/market-transfer-context");
    const transferCtx = await resolveTenantTransferCollectionContext(this.prisma, this.featureFlags, tenantId);
    const collectionOpts = {
      allowedTransferChannels: transferCtx.allowedTransferChannels,
      paymentMethods: transferCtx.paymentMethods,
    };
    const visitCollectionPreview = parseVisitCollectionForAmount(
      visitFeePreview,
      dto.visitCollection ??
        (visitFeePreview > 0 ? { mode: VisitCollectionMode.CASH_ON_VISIT } : undefined),
      collectionOpts,
    );
    let transferVerificationStatus: TransferVerificationStatus | undefined;
    if (
      visitCollectionPreview.transferChannel &&
      visitCollectionPreview.transferReference &&
      visitFeePreview > 0
    ) {
      transferVerificationStatus = await resolveTransferVerification(
        visitCollectionPreview.transferChannel,
        visitCollectionPreview.transferReference,
        visitFeePreview,
        visitFeeCurrencyPreview,
        transferCtx.paymentMethods,
      );
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, include: { market: true } });
      if (!tenant) throw new BadRequestException("Tenant not found");
      const defaultFee = effectiveTenantVisitFee(tenant, tenant.market);

      let linkAppointmentId: string | null = null;
      let linkedAppointmentFee: number | null = null;
      if (appointmentIdOpt) {
        const apt = await tx.appointment.findFirst({
          where: { id: appointmentIdOpt, tenantId, patientId: dto.patientId },
        });
        if (!apt) throw new BadRequestException("Appointment not found for this patient");
        const linkableStatuses = new Set<AppointmentStatus>([
          AppointmentStatus.SCHEDULED,
          AppointmentStatus.CONFIRMED,
          AppointmentStatus.CHECKED_IN,
        ]);
        if (!linkableStatuses.has(apt.status)) {
          throw new BadRequestException("This appointment cannot be linked to a new encounter");
        }
        const existingDraft = await tx.encounter.findFirst({
          where: {
            appointmentId: appointmentIdOpt,
            tenantId,
            status: { in: [EncounterStatus.DRAFT, EncounterStatus.AMENDED] },
          },
        });
        if (existingDraft) {
          throw new BadRequestException("An open encounter is already linked to this appointment");
        }
        linkAppointmentId = appointmentIdOpt;
        linkedAppointmentFee = Number(apt.feeAmount);
      }

      const visitFeeFromDto =
        dto.visitFeeAmount !== undefined && dto.visitFeeAmount !== null ? Number(dto.visitFeeAmount) : null;
      const visitFeeAmount =
        visitFeeFromDto != null && Number.isFinite(visitFeeFromDto) && visitFeeFromDto >= 0
          ? visitFeeFromDto
          : linkedAppointmentFee != null && linkedAppointmentFee >= 0
            ? linkedAppointmentFee
            : defaultFee;

      const visitFeeCurrency = await this.resolveVisitFeeCurrency(
        tenantId,
        dto.clinicId,
        dto.visitFeeCurrency,
      );

      const enc = await tx.encounter.create({
        data: {
          tenantId,
          clinicId: dto.clinicId,
          patientId: dto.patientId,
          clinicianId,
          visitType: dto.visitType,
          chiefComplaint: dto.chiefComplaint ?? null,
          status: EncounterStatus.DRAFT,
          visitFeeAmount,
          visitFeeCurrency,
          appointmentId: linkAppointmentId,
        },
        include: encounterIncludeDef,
      });

      if (linkAppointmentId) {
        await tx.appointment.update({
          where: { id: linkAppointmentId },
          data: { feeAmount: visitFeeAmount },
        });
        await this.frontDeskFlow.onEncounterStarted(tx, tenantId, linkAppointmentId);
      }

      const visitCollection =
        visitFeeAmount === visitFeePreview
          ? visitCollectionPreview
          : parseVisitCollectionForAmount(
              visitFeeAmount,
              dto.visitCollection ??
                (visitFeeAmount > 0 ? { mode: VisitCollectionMode.CASH_ON_VISIT } : undefined),
              collectionOpts,
            );

      await upsertEncounterVisitFeeRevenue(tx, {
        tenantId,
        clinicId: dto.clinicId,
        encounterId: enc.id,
        appointmentId: linkAppointmentId,
        amount: visitFeeAmount,
        currency: visitFeeCurrency,
        collection: visitCollection,
        patientId: dto.patientId,
        transferVerificationStatus,
        clinicTaxRin: clinic.taxRegistrationNumber,
        vatPercent: Number(clinic.invoiceVatPercent ?? 0),
        actorUserId: actor.userId,
      });

      if (hasPatientAcquisitionInput(dto)) {
        await tx.patient.update({
          where: { id: dto.patientId },
          data: patientAcquisitionUpdateData(dto),
        });
      }

      return enc;
    });
    if (dto.patientAllergies?.length) {
      await this.patients.mergePatientAllergies(tenantId, dto.patientId, actor, dto.patientAllergies, row.id);
    }
    const moneyVis = await this.moneyOverrides(tenantId, actor);
    return this.enrichVisitBalanceDue(
      tenantId,
      row.id,
      this.mapEncounter(row, { viewer: actor, overrides: moneyVis }),
    );
  }

  private async ensureEditableEncounter(enc: { id: string; tenantId: string }) {
    await assertEncounterWritable(this.prisma, enc.tenantId, enc.id);
  }

  private ensureEditable(status: EncounterStatus) {
    if (status === EncounterStatus.FINALIZED) {
      throw new BadRequestException("Encounter is finalized and cannot be edited");
    }
  }

  private assertCanUploadEncounterDocument(kind: EncounterDocumentKind, status: EncounterStatus): void {
    if (kind === EncounterDocumentKind.LAB || kind === EncounterDocumentKind.RADIOLOGY) {
      if (
        status === EncounterStatus.DRAFT ||
        status === EncounterStatus.AMENDED ||
        status === EncounterStatus.FINALIZED
      ) {
        return;
      }
      throw new BadRequestException("Lab and radiology uploads require a draft, amended, or finalized encounter");
    }
    this.ensureEditable(status);
  }

  async amend(tenantId: string, viewer: JwtUser, encounterId: string, reason: string): Promise<EncounterDetailDto> {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId } });
    if (!enc) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, enc);
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    if (enc.status !== EncounterStatus.FINALIZED) {
      throw new BadRequestException("Only finalized encounters can be amended");
    }
    if (!hasAnyRole(viewer, [UserRole.GROUP_SUPERVISOR, UserRole.GROUP_ADMIN]) && enc.clinicianId !== viewer.userId) {
      throw new ForbiddenException("Only the assigned clinician or a supervisor can amend a signed note");
    }
    const trimmed = reason.trim();
    if (trimmed.length < 3) throw new BadRequestException("Amend reason is required");
    const wasLocked = Boolean(await syncEncounterLock(this.prisma, tenantId, encounterId));
    const author = await this.prisma.user.findFirst({
      where: { id: viewer.userId, tenantId },
      select: { displayName: true },
    });
    const amendedAt = new Date();
    let revokedRxTokens = 0;
    let supersededRx: { id: string; version: number }[] = [];
    const row = await this.prisma.$transaction(async (tx) => {
      // ERX P0-1: the issued Rx is being replaced; every QR/PDF token for it stops verifying (public view: "superseded").
      const sup = await supersedeOnAmend(tx, tenantId, encounterId, "AMENDED");
      revokedRxTokens = sup.revokedTokens;
      supersededRx = sup.superseded;
      // ERX P2-6: tell Kiorly and Pharmacy the old version is replaced, in this same transaction (once per version; nothing is sent for a Rx that never left the Clinic).
      // The new version is the next snapshot number; the re-sign writes exactly that one.
      if (sup.superseded.length) {
        const pat = await tx.patient.findFirst({ where: { id: enc.patientId, tenantId }, select: { isSample: true } });
        for (const old of sup.superseded) {
          await enqueueRxLifecycleEvent(tx, {
            tenantId,
            encounterId,
            patientIsSample: !pat || pat.isSample,
            kind: "SUPERSEDED",
            prescriptionId: rxPrescriptionId(encounterId, old.version),
            data: prescriptionSupersededData({ encounterId, version: old.version, clinicId: enc.clinicId, patientRef: enc.patientId, digestSha256: old.digestSha256, reasonCode: "AMENDED", supersededAt: amendedAt }),
          });
        }
      }
      await tx.encounterAmendment.create({
        data: {
          tenantId,
          encounterId,
          reason: trimmed,
          amendedByUserId: viewer.userId,
          amendedByName: author?.displayName ?? "",
          amendedAt,
          wasLocked,
        },
      });
      return tx.encounter.update({
        where: { id: encounterId },
        data: {
          status: EncounterStatus.AMENDED,
          amendReason: trimmed,
          amendedByUserId: viewer.userId,
          amendedAt,
          noteLockedAt: null,
        },
        include: encounterIncludeDef,
      });
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: viewer.userId,
      clinicId: enc.clinicId,
      action: "ENCOUNTER_AMENDED",
      resource: "Encounter",
      resourceId: encounterId,
      metadata: { reason: trimmed, wasLocked, previousSignedAt: enc.signedAt?.toISOString() ?? null, revokedRxTokens },
    });
    // The prescribing doctor is told when somebody else amended (replaced) their issued prescription. Flagged (ERX_DOCTOR_NOTICES), never throws.
    for (const old of supersededRx) {
      await writeErxNotice(this.prisma, { tenantId, clinicId: enc.clinicId, encounterId, version: old.version, kind: "RX_SUPERSEDED", recipientUserId: enc.clinicianId, actorUserId: viewer.userId, dedupeKey: `supersede:${old.id}` });
    }
    const moneyVis = await this.moneyOverrides(tenantId, viewer);
    return this.mapEncounter(row, { viewer, overrides: moneyVis });
  }

  private async deletePrescriptionDocuments(tenantId: string, encounterId: string): Promise<void> {
    const docs = await this.prisma.encounterDocument.findMany({
      where: { tenantId, encounterId, kind: EncounterDocumentKind.PRESCRIPTION },
    });
    if (docs.length === 0) return;
    await this.prisma.encounterDocument.deleteMany({
      where: { tenantId, encounterId, kind: EncounterDocumentKind.PRESCRIPTION },
    });
    await Promise.all(docs.map((d) => this.uploads.deleteObject("encounters", d.relativePath)));
    await adjustTenantStorageBytes(this.prisma, tenantId, -docs.reduce((sum, d) => sum + d.sizeBytes, 0));
  }

  /** Fields compared by the T12 conflict check: the sent value against the stored one, as plain strings. */
  private static readonly GUARDED_FIELDS = ["visitType", "chiefComplaint", "subjective", "objective", "assessment", "plan", "heartRate", "spo2", "bpSystolic", "bpDiastolic", "temperature", "weightKg", "heightCm", "noMedications"] as const;

  /**
   * Slice C T12: optimistic concurrency for offline editors. With `baseUpdatedAt` the edit is applied only if the draft is still at that version (an atomic compare-and-swap on `updatedAt`);
   * otherwise 409 ENCOUNTER_CONFLICT with the server values of the fields the client tried to change. An identical edit that is already in place (a replay after a lost response) is a 200 no-op.
   * Without `baseUpdatedAt` nothing changes (last write wins, as before).
   */
  async update(tenantId: string, id: string, dto: UpdateEncounterDto, viewer?: JwtUser): Promise<EncounterDetailDto> {
    if (!dto.baseUpdatedAt) return this.updateUnguarded(tenantId, id, dto, viewer);
    const base = new Date(dto.baseUpdatedAt);
    if (Number.isNaN(base.getTime())) throw new BadRequestException("baseUpdatedAt must be an ISO date-time");
    const existing = await this.prisma.encounter.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, existing);
    await this.assertEncounterInBranchScope(tenantId, viewer, existing.clinicId);
    const sent = EncountersService.GUARDED_FIELDS.filter((k) => (dto as Record<string, unknown>)[k] !== undefined);
    const norm = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? Number(String(v)).toString() : String(v));
    const mine = (k: string) => norm((dto as Record<string, unknown>)[k]);
    const theirs = (k: string) => norm((existing as unknown as Record<string, unknown>)[k]);
    const sameAsServer = sent.length > 0 && sent.every((k) => (k === "temperature" || k === "weightKg" || k === "heightCm" ? Number(mine(k)) === Number(theirs(k)) : mine(k) === theirs(k)));
    const conflict = async () => {
      const cur = ((await this.prisma.encounter.findFirst({ where: { id, tenantId } })) ?? existing) as unknown as Record<string, unknown> & { updatedAt: Date }; // fresh: the value the winner just stored
      return new ConflictException({
        code: "ENCOUNTER_CONFLICT",
        message: "This note was changed after the version you edited. Nothing was overwritten; review the current values and send your change again.",
        serverUpdatedAt: cur.updatedAt.toISOString(),
        serverValues: Object.fromEntries(sent.map((k) => [k, cur[k] === null ? null : typeof cur[k] === "object" ? Number(String(cur[k])) : cur[k]])),
        yourFields: sent,
        refetch: true, // when a parallel writer won the swap its field values may still be in flight: the client reloads the note before it decides
      });
    };
    if (existing.updatedAt.getTime() !== base.getTime()) {
      if (sameAsServer) return this.updateUnguarded(tenantId, id, { ...dto, baseUpdatedAt: undefined, ...Object.fromEntries(sent.map((k) => [k, undefined])) } as UpdateEncounterDto, viewer); // replay: already applied, answer with the current note
      throw await conflict();
    }
    const bumped = new Date(Math.max(Date.now(), base.getTime() + 1));
    const claimed = await this.prisma.$executeRaw`UPDATE "Encounter" SET "updatedAt" = ${bumped} WHERE id = ${id} AND "tenantId" = ${tenantId} AND "updatedAt" = ${base}`;
    if (claimed !== 1) throw await conflict(); // a parallel writer won the swap
    try {
      return await this.updateUnguarded(tenantId, id, { ...dto, baseUpdatedAt: undefined } as UpdateEncounterDto, viewer);
    } catch (e) {
      await this.prisma.$executeRaw`UPDATE "Encounter" SET "updatedAt" = ${base} WHERE id = ${id} AND "tenantId" = ${tenantId} AND "updatedAt" = ${bumped}`; // a refused edit leaves the version where the client had it
      throw e;
    }
  }

  private async updateUnguarded(tenantId: string, id: string, dto: UpdateEncounterDto, viewer?: JwtUser): Promise<EncounterDetailDto> {
    const existing = await this.prisma.encounter.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, existing);
    await this.assertEncounterInBranchScope(tenantId, viewer, existing.clinicId);
    await this.ensureEditableEncounter(existing);
    const moneyVis = viewer ? await this.moneyOverrides(tenantId, viewer) : DEFAULT_MONEY_VISIBILITY_OVERRIDES;

    const data: Prisma.EncounterUpdateInput = {};
    if (dto.visitType !== undefined) data.visitType = dto.visitType;
    if (dto.chiefComplaint !== undefined) data.chiefComplaint = dto.chiefComplaint;
    if (dto.subjective !== undefined) data.subjective = dto.subjective;
    if (dto.objective !== undefined) data.objective = dto.objective;
    if (dto.assessment !== undefined) data.assessment = dto.assessment;
    if (dto.plan !== undefined) data.plan = dto.plan;
    if (dto.vitalsJson !== undefined) data.vitalsJson = dto.vitalsJson as Prisma.InputJsonValue;
    if (dto.heartRate !== undefined) data.heartRate = dto.heartRate;
    if (dto.spo2 !== undefined) data.spo2 = dto.spo2;
    if (dto.bpSystolic !== undefined) data.bpSystolic = dto.bpSystolic;
    if (dto.bpDiastolic !== undefined) data.bpDiastolic = dto.bpDiastolic;
    if (dto.temperature !== undefined) {
      data.temperature = new Prisma.Decimal(String(dto.temperature));
    }
    if (dto.weightKg !== undefined) {
      data.weightKg = new Prisma.Decimal(String(dto.weightKg));
    }
    if (dto.heightCm !== undefined) {
      data.heightCm = new Prisma.Decimal(String(dto.heightCm));
    }
    if (dto.clinicalTemplateId !== undefined) {
      data.clinicalTemplate = dto.clinicalTemplateId
        ? { connect: { id: dto.clinicalTemplateId } }
        : { disconnect: true };
    }
    if (dto.specialtyFormResponses !== undefined) {
      data.specialtyFormResponses = dto.specialtyFormResponses as Prisma.InputJsonValue;
    }
    if (dto.followUpWeeks !== undefined) {
      if (dto.followUpWeeks <= 0) {
        data.followUpWeeks = null;
        data.followUpDueAt = null;
        data.followUpStatus = EncounterFollowUpStatus.NONE;
      } else {
        data.followUpWeeks = dto.followUpWeeks;
        const due = new Date();
        due.setDate(due.getDate() + dto.followUpWeeks * 7);
        data.followUpDueAt = due;
        data.followUpStatus = EncounterFollowUpStatus.PENDING_BOOKING;
      }
    }
    if (dto.followUpNote !== undefined) {
      data.followUpNote = dto.followUpNote?.trim() || null;
    }
    if (dto.noMedications !== undefined) {
      data.noMedications = dto.noMedications;
      if (dto.noMedications) {
        await this.prisma.encounterMedication.deleteMany({ where: { encounterId: id, tenantId } });
        await this.deletePrescriptionDocuments(tenantId, id);
      }
    }

    const visitFeeProvided = dto.visitFeeAmount !== undefined && dto.visitFeeAmount !== null;
    const visitFeeCurrencyProvided = dto.visitFeeCurrency !== undefined;
    const collectionProvided = dto.visitCollection !== undefined;
    if (
      viewer &&
      (visitFeeProvided || visitFeeCurrencyProvided || collectionProvided) &&
      !canEditEncounterFeesForViewer(viewer, existing.clinicianId, moneyVis)
    ) {
      throw new ForbiddenException("You do not have permission to edit encounter visit fees");
    }
    if (visitFeeCurrencyProvided) {
      data.visitFeeCurrency = await this.resolveVisitFeeCurrency(
        tenantId,
        existing.clinicId,
        dto.visitFeeCurrency,
      );
    }
    if (visitFeeProvided) {
      const newFee = Number(dto.visitFeeAmount);
      if (!Number.isFinite(newFee) || newFee < 0) {
        throw new BadRequestException("visitFeeAmount must be a non-negative number");
      }
      data.visitFeeAmount = new Prisma.Decimal(String(newFee));
    }

    if (visitFeeProvided || visitFeeCurrencyProvided || collectionProvided) {
      const newFee = visitFeeProvided ? Number(dto.visitFeeAmount) : Number(existing.visitFeeAmount);
      const priorRevenue = await this.prisma.revenueEntry.findFirst({
        where: { tenantId, encounterId: id, category: "VISIT_FEE" },
      });
      const { resolveTenantTransferCollectionContext } = await import("../common/market-transfer-context");
      const transferCtx = await resolveTenantTransferCollectionContext(this.prisma, this.featureFlags, tenantId);
      const collectionOpts = {
        allowedTransferChannels: transferCtx.allowedTransferChannels,
        paymentMethods: transferCtx.paymentMethods,
      };
      let visitCollection: ReturnType<typeof parseVisitCollectionForAmount>;
      const priorCollected =
        priorRevenue?.collectionMode != null && Number(priorRevenue.grossAmount ?? 0) > 0;
      const priorPaid = priorRevenue ? Number(priorRevenue.grossAmount) : 0;
      if (dto.visitCollection !== undefined) {
        if (priorCollected && newFee > priorPaid + 0.001) {
          visitCollection = { collectionMode: null, transferChannel: null, transferReference: null };
        } else if (priorCollected) {
          visitCollection = {
            collectionMode: priorRevenue!.collectionMode,
            transferChannel: priorRevenue.transferChannel,
            transferReference: priorRevenue.transferReference,
          };
        } else {
          visitCollection = parseVisitCollectionForAmount(newFee, dto.visitCollection, collectionOpts);
        }
      } else if (newFee > 0 && priorRevenue?.collectionMode) {
        visitCollection = {
          collectionMode: priorRevenue.collectionMode,
          transferChannel: priorRevenue.transferChannel,
          transferReference: priorRevenue.transferReference,
        };
      } else {
        visitCollection = parseVisitCollectionForAmount(newFee, undefined, collectionOpts);
      }
      const clinicRow = await this.prisma.clinic.findFirst({
        where: { id: existing.clinicId, tenantId },
        select: { taxRegistrationNumber: true, invoiceVatPercent: true },
      });
      let transferVerificationStatus: TransferVerificationStatus | undefined;
      const feeIncreaseAfterPayment = priorCollected && newFee > priorPaid + 0.001;
      if (
        !feeIncreaseAfterPayment &&
        visitCollection.transferChannel &&
        visitCollection.transferReference &&
        newFee > 0
      ) {
        const feeCurrency =
          data.visitFeeCurrency !== undefined
            ? String(data.visitFeeCurrency)
            : existing.visitFeeCurrency;
        transferVerificationStatus = await resolveTransferVerification(
          visitCollection.transferChannel,
          visitCollection.transferReference,
          newFee,
          feeCurrency,
          transferCtx.paymentMethods,
        );
      }
      const row = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.encounter.update({
          where: { id },
          data,
          include: encounterIncludeDef,
        });

        await upsertEncounterVisitFeeRevenue(tx, {
          tenantId,
          clinicId: existing.clinicId,
          encounterId: id,
          appointmentId: existing.appointmentId,
          amount: newFee,
          currency: updated.visitFeeCurrency,
          collection: visitCollection,
          patientId: existing.patientId,
          transferVerificationStatus,
          clinicTaxRin: clinicRow?.taxRegistrationNumber,
          vatPercent: Number(clinicRow?.invoiceVatPercent ?? 0),
          actorUserId: viewer?.userId ?? null,
        });

        if (existing.appointmentId && visitFeeProvided) {
          await tx.appointment.update({
            where: { id: existing.appointmentId },
            data: { feeAmount: new Prisma.Decimal(String(newFee)) },
          });
        }

        return updated;
      });
      return this.enrichVisitBalanceDue(
        tenantId,
        id,
        this.mapEncounter(row, { viewer, overrides: moneyVis }),
      );
    }

    const row = await this.prisma.encounter.update({
      where: { id },
      data,
      include: encounterIncludeDef,
    });
    return this.mapEncounter(row, { viewer, overrides: moneyVis });
  }

  async addDiagnosis(
    tenantId: string,
    encounterId: string,
    dto: AddDiagnosisDto,
    viewer?: JwtUser
  ): Promise<DiagnosisDto> {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId } });
    if (!enc) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, enc);
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    this.ensureEditable(enc.status);

    if (dto.isPrimary) {
      await this.prisma.diagnosis.updateMany({
        where: { encounterId, tenantId },
        data: { isPrimary: false },
      });
    }

    const d = await this.prisma.diagnosis.create({
      data: {
        tenantId,
        encounterId,
        icd10Code: dto.icd10Code.trim(),
        descriptionEn: dto.descriptionEn,
        descriptionAr: dto.descriptionAr ?? null,
        isPrimary: dto.isPrimary ?? false,
      },
    });
    return this.mapDiag(d);
  }

  async removeDiagnosis(
    tenantId: string,
    encounterId: string,
    diagnosisId: string,
    viewer?: JwtUser
  ): Promise<void> {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId } });
    if (!enc) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, enc);
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    this.ensureEditable(enc.status);

    const res = await this.prisma.diagnosis.deleteMany({
      where: { id: diagnosisId, encounterId, tenantId },
    });
    if (res.count === 0) throw new NotFoundException("Diagnosis not found");
  }

  async addMedication(
    tenantId: string,
    encounterId: string,
    dto: AddEncounterMedicationDto,
    viewer?: JwtUser
  ): Promise<EncounterMedicationDto> {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId } });
    if (!enc) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, enc);
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    await this.ensureEditableEncounter(enc);

    const marketId = await this.drugCatalog.resolveMarketIdForTenant(tenantId);
    let drugName = dto.drugName.trim();
    let drugProductId: string | null = dto.drugProductId?.trim() || null;
    let drugUnverified = false;
    if (drugProductId) {
      const product = await this.prisma.drugProduct.findFirst({
        where: { id: drugProductId, marketId, isActive: true },
      });
      if (!product) throw new BadRequestException("Drug product not found in market catalog");
      drugName = this.drugCatalog.formatPrintedDrugName(product);
    } else {
      drugUnverified = true;
    }

    const existingMeds = await this.prisma.encounterMedication.findMany({
      where: { encounterId, tenantId },
      select: { drugName: true, drugProductId: true },
    });
    const items = [
      ...existingMeds.map((m) => ({ drugName: m.drugName, drugProductId: m.drugProductId })),
      { drugName, drugProductId },
    ];
    const safety = await this.rxSafety.checkRx(tenantId, enc.patientId, items);
    const blocking = safety.alerts.filter((a) => a.requiresOverride);
    const overrideReason = dto.safetyOverrideReason?.trim() || null;
    // WP3: recall / restricted-class hard stops can never be overridden (only present when CLINICAL_SAFETY_V2_ENABLED).
    const hardStops = safety.alerts.filter((a) => a.hardStop);
    if (hardStops.length > 0) {
      throw new BadRequestException({
        message: "Blocked by a safety hard stop that cannot be overridden",
        errorCode: "RX_SAFETY_HARD_STOP",
        alerts: hardStops,
      });
    }
    if (this.rxSafety.v2Enabled() && overrideReason && blocking.length > 0) {
      const denial = this.rxSafety.softOverrideDenial(viewer?.role ?? "", overrideReason);
      if (denial) throw new BadRequestException({ message: denial, errorCode: "RX_SAFETY_OVERRIDE_DENIED" });
    }
    if (blocking.length > 0 && !overrideReason) {
      throw new BadRequestException({
        message: "Documented override required for major or contraindicated medication alerts",
        errorCode: "RX_SAFETY_OVERRIDE_REQUIRED",
        alerts: blocking,
      });
    }
    if (overrideReason && blocking.length > 0) {
      await this.audit.recordEvent({
        tenantId,
        actorId: viewer?.userId ?? null,
        clinicId: enc.clinicId,
        action: "RX_SAFETY_OVERRIDE",
        resource: "Encounter",
        resourceId: encounterId,
        metadata: { patientId: enc.patientId, reason: overrideReason, alerts: blocking, drugName },
      });
    }

    const m = await this.prisma.encounterMedication.create({
      data: {
        tenantId,
        encounterId,
        drugName,
        drugProductId,
        drugUnverified,
        safetyOverrideReason: overrideReason,
        dosage: dto.dosage?.trim() || null,
        route: dto.route?.trim() || null,
        frequency: dto.frequency?.trim() || null,
        duration: dto.duration?.trim() || null,
        instructions: dto.instructions?.trim() || null,
        quantity: dto.quantity ?? null,
        quantityUnit: dto.quantityUnit?.trim() || null,
        refills: dto.refills ?? null,
      },
    });
    // WP3: alert and override evidence (no-op unless CLINICAL_SAFETY_V2_ENABLED).
    const events = await this.rxSafety.recordAlerts(tenantId, enc.patientId, { encounterId, encounterMedicationId: m.id }, items, safety.alerts);
    if (overrideReason) {
      for (const e of events.filter((x) => x.alert.requiresOverride)) {
        await this.rxSafety.recordResponse(tenantId, e.id, { id: viewer?.userId ?? "", role: viewer?.role ?? "" }, "OVERRIDE", overrideReason);
      }
    }
    if (drugProductId && enc.clinicianId) {
      await this.drugCatalog.recordClinicianUsage(tenantId, enc.clinicianId, drugProductId);
    }
    await this.prisma.encounter.update({
      where: { id: encounterId },
      data: { noMedications: false },
    });
    return this.mapMed(m);
  }

  async removeMedication(
    tenantId: string,
    encounterId: string,
    medicationId: string,
    viewer?: JwtUser
  ): Promise<void> {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId } });
    if (!enc) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, enc);
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    this.ensureEditable(enc.status);
    const res = await this.prisma.encounterMedication.deleteMany({
      where: { id: medicationId, encounterId, tenantId },
    });
    if (res.count === 0) throw new NotFoundException("Medication not found");
  }

  async uploadDocument(
    tenantId: string,
    encounterId: string,
    kind: EncounterDocumentKind,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
    viewer?: JwtUser,
    options?: { replaceDocumentId?: string | null },
  ): Promise<EncounterDocumentDto> {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId } });
    if (!enc) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, enc);
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    this.assertCanUploadEncounterDocument(kind, enc.status);
    await this.ensureEditableEncounter(enc);

    if (!file?.buffer?.length) throw new BadRequestException("Missing file");
    if (file.size > MAX_UPLOAD_BYTES) throw new BadRequestException("File too large (max 25MB)");
    const mime = file.mimetype || "application/octet-stream";
    if (!ALLOWED_MIME.has(mime)) throw new BadRequestException(`Unsupported file type: ${mime}`);

    const replaceDocumentId = options?.replaceDocumentId?.trim() || null;
    if (replaceDocumentId) {
      const existing = await this.prisma.encounterDocument.findFirst({
        where: { id: replaceDocumentId, encounterId, tenantId, kind },
      });
      if (!existing) throw new NotFoundException("Document to replace not found");
      await this.prisma.encounterDocument.delete({ where: { id: existing.id } });
      await this.uploads.deleteObject("encounters", existing.relativePath);
      await adjustTenantStorageBytes(this.prisma, tenantId, -existing.sizeBytes);
    }

    // Prescriptions are additive (multiple files per encounter). Only "no medications"
    // clears all Rx docs — never wipe siblings on a normal upload.
    if (kind === EncounterDocumentKind.PRESCRIPTION) {
      await this.prisma.encounter.update({
        where: { id: encounterId },
        data: { noMedications: false },
      });
    }

    const docId = randomUUID();
    const base = path.basename(file.originalname || "upload").replace(/[^\w.\-]+/g, "_").slice(0, 120) || "upload";
    const relativePath = `${tenantId}/${encounterId}/${docId}-${base}`;
    const row = await this.prisma.$transaction(async (tx) => {
      // S02: the storage quota check, the insert and the byte increment are one unit under the tenant quota lock.
      await this.freeForever?.assertCanStoreBytes(tenantId, file.size, { tx });
      await this.uploads.put("encounters", relativePath, file.buffer, mime);
      const created = await tx.encounterDocument.create({
        data: {
          id: docId,
          tenantId,
          encounterId,
          kind,
          originalFileName: file.originalname || base,
          mimeType: mime,
          sizeBytes: file.size,
          relativePath,
          originalSizeBytes: file.size,
          processingStatus: "NONE",
        },
      });
      await adjustTenantStorageBytes(tx, tenantId, file.size);
      return created;
    });
    void this.documentProcessing.enqueueProcessDocument(tenantId, "EncounterDocument", row.id);
    return this.mapDoc(row);
  }

  async getDocumentFileMeta(
    tenantId: string,
    encounterId: string,
    documentId: string,
    viewer?: JwtUser
  ): Promise<{ storageKey: string; mimeType: string; originalFileName: string }> {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId } });
    if (!enc) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, enc);
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    const doc = await this.prisma.encounterDocument.findFirst({
      where: { id: documentId, encounterId, tenantId },
    });
    if (!doc) throw new NotFoundException("Document not found");
    await this.uploads.assertExists("encounters", doc.relativePath);
    return { storageKey: doc.relativePath, mimeType: doc.mimeType, originalFileName: doc.originalFileName };
  }

  openDocumentReadStream(storageKey: string) {
    return this.uploads.getReadStream("encounters", storageKey);
  }

  async removeDocument(tenantId: string, encounterId: string, documentId: string, viewer?: JwtUser): Promise<void> {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId } });
    if (!enc) throw new NotFoundException("Encounter not found");
    assertPhysicianEncounterAccess(viewer, enc);
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    this.ensureEditable(enc.status);

    const doc = await this.prisma.encounterDocument.findFirst({
      where: { id: documentId, encounterId, tenantId },
    });
    if (!doc) throw new NotFoundException("Document not found");
    await this.prisma.encounterDocument.delete({ where: { id: documentId } });
    await this.uploads.deleteObject("encounters", doc.relativePath);
    await adjustTenantStorageBytes(this.prisma, tenantId, -doc.sizeBytes);
  }

  async finalize(tenantId: string, viewer: JwtUser, encounterId: string): Promise<EncounterDetailDto> {
    const enc = await this.prisma.encounter.findFirst({
      where: { id: encounterId, tenantId },
      include: { medications: true, documents: true },
    });
    if (!enc) throw new NotFoundException("Encounter not found");
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    if (enc.status === EncounterStatus.FINALIZED) {
      throw new BadRequestException("Already finalized");
    }
    if (enc.clinicianId) {
      await assertClinicianBillingSeatActive(this.prisma, tenantId, enc.clinicianId);
    }
    const canFinalizeAny =
      hasAnyRole(viewer, [UserRole.GROUP_SUPERVISOR, UserRole.GROUP_ADMIN]);
    if (!canFinalizeAny && enc.clinicianId !== viewer.userId) {
      throw new ForbiddenException("Only the assigned clinician can finalize this encounter");
    }
    const prescriptionCount = enc.documents.filter((d) => d.kind === EncounterDocumentKind.PRESCRIPTION).length;
    const hasManualMeds = enc.medications.length > 0;
    const hasPrescription = prescriptionCount > 0;
    if (!enc.noMedications && !hasManualMeds && !hasPrescription) {
      throw new BadRequestException(
        'Add at least one medication, upload a prescription, or enable "no medications prescribed"'
      );
    }
    if (enc.noMedications && (hasManualMeds || hasPrescription)) {
      throw new BadRequestException('Remove medications/prescription or disable "no medications prescribed"');
    }

    const aptId = enc.appointmentId;
    if (aptId) {
      const { assertScheduledTransferFeeCollected } = await import("../appointments/appointment-transfer-fee.guard");
      await assertScheduledTransferFeeCollected(this.prisma, tenantId, aptId);
    }
    // ERX P0-2: signing a visit that carries a prescription needs a verified prescriber (setting erx.require_verified_prescriber).
    let gate: { verification: string; warnings: ErxWarning[] } = { verification: "NOT_CHECKED", warnings: [] };
    if (hasManualMeds) {
      // E16 safety P0: a controlled medicine is never issued electronically (always on, before any other gate).
      const [ctlMeds, ctlTenant] = await Promise.all([
        this.prisma.encounterMedication.findMany({ where: { encounterId, tenantId }, select: { drugName: true, drugProduct: { select: { controlledSchedule: true, ingredients: { select: { ingredient: { select: { nameEn: true } } } } } } } }),
        this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { clinicalConfig: true } } } }),
      ]);
      assertNoControlledMedication(
        ctlMeds.map((m) => ({ drugName: m.drugName, product: m.drugProduct ? { controlledSchedule: m.drugProduct.controlledSchedule, ingredientNames: m.drugProduct.ingredients.map((i) => i.ingredient.nameEn) } : null })),
        ctlTenant?.market?.clinicalConfig,
      );
      gate = await applyPrescriberGate(
        { prisma: this.prisma, audit: this.audit, flags: this.featureFlags },
        { tenantId, clinicId: enc.clinicId, encounterId, prescriberUserId: viewer.userId, actorId: viewer.userId, action: "SIGN" },
      );
      // D-1 (30 Nov 2026): minimum signature trust level per market, fail closed. Off unless ERX_TRUST_ENFORCE is set (no key exists yet), so no extra query by default.
      if (erxTrustEnforced()) {
        const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { code: true, clinicalConfig: true } } } });
        assertRxTrust({ clinicalConfig: t?.market?.clinicalConfig, market: t?.market?.code ?? null, drugClass: "STANDARD" });
      }
    }
    // ADR-066: resolved before the transaction (it may open a cloud client); a configuration error is a signing failure, not a crash. Null while ERX_SIGNER is off.
    let rxSigner: Awaited<ReturnType<typeof getRxSigner>> = null;
    if (hasManualMeds) {
      try { rxSigner = await getRxSigner(); }
      catch (e) {
        if (erxTrustEnforced()) throw new ConflictException({ code: "ERX_SIGNING_FAILED", message: "The prescription could not be electronically signed, so it was not issued. You can print the unsigned paper form." });
        this.logger.warn(`eRx signer unavailable: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`);
      }
    }
    const finalizedAt = new Date();

    const followPatch =
      enc.followUpWeeks && enc.followUpWeeks > 0 && !enc.followUpDueAt
        ? (() => {
            const due = new Date(finalizedAt);
            due.setDate(due.getDate() + enc.followUpWeeks! * 7);
            return {
              followUpDueAt: due,
              followUpStatus: EncounterFollowUpStatus.PENDING_BOOKING,
            };
          })()
        : enc.followUpWeeks && enc.followUpWeeks > 0
          ? { followUpStatus: EncounterFollowUpStatus.PENDING_BOOKING }
          : {};

    const signer =
      enc.status === EncounterStatus.AMENDED
        ? await this.prisma.user.findFirst({ where: { id: viewer.userId, tenantId }, select: { displayName: true } })
        : null;
    const row = await this.prisma.$transaction(async (tx) => {
      if (enc.status === EncounterStatus.AMENDED) {
        await tx.encounterAmendment.updateMany({
          where: { tenantId, encounterId, resignedAt: null },
          data: { resignedAt: finalizedAt, resignedByUserId: viewer.userId, resignedByName: signer?.displayName ?? "" },
        });
      }
      const updated = await tx.encounter.update({
        where: { id: encounterId },
        data: {
          status: EncounterStatus.FINALIZED,
          finalizedAt,
          signedAt: finalizedAt,
          signedByUserId: viewer.userId,
          ...followPatch,
        },
        include: encounterIncludeDef,
      });
      // CM05: freeze the signed note (SOAP, vitals, diagnoses, template answers) as an immutable version with its SHA-256, in the same transaction
      await writeNoteSnapshot(tx, {
        tenantId,
        encounterId,
        provenance: enc.status === EncounterStatus.AMENDED ? NOTE_PROVENANCE.RESIGNED : NOTE_PROVENANCE.SIGNED,
        signedAt: finalizedAt,
        signedByUserId: viewer.userId,
      });
      // ERX P0-5: freeze the Rx exactly as signed (canonical JSON + SHA-256); an amend + re-sign writes the next version linked to the previous one.
      if (hasManualMeds) {
        const source = await loadSnapshotSource(tx, tenantId, encounterId);
        if (source) {
          const snap = await writeSnapshot(tx, {
            tenantId,
            encounterId,
            source,
            issuedByUserId: viewer.userId,
            prescriberVerification: gate.verification,
            provenance: RxSnapshotProvenance.SIGNED_AT_ISSUE,
          });
          // ADR-066: sign the digest with the managed key. Off unless ERX_SIGNER is set (rxSigner is then null and nothing happens). When ERX_TRUST_ENFORCE is on a
          // failure refuses the sign-off (the transaction rolls back, nothing is half signed, the doctor can still print the unsigned paper form); when it is off the
          // prescription stays level L1 (digest and token only) and the failure is logged without PHI.
          if (rxSigner) {
            try {
              await signSnapshot(tx, rxSigner, snap, enc.clinicId, { prescriberId: enc.clinicianId });
            } catch (e) {
              if (erxTrustEnforced()) {
                throw new ConflictException({ code: "ERX_SIGNING_FAILED", message: "The prescription could not be electronically signed, so it was not issued. You can print the unsigned paper form." });
              }
              this.logger.warn(`eRx signing failed for encounter ${encounterId}: ${e instanceof ErxSigningError ? e.reason : "error"}`);
            }
          }
        }
      }
      if (aptId) {
        await this.frontDeskFlow.onEncounterEnded(tx, aptId);
        const before = await tx.appointment.findFirst({
          where: { id: aptId, tenantId },
          select: { status: true, clinicId: true, bookingSource: true },
        });
        await tx.appointment.update({
          where: { id: aptId },
          data: { status: AppointmentStatus.COMPLETED, endsAt: finalizedAt },
        });
        await syncHomeVisitWithAppointmentStatus(tx, tenantId, aptId, AppointmentStatus.COMPLETED);
        await this.commissionCharges.onComplete(tx, tenantId, aptId);
        // KX-09 §04: finalizing the note completes the visit, so the COMPLETED (+ review-eligible) events must reach Kiorly too.
        if (before && before.status !== AppointmentStatus.COMPLETED) {
          await this.appointmentOutbox.emitStatusChange(
            {
              tenantId,
              appointmentId: aptId,
              clinicId: before.clinicId,
              previousStatus: before.status,
              nextStatus: AppointmentStatus.COMPLETED,
              bookingSource: before.bookingSource,
            },
            tx,
          );
        }
      }
      return updated;
    });
    // Depth Master 06.08 (clinic.continuity_events, default OFF): a follow-up the clinician set on a signed visit is the approval the Platform recall needs.
    // Ids, a closed kind and a due date only. Never blocks the sign-off; one event per encounter (the approval ref is stable).
    await this.sendRecallInstruction(tenantId, enc, row.followUpDueAt, finalizedAt);
    // KX-11 — share signed visit / Rx with Kiorly only when patient consented to those scopes.
    try {
      void this.recordShare.shareAfterSignOff(tenantId, encounterId).catch(() => undefined);
    } catch {
      /* tests may inject a stub without shareAfterSignOff */
    }
    const moneyVis = await this.moneyOverrides(tenantId, viewer);
    const dto = await this.enrichVisitBalanceDue(
      tenantId,
      encounterId,
      this.mapEncounter(row, { viewer, overrides: moneyVis }),
    );
    return gate.warnings.length ? { ...dto, warnings: gate.warnings } : dto;
  }

  private assertCanDeleteEncounter(viewer: JwtUser): void {
    assertOrgClinicalDeleteRole(viewer, "encounters");
  }

  async delete(tenantId: string, id: string, viewer: JwtUser): Promise<{ ok: true; id: string }> {
    this.assertCanDeleteEncounter(viewer);
    const enc = await this.prisma.encounter.findFirst({
      where: { id, tenantId },
      include: { documents: true },
    });
    if (!enc) throw new NotFoundException("Encounter not found");
    await this.assertEncounterInBranchScope(tenantId, viewer, enc.clinicId);
    await this.ensureEditableEncounter(enc);
    // Retention floor (10 years): a visit that issued a prescription is part of the record and is not hard deleted inside the floor.
    if (await rxRetentionHold(this.prisma, tenantId, id)) {
      throw new ConflictException({ code: "RX_RETENTION_HOLD", message: "This visit issued a prescription and must be kept for 10 years, so it cannot be deleted." });
    }

    const documentPaths = enc.documents.map((d) => d.relativePath);
    const appointmentId = enc.appointmentId;

    await this.prisma.$transaction(async (tx) => {
      await voidPostedRevenuesWithFiscalReturns(tx, tenantId, { encounterId: id }, "Return", { actorUserId: viewer.userId, reasonCode: "ENCOUNTER_DELETED" });
      await detachRevenueFromEncounter(tx, tenantId, id);
      await tx.encounter.delete({ where: { id } });

      if (appointmentId) {
        const otherEnc = await tx.encounter.findFirst({
          where: { tenantId, appointmentId, id: { not: id } },
        });
        if (!otherEnc) {
          const apt = await tx.appointment.findFirst({ where: { id: appointmentId, tenantId } });
          if (apt && (apt.status === AppointmentStatus.CHECKED_IN || apt.status === AppointmentStatus.COMPLETED)) {
            await this.frontDeskFlow.onEncounterCancelled(tx, tenantId, appointmentId);
            await tx.appointment.update({
              where: { id: appointmentId },
              data: { status: AppointmentStatus.CHECKED_IN },
            });
          }
        }
      }
    });

    await Promise.all(
      documentPaths.map((path) => this.uploads.deleteObject("encounters", path).catch(() => undefined)),
    );

    return { ok: true, id };
  }

  private async resolveVisitFeeCurrency(
    tenantId: string,
    clinicId: string,
    currency?: string,
  ): Promise<string> {
    const code = currency?.trim();
    if (code) {
      if (!isBaseCurrency(code)) throw new BadRequestException("Invalid visit fee currency");
      return code;
    }
    return resolveClinicCurrency(this.prisma, tenantId, clinicId);
  }
}
