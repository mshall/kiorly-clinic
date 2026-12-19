import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { csvWriter } from "@kiorly/engines";
import { SubscriptionStatus } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { isTenantOwnerPrincipal } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import {
  SubscriptionAccessAction,
  subscriptionAllowsAction,
} from "../subscriptions/subscription-access-policy";

const EXPORT_TTL_HOURS = 72;
const RETENTION_DAYS = 30;

/** EX-01: rows read per cursor page while building an export. There is no row cap — every page is appended. */
const EXPORT_PAGE_SIZE = 1000;

/**
 * EX-03/EX-15: `TenantExportJob` and its `downloadTokenHash` column are shared by the SC-05 tenant/patient
 * exports and the admin org-backup exports. Each download endpoint may only redeem tokens minted for its own
 * scope family.
 */
const TENANT_EXPORT_SCOPES = ["TENANT", "PATIENT"] as const;

type ExportPageArgs = {
  take: number;
  orderBy: { id: "asc" };
  cursor?: { id: string };
  skip?: number;
};

/**
 * Read every matching row using cursor pagination ordered by id (Prisma `cursor` + `skip: 1`).
 * Stops only after a short page, so a tenant larger than one page is exported in full instead of being
 * silently cut off at the first page.
 */
async function collectAllPages<T extends { id: string }>(
  fetchPage: (args: ExportPageArgs) => Promise<T[]>,
  pageSize: number = EXPORT_PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await fetchPage({
      take: pageSize,
      orderBy: { id: "asc" },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    rows.push(...page);
    if (page.length < pageSize) return rows;
    cursor = page[page.length - 1]!.id;
  }
}

/** Organisation export CSV on the shared engines csvWriter (no BOM, LF lines, as before). Values keep their String() text; a spreadsheet formula is neutralised. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "empty\n";
  const headers = Object.keys(rows[0]!);
  const cell = (v: unknown): string | null => (v == null ? null : String(v));
  return csvWriter.toCsv([headers, ...rows.map((row) => headers.map((h) => cell(row[h])))], { bom: false, eol: "\n" });
}

/**
 * D-55: synthetic tenant export artifacts carry an additive watermark line naming the owning tenant, the
 * export job and the generation time. Pure and deterministic for identical input (same values -> same line);
 * identifiers are flattened onto the single comment line so a crafted value can never inject a CSV section,
 * and no secret enters it (the download token is only minted after the artifact has been written).
 */
export function exportWatermark(input: { tenantId: string; jobId: string; generatedAt: Date }): string {
  const oneLine = (value: string) => String(value).replace(/[\r\n]+/g, " ").trim();
  return `# KORLY-EXPORT-WATERMARK tenant=${oneLine(input.tenantId)} job=${oneLine(input.jobId)} generatedAt=${input.generatedAt.toISOString()}`;
}

/** D-55: watermark line first, then the CSV sections exactly as before, separated by blank lines. */
export function buildTenantExportArtifact(watermark: string, parts: string[]): string {
  return [watermark, ...parts].join("\n\n");
}

@Injectable()
export class TenantExportService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertExportAllowed(tenantId: string, user: JwtUser) {
    if (!isTenantOwnerPrincipal(user) && !user.isTenantOwner) {
      // Allow GROUP_ADMIN as owner-equivalent for exports.
      const roles = [user.role, ...(user.additionalRoles ?? [])];
      if (!roles.includes("GROUP_ADMIN" as never)) {
        throw new ForbiddenException({ message: "Only the clinic owner can request exports", code: "EXPORT_OWNER_ONLY" });
      }
    }
    const sub = await this.prisma.subscription.findUnique({ where: { tenantId }, select: { status: true } });
    const status = sub?.status ?? SubscriptionStatus.ACTIVE;
    if (!subscriptionAllowsAction(status, SubscriptionAccessAction.EXPORT, user)) {
      throw new ForbiddenException({ message: "Export not allowed in this subscription state", code: "EXPORT_DENIED" });
    }
  }

  async requestTenantExport(tenantId: string, user: JwtUser) {
    await this.assertExportAllowed(tenantId, user);
    const job = await this.prisma.tenantExportJob.create({
      data: {
        tenantId,
        scope: "TENANT",
        status: "PENDING",
        requestedBy: user.userId,
      },
    });
    return this.runJob(job.id);
  }

  async requestPatientExport(tenantId: string, user: JwtUser, patientId: string) {
    await this.assertExportAllowed(tenantId, user);
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId, deletedAt: null } });
    if (!patient) throw new NotFoundException("Patient not found");
    const job = await this.prisma.tenantExportJob.create({
      data: {
        tenantId,
        scope: "PATIENT",
        patientId,
        status: "PENDING",
        requestedBy: user.userId,
      },
    });
    return this.runJob(job.id);
  }

  async getJob(tenantId: string, id: string, user: JwtUser) {
    await this.assertExportAllowed(tenantId, user);
    const job = await this.prisma.tenantExportJob.findFirst({ where: { id, tenantId } });
    if (!job) throw new NotFoundException("Export not found");
    return this.publicJob(job);
  }

  /**
   * EX-03 / D-95: an owner can revoke a SC-05 export download link before its 72h expiry. Clearing
   * `downloadTokenHash` makes `downloadByToken` return 404 immediately, while the artifact, status and
   * row counts stay as they are (the job history is kept; only the bearer link is withdrawn).
   * Revoking an already-revoked (or never-minted) link is idempotent: it returns the job's public state and
   * writes no duplicate audit row. Only TENANT/PATIENT jobs are reachable here; admin ORG_* jobs stay 404.
   */
  async revokeDownloadLink(tenantId: string, id: string, user: JwtUser) {
    await this.assertExportAllowed(tenantId, user);
    const job = await this.prisma.tenantExportJob.findFirst({
      where: { id, tenantId, scope: { in: [...TENANT_EXPORT_SCOPES] } },
    });
    if (!job) throw new NotFoundException("Export not found");
    if (!job.downloadTokenHash) return this.publicJob(job);
    const updated = await this.prisma.tenantExportJob.update({
      where: { id: job.id },
      data: { downloadTokenHash: null },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorId: user.userId,
        action: "tenant_export.link_revoked",
        resource: "TenantExportJob",
        resourceId: job.id,
        metadata: {
          scope: job.scope,
          ...(job.patientId ? { patientId: job.patientId } : {}),
        },
      },
    });
    return this.publicJob(updated);
  }

  async downloadByToken(token: string) {
    const hash = createHash("sha256").update(token).digest("hex");
    // EX-03/EX-15: never redeem an admin org-backup token (ORG_SQL/ORG_DOCUMENTS/ORG_FULL/ORG_IMPORT) on the
    // public SC-05 export endpoint, even though both families share TenantExportJob.downloadTokenHash.
    const job = await this.prisma.tenantExportJob.findFirst({
      where: { downloadTokenHash: hash, scope: { in: [...TENANT_EXPORT_SCOPES] } },
    });
    if (!job || job.status !== "READY" || !job.artifactPath) {
      throw new NotFoundException("Export link invalid or expired");
    }
    if (job.expiresAt && job.expiresAt.getTime() < Date.now()) {
      throw new NotFoundException({ message: "Export link expired", code: "EXPORT_EXPIRED" });
    }
    const { readFile } = await import("fs/promises");
    const body = await readFile(job.artifactPath);
    // EX-03: tokens are reusable until expiry, so every successful download leaves its own audit row. The
    // requester (who minted the link) is the actor when that user still exists; a deleted requester falls
    // back to a null actor (the FK is nullable) with metadata.actor = "token" rather than failing the download.
    const requester = await this.prisma.user.findUnique({ where: { id: job.requestedBy }, select: { id: true } });
    await this.prisma.auditLog.create({
      data: {
        tenantId: job.tenantId,
        actorId: requester ? job.requestedBy : null,
        action: "tenant_export.downloaded",
        resource: "TenantExportJob",
        resourceId: job.id,
        metadata: {
          scope: job.scope,
          ...(job.patientId ? { patientId: job.patientId } : {}),
          ...(requester ? {} : { actor: "token" }),
        },
      },
    });
    return { body, filename: `kiorly-export-${job.id}.zip.txt`, contentType: "text/plain; charset=utf-8" };
  }

  private publicJob(job: {
    id: string;
    scope: string;
    status: string;
    expiresAt: Date | null;
    completedAt: Date | null;
    rowCounts: unknown;
    error: string | null;
    patientId: string | null;
  }) {
    return {
      id: job.id,
      scope: job.scope,
      status: job.status,
      patientId: job.patientId,
      expiresAt: job.expiresAt?.toISOString() ?? null,
      completedAt: job.completedAt?.toISOString() ?? null,
      rowCounts: job.rowCounts,
      error: job.error,
      downloadPath: job.status === "READY" ? `/api/v1/exports/${job.id}` : null,
    };
  }

  private async runJob(jobId: string) {
    const job = await this.prisma.tenantExportJob.findUniqueOrThrow({ where: { id: jobId } });
    try {
      // EX-01: every matching row, page by page (no `take: 5000` cap), so the artifact and rowCounts are complete.
      const patients = await collectAllPages((page) =>
        this.prisma.patient.findMany({
          where: {
            tenantId: job.tenantId,
            deletedAt: null,
            ...(job.patientId ? { id: job.patientId } : {}),
          },
          ...page,
          select: {
            id: true,
            mrn: true,
            firstNameEn: true,
            lastNameEn: true,
            phone: true,
            createdAt: true,
          },
        }),
      );
      const encounters = await collectAllPages((page) =>
        this.prisma.encounter.findMany({
          where: {
            tenantId: job.tenantId,
            ...(job.patientId ? { patientId: job.patientId } : {}),
          },
          ...page,
          select: { id: true, patientId: true, status: true, finalizedAt: true, createdAt: true },
        }),
      );
      const invoices = await collectAllPages((page) =>
        this.prisma.invoice.findMany({
          where: {
            tenantId: job.tenantId,
            ...(job.patientId ? { patientId: job.patientId } : {}),
          },
          ...page,
          select: {
            id: true,
            patientId: true,
            invoiceNumber: true,
            currency: true,
            createdAt: true,
            patientName: true,
          },
        }),
      );

      const parts = [
        "# patients.csv\n" + toCsv(patients as unknown as Record<string, unknown>[]),
        "# encounters.csv\n" + toCsv(encounters as unknown as Record<string, unknown>[]),
        "# invoices.csv\n" +
          toCsv(
            invoices.map((i) => ({
              id: i.id,
              invoiceNumber: i.invoiceNumber,
              patientId: i.patientId,
              patientName: i.patientName,
              currency: i.currency,
              createdAt: i.createdAt.toISOString(),
            })),
          ),
      ];
      // D-55: additive watermark line at the very top of the synthetic artifact (tenant, job, generatedAt);
      // the CSV sections below it are byte-identical to the pre-watermark bundle.
      const watermark = exportWatermark({ tenantId: job.tenantId, jobId: job.id, generatedAt: new Date() });
      const artifact = buildTenantExportArtifact(watermark, parts);
      const dir = join(process.cwd(), ".data", "exports", job.tenantId);
      await mkdir(dir, { recursive: true });
      const path = join(dir, `${job.id}.txt`);
      await writeFile(path, artifact, "utf8");
      const token = randomBytes(24).toString("hex");
      const hash = createHash("sha256").update(token).digest("hex");
      const expiresAt = new Date(Date.now() + EXPORT_TTL_HOURS * 3600_000);
      const updated = await this.prisma.tenantExportJob.update({
        where: { id: job.id },
        data: {
          status: "READY",
          artifactPath: path,
          downloadTokenHash: hash,
          expiresAt,
          completedAt: new Date(),
          rowCounts: {
            patients: patients.length,
            encounters: encounters.length,
            invoices: invoices.length,
          },
        },
      });
      await this.prisma.auditLog.create({
        data: {
          tenantId: job.tenantId,
          actorId: job.requestedBy,
          action: "tenant.export.ready",
          resource: "TenantExportJob",
          resourceId: job.id,
          metadata: { scope: job.scope, patientId: job.patientId },
        },
      });
      return { ...this.publicJob(updated), downloadToken: token };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const failed = await this.prisma.tenantExportJob.update({
        where: { id: job.id },
        data: { status: "FAILED", error: msg.slice(0, 500), completedAt: new Date() },
      });
      return this.publicJob(failed);
    }
  }

  async getOffboarding(tenantId: string, user: JwtUser) {
    await this.assertExportAllowed(tenantId, user);
    const row = await this.prisma.tenantOffboarding.findUnique({ where: { tenantId } });
    return (
      row ?? {
        tenantId,
        cancelledAt: null,
        retentionEndsAt: null,
        deletionScheduledAt: null,
        deletedAt: null,
        legalHold: false,
        noticeSentAt: null,
      }
    );
  }

  async startOffboarding(tenantId: string, user: JwtUser, opts: { legalHold?: boolean } = {}) {
    await this.assertExportAllowed(tenantId, user);
    const now = new Date();
    const retentionEndsAt = new Date(now.getTime() + RETENTION_DAYS * 86_400_000);
    // EX-16 residual: a legal hold and a scheduled deletion are mutually exclusive. Starting offboarding
    // under a hold keeps the retention window but leaves deletionScheduledAt null; setLegalHold(false)
    // restores it from retentionEndsAt. Both create and update paths follow the same rule.
    const legalHold = Boolean(opts.legalHold);
    const deletionScheduledAt = legalHold ? null : retentionEndsAt;
    const row = await this.prisma.tenantOffboarding.upsert({
      where: { tenantId },
      create: {
        tenantId,
        cancelledAt: now,
        retentionEndsAt,
        deletionScheduledAt,
        legalHold,
        noticeSentAt: now,
      },
      update: {
        cancelledAt: now,
        retentionEndsAt,
        deletionScheduledAt,
        legalHold,
        noticeSentAt: now,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorId: user.userId,
        action: "tenant.offboarding.started",
        resource: "TenantOffboarding",
        resourceId: tenantId,
        metadata: { legalHold: row.legalHold, retentionEndsAt: retentionEndsAt.toISOString() },
      },
    });
    return row;
  }

  async setLegalHold(tenantId: string, user: JwtUser, legalHold: boolean) {
    await this.assertExportAllowed(tenantId, user);
    const existing = await this.prisma.tenantOffboarding.findUnique({ where: { tenantId } });
    if (!existing) throw new BadRequestException("Start offboarding first");
    if (legalHold) {
      const held = await this.prisma.tenantOffboarding.update({
        where: { tenantId },
        data: { legalHold: true, deletionScheduledAt: null },
      });
      // EX-16: every legal-hold change is audited (actor, resulting state and the paused/restored deletion date),
      // so a hold can never be placed or lifted without an audit trail.
      await this.prisma.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          action: "tenant.offboarding.legal_hold_set",
          resource: "TenantOffboarding",
          resourceId: tenantId,
          metadata: {
            legalHold: held.legalHold,
            ...(held.retentionEndsAt ? { retentionEndsAt: held.retentionEndsAt.toISOString() } : {}),
            ...(held.deletionScheduledAt ? { deletionScheduledAt: held.deletionScheduledAt.toISOString() } : {}),
          },
        },
      });
      return held;
    }
    const released = await this.prisma.tenantOffboarding.update({
      where: { tenantId },
      data: {
        legalHold: false,
        deletionScheduledAt: existing.retentionEndsAt ?? new Date(Date.now() + RETENTION_DAYS * 86_400_000),
      },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorId: user.userId,
        action: "tenant.offboarding.legal_hold_released",
        resource: "TenantOffboarding",
        resourceId: tenantId,
        metadata: {
          legalHold: released.legalHold,
          ...(released.retentionEndsAt ? { retentionEndsAt: released.retentionEndsAt.toISOString() } : {}),
          ...(released.deletionScheduledAt ? { deletionScheduledAt: released.deletionScheduledAt.toISOString() } : {}),
        },
      },
    });
    return released;
  }
}
