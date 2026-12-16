import { PATIENT_HAS_NO_CLINICAL_DATA } from "../../common/clinical-data-guard";
import { randomBytes, randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, Optional } from "@nestjs/common";
import {
  AppointmentStatus,
  BookingSource,
  ImportEntity,
  ImportJobStatus,
  PatientAcquisitionChannel,
  Prisma,
  UserRole,
  type ImportJob,
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import type { CountryCode } from "libphonenumber-js";
import { AuditService } from "../../audit/audit.service";
import { hasRole } from "../../common/effective-roles";
import { normalizePhoneToE164 } from "../../common/phone-e164";
import { PrismaService } from "../../prisma/prisma.service";
import { clinicDayZone, clinicMonth } from "../../scheduling";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../../storage/upload-blob.storage";
import { adjustTenantStorageBytes } from "../../storage/storage-usage.service";
import { rowIdempotencyKey } from "@kiorly/patient-identity";
import { detectInputFormat, parseSpreadsheet, toCsv } from "./import-parse";
import { applyPatientMapping, engineRowChecks, fetchExistingCandidates, isTemplateHeaderRow, planPatientRows, reviewFields, suggestPatientMapping, toPlanRecord, type PatientMapTarget } from "./import-identity";
import { IMPORT_COLUMNS, mapHeaders } from "./import-templates";
import {
  phoneKey,
  resolveNationalIdPattern,
  validateImport,
  type AppointmentImportRow,
  type ImportRowError,
  type ImportValidationContext,
  type PatientImportRow,
  type PriceImportRow,
  type StaffImportRow,
} from "./import-validate";
import { registrationProvenance } from "../../patient-identity/registration-provenance.contract";

export const IMPORT_UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;
export const IMPORT_MAX_ROWS = 20_000;
const CHUNK = 1000;
const PREVIEW_ROWS = 20;
const ERROR_PREVIEW = 500;

/** A patient created by an import may only be rolled back while nothing clinical or financial hangs off it (shared rule, common/clinical-data-guard). */
const NO_CLINICAL_DATA = PATIENT_HAS_NO_CLINICAL_DATA;

export type ImportActor = { tenantId: string; userId: string; actingRepUserId?: string | null };

/** SKIP / MERGE: the original exact phone / national id matching. REVIEW: the identity engine planner (possible matches and conflicts go to a staff review list; nothing is merged or overwritten). */
export type DedupeMode = "SKIP" | "MERGE" | "REVIEW";
export const DEDUPE_MODES: readonly DedupeMode[] = ["SKIP", "MERGE", "REVIEW"];

type CreatedIds = { patients?: string[]; appointments?: string[]; catalogItems?: string[]; users?: string[] };

@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);
  /** In-flight commits (tests await these to measure end-to-end duration). */
  readonly running = new Map<string, Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly uploads: UploadBlobStorage,
    @Optional() private readonly freeForever?: import("../../free-forever/free-forever.service").FreeForeverService,
  ) {}

  private async buildContext(tenantId: string, entity: ImportEntity): Promise<ImportValidationContext> {
    const tenant = await this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { market: { select: { code: true, clinicalConfig: true, defaultTimezone: true } } },
    });
    const country = tenant.market?.code ?? "EG";
    const ctx: ImportValidationContext = {
      country,
      nationalIdPattern: resolveNationalIdPattern(tenant.market?.code ?? null, tenant.market?.clinicalConfig),
      patientsByPhone: new Map(),
      patientsByNationalId: new Map(),
      patientsByMrn: new Map(),
      cliniciansByEmail: new Map(),
      clinicsByName: new Map(),
      defaultClinic: null,
      catalogCodes: new Set(),
      userEmails: new Set(),
    };
    if (entity === ImportEntity.PATIENTS || entity === ImportEntity.APPOINTMENTS) {
      const patients = await this.prisma.patient.findMany({
        where: { tenantId, deletedAt: null },
        select: { id: true, mrn: true, phone: true, nationalId: true },
      });
      for (const p of patients) {
        const e164 = normalizePhoneToE164(p.phone, country as CountryCode);
        const key = phoneKey(e164 ?? p.phone);
        if (key && !ctx.patientsByPhone.has(key)) ctx.patientsByPhone.set(key, { id: p.id, mrn: p.mrn });
        if (p.nationalId) ctx.patientsByNationalId.set(p.nationalId.trim(), { id: p.id, mrn: p.mrn });
        ctx.patientsByMrn.set(p.mrn, { id: p.id });
      }
    }
    if (entity === ImportEntity.APPOINTMENTS) {
      const users = await this.prisma.user.findMany({
        where: {
          tenantId,
          deletedAt: null,
          OR: [{ role: UserRole.PHYSICIAN }, { additionalRoles: { has: UserRole.PHYSICIAN } }],
        },
        select: { id: true, email: true },
      });
      for (const u of users) ctx.cliniciansByEmail.set(u.email.toLowerCase(), u.id);
      const clinics = await this.prisma.clinic.findMany({
        where: { tenantId },
        select: { id: true, nameEn: true, nameAr: true, timezone: true },
        orderBy: { createdAt: "asc" },
      });
      const fallbackTz = tenant.market?.defaultTimezone?.trim() || "UTC";
      for (const c of clinics) {
        const entry = { id: c.id, timezone: c.timezone?.trim() || fallbackTz };
        ctx.clinicsByName.set(c.nameEn.trim().toLowerCase(), entry);
        if (c.nameAr) ctx.clinicsByName.set(c.nameAr.trim().toLowerCase(), entry);
        ctx.defaultClinic ??= entry;
      }
    }
    if (entity === ImportEntity.PRICE_LIST) {
      const items = await this.prisma.serviceCatalogItem.findMany({ where: { tenantId }, select: { code: true } });
      for (const i of items) ctx.catalogCodes.add(i.code.toUpperCase());
    }
    if (entity === ImportEntity.STAFF) {
      const users = await this.prisma.user.findMany({ where: { tenantId }, select: { email: true } });
      for (const u of users) ctx.userEmails.add(u.email.toLowerCase());
    }
    return ctx;
  }

  async upload(
    actor: ImportActor,
    entity: ImportEntity,
    file: { originalname: string; buffer: Buffer; mimetype: string },
    dedupeMode: DedupeMode = "SKIP",
    opts: { mapping?: Record<string, PatientMapTarget | null> } = {},
  ) {
    if (!Object.values(ImportEntity).includes(entity)) throw new BadRequestException("entity is invalid");
    if (!DEDUPE_MODES.includes(dedupeMode)) throw new BadRequestException("dedupeMode is invalid");
    if (dedupeMode === "REVIEW" && entity !== ImportEntity.PATIENTS) throw new BadRequestException({ message: "REVIEW applies to patient imports only", code: "IMPORT_REVIEW_PATIENTS_ONLY" });
    let rows: string[][];
    try {
      rows = parseSpreadsheet(file.originalname, file.buffer);
    } catch {
      throw new BadRequestException({ message: "Unreadable spreadsheet", code: "IMPORT_FILE_UNREADABLE" });
    }
    if (rows.length - 1 > IMPORT_MAX_ROWS) {
      throw new BadRequestException({ message: `At most ${IMPORT_MAX_ROWS} rows per file`, code: "IMPORT_TOO_MANY_ROWS" });
    }
    const inputFormat = detectInputFormat(file.originalname, file.buffer);

    // Patients: a file whose headers are not the template's own is re-laid out with the confirmed (or engine suggested) column mapping.
    let mappingApplied: Record<string, string> | null = null;
    let ignoredTargets: string[] = [];
    if (entity === ImportEntity.PATIENTS && rows.length) {
      let mapping = opts.mapping ?? null;
      if (!mapping && !isTemplateHeaderRow(mapHeaders(entity, rows[0]!).keys)) {
        const sug = suggestPatientMapping(rows[0]!).filter((x) => x.field && x.confidence >= 0.7);
        if (sug.some((x) => x.field === "mobile")) mapping = Object.fromEntries(sug.map((x) => [x.header, x.field as PatientMapTarget]));
      }
      if (mapping) {
        const applied = applyPatientMapping(rows, mapping);
        rows = applied.rows;
        ignoredTargets = applied.ignoredTargets;
        mappingApplied = Object.fromEntries(Object.entries(mapping).filter(([, v]) => v).map(([k, v]) => [k, v as string]));
      }
    }

    const jobId = randomUUID();
    const ext = inputFormat;
    const fileKey = `${actor.tenantId}/${jobId}.${ext}`;
    await this.uploads.put("imports", fileKey, file.buffer, file.mimetype || "application/octet-stream");
    // S02: the quota check, the ImportJob row and the byte gauge are one unit under the tenant quota
    // lock; two concurrent uploads cannot both pass the last byte of the storage cap. The blob is
    // removed again if the transaction does not commit.
    await this.prisma
      .$transaction(async (tx) => {
        await this.freeForever?.assertCanStoreBytes(actor.tenantId, file.buffer.length, { tx });
        await tx.importJob.create({
          data: {
            id: jobId,
            tenantId: actor.tenantId,
            entity,
            fileKey,
            fileSizeBytes: file.buffer.length,
            fileName: file.originalname.slice(0, 200),
            dedupeMode,
            createdBy: actor.userId,
            actingRepUserId: actor.actingRepUserId ?? null,
            inputFormat,
            mappingJson: mappingApplied ? ({ applied: mappingApplied, ignoredTargets } as Prisma.InputJsonValue) : undefined,
          },
        });
        await adjustTenantStorageBytes(tx, actor.tenantId, file.buffer.length);
      })
      .catch(async (err) => {
        await this.uploads.deleteObject("imports", fileKey).catch(() => undefined);
        throw err;
      });

    const ctx = await this.buildContext(actor.tenantId, entity);
    const result = validateImport(entity, rows, ctx);
    if (entity === ImportEntity.PATIENTS && !result.missingColumns.length) {
      // Egyptian aware checks on the national id (structure, real birth date, agreement with date of birth and sex). Failing rows move to the error list.
      const checked = engineRowChecks(result.valid as PatientImportRow[], ctx.country);
      result.valid = checked.valid;
      result.errors.push(...checked.errors);
      result.duplicateRows = (checked.valid as PatientImportRow[]).filter((r) => r.matchPatientId).length;
    }
    const errorRows = new Set(result.errors.map((e) => e.row)).size;
    const missing = result.missingColumns;
    const planned = dedupeMode === "REVIEW" && !missing.length;
    const jobResultData = {
      // REVIEW: the planner dry run still has to run (in the background); the job becomes READY when it is done.
      status: missing.length ? ImportJobStatus.FAILED : planned ? ImportJobStatus.VALIDATING : ImportJobStatus.READY,
      failureMessage: missing.length ? `MISSING_COLUMNS:${missing.join(",")}` : null,
      totalRows: result.totalRows,
      okRows: result.valid.length,
      errorRows,
      duplicateRows: result.duplicateRows,
      rowsJson: result.valid as unknown as Prisma.InputJsonValue,
      errorsJson: result.errors as unknown as Prisma.InputJsonValue,
      reportKey: null as string | null,
      reportSizeBytes: null as number | null,
      finishedAt: missing.length ? new Date() : null,
    };
    if (result.errors.length) {
      const reportKey = `${actor.tenantId}/${jobId}-errors.csv`;
      const reportBuf = this.errorReportCsv(entity, result.errors);
      const reportSizeBytes = reportBuf.length;
      await this.uploads.put("imports", reportKey, reportBuf, "text/csv");
      // S02: the error-report quota check, the ImportJob update and the byte gauge are one unit under
      // the tenant quota lock. The report blob is removed again if the transaction does not commit.
      await this.prisma
        .$transaction(async (tx) => {
          await this.freeForever?.assertCanStoreBytes(actor.tenantId, reportBuf.length, { tx });
          await tx.importJob.update({
            where: { id: jobId },
            data: { ...jobResultData, reportKey, reportSizeBytes },
          });
          if (reportSizeBytes) await adjustTenantStorageBytes(tx, actor.tenantId, reportSizeBytes);
        })
        .catch(async (err) => {
          await this.uploads.deleteObject("imports", reportKey).catch(() => undefined);
          throw err;
        });
    } else {
      await this.prisma.importJob.update({ where: { id: jobId }, data: jobResultData });
    }
    await this.audit.recordEvent({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      clinicId: null,
      action: "IMPORT_UPLOADED",
      resource: "ImportJob",
      resourceId: jobId,
      metadata: { entity, totalRows: result.totalRows, errorRows, dedupeMode, inputFormat, columnMapping: mappingApplied ? Object.keys(mappingApplied).length : 0, actingRepUserId: actor.actingRepUserId ?? null },
    });
    if (planned) this.schedule(jobId, () => this.runPlan(jobId, actor));
    return this.get(actor.tenantId, jobId);
  }

  /** Suggests which patient field each column holds (engine, Arabic and English headers) so the wizard can show the mapping step before anything is validated. */
  suggestMapping(file: { originalname: string; buffer: Buffer }) {
    let rows: string[][];
    try { rows = parseSpreadsheet(file.originalname, file.buffer); } catch { throw new BadRequestException({ message: "Unreadable spreadsheet", code: "IMPORT_FILE_UNREADABLE" }); }
    const header = rows[0] ?? [];
    return {
      headers: header,
      suggestions: suggestPatientMapping(header).map((s) => ({ header: s.header, field: s.field, confidence: s.confidence, reason: s.reason })),
      matchesTemplate: isTemplateHeaderRow(mapHeaders(ImportEntity.PATIENTS, header).keys),
      sampleRows: rows.slice(1, 4).map((r) => header.map((_, i) => (r[i] ?? "").slice(0, 40))),
      totalRows: Math.max(0, rows.length - 1),
      targets: ["name", "nameAr", "nameEn", "mobile", "nationalId", "dob", "sex", "email", "passportNo", "mrn", "approxAge"],
      unsupportedTargets: ["passportNo", "mrn", "approxAge"],
    };
  }

  private schedule(id: string, fn: () => Promise<void>) {
    const run = new Promise<void>((resolve) => {
      setImmediate(() => {
        fn()
          .catch((err: unknown) => this.logger.error(`import ${id} failed: ${err instanceof Error ? err.message : String(err)}`))
          .finally(() => { this.running.delete(id); resolve(); });
      });
    });
    this.running.set(id, run);
  }

  /** Dry run with the identity engine planner. Writes one ImportRowOutcome per skipped / review / conflict row; nothing is created. */
  async runPlan(id: string, actor: ImportActor): Promise<void> {
    const job = await this.prisma.importJob.findUniqueOrThrow({ where: { id } });
    try {
      const rows = (Array.isArray(job.rowsJson) ? job.rowsJson : []) as PatientImportRow[];
      const errors = (Array.isArray(job.errorsJson) ? job.errorsJson : []) as unknown as ImportRowError[];
      const country = (await this.buildContext(job.tenantId, ImportEntity.PATIENTS)).country;
      const existing = await fetchExistingCandidates(this.prisma, job.tenantId, rows, country);
      const plan = planPatientRows(rows, existing, country, errors);
      const byRow = new Map(rows.map((r) => [r.row, r]));
      const outcomes: Prisma.ImportRowOutcomeCreateManyInput[] = [];
      for (const p of plan.rows) {
        if (p.action === "CREATE" || p.action === "INVALID") continue;
        const review = p.action === "POSSIBLE_MATCH_REVIEW" || p.action === "CONFLICT";
        outcomes.push({
          tenantId: job.tenantId, jobId: id, rowNumber: p.rowNumber, idempotencyKey: p.idempotencyKey, action: p.action, codes: p.codes,
          matchedPatientId: p.matchedId && !p.matchedId.startsWith("row:") ? p.matchedId : null,
          status: review ? "PENDING_REVIEW" : "SKIPPED",
          payload: review ? ((byRow.get(p.rowNumber) ?? null) as unknown as Prisma.InputJsonValue) : undefined,
        });
      }
      for (let i = 0; i < outcomes.length; i += CHUNK) await this.prisma.importRowOutcome.createMany({ data: outcomes.slice(i, i + CHUNK), skipDuplicates: true });
      await this.prisma.importJob.update({
        where: { id },
        data: { status: ImportJobStatus.READY, planJson: { summary: plan.summary, country } as Prisma.InputJsonValue, duplicateRows: plan.summary.SKIP_ALREADY_EXISTS + plan.summary.SKIP_DUPLICATE_IN_FILE, okRows: plan.summary.CREATE },
      });
      await this.audit.recordEvent({ tenantId: job.tenantId, actorId: actor.userId, clinicId: null, action: "IMPORT_PLANNED", resource: "ImportJob", resourceId: id, metadata: { summary: plan.summary } });
    } catch (err) {
      await this.prisma.importJob.update({ where: { id }, data: { status: ImportJobStatus.FAILED, failureMessage: err instanceof Error ? err.message.slice(0, 500) : "PLAN_FAILED", finishedAt: new Date() } });
      throw err;
    }
  }

  private errorReportCsv(entity: ImportEntity, errors: ImportRowError[]): Buffer {
    const labels = new Map(IMPORT_COLUMNS[entity].map((c) => [c.key, `${c.en} / ${c.ar}`]));
    return toCsv([
      ["Row / الصف", "Column / العمود", "Error / الخطأ"],
      ...errors.map((e) => [String(e.row), labels.get(e.field) ?? e.field, e.code]),
    ]);
  }

  private async findJob(tenantId: string, id: string): Promise<ImportJob> {
    const job = await this.prisma.importJob.findFirst({ where: { id, tenantId } });
    if (!job) throw new NotFoundException("Import not found");
    return job;
  }

  private summary(job: ImportJob) {
    const valid = Array.isArray(job.rowsJson) ? (job.rowsJson as unknown[]) : [];
    const errors = Array.isArray(job.errorsJson) ? (job.errorsJson as unknown as ImportRowError[]) : [];
    return {
      id: job.id,
      entity: job.entity,
      fileName: job.fileName,
      status: job.status,
      dedupeMode: job.dedupeMode,
      totalRows: job.totalRows,
      okRows: job.okRows,
      errorRows: job.errorRows,
      duplicateRows: job.duplicateRows,
      createdRows: job.createdRows,
      mergedRows: job.mergedRows,
      failureMessage: job.failureMessage,
      hasErrorReport: Boolean(job.reportKey),
      inputFormat: job.inputFormat,
      progressDone: job.progressDone,
      plan: (job.planJson ?? null) as { summary: Record<string, number>; country: string } | null,
      mapping: (job.mappingJson ?? null) as { applied: Record<string, string>; ignoredTargets: string[] } | null,
      actingRepUserId: job.actingRepUserId,
      createdAt: job.createdAt.toISOString(),
      committedAt: job.committedAt?.toISOString() ?? null,
      finishedAt: job.finishedAt?.toISOString() ?? null,
      undoUntil: job.undoUntil?.toISOString() ?? null,
      undoneAt: job.undoneAt?.toISOString() ?? null,
      canUndo: (job.status === ImportJobStatus.DONE || (job.status === ImportJobStatus.FAILED && job.dedupeMode === "REVIEW" && job.createdRows > 0)) && !!job.undoUntil && job.undoUntil.getTime() > Date.now(),
      preview: valid.slice(0, PREVIEW_ROWS),
      errors: errors.slice(0, ERROR_PREVIEW),
    };
  }

  async get(tenantId: string, id: string) {
    const job = await this.findJob(tenantId, id);
    const grouped = job.dedupeMode === "REVIEW" ? await this.prisma.importRowOutcome.groupBy({ by: ["status"], where: { tenantId, jobId: id }, _count: { _all: true } }) : [];
    const n = (st: string) => grouped.find((g) => g.status === st)?._count._all ?? 0;
    return { ...this.summary(job), review: { pending: n("PENDING_REVIEW"), resolved: n("RESOLVED_CREATED") + n("RESOLVED_LINKED") + n("RESOLVED_SKIPPED") }, canRetry: job.status === ImportJobStatus.FAILED && job.dedupeMode === "REVIEW" && Array.isArray(job.rowsJson) && job.rowsJson.length > 0 };
  }

  async list(tenantId: string) {
    const jobs = await this.prisma.importJob.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return jobs.map((j) => {
      const { preview: _p, errors: _e, ...rest } = this.summary(j);
      return rest;
    });
  }

  async errorReport(tenantId: string, id: string) {
    const job = await this.findJob(tenantId, id);
    if (!job.reportKey) throw new NotFoundException("No error report");
    return {
      fileName: `${job.entity.toLowerCase()}-import-errors.csv`,
      stream: await this.uploads.getReadStream("imports", job.reportKey),
    };
  }

  /** Flip READY → COMMITTING and run the write in the background so the request returns immediately. */
  async commit(actor: ImportActor, id: string, dedupeMode?: DedupeMode) {
    const job = await this.findJob(actor.tenantId, id);
    if (dedupeMode && !DEDUPE_MODES.includes(dedupeMode)) throw new BadRequestException("dedupeMode is invalid");
    // A planned job keeps the mode it was planned with: switching it at commit would skip the review.
    if (dedupeMode && job.dedupeMode === "REVIEW" && dedupeMode !== "REVIEW") throw new BadRequestException({ message: "A job planned with REVIEW is committed with REVIEW", code: "IMPORT_MODE_LOCKED" });
    if (dedupeMode === "REVIEW" && job.dedupeMode !== "REVIEW") throw new BadRequestException({ message: "Upload the file again with REVIEW to plan it", code: "IMPORT_MODE_LOCKED" });
    const flipped = await this.prisma.importJob.updateMany({
      where: { id, tenantId: actor.tenantId, status: ImportJobStatus.READY },
      data: { status: ImportJobStatus.COMMITTING, ...(dedupeMode ? { dedupeMode } : {}) },
    });
    if (!flipped.count) throw new ConflictException({ message: `Import is ${job.status}`, code: "IMPORT_NOT_READY" });
    this.schedule(id, () => this.runCommit(id, actor));
    return this.get(actor.tenantId, id);
  }

  /** Re-runs a commit that stopped half way (a PLANNED patient import only). Rows already written are recognised by the ledger and skipped: nothing is created twice. */
  async retry(actor: ImportActor, id: string) {
    const job = await this.findJob(actor.tenantId, id);
    const flipped = await this.prisma.importJob.updateMany({ where: { id, tenantId: actor.tenantId, status: ImportJobStatus.FAILED, dedupeMode: "REVIEW", entity: ImportEntity.PATIENTS, rowsJson: { not: Prisma.DbNull } }, data: { status: ImportJobStatus.COMMITTING, failureMessage: null, finishedAt: null } });
    if (!flipped.count) throw new ConflictException({ message: `Import is ${job.status}`, code: "IMPORT_NOT_RETRYABLE" });
    this.schedule(id, () => this.runCommit(id, actor));
    return this.get(actor.tenantId, id);
  }

  async runCommit(id: string, actor: ImportActor): Promise<void> {
    const job = await this.prisma.importJob.findUniqueOrThrow({ where: { id } });
    const rows = (Array.isArray(job.rowsJson) ? job.rowsJson : []) as unknown[];
    const planned = job.entity === ImportEntity.PATIENTS && job.dedupeMode === "REVIEW";
    const created: CreatedIds = planned ? { patients: [...(((job.createdIdsJson ?? {}) as CreatedIds).patients ?? [])] } : {};
    let merged = 0;
    try {
      switch (job.entity) {
        case ImportEntity.PATIENTS:
          merged = planned ? await this.commitPatientsPlanned(job, rows as PatientImportRow[], created) : await this.commitPatients(job, rows as PatientImportRow[], created);
          break;
        case ImportEntity.APPOINTMENTS:
          await this.commitAppointments(job, rows as AppointmentImportRow[], created);
          break;
        case ImportEntity.PRICE_LIST:
          await this.commitPriceList(job, rows as PriceImportRow[], created);
          break;
        case ImportEntity.STAFF:
          await this.commitStaff(job, rows as StaffImportRow[], created);
          break;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 400) : "COMMIT_FAILED";
      if (planned) {
        // Partial failure: what was written stays (and can be undone), the ledger lets a retry carry on without duplicates.
        await this.prisma.importJob.update({
          where: { id },
          data: { status: ImportJobStatus.FAILED, failureMessage: `PARTIAL:${created.patients?.length ?? 0}/${rows.length}:${message}`.slice(0, 500), createdIdsJson: created as Prisma.InputJsonValue, createdRows: created.patients?.length ?? 0, finishedAt: new Date(), undoUntil: new Date(Date.now() + IMPORT_UNDO_WINDOW_MS) },
        });
        await this.recordImportEvents(job, created.patients?.length ?? 0, 0, Math.max(0, rows.length - (created.patients?.length ?? 0)));
        await this.audit.recordEvent({ tenantId: job.tenantId, actorId: actor.userId, clinicId: null, action: "IMPORT_PARTIAL_FAILURE", resource: "ImportJob", resourceId: id, metadata: { entity: job.entity, created: created.patients?.length ?? 0, total: rows.length } });
        throw err;
      }
      await this.deleteCreated(job.tenantId, created, false).catch(() => undefined);
      await this.prisma.importJob.update({
        where: { id },
        data: {
          status: ImportJobStatus.FAILED,
          failureMessage: message,
          finishedAt: new Date(),
        },
      });
      throw err;
    }
    const now = new Date();
    const createdRows = Object.values(created).reduce((n, ids) => n + (ids?.length ?? 0), 0);
    await this.prisma.importJob.update({
      where: { id },
      data: {
        status: ImportJobStatus.DONE,
        createdRows,
        mergedRows: merged,
        createdIdsJson: created as Prisma.InputJsonValue,
        progressDone: createdRows,
        rowsJson: planned ? undefined : Prisma.DbNull,
        committedAt: now,
        finishedAt: now,
        undoUntil: new Date(now.getTime() + IMPORT_UNDO_WINDOW_MS),
      },
    });
    if (job.entity === ImportEntity.PATIENTS) await this.recordImportEvents(job, created.patients?.length ?? 0, job.duplicateRows, job.errorRows);
    await this.audit.recordEvent({
      tenantId: job.tenantId,
      actorId: actor.userId,
      clinicId: null,
      action: "IMPORT_COMMITTED",
      resource: "ImportJob",
      resourceId: id,
      metadata: { entity: job.entity, createdRows, mergedRows: merged, actingRepUserId: job.actingRepUserId },
    });
  }

  /** Analytics for the batch (no personal data): created charts, rows skipped as already existing, rows that failed. Never blocks the import. */
  private async recordImportEvents(job: ImportJob, created: number, skipped: number, failed: number): Promise<void> {
    try {
      const base = { tenantId: job.tenantId, channel: "IMPORT" as const, refId: job.id, origin: "STANDALONE" };
      const data: Prisma.OnboardingEventCreateManyInput[] = [];
      if (created > 0) data.push({ ...base, stage: "COMPLETED", created: true, count: created });
      if (skipped > 0) data.push({ ...base, stage: "COMPLETED", created: false, duplicateConfirmed: true, count: skipped });
      if (failed > 0) data.push({ ...base, stage: "FAILED", created: false, count: failed });
      if (data.length) await this.prisma.onboardingEvent.createMany({ data });
    } catch (e) { this.logger.warn(`import analytics not recorded: ${e instanceof Error ? e.message : String(e)}`); }
  }

  /**
   * REVIEW mode commit: only rows the planner called CREATE are written. Rows sent to review, skipped or invalid are never written here, and existing patients are never touched.
   * Each chunk is one transaction (patients + ledger rows), so a crash leaves either all or none of a chunk and a retry skips what the ledger already holds.
   */
  private async commitPatientsPlanned(job: ImportJob, rows: PatientImportRow[], created: CreatedIds): Promise<number> {
    const known = await this.prisma.importRowOutcome.findMany({ where: { jobId: job.id }, select: { rowNumber: true } });
    const settled = new Set(known.map((k) => k.rowNumber));
    const fresh = rows.filter((r) => !settled.has(r.row));
    let mrn = await this.nextMrnNumber(job.tenantId);
    created.patients ??= [];
    for (let i = 0; i < fresh.length; i += CHUNK) {
      const slice = fresh.slice(i, i + CHUNK);
      const data: Prisma.PatientCreateManyInput[] = slice.map((r) => ({ ...registrationProvenance("BULK_IMPORT"),
        id: randomUUID(), tenantId: job.tenantId, mrn: `MRN-${String(mrn++).padStart(5, "0")}`,
        firstNameEn: r.firstNameEn, lastNameEn: r.lastNameEn, firstNameAr: r.firstNameAr, lastNameAr: r.lastNameAr,
        phone: r.phone, nationalId: r.nationalId, dob: r.dob ? new Date(r.dob) : null, gender: r.gender, email: r.email,
        acquisitionChannel: PatientAcquisitionChannel.IMPORT,
      }));
      const country = ((job.planJson ?? {}) as { country?: string }).country ?? "EG";
      await this.prisma.$transaction(async (tx) => {
        // Free Forever (flag OFF = no-op): only the rows this chunk actually creates count; the count, the
        // tenant quota lock and the insert are one unit, so concurrent creates cannot overshoot the cap (S01).
        await this.freeForever?.assertCanCreate(job.tenantId, "patients", { adding: data.length, tx });
        await tx.patient.createMany({ data });
        await tx.importRowOutcome.createMany({
          data: slice.map((r, k) => ({ tenantId: job.tenantId, jobId: job.id, rowNumber: r.row, idempotencyKey: rowIdempotencyKey(toPlanRecord(r, country)), action: "CREATE", status: "CREATED", patientId: data[k]!.id! })),
        });
      });
      created.patients.push(...data.map((d) => d.id!));
      await this.prisma.importJob.update({ where: { id: job.id }, data: { progressDone: created.patients.length, createdIdsJson: created as Prisma.InputJsonValue } });
    }
    return 0;
  }

  // ------------------------------------------------------------------------------------------------ review list

  private reviewView(o: { id: string; rowNumber: number; action: string; codes: string[]; status: string; matchedPatientId: string | null; payload: unknown; resolvedAt: Date | null }, matched: Map<string, { id: string; mrn: string; firstNameEn: string; lastNameEn: string; firstNameAr: string | null; lastNameAr: string | null; phone: string | null }>) {
    const p = o.payload as PatientImportRow | null;
    const m = o.matchedPatientId ? matched.get(o.matchedPatientId) : undefined;
    return {
      id: o.id, rowNumber: o.rowNumber, action: o.action, codes: o.codes, status: o.status, resolvedAt: o.resolvedAt,
      fields: p && typeof p === "object" && "firstNameEn" in p ? reviewFields(p) : null,
      matched: m ? { id: m.id, mrn: m.mrn, nameEn: `${m.firstNameEn} ${m.lastNameEn}`.trim(), nameAr: `${m.firstNameAr ?? ""} ${m.lastNameAr ?? ""}`.trim() || null, phoneMasked: m.phone ? reviewFields({ phone: m.phone } as PatientImportRow).phoneMasked : null } : null,
    };
  }

  /** Rows the planner would not import by itself (POSSIBLE_MATCH_REVIEW and CONFLICT). Masked identifiers only. */
  async listReview(tenantId: string, id: string, status: "PENDING_REVIEW" | "RESOLVED" = "PENDING_REVIEW") {
    await this.findJob(tenantId, id);
    const rows = await this.prisma.importRowOutcome.findMany({
      where: { tenantId, jobId: id, ...(status === "PENDING_REVIEW" ? { status: "PENDING_REVIEW" } : { status: { startsWith: "RESOLVED" } }) },
      orderBy: { rowNumber: "asc" }, take: 500,
    });
    const ids = [...new Set(rows.map((r) => r.matchedPatientId).filter((x): x is string => !!x))];
    const patients = ids.length ? await this.prisma.patient.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, mrn: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true, phone: true } }) : [];
    const matched = new Map(patients.map((p) => [p.id, p]));
    return { items: rows.map((r) => this.reviewView(r, matched)) };
  }

  /**
   * Staff decision on one review row. CREATE writes a new patient from the stored row (CONFLICT rows need `acknowledgeConflict`), LINK records that the row is the existing patient
   * (nothing on that patient changes), SKIP drops it. The stored row is deleted on every decision.
   */
  async resolveReview(actor: ImportActor, id: string, rowId: string, body: { decision: "CREATE" | "LINK" | "SKIP"; acknowledgeConflict?: boolean }) {
    const job = await this.findJob(actor.tenantId, id);
    const row = await this.prisma.importRowOutcome.findFirst({ where: { id: rowId, tenantId: actor.tenantId, jobId: id } });
    if (!row) throw new NotFoundException("Review row not found");
    if (row.status !== "PENDING_REVIEW") throw new ConflictException({ message: "Already decided", code: "IMPORT_REVIEW_DECIDED" });
    if (body.decision === "LINK" && !row.matchedPatientId) throw new BadRequestException({ message: "This row has no existing patient to link", code: "IMPORT_REVIEW_NO_MATCH" });
    if (body.decision === "CREATE" && row.action === "CONFLICT" && !body.acknowledgeConflict) throw new BadRequestException({ message: "A conflicting row needs acknowledgeConflict: true", code: "IMPORT_CONFLICT_NOT_ACKNOWLEDGED" });
    const claimed = await this.prisma.importRowOutcome.updateMany({ where: { id: rowId, status: "PENDING_REVIEW" }, data: { status: body.decision === "CREATE" ? "RESOLVED_CREATED" : body.decision === "LINK" ? "RESOLVED_LINKED" : "RESOLVED_SKIPPED", resolvedByUserId: actor.userId, resolvedAt: new Date() } });
    if (claimed.count !== 1) throw new ConflictException({ message: "Already decided", code: "IMPORT_REVIEW_DECIDED" });
    let patientId: string | null = null;
    if (body.decision === "CREATE") {
      const r = row.payload as unknown as PatientImportRow | null;
      if (!r || typeof r !== "object" || !("firstNameEn" in r)) {
        await this.prisma.importRowOutcome.update({ where: { id: rowId }, data: { status: "PENDING_REVIEW", resolvedByUserId: null, resolvedAt: null } });
        throw new ConflictException({ message: "The stored row is gone", code: "IMPORT_REVIEW_PAYLOAD_GONE" });
      }
      for (let attempt = 0; ; attempt++) {
        try {
          const created = await this.prisma.$transaction(async (tx) => {
            // Free Forever (flag OFF = no-op): a reviewed row approved as CREATE is still a new patient import.
            await this.freeForever?.assertCanCreate(actor.tenantId, "patients", { tx });
            return tx.patient.create({
              data: { ...registrationProvenance("BULK_IMPORT"),
                tenantId: actor.tenantId, mrn: `MRN-${String(await this.nextMrnNumber(actor.tenantId)).padStart(5, "0")}`, firstNameEn: r.firstNameEn, lastNameEn: r.lastNameEn, firstNameAr: r.firstNameAr, lastNameAr: r.lastNameAr,
                phone: r.phone, nationalId: r.nationalId, dob: r.dob ? new Date(r.dob) : null, gender: r.gender, email: r.email, acquisitionChannel: PatientAcquisitionChannel.IMPORT,
              },
              select: { id: true },
            });
          });
          patientId = created.id;
          break;
        } catch (e) {
          if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
          await this.prisma.importRowOutcome.update({ where: { id: rowId }, data: { status: "PENDING_REVIEW", resolvedByUserId: null, resolvedAt: null } });
          throw e;
        }
      }
      const ids = ((job.createdIdsJson ?? {}) as CreatedIds).patients ?? [];
      await this.prisma.importJob.update({ where: { id }, data: { createdIdsJson: { ...(job.createdIdsJson as object | null), patients: [...ids, patientId] } as Prisma.InputJsonValue } });
    }
    await this.prisma.importRowOutcome.update({ where: { id: rowId }, data: { payload: Prisma.DbNull, ...(patientId ? { patientId } : {}) } });
    await this.prisma.onboardingEvent.create({
      data: { tenantId: actor.tenantId, channel: "IMPORT", stage: "COMPLETED", created: body.decision === "CREATE", duplicateConfirmed: body.decision === "LINK" ? true : body.decision === "CREATE" ? false : null, matchOutcome: row.action === "CONFLICT" ? "CONFLICT" : "POSSIBLE_MATCH", refId: id, origin: "STANDALONE" },
    }).catch(() => undefined);
    await this.audit.recordEvent({ tenantId: actor.tenantId, actorId: actor.userId, clinicId: null, action: "IMPORT_REVIEW_RESOLVED", resource: "ImportJob", resourceId: id, metadata: { decision: body.decision, action: row.action, rowNumber: row.rowNumber } });
    return { id: rowId, decision: body.decision, patientId };
  }

  /** Drops every row still waiting for review and deletes the stored rows. */
  async discardReview(actor: ImportActor, id: string) {
    await this.findJob(actor.tenantId, id);
    const r = await this.prisma.importRowOutcome.updateMany({ where: { tenantId: actor.tenantId, jobId: id, status: "PENDING_REVIEW" }, data: { status: "RESOLVED_SKIPPED", payload: Prisma.DbNull, resolvedByUserId: actor.userId, resolvedAt: new Date() } });
    await this.audit.recordEvent({ tenantId: actor.tenantId, actorId: actor.userId, clinicId: null, action: "IMPORT_REVIEW_DISCARDED", resource: "ImportJob", resourceId: id, metadata: { discarded: r.count } });
    return { discarded: r.count };
  }

  private async nextMrnNumber(tenantId: string): Promise<number> {
    const rows = await this.prisma.patient.findMany({
      where: { tenantId, mrn: { startsWith: "MRN-" } },
      select: { mrn: true },
    });
    let n = 10000;
    for (const r of rows) {
      const m = /^MRN-(\d+)$/.exec(r.mrn);
      if (m) n = Math.max(n, Number.parseInt(m[1], 10));
    }
    return n + 1;
  }

  private async commitPatients(job: ImportJob, rows: PatientImportRow[], created: CreatedIds): Promise<number> {
    let mrn = await this.nextMrnNumber(job.tenantId);
    const fresh = rows.filter((r) => !r.matchPatientId);
    created.patients = [];
    for (let i = 0; i < fresh.length; i += CHUNK) {
      const data: Prisma.PatientCreateManyInput[] = fresh.slice(i, i + CHUNK).map((r) => ({ ...registrationProvenance("BULK_IMPORT"),
        id: randomUUID(),
        tenantId: job.tenantId,
        mrn: `MRN-${String(mrn++).padStart(5, "0")}`,
        firstNameEn: r.firstNameEn,
        lastNameEn: r.lastNameEn,
        firstNameAr: r.firstNameAr,
        lastNameAr: r.lastNameAr,
        phone: r.phone,
        nationalId: r.nationalId,
        dob: r.dob ? new Date(r.dob) : null,
        gender: r.gender,
        email: r.email,
        acquisitionChannel: PatientAcquisitionChannel.IMPORT,
      }));
      // Free Forever (flag OFF = no-op): matched rows are updates/skips, only `fresh` rows create patients.
      // Count + tenant quota lock + insert run in one transaction per chunk, like the patients.service create path (S01).
      await this.prisma.$transaction(async (tx) => {
        await this.freeForever?.assertCanCreate(job.tenantId, "patients", { adding: data.length, tx });
        await tx.patient.createMany({ data });
      });
      created.patients.push(...data.map((d) => d.id!));
    }
    if (job.dedupeMode !== "MERGE") return 0;
    let merged = 0;
    for (const r of rows.filter((x) => x.matchPatientId)) {
      const existing = await this.prisma.patient.findFirst({
        where: { id: r.matchPatientId!, tenantId: job.tenantId },
        select: { firstNameAr: true, lastNameAr: true, nationalId: true, dob: true, email: true, gender: true },
      });
      if (!existing) continue;
      const patch: Prisma.PatientUpdateInput = {};
      if (!existing.firstNameAr && r.firstNameAr) patch.firstNameAr = r.firstNameAr;
      if (!existing.lastNameAr && r.lastNameAr) patch.lastNameAr = r.lastNameAr;
      if (!existing.nationalId && r.nationalId) patch.nationalId = r.nationalId;
      if (!existing.dob && r.dob) patch.dob = new Date(r.dob);
      if (!existing.email && r.email) patch.email = r.email;
      if (existing.gender === "UNKNOWN" && r.gender !== "UNKNOWN") patch.gender = r.gender;
      if (!Object.keys(patch).length) continue;
      await this.prisma.patient.update({ where: { id: r.matchPatientId! }, data: patch });
      merged++;
    }
    return merged;
  }

  private async commitAppointments(job: ImportJob, rows: AppointmentImportRow[], created: CreatedIds): Promise<void> {
    created.appointments = [];
    const checkedAt = new Date();
    // Free Forever (flag OFF / not injected = no-op): monthly_appointments is counted per clinic-local
    // month in the organisation's clinic zone (the same zone FreeForeverService.measureUsage uses).
    const quotaZone = this.freeForever ? await clinicDayZone(this.prisma, job.tenantId) : null;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK).map((r) => {
        const startsAt = new Date(r.startsAt);
        const attended = r.status === AppointmentStatus.COMPLETED;
        return {
          startsAt,
          status: r.status,
          data: {
            id: randomUUID(),
            tenantId: job.tenantId,
            clinicId: r.clinicId,
            patientId: r.patientId,
            clinicianId: r.clinicianId,
            startsAt,
            endsAt: new Date(r.endsAt),
            status: r.status,
            checkedInAt: attended ? startsAt : null,
            notes: r.notes,
            bookingSource: BookingSource.IMPORT,
            isNewPatientAtBooking: false,
            newPatientCheckedAt: checkedAt,
          } satisfies Prisma.AppointmentCreateManyInput,
        };
      });
      const data = chunk.map((c) => c.data);
      if (quotaZone) {
        // New rows may span several clinic-local months. Group by the clinic-local month of startsAt and
        // check EACH month with its own count and its own `adding` (only rows that count in usage:
        // non-cancelled, the same filter measureUsage applies). All groups of a chunk share one
        // transaction, so the chunk is inserted only when every month it touches still has room.
        const months = new Map<string, { at: Date; adding: number }>();
        for (const c of chunk) {
          const month = clinicMonth(quotaZone, c.startsAt).month;
          let group = months.get(month);
          if (!group) {
            group = { at: c.startsAt, adding: 0 };
            months.set(month, group);
          }
          if (c.status !== AppointmentStatus.CANCELLED) group.adding++;
        }
        await this.prisma.$transaction(async (tx) => {
          for (const group of months.values()) {
            // Cancelled-only groups add nothing to monthly_appointments; never block them on an over-limit month.
            if (group.adding === 0) continue;
            await this.freeForever!.assertCanCreate(job.tenantId, "monthly_appointments", { at: group.at, adding: group.adding, tx });
          }
          await tx.appointment.createMany({ data });
        });
      } else {
        await this.prisma.appointment.createMany({ data });
      }
      created.appointments.push(...data.map((d) => d.id!));
    }
  }

  private async commitPriceList(job: ImportJob, rows: PriceImportRow[], created: CreatedIds): Promise<void> {
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: job.tenantId }, select: { baseCurrency: true } });
    const today = new Date(new Date().toISOString().slice(0, 10));
    created.catalogItems = [];
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK).map((r) => ({ r, id: randomUUID() }));
      await this.prisma.$transaction([
        this.prisma.serviceCatalogItem.createMany({
          data: chunk.map(({ r, id }) => ({
            id,
            tenantId: job.tenantId,
            code: r.code,
            nameEn: r.nameEn,
            nameAr: r.nameAr,
            category: r.category,
          })),
        }),
        this.prisma.servicePrice.createMany({
          data: chunk.map(({ r, id }) => ({
            tenantId: job.tenantId,
            catalogItemId: id,
            effectiveFrom: today,
            amount: new Prisma.Decimal(r.amount),
            currency: tenant.baseCurrency,
          })),
        }),
      ]);
      created.catalogItems.push(...chunk.map((c) => c.id));
    }
  }

  private async commitStaff(job: ImportJob, rows: StaffImportRow[], created: CreatedIds): Promise<void> {
    const sub = await this.prisma.subscription.findUnique({ where: { tenantId: job.tenantId }, select: { clinicianSeats: true } });
    let activePhysicians = await this.prisma.user.count({
      where: { tenantId: job.tenantId, deletedAt: null, role: UserRole.PHYSICIAN, billingSeatActive: true },
    });
    const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
    const data: Prisma.UserCreateManyInput[] = rows.map((r) => {
      let billingSeatActive = true;
      if (hasRole(r, UserRole.PHYSICIAN)) {
        billingSeatActive = !sub || activePhysicians < sub.clinicianSeats;
        if (billingSeatActive) activePhysicians++;
      }
      return {
        id: randomUUID(),
        tenantId: job.tenantId,
        email: r.email,
        displayName: r.displayName,
        role: r.role,
        passwordHash,
        billingSeatActive,
      };
    });
    await this.prisma.user.createMany({ data });
    created.users = data.map((d) => d.id!);
  }

  /** Delete rows created by a job; with `onlyUntouched`, rows edited or used since the import are kept. */
  private async deleteCreated(
    tenantId: string,
    created: CreatedIds,
    onlyUntouched: boolean,
    committedAt?: Date | null,
  ): Promise<{ deleted: number; kept: number; keptPatientIds: string[] }> {
    let deleted = 0;
    let kept = 0;
    const cutoff = committedAt ? new Date(committedAt.getTime() + 1000) : null;
    // Undo (onlyUntouched) ALWAYS applies the "nothing attached" rules; the edited-since-import check needs a commit time to compare with.
    const touchedFilter = <T extends object>(base: T, extra: object): T => {
      if (!onlyUntouched) return base;
      const { updatedAt: _u, ...rest } = extra as { updatedAt?: unknown };
      return { ...base, ...rest, ...(cutoff ? { updatedAt: { lte: cutoff } } : {}) } as T;
    };

    if (created.appointments?.length) {
      const ids = created.appointments;
      const res = await this.prisma.appointment.deleteMany({
        where: touchedFilter(
          { tenantId, id: { in: ids } } as Prisma.AppointmentWhereInput,
          { updatedAt: { lte: cutoff }, encounters: { none: {} }, revenueEntries: { none: {} } },
        ),
      });
      deleted += res.count;
      kept += ids.length - res.count;
    }
    const keptPatientIds: string[] = [];
    if (created.patients?.length) {
      const ids = created.patients;
      for (let i = 0; i < ids.length; i += CHUNK) {
        const slice = ids.slice(i, i + CHUNK);
        const res = await this.prisma.patient.deleteMany({
          where: touchedFilter(
            { tenantId, id: { in: slice } } as Prisma.PatientWhereInput,
            { updatedAt: { lte: cutoff }, ...NO_CLINICAL_DATA },
          ),
        });
        deleted += res.count;
        kept += slice.length - res.count;
        if (res.count < slice.length) {
          const left = await this.prisma.patient.findMany({ where: { tenantId, id: { in: slice } }, select: { id: true }, take: 500 });
          keptPatientIds.push(...left.map((l) => l.id));
        }
      }
    }
    if (created.catalogItems?.length) {
      const ids = created.catalogItems;
      const res = await this.prisma.serviceCatalogItem.deleteMany({
        where: touchedFilter(
          { tenantId, id: { in: ids } } as Prisma.ServiceCatalogItemWhereInput,
          { updatedAt: { lte: cutoff }, invoiceLines: { none: {} } },
        ),
      });
      deleted += res.count;
      kept += ids.length - res.count;
    }
    if (created.users?.length) {
      const ids = created.users;
      const res = await this.prisma.user.deleteMany({
        where: touchedFilter(
          { tenantId, id: { in: ids } } as Prisma.UserWhereInput,
          { updatedAt: { lte: cutoff }, authSessions: { none: {} }, appointments: { none: {} }, encounters: { none: {} } },
        ),
      });
      deleted += res.count;
      kept += ids.length - res.count;
    }
    return { deleted, kept, keptPatientIds: keptPatientIds.slice(0, 500) };
  }

  async undo(actor: ImportActor, id: string) {
    const job = await this.findJob(actor.tenantId, id);
    const partialPlanned = job.status === ImportJobStatus.FAILED && job.dedupeMode === "REVIEW" && job.createdRows > 0;
    if (job.status !== ImportJobStatus.DONE && !partialPlanned) {
      throw new ConflictException({ message: `Import is ${job.status}`, code: "IMPORT_NOT_UNDOABLE" });
    }
    if (!job.undoUntil || job.undoUntil.getTime() <= Date.now()) {
      throw new ConflictException({ message: "Undo window (24h) has passed", code: "IMPORT_UNDO_EXPIRED" });
    }
    const created = (job.createdIdsJson ?? {}) as CreatedIds;
    const result = await this.deleteCreated(actor.tenantId, created, true, job.committedAt ?? job.finishedAt);
    await this.prisma.importJob.update({
      where: { id },
      data: { status: ImportJobStatus.UNDONE, undoneAt: new Date() },
    });
    // Review rows still waiting for a decision are dropped with the batch.
    await this.prisma.importRowOutcome.updateMany({ where: { tenantId: actor.tenantId, jobId: id, status: "PENDING_REVIEW" }, data: { status: "RESOLVED_SKIPPED", payload: Prisma.DbNull } });
    await this.audit.recordEvent({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      clinicId: null,
      action: "IMPORT_UNDONE",
      resource: "ImportJob",
      resourceId: id,
      metadata: { entity: job.entity, deleted: result.deleted, kept: result.kept, keptCount: result.keptPatientIds.length },
    });
    return {
      ...(await this.get(actor.tenantId, id)),
      undo: { deleted: result.deleted, kept: result.kept },
      /** Patients that stayed because they were edited or have clinical or financial data attached: the reason is always one of these two. */
      undoReport: { keptPatientIds: result.keptPatientIds, reason: result.kept ? "EDITED_OR_HAS_CLINICAL_DATA" : null },
    };
  }
}
