import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { CLAIM_ATTEMPTS_PER_HOUR, CLAIM_TTL_HOURS_DEFAULT } from "./passport-v2-g2.constants";
import type { AttemptGuestClaimDto, IssueGuestClaimDto, RegTimingDto } from "./passport-v2-g2.dto";
import { ADAPTERS, adapterFor, type AssetSubject } from "./asset-release";
import { attemptClaim, recheckClaimed, reverseClaim, type AssetStatus, type ClaimRecord, type ClaimState, type AssetKind, type Proof } from "./guest-claim.core";
import { report, type Cohort, type RegContext, type Timing } from "./registration-context.core";
import { modeledReport, OverrideRejected, requirementsWithOverrides, validateOverride, type FieldOverride } from "./registration-model.core";

const FRONT_DESK: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const toOverride = (r: { market: string; service: string; channel: string; assurance: string; add: string[]; remove: string[] }): FieldOverride => ({ market: r.market, service: r.service as FieldOverride["service"], channel: r.channel || null, assurance: r.assurance || null, add: r.add as FieldOverride["add"], remove: r.remove as FieldOverride["remove"] });
const CLINICIANS: UserRole[] = [UserRole.PHYSICIAN, UserRole.NURSE];
const REVIEWERS: UserRole[] = [UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER];
const NEUTRAL_STATUS = 200;
void NEUTRAL_STATUS;

/**
 * PASSPORT V2 g2 sections 03 and 04, behind clinic.passport_v2_g2 (launch-locked, OFF). Tenant scoped. The decision rules are the pure cores; this service
 * loads the live source, runs the core and stores the result with a compare-and-set on `version`, so two simultaneous claimants cannot both win.
 */
@Injectable()
export class PassportV2G2Service {
  constructor(private readonly prisma: PrismaService) {}

  private assertRole(u: JwtUser, roles: UserRole[]): void { if (!u.isTenantOwner && !hasAnyRole(u, roles)) throw new ForbiddenException("Not allowed"); }
  private toRecord(r: { id: string; version: number; state: string; assetKind: string; sourceType: string; sourceId: string; tenantId: string; claimantRef: string | null; expiresAt: Date; history: unknown }): ClaimRecord {
    return { id: r.id, version: r.version, state: r.state as ClaimState, assetKind: r.assetKind as AssetKind, sourceType: r.sourceType, sourceId: r.sourceId, ownerOrg: r.tenantId, claimantRef: r.claimantRef, expiresAt: r.expiresAt.getTime(), history: (r.history as ClaimRecord["history"]) ?? [] };
  }

  /** Live source status through the release-status adapter for the source type. Unknown source types resolve to null (no such asset). */
  private async resolveAsset(tenantId: string, kind: AssetKind, sourceType: string, sourceId: string): Promise<{ asset: AssetStatus; patient: AssetSubject } | null> {
    const ad = adapterFor(sourceType, kind);
    if (!ad) return null;
    const r = await ad.resolve(this.prisma, tenantId, kind, sourceId);
    return r ? { asset: r.asset, patient: r.subject } : null;
  }

  /** A clinician releases, revokes or withdraws a medical asset. The record is append-only; claimed assets are rechecked straight away. */
  async setRelease(tenantId: string, u: JwtUser, dto: { sourceType: string; sourceId: string; status: "RELEASED" | "REVOKED" | "WITHDRAWN"; reason?: string }): Promise<{ recheckedClaims: number; disputed: number }> {
    this.assertRole(u, CLINICIANS);
    if (!ADAPTERS.some((a) => a.sourceType === dto.sourceType)) throw new BadRequestException("SOURCE_TYPE_NOT_SUPPORTED");
    await this.prisma.passportV2AssetRelease.create({ data: { tenantId, sourceType: dto.sourceType, sourceId: dto.sourceId, status: dto.status, actorId: u.userId, reason: dto.reason ?? null } });
    return this.recheckSource(tenantId, dto.sourceType, dto.sourceId);
  }

  /** Rechecks every claimed record for a source against the live release status. A revoked release or corrected subject sends it to DISPUTED and stops access. */
  async recheckSource(tenantId: string, sourceType: string, sourceId: string): Promise<{ recheckedClaims: number; disputed: number }> {
    const rows = await this.prisma.passportV2GuestClaim.findMany({ where: { tenantId, sourceType, sourceId, state: "CLAIMED" } });
    let disputed = 0;
    for (const row of rows) {
      const src = await this.resolveAsset(tenantId, row.assetKind as AssetKind, row.sourceType, row.sourceId);
      const res = recheckClaimed(this.toRecord(row), src?.asset ?? { releaseStatus: "REVOKED" }, Date.now());
      if (res.record.version !== row.version) {
        const w = await this.prisma.passportV2GuestClaim.updateMany({ where: { id: row.id, tenantId, version: row.version }, data: { state: res.record.state, version: res.record.version, history: res.record.history as never } });
        if (w.count === 1) disputed++;
      }
    }
    return { recheckedClaims: rows.length, disputed };
  }

  /** Read path for the claimant: access is recomputed from the live source on every call, never cached. */
  async accessFor(tenantId: string, id: string, claimantRef: string): Promise<{ access: boolean }> {
    const row = await this.prisma.passportV2GuestClaim.findFirst({ where: { id, tenantId } });
    if (!row || row.claimantRef !== claimantRef || row.state !== "CLAIMED") return { access: false }; // same answer for every reason
    await this.recheckSource(tenantId, row.sourceType, row.sourceId);
    const fresh = await this.prisma.passportV2GuestClaim.findFirst({ where: { id, tenantId }, select: { state: true } });
    return { access: fresh?.state === "CLAIMED" };
  }

  async issue(tenantId: string, u: JwtUser, dto: IssueGuestClaimDto): Promise<{ claimId: string; state: string; expiresAt: string }> {
    this.assertRole(u, FRONT_DESK);
    const src = await this.resolveAsset(tenantId, dto.assetKind, dto.sourceType, dto.sourceId);
    if (!src) throw new BadRequestException("SOURCE_NOT_SUPPORTED_OR_NOT_FOUND");
    const open = await this.prisma.passportV2GuestClaim.findFirst({ where: { tenantId, sourceType: dto.sourceType, sourceId: dto.sourceId, assetKind: dto.assetKind, state: { in: ["ISSUED", "CHALLENGED", "VERIFIED", "PENDING_REVIEW", "CLAIMED", "DISPUTED"] } }, select: { id: true } });
    if (open) throw new BadRequestException("ALREADY_ISSUED"); // staff-only endpoint, so naming the cause leaks nothing to a claimant
    const expiresAt = new Date(Date.now() + (dto.ttlHours ?? CLAIM_TTL_HOURS_DEFAULT) * 3_600_000);
    const row = await this.prisma.passportV2GuestClaim.create({ data: { id: `gc_${randomUUID()}`, tenantId, assetKind: dto.assetKind, sourceType: dto.sourceType, sourceId: dto.sourceId, state: "ISSUED", expiresAt, history: [] } });
    return { claimId: row.id, state: row.state, expiresAt: row.expiresAt.toISOString() };
  }

  /** Always answers the same neutral body. The internal outcome is stored in the claim history only for a real record. */
  async attempt(tenantId: string, _u: JwtUser, dto: AttemptGuestClaimDto): Promise<unknown> {
    const now = Date.now();
    const recent = await this.prisma.passportV2GuestClaim.count({ where: { tenantId, updatedAt: { gte: new Date(now - 3_600_000) }, claimantRef: dto.claimantRef } });
    const row = await this.prisma.passportV2GuestClaim.findFirst({ where: { id: dto.claimId, tenantId } });
    const throttled = recent >= CLAIM_ATTEMPTS_PER_HOUR;
    const src = row && !throttled ? await this.resolveAsset(tenantId, row.assetKind as AssetKind, row.sourceType, row.sourceId) : null;
    const proofs: Proof[] = [];
    if (dto.presentedReceiptPhoto) proofs.push("RECEIPT_PHOTO");
    if (dto.presentedInvoiceNumber) proofs.push("INVOICE_NUMBER");
    if (dto.contactOtpVerified) proofs.push("CONTACT_OTP");
    if (dto.claimantAssurance === "IA2" || dto.claimantAssurance === "IA3") proofs.push("IDENTITY_IA2");
    let shared = false;
    if (src?.patient) {
      if (dto.dob && src.patient.dob && src.patient.dob.toISOString().slice(0, 10) === dto.dob) proofs.push("DOB_MATCH");
      if (dto.nationalId && src.patient.nationalId && src.patient.nationalId === dto.nationalId) proofs.push("NATIONAL_ID_MATCH");
      shared = (await this.prisma.patient.count({ where: { tenantId, phone: src.patient.phone, deletedAt: null } })) > 1;
    }
    const rec = row ? this.toRecord(row) : null;
    const res = attemptClaim({ record: rec, claimantRef: dto.claimantRef, proofs, proofCtx: { contactBoundAt: row?.createdAt.getTime() ?? 0, contactRecycledAt: null, contactShared: shared }, asset: src?.asset ?? null, now, expectedVersion: rec?.version ?? 0 });
    if (row && res.record && res.record.version !== row.version) {
      // compare-and-set: only the writer that still sees the version it read may persist
      await this.prisma.passportV2GuestClaim.updateMany({ where: { id: row.id, tenantId, version: row.version }, data: { state: res.record.state, version: res.record.version, claimantRef: res.record.claimantRef, history: res.record.history as never } });
    }
    return res.response;
  }

  /** Staff view. The internal state is never given to the claimant, so this endpoint is staff only. */
  async status(tenantId: string, u: JwtUser, id: string): Promise<unknown> {
    this.assertRole(u, FRONT_DESK);
    const r = await this.prisma.passportV2GuestClaim.findFirst({ where: { id, tenantId } });
    if (!r) throw new BadRequestException("NOT_FOUND");
    return { id: r.id, state: r.state, version: r.version, assetKind: r.assetKind, expiresAt: r.expiresAt.toISOString(), history: r.history };
  }

  /** Mistaken link correction: the caller is one reviewer, a second distinct reviewer id is required. */
  async reverse(tenantId: string, u: JwtUser, id: string, secondReviewer: string): Promise<unknown> {
    this.assertRole(u, REVIEWERS);
    const row = await this.prisma.passportV2GuestClaim.findFirst({ where: { id, tenantId } });
    if (!row) throw new BadRequestException("NOT_FOUND");
    const second = await this.prisma.user.findFirst({ where: { id: secondReviewer, tenantId, role: { in: REVIEWERS } }, select: { id: true } });
    if (!second) throw new BadRequestException("SECOND_REVIEWER_INVALID");
    let rev: ClaimRecord;
    try { rev = reverseClaim(this.toRecord(row), [u.userId, second.id], Date.now()); } catch (e) { throw new BadRequestException((e as Error).message); }
    const done = await this.prisma.passportV2GuestClaim.updateMany({ where: { id, tenantId, version: row.version }, data: { state: rev.state, version: rev.version, claimantRef: null, history: rev.history as never } });
    if (done.count !== 1) throw new BadRequestException("STALE_VERSION");
    return { id, state: rev.state };
  }

  // ---- section 03 ---------------------------------------------------------------------------------------------------------------------------
  async requirementsFor(tenantId: string, ctx: RegContext): Promise<unknown> {
    const rows = await this.prisma.passportV2RegFieldRule.findMany({ where: { tenantId, market: ctx.market, service: ctx.service } });
    return requirementsWithOverrides(ctx, rows.map(toOverride));
  }

  async setFieldRule(tenantId: string, u: JwtUser, d: { market: string; service: RegContext["service"]; channel?: string; assurance?: string; add: string[]; remove: string[] }): Promise<{ id: string }> {
    this.assertRole(u, REVIEWERS);
    const o: FieldOverride = { market: d.market, service: d.service, channel: d.channel || null, assurance: d.assurance || null, add: d.add as FieldOverride["add"], remove: d.remove as FieldOverride["remove"] };
    try { validateOverride(o); } catch (e) { if (e instanceof OverrideRejected) throw new BadRequestException(e.message); throw e; }
    const r = await this.prisma.passportV2RegFieldRule.upsert({ where: { tenantId_market_service_channel_assurance: { tenantId, market: d.market, service: d.service, channel: d.channel ?? "", assurance: d.assurance ?? "" } }, create: { tenantId, market: d.market, service: d.service, channel: d.channel ?? "", assurance: d.assurance ?? "", add: d.add, remove: d.remove, updatedBy: u.userId }, update: { add: d.add, remove: d.remove, updatedBy: u.userId } });
    return { id: r.id };
  }
  async listFieldRules(tenantId: string, u: JwtUser): Promise<unknown[]> { this.assertRole(u, REVIEWERS); return this.prisma.passportV2RegFieldRule.findMany({ where: { tenantId }, orderBy: [{ market: "asc" }, { service: "asc" }] }); }
  /** Modeled, never measured: see registration-model.core.ts. */
  modeled(ctx: Omit<RegContext, "service">): unknown { return modeledReport(["CLINIC_VISIT", "PHARMACY_SALE", "LAB_ORDER", "DENTAL_PLAN", "RADIOLOGY_STUDY", "NURSING_VISIT"], ctx); }

  async recordTiming(tenantId: string, u: JwtUser, dto: RegTimingDto): Promise<{ stored: boolean }> {
    this.assertRole(u, FRONT_DESK);
    const r = await this.prisma.passportV2RegTiming.createMany({ data: [{ tenantId, sessionId: dto.sessionId, product: dto.product, cohort: dto.cohort, outcome: dto.outcome, totalMs: dto.totalMs ?? null, verificationMs: dto.verificationMs ?? 0, blocker: dto.blocker ?? null }], skipDuplicates: true });
    return { stored: r.count === 1 }; // a repeated session id is one sample, not two
  }
  async timingReport(tenantId: string, u: JwtUser, since?: string): Promise<unknown> {
    this.assertRole(u, REVIEWERS);
    const rows = await this.prisma.passportV2RegTiming.findMany({ where: { tenantId, createdAt: { gte: since ? new Date(since) : new Date(Date.now() - 30 * 86_400_000) } }, take: 20_000 });
    const timings: Timing[] = rows.map((r) => ({ sessionId: r.sessionId, product: r.product, cohort: r.cohort as Cohort, startedAt: 0, confirmedAt: r.outcome === "CONFIRMED" && r.totalMs !== null ? r.totalMs : null, verificationMs: r.verificationMs, outcome: r.outcome as Timing["outcome"], blocker: r.blocker ?? undefined }));
    return { source: "recorded samples only; synthetic and real samples are not distinguished here, so do not publish without filtering", report: report(timings) };
  }
}
