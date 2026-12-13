import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { dataProtection } from "@kiorly/engines";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { AuditService } from "../audit/audit.service";
import { hasAnyRole } from "../common/effective-roles";
import { FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";

/** CM09 gate (see Docs/CM09_RETENTION_LEGAL_HOLD.md). */
export const RETENTION_FLAG = "clinic.data_retention_v2";
const day = (d: Date) => d.toISOString().slice(0, 10);
/** The record types the clinic keeps, with how each is counted. */
export const RECORD_TYPES = ["PATIENT", "ENCOUNTER", "INVOICE", "PATIENT_DOCUMENT", "APPOINTMENT"] as const;
type RecordType = (typeof RECORD_TYPES)[number];

/**
 * CM09 (founder-approved): retention per market and record type, and legal holds, on the engines data-protection rules.
 *  - Retention periods come ONLY from the market pack (clinicalConfig.retentionRules) and only when counsel approved them (approvedBy set). Without an
 *    approved period every record is retained (NO_APPROVED_PERIOD). A legal hold always wins.
 *  - Disposal is permanently disabled: there is no code path that deletes or anonymises a record here. The overview shows what a run WOULD find, for
 *    counsel and the owner; it never acts.
 *  - An erasure request gets a plan (what could be erased, what must be kept and why). Read only.
 *  - Legal holds are placed and released by the owner (or a group admin), with a reason; released holds stay as history.
 */
@Injectable()
export class RetentionService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, @Optional() private readonly flags?: FeatureFlagsService) {}

  private async gate(tenantId: string) {
    if (this.flags) await requireFeature(this.flags, tenantId, RETENTION_FLAG);
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { code: true, clinicalConfig: true } } } });
    const market = t?.market?.code ?? "EG";
    const raw = (t?.market?.clinicalConfig as { retentionRules?: dataProtection.RetentionRule[] } | null)?.retentionRules ?? [];
    // only counsel-approved periods count; anything else is ignored (retain)
    const rules = raw.filter((r) => r && r.market === market && typeof r.recordType === "string" && r.approvedBy && (r.months === null || (Number.isInteger(r.months) && r.months > 0)));
    return { market, rules };
  }
  private owner(u: JwtUser) {
    if (u.isTenantOwner || hasAnyRole(u, [UserRole.GROUP_ADMIN])) return;
    throw new ForbiddenException({ code: "OWNER_REQUIRED", message: "Only the owner or a group admin manages retention and legal holds" });
  }
  private holds(tenantId: string) {
    return this.prisma.recordLegalHold.findMany({ where: { tenantId }, orderBy: { placedAt: "desc" } });
  }
  /** The record holds plus, when the organisation's offboarding is on legal hold (SC-05), one organisation-wide hold. */
  private async allHolds(tenantId: string) {
    const [rows, off] = await Promise.all([this.holds(tenantId), this.prisma.tenantOffboarding.findUnique({ where: { tenantId }, select: { legalHold: true, updatedAt: true } })]);
    const extra: dataProtection.LegalHold[] = off?.legalHold ? [{ holdId: "offboarding", orgRef: tenantId, reason: "Organisation offboarding legal hold (SC-05)", placedBy: "system", placedAt: off.updatedAt.toISOString() }] : [];
    return { rows, engine: [...this.engineHolds(rows), ...extra] };
  }
  private engineHolds(rows: Awaited<ReturnType<RetentionService["holds"]>>): dataProtection.LegalHold[] {
    return rows.map((h) => ({ holdId: h.id, orgRef: h.tenantId, ...(h.patientId ? { subjectRef: h.patientId } : {}), ...(h.recordType ? { recordType: h.recordType } : {}), reason: h.reason, placedBy: h.placedById, placedAt: h.placedAt.toISOString(), ...(h.releasedAt ? { releasedAt: h.releasedAt.toISOString() } : {}) }));
  }

  private async records(tenantId: string, market: string, patientId?: string): Promise<dataProtection.RecordMeta[]> {
    const w = { tenantId, ...(patientId ? { patientId } : {}) };
    const [patients, encounters, invoices, docs, appts] = await Promise.all([
      this.prisma.patient.findMany({ where: { tenantId, ...(patientId ? { id: patientId } : {}) }, select: { id: true, createdAt: true, updatedAt: true } }),
      this.prisma.encounter.findMany({ where: w, select: { id: true, patientId: true, createdAt: true, finalizedAt: true } }),
      this.prisma.invoice.findMany({ where: w, select: { id: true, patientId: true, issueDate: true } }),
      this.prisma.patientDocument.findMany({ where: w, select: { id: true, patientId: true, createdAt: true } }),
      this.prisma.appointment.findMany({ where: w, select: { id: true, patientId: true, createdAt: true, endsAt: true } }),
    ]);
    const m = (recordType: RecordType, recordId: string, subjectRef: string, created: Date, extra: { lastActivityOn?: Date | null; closedOn?: Date | null } = {}): dataProtection.RecordMeta => ({
      recordId, orgRef: tenantId, market, recordType, subjectRef, createdOn: day(created), ...(extra.lastActivityOn ? { lastActivityOn: day(extra.lastActivityOn) } : {}), ...(extra.closedOn ? { closedOn: day(extra.closedOn) } : {}),
    });
    return [
      ...patients.map((p) => m("PATIENT", p.id, p.id, p.createdAt, { lastActivityOn: p.updatedAt })),
      ...encounters.map((e) => m("ENCOUNTER", e.id, e.patientId, e.createdAt, { closedOn: e.finalizedAt })),
      ...invoices.map((i) => m("INVOICE", i.id, i.patientId, i.issueDate, { closedOn: i.issueDate })),
      ...docs.map((d) => m("PATIENT_DOCUMENT", d.id, d.patientId, d.createdAt)),
      ...appts.map((a) => m("APPOINTMENT", a.id, a.patientId, a.createdAt, { closedOn: a.endsAt })),
    ];
  }

  /** What a disposal run WOULD find today, per record type and reason. Nothing is disposed: disposal is disabled until counsel sets the periods. */
  async overview(tenantId: string, user: JwtUser, on = new Date()) {
    const { market, rules } = await this.gate(tenantId);
    this.owner(user);
    const holds = await this.allHolds(tenantId);
    const recs = await this.records(tenantId, market);
    const byType: Record<string, Record<string, number>> = {};
    for (const r of recs) {
      const d = dataProtection.retentionDecision(r, rules, holds.engine, day(on));
      const k = d.action === "DISPOSE" ? "WOULD_BE_ELIGIBLE" : d.reason;
      (byType[r.recordType] ??= {})[k] = (byType[r.recordType]![k] ?? 0) + 1;
    }
    return { market, disposalEnabled: false as const, approvedRules: rules, recordTypes: byType, activeHolds: holds.engine.filter((h) => !h.releasedAt).length };
  }

  /** For one patient's ERASURE request: what could be erased and what must be kept (legal hold or retention). Read only. */
  async erasurePlan(tenantId: string, user: JwtUser, requestId: string, on = new Date()) {
    const { market, rules } = await this.gate(tenantId);
    this.owner(user);
    const req = await this.prisma.patientDataRequest.findFirst({ where: { id: requestId, tenantId } });
    if (!req) throw new NotFoundException("Request not found");
    const d = req.requestJson as unknown as dataProtection.DataRequest;
    if (d.kind !== "ERASURE") throw new BadRequestException({ code: "NOT_AN_ERASURE_REQUEST", message: "Only an erasure request has an erasure plan" });
    const recs = await this.records(tenantId, market, req.patientId);
    const plan = dataProtection.erasurePlan(recs, rules, (await this.allHolds(tenantId)).engine, d, day(on));
    const keepByReason: Record<string, number> = {};
    for (const k of plan.keep) keepByReason[`${k.recordType}:${k.reason}`] = (keepByReason[`${k.recordType}:${k.reason}`] ?? 0) + 1;
    return { requestId, disposalEnabled: false as const, eraseCount: plan.erase.length, keepCount: plan.keep.length, keepByReason };
  }

  async listHolds(tenantId: string, user: JwtUser) {
    await this.gate(tenantId);
    this.owner(user);
    return { items: await this.holds(tenantId) };
  }

  async placeHold(tenantId: string, user: JwtUser, b: { patientId?: string | null; patientMrn?: string | null; recordType?: string | null; reason: string }) {
    await this.gate(tenantId);
    this.owner(user);
    if (!b.patientId && b.patientMrn?.trim()) {
      const p = await this.prisma.patient.findFirst({ where: { tenantId, mrn: b.patientMrn.trim() }, select: { id: true } });
      if (!p) throw new NotFoundException({ code: "PATIENT_NOT_FOUND", message: "No patient with that MRN" });
      b = { ...b, patientId: p.id };
    }
    const reason = (b.reason ?? "").trim().slice(0, 500);
    if (reason.length < 5) throw new BadRequestException({ code: "HOLD_REASON_REQUIRED", message: "Give the reason for the hold (case, claim or authority request)" });
    if (b.recordType && !(RECORD_TYPES as readonly string[]).includes(b.recordType)) throw new BadRequestException(`recordType must be one of ${RECORD_TYPES.join(", ")}`);
    if (b.patientId && !(await this.prisma.patient.findFirst({ where: { id: b.patientId, tenantId }, select: { id: true } }))) throw new NotFoundException("Patient not found");
    const h = await this.prisma.recordLegalHold.create({ data: { tenantId, patientId: b.patientId || null, recordType: b.recordType || null, reason, placedById: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "legal_hold.placed", resource: "RecordLegalHold", resourceId: h.id, metadata: { scope: b.patientId ? "PATIENT" : "ORGANISATION", recordType: b.recordType ?? null } });
    return h;
  }

  async releaseHold(tenantId: string, user: JwtUser, id: string) {
    await this.gate(tenantId);
    this.owner(user);
    const h = await this.prisma.recordLegalHold.findFirst({ where: { id, tenantId } });
    if (!h) throw new NotFoundException("Hold not found");
    if (h.releasedAt) return h;
    const r = await this.prisma.recordLegalHold.update({ where: { id }, data: { releasedAt: new Date(), releasedById: user.userId } });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "legal_hold.released", resource: "RecordLegalHold", resourceId: id, metadata: {} });
    return r;
  }
}
