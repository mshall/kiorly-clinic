import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { ExpenseStatus, Prisma } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { fetchClinicScopeIds } from "../common/clinic-scope";
import { randomUUID } from "crypto";
import * as path from "path";
import { pickSortField, parseSortOrder } from "../common/list-sort";
import { paginate, parsePageParams } from "../common/pagination";
import { resolveReportingRange, reportingZone } from "../common/reporting-range";
import { isBaseCurrency } from "../common/base-currencies";
import { PrismaService } from "../prisma/prisma.service";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../storage/upload-blob.storage";
import type { CreateExpenseDto } from "./dto/create-expense.dto";
import type { ExpenseDto } from "./dto/expense.dto";
import type { UpdateExpenseDto } from "./dto/update-expense.dto";
import { PayrollExpensesService } from "../payroll/payroll-expenses.service";
import { adjustTenantStorageBytes } from "../storage/storage-usage.service";
import { assertPostingAllowed, type PeriodGuardDb } from "../platform/adapters/accounting-period/accounting-period-guard";

const MAX_PROOF_BYTES = 15 * 1024 * 1024;
const ALLOWED_PROOF_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "text/plain",
]);

type ProofFile = { buffer: Buffer; originalname: string; mimetype: string; size: number };

function requestedCurrency(value: string | undefined): string | undefined {
  const code = value?.trim();
  if (!code) return undefined;
  if (!isBaseCurrency(code)) throw new BadRequestException("Invalid currency");
  return code;
}

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly uploads: UploadBlobStorage,
    private readonly payrollExpenses: PayrollExpensesService,
    @Optional() private readonly freeForever?: import("../free-forever/free-forever.service").FreeForeverService,
  ) {}

  private map(e: {
    id: string;
    clinicId: string;
    category: string;
    vendorName: string | null;
    amount: { toString(): string };
    currency: string;
    incurredAt: Date;
    status: ExpenseStatus;
    proofRelativePath: string | null;
    proofOriginalName: string | null;
    proofMimeType: string | null;
  }): ExpenseDto {
    return {
      id: e.id,
      clinicId: e.clinicId,
      category: e.category,
      vendorName: e.vendorName,
      amount: Number(e.amount),
      currency: e.currency,
      incurredAt: e.incurredAt.toISOString(),
      status: e.status,
      hasProof: Boolean(e.proofRelativePath),
      proofOriginalName: e.proofOriginalName,
    };
  }

  async list(
    tenantId: string,
    user: JwtUser,
    fromStr?: string,
    toStr?: string,
    pageStr?: string,
    pageSizeStr?: string,
    sortByStr?: string,
    sortOrderStr?: string,
    clinicIdStr?: string
  ) {
    const zone = await reportingZone(this.prisma, tenantId);
    const { start, end, from: periodFrom, to: periodTo } = resolveReportingRange(fromStr, toStr, zone);
    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null && !scopeIds.length) {
      const { page, pageSize } = parsePageParams(pageStr, pageSizeStr);
      return paginate([], 0, page, pageSize);
    }
    await this.payrollExpenses.ensureForRange(tenantId, periodFrom, periodTo, scopeIds);
    const { page, pageSize, skip } = parsePageParams(pageStr, pageSizeStr);
    const sortField = pickSortField(sortByStr, ["incurredAt", "amount", "category", "status", "vendorName"] as const, "incurredAt");
    const sortDir = parseSortOrder(sortOrderStr);
    const clinicId = clinicIdStr?.trim();
    let clinicFilter: Prisma.ExpenseWhereInput = {};
    if (scopeIds !== null) {
      if (clinicId) {
        if (!scopeIds.includes(clinicId)) throw new ForbiddenException("Clinic is outside your assigned scope");
        clinicFilter = { clinicId };
      } else {
        clinicFilter = { clinicId: { in: scopeIds } };
      }
    } else if (clinicId) {
      clinicFilter = { clinicId };
    }
    const where: Prisma.ExpenseWhereInput = {
      tenantId,
      incurredAt: { gte: start, lte: end },
      ...clinicFilter,
    };
    const [total, rows] = await Promise.all([
      this.prisma.expense.count({ where }),
      this.prisma.expense.findMany({
        where,
        orderBy: { [sortField]: sortDir },
        skip,
        take: pageSize,
      }),
    ]);
    return paginate(rows.map((r) => this.map(r)), total, page, pageSize);
  }

  async create(tenantId: string, dto: CreateExpenseDto, user: JwtUser, proof?: ProofFile): Promise<ExpenseDto> {
    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null && !scopeIds.includes(dto.clinicId)) {
      throw new ForbiddenException("Clinic is outside your assigned scope");
    }
    const clinic = await this.prisma.clinic.findFirst({ where: { id: dto.clinicId, tenantId } });
    if (!clinic) throw new BadRequestException("Invalid clinicId");

    const currency = requestedCurrency(dto.currency) ?? clinic.defaultCurrency;

    // S02: the expense row, proof blob reference and storage gauge commit (or roll back) together.
    const row = await this.prisma.$transaction(async (tx) => {
      // D-FIN-PERIOD-CLOSE-1 U2: closed-period guard before the expense row is created.
      await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
        tenantId, ledgerId: dto.clinicId, occurredAt: new Date(dto.incurredAt), intent: "POST", writeSite: "expense.create",
        actorUserId: user.userId, actorRole: user.role, systemJob: "expense-create", amountMinor: Math.round(Number(dto.amount) * 100),
      });
      let created = await tx.expense.create({
        data: {
          tenantId,
          clinicId: dto.clinicId,
          category: dto.category,
          vendorName: dto.vendorName ?? null,
          amount: dto.amount,
          currency,
          incurredAt: new Date(dto.incurredAt),
          status: dto.status ?? ExpenseStatus.PENDING,
        },
      });

      if (proof?.buffer?.length) {
        created = await tx.expense.update({
          where: { id: created.id },
          data: await this.attachProof(tx, created.id, tenantId, proof, null),
        });
      }

      return created;
    });

    return this.map(row);
  }

  private async attachProof(
    tx: Prisma.TransactionClient,
    rowId: string,
    tenantId: string,
    proof: ProofFile,
    previousSizeBytes: number | null = null,
  ) {
    if (proof.size > MAX_PROOF_BYTES) throw new BadRequestException("Proof file too large (max 15MB)");
    const mime = proof.mimetype || "application/octet-stream";
    if (!ALLOWED_PROOF_MIME.has(mime)) throw new BadRequestException(`Unsupported proof file type: ${mime}`);

    const docId = randomUUID();
    const base = path.basename(proof.originalname || "receipt").replace(/[^\w.\-]+/g, "_").slice(0, 120) || "receipt";
    const relativePath = `${tenantId}/${rowId}/${docId}-${base}`;
    const delta = proof.size - (previousSizeBytes ?? 0);
    // S02: quota check runs under the tenant advisory lock on `tx`, and the blob put plus gauge
    // increment live in the same transaction as the expense write.
    if (delta > 0) await this.freeForever?.assertCanStoreBytes(tenantId, delta, { tx });
    await this.uploads.put("expenses", relativePath, proof.buffer, mime);
    if (delta !== 0) await adjustTenantStorageBytes(tx, tenantId, delta);
    return {
      proofRelativePath: relativePath,
      proofOriginalName: proof.originalname || base,
      proofMimeType: mime,
      proofSizeBytes: proof.size,
    };
  }

  private async deleteReplacedProof(previousPath: string | null, nextPath: string | null) {
    if (!previousPath || previousPath === nextPath) return;
    try {
      await this.uploads.deleteObject("expenses", previousPath);
    } catch {
      /* best-effort cleanup */
    }
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateExpenseDto,
    user: JwtUser,
    proof?: ProofFile
  ): Promise<ExpenseDto> {
    const existing = await this.prisma.expense.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Expense not found");
    if (existing.status !== ExpenseStatus.PENDING) {
      throw new BadRequestException("Only pending expenses can be edited");
    }

    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null && !scopeIds.includes(existing.clinicId)) {
      throw new NotFoundException("Expense not found");
    }

    const nextClinicId = dto.clinicId?.trim() || existing.clinicId;
    if (scopeIds !== null && !scopeIds.includes(nextClinicId)) {
      throw new ForbiddenException("Clinic is outside your assigned scope");
    }

    const clinic = await this.prisma.clinic.findFirst({ where: { id: nextClinicId, tenantId } });
    if (!clinic) throw new BadRequestException("Invalid clinicId");

    let currency = existing.currency;
    const asked = requestedCurrency(dto.currency);
    if (asked) {
      currency = asked;
    } else if (dto.clinicId && nextClinicId !== existing.clinicId) {
      currency = clinic.defaultCurrency;
    }

    const data: Prisma.ExpenseUpdateInput = {
      ...(dto.clinicId ? { clinicId: nextClinicId } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.vendorName !== undefined ? { vendorName: dto.vendorName || null } : {}),
      ...(dto.amount !== undefined ? { amount: dto.amount } : {}),
      currency,
      ...(dto.incurredAt ? { incurredAt: new Date(dto.incurredAt) } : {}),
    };

    if (proof?.buffer?.length) {
      let previousPath: string | null = null;
      const row = await this.prisma.$transaction(async (tx) => {
        // S02: read the proof being replaced through the transaction so the delta is billed against
        // the same locked gauge snapshot the quota check sees.
        const prior = await tx.expense.findFirst({
          where: { id: existing.id, tenantId },
          select: { proofRelativePath: true, proofSizeBytes: true },
        });
        if (!prior) throw new NotFoundException("Expense not found");
        previousPath = prior.proofRelativePath;
        // D-FIN-PERIOD-CLOSE-1 U2: closed-period guard before an in-place expense amendment.
        await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
          tenantId, ledgerId: existing.clinicId, occurredAt: existing.incurredAt, intent: "AMEND", writeSite: "expense.update",
          actorUserId: user.userId, actorRole: user.role, systemJob: "expense-update", entryRef: id,
          amountMinor: Math.round(Number(existing.amount) * 100),
        });
        if (dto.incurredAt) await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
          tenantId, ledgerId: nextClinicId, occurredAt: new Date(dto.incurredAt), intent: "AMEND", writeSite: "expense.update",
          actorUserId: user.userId, actorRole: user.role, systemJob: "expense-update", entryRef: id,
        });
        const attached = await this.attachProof(tx, existing.id, tenantId, proof, prior.proofSizeBytes ?? null);
        const updated = await tx.expense.update({ where: { id }, data: { ...data, ...attached } });
        return updated;
      });
      await this.deleteReplacedProof(previousPath, row.proofRelativePath);
      return this.map(row);
    }

    const row = await this.prisma.$transaction(async (tx) => {
      await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
        tenantId, ledgerId: existing.clinicId, occurredAt: existing.incurredAt, intent: "AMEND", writeSite: "expense.update",
        actorUserId: user.userId, actorRole: user.role, systemJob: "expense-update", entryRef: id,
        amountMinor: Math.round(Number(existing.amount) * 100),
      });
      if (dto.incurredAt) await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
        tenantId, ledgerId: nextClinicId, occurredAt: new Date(dto.incurredAt), intent: "AMEND", writeSite: "expense.update",
        actorUserId: user.userId, actorRole: user.role, systemJob: "expense-update", entryRef: id,
      });
      return tx.expense.update({ where: { id }, data });
    });
    return this.map(row);
  }

  async updateStatus(tenantId: string, id: string, status: ExpenseStatus, user: JwtUser): Promise<ExpenseDto> {
    const existing = await this.prisma.expense.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Expense not found");
    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null && !scopeIds.includes(existing.clinicId)) {
      throw new NotFoundException("Expense not found");
    }
    const row = await this.prisma.$transaction(async (tx) => {
      await assertPostingAllowed(tx as unknown as PeriodGuardDb, {
        tenantId, ledgerId: existing.clinicId, occurredAt: existing.incurredAt, intent: "AMEND", writeSite: "expense.update_status",
        actorUserId: user.userId, actorRole: user.role, systemJob: "expense-update-status", entryRef: id,
      });
      return tx.expense.update({ where: { id }, data: { status } });
    });
    return this.map(row);
  }

  async getProofFileMeta(
    tenantId: string,
    expenseId: string,
    user: JwtUser
  ): Promise<{ storageKey: string; mimeType: string; originalFileName: string }> {
    const exp = await this.prisma.expense.findFirst({ where: { id: expenseId, tenantId } });
    if (!exp?.proofRelativePath || !exp.proofOriginalName || !exp.proofMimeType) {
      throw new NotFoundException("No proof attached to this expense");
    }
    const scopeIds = await fetchClinicScopeIds(this.prisma, tenantId, user);
    if (scopeIds !== null && !scopeIds.includes(exp.clinicId)) {
      throw new NotFoundException("No proof attached to this expense");
    }
    await this.uploads.assertExists("expenses", exp.proofRelativePath);
    return {
      storageKey: exp.proofRelativePath,
      mimeType: exp.proofMimeType,
      originalFileName: exp.proofOriginalName,
    };
  }

  openProofReadStream(storageKey: string) {
    return this.uploads.getReadStream("expenses", storageKey);
  }
}
