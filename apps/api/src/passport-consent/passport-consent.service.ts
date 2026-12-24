import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { createHash } from "node:crypto";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { PassportIdentityService } from "../passport-identity/passport-identity.service";
import { PrismaService } from "../prisma/prisma.service";
import { evaluateAccess, describeRequest, isOptionalPurpose, parseResource, resolveExpiry, ROLE_CEILING, validateItems, type AccessRequest, type Decision, type GrantItem, type GrantRow } from "./consent-engine.core";
import { PassportFamilyService, consentKey, FRONT_DESK, type PatientActor } from "./passport-family.service";
import { CHALLENGE_FAIL_WINDOW_SECONDS, CHALLENGE_ISSUE_PER_HOUR, DURATIONS, ONGOING_ELIGIBLE, RETAINED_COPY_LIMITS, type Action, type Channel, type Duration, type Purpose } from "./passport-consent.constants";
import { bindDigest, checkRedeem, clampTtlSeconds, hashChallenge, looksLikeChallenge, newChallengeId, newChallengeSecret, tooManyFailures } from "./share-challenge.core";

const REQUESTS_PER_HOUR = 30;
const PENDING_PER_PAIR = 3;
const REQUEST_TTL_MS = 7 * 86_400_000;
/** Data-use review per market is a hard launch dependency for optional purposes: until a market is listed here, optional purposes are refused (care is unaffected). */
const reviewedMarkets = (): string[] => (process.env.PASSPORT_MARKET_DATA_USE_REVIEWED ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const SURFACES = ["SESSIONS", "SHARES", "DOWNLOADS", "CACHES", "EXPORTS", "BACKGROUND_JOBS"] as const;

export interface CreateRequestDto { subjectPatientId: string; purpose: Purpose; items: GrantItem[]; durations: Duration[]; facilityId?: string; visitRef?: string; visitEndsAt?: string; impact?: string }
export interface DecideDto { decision: "APPROVE" | "DENY"; duration?: Duration; approvals?: { itemIndex: number; actions: Action[]; fields?: string[] }[] }
export interface EvaluateDto { subjectPatientId: string; resource: string; field?: string; action: Action; purpose: Purpose; channel: Channel; facilityId?: string; visitRef?: string; visitOpen?: boolean }

const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as object).sort(([a], [b]) => a.localeCompare(b))) : x));

/**
 * P20. Consent requests, grants, QR challenges, access history, receipts and revocation. `evaluate` is the single server-side decision point; image, export
 * and background-job paths call it with their own channel, so revoking a grant stops each of them on its next request. Nothing is cached across requests.
 */
@Injectable()
export class PassportConsentService {
  constructor(private readonly prisma: PrismaService, private readonly family: PassportFamilyService, @Optional() private readonly identity?: PassportIdentityService) {}

  private async event(tenantId: string, kind: string, o: { subjectPatientId?: string | null; actorRef?: string | null; grantId?: string | null; outcome?: string; channel?: string; resource?: string; action?: string; reason?: string; detail?: Record<string, unknown> }): Promise<void> {
    await this.prisma.passportConsentEvent.create({ data: { tenantId, kind, subjectPatientId: o.subjectPatientId ?? null, actorRef: o.actorRef ?? null, grantId: o.grantId ?? null, outcome: o.outcome ?? null, channel: o.channel ?? null, resource: o.resource ?? null, action: o.action ?? null, reason: o.reason ?? null, detail: (o.detail ?? {}) as never } });
  }
  private clinicalRoles(user: JwtUser): string[] { return effectiveRoles(user) as string[]; }

  /** True when the account that owns this record is frozen or cooling (ps-02): nothing is shared, granted or exported until that clears. Local assisted care is not affected. */
  async sharingBlocked(tenantId: string, patientId: string, now = new Date()): Promise<boolean> {
    if (!this.identity) return false;
    const claims = await this.prisma.passportClaim.findMany({ where: { tenantId, patientId, status: { in: ["LINKED", "FROZEN"] } }, select: { claimantRef: true } });
    for (const c of claims) { try { await this.identity.assertMayShare(tenantId, c.claimantRef, now); } catch { return true; } }
    return false;
  }
  private async assertMayShare(tenantId: string, accountRef: string, now: Date): Promise<void> {
    if (!this.identity) return;
    try { await this.identity.assertMayShare(tenantId, accountRef, now); } catch { throw new ForbiddenException("SHARING_PAUSED"); }
  }

  // ---- requests --------------------------------------------------------------------------------------------------------------------------------
  async createRequest(tenantId: string, user: JwtUser, dto: CreateRequestDto, now = new Date()) {
    const roles = this.clinicalRoles(user);
    const problems = validateItems(dto.items, dto.purpose);
    if (problems.length) throw new BadRequestException(problems.join("; "));
    if (!dto.durations?.length || dto.durations.some((d) => !(DURATIONS as readonly string[]).includes(d))) throw new BadRequestException("durations must list the choices offered to the patient");
    if (dto.durations.includes("VISIT_BOUND") && !dto.visitRef) throw new BadRequestException("VISIT_BOUND needs a visitRef");
    if (isOptionalPurpose(dto.purpose) && !reviewedMarkets().length) throw new ConflictException("MARKET_REVIEW_PENDING: optional purposes stay closed until the per-market data-use review is recorded; care is not affected");
    for (const it of dto.items) {
      const kind = parseResource(it.resource)!.kind;
      if (!roles.some((r) => ROLE_CEILING[kind].includes(r))) throw new ForbiddenException(`ROLE_CEILING: your role can never be granted ${kind}`);
    }
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.subjectPatientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!patient) throw new NotFoundException("Patient not found");
    const hour = new Date(now.getTime() - 3_600_000);
    if ((await this.prisma.passportConsentRequest.count({ where: { tenantId, requesterUserId: user.userId, createdAt: { gte: hour } } })) >= REQUESTS_PER_HOUR) throw new HttpException("Too many consent requests", HttpStatus.TOO_MANY_REQUESTS);
    if ((await this.prisma.passportConsentRequest.count({ where: { tenantId, requesterUserId: user.userId, subjectPatientId: dto.subjectPatientId, status: "PENDING" } })) >= PENDING_PER_PAIR) throw new HttpException("Too many open requests for this patient", HttpStatus.TOO_MANY_REQUESTS);
    const dbUser = await this.prisma.user.findFirst({ where: { id: user.userId, tenantId }, select: { displayName: true } }).catch(() => null);
    const clinic = dto.facilityId ? await this.prisma.clinic.findFirst({ where: { id: dto.facilityId, tenantId }, select: { id: true, nameEn: true } }) : null;
    if (dto.facilityId && !clinic) throw new BadRequestException("Unknown facility");
    const row = await this.prisma.passportConsentRequest.create({ data: { tenantId, subjectPatientId: dto.subjectPatientId, requesterUserId: user.userId, requesterName: dbUser?.displayName || "Staff member", requesterRole: String(user.role), facilityId: clinic?.id ?? null, facilityName: clinic?.nameEn ?? "Facility", purpose: dto.purpose, items: dto.items as never, durations: dto.durations, visitRef: dto.visitRef ?? null, visitEndsAt: dto.visitEndsAt ? new Date(dto.visitEndsAt) : null, impact: dto.impact ?? null, status: "PENDING", expiresAt: new Date(now.getTime() + REQUEST_TTL_MS) } });
    await this.event(tenantId, "REQUEST", { subjectPatientId: dto.subjectPatientId, actorRef: user.userId, reason: dto.purpose, detail: { requestId: row.id, resources: dto.items.map((i) => i.resource) } });
    return row;
  }

  /** What the patient sees: requester, facility, role, purpose, fields and actions, duration choices and impact. Nothing preselected. */
  async viewRequest(tenantId: string, user: JwtUser, actor: PatientActor, requestId: string, locale: "en" | "ar" = "en") {
    this.family.assertRole(user, FRONT_DESK);
    const r = await this.prisma.passportConsentRequest.findFirst({ where: { id: requestId, tenantId } });
    if (!r) throw new NotFoundException("Request not found");
    await this.family.requireAuthority(tenantId, actor, r.subjectPatientId, "SHARE_RECORD");
    return { id: r.id, status: r.status, ...describeRequest({ requesterName: r.requesterName, requesterRole: r.requesterRole, facilityName: r.facilityName, purpose: r.purpose as Purpose, items: r.items as unknown as GrantItem[], durations: r.durations as Duration[], impact: r.impact }, locale) };
  }
  async listRequests(tenantId: string, user: JwtUser, actor: PatientActor, subjectPatientId: string) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, subjectPatientId, "SHARE_RECORD");
    return this.prisma.passportConsentRequest.findMany({ where: { tenantId, subjectPatientId }, orderBy: { createdAt: "desc" }, take: 100 });
  }

  /** The patient (or an authorized delegate with the share permission) decides. Approval is explicit per item and per action; anything not selected is not granted. */
  async decide(tenantId: string, user: JwtUser, actor: PatientActor, requestId: string, dto: DecideDto, now = new Date()) {
    this.family.assertRole(user, FRONT_DESK);
    const r = await this.prisma.passportConsentRequest.findFirst({ where: { id: requestId, tenantId } });
    if (!r) throw new NotFoundException("Request not found");
    await this.family.requireAuthority(tenantId, actor, r.subjectPatientId, "SHARE_RECORD", now);
    const claim = await this.prisma.passportConsentRequest.updateMany({ where: { id: requestId, tenantId, status: "PENDING", expiresAt: { gt: now } }, data: { status: dto.decision === "DENY" ? "DENIED" : "DECIDING", decidedAt: now, decidedBy: actor.accountRef } });
    if (claim.count !== 1) throw new ConflictException("Request is not open");
    const finish = async (status: string) => { await this.prisma.passportConsentRequest.update({ where: { id: requestId }, data: { status } }); };
    if (dto.decision === "DENY" || !dto.approvals?.length) {
      await finish("DENIED");
      await this.event(tenantId, "DENY", { subjectPatientId: r.subjectPatientId, actorRef: actor.accountRef, detail: { requestId, assistedBy: user.userId } });
      return { status: "DENIED" as const, grantId: null, receipt: null };
    }
    try {
      await this.assertMayShare(tenantId, actor.accountRef, now);
      const asked = r.items as unknown as GrantItem[];
      const items: GrantItem[] = [];
      for (const a of dto.approvals) {
        const src = asked[a.itemIndex];
        if (!src) throw new BadRequestException("Unknown item");
        const actions = a.actions.filter((x) => src.actions.includes(x));
        if (!actions.length || actions.length !== a.actions.length) throw new BadRequestException("Approved actions must be a subset of the requested actions");
        const fields = src.fields ? (a.fields ?? src.fields).filter((f) => src.fields!.includes(f)) : undefined;
        if (src.fields && !fields?.length) continue;
        items.push({ resource: src.resource, ...(fields ? { fields } : {}), actions });
      }
      if (!items.length) { await finish("DENIED"); return { status: "DENIED" as const, grantId: null, receipt: null }; }
      const duration = dto.duration;
      if (!duration || !(r.durations as string[]).includes(duration)) throw new BadRequestException("Choose one of the durations offered in the request");
      const requesterRoles = await this.prisma.user.findFirst({ where: { id: r.requesterUserId, tenantId }, select: { role: true, additionalRoles: true } });
      const ongoingAllowed = (ONGOING_ELIGIBLE as readonly string[]).includes(r.purpose);
      const exp = resolveExpiry({ duration, purpose: r.purpose as Purpose, now, visitRef: r.visitRef, visitEndsAt: r.visitEndsAt, ongoingAllowed });
      if (!exp.ok) throw new BadRequestException(exp.reason);
      const granteeRole = (requesterRoles ? [String(requesterRoles.role), ...(requesterRoles.additionalRoles ?? []).map(String)] : [r.requesterRole]).find((role) => items.every((it) => ROLE_CEILING[parseResource(it.resource)!.kind].includes(role)));
      if (!granteeRole) throw new ForbiddenException("ROLE_CEILING: the requester cannot be granted this data");
      const grant = await this.createGrant(tenantId, { subjectPatientId: r.subjectPatientId, requestId, granteeUserId: r.requesterUserId, granteeRole, facilityId: r.facilityId, purpose: r.purpose as Purpose, items, duration, visitRef: r.visitRef, expiresAt: exp.expiresAt, grantedByAccountRef: actor.accountRef, assistedBy: user.userId, now });
      await finish(items.length === asked.length && items.every((it, i) => it.actions.length === asked[i]?.actions.length) ? "APPROVED" : "PARTIAL");
      return { status: "APPROVED" as const, grantId: grant.id, receipt: grant.receipt };
    } catch (e) {
      await this.prisma.passportConsentRequest.updateMany({ where: { id: requestId, status: "DECIDING" }, data: { status: "PENDING", decidedAt: null, decidedBy: null } });
      throw e;
    }
  }

  private async createGrant(tenantId: string, g: { subjectPatientId: string; requestId: string | null; granteeUserId: string; granteeRole: string; facilityId: string | null; purpose: Purpose; items: GrantItem[]; duration: Duration; visitRef: string | null; expiresAt: Date; grantedByAccountRef: string; assistedBy: string; now: Date }) {
    const content = { s: g.subjectPatientId, u: g.granteeUserId, r: g.granteeRole, f: g.facilityId, p: g.purpose, i: g.items, d: g.duration, v: g.visitRef, x: g.expiresAt.toISOString(), at: g.now.toISOString() };
    const receiptHash = createHash("sha256").update(canon(content)).digest("hex");
    const row = await this.prisma.passportConsentGrant.create({ data: { tenantId, subjectPatientId: g.subjectPatientId, requestId: g.requestId, granteeUserId: g.granteeUserId, granteeRole: g.granteeRole, facilityId: g.facilityId, purpose: g.purpose, legalBasis: "EXPLICIT_PATIENT_CONSENT", items: g.items as never, duration: g.duration, visitRef: g.visitRef, expiresAt: g.expiresAt, usedKeys: [], status: "ACTIVE", grantedByAccountRef: g.grantedByAccountRef, assistedBy: g.assistedBy, receiptHash } });
    const receipt = { receiptId: row.id, receiptHash, grantee: g.granteeUserId, purpose: g.purpose, items: g.items, duration: g.duration, expiresAt: g.expiresAt.toISOString(), issuedAt: g.now.toISOString(), limits: RETAINED_COPY_LIMITS };
    await this.event(tenantId, "RECEIPT", { subjectPatientId: g.subjectPatientId, actorRef: g.grantedByAccountRef, grantId: row.id, detail: receipt as never });
    return { ...row, receipt };
  }

  // ---- evaluation --------------------------------------------------------------------------------------------------------------------------------
  private async loadGrants(tenantId: string, patientId: string, userId: string, now: Date): Promise<GrantRow[]> {
    const rows = await this.prisma.passportConsentGrant.findMany({ where: { tenantId, subjectPatientId: patientId, granteeUserId: userId } });
    return rows.map((r) => ({ id: r.id, tenantId: r.tenantId, subjectPatientId: r.subjectPatientId, granteeUserId: r.granteeUserId, granteeRole: r.granteeRole, facilityId: r.facilityId, purpose: r.purpose as Purpose, items: r.items as unknown as GrantItem[], duration: r.duration as Duration, visitRef: r.visitRef, expiresAt: r.expiresAt, usedKeys: r.usedKeys, status: (r.status === "ACTIVE" && r.expiresAt && r.expiresAt <= now ? "EXPIRED" : r.status) as GrantRow["status"] }));
  }

  /** The decision point. Always logs to the access history (allow and deny), never logs a field value, and consumes a ONE_TIME use atomically. */
  async evaluate(tenantId: string, user: JwtUser, dto: EvaluateDto, now = new Date()): Promise<Decision> {
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.subjectPatientId, tenantId, deletedAt: null }, select: { id: true } });
    const req: AccessRequest = { now, tenantId, subjectPatientId: dto.subjectPatientId, actor: { userId: user.userId, tenantId: user.tenantId, roles: this.clinicalRoles(user), facilityId: dto.facilityId ?? null }, purpose: dto.purpose, resource: dto.resource, field: dto.field, action: dto.action, channel: dto.channel, visitRef: dto.visitRef, visitOpen: dto.visitOpen };
    let decision: Decision;
    if (!patient) decision = { allow: false, reason: "NO_GRANT" };
    else {
      const blocked = await this.sharingBlocked(tenantId, dto.subjectPatientId, now);
      decision = evaluateAccess(req, { accountState: "ACTIVE", sharingBlocked: blocked }, await this.loadGrants(tenantId, dto.subjectPatientId, user.userId, now));
      if (decision.allow && decision.consumeKey) {
        const key = decision.consumeKey;
        const c = await this.prisma.passportConsentGrant.updateMany({ where: { id: decision.grantId, tenantId, status: "ACTIVE", NOT: { usedKeys: { has: key } } }, data: { usedKeys: { push: key } } });
        if (c.count !== 1) decision = { allow: false, reason: "GRANT_CONSUMED" };
      }
    }
    // Tenant-scoped reference: an id that is not this tenant's patient is never stored as a subject reference (the deny decision is unchanged).
    await this.event(tenantId, "ACCESS", { subjectPatientId: patient ? dto.subjectPatientId : null, detail: patient ? undefined : { subjectUnresolved: true }, actorRef: user.userId, grantId: decision.allow ? decision.grantId : null, outcome: decision.allow ? "ALLOW" : "DENY", channel: dto.channel, resource: dto.resource, action: dto.action, reason: decision.allow ? "GRANT" : decision.reason });
    return decision;
  }
  /** For channels that must fail closed: images, exports, queued jobs. Throws 403 with the reason code. */
  async enforce(tenantId: string, user: JwtUser, dto: EvaluateDto, now = new Date()): Promise<{ grantId: string }> {
    const d = await this.evaluate(tenantId, user, dto, now);
    if (!d.allow) throw new ForbiddenException(d.reason);
    return { grantId: d.grantId };
  }
  /** A background job holds no standing permission: it re-evaluates as the user that queued it, at run time. */
  async enforceForJob(tenantId: string, queuedByUserId: string, dto: EvaluateDto, now = new Date()): Promise<{ grantId: string }> {
    const u = await this.prisma.user.findFirst({ where: { id: queuedByUserId, tenantId }, select: { id: true, role: true, additionalRoles: true, email: true } });
    if (!u) throw new ForbiddenException("NO_GRANT");
    return this.enforce(tenantId, { userId: u.id, tenantId, email: u.email, role: u.role, additionalRoles: u.additionalRoles } as JwtUser, { ...dto, channel: "JOB" }, now);
  }

  // ---- revocation ----------------------------------------------------------------------------------------------------------------------------------
  private async revokeSurfaces(tenantId: string, subjectPatientId: string, scope: { grantIds?: string[]; granteeUserId?: string }, actorRef: string, reason: string): Promise<{ challenges: number; exports: number }> {
    const ch = await this.prisma.passportShareChallenge.updateMany({ where: { tenantId, subjectPatientId, status: "ACTIVE", ...(scope.granteeUserId ? { recipientUserId: scope.granteeUserId } : {}) }, data: { status: "REVOKED" } });
    const ex = await this.prisma.passportExportJob.updateMany({ where: { tenantId, subjectPatientId, status: { in: ["QUEUED", "READY"] }, ...(scope.granteeUserId ? { recipientUserId: scope.granteeUserId } : {}) }, data: { status: "CANCELLED", bundle: null, failureReason: "CONSENT_WITHDRAWN" } });
    const epoch = await this.family.bumpEpoch(tenantId, subjectPatientId);
    await this.event(tenantId, "REVOCATION_ORDER", { subjectPatientId, actorRef, reason, detail: { surfaces: [...SURFACES], grantIds: scope.grantIds ?? "ALL", epoch, challengesClosed: ch.count, exportsCancelled: ex.count } });
    return { challenges: ch.count, exports: ex.count };
  }
  async revokeGrant(tenantId: string, user: JwtUser, actor: PatientActor, grantId: string, reason = "withdrawn by patient", now = new Date()) {
    this.family.assertRole(user, FRONT_DESK);
    const g = await this.prisma.passportConsentGrant.findFirst({ where: { id: grantId, tenantId } });
    if (!g) throw new NotFoundException("Grant not found");
    await this.family.requireAuthority(tenantId, actor, g.subjectPatientId, "SHARE_RECORD", now);
    if (g.status !== "REVOKED") {
      await this.prisma.passportConsentGrant.update({ where: { id: grantId }, data: { status: "REVOKED", revokedAt: now, revokedBy: actor.accountRef, revokeReason: reason } });
      await this.event(tenantId, "REVOKE", { subjectPatientId: g.subjectPatientId, actorRef: actor.accountRef, grantId, reason, detail: { assistedBy: user.userId, limits: RETAINED_COPY_LIMITS } });
    }
    const closed = await this.revokeSurfaces(tenantId, g.subjectPatientId, { grantIds: [grantId], granteeUserId: g.granteeUserId }, actor.accountRef, reason);
    return { revoked: true, ...closed, surfaces: [...SURFACES], limits: RETAINED_COPY_LIMITS };
  }
  /** Withdraws every active grant for the person at once. */
  async withdrawAll(tenantId: string, user: JwtUser, actor: PatientActor, subjectPatientId: string, now = new Date()) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, subjectPatientId, "SHARE_RECORD", now);
    const r = await this.prisma.passportConsentGrant.updateMany({ where: { tenantId, subjectPatientId, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: now, revokedBy: actor.accountRef, revokeReason: "withdraw all" } });
    await this.event(tenantId, "REVOKE", { subjectPatientId, actorRef: actor.accountRef, reason: "withdraw all", detail: { count: r.count, assistedBy: user.userId } });
    const closed = await this.revokeSurfaces(tenantId, subjectPatientId, {}, actor.accountRef, "withdraw all");
    return { revoked: r.count, ...closed, surfaces: [...SURFACES], limits: RETAINED_COPY_LIMITS };
  }
  /**
   * Applies ps-02 revocation orders (unlink, freeze, dispute, recovery) that have not been applied yet: every grant the account made for that person, every
   * delegation it held, its challenges and export jobs are closed. Idempotent: an order is applied once (marked by APPLIED_IDENTITY_ORDER).
   */
  async applyIdentityRevocationOrders(tenantId: string, now = new Date()) {
    const orders = await this.prisma.passportClaimEvent.findMany({ where: { tenantId, kind: "REVOCATION_ORDER" }, orderBy: { createdAt: "asc" }, take: 200 });
    let applied = 0;
    for (const o of orders) {
      const done = await this.prisma.passportConsentEvent.count({ where: { tenantId, kind: "APPLIED_IDENTITY_ORDER", reason: o.id } });
      if (done) continue;
      const claim = await this.prisma.passportClaim.findFirst({ where: { id: o.claimId, tenantId } });
      if (claim?.patientId) {
        await this.prisma.passportConsentGrant.updateMany({ where: { tenantId, subjectPatientId: claim.patientId, grantedByAccountRef: claim.claimantRef, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: now, revokedBy: "identity-order", revokeReason: "identity link ended" } });
        const ds = await this.prisma.passportDelegation.findMany({ where: { tenantId, subjectPatientId: claim.patientId, holderAccountRef: claim.claimantRef, status: "ACTIVE" } });
        for (const d of ds) await this.prisma.passportDelegation.update({ where: { id: d.id }, data: { status: "REVOKED", statusReason: "identity link ended" } });
        await this.prisma.passportContextSession.updateMany({ where: { tenantId, accountRef: claim.claimantRef, endedAt: null }, data: { activeSubjectPatientId: null } });
        await this.prisma.passportShareChallenge.updateMany({ where: { tenantId, grantorAccountRef: claim.claimantRef, status: "ACTIVE" }, data: { status: "REVOKED" } });
        await this.revokeSurfaces(tenantId, claim.patientId, {}, "identity-order", "identity link ended");
      }
      await this.event(tenantId, "APPLIED_IDENTITY_ORDER", { reason: o.id, subjectPatientId: claim?.patientId ?? null, detail: { claimId: o.claimId } });
      applied++;
    }
    return { applied };
  }

  // ---- history and receipts ------------------------------------------------------------------------------------------------------------------------
  async accessHistory(tenantId: string, user: JwtUser, actor: PatientActor, subjectPatientId: string, limit = 100) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, subjectPatientId, "SHARE_RECORD");
    return this.prisma.passportConsentEvent.findMany({ where: { tenantId, subjectPatientId, kind: { in: ["ACCESS", "REQUEST", "DENY", "REVOKE", "REVOCATION_ORDER", "CHALLENGE_ISSUED", "CHALLENGE_REDEEMED", "EXPORT_DOWNLOADED"] } }, orderBy: { createdAt: "desc" }, take: Math.min(limit, 500), select: { id: true, kind: true, outcome: true, channel: true, resource: true, action: true, reason: true, actorRef: true, grantId: true, createdAt: true } });
  }
  async receipts(tenantId: string, user: JwtUser, actor: PatientActor, subjectPatientId: string) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, subjectPatientId, "SHARE_RECORD");
    const evs = await this.prisma.passportConsentEvent.findMany({ where: { tenantId, subjectPatientId, kind: "RECEIPT" }, orderBy: { createdAt: "desc" }, take: 100 });
    const grants = await this.prisma.passportConsentGrant.findMany({ where: { tenantId, subjectPatientId }, select: { id: true, status: true, revokedAt: true } });
    return evs.map((e) => ({ ...(e.detail as object), status: grants.find((g) => g.id === e.grantId)?.status ?? "UNKNOWN", revokedAt: grants.find((g) => g.id === e.grantId)?.revokedAt ?? null }));
  }
  async listGrants(tenantId: string, user: JwtUser, actor: PatientActor, subjectPatientId: string) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, subjectPatientId, "SHARE_RECORD");
    return this.prisma.passportConsentGrant.findMany({ where: { tenantId, subjectPatientId }, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, granteeUserId: true, granteeRole: true, purpose: true, items: true, duration: true, status: true, expiresAt: true, createdAt: true, revokedAt: true } });
  }
  /** Consumers that cache a decision must key it on this epoch and drop it when the epoch changes. */
  async epoch(tenantId: string, patientId: string): Promise<{ epoch: number }> { return { epoch: await this.family.epochOf(tenantId, patientId) }; }

  // ---- QR challenges ---------------------------------------------------------------------------------------------------------------------------------
  /**
   * The patient prepares a share and shows a QR. The QR holds only a random secret. Redeeming it as the named recipient, from the issuing session that is still
   * live, creates the grant. The secret is returned here once and cannot be read back.
   */
  async issueChallenge(tenantId: string, user: JwtUser, actor: PatientActor, dto: { subjectPatientId: string; recipientUserId: string; purpose: Purpose; items: GrantItem[]; duration: Duration; visitRef?: string; visitEndsAt?: string; ttlSeconds?: number }, now = new Date()) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, dto.subjectPatientId, "SHARE_RECORD", now);
    await this.assertMayShare(tenantId, actor.accountRef, now);
    const problems = validateItems(dto.items, dto.purpose);
    if (problems.length) throw new BadRequestException(problems.join("; "));
    if (isOptionalPurpose(dto.purpose) && !reviewedMarkets().length) throw new ConflictException("MARKET_REVIEW_PENDING");
    const exp = resolveExpiry({ duration: dto.duration, purpose: dto.purpose, now, visitRef: dto.visitRef ?? null, visitEndsAt: dto.visitEndsAt ? new Date(dto.visitEndsAt) : null, ongoingAllowed: false });
    if (!exp.ok) throw new BadRequestException(exp.reason);
    const recipient = await this.prisma.user.findFirst({ where: { id: dto.recipientUserId, tenantId }, select: { id: true, role: true, additionalRoles: true } });
    if (!recipient) throw new NotFoundException("Recipient not found");
    const roles = [String(recipient.role), ...(recipient.additionalRoles ?? []).map(String)];
    if (!dto.items.every((it) => roles.some((r) => ROLE_CEILING[parseResource(it.resource)!.kind].includes(r)))) throw new ForbiddenException("ROLE_CEILING: the recipient role can never be granted this data");
    const session = await this.family.currentContext(tenantId, actor);
    if (!session || session.endedAt) throw new ConflictException("NO_LIVE_SESSION");
    if ((await this.prisma.passportShareChallenge.count({ where: { tenantId, subjectPatientId: dto.subjectPatientId, createdAt: { gte: new Date(now.getTime() - 3_600_000) } } })) >= CHALLENGE_ISSUE_PER_HOUR) throw new HttpException("Too many share codes issued", HttpStatus.TOO_MANY_REQUESTS);
    const secret = newChallengeSecret();
    const id = newChallengeId();
    const ttl = clampTtlSeconds(dto.ttlSeconds);
    await this.prisma.passportShareChallenge.create({ data: { id, tenantId, subjectPatientId: dto.subjectPatientId, tokenHash: hashChallenge(secret, consentKey()), grantorAccountRef: actor.accountRef, sessionDigest: bindDigest(actor.sessionId, consentKey()), recipientUserId: dto.recipientUserId, purpose: dto.purpose, items: dto.items as never, duration: dto.duration, visitRef: dto.visitRef ?? null, visitEndsAt: dto.visitEndsAt ? new Date(dto.visitEndsAt) : null, subjectVersion: await this.family.epochOf(tenantId, dto.subjectPatientId), expiresAt: new Date(now.getTime() + ttl * 1000), status: "ACTIVE" } });
    await this.event(tenantId, "CHALLENGE_ISSUED", { subjectPatientId: dto.subjectPatientId, actorRef: actor.accountRef, detail: { challengeId: id, ttlSeconds: ttl, recipientUserId: dto.recipientUserId } });
    return { challengeId: id, secret, expiresAt: new Date(now.getTime() + ttl * 1000), note: "Shown once. Only a hash is kept." };
  }

  /** Every failure is the same neutral answer. Failures are counted per recipient and then locked out. The secret never reaches a log, an event or an error. */
  async redeemChallenge(tenantId: string, user: JwtUser, secret: string, now = new Date()) {
    const since = new Date(now.getTime() - CHALLENGE_FAIL_WINDOW_SECONDS * 1000);
    const fails = await this.prisma.passportConsentEvent.count({ where: { tenantId, actorRef: user.userId, kind: "CHALLENGE_FAILED", createdAt: { gte: since } } });
    if (tooManyFailures(fails)) throw new HttpException("Too many attempts", HttpStatus.TOO_MANY_REQUESTS);
    const fail = async (reason: string, subject: string | null): Promise<never> => {
      await this.event(tenantId, "CHALLENGE_FAILED", { actorRef: user.userId, subjectPatientId: subject, reason });
      throw new BadRequestException("Code not accepted");
    };
    if (!looksLikeChallenge(secret)) return fail("MALFORMED", null);
    const hash = hashChallenge(secret, consentKey());
    const row = await this.prisma.passportShareChallenge.findUnique({ where: { tokenHash: hash } });
    if (!row || row.tenantId !== tenantId) return fail("UNKNOWN", null);
    const sessions = await this.prisma.passportContextSession.findMany({ where: { tenantId, accountRef: row.grantorAccountRef, endedAt: null }, select: { sessionId: true } });
    const sessionLive = sessions.some((x) => bindDigest(x.sessionId, consentKey()) === row.sessionDigest);
    const chk = checkRedeem({ status: row.status as never, expiresAt: row.expiresAt, recipientUserId: row.recipientUserId, sessionDigest: row.sessionDigest, subjectVersion: row.subjectVersion }, { now, userId: user.userId, sessionDigest: row.sessionDigest, currentVersion: await this.family.epochOf(tenantId, row.subjectPatientId) });
    if (!chk.ok) return fail(chk.reason === "NOT_ACTIVE" && row.status === "REDEEMED" ? "REPLAY" : chk.reason, row.subjectPatientId);
    if (!sessionLive) return fail("ISSUER_SESSION_ENDED", row.subjectPatientId);
    if (await this.sharingBlocked(tenantId, row.subjectPatientId, now)) return fail("SHARING_PAUSED", row.subjectPatientId);
    const exp = resolveExpiry({ duration: row.duration as Duration, purpose: row.purpose as Purpose, now, visitRef: row.visitRef, visitEndsAt: row.visitEndsAt, ongoingAllowed: false });
    if (!exp.ok) return fail(exp.reason, row.subjectPatientId);
    const roles = this.clinicalRoles(user);
    const items = row.items as unknown as GrantItem[];
    const granteeRole = roles.find((r) => items.every((it) => ROLE_CEILING[parseResource(it.resource)!.kind].includes(r)));
    if (!granteeRole) return fail("ROLE_CEILING", row.subjectPatientId);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.passportShareChallenge.updateMany({ where: { id: row.id, tokenHash: hash, status: "ACTIVE", redeemedAt: null, expiresAt: { gt: now }, subjectVersion: row.subjectVersion }, data: { status: "REDEEMED", redeemedAt: now } });
        if (claimed.count !== 1) throw new ConflictException("LOST_RACE");
        const content = { s: row.subjectPatientId, u: user.userId, r: granteeRole, p: row.purpose, i: items, d: row.duration, x: exp.expiresAt.toISOString(), at: now.toISOString() };
        const receiptHash = createHash("sha256").update(canon(content)).digest("hex");
        const grant = await tx.passportConsentGrant.create({ data: { tenantId, subjectPatientId: row.subjectPatientId, requestId: null, granteeUserId: user.userId, granteeRole, facilityId: null, purpose: row.purpose, legalBasis: "EXPLICIT_PATIENT_CONSENT_QR", items: row.items as never, duration: row.duration, visitRef: row.visitRef, expiresAt: exp.expiresAt, usedKeys: [], status: "ACTIVE", grantedByAccountRef: row.grantorAccountRef, assistedBy: null, receiptHash } });
        await tx.passportShareChallenge.update({ where: { id: row.id }, data: { grantId: grant.id } });
        await tx.passportConsentEvent.create({ data: { tenantId, subjectPatientId: row.subjectPatientId, kind: "CHALLENGE_REDEEMED", actorRef: user.userId, grantId: grant.id, detail: { challengeId: row.id } } });
        await tx.passportConsentEvent.create({ data: { tenantId, subjectPatientId: row.subjectPatientId, kind: "RECEIPT", actorRef: row.grantorAccountRef, grantId: grant.id, detail: { receiptId: grant.id, receiptHash, grantee: user.userId, purpose: row.purpose, items, duration: row.duration, expiresAt: exp.expiresAt.toISOString(), issuedAt: now.toISOString(), limits: RETAINED_COPY_LIMITS } as never } });
        return { grantId: grant.id, subjectPatientId: row.subjectPatientId, purpose: row.purpose, expiresAt: exp.expiresAt };
      });
    } catch (e) {
      if (e instanceof ConflictException) return fail("REPLAY", row.subjectPatientId);
      throw e;
    }
  }
}
