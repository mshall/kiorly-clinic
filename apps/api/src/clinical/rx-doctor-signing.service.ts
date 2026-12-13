import { randomBytes } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { DoctorSigningEnrolmentStatus, Prisma, RxSigningSessionStatus } from "@prisma/client";
import {
  applyRxEvent, cancelSession, confirmSession, deriveStatus, handoffContentDigest, markAwaitingProvider, newRxMachines, openSigningSession,
  type ProviderEvidence, type RxMachines, type RxStatus, type SigningSession,
} from "@kiorly/erx-core";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { prescriberEligibility, PRACTITIONER_NOT_VERIFIED } from "./erx-prescriber-gate";
import { assertDoctor, assertNonHumanActor, assertPrescribingDoctor, erxDoctorSigningEnabled, type RxPrincipal } from "./rx-actor";
import { buildSnapshotContent, digestOfContent, loadSnapshotSource, prescriptionIssuedData } from "./rx-snapshot";
import { rxPrescriptionId } from "./rx-lifecycle-events";

export const ERX_DOCTOR_SIGNING_DISABLED = "ERX_DOCTOR_SIGNING_DISABLED";
export const STEP_UP_REQUIRED = "ERX_STEP_UP_REQUIRED";

type Env = NodeJS.ProcessEnv | undefined;

/**
 * WP2 (flag ERX_DOCTOR_SIGNING, OFF): the doctor's personal signing enrolment and signing sessions (spec section 7; matrix DT-06).
 *
 * What it guarantees (each covered by an integration test):
 *  - only the prescribing doctor (human, PHYSICIAN role, the visit's clinician) can enrol, open or authorise a session; AI, jobs, services, administrators and ops cannot;
 *  - a session binds one doctor, one active enrolment (their own, never a shared clinic certificate), one document hash, a one-time nonce (unique in the database) and an expiry;
 *  - the doctor must have passed step-up authentication for this exact action (`stepUpVerified`, supplied by the identity layer) before the provider request goes out;
 *  - confirmation comes only from the signing-provider handler, with VERIFIED evidence naming this session, doctor, nonce and the same document hash, and only while the visit
 *    still produces that hash (a change after the doctor authorised it refuses the confirmation);
 *  - a provider error, an expired session or a lost response can only produce FAILED, EXPIRED or UNKNOWN_OUTCOME; the Rx signing status derived from the sessions is then
 *    SIGNATURE_FAILED or SIGNATURE_PENDING, never SIGNED (scenarios 19 and 36).
 * Not wired into the sign-off flow yet: today's server-side signature at issue is unchanged. The provider is a port (WP1); only a mock sits behind it.
 */
@Injectable()
export class RxDoctorSigningService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private on(env: Env) {
    if (!erxDoctorSigningEnabled(env)) throw new NotFoundException({ message: "Not available", errorCode: ERX_DOCTOR_SIGNING_DISABLED });
  }

  // ---- enrolment ------------------------------------------------------------------------------------------------------------------------------

  /** The doctor registers their own certificate reference at a provider. Starts PENDING; the provider callback activates it. */
  async enrol(principal: RxPrincipal, a: { tenantId: string; providerId: string; certificateRef: string; validFrom?: Date; validUntil?: Date; assurance?: string; mfaMethod?: string; env?: Env }) {
    this.on(a.env);
    const doc = assertDoctor(principal, a.tenantId);
    if (!a.providerId?.trim() || !a.certificateRef?.trim()) throw new BadRequestException({ message: "Provider and certificate reference are required", errorCode: "ERX_ENROLMENT_INVALID" });
    const elig = await prescriberEligibility(this.prisma, a.tenantId, doc.userId);
    if (!elig.eligible) throw new ForbiddenException({ message: "Your licence must be verified before you can enrol to sign", errorCode: PRACTITIONER_NOT_VERIFIED, reason: elig.reason });
    const row = await this.prisma.doctorSigningEnrolment.upsert({
      where: { tenantId_userId_providerId_certificateRef: { tenantId: a.tenantId, userId: doc.userId, providerId: a.providerId, certificateRef: a.certificateRef } },
      create: { tenantId: a.tenantId, userId: doc.userId, providerId: a.providerId, certificateRef: a.certificateRef, validFrom: a.validFrom ?? null, validUntil: a.validUntil ?? null, assurance: a.assurance ?? null, mfaMethod: a.mfaMethod ?? null },
      update: {},
    });
    await this.audit.recordEvent({ tenantId: a.tenantId, actorId: doc.userId, clinicId: null, action: "ERX_SIGNING_ENROLMENT_REQUESTED", resource: "DoctorSigningEnrolment", resourceId: row.id, metadata: { providerId: a.providerId } });
    return row;
  }

  /** Provider callback (mock in tests): the certificate belongs to this doctor and is valid. Only the SIGNING_PROVIDER handler may call it. */
  async activateEnrolment(principal: RxPrincipal, a: { tenantId: string; enrolmentId: string; evidence: { verified: boolean; userId: string; providerId: string; certificateRef: string; evidenceRef?: string }; env?: Env }) {
    this.on(a.env);
    assertNonHumanActor(principal, ["SIGNING_PROVIDER"]);
    const e = await this.prisma.doctorSigningEnrolment.findFirst({ where: { id: a.enrolmentId, tenantId: a.tenantId } });
    if (!e) throw new NotFoundException("Enrolment not found");
    const ev = a.evidence;
    if (ev.verified !== true || ev.userId !== e.userId || ev.providerId !== e.providerId || ev.certificateRef !== e.certificateRef) {
      throw new ConflictException({ message: "Certificate ownership could not be verified", errorCode: "ERX_ENROLMENT_OWNERSHIP_UNVERIFIED" });
    }
    return this.prisma.doctorSigningEnrolment.update({ where: { id: e.id }, data: { status: DoctorSigningEnrolmentStatus.ACTIVE, activatedAt: new Date(), evidenceRef: ev.evidenceRef ?? null } });
  }

  /** The doctor, or the policy engine (licence change), ends an enrolment. */
  async revokeEnrolment(principal: RxPrincipal, a: { tenantId: string; enrolmentId: string; reason: string; env?: Env }) {
    this.on(a.env);
    const e = await this.prisma.doctorSigningEnrolment.findFirst({ where: { id: a.enrolmentId, tenantId: a.tenantId } });
    if (!e) throw new NotFoundException("Enrolment not found");
    if (principal.kind === "POLICY") { /* allowed */ } else assertPrescribingDoctor(principal, { tenantId: a.tenantId, prescriberUserId: e.userId });
    return this.prisma.doctorSigningEnrolment.update({ where: { id: e.id }, data: { status: DoctorSigningEnrolmentStatus.REVOKED, revokedAt: new Date(), revokeReason: a.reason.slice(0, 500) } });
  }

  // ---- sessions -------------------------------------------------------------------------------------------------------------------------------

  /** Hashes the visit would be signed under right now: the prospective snapshot digest (the document the doctor authorises) and the hand-off content digest. */
  private async currentHashes(tenantId: string, encounterId: string) {
    const source = await loadSnapshotSource(this.prisma, tenantId, encounterId);
    if (!source) throw new ConflictException({ message: "There is nothing to prescribe on this visit", errorCode: "RX_EMPTY" });
    const latest = await this.prisma.prescriptionSnapshot.findFirst({ where: { tenantId, encounterId }, orderBy: { version: "desc" }, select: { version: true, digestSha256: true } });
    const version = (latest?.version ?? 0) + 1;
    const { canonical, digest } = digestOfContent(buildSnapshotContent(source, version, latest?.digestSha256 ?? null));
    const contentSha256 = handoffContentDigest(
      prescriptionIssuedData({ canonicalJson: canonical, version, issuedAt: source.issuedAt }, { prescriptionId: rxPrescriptionId(encounterId, version), encounterId, clinicId: source.clinicId ?? "", patientRef: "", prescriberId: source.prescriber?.userId ?? "", consentToken: "" }),
    );
    return { version, documentSha256: digest, contentSha256, rxId: rxPrescriptionId(encounterId, version) };
  }

  private toSession(r: { id: string; rxId: string; rxVersion: number; doctorUserId: string; documentSha256: string; contentSha256: string; nonce: string; createdAt: Date; expiresAt: Date; status: RxSigningSessionStatus; providerId: string; failureCode: string | null }): SigningSession {
    return { id: r.id, rxId: r.rxId, rxVersion: r.rxVersion, doctorId: r.doctorUserId, documentSha256: r.documentSha256, contentSha256: r.contentSha256, nonce: r.nonce, createdAt: r.createdAt.toISOString(), expiresAt: r.expiresAt.toISOString(), status: r.status as SigningSession["status"], providerId: r.providerId, ...(r.failureCode ? { failureCode: r.failureCode } : {}) };
  }

  /** Opens a session for the current content of the visit. Refuses when a signature was already confirmed for this version. */
  async openSession(principal: RxPrincipal, a: { tenantId: string; encounterId: string; providerId: string; now?: Date; ttlMs?: number; documentSha256?: string; env?: Env }) {
    this.on(a.env);
    const enc = await this.prisma.encounter.findFirst({ where: { id: a.encounterId, tenantId: a.tenantId }, select: { id: true, clinicianId: true } });
    if (!enc) throw new NotFoundException("Visit not found");
    const doc = assertPrescribingDoctor(principal, { tenantId: a.tenantId, prescriberUserId: enc.clinicianId });
    const now = a.now ?? new Date();
    const elig = await prescriberEligibility(this.prisma, a.tenantId, doc.userId);
    if (!elig.eligible) throw new ForbiddenException({ message: "Your licence must be verified and in date to sign", errorCode: PRACTITIONER_NOT_VERIFIED, reason: elig.reason });
    const enrolment = await this.prisma.doctorSigningEnrolment.findFirst({
      where: { tenantId: a.tenantId, userId: doc.userId, providerId: a.providerId, status: DoctorSigningEnrolmentStatus.ACTIVE, OR: [{ validUntil: null }, { validUntil: { gt: now } }], AND: [{ OR: [{ validFrom: null }, { validFrom: { lte: now } }] }] },
      orderBy: { activatedAt: "desc" },
    });
    if (!enrolment) throw new ConflictException({ message: "You have no active signing enrolment with this provider", errorCode: "ERX_NO_ACTIVE_ENROLMENT" });
    const h = await this.currentHashes(a.tenantId, a.encounterId);
    const already = await this.prisma.rxSigningSession.findFirst({ where: { tenantId: a.tenantId, encounterId: a.encounterId, rxVersion: h.version, status: RxSigningSessionStatus.CONFIRMED }, select: { id: true } });
    if (already) throw new ConflictException({ message: "This prescription version is already signed", errorCode: "ERX_ALREADY_SIGNED" });
    const opened = openSigningSession({ actor: { kind: "DOCTOR", id: doc.userId }, id: "pending", rxId: h.rxId, rxVersion: h.version, documentSha256: h.documentSha256, contentSha256: h.contentSha256, nonce: randomBytes(24).toString("base64url"), now, ttlMs: a.ttlMs, providerId: a.providerId });
    if (!opened.ok) throw new BadRequestException({ message: "Could not open a signing session", errorCode: `ERX_SESSION_${opened.code}` });
    const s = opened.value;
    const row = await this.prisma.rxSigningSession.create({
      data: { tenantId: a.tenantId, encounterId: a.encounterId, rxVersion: s.rxVersion, rxId: s.rxId, doctorUserId: doc.userId, enrolmentId: enrolment.id, providerId: a.providerId, documentSha256: s.documentSha256, contentSha256: s.contentSha256, nonce: s.nonce, expiresAt: new Date(s.expiresAt), createdAt: now },
    });
    return row;
  }

  /** The doctor explicitly authorises this exact document (after step-up) and the provider request is sent. */
  async authorise(principal: RxPrincipal, a: { tenantId: string; sessionId: string; stepUpVerified: boolean; now?: Date; env?: Env }) {
    this.on(a.env);
    const row = await this.prisma.rxSigningSession.findFirst({ where: { id: a.sessionId, tenantId: a.tenantId } });
    if (!row) throw new NotFoundException("Signing session not found");
    const doc = assertPrescribingDoctor(principal, { tenantId: a.tenantId, prescriberUserId: row.doctorUserId });
    if (a.stepUpVerified !== true) throw new ForbiddenException({ message: "Confirm your identity again to sign", errorCode: STEP_UP_REQUIRED });
    const r = markAwaitingProvider(this.toSession(row), { kind: "DOCTOR", id: doc.userId }, a.now ?? new Date());
    if (!r.ok) throw new ConflictException({ message: "This signing session cannot be authorised", errorCode: `ERX_SESSION_${r.code}` });
    const moved = await this.prisma.rxSigningSession.updateMany({ where: { id: row.id, status: RxSigningSessionStatus.OPEN }, data: { status: RxSigningSessionStatus.AWAITING_PROVIDER } });
    if (moved.count !== 1) throw new ConflictException({ message: "This signing session cannot be authorised", errorCode: "ERX_SESSION_SESSION_NOT_OPEN" });
    await this.audit.recordEvent({ tenantId: a.tenantId, actorId: doc.userId, clinicId: null, action: "ERX_SIGNING_AUTHORISED", resource: "RxSigningSession", resourceId: row.id, metadata: { documentSha256: row.documentSha256, rxVersion: row.rxVersion } });
    return { ...row, status: RxSigningSessionStatus.AWAITING_PROVIDER };
  }

  /**
   * Provider callback with verified evidence. Returns the session when it became CONFIRMED. Refusals leave the session as it was (the caller may then call `fail`).
   * The visit must still hash to the document the doctor authorised.
   */
  async confirm(principal: RxPrincipal, a: { tenantId: string; sessionId: string; evidence: ProviderEvidence & { transactionId: string }; now?: Date; env?: Env }) {
    this.on(a.env);
    assertNonHumanActor(principal, ["SIGNING_PROVIDER"]);
    const row = await this.prisma.rxSigningSession.findFirst({ where: { id: a.sessionId, tenantId: a.tenantId } });
    if (!row) throw new NotFoundException("Signing session not found");
    const now = a.now ?? new Date();
    const consumed = new Set<string>();
    if (row.status === RxSigningSessionStatus.CONFIRMED) consumed.add(row.nonce);
    const r = confirmSession(this.toSession(row), a.evidence, now, consumed);
    if (!r.ok) throw new ConflictException({ message: "The signature could not be accepted", errorCode: `ERX_SIGNATURE_${r.code}` });
    const h = await this.currentHashes(a.tenantId, row.encounterId).catch(() => null);
    if (!h || h.version !== row.rxVersion || h.documentSha256 !== row.documentSha256 || h.contentSha256 !== row.contentSha256) {
      throw new ConflictException({ message: "The prescription changed after you authorised it; sign again", errorCode: "ERX_SIGNATURE_CONTENT_CHANGED" });
    }
    const moved = await this.prisma.rxSigningSession.updateMany({
      where: { id: row.id, status: { in: [RxSigningSessionStatus.AWAITING_PROVIDER, RxSigningSessionStatus.UNKNOWN_OUTCOME] } },
      data: { status: RxSigningSessionStatus.CONFIRMED, confirmedAt: now, providerTransactionId: a.evidence.transactionId, evidence: { providerId: a.evidence.providerId ?? row.providerId, transactionId: a.evidence.transactionId, documentSha256: a.evidence.documentSha256, assurance: a.evidence.assurance ?? null } as Prisma.InputJsonValue },
    });
    if (moved.count !== 1) throw new ConflictException({ message: "The signature could not be accepted", errorCode: "ERX_SIGNATURE_SESSION_NOT_OPEN" });
    await this.audit.recordEvent({ tenantId: a.tenantId, actorId: row.doctorUserId, clinicId: null, action: "ERX_SIGNING_CONFIRMED", resource: "RxSigningSession", resourceId: row.id, metadata: { rxVersion: row.rxVersion, documentSha256: row.documentSha256, providerTransactionId: a.evidence.transactionId } });
    return this.prisma.rxSigningSession.findUniqueOrThrow({ where: { id: row.id } });
  }

  /** Provider said no, errored or was unreachable. Safe from the provider handler or a job. */
  async fail(principal: RxPrincipal, a: { tenantId: string; sessionId: string; code: string; env?: Env }) {
    this.on(a.env);
    assertNonHumanActor(principal, ["SIGNING_PROVIDER", "SERVICE", "JOB"]);
    await this.prisma.rxSigningSession.updateMany({ where: { id: a.sessionId, tenantId: a.tenantId, status: { in: [RxSigningSessionStatus.OPEN, RxSigningSessionStatus.AWAITING_PROVIDER, RxSigningSessionStatus.UNKNOWN_OUTCOME] } }, data: { status: RxSigningSessionStatus.FAILED, failureCode: a.code.slice(0, 80) } });
  }

  /** The response never arrived or could not be stored: the signature may exist at the provider; reconcile. Never signed. */
  async markOutcomeUnknown(principal: RxPrincipal, a: { tenantId: string; sessionId: string; code?: string; env?: Env }) {
    this.on(a.env);
    assertNonHumanActor(principal, ["SIGNING_PROVIDER", "SERVICE", "JOB"]);
    await this.prisma.rxSigningSession.updateMany({ where: { id: a.sessionId, tenantId: a.tenantId, status: RxSigningSessionStatus.AWAITING_PROVIDER }, data: { status: RxSigningSessionStatus.UNKNOWN_OUTCOME, failureCode: (a.code ?? "RESPONSE_LOST").slice(0, 80) } });
  }

  /** Sweep: sessions past their expiry that never completed become EXPIRED. */
  async expireDue(principal: RxPrincipal, a: { tenantId: string; now?: Date; env?: Env }): Promise<number> {
    this.on(a.env);
    assertNonHumanActor(principal, ["JOB", "SERVICE"]);
    const r = await this.prisma.rxSigningSession.updateMany({ where: { tenantId: a.tenantId, status: { in: [RxSigningSessionStatus.OPEN, RxSigningSessionStatus.AWAITING_PROVIDER] }, expiresAt: { lte: a.now ?? new Date() } }, data: { status: RxSigningSessionStatus.EXPIRED, failureCode: "SESSION_EXPIRED" } });
    return r.count;
  }

  async cancel(principal: RxPrincipal, a: { tenantId: string; sessionId: string; env?: Env }) {
    this.on(a.env);
    const row = await this.prisma.rxSigningSession.findFirst({ where: { id: a.sessionId, tenantId: a.tenantId } });
    if (!row) throw new NotFoundException("Signing session not found");
    const doc = assertPrescribingDoctor(principal, { tenantId: a.tenantId, prescriberUserId: row.doctorUserId });
    const r = cancelSession(this.toSession(row), { kind: "DOCTOR", id: doc.userId });
    if (!r.ok) throw new ConflictException({ message: "This signing session cannot be cancelled", errorCode: `ERX_SESSION_${r.code}` });
    await this.prisma.rxSigningSession.updateMany({ where: { id: row.id, status: { in: [RxSigningSessionStatus.OPEN, RxSigningSessionStatus.AWAITING_PROVIDER] } }, data: { status: RxSigningSessionStatus.CANCELLED } });
  }

  // ---- status ---------------------------------------------------------------------------------------------------------------------------------

  /** Signing stage of one Rx version, derived by replaying its sessions through the shared erx-core machine. SIGNED only when a CONFIRMED session exists. */
  async signingStatus(tenantId: string, encounterId: string, rxVersion: number): Promise<RxStatus> {
    const rows = await this.prisma.rxSigningSession.findMany({ where: { tenantId, encounterId, rxVersion }, orderBy: { createdAt: "asc" } });
    return rxSigningStatusFromSessions(rows.map((r) => ({ id: r.id, status: r.status, documentSha256: r.documentSha256 })));
  }
}

/** Pure: replays sessions (oldest first) through the Rx machines. Exported for the unit test. */
export function rxSigningStatusFromSessions(sessions: { id: string; status: RxSigningSessionStatus | string; documentSha256: string }[]): RxStatus {
  let m: RxMachines = newRxMachines();
  const ctx = (kind: string, extra: Record<string, unknown> = {}) => ({ actor: { kind, id: "replay" }, expectedVersion: m.version, strongAuth: true, prescriberVerified: true, ...extra });
  const step = (ev: string, kind: string, extra: Record<string, unknown> = {}) => { const r = applyRxEvent(m, ev, ctx(kind, extra)); if (r.ok) m = r.state; return r.ok; };
  for (const s of sessions) {
    if (m.signing === "SIGNED") break;
    if (m.signing === "DRAFT") step("MARK_READY", "DOCTOR");
    if (s.status === "OPEN") { continue; } // not yet authorised: still READY_FOR_SIGNATURE
    if (!step("REQUEST_SIGNATURE", "DOCTOR", { signing: { documentSha256: s.documentSha256, sessionId: s.id } })) continue;
    if (s.status === "CONFIRMED") step("SIGN_CONFIRMED", "SIGNING_PROVIDER", { evidence: { verified: true, documentSha256: s.documentSha256, sessionId: s.id } });
    else if (s.status === "FAILED" || s.status === "EXPIRED" || s.status === "CANCELLED") step("SIGN_FAILED", "SIGNING_PROVIDER");
    // AWAITING_PROVIDER and UNKNOWN_OUTCOME stay SIGNATURE_PENDING
  }
  return deriveStatus(m);
}
