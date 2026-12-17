import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { isMinorForCountry } from "@kiorly/patient-identity";
import { PrismaService } from "../prisma/prisma.service";
import { bindDigest } from "./share-challenge.core";
import { checkContext, evaluateDelegation, FAMILY_ACTIONS, GUARDIAN_TYPES, isPayerOnly, validatePermissions, type DelegationRow, type DelegationStatus, type FamilyAction } from "./family.core";

export const consentKey = (): string => process.env.PASSPORT_CONSENT_KEY ?? process.env.JWT_SECRET ?? "dev-only-passport-consent-key-0123456789";
export const FRONT_DESK: UserRole[] = [UserRole.RECEPTIONIST, UserRole.CALL_CENTER, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER, UserRole.GROUP_ADMIN, UserRole.GROUP_SUPERVISOR];
export const REVIEWERS: UserRole[] = [UserRole.CLINIC_ADMIN, UserRole.GROUP_ADMIN, UserRole.BRANCH_MANAGER];
const RELATIONSHIPS = ["PARENT", "LEGAL_GUARDIAN", "CAREGIVER", "SPOUSE", "CHILD", "REPRESENTATIVE"];
const MAX_PROXY_DAYS = 90;
const MAX_ACTIVE_PER_SUBJECT = 10;

/** Who is acting. There is no patient session in this API yet: the account reference and session id are supplied by the staff-assisted or patient-app gateway, and every call is recorded with the staff user that made it. */
export interface PatientActor { accountRef: string; sessionId: string }
export type Authority = { allow: true; via: "SELF" | "DELEGATION"; payerOnly: boolean; delegationId: string | null } | { allow: false; reason: string };

const toRow = (d: { id: string; tenantId: string; holderAccountRef: string; subjectPatientId: string; relationship: string; temporary: boolean; permissions: string[]; viewScopes: string[]; authorityVerifiedAt: Date | null; status: string; validFrom: Date; expiresAt: Date | null; reverifiedAt: Date | null }): DelegationRow => ({ ...d, status: d.status as DelegationStatus });

/**
 * P17. Each person is a separate Patient record; this service only decides who may act for whom. Every call re-reads the delegation, so an expired
 * proxy, a dispute, a revocation or a guardian change takes effect on the next request in every open session and tab.
 */
@Injectable()
export class PassportFamilyService {
  constructor(private readonly prisma: PrismaService) {}

  assertRole(user: JwtUser, roles: UserRole[]): void {
    if (!user.isTenantOwner && !hasAnyRole(user, roles)) throw new ForbiddenException("Not allowed");
  }
  private async event(tenantId: string, kind: string, actorRef: string | null, subjectPatientId: string | null, detail: Record<string, unknown>, reason?: string): Promise<void> {
    await this.prisma.passportConsentEvent.create({ data: { tenantId, kind, actorRef, subjectPatientId, channel: "API", reason: reason ?? null, detail: detail as never } });
  }
  async bumpEpoch(tenantId: string, patientId: string): Promise<number> {
    const r = await this.prisma.passportConsentSubject.upsert({ where: { tenantId_patientId: { tenantId, patientId } }, create: { tenantId, patientId, epoch: 1 }, update: { epoch: { increment: 1 } } });
    return r.epoch;
  }
  async epochOf(tenantId: string, patientId: string): Promise<number> {
    return (await this.prisma.passportConsentSubject.findUnique({ where: { tenantId_patientId: { tenantId, patientId } } }))?.epoch ?? 0;
  }
  private async patient(tenantId: string, id: string) {
    const p = await this.prisma.patient.findFirst({ where: { id, tenantId, deletedAt: null }, select: { id: true, dob: true } });
    if (!p) throw new NotFoundException("Patient not found");
    return p;
  }

  // ---- delegations ----------------------------------------------------------------------------------------------------------------------------
  /** Asks for access to another person's record. It starts PENDING_VERIFICATION and grants nothing until a staff reviewer has seen the authority document. */
  async requestDelegation(tenantId: string, user: JwtUser, dto: { holderAccountRef: string; subjectPatientId: string; relationship: string; permissions: string[]; viewScopes?: string[]; temporary?: boolean; validDays?: number; validFrom?: string }, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    await this.patient(tenantId, dto.subjectPatientId);
    if (!RELATIONSHIPS.includes(dto.relationship)) throw new BadRequestException("Unknown relationship");
    const viewScopes = dto.viewScopes ?? [];
    const problems = validatePermissions(dto.permissions, viewScopes);
    if (problems.length) throw new BadRequestException(problems.join("; "));
    const temporary = dto.temporary === true;
    if (temporary && (!dto.validDays || dto.validDays < 1 || dto.validDays > MAX_PROXY_DAYS)) throw new BadRequestException(`A temporary proxy needs validDays between 1 and ${MAX_PROXY_DAYS}`);
    if (dto.holderAccountRef === dto.subjectPatientId) throw new BadRequestException("Not a delegation");
    const active = await this.prisma.passportDelegation.count({ where: { tenantId, subjectPatientId: dto.subjectPatientId, status: { in: ["ACTIVE", "PENDING_VERIFICATION"] } } });
    if (active >= MAX_ACTIVE_PER_SUBJECT) throw new ConflictException("Too many open delegations for this person");
    const validFrom = dto.validFrom ? new Date(dto.validFrom) : now;
    const row = await this.prisma.passportDelegation.create({ data: { tenantId, holderAccountRef: dto.holderAccountRef, subjectPatientId: dto.subjectPatientId, relationship: dto.relationship, temporary, permissions: dto.permissions, viewScopes, status: "PENDING_VERIFICATION", validFrom, expiresAt: temporary ? new Date(validFrom.getTime() + dto.validDays! * 86_400_000) : null, createdBy: user.userId } });
    await this.event(tenantId, "DELEGATION_REQUESTED", user.userId, dto.subjectPatientId, { delegationId: row.id, relationship: dto.relationship, permissions: dto.permissions });
    return row;
  }

  async verifyAuthority(tenantId: string, user: JwtUser, id: string, authorityKind: string, now = new Date()) {
    this.assertRole(user, REVIEWERS);
    if (!["BIRTH_CERTIFICATE", "COURT_ORDER", "NOTARIZED_POWER_OF_ATTORNEY", "SUBJECT_IN_PERSON", "MARRIAGE_CERTIFICATE", "CARER_DECLARATION"].includes(authorityKind)) throw new BadRequestException("Unknown authority document kind");
    const d = await this.prisma.passportDelegation.findFirst({ where: { id, tenantId } });
    if (!d) throw new NotFoundException("Delegation not found");
    if (d.status !== "PENDING_VERIFICATION") throw new ConflictException("Not awaiting verification");
    if (d.createdBy === user.userId) throw new ForbiddenException("The reviewer cannot be the person who recorded the request");
    const updated = await this.prisma.passportDelegation.update({ where: { id }, data: { status: "ACTIVE", authorityKind, authorityVerifiedBy: user.userId, authorityVerifiedAt: now } });
    await this.bumpEpoch(tenantId, d.subjectPatientId);
    await this.event(tenantId, "DELEGATION_VERIFIED", user.userId, d.subjectPatientId, { delegationId: id, authorityKind });
    return updated;
  }

  /** Closes a delegation and resets every client session of the holder that was acting for this person. */
  private async close(tenantId: string, d: { id: string; holderAccountRef: string; subjectPatientId: string }, status: "REVOKED" | "WITHDRAWN" | "SUSPENDED", actorRef: string, reason: string): Promise<void> {
    await this.prisma.passportDelegation.update({ where: { id: d.id }, data: { status, statusReason: reason } });
    await this.prisma.passportContextSession.updateMany({ where: { tenantId, accountRef: d.holderAccountRef, activeSubjectPatientId: d.subjectPatientId, endedAt: null }, data: { activeSubjectPatientId: null } });
    await this.bumpEpoch(tenantId, d.subjectPatientId);
    await this.event(tenantId, `DELEGATION_${status}`, actorRef, d.subjectPatientId, { delegationId: d.id, surfaces: ["SESSIONS", "SHARES", "DOWNLOADS", "CACHES", "EXPORTS", "BACKGROUND_JOBS"] }, reason);
    // work started by the holder for this person stops with the delegation
    await this.prisma.passportShareChallenge.updateMany({ where: { tenantId, subjectPatientId: d.subjectPatientId, grantorAccountRef: d.holderAccountRef, status: "ACTIVE" }, data: { status: "REVOKED" } });
    await this.prisma.passportExportJob.updateMany({ where: { tenantId, subjectPatientId: d.subjectPatientId, requestedByAccountRef: d.holderAccountRef, status: { in: ["QUEUED", "READY"] } }, data: { status: "CANCELLED", bundle: null, failureReason: "DELEGATION_ENDED" } });
  }
  async revokeDelegation(tenantId: string, user: JwtUser, id: string, reason: string) {
    this.assertRole(user, REVIEWERS);
    const d = await this.prisma.passportDelegation.findFirst({ where: { id, tenantId } });
    if (!d) throw new NotFoundException("Delegation not found");
    if (d.status === "REVOKED" || d.status === "WITHDRAWN") return d;
    await this.close(tenantId, d, "REVOKED", user.userId, reason || "revoked");
    return this.prisma.passportDelegation.findUniqueOrThrow({ where: { id } });
  }
  /** The holder gives the role up. Works without a reviewer. */
  async withdraw(tenantId: string, user: JwtUser, actor: PatientActor, id: string) {
    this.assertRole(user, FRONT_DESK);
    const d = await this.prisma.passportDelegation.findFirst({ where: { id, tenantId, holderAccountRef: actor.accountRef } });
    if (!d) throw new NotFoundException("Delegation not found");
    if (d.status !== "REVOKED" && d.status !== "WITHDRAWN") await this.close(tenantId, d, "WITHDRAWN", actor.accountRef, "withdrawn by holder");
    return this.prisma.passportDelegation.findUniqueOrThrow({ where: { id } });
  }

  /** Dispute: every guardian-type delegation on the person is suspended at once, so neither side acts until a reviewer decides. */
  async openDispute(tenantId: string, user: JwtUser, subjectPatientId: string, reason: string) {
    this.assertRole(user, FRONT_DESK);
    await this.patient(tenantId, subjectPatientId);
    const ds = await this.prisma.passportDelegation.findMany({ where: { tenantId, subjectPatientId, status: "ACTIVE", relationship: { in: [...GUARDIAN_TYPES] } } });
    for (const d of ds) await this.close(tenantId, d, "SUSPENDED", user.userId, `dispute: ${reason}`);
    await this.event(tenantId, "GUARDIAN_DISPUTE_OPENED", user.userId, subjectPatientId, { suspended: ds.map((d) => d.id) }, reason);
    return { suspended: ds.length };
  }
  /** The reviewer names who keeps authority after the dispute; the other suspended guardians are revoked. Kept ones need a fresh verification. */
  async resolveDispute(tenantId: string, user: JwtUser, subjectPatientId: string, keepDelegationIds: string[]) {
    this.assertRole(user, REVIEWERS);
    const ds = await this.prisma.passportDelegation.findMany({ where: { tenantId, subjectPatientId, status: "SUSPENDED" } });
    for (const d of ds) {
      if (keepDelegationIds.includes(d.id)) await this.prisma.passportDelegation.update({ where: { id: d.id }, data: { status: "PENDING_VERIFICATION", statusReason: "re-verification after dispute", authorityVerifiedAt: null, authorityVerifiedBy: null } });
      else await this.close(tenantId, d, "REVOKED", user.userId, "dispute resolved against");
    }
    await this.event(tenantId, "GUARDIAN_DISPUTE_RESOLVED", user.userId, subjectPatientId, { kept: keepDelegationIds });
    return { kept: keepDelegationIds.length, revoked: ds.length - keepDelegationIds.filter((k) => ds.some((d) => d.id === k)).length };
  }
  /** Guardian change: the old holder is closed immediately and the new one starts unverified. */
  async changeGuardian(tenantId: string, user: JwtUser, oldDelegationId: string, next: { holderAccountRef: string; relationship: string; permissions: string[]; viewScopes?: string[] }) {
    this.assertRole(user, REVIEWERS);
    const old = await this.prisma.passportDelegation.findFirst({ where: { id: oldDelegationId, tenantId } });
    if (!old) throw new NotFoundException("Delegation not found");
    await this.close(tenantId, old, "REVOKED", user.userId, "guardian change");
    return this.requestDelegation(tenantId, user, { ...next, subjectPatientId: old.subjectPatientId });
  }
  /** Age transition: when a person reaches the age of majority for the market, guardian authority stops until the person re-verifies it themselves. Safe to run repeatedly. */
  async processAgeTransitions(tenantId: string, now = new Date()) {
    const ds = await this.prisma.passportDelegation.findMany({ where: { tenantId, status: "ACTIVE", relationship: { in: [...GUARDIAN_TYPES] }, reverifiedAt: null } });
    let moved = 0;
    for (const d of ds) {
      const p = await this.prisma.patient.findFirst({ where: { id: d.subjectPatientId, tenantId }, select: { dob: true } });
      if (!p?.dob) continue;
      if (isMinorForCountry(p.dob.toISOString().slice(0, 10), now.toISOString(), "EG") === false) {
        await this.prisma.passportDelegation.update({ where: { id: d.id }, data: { status: "REVERIFY_REQUIRED", statusReason: "age of majority reached" } });
        await this.prisma.passportContextSession.updateMany({ where: { tenantId, accountRef: d.holderAccountRef, activeSubjectPatientId: d.subjectPatientId, endedAt: null }, data: { activeSubjectPatientId: null } });
        await this.bumpEpoch(tenantId, d.subjectPatientId);
        await this.event(tenantId, "AGE_TRANSITION", "system", d.subjectPatientId, { delegationId: d.id });
        moved++;
      }
    }
    return { moved };
  }
  /** The now-adult person (acting as themselves) keeps, narrows or ends a former guardian's access. */
  async reverify(tenantId: string, user: JwtUser, actor: PatientActor, delegationId: string, keep: boolean, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const d = await this.prisma.passportDelegation.findFirst({ where: { id: delegationId, tenantId } });
    if (!d) throw new NotFoundException("Delegation not found");
    if (!(await this.isSelf(tenantId, actor.accountRef, d.subjectPatientId))) throw new ForbiddenException("Only the person themselves can re-verify");
    if (d.status !== "REVERIFY_REQUIRED") throw new ConflictException("Nothing to re-verify");
    if (!keep) { await this.close(tenantId, d, "REVOKED", actor.accountRef, "ended by the person at age transition"); return this.prisma.passportDelegation.findUniqueOrThrow({ where: { id: delegationId } }); }
    const r = await this.prisma.passportDelegation.update({ where: { id: delegationId }, data: { status: "ACTIVE", reverifiedAt: now, statusReason: null } });
    await this.bumpEpoch(tenantId, d.subjectPatientId);
    await this.event(tenantId, "DELEGATION_REVERIFIED", actor.accountRef, d.subjectPatientId, { delegationId });
    return r;
  }

  async listForSubject(tenantId: string, user: JwtUser, subjectPatientId: string) {
    this.assertRole(user, FRONT_DESK);
    return this.prisma.passportDelegation.findMany({ where: { tenantId, subjectPatientId }, orderBy: { createdAt: "asc" } });
  }
  async listForHolder(tenantId: string, user: JwtUser, actor: PatientActor) {
    this.assertRole(user, FRONT_DESK);
    return this.prisma.passportDelegation.findMany({ where: { tenantId, holderAccountRef: actor.accountRef }, orderBy: { createdAt: "asc" } });
  }

  // ---- authority and context ------------------------------------------------------------------------------------------------------------------
  async isSelf(tenantId: string, accountRef: string, patientId: string): Promise<boolean> {
    return (await this.prisma.passportClaim.count({ where: { tenantId, claimantRef: accountRef, patientId, status: "LINKED" } })) > 0;
  }
  /** The single answer to "may this account do X for this person right now". Deny by default; re-reads the delegation every time. */
  async authority(tenantId: string, accountRef: string, subjectPatientId: string, action: FamilyAction, now = new Date()): Promise<Authority> {
    if (!(FAMILY_ACTIONS as readonly string[]).includes(action)) return { allow: false, reason: "UNKNOWN_ACTION" };
    if (await this.isSelf(tenantId, accountRef, subjectPatientId)) return { allow: true, via: "SELF", payerOnly: false, delegationId: null };
    const patient = await this.prisma.patient.findFirst({ where: { id: subjectPatientId, tenantId, deletedAt: null }, select: { dob: true } });
    if (!patient) return { allow: false, reason: "NO_DELEGATION" };
    const rows = await this.prisma.passportDelegation.findMany({ where: { tenantId, holderAccountRef: accountRef, subjectPatientId } });
    let best: string = "NO_DELEGATION";
    for (const r of rows) {
      const d = evaluateDelegation(toRow(r), accountRef, action, now, { dob: patient.dob ? patient.dob.toISOString().slice(0, 10) : null, country: "EG", subjectPatientId });
      if (d.allow) return { allow: true, via: "DELEGATION", payerOnly: d.payerOnly, delegationId: r.id };
      if (best === "NO_DELEGATION" || d.reason === "PERMISSION_NOT_GRANTED") best = d.reason;
    }
    return { allow: false, reason: best };
  }
  async requireAuthority(tenantId: string, actor: PatientActor, subjectPatientId: string, action: FamilyAction, now = new Date()): Promise<Authority & { allow: true }> {
    const ctx = await this.requireContext(tenantId, actor, subjectPatientId);
    void ctx;
    const a = await this.authority(tenantId, actor.accountRef, subjectPatientId, action, now);
    if (!a.allow) throw new ForbiddenException(a.reason);
    return a;
  }

  /** Explicit context switch: the only way to start acting for someone else. Needs at least one live permission on that person (or self authority). */
  async switchContext(tenantId: string, user: JwtUser, actor: PatientActor, subjectPatientId: string, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const self = await this.isSelf(tenantId, actor.accountRef, subjectPatientId);
    if (!self) {
      const any = await Promise.all((["VIEW_CALENDAR", "BOOK_APPOINTMENT", "PAY_INVOICE", "VIEW_DOCUMENTS", "UPLOAD_DOCUMENT", "SHARE_RECORD", "MANAGE_SUBJECT"] as FamilyAction[]).map((a) => this.authority(tenantId, actor.accountRef, subjectPatientId, a, now)));
      if (!any.some((a) => a.allow)) throw new ForbiddenException("No active authority for this person");
    }
    const row = await this.prisma.passportContextSession.upsert({ where: { tenantId_accountRef_sessionId: { tenantId, accountRef: actor.accountRef, sessionId: actor.sessionId } }, create: { tenantId, accountRef: actor.accountRef, sessionId: actor.sessionId, activeSubjectPatientId: subjectPatientId }, update: { activeSubjectPatientId: subjectPatientId, switchedAt: now, endedAt: null } });
    await this.event(tenantId, "CONTEXT_SWITCH", actor.accountRef, subjectPatientId, { sessionDigest: actor.sessionId.slice(0, 4) });
    return { activeSubjectPatientId: row.activeSubjectPatientId, switchedAt: row.switchedAt };
  }
  async currentContext(tenantId: string, actor: PatientActor) {
    return this.prisma.passportContextSession.findUnique({ where: { tenantId_accountRef_sessionId: { tenantId, accountRef: actor.accountRef, sessionId: actor.sessionId } } });
  }
  async requireContext(tenantId: string, actor: PatientActor, requestedSubject: string) {
    const s = await this.currentContext(tenantId, actor);
    const live = s && !s.endedAt ? s : null;
    const c = checkContext(live, requestedSubject);
    if (!c.ok) throw new ConflictException({ code: c.reason, currentSubjectPatientId: c.current, message: "Switch context explicitly before acting for this person" });
    return live;
  }
  /** Logout or revoke: the session can no longer act for anyone and any QR challenge it issued is dead. */
  async endSession(tenantId: string, user: JwtUser, actor: PatientActor) {
    this.assertRole(user, FRONT_DESK);
    await this.prisma.passportContextSession.updateMany({ where: { tenantId, accountRef: actor.accountRef, sessionId: actor.sessionId }, data: { endedAt: new Date(), activeSubjectPatientId: null } });
    await this.prisma.passportShareChallenge.updateMany({ where: { tenantId, grantorAccountRef: actor.accountRef, sessionDigest: this.sessionDigestFor(actor.sessionId), status: "ACTIVE" }, data: { status: "REVOKED" } });
    return { ended: true };
  }
  sessionDigestFor(sessionId: string): string {
    return bindDigest(sessionId, consentKey());
  }

  /** Shared calendar: time and place only, never reason, notes or clinician. Only for people whose delegation has the CALENDAR view (and the account's own record). */
  async familyCalendar(tenantId: string, user: JwtUser, actor: PatientActor, now = new Date()) {
    this.assertRole(user, FRONT_DESK);
    const ds = await this.prisma.passportDelegation.findMany({ where: { tenantId, holderAccountRef: actor.accountRef, status: "ACTIVE" }, select: { subjectPatientId: true } });
    const selves = await this.prisma.passportClaim.findMany({ where: { tenantId, claimantRef: actor.accountRef, status: "LINKED", patientId: { not: null } }, select: { patientId: true } });
    const candidates = [...new Set([...ds.map((d) => d.subjectPatientId), ...selves.map((s) => s.patientId!)])];
    const allowed: string[] = [];
    for (const id of candidates) if ((await this.authority(tenantId, actor.accountRef, id, "VIEW_CALENDAR", now)).allow) allowed.push(id);
    if (!allowed.length) return [];
    return this.prisma.appointment.findMany({ where: { tenantId, patientId: { in: allowed }, startsAt: { gte: now }, status: { notIn: ["CANCELLED"] } }, select: { id: true, patientId: true, startsAt: true, clinicId: true }, orderBy: { startsAt: "asc" }, take: 100 });
  }
  /** What a payer-only holder is allowed to see: nothing but what is payable. The financial data itself is served by the financial center (ps-06); this only fixes the projection. */
  payerProjection(permissions: string[]): { payerOnly: boolean; views: string[] } {
    return isPayerOnly(permissions) ? { payerOnly: true, views: ["PAYABLE_INVOICES"] } : { payerOnly: false, views: ["PER_VIEW_SCOPE"] };
  }
}
