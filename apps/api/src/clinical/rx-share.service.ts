import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { MessageChannel, RecordShareScope, RxSnapshotProvenance, RxSnapshotStatus, UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles, isTenantOwnerPrincipal } from "../common/effective-roles";
import { renderRxDocument } from "./rx-document";
import { clinicVerdicts, overallVerdict, verdictModelEnabled, type ClinicVerdictFacts } from "./rx-verdicts";
import { RecordShareService } from "../marketplace/record-share.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { OUTBOX_EVENT, OUTBOX_STATUS } from "../messaging/outbox-event-types";
import { MessagingService } from "../messaging/messaging.service";
import { PrismaService } from "../prisma/prisma.service";
import { hashRxToken as hashToken, mintRxVerificationToken, rxPdfUrl, rxTokenTtlDays, rxWebBase } from "./rx-verification-token";
import { toVerificationView, type PrintedRx, type RxVerificationView } from "./rx-print";
import { applyPrescriberGate, type ErxWarning } from "./erx-prescriber-gate";
import { jwksPublicUrl, signatureBlockFor } from "./rx-signing";
import { writeErxNotice } from "./erx-notices.service";
import { loadSnapshotSource, prescriptionIssuedData, printedFromSnapshot, snapshotIntegrityOk, snapshotValidityExpired, writeSnapshot } from "./rx-snapshot";
import { erxLifecycleV2Enabled } from "./rx-actor";
import { enqueueRxLifecycleEvent, isRxCancelReasonCode, prescriptionCancelledData, rxLeftTheClinic, rxPrescriptionId, type RxCancelReasonCode } from "./rx-lifecycle-events";

export const RX_READY_TEMPLATE_KEY = "prescription_ready";

function isSupervisor(viewer: JwtUser): boolean {
  return isTenantOwnerPrincipal(viewer) || effectiveRoles(viewer).some((r) => r === UserRole.GROUP_ADMIN || r === UserRole.GROUP_SUPERVISOR);
}

/** Physicians without another role only reach their own visits (same rule as the encounter screens). */
function isPhysicianOnly(viewer: JwtUser): boolean {
  if (isTenantOwnerPrincipal(viewer)) return false;
  return effectiveRoles(viewer).every((r) => r === UserRole.PHYSICIAN);
}

@Injectable()
export class RxShareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly audit: AuditService,
    private readonly recordShare: RecordShareService,
    private readonly outbox: OutboxEventService,
  ) {}

  private async loadSignedEncounter(tenantId: string, encounterId: string, viewer?: JwtUser) {
    const enc = await this.prisma.encounter.findFirst({
      where: { id: encounterId, tenantId },
      include: {
        patient: { select: { id: true, phone: true, isSample: true, firstNameEn: true } },
        clinic: { select: { nameAr: true, nameEn: true } },
        medications: { select: { id: true, drugName: true, dosage: true, drugProduct: { select: { brandNameEn: true, strength: true, ingredients: { select: { ingredient: { select: { nameEn: true } } } } } } }, orderBy: { createdAt: "asc" } },
      },
    });
    if (!enc) throw new NotFoundException("Encounter not found");
    if (viewer && isPhysicianOnly(viewer) && enc.clinicianId !== viewer.userId) {
      throw new ForbiddenException("You can only work on encounters assigned to you");
    }
    if (!enc.signedAt) {
      throw new ConflictException({
        message: "Sign the visit before printing or sharing a verified prescription",
        errorCode: "RX_NOT_SIGNED",
      });
    }
    if (!enc.medications.length) {
      throw new ConflictException({ message: "This visit has no prescribed medications", errorCode: "RX_EMPTY" });
    }
    return enc;
  }

  /**
   * The immutable snapshot an issued Rx is rendered from. A visit signed before snapshots existed gets one lazily, marked
   * UNSIGNED_LEGACY (a digest of what the visit says now, never a signature or a "verified" label).
   */
  private async currentSnapshot(enc: Awaited<ReturnType<RxShareService["loadSignedEncounter"]>>) {
    if (enc.status === "AMENDED") {
      throw new ConflictException({
        message: "This visit was amended; sign it again to issue a new version of the prescription",
        errorCode: "RX_AMENDED_RESIGN_REQUIRED",
      });
    }
    const find = () => this.prisma.prescriptionSnapshot.findFirst({ where: { tenantId: enc.tenantId, encounterId: enc.id }, orderBy: { version: "desc" } });
    let snap = await find();
    if (!snap) {
      const source = await loadSnapshotSource(this.prisma, enc.tenantId, enc.id);
      if (!source) throw new ConflictException({ message: "This visit has no prescribed medications", errorCode: "RX_EMPTY" });
      try {
        snap = await writeSnapshot(this.prisma, {
          tenantId: enc.tenantId,
          encounterId: enc.id,
          source,
          issuedByUserId: enc.signedByUserId,
          prescriberVerification: "LEGACY_NOT_CHECKED",
          provenance: RxSnapshotProvenance.UNSIGNED_LEGACY,
        });
      } catch {
        snap = await find(); // lost the (encounterId, version) race to a concurrent request
      }
      if (!snap) throw new ConflictException({ message: "Could not issue the prescription", errorCode: "RX_SNAPSHOT_FAILED" });
    }
    if (snap.status === RxSnapshotStatus.CANCELLED) {
      throw new ConflictException({ message: "This prescription was cancelled by the doctor", errorCode: "RX_CANCELLED" });
    }
    if (snap.status === RxSnapshotStatus.REVOKED) {
      throw new ConflictException({ message: "This prescription was revoked by the doctor", errorCode: "RX_REVOKED" });
    }
    if (snap.status !== RxSnapshotStatus.ISSUED) {
      throw new ConflictException({ message: "This prescription version was superseded", errorCode: "RX_SUPERSEDED" });
    }
    return snap;
  }

  /** Gate + snapshot for print / send / hand-off. */
  private async prepareIssue(
    enc: Awaited<ReturnType<RxShareService["loadSignedEncounter"]>>,
    viewer: JwtUser,
    action: "PRINT" | "SEND" | "HANDOFF",
  ): Promise<{ snap: Awaited<ReturnType<RxShareService["currentSnapshot"]>>; warnings: ErxWarning[] }> {
    const snap = await this.currentSnapshot(enc);
    const gate = await applyPrescriberGate(
      { prisma: this.prisma, audit: this.audit },
      {
        tenantId: enc.tenantId,
        clinicId: enc.clinicId,
        encounterId: enc.id,
        prescriberUserId: enc.signedByUserId ?? enc.clinicianId,
        actorId: viewer.userId,
        action,
      },
    );
    return { snap, warnings: gate.warnings };
  }

  private printedFrom(snap: Parameters<typeof printedFromSnapshot>[0], verifyUrl: string | null): PrintedRx {
    return printedFromSnapshot(snap, verifyUrl);
  }

  private mintToken(tenantId: string, encounterId: string, userId: string | null) {
    return mintRxVerificationToken(this.prisma, tenantId, encounterId, userId);
  }

  verifyUrl(raw: string): string {
    return `${rxWebBase()}/rx/${encodeURIComponent(raw)}`;
  }

  pdfUrl(raw: string): string {
    return rxPdfUrl(raw);
  }

  /** Print model for a signed visit with a fresh verification token (QR target). */
  async printable(tenantId: string, encounterId: string, viewer: JwtUser) {
    const enc = await this.loadSignedEncounter(tenantId, encounterId, viewer);
    const { snap, warnings } = await this.prepareIssue(enc, viewer, "PRINT");
    const { raw, expiresAt } = await this.mintToken(tenantId, enc.id, viewer.userId);
    await this.audit.recordEvent({
      tenantId,
      actorId: viewer.userId,
      clinicId: enc.clinicId,
      action: "RX_VERIFICATION_ISSUED",
      resource: "Encounter",
      resourceId: enc.id,
      metadata: { patientId: enc.patientId, expiresAt: expiresAt.toISOString(), channel: "PRINT", snapshotId: snap.id, version: snap.version },
    });
    return { ...this.printedFrom(snap, this.verifyUrl(raw)), expiresAt: expiresAt.toISOString(), warnings };
  }

  /** Queue the signed Rx PDF to the patient on WhatsApp (approved template, consent-checked). */
  async sendToPatient(tenantId: string, encounterId: string, viewer: JwtUser) {
    const enc = await this.loadSignedEncounter(tenantId, encounterId, viewer);
    const phone = enc.patient.phone?.trim();
    if (!phone) {
      throw new ConflictException({ message: "Patient has no phone number", errorCode: "RX_NO_PHONE" });
    }
    const { snap, warnings } = await this.prepareIssue(enc, viewer, "SEND");
    const { raw, expiresAt } = await this.mintToken(tenantId, enc.id, viewer.userId);
    const verifyUrl = this.verifyUrl(raw);
    const clinic = enc.clinic.nameAr?.trim() || enc.clinic.nameEn;
    const msg = await this.messaging.queueMessage(tenantId, {
      patientId: enc.patientId,
      channel: MessageChannel.WHATSAPP,
      toPhone: phone,
      templateKey: RX_READY_TEMPLATE_KEY,
      body: `${clinic}: ${verifyUrl}`,
      variables: { name: enc.patient.firstNameEn, clinic, link: verifyUrl },
      metadata: {
        kind: "PRESCRIPTION",
        encounterId: enc.id,
        documentLink: this.pdfUrl(raw),
        documentFilename: `prescription-${snap.issuedAt.toISOString().slice(0, 10)}.pdf`,
      },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: viewer.userId,
      clinicId: enc.clinicId,
      action: "RX_SENT_TO_PATIENT",
      resource: "Encounter",
      resourceId: enc.id,
      metadata: { patientId: enc.patientId, outboundMessageId: msg.id, channel: "WHATSAPP", expiresAt: expiresAt.toISOString(), snapshotId: snap.id, version: snap.version },
    });
    return { outboundMessageId: msg.id, status: msg.status, verifyUrl, expiresAt: expiresAt.toISOString(), warnings };
  }

  /**
   * KCV203 — hand the signed e-prescription to Kiorly Pharmacy via Kiorex: emits `PrescriptionIssued` (KX-09 §04)
   * on the outbox. Requires the patient's active PRESCRIPTIONS record-share consent (its token rides in the event).
   * Idempotent per encounter. Real Pharmacy GA is not live: Kiorex receives the event and routes it later (mock-safe).
   */
  async handoffToPharmacy(tenantId: string, encounterId: string, viewer: JwtUser) {
    const enc = await this.loadSignedEncounter(tenantId, encounterId, viewer);
    if (enc.patient.isSample) {
      throw new ConflictException({ message: "Sample patients cannot be handed off", errorCode: "RX_HANDOFF_SAMPLE" });
    }
    const { snap } = await this.prepareIssue(enc, viewer, "HANDOFF");
    // One hand-off per snapshot VERSION: an amend + re-sign is a new version and re-issues the event (v1 keeps prescriptionId = encounterId for backward compatibility).
    const prescriptionId = snap.version === 1 ? enc.id : `${enc.id}:v${snap.version}`;
    const existing = await this.prisma.outboxEvent.findFirst({
      where: { tenantId, type: OUTBOX_EVENT.PRESCRIPTION_ISSUED, aggregateType: "Prescription", aggregateId: prescriptionId, status: { not: OUTBOX_STATUS.CANCELLED } }, // G-P0-02: a hand-off cancelled by a consent revocation may be redone after re-consent
      select: { id: true, status: true, createdAt: true },
    });
    if (existing) {
      return { handedOff: true, alreadyHandedOff: true, eventId: existing.id, status: existing.status, version: snap.version };
    }
    const consentToken = await this.recordShare.consentTokenFor(tenantId, enc.patientId, RecordShareScope.PRESCRIPTIONS);
    if (!consentToken) {
      throw new ConflictException({
        message: "The patient has not consented to share prescriptions with a pharmacy",
        errorCode: "RX_HANDOFF_NO_CONSENT",
      });
    }
    // Everything in the event (identity, validity, quantities) is read from the immutable snapshot, never from the live visit; contracts 1.15.0.
    const eventId = await this.outbox.enqueueEvent({
      tenantId,
      type: OUTBOX_EVENT.PRESCRIPTION_ISSUED,
      aggregateType: "Prescription",
      aggregateId: prescriptionId,
      payload: await this.withSignature(snap, prescriptionIssuedData(snap, {
        prescriptionId,
        encounterId: enc.id,
        clinicId: enc.clinicId,
        patientRef: enc.patientId,
        prescriberId: enc.clinicianId,
        consentToken,
      })),
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: viewer.userId,
      clinicId: enc.clinicId,
      action: "RX_HANDOFF_PHARMACY",
      resource: "Encounter",
      resourceId: enc.id,
      metadata: { patientId: enc.patientId, outboxEventId: eventId, items: enc.medications.length, snapshotId: snap.id, version: snap.version },
    });
    return { handedOff: true, alreadyHandedOff: false, eventId, status: "PENDING", version: snap.version };
  }

  /** ADR-066 / contracts 1.22: adds the detached signature of this snapshot version when one exists and covers exactly this content; otherwise the payload is unchanged (level L1). */
  private async withSignature(snap: { id: string }, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const block = await signatureBlockFor(this.prisma, snap.id, jwksPublicUrl(), data);
    return block ? { ...data, signature: block } : data;
  }

  /** One answer for "no such token", whatever the reason (malformed, unknown, not usable): nothing to enumerate. */
  private notFound(): NotFoundException {
    return new NotFoundException({ message: "Prescription not found", errorCode: "RX_NOT_FOUND" });
  }

  private async resolveToken(raw: string) {
    const token = raw.trim();
    if (!token || token.length > 128) throw this.notFound();
    const row = await this.prisma.prescriptionVerificationToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row) throw this.notFound();
    return row;
  }

  /** The snapshot a token shows. Tokens minted before snapshots existed are linked to the current one the first time they are used. */
  private async snapshotForToken(row: { id: string; tenantId: string; encounterId: string; snapshotId: string | null }) {
    if (row.snapshotId) return this.prisma.prescriptionSnapshot.findUnique({ where: { id: row.snapshotId } });
    const enc = await this.prisma.encounter.findFirst({ where: { id: row.encounterId, tenantId: row.tenantId }, select: { status: true, signedAt: true } });
    if (!enc || !enc.signedAt || enc.status === "AMENDED") return null;
    const snap = await this.prisma.prescriptionSnapshot.findFirst({ where: { tenantId: row.tenantId, encounterId: row.encounterId }, orderBy: { version: "desc" } });
    if (snap) {
      await this.prisma.prescriptionVerificationToken.update({ where: { id: row.id }, data: { snapshotId: snap.id } });
      return snap;
    }
    const source = await loadSnapshotSource(this.prisma, row.tenantId, row.encounterId);
    if (!source) return null;
    const created = await writeSnapshot(this.prisma, {
      tenantId: row.tenantId,
      encounterId: row.encounterId,
      source,
      issuedByUserId: null,
      prescriberVerification: "LEGACY_NOT_CHECKED",
      provenance: RxSnapshotProvenance.UNSIGNED_LEGACY,
    }).catch(() => null);
    if (created) await this.prisma.prescriptionVerificationToken.update({ where: { id: row.id }, data: { snapshotId: created.id } });
    return created;
  }

  /** WP4: with ERX_VERDICT_MODEL on, every answer carries the eight verdicts; off, the answer is byte-for-byte the previous one. */
  private withVerdicts(view: RxVerificationView, f: ClinicVerdictFacts): RxVerificationView {
    if (!verdictModelEnabled()) return view;
    const verdicts = clinicVerdicts(f);
    return { ...view, verdicts, overall: overallVerdict(verdicts) };
  }

  /** Public pharmacy check: the snapshot that was issued, never the live visit; no more than the printed Rx (patient reduced to initials, date only). */
  async verify(raw: string, now: Date = new Date()): Promise<RxVerificationView> {
    const row = await this.resolveToken(raw);
    const gone = (status: "EXPIRED" | "REVOKED" | "SUPERSEDED"): RxVerificationView => this.withVerdicts({ status }, { lifecycle: status, integrityOk: true, legacy: false });
    if (row.revokedAt) return gone(row.revokeReason === "AMENDED" || row.revokeReason === "SUPERSEDED" ? "SUPERSEDED" : "REVOKED");
    if (row.expiresAt < now) return gone("EXPIRED");
    const snap = await this.snapshotForToken(row);
    if (!snap) return gone("SUPERSEDED");
    if (snap.status === RxSnapshotStatus.CANCELLED || snap.status === RxSnapshotStatus.REVOKED) return gone("REVOKED");
    if (snap.status === RxSnapshotStatus.SUPERSEDED) return gone("SUPERSEDED");
    if (!snapshotIntegrityOk(snap)) return gone("REVOKED");
    if (erxLifecycleV2Enabled() && snapshotValidityExpired(snap, now)) return gone("EXPIRED");
    await this.prisma.prescriptionVerificationToken.update({
      where: { id: row.id },
      data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
    });
    const view = toVerificationView(this.printedFrom(snap, null), row.expiresAt);
    return this.withVerdicts(view, { lifecycle: "ACTIVE", integrityOk: true, legacy: view.status === "VALID" && view.legacy });
  }

  /** PDF behind the WhatsApp document link; the issued snapshot, same as the printed Rx. Every unusable state is the same 404. */
  async pdf(raw: string): Promise<{ pdf: Buffer; filename: string }> {
    const row = await this.resolveToken(raw);
    if (row.revokedAt || row.expiresAt < new Date()) throw this.notFound();
    const snap = await this.snapshotForToken(row);
    if (!snap || snap.status !== RxSnapshotStatus.ISSUED || !snapshotIntegrityOk(snap)) throw this.notFound();
    const printed = this.printedFrom(snap, this.verifyUrl(raw));
    return {
      pdf: renderRxDocument(printed).pdf,
      filename: `prescription-${printed.signedAt.slice(0, 10)}.pdf`,
    };
  }

  /**
   * ERX P2-6 UI: read-only state of the prescription for the doctor's panel. Versions newest first with their status, whether the Rx left the Clinic
   * (so the cancel dialog can say the pharmacy is told), and whether the visit is reopened for amendment and waiting for a re-sign.
   * The free-text cancel reason is returned to the Clinic user only; it never travels to the pharmacy or the vault.
   */
  async state(tenantId: string, encounterId: string, viewer: JwtUser) {
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, tenantId }, select: { id: true, status: true, signedAt: true, clinicianId: true } });
    if (!enc) throw new NotFoundException("Encounter not found");
    if (isPhysicianOnly(viewer) && enc.clinicianId !== viewer.userId) throw new ForbiddenException("You can only work on encounters assigned to you");
    const rows = await this.prisma.prescriptionSnapshot.findMany({
      where: { tenantId, encounterId },
      orderBy: { version: "desc" },
      select: { version: true, status: true, issuedAt: true, supersededAt: true, cancelledAt: true, cancelReason: true },
    });
    const latest = rows[0];
    const leftTheClinic = latest ? await rxLeftTheClinic(this.prisma, tenantId, encounterId, rxPrescriptionId(encounterId, latest.version)) : false;
    return {
      awaitingResign: enc.status === "AMENDED",
      sentToPharmacy: leftTheClinic,
      versions: rows.map((r) => ({
        version: r.version,
        status: r.status,
        issuedAt: r.issuedAt.toISOString(),
        supersededAt: r.supersededAt ? r.supersededAt.toISOString() : null,
        cancelledAt: r.cancelledAt ? r.cancelledAt.toISOString() : null,
        cancelReason: r.cancelReason,
      })),
    };
  }

  /**
   * ERX P0-1: the prescribing doctor (or a supervisor) cancels an issued Rx with a reason. The ISSUED snapshot becomes CANCELLED,
   * every QR/PDF token is revoked (the public page says "cancelled"), and the cancellation is audited. Idempotent per visit.
   * ERX P2-6: when the Rx had left the Clinic (hand-off or vault copy) a `PrescriptionCancelled` event (closed `reasonCode`, ids, digest, time; the
   * free-text reason stays here) is written to the outbox in the SAME transaction, once per version, even under concurrent cancels.
   */
  async cancel(tenantId: string, encounterId: string, viewer: JwtUser, reason: string, reasonCode?: string) {
    const trimmed = (reason ?? "").trim();
    if (trimmed.length < 3) throw new BadRequestException({ message: "A cancellation reason is required", errorCode: "RX_CANCEL_REASON_REQUIRED" });
    if (reasonCode !== undefined && reasonCode !== null && !isRxCancelReasonCode(reasonCode)) {
      throw new BadRequestException({ message: "Unknown cancellation reason code", errorCode: "RX_CANCEL_REASON_CODE_INVALID" });
    }
    const code: RxCancelReasonCode = isRxCancelReasonCode(reasonCode) ? reasonCode : "OTHER";
    const enc = await this.loadSignedEncounter(tenantId, encounterId, viewer);
    if (!isSupervisor(viewer) && enc.clinicianId !== viewer.userId && enc.signedByUserId !== viewer.userId) {
      throw new ForbiddenException("Only the prescribing doctor or a supervisor can cancel a prescription");
    }
    let latest = await this.prisma.prescriptionSnapshot.findFirst({ where: { tenantId, encounterId }, orderBy: { version: "desc" } });
    if (!latest) {
      // Signed before snapshots existed: freeze it as UNSIGNED_LEGACY first so the cancellation has a record to attach to.
      const source = await loadSnapshotSource(this.prisma, tenantId, encounterId);
      if (!source) throw new ConflictException({ message: "There is no issued prescription to cancel", errorCode: "RX_NOTHING_ISSUED" });
      latest = await writeSnapshot(this.prisma, {
        tenantId, encounterId, source, issuedByUserId: enc.signedByUserId, prescriberVerification: "LEGACY_NOT_CHECKED", provenance: RxSnapshotProvenance.UNSIGNED_LEGACY,
      });
    }
    const target = latest;
    if (target.status === RxSnapshotStatus.CANCELLED || target.status === RxSnapshotStatus.REVOKED) {
      return { cancelled: true, alreadyCancelled: true, version: target.version, revokedTokens: 0 };
    }
    const now = new Date();
    const out = await this.prisma.$transaction(async (tx) => {
      // The status guard makes two concurrent cancels a single state change: only the winner sees count 1, writes the event and revokes.
      const moved = await tx.prescriptionSnapshot.updateMany({
        where: { id: target.id, status: { notIn: [RxSnapshotStatus.CANCELLED, RxSnapshotStatus.REVOKED] } },
        data: { status: RxSnapshotStatus.CANCELLED, cancelledAt: now, cancelledByUserId: viewer.userId, cancelReason: trimmed },
      });
      if (moved.count === 0) return { won: false as const, revoked: 0, eventId: null as string | null };
      const res = await tx.prescriptionVerificationToken.updateMany({
        where: { tenantId, encounterId, revokedAt: null },
        data: { revokedAt: now, revokeReason: "CANCELLED" },
      });
      // A version that was already SUPERSEDED (amended, not yet re-signed) was told to the consumers by the supersede event; cancelling it adds nothing for them.
      const eventId =
        target.status === RxSnapshotStatus.ISSUED
          ? await enqueueRxLifecycleEvent(tx, {
              tenantId,
              encounterId,
              patientIsSample: enc.patient.isSample,
              kind: "CANCELLED",
              prescriptionId: rxPrescriptionId(encounterId, target.version),
              data: prescriptionCancelledData({ encounterId, version: target.version, clinicId: enc.clinicId, patientRef: enc.patientId, digestSha256: target.digestSha256, reasonCode: code, cancelledAt: now, cancelledById: viewer.userId }),
            })
          : null;
      return { won: true as const, revoked: res.count, eventId };
    });
    if (!out.won) return { cancelled: true, alreadyCancelled: true, version: target.version, revokedTokens: 0 };
    await this.audit.recordEvent({
      tenantId,
      actorId: viewer.userId,
      clinicId: enc.clinicId,
      action: "RX_CANCELLED",
      resource: "Encounter",
      resourceId: enc.id,
      metadata: { patientId: enc.patientId, snapshotId: target.id, version: target.version, reason: trimmed, reasonCode: code, revokedTokens: out.revoked, ...(out.eventId ? { outboxEventId: out.eventId } : {}) },
    });
    // The prescribing doctor is told when somebody else (a supervisor) cancelled their prescription. Flagged, never throws.
    await writeErxNotice(this.prisma, { tenantId, clinicId: enc.clinicId, encounterId, version: target.version, kind: "RX_CANCELLED", recipientUserId: enc.clinicianId, actorUserId: viewer.userId, dedupeKey: `cancel:${target.id}` });
    return { cancelled: true, alreadyCancelled: false, version: target.version, revokedTokens: out.revoked, notified: !!out.eventId };
  }
}

export { rxTokenTtlDays };
