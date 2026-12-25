import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Prisma, UserRole } from "@prisma/client";
import { randomUUID } from "crypto";
import * as path from "path";
import type { JwtUser } from "../auth/jwt-user";
import { CLINIC_SCOPE_ROLES, fetchClinicScopeIds, fetchPhysicianNetworkClinicIds } from "../common/clinic-scope";
import { assertCanGenerateInvoice } from "../common/invoice-generate-roles";
import { isBaseCurrency } from "../common/base-currencies";
import { resolveClinicCurrency } from "../common/clinic-currency";
import {
  invoiceBackgroundHex,
  isInvoiceBackgroundColorId,
  normalizeInvoiceSections,
} from "../common/invoice-config";
import { computeVatInclusiveBreakdown } from "../common/vat-breakdown";
import { resolveMarketTaxLabels } from "../common/market-tax-labels";
import { normalizeOrgTaxRegistrationNumber } from "../common/sync-clinic-invoice-tax";
import { effectiveClinicInvoiceVatPercent } from "../markets/market-tax-pack";
import {
  invoiceFinancialsVisible,
  loadUserMoneyVisibilityOverrides,
  operationRowFinancialsVisible,
  type InvoiceMoneyContext,
  type UserMoneyVisibilityOverrides,
} from "../common/user-money-visibility";
import { PrismaService } from "../prisma/prisma.service";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../storage/upload-blob.storage";
import { adjustTenantStorageBytes } from "../storage/storage-usage.service";
import { syncInvoiceLedgerLinksAfterCommit } from "./g01-w329-invoice-ledger-link";
import { InvoiceTermsError, resolveInvoiceTerms } from "./g01-w432-invoice-terms.core";
import type { CreateInvoiceDto } from "./dto/create-invoice.dto";
import type { InvoiceDto, InvoiceListItemDto } from "./dto/invoice.dto";
import { hasAnyRole, hasAnyRoleInSet, hasRole } from "../common/effective-roles";

const invoiceInclude = {
  lines: { orderBy: { sortOrder: "asc" as const } },
  encounter: {
    select: {
      clinicianId: true,
      appointmentId: true,
      appointment: { select: { clinicianId: true } },
    },
  },
  operation: { select: { clinicianId: true } },
} satisfies Prisma.InvoiceInclude;

type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof invoiceInclude }>;

function isPhysicianRole(role: UserRole | undefined): boolean {
  return role === UserRole.PHYSICIAN || String(role) === "PHYSICIAN";
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly uploads: UploadBlobStorage,
    @Optional() private readonly freeForever?: import("../free-forever/free-forever.service").FreeForeverService,
  ) {}

  private mapInvoice(row: InvoiceRow): InvoiceDto {
    const lines = row.lines.map((l) => ({
      id: l.id,
      purpose: l.purpose,
      amountPaid: Number(l.amountPaid),
      sortOrder: l.sortOrder,
    }));
    const totalAmount = lines.reduce((sum, l) => sum + l.amountPaid, 0);
    return {
      id: row.id,
      clinicId: row.clinicId,
      patientId: row.patientId,
      encounterId: row.encounterId,
      operationId: row.operationId,
      invoiceNumber: row.invoiceNumber,
      issueDate: row.issueDate.toISOString(),
      dueDate: row.dueDate ? row.dueDate.toISOString() : null,
      paymentTermsDays: row.paymentTermsDays ?? null,
      currency: row.currency,
      backgroundColor: row.backgroundColor,
      sections: normalizeInvoiceSections(row.sectionsSnapshot),
      patientName: row.patientName,
      patientMrn: row.patientMrn,
      clinicNameEn: row.clinicNameEn,
      clinicNameAr: row.clinicNameAr,
      clinicAddressEn: row.clinicAddressEn,
      clinicAddressAr: row.clinicAddressAr,
      clinicPhone: row.clinicPhone,
      clinicEmail: row.clinicEmail,
      clinicLicenseNumber: row.clinicLicenseNumber,
      clinicTaxRegistrationNumber: row.clinicTaxRegistrationNumber ?? null,
      ...computeVatInclusiveBreakdown(totalAmount, Number(row.vatPercentSnapshot ?? 5)),
      totalAmount,
      lines,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private invoiceMoneyContext(row: InvoiceRow): InvoiceMoneyContext {
    return {
      encounterId: row.encounterId,
      operationId: row.operationId,
      encounterClinicianId: row.encounter?.clinicianId,
      operationClinicianId: row.operation?.clinicianId,
      appointmentClinicianId: row.encounter?.appointment?.clinicianId ?? null,
    };
  }

  private assertInvoiceMoneyVisible(
    viewer: JwtUser,
    moneyVis: UserMoneyVisibilityOverrides,
    ctx: InvoiceMoneyContext,
  ): void {
    if (!invoiceFinancialsVisible(viewer, ctx, moneyVis)) {
      throw new NotFoundException("Invoice not found");
    }
  }

  private async linkedInvoiceListVisible(
    tenantId: string,
    viewer: JwtUser,
    filters: { encounterId?: string; operationId?: string },
    moneyVis: UserMoneyVisibilityOverrides,
  ): Promise<boolean> {
    if (filters.encounterId) {
      const enc = await this.prisma.encounter.findFirst({
        where: { id: filters.encounterId, tenantId },
        select: {
          clinicianId: true,
          appointment: { select: { clinicianId: true } },
        },
      });
      if (!enc) throw new NotFoundException("Encounter not found");
      return invoiceFinancialsVisible(
        viewer,
        {
          encounterId: filters.encounterId,
          encounterClinicianId: enc.clinicianId,
          appointmentClinicianId: enc.appointment?.clinicianId ?? null,
        },
        moneyVis,
      );
    }
    if (filters.operationId) {
      const op = await this.prisma.operation.findFirst({
        where: { id: filters.operationId, tenantId },
        select: { clinicianId: true },
      });
      if (!op) throw new NotFoundException("Operation not found");
      return operationRowFinancialsVisible(viewer, op.clinicianId, moneyVis);
    }
    return true;
  }

  private mapListItem(row: InvoiceRow): InvoiceListItemDto {
    const totalAmount = row.lines.reduce((sum, l) => sum + Number(l.amountPaid), 0);
    return {
      id: row.id,
      invoiceNumber: row.invoiceNumber,
      issueDate: row.issueDate.toISOString(),
      dueDate: row.dueDate ? row.dueDate.toISOString() : null,
      paymentTermsDays: row.paymentTermsDays ?? null,
      currency: row.currency,
      totalAmount,
      encounterId: row.encounterId,
      operationId: row.operationId,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async assertPatientVisible(tenantId: string, patientId: string, viewer: JwtUser): Promise<void> {
    const row = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!row) throw new NotFoundException("Patient not found");
    if (hasRole(viewer, UserRole.PHYSICIAN)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, viewer.userId);
      if (!net.length) throw new NotFoundException("Patient not found");
    }
  }

  private async assertEncounterInvoiceAccess(
    tenantId: string,
    encounter: { clinicianId: string; clinicId: string },
    viewer: JwtUser,
  ): Promise<void> {
    if (isPhysicianRole(viewer.role) && encounter.clinicianId !== viewer.userId) {
      throw new ForbiddenException("You can only generate invoices for encounters assigned to you");
    }
    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, viewer);
    if (scopeIds !== null && !scopeIds.includes(encounter.clinicId)) {
      throw new ForbiddenException("This encounter is outside your assigned clinics");
    }
  }

  private async assertOperationInvoiceAccess(
    tenantId: string,
    operation: { clinicianId: string; clinicId: string },
    viewer: JwtUser,
  ): Promise<void> {
    if (isPhysicianRole(viewer.role) && operation.clinicianId !== viewer.userId) {
      throw new ForbiddenException("You can only generate invoices for operations assigned to you");
    }
    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, viewer);
    if (scopeIds !== null && !scopeIds.includes(operation.clinicId)) {
      throw new ForbiddenException("This operation is outside your assigned clinics");
    }
  }

  private async nextInvoiceNumber(clinicId: string, issueDate: Date): Promise<string> {
    const year = issueDate.getFullYear();
    const prefix = `INV-${year}-`;
    const latest = await this.prisma.invoice.findFirst({
      where: { clinicId, invoiceNumber: { startsWith: prefix } },
      orderBy: { invoiceNumber: "desc" },
      select: { invoiceNumber: true },
    });
    let seq = 1;
    if (latest?.invoiceNumber) {
      const tail = latest.invoiceNumber.slice(prefix.length);
      const parsed = Number.parseInt(tail, 10);
      if (Number.isFinite(parsed)) seq = parsed + 1;
    }
    return `${prefix}${String(seq).padStart(4, "0")}`;
  }

  async create(tenantId: string, dto: CreateInvoiceDto, viewer: JwtUser): Promise<InvoiceDto> {
    assertCanGenerateInvoice(viewer.role);
    const hasEncounter = Boolean(dto.encounterId?.trim());
    const hasOperation = Boolean(dto.operationId?.trim());
    if (hasEncounter === hasOperation) {
      throw new BadRequestException("Provide exactly one of encounterId or operationId");
    }

    const lines = dto.lines.map((l, idx) => ({
      purpose: l.purpose.trim(),
      amountPaid: new Prisma.Decimal(String(l.amountPaid)),
      sortOrder: idx,
    }));
    if (lines.some((l) => !l.purpose)) {
      throw new BadRequestException("Each line must have a purpose");
    }

    let clinicId: string;
    let patientId: string;
    let patientName: string;
    let patientMrn: string | null;
    let encounterId: string | null = null;
    let operationId: string | null = null;

    let linkedCurrency: string | undefined;

    if (dto.encounterId) {
      const enc = await this.prisma.encounter.findFirst({
        where: { id: dto.encounterId, tenantId },
        include: {
          patient: true,
          clinic: true,
          appointment: { select: { clinicianId: true } },
        },
      });
      if (!enc) throw new NotFoundException("Encounter not found");
      await this.assertEncounterInvoiceAccess(tenantId, enc, viewer);
      const moneyVis = await loadUserMoneyVisibilityOverrides(this.prisma, tenantId, viewer.userId);
      this.assertInvoiceMoneyVisible(viewer, moneyVis, {
        encounterId: enc.id,
        encounterClinicianId: enc.clinicianId,
        appointmentClinicianId: enc.appointment?.clinicianId ?? null,
      });
      clinicId = enc.clinicId;
      patientId = enc.patientId;
      patientName = `${enc.patient.firstNameEn} ${enc.patient.lastNameEn}`.trim();
      patientMrn = enc.patient.mrn;
      encounterId = enc.id;
      linkedCurrency = enc.visitFeeCurrency;
    } else {
      const op = await this.prisma.operation.findFirst({
        where: { id: dto.operationId!, tenantId },
        include: { patient: true, clinic: true },
      });
      if (!op) throw new NotFoundException("Operation not found");
      await this.assertOperationInvoiceAccess(tenantId, op, viewer);
      const moneyVis = await loadUserMoneyVisibilityOverrides(this.prisma, tenantId, viewer.userId);
      this.assertInvoiceMoneyVisible(viewer, moneyVis, {
        operationId: op.id,
        operationClinicianId: op.clinicianId,
      });
      clinicId = op.clinicId;
      patientId = op.patientId;
      patientName = `${op.patient.firstNameEn} ${op.patient.lastNameEn}`.trim();
      patientMrn = op.patient.mrn;
      operationId = op.id;
      linkedCurrency = op.feeCurrency;
    }

    const [clinic, tenantRow] = await Promise.all([
      this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId } }),
      this.prisma.tenant.findUnique({ where: { id: tenantId }, include: { market: true } }),
    ]);
    if (!clinic) throw new NotFoundException("Clinic not found");

    const defaultCurrency = linkedCurrency ?? clinic.defaultCurrency;

    const currencyCode = dto.currency?.trim();
    const currency =
      currencyCode && isBaseCurrency(currencyCode)
        ? currencyCode
        : isBaseCurrency(defaultCurrency)
          ? defaultCurrency
          : await resolveClinicCurrency(this.prisma, tenantId, clinicId);
    if (currencyCode && !isBaseCurrency(currencyCode)) {
      throw new BadRequestException("Invalid invoice currency");
    }

    const issueDate = new Date();
    let terms: ReturnType<typeof resolveInvoiceTerms>;
    try {
      terms = resolveInvoiceTerms({ issueDate, dueDate: dto.dueDate, paymentTermsDays: dto.paymentTermsDays });
    } catch (e) {
      if (e instanceof InvoiceTermsError) throw new BadRequestException({ code: e.code, message: e.message });
      throw e;
    }
    const backgroundColor = clinic.invoiceBackgroundColor || "white";
    const sections = normalizeInvoiceSections(clinic.invoiceSections);
    const vatPercentSnapshot =
      tenantRow?.market != null
        ? effectiveClinicInvoiceVatPercent(clinic, tenantRow.market, tenantRow)
        : Number(clinic.invoiceVatPercent ?? 0);

    const lineTotal = lines.reduce((sum, l) => sum + Number(l.amountPaid), 0);

    // E29-G1: the number is read then inserted, so parallel requests for one clinic raced to the same number and all but one failed on the
    // (clinicId, invoiceNumber) unique index. The index still guarantees uniqueness; a lost race now takes the next number and tries again.
    const createOnce = async () => {
      const invoiceNumber = await this.nextInvoiceNumber(clinicId, issueDate);
      return this.prisma.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          tenantId,
          clinicId,
          patientId,
          encounterId,
          operationId,
          invoiceNumber,
          issueDate,
          dueDate: terms.dueDate,
          paymentTermsDays: terms.paymentTermsDays,
          currency,
          backgroundColor,
          sectionsSnapshot: sections as unknown as Prisma.InputJsonValue,
          patientName,
          patientMrn,
          clinicNameEn: clinic.nameEn,
          clinicNameAr: clinic.nameAr,
          clinicAddressEn: clinic.addressEn,
          clinicAddressAr: clinic.addressAr,
          clinicPhone: clinic.phone,
          clinicEmail: clinic.email,
          clinicLicenseNumber: clinic.licenseNumber,
          clinicTaxRegistrationNumber: normalizeOrgTaxRegistrationNumber(clinic.taxRegistrationNumber),
          vatPercentSnapshot,
          createdByUserId: viewer.userId,
          lines: { create: lines },
        },
        include: invoiceInclude,
      });
      // Invoices are printouts from the clinic's own config; nothing is filed on anyone's behalf (ADR-011).
      return created;
      });
    };
    let row: Awaited<ReturnType<typeof createOnce>> | undefined;
    for (let attempt = 1; !row; attempt++) {
      try {
        row = await createOnce();
      } catch (e) {
        const raced = e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
        if (!raced || attempt >= 12) throw e;
        await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 15 * attempt)));
      }
    }

    // G01 S05-R009: point each line at the ledger entries already collected for this visit/operation (derived data, after commit, never blocks the invoice).
    await syncInvoiceLedgerLinksAfterCommit(this.prisma, tenantId, { encounterId, operationId }, viewer.userId);

    return this.withMarketTaxLabels(tenantId, this.mapInvoice(row));
  }

  async list(
    tenantId: string,
    viewer: JwtUser,
    filters: { patientId?: string; encounterId?: string; operationId?: string },
  ): Promise<InvoiceListItemDto[]> {
    assertCanGenerateInvoice(viewer.role);
    const moneyVis = await loadUserMoneyVisibilityOverrides(this.prisma, tenantId, viewer.userId);
    if (!(await this.linkedInvoiceListVisible(tenantId, viewer, filters, moneyVis))) {
      return [];
    }
    const where: Prisma.InvoiceWhereInput = { tenantId };

    if (filters.patientId) {
      await this.assertPatientVisible(tenantId, filters.patientId, viewer);
      where.patientId = filters.patientId;
    }
    if (filters.encounterId) where.encounterId = filters.encounterId;
    if (filters.operationId) where.operationId = filters.operationId;

    if (hasAnyRoleInSet(viewer, CLINIC_SCOPE_ROLES)) {
      const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, viewer);
      if (scopeIds !== null) {
        if (!scopeIds.length) return [];
        where.clinicId = { in: scopeIds };
      }
    } else if (isPhysicianRole(viewer.role)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, viewer.userId);
      if (!net.length) return [];
      where.clinicId = { in: net };
      if (!filters.patientId && !filters.encounterId && !filters.operationId) {
        where.OR = [{ encounter: { clinicianId: viewer.userId } }, { operation: { clinicianId: viewer.userId } }];
      }
    }

    const rows = await this.prisma.invoice.findMany({
      where,
      include: invoiceInclude,
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    });
    return rows
      .filter((r) => invoiceFinancialsVisible(viewer, this.invoiceMoneyContext(r), moneyVis))
      .map((r) => this.mapListItem(r));
  }

  async getOne(tenantId: string, id: string, viewer: JwtUser): Promise<InvoiceDto> {
    assertCanGenerateInvoice(viewer.role);
    const row = await this.prisma.invoice.findFirst({
      where: { id, tenantId },
      include: invoiceInclude,
    });
    if (!row) throw new NotFoundException("Invoice not found");

    const moneyVis = await loadUserMoneyVisibilityOverrides(this.prisma, tenantId, viewer.userId);
    this.assertInvoiceMoneyVisible(viewer, moneyVis, this.invoiceMoneyContext(row));

    if (hasAnyRoleInSet(viewer, CLINIC_SCOPE_ROLES)) {
      const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, viewer);
      if (scopeIds !== null && !scopeIds.includes(row.clinicId)) {
        throw new NotFoundException("Invoice not found");
      }
    } else if (isPhysicianRole(viewer.role)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, viewer.userId);
      if (!net.includes(row.clinicId)) throw new NotFoundException("Invoice not found");
      const ownsEncounter = row.encounterId
        ? await this.prisma.encounter.findFirst({
            where: { id: row.encounterId, clinicianId: viewer.userId },
            select: { id: true },
          })
        : null;
      const ownsOperation = row.operationId
        ? await this.prisma.operation.findFirst({
            where: { id: row.operationId, clinicianId: viewer.userId },
            select: { id: true },
          })
        : null;
      if (!ownsEncounter && !ownsOperation) throw new NotFoundException("Invoice not found");
    }

    return this.withMarketTaxLabels(tenantId, this.mapInvoice(row));
  }

  private async withMarketTaxLabels(tenantId: string, invoice: InvoiceDto): Promise<InvoiceDto> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { market: { select: { taxConfig: true, code: true } } },
    });
    const labels = resolveMarketTaxLabels(tenant?.market?.taxConfig, tenant?.market?.code ?? null);
    return {
      ...invoice,
      clinicTaxRegistrationLabelEn: labels.taxRegistrationLabelEn,
      clinicTaxRegistrationLabelAr: labels.taxRegistrationLabelAr,
      clinicLicenseLabelEn: labels.licenseLabelEn,
      clinicLicenseLabelAr: labels.licenseLabelAr,
    };
  }

  async getClinicInvoiceLogoMeta(
    tenantId: string,
    clinicId: string,
    viewer: JwtUser,
  ): Promise<{ storageKey: string; mimeType: string; originalFileName: string }> {
    assertCanGenerateInvoice(viewer.role);
    await this.assertClinicInvoiceSettingsAccess(tenantId, clinicId, viewer, false);
    const row = await this.prisma.clinic.findFirst({
      where: { id: clinicId, tenantId },
      select: {
        invoiceLogoRelativePath: true,
        invoiceLogoOriginalName: true,
        invoiceLogoMimeType: true,
      },
    });
    if (!row?.invoiceLogoRelativePath || !row.invoiceLogoOriginalName || !row.invoiceLogoMimeType) {
      throw new NotFoundException("No invoice logo uploaded");
    }
    await this.uploads.assertExists("clinics", row.invoiceLogoRelativePath);
    return {
      storageKey: row.invoiceLogoRelativePath,
      mimeType: row.invoiceLogoMimeType,
      originalFileName: row.invoiceLogoOriginalName,
    };
  }

  openClinicInvoiceLogoReadStream(storageKey: string) {
    return this.uploads.getReadStream("clinics", storageKey);
  }

  private async assertClinicInvoiceSettingsAccess(
    tenantId: string,
    clinicId: string,
    viewer: JwtUser,
    requireAdmin: boolean,
  ): Promise<void> {
    const row = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId }, select: { id: true } });
    if (!row) throw new NotFoundException("Clinic not found");

    const adminRoles: Set<UserRole> = new Set([
      UserRole.GROUP_ADMIN,
      UserRole.CLINIC_ADMIN,
      UserRole.BRANCH_MANAGER,
    ]);
    if (requireAdmin && !hasAnyRoleInSet(viewer, adminRoles)) {
      throw new ForbiddenException("You do not have permission to update invoice settings");
    }

    if (hasRole(viewer, UserRole.PHYSICIAN)) {
      const net = await fetchPhysicianNetworkClinicIds(this.prisma, tenantId, viewer.userId);
      if (!net.includes(clinicId)) throw new NotFoundException("Clinic not found");
      return;
    }
    if (hasAnyRoleInSet(viewer, CLINIC_SCOPE_ROLES)) {
      const scope = await this.prisma.clinicAdminScope.findFirst({
        where: { tenantId, userId: viewer.userId, clinicId },
      });
      if (!scope) throw new NotFoundException("Clinic not found");
    }
  }

  async patchClinicInvoiceSettings(
    tenantId: string,
    clinicId: string,
    viewer: JwtUser,
    body: {
      invoiceBackgroundColor?: string;
      invoiceSections?: string[];
      taxRegistrationNumber?: string | null;
      invoiceVatPercent?: number;
      invoiceVatPercentUseMarketDefault?: boolean;
    },
  ) {
    await this.assertClinicInvoiceSettingsAccess(tenantId, clinicId, viewer, true);

    const data: Prisma.ClinicUpdateInput = {};
    if (body.invoiceBackgroundColor !== undefined) {
      if (!isInvoiceBackgroundColorId(body.invoiceBackgroundColor)) {
        throw new BadRequestException("Invalid invoice background color");
      }
      data.invoiceBackgroundColor = body.invoiceBackgroundColor;
    }
    if (body.invoiceSections !== undefined) {
      const sections = normalizeInvoiceSections(body.invoiceSections);
      data.invoiceSections = sections as unknown as Prisma.InputJsonValue;
    }
    if (body.taxRegistrationNumber !== undefined) {
      data.taxRegistrationNumber = normalizeOrgTaxRegistrationNumber(body.taxRegistrationNumber);
    }
    if (body.invoiceVatPercentUseMarketDefault) {
      data.invoiceVatPercent = null;
    } else if (body.invoiceVatPercent !== undefined) {
      if (body.invoiceVatPercent < 0 || body.invoiceVatPercent > 100) {
        throw new BadRequestException("VAT percent must be between 0 and 100");
      }
      data.invoiceVatPercent = body.invoiceVatPercent;
    }
    if (!Object.keys(data).length) throw new BadRequestException("No supported fields to update");

    const row = await this.prisma.clinic.update({
      where: { id: clinicId },
      data,
      select: {
        id: true,
        invoiceBackgroundColor: true,
        invoiceSections: true,
        invoiceLogoRelativePath: true,
        taxRegistrationNumber: true,
        invoiceVatPercent: true,
      },
    });

    return {
      clinicId: row.id,
      invoiceBackgroundColor: row.invoiceBackgroundColor,
      invoiceBackgroundHex: invoiceBackgroundHex(row.invoiceBackgroundColor),
      invoiceSections: normalizeInvoiceSections(row.invoiceSections),
      hasInvoiceLogo: Boolean(row.invoiceLogoRelativePath),
      taxRegistrationNumber: normalizeOrgTaxRegistrationNumber(row.taxRegistrationNumber),
      invoiceVatPercent: Number(row.invoiceVatPercent ?? 0),
    };
  }

  async uploadClinicInvoiceLogo(
    tenantId: string,
    clinicId: string,
    viewer: JwtUser,
    file?: Express.Multer.File,
  ) {
    await this.assertClinicInvoiceSettingsAccess(tenantId, clinicId, viewer, true);
    if (!file?.buffer?.length) throw new BadRequestException("File is required");
    if (file.size > 5 * 1024 * 1024) throw new BadRequestException("File too large (max 5MB)");
    const mime = file.mimetype || "application/octet-stream";
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/svg+xml"]);
    if (!allowed.has(mime)) throw new BadRequestException(`Unsupported file type: ${mime}`);

    const docId = randomUUID();
    const base =
      path.basename(file.originalname || "invoice-logo").replace(/[^\w.\-]+/g, "_").slice(0, 120) || "invoice-logo";
    const relativePath = `${tenantId}/${clinicId}/${docId}-${base}`;
    await this.prisma
      .$transaction(async (tx) => {
        // S02: previous size, quota check, blob put, row update and gauge adjustment are one unit under the
        // tenant quota lock, so concurrent uploads cannot both pass the 250 MB cap.
        const prevLogo = await tx.clinic.findFirst({
          where: { id: clinicId, tenantId },
          select: { invoiceLogoSizeBytes: true },
        });
        const delta = file.size - (prevLogo?.invoiceLogoSizeBytes ?? 0);
        if (delta > 0) await this.freeForever?.assertCanStoreBytes(tenantId, delta, { tx });
        await this.uploads.put("clinics", relativePath, file.buffer, mime);

        await tx.clinic.update({
          where: { id: clinicId },
          data: {
            invoiceLogoRelativePath: relativePath,
            invoiceLogoOriginalName: file.originalname || base,
            invoiceLogoMimeType: mime,
            invoiceLogoSizeBytes: file.size,
          },
        });

        if (delta !== 0) await adjustTenantStorageBytes(tx, tenantId, delta);
      })
      .catch(async (e) => {
        await this.uploads.deleteObject("clinics", relativePath).catch(() => undefined);
        throw e;
      });
    return { clinicId, hasInvoiceLogo: true };
  }

  async patchClinicPrescriptionSettings(
    tenantId: string,
    clinicId: string,
    viewer: JwtUser,
    body: { prescriptionHeaderDescriptionEn?: string; prescriptionHeaderDescriptionAr?: string },
  ) {
    await this.assertClinicInvoiceSettingsAccess(tenantId, clinicId, viewer, true);

    const data: Prisma.ClinicUpdateInput = {};
    if (body.prescriptionHeaderDescriptionEn !== undefined) {
      data.prescriptionHeaderDescriptionEn = body.prescriptionHeaderDescriptionEn.trim();
    }
    if (body.prescriptionHeaderDescriptionAr !== undefined) {
      data.prescriptionHeaderDescriptionAr = body.prescriptionHeaderDescriptionAr.trim();
    }
    if (!Object.keys(data).length) throw new BadRequestException("No supported fields to update");

    const row = await this.prisma.clinic.update({
      where: { id: clinicId },
      data,
      select: {
        id: true,
        prescriptionLogoRelativePath: true,
        prescriptionHeaderDescriptionEn: true,
        prescriptionHeaderDescriptionAr: true,
      },
    });

    return {
      clinicId: row.id,
      hasPrescriptionLogo: Boolean(row.prescriptionLogoRelativePath),
      prescriptionHeaderDescriptionEn: row.prescriptionHeaderDescriptionEn,
      prescriptionHeaderDescriptionAr: row.prescriptionHeaderDescriptionAr,
    };
  }

  async uploadClinicPrescriptionLogo(
    tenantId: string,
    clinicId: string,
    viewer: JwtUser,
    file?: Express.Multer.File,
  ) {
    await this.assertClinicInvoiceSettingsAccess(tenantId, clinicId, viewer, true);
    if (!file?.buffer?.length) throw new BadRequestException("File is required");
    if (file.size > 5 * 1024 * 1024) throw new BadRequestException("File too large (max 5MB)");
    const mime = file.mimetype || "application/octet-stream";
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/svg+xml"]);
    if (!allowed.has(mime)) throw new BadRequestException(`Unsupported file type: ${mime}`);

    const docId = randomUUID();
    const base =
      path.basename(file.originalname || "prescription-logo").replace(/[^\w.\-]+/g, "_").slice(0, 120) ||
      "prescription-logo";
    const relativePath = `${tenantId}/${clinicId}/rx-${docId}-${base}`;
    await this.prisma
      .$transaction(async (tx) => {
        // S02: previous size, quota check, blob put, row update and gauge adjustment are one unit under the
        // tenant quota lock, so concurrent uploads cannot both pass the 250 MB cap.
        const prevLogo = await tx.clinic.findFirst({
          where: { id: clinicId, tenantId },
          select: { prescriptionLogoSizeBytes: true },
        });
        const delta = file.size - (prevLogo?.prescriptionLogoSizeBytes ?? 0);
        if (delta > 0) await this.freeForever?.assertCanStoreBytes(tenantId, delta, { tx });
        await this.uploads.put("clinics", relativePath, file.buffer, mime);

        await tx.clinic.update({
          where: { id: clinicId },
          data: {
            prescriptionLogoRelativePath: relativePath,
            prescriptionLogoOriginalName: file.originalname || base,
            prescriptionLogoMimeType: mime,
            prescriptionLogoSizeBytes: file.size,
          },
        });

        if (delta !== 0) await adjustTenantStorageBytes(tx, tenantId, delta);
      })
      .catch(async (e) => {
        await this.uploads.deleteObject("clinics", relativePath).catch(() => undefined);
        throw e;
      });
    return { clinicId, hasPrescriptionLogo: true };
  }

  async getClinicPrescriptionLogoMeta(
    tenantId: string,
    clinicId: string,
    viewer: JwtUser,
  ): Promise<{ storageKey: string; mimeType: string; originalFileName: string }> {
    await this.assertClinicInvoiceSettingsAccess(tenantId, clinicId, viewer, false);
    const row = await this.prisma.clinic.findFirst({
      where: { id: clinicId, tenantId },
      select: {
        prescriptionLogoRelativePath: true,
        prescriptionLogoOriginalName: true,
        prescriptionLogoMimeType: true,
      },
    });
    if (!row?.prescriptionLogoRelativePath || !row.prescriptionLogoOriginalName || !row.prescriptionLogoMimeType) {
      throw new NotFoundException("No prescription logo uploaded");
    }
    await this.uploads.assertExists("clinics", row.prescriptionLogoRelativePath);
    return {
      storageKey: row.prescriptionLogoRelativePath,
      mimeType: row.prescriptionLogoMimeType,
      originalFileName: row.prescriptionLogoOriginalName,
    };
  }

  openClinicPrescriptionLogoReadStream(storageKey: string) {
    return this.uploads.getReadStream("clinics", storageKey);
  }
}
