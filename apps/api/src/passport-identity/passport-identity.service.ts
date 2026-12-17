import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { createHmac, randomUUID } from "node:crypto";
import { Prisma, UserRole } from "@prisma/client";
import { ClaimEngine, IdentifierRegistry, IdentityError, RecoveryService, isKupid, type ClaimInput, type ClaimStatus, type IdentityAssuranceLevel, type RecoveryCase, type RecoveryCaseKind } from "@kiorly/patient-identity";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { CLAIM_MAX_ATTEMPTS, CLAIM_WINDOW_SECONDS, PASSPORT_MARKET } from "./passport-identity.constants";
import type { AccountRefDto, OpenRecoveryCaseDto, SubmitClaimDto, VerifyRecoveryDto } from "./passport-identity.dto";

const FRONT_DESK: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
const REVIEWERS: UserRole[] = [UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER];
const ACTIVE = ["CONFIRMABLE", "UNDER_REVIEW", "LINKED", "FROZEN", "DISPUTED", "UNLINKED"];

const blindKey = (): string => process.env.PASSPORT_IDENTITY_BLIND_KEY ?? process.env.JWT_SECRET ?? "dev-only-passport-identity-key-0123456789";
const contactHash = (v: string): string => createHmac("sha256", blindKey()).update(`contact|${v.trim().toLowerCase()}`).digest("hex");
const isoDay = (d: Date | null): string | undefined => (d ? d.toISOString().slice(0, 10) : undefined);
const ageYears = (d: Date | null, now: Date): number | null => (d ? Math.floor((now.getTime() - d.getTime()) / (365.25 * 86_400_000)) : null);

type Hydrated = { eng: ClaimEngine; ids: IdentifierRegistry; patientByRef: Map<string, string>; refByPatient: Map<string, string>; snapshot: Map<string, string> };

/**
 * PASSPORT_SCALE_01 (ps-02). Tenant scoped, behind clinic.passport_identity_v1 (launch-locked, OFF). The decision rules are the pure @kiorly/patient-identity
 * engine: this service only loads the candidate local records and the open claims from Postgres, runs the engine and stores the outcome. Raw factors
 * (national id, phone, birth date) are used once in memory and never stored in a claim. Nothing is sent: notification intents and revocation orders are
 * recorded as events for a later, separately approved delivery worker.
 */
@Injectable()
export class PassportIdentityService {
  constructor(private readonly prisma: PrismaService) {}

  private assertRole(user: JwtUser, roles: UserRole[]): void {
    if (!user.isTenantOwner && !hasAnyRole(user, roles)) throw new ForbiddenException("Not allowed");
  }
  private fail(e: unknown): never {
    if (e instanceof IdentityError) throw new ConflictException(e.code);
    throw e;
  }

  // ---- hydration ------------------------------------------------------------------------------------------------------------------------------
  private async hydrate(tenantId: string, claimRows: { id: string; claimantRef: string; claimantAssurance: string; method: string; status: string; reviewReason: string | null; linkRef: string | null; patientId: string | null }[], patientIds: string[], now: Date): Promise<Hydrated> {
    let n = 0;
    const newId = (p: string): string => `${p}${(++n).toString(36)}`;
    const ids = new IdentifierRegistry(newId);
    const eng = new ClaimEngine(ids, { blindKey: blindKey(), newId, maxAttempts: 1_000_000, windowSeconds: CLAIM_WINDOW_SECONDS });
    const patients = patientIds.length ? await this.prisma.patient.findMany({ where: { tenantId, id: { in: patientIds }, deletedAt: null }, select: { id: true, mrn: true, nationalId: true, phone: true, dob: true, firstNameEn: true, lastNameEn: true } }) : [];
    eng.importHistoricalRecords(PASSPORT_MARKET, tenantId, patients.map((p) => ({
      sourceRowId: p.id, localNumber: p.mrn, nationalId: p.nationalId ?? undefined, mobile: p.phone, dob: isoDay(p.dob),
      displayName: `${p.firstNameEn} ${p.lastNameEn}`, sensitive: (ageYears(p.dob, now) ?? 99) < 18,
    })));
    const patientByRef = new Map<string, string>();
    const refByPatient = new Map<string, string>();
    for (const p of patients) {
      const m = ids.findLocalRecord(PASSPORT_MARKET, tenantId, p.mrn);
      if (m) { patientByRef.set(m.mappingRef, p.id); refByPatient.set(p.id, m.mappingRef); }
    }
    const snapshot = new Map<string, string>();
    for (const r of claimRows) {
      const mappingRef = r.patientId ? refByPatient.get(r.patientId) ?? null : null;
      const input: ClaimInput = { claimId: r.id, claimantPersonRef: r.claimantRef, claimantAssurance: r.claimantAssurance as IdentityAssuranceLevel, method: r.method as ClaimInput["method"], market: PASSPORT_MARKET, orgRef: tenantId, possessionVerified: true, presented: {}, now };
      eng.claims.set(r.id, { claimId: r.id, input, status: r.status as ClaimStatus, recordMappingRef: mappingRef, ...(r.reviewReason ? { reviewReason: r.reviewReason as never } : {}), ...(r.linkRef && mappingRef ? { linkRef: mappingRef } : {}), history: [] });
      if (mappingRef && ["LINKED", "FROZEN", "DISPUTED"].includes(r.status)) ids.linkLocalRecord(mappingRef, r.claimantRef, 0.95, now);
      snapshot.set(r.id, this.fingerprint(r.status, r.reviewReason, r.linkRef));
    }
    return { eng, ids, patientByRef, refByPatient, snapshot };
  }
  private fingerprint(status: string, reason: string | null | undefined, link: string | null | undefined): string {
    return `${status}|${reason ?? ""}|${link ? "L" : ""}`;
  }

  /** Writes every claim whose state changed (including rivals pushed to review), plus notification intents and revocation orders as events. */
  private async persist(tenantId: string, h: Hydrated, claimantByClaim: Map<string, string>, actorRef: string, extra: { claimId: string; kind: string; detail?: Prisma.InputJsonValue }[] = [], idempotencyKey?: string): Promise<void> {
    const ops: Prisma.PrismaPromise<unknown>[] = [];
    for (const row of h.eng.claims.values()) {
      const mapping = row.recordMappingRef;
      const patientId = mapping ? h.patientByRef.get(mapping) ?? null : null;
      const fp = this.fingerprint(row.status, row.reviewReason, row.linkRef);
      const before = h.snapshot.get(row.claimId);
      if (before === fp) continue;
      const data = { status: row.status, reviewReason: row.reviewReason ?? null, linkRef: row.linkRef ? `link_${row.claimId}` : null, patientId, reviewVoters: [] as string[] };
      if (before === undefined) {
        ops.push(this.prisma.passportClaim.create({ data: { id: row.claimId, tenantId, claimantRef: row.input.claimantPersonRef, method: row.input.method, claimantAssurance: row.input.claimantAssurance, ...(idempotencyKey ? { idempotencyKey } : {}), ...data } }));
      } else ops.push(this.prisma.passportClaim.update({ where: { id: row.claimId }, data }));
      ops.push(this.prisma.passportClaimEvent.create({ data: { tenantId, claimId: row.claimId, kind: "STATUS", actorRef, detail: { status: row.status, reason: row.reviewReason ?? null, note: row.history[row.history.length - 1]?.note ?? null } } }));
    }
    for (const n of h.eng.notifications) {
      const claimId = [...claimantByClaim.entries()].find(([, who]) => who === n.toPersonRef)?.[0] ?? [...h.eng.claims.values()].find((c) => c.input.claimantPersonRef === n.toPersonRef)?.claimId;
      if (claimId) ops.push(this.prisma.passportClaimEvent.create({ data: { tenantId, claimId, kind: "NOTIFY_INTENT", actorRef, detail: { template: n.template, channel: n.channel, containsPhi: false } } }));
    }
    for (const o of h.eng.revocations) {
      const claimId = [...h.eng.claims.values()].find((c) => c.linkRef === o.linkRef && c.input.claimantPersonRef === o.personRef)?.claimId;
      if (claimId) ops.push(this.prisma.passportClaimEvent.create({ data: { tenantId, claimId, kind: "REVOCATION_ORDER", actorRef, detail: { surfaces: [...o.surfaces], reason: o.reason } } }));
    }
    for (const e of extra) ops.push(this.prisma.passportClaimEvent.create({ data: { tenantId, claimId: e.claimId, kind: e.kind, actorRef, detail: e.detail ?? {} } }));
    if (ops.length) await this.prisma.$transaction(ops);
  }

  // ---- claims ---------------------------------------------------------------------------------------------------------------------------------
  /** Always answers the same neutral body, whatever the outcome, so nothing about a record leaks before authorization. */
  async submitClaim(tenantId: string, user: JwtUser, dto: SubmitClaimDto, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    if (!isKupid(dto.claimantRef)) throw new BadRequestException("claimantRef must be an opaque person reference");
    const key = dto.idempotencyKey;
    if (key) {
      const prior = await this.prisma.passportClaim.findFirst({ where: { tenantId, idempotencyKey: key }, select: { id: true, claimantRef: true } });
      if (prior) {
        if (prior.claimantRef !== dto.claimantRef) throw new ConflictException("IDEMPOTENCY_KEY_REUSED");
        return { received: true as const, claimId: prior.id, message: "CLAIM_RECEIVED" as const };
      }
    }
    const claimId = `clm_${randomUUID().replace(/-/g, "")}`;
    const neutral = { received: true as const, claimId, message: "CLAIM_RECEIVED" as const };
    const since = new Date(now.getTime() - CLAIM_WINDOW_SECONDS * 1000);
    const recent = await this.prisma.passportClaim.count({ where: { tenantId, claimantRef: dto.claimantRef, createdAt: { gte: since } } });
    if (recent >= CLAIM_MAX_ATTEMPTS) {
      try {
        await this.prisma.$transaction([
          this.prisma.passportClaim.create({ data: { id: claimId, tenantId, claimantRef: dto.claimantRef, method: dto.method, claimantAssurance: dto.claimantAssurance, status: "THROTTLED", reviewVoters: [], ...(key ? { idempotencyKey: key } : {}) } }),
          this.prisma.passportClaimEvent.create({ data: { tenantId, claimId, kind: "STATUS", actorRef: user.userId, detail: { status: "THROTTLED", note: "rate_limit" } } }),
        ]);
      } catch (e) { return this.raceWinner(tenantId, key, e, neutral); }
      return neutral;
    }
    const p = dto.presented;
    const or: Prisma.PatientWhereInput[] = [];
    if (p.nationalId) or.push({ nationalId: p.nationalId });
    if (p.mobile) or.push({ phone: p.mobile });
    if (p.localNumber) or.push({ mrn: p.localNumber });
    const candidates = or.length ? await this.prisma.patient.findMany({ where: { tenantId, deletedAt: null, OR: or }, select: { id: true, mrn: true, nationalId: true, phone: true, dob: true }, take: 25 }) : [];
    const candidatesById = new Map(candidates.map((c) => [c.id, c]));
    const patientIds = candidates.map((c) => c.id);
    const open = patientIds.length ? await this.prisma.passportClaim.findMany({ where: { tenantId, patientId: { in: patientIds }, status: { in: ACTIVE } } }) : [];
    const h = await this.hydrate(tenantId, open, patientIds, now);
    try {
      h.eng.submitClaim({ claimId, claimantPersonRef: dto.claimantRef, claimantAssurance: dto.claimantAssurance, method: dto.method, market: PASSPORT_MARKET, orgRef: tenantId, possessionVerified: dto.possessionVerified, documentVerified: dto.documentVerified, presented: { localNumber: p.localNumber, nationalId: p.nationalId, mobile: p.mobile, dob: p.dob }, now });
    } catch (e) { this.fail(e); }
    // F-01: a national id alone must never reveal masked details. A confirmable claim needs a second independent factor that matches the record.
    const row = h.eng.claims.get(claimId);
    if (row?.status === "CONFIRMABLE" && row.recordMappingRef) {
      const pid = h.patientByRef.get(row.recordMappingRef);
      const rec = candidatesById.get(pid ?? "");
      if (!rec || this.matchingFactors(p, rec) < 2) {
        row.status = "UNDER_REVIEW";
        row.reviewReason = "WEAK_MATCH";
        row.history.push({ at: now.toISOString(), status: "UNDER_REVIEW", note: "single_factor" });
      }
    }
    try { await this.persist(tenantId, h, new Map(), user.userId, [], key); } catch (e) { return this.raceWinner(tenantId, key, e, neutral); }
    return neutral;
  }

  /** Independent factors the claimant presented that equal the stored record (possession of an invite never counts). */
  private matchingFactors(p: SubmitClaimDto["presented"], rec: { mrn: string; nationalId: string | null; phone: string; dob: Date | null }): number {
    return Number(!!p.nationalId && p.nationalId === rec.nationalId) + Number(!!p.mobile && p.mobile === rec.phone) + Number(!!p.dob && p.dob === isoDay(rec.dob)) + Number(!!p.localNumber && p.localNumber === rec.mrn);
  }

  /** Two concurrent retries with the same key: the unique index let one win; answer with the winner's claim. */
  private async raceWinner(tenantId: string, key: string | undefined, e: unknown, neutral: { received: true; claimId: string; message: "CLAIM_RECEIVED" }) {
    if (!key || !(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== "P2002") throw e;
    const prior = await this.prisma.passportClaim.findFirst({ where: { tenantId, idempotencyKey: key }, select: { id: true } });
    if (!prior) throw e;
    return { ...neutral, claimId: prior.id };
  }

  private async load(tenantId: string, claimId: string) {
    const row = await this.prisma.passportClaim.findFirst({ where: { id: claimId, tenantId } });
    if (!row) throw new NotFoundException("Claim not found");
    const h = await this.hydrate(tenantId, [row], row.patientId ? [row.patientId] : [], new Date());
    // rivals on the same record matter for review and restore decisions
    return { row, h };
  }

  /** Masked, minimal confirmation. Only for the claimant, only while the claim is confirmable. Otherwise the same 404 as a missing claim. */
  async getConfirmation(tenantId: string, user: JwtUser, claimId: string, claimantRef: string) {
    this.assertRole(user, FRONT_DESK);
    const { h } = await this.load(tenantId, claimId).catch(() => ({ h: null, row: null }));
    const c = h?.eng.getConfirmation(claimId, claimantRef) ?? null;
    if (!c) throw new NotFoundException("Claim not found");
    return { claimId: c.claimId, maskedName: c.maskedName, maskedPhone: c.maskedPhone };
  }

  async confirmClaim(tenantId: string, user: JwtUser, claimId: string, claimantRef: string, affirmative: boolean, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const { h } = await this.load(tenantId, claimId);
    const out = h.eng.confirmLink(claimId, claimantRef, affirmative, now);
    await this.persist(tenantId, h, new Map(), user.userId);
    return { linked: out.linked, status: h.eng.claims.get(claimId)!.status };
  }

  /** Two distinct reviewers: the first vote is recorded, the second (a different user) decides. Competing claims are never approved here. */
  async reviewClaim(tenantId: string, user: JwtUser, claimId: string, approve: boolean, now = new Date()) {
    this.assertRole(user, REVIEWERS);
    const { row, h } = await this.load(tenantId, claimId);
    if (row.status !== "UNDER_REVIEW") throw new ConflictException("NOT_UNDER_REVIEW");
    return this.twoPerson(tenantId, user, row, h, (a, b) => h.eng.resolveReview(claimId, a, b, approve, now), `REVIEW_${approve ? "APPROVE" : "REJECT"}`);
  }

  async restoreClaim(tenantId: string, user: JwtUser, claimId: string, now = new Date()) {
    this.assertRole(user, REVIEWERS);
    const { row, h } = await this.load(tenantId, claimId);
    if (!["FROZEN", "DISPUTED", "UNLINKED"].includes(row.status)) throw new ConflictException("NOT_RESTORABLE");
    return this.twoPerson(tenantId, user, row, h, (a, b) => h.eng.restore(claimId, a, b, now), "RESTORE");
  }

  private async twoPerson(tenantId: string, user: JwtUser, row: { id: string; reviewVoters: string[] }, h: Hydrated, decide: (maker: string, checker: string) => ClaimStatus, kind: string) {
    if (row.reviewVoters.includes(user.userId)) throw new ConflictException("TWO_DISTINCT_REVIEWERS_REQUIRED");
    if (row.reviewVoters.length === 0) {
      await this.prisma.$transaction([
        this.prisma.passportClaim.update({ where: { id: row.id }, data: { reviewVoters: [user.userId] } }),
        this.prisma.passportClaimEvent.create({ data: { tenantId, claimId: row.id, kind: `${kind}_VOTE`, actorRef: user.userId, detail: {} } }),
      ]);
      return { pending: true as const, status: h.eng.claims.get(row.id)!.status };
    }
    try { decide(row.reviewVoters[0]!, user.userId); } catch (e) { this.fail(e); }
    await this.persist(tenantId, h, new Map(), user.userId, [{ claimId: row.id, kind: `${kind}_DECIDED`, detail: { makerRef: row.reviewVoters[0]! } }]);
    return { pending: false as const, status: h.eng.claims.get(row.id)!.status };
  }

  /** Dispute, freeze and unlink drop every downstream surface (the order is recorded as an event) and queue a safe-channel notice. */
  async restrictClaim(tenantId: string, user: JwtUser, claimId: string, action: "dispute" | "freeze" | "unlink", now = new Date()) {
    this.assertRole(user, REVIEWERS);
    const { h } = await this.load(tenantId, claimId);
    let order;
    try { order = h.eng[action](claimId, now); } catch (e) { this.fail(e); }
    await this.persist(tenantId, h, new Map(), user.userId);
    return { status: h.eng.claims.get(claimId)!.status, revoked: order.surfaces };
  }

  async claimHistory(tenantId: string, user: JwtUser, claimId: string) {
    this.assertRole(user, REVIEWERS);
    const c = await this.prisma.passportClaim.findFirst({ where: { id: claimId, tenantId } });
    if (!c) throw new NotFoundException("Claim not found");
    const events = await this.prisma.passportClaimEvent.findMany({ where: { tenantId, claimId }, orderBy: { createdAt: "asc" }, select: { kind: true, detail: true, createdAt: true } });
    return { claimId, status: c.status, reviewReason: c.reviewReason, events };
  }

  // ---- recovery -------------------------------------------------------------------------------------------------------------------------------
  private async recovery(tenantId: string, accountRef: string, caseId?: string): Promise<{ svc: RecoveryService; sec: { frozen: boolean; coolingUntil: Date | null } }> {
    const svc = new RecoveryService();
    const sec = await this.prisma.passportAccountSecurity.findUnique({ where: { tenantId_accountRef: { tenantId, accountRef } } });
    const s = svc.state(accountRef);
    if (sec?.frozen) { s.frozen = true; if (sec.frozenAt) s.frozenAt = sec.frozenAt.toISOString(); }
    if (sec?.coolingUntil) s.coolingUntil = sec.coolingUntil.toISOString();
    if (caseId) {
      const c = await this.prisma.passportRecoveryCase.findFirst({ where: { id: caseId, tenantId, accountRef } });
      if (c) svc.cases.set(c.id, { caseId: c.id, accountRef, kind: c.kind as RecoveryCaseKind, status: c.status as RecoveryCase["status"], openedAt: c.openedAt.toISOString(), restricted: c.restricted, notes: [...c.notes], ...(c.coolingEndsAt ? { coolingEndsAt: c.coolingEndsAt.toISOString() } : {}), ...(c.newContactBlind ? { newContactBlind: c.newContactBlind } : {}) });
    }
    return { svc, sec: { frozen: !!sec?.frozen, coolingUntil: sec?.coolingUntil ?? null } };
  }
  private async saveSecurity(tenantId: string, svc: RecoveryService, accountRef: string, extra: Prisma.PrismaPromise<unknown>[] = []) {
    const s = svc.state(accountRef);
    const data = { frozen: s.frozen, frozenAt: s.frozenAt ? new Date(s.frozenAt) : null, coolingUntil: s.coolingUntil ? new Date(s.coolingUntil) : null };
    await this.prisma.$transaction([this.prisma.passportAccountSecurity.upsert({ where: { tenantId_accountRef: { tenantId, accountRef } }, create: { tenantId, accountRef, ...data }, update: data }), ...extra]);
  }
  private caseWrite(tenantId: string, c: RecoveryCase, voters?: string[]) {
    const data = { status: c.status, notes: c.notes, coolingEndsAt: c.coolingEndsAt ? new Date(c.coolingEndsAt) : null, newContactBlind: c.newContactBlind ?? null, ...(voters ? { reviewVoters: voters } : {}) };
    return this.prisma.passportRecoveryCase.update({ where: { id: c.caseId }, data: { ...data, tenantId } });
  }

  async openCase(tenantId: string, user: JwtUser, dto: OpenRecoveryCaseDto, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const { svc } = await this.recovery(tenantId, dto.accountRef);
    const c = svc.openCase({ caseId: `rcv_${randomUUID().replace(/-/g, "")}`, accountRef: dto.accountRef, kind: dto.kind, now });
    await this.prisma.passportRecoveryCase.create({ data: { id: c.caseId, tenantId, accountRef: c.accountRef, kind: c.kind, status: c.status, restricted: c.restricted, notes: c.notes, reviewVoters: [], openedAt: now } });
    return { caseId: c.caseId, status: c.status, restricted: c.restricted };
  }

  async verifyCase(tenantId: string, user: JwtUser, caseId: string, dto: VerifyRecoveryDto, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const row = await this.prisma.passportRecoveryCase.findFirst({ where: { id: caseId, tenantId } });
    if (!row) throw new NotFoundException("Case not found");
    const { svc } = await this.recovery(tenantId, row.accountRef, caseId);
    let c: RecoveryCase;
    try { c = svc.completeVerification(caseId, dto.evidenceAssurance, dto.independentOfContact, dto.newContact ? contactHash(dto.newContact) : null, now); } catch (e) { this.fail(e); }
    await this.saveSecurity(tenantId, svc, row.accountRef, [this.caseWrite(tenantId, c)]);
    return { status: c.status, coolingEndsAt: c.coolingEndsAt ?? null, noticeToOldContact: svc.notices.some((n) => n.template === "CONTACT_CHANGE_STARTED" && n.includeOldContact) };
  }

  async finishCooling(tenantId: string, user: JwtUser, caseId: string, now = new Date()) {
    this.assertRole(user, REVIEWERS);
    const row = await this.prisma.passportRecoveryCase.findFirst({ where: { id: caseId, tenantId } });
    if (!row) throw new NotFoundException("Case not found");
    const { svc } = await this.recovery(tenantId, row.accountRef, caseId);
    let c: RecoveryCase;
    try { c = svc.finishCooling(caseId, now); } catch (e) { this.fail(e); }
    await this.saveSecurity(tenantId, svc, row.accountRef, [this.caseWrite(tenantId, c)]);
    return { status: c.status };
  }

  /** The owner stops a pending contact reset (from the old contact or a trusted device). Any staff role can record it. */
  async cancelCooling(tenantId: string, user: JwtUser, caseId: string, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const row = await this.prisma.passportRecoveryCase.findFirst({ where: { id: caseId, tenantId } });
    if (!row) throw new NotFoundException("Case not found");
    const { svc } = await this.recovery(tenantId, row.accountRef, caseId);
    let c: RecoveryCase;
    try { c = svc.cancelCooling(caseId, now); } catch (e) { this.fail(e); }
    await this.saveSecurity(tenantId, svc, row.accountRef, [this.caseWrite(tenantId, c)]);
    return { status: c.status };
  }

  /** Restricted cases (deceased request, contested representation, wrong linkage) need two distinct reviewers and never transfer access. */
  async resolveRestricted(tenantId: string, user: JwtUser, caseId: string, approve: boolean, now = new Date()) {
    this.assertRole(user, REVIEWERS);
    const row = await this.prisma.passportRecoveryCase.findFirst({ where: { id: caseId, tenantId } });
    if (!row) throw new NotFoundException("Case not found");
    if (row.status !== "ESCALATED") throw new ConflictException("NOT_ESCALATED");
    if (row.reviewVoters.includes(user.userId)) throw new ConflictException("TWO_DISTINCT_REVIEWERS_REQUIRED");
    if (row.reviewVoters.length === 0) {
      await this.prisma.passportRecoveryCase.update({ where: { id: caseId }, data: { reviewVoters: [user.userId] } });
      return { pending: true as const, status: row.status };
    }
    const { svc } = await this.recovery(tenantId, row.accountRef, caseId);
    let c: RecoveryCase;
    try { c = svc.resolveEscalated(caseId, row.reviewVoters[0]!, user.userId, approve, now); } catch (e) { this.fail(e); }
    await this.saveSecurity(tenantId, svc, row.accountRef, [this.caseWrite(tenantId, c, [])]);
    return { pending: false as const, status: c.status, notes: c.notes };
  }

  async freezeAccount(tenantId: string, user: JwtUser, dto: AccountRefDto, now = new Date()) {
    this.assertRole(user, REVIEWERS);
    const { svc } = await this.recovery(tenantId, dto.accountRef);
    const endedSessions = svc.freezeAccount(dto.accountRef, now);
    await this.saveSecurity(tenantId, svc, dto.accountRef);
    return { frozen: true, endedSessions: endedSessions.length };
  }

  async unfreezeAccount(tenantId: string, user: JwtUser, dto: AccountRefDto, now = new Date()) {
    this.assertRole(user, REVIEWERS);
    if (!dto.caseId) throw new BadRequestException("caseId is required");
    const { svc } = await this.recovery(tenantId, dto.accountRef, dto.caseId);
    try { svc.unfreezeAccount(dto.accountRef, dto.caseId, now); } catch (e) { this.fail(e); }
    await this.saveSecurity(tenantId, svc, dto.accountRef);
    return { frozen: false };
  }

  /** Guard for the share, grant and export paths (ps-04): refused while frozen or cooling. Local assisted care is never affected. */
  async assertMayShare(tenantId: string, accountRef: string, now = new Date()): Promise<void> {
    const { svc } = await this.recovery(tenantId, accountRef);
    try { svc.assertMayShare(accountRef, now); } catch (e) { this.fail(e); }
  }
}
