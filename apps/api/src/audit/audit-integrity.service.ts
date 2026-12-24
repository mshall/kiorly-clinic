import { Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { decideCapability } from "../auth/authorization-matrix";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import { AuditChain, type Baseline, compareWithBaseline, type AuditRowLite } from "./audit-integrity";

const PAGE = 5000;
const MAX_ROWS = 5_000_000;

/** E48 is ON by default (founder order 26 Dec 2026, flags default ON); AUDIT_INTEGRITY_ENABLED=false is the kill switch (endpoints answer 404, no daily job). Read-only: it never changes an audit row. */
export const auditIntegrityEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => env.AUDIT_INTEGRITY_ENABLED?.trim().toLowerCase() !== "false";

/** E48: read-only verification of an organisation's audit log. Never writes. */
@Injectable()
export class AuditIntegrityService {
  constructor(private readonly prisma: PrismaService) {}

  /** Scans one organisation's audit rows in (createdAt, id) order with keyset paging (bounded memory) and builds the chain. */
  async compute(tenantId: string, opts: { maxRows?: number } = {}) {
    const chain = new AuditChain();
    let cursor: { createdAt: Date; id: string } | null = null;
    const cap = opts.maxRows ?? MAX_ROWS;
    let truncated = false;
    for (;;) {
      const rows: AuditRowLite[] = await this.prisma.auditLog.findMany({
        where: cursor ? { tenantId, OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] } : { tenantId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: PAGE,
      });
      if (!rows.length) break;
      for (const r of rows) chain.add(r);
      const last = rows[rows.length - 1]!;
      cursor = { createdAt: last.createdAt, id: last.id };
      if (chain.rows >= cap) { truncated = true; break; }
      if (rows.length < PAGE) break;
    }
    return { tenantId, ...chain.result(), truncated };
  }

  async verify(tenantId: string, baseline?: Baseline) {
    const c = await this.compute(tenantId);
    const cmp = baseline?.length ? compareWithBaseline(c.days, baseline) : null;
    return {
      tenantId,
      rows: c.rows,
      firstAt: c.firstAt,
      lastAt: c.lastAt,
      headDigest: c.head,
      truncated: c.truncated,
      baseline: cmp ? "COMPARED" : "NONE",
      verdict: cmp ? (cmp.findings.length ? "TAMPERING_SUSPECTED" : "CONSISTENT_WITH_BASELINE") : "NO_BASELINE_FINGERPRINT_ONLY",
      verifiedThrough: cmp?.verifiedThrough ?? null,
      findings: cmp?.findings ?? [],
      firstSuspectDay: cmp?.firstDay ?? null,
      warnings: c.warnings,
      days: c.days,
      note: "Store days[] outside this database (ticket, locked bucket, attestation). Re-run later with that list as the baseline: any changed, deleted or back-dated row on or before a baseline day makes its digest differ.",
    };
  }

  assertAdmin(user: JwtUser): string {
    // D-53: `audit_integrity.verify` row of the authoritative capability matrix.
    if (!user.tenantId || !decideCapability(user, "audit_integrity.verify").allowed) throw new UnauthorizedException("Only organization administrators can verify the audit log");
    return user.tenantId;
  }

  /** Same gate as verifyForUser (administrator of the caller's own organisation, flag on) for endpoints that run their own query. */
  async verifyForUserTenant(user: JwtUser): Promise<string> {
    const tenantId = this.assertAdmin(user);
    if (!auditIntegrityEnabled()) throw new NotFoundException();
    return tenantId;
  }

  /** Endpoint entry: 404 only when AUDIT_INTEGRITY_ENABLED=false (kill switch); the organisation comes from the caller's token, never from the request. */
  async verifyForUser(user: JwtUser, baseline?: Baseline) {
    const tenantId = this.assertAdmin(user);
    if (!auditIntegrityEnabled()) throw new NotFoundException();
    return this.verify(tenantId, baseline);
  }
}
