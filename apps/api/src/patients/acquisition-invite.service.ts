import { createHash, createHmac, randomUUID } from "node:crypto";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { MarketplaceAcquisitionInviteState } from "@prisma/client";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { requireFeature } from "../feature-flags/require-feature";
import { PrismaService } from "../prisma/prisma.service";
import {
  assertSendBlocked,
  canMintClaim,
  nextInviteState,
  type InvitePermissionAction,
  type InviteRowState,
} from "./acquisition-invite";
import { buildInviteDispatchFixture, recordFixtureDispatch } from "./acquisition-invite-messaging";
import { breakerFetch } from "../marketplace/marketplace-circuit.contract";
import { MARKETPLACE_ACQUISITION_FLAG, MarketplaceAcquisitionService } from "./marketplace-acquisition.service";

const DEFAULT_TTL_MS = 7 * 86_400_000;

@Injectable()
export class AcquisitionInviteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly marketplace: MarketplaceAcquisitionService,
  ) {}

  private async requireFlag(tenantId: string) {
    await requireFeature(this.flags, tenantId, MARKETPLACE_ACQUISITION_FLAG);
  }

  async list(tenantId: string, patientId: string) {
    await this.requireFlag(tenantId);
    await this.assertPatient(tenantId, patientId);
    return this.prisma.marketplaceAcquisitionInvite.findMany({
      where: { tenantId, patientId },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
  }

  async requestPermission(tenantId: string, patientId: string, actorUserId: string) {
    await this.requireFlag(tenantId);
    await this.assertPatient(tenantId, patientId);
    const expiresAt = new Date(Date.now() + DEFAULT_TTL_MS);
    // Final Closure: create + mandatory audit must be atomic (no orphan invite without audit).
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.marketplaceAcquisitionInvite.create({
        data: {
          tenantId,
          patientId,
          state: "PERMISSION_PENDING",
          permissionRequestedBy: actorUserId,
          expiresAt,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          action: "marketplace.acquisition.permission_requested",
          resource: "MarketplaceAcquisitionInvite",
          resourceId: row.id,
          patientId,
          metadata: { inviteId: row.id, correlationId: randomUUID() },
        },
      });
      return row;
    });
  }

  async act(
    tenantId: string,
    patientId: string,
    inviteId: string,
    action: InvitePermissionAction,
    actorUserId: string,
  ) {
    await this.requireFlag(tenantId);
    const row = await this.prisma.marketplaceAcquisitionInvite.findFirst({ where: { id: inviteId, tenantId, patientId } });
    if (!row) throw new NotFoundException("INVITE_NOT_FOUND");

    const now = new Date();
    let next: InviteRowState;
    try {
      next = nextInviteState(row.state as InviteRowState, action, now, row.expiresAt);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }

    const data: {
      state: MarketplaceAcquisitionInviteState;
      permissionAuthorizedBy?: string;
      permissionDeclinedBy?: string;
      authorizedAt?: Date;
      declinedAt?: Date;
      cancelledAt?: Date;
      queuedAt?: Date;
    } = { state: next as MarketplaceAcquisitionInviteState };

    if (action === "AUTHORIZE") {
      data.permissionAuthorizedBy = actorUserId;
      data.authorizedAt = now;
    } else if (action === "DECLINE") {
      data.permissionDeclinedBy = actorUserId;
      data.declinedAt = now;
    } else if (action === "CANCEL") {
      data.cancelledAt = now;
    }

    // Compare-and-set on state so concurrent AUTHORIZE/DECLINE/CANCEL cannot clobber each other.
    const updated = await this.prisma.$transaction(async (tx) => {
      const cas = await tx.marketplaceAcquisitionInvite.updateMany({
        where: { id: row.id, tenantId, patientId, state: row.state },
        data,
      });
      if (cas.count !== 1) {
        throw new BadRequestException("INVITE_STATE_CONFLICT");
      }
      const nextRow = await tx.marketplaceAcquisitionInvite.findFirstOrThrow({ where: { id: row.id } });
      await tx.auditLog.create({
        data: {
          tenantId,
          action: `marketplace.acquisition.${action.toLowerCase()}`,
          resource: "MarketplaceAcquisitionInvite",
          resourceId: inviteId,
          patientId,
          metadata: { inviteId, state: next, correlationId: randomUUID() },
        },
      });
      return nextRow;
    });
    // Propagate cancel/decline to Kiorly when a claim jti exists (blocks concurrent redeem).
    // Fail-open for care: local cancel still stands if Platform revoke is unreachable.
    if ((action === "CANCEL" || action === "DECLINE") && updated.jti) {
      await this.propagateRevoke(updated.jti).catch(() => undefined);
    }
    return updated;
  }

  /** Best-effort Platform revoke of a minted jti (fixture/ops URL; flags stay OFF in prod paths). */
  private async propagateRevoke(jti: string): Promise<void> {
    const base = (process.env.KIORLY_API_URL ?? process.env.KIORLY_BASE_URL ?? "").replace(/\/$/, "");
    const secret = (process.env.PATIENT_ACQUISITION_CLAIM_SECRET ?? "").trim();
    if (!base || secret.length < 16) return;
    const url = `${base}/api/v1/patient-acquisition/revoke-jti`;
    // The claim secret never travels: Kiorly verifies an HMAC over the jti.
    const signature = createHmac("sha256", secret).update(`acq-revoke:v1:${jti}`).digest("hex");
    // best effort, non-essential: a short timeout (there was none) and the per-port circuit breaker
    await breakerFetch("ACQUISITION_REVOKE", url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-kiorly-revoke-signature": signature,
      },
      body: JSON.stringify({ jti, reason: "INVITE_CANCELLED" }),
      timeoutMs: 4000,
    }).catch(() => undefined);
  }

  /**
   * Mint claim into an AUTHORIZED invite and mark QUEUED for local queue only.
   * Never calls MessagingHub / never sets sentAt.
   */
  async mintAndQueue(tenantId: string, patientId: string, inviteId: string, options: { locale?: "ar" | "en" } = {}) {
    await this.requireFlag(tenantId);
    const row = await this.prisma.marketplaceAcquisitionInvite.findFirst({ where: { id: inviteId, tenantId, patientId } });
    if (!row) throw new NotFoundException("INVITE_NOT_FOUND");
    if (row.expiresAt.getTime() <= Date.now()) throw new BadRequestException("INVITE_EXPIRED");
    if (row.state === "CANCELLED" || row.state === "DECLINED" || row.state === "EXPIRED") {
      throw new BadRequestException(`INVITE_${row.state}`);
    }
    if (!canMintClaim(row.state as InviteRowState)) throw new BadRequestException("INVITE_NOT_AUTHORIZED");

    const minted = await this.marketplace.mintActivationClaimQuietly({
      tenantId,
      patientId,
      // Never taken from the request: a caller must not be able to name another provider or organisation in a claim.
      ...(await this.providerIdentity(tenantId, options.locale)),
      locale: options.locale === "en" ? "en" : "ar",
    });
    if (!minted) throw new BadRequestException("INVITE_MINT_FAILED");

    const tokenHash = createHash("sha256").update(minted.token).digest("hex");
    // CAS: only AUTHORIZED → QUEUED once (concurrent mint loses with INVITE_STATE_CONFLICT).
    const updated = await this.prisma.$transaction(async (tx) => {
      const cas = await tx.marketplaceAcquisitionInvite.updateMany({
        where: { id: row.id, tenantId, patientId, state: "AUTHORIZED" },
        data: {
          state: "QUEUED",
          jti: minted.jti,
          tokenHash,
          queuedAt: new Date(),
          // sentAt intentionally omitted
        },
      });
      if (cas.count !== 1) {
        throw new BadRequestException("INVITE_STATE_CONFLICT");
      }
      const nextRow = await tx.marketplaceAcquisitionInvite.findFirstOrThrow({ where: { id: row.id } });
      await tx.auditLog.create({
        data: {
          tenantId,
          action: "marketplace.acquisition.queued_local",
          resource: "MarketplaceAcquisitionInvite",
          resourceId: inviteId,
          patientId,
          metadata: { inviteId, jti: minted.jti, correlationId: randomUUID() },
        },
      });
      return nextRow;
    });
    // Final Closure: never expose raw activation tokens on production staff APIs.
    // Non-prod may return the token only when ALLOW_ACTIVATION_TOKEN_RESPONSE=1 (fixture/e2e).
    const allowRaw =
      process.env.NODE_ENV !== "production" && process.env.ALLOW_ACTIVATION_TOKEN_RESPONSE === "1";
    return {
      invite: updated,
      jti: minted.jti,
      tokenHash,
      tokenPresent: true as const,
      ...(allowRaw ? { activationToken: minted.token } : {}),
    };
  }

  /** Hard stop: never integrate MessagingHub from this service. */
  dispatchSend(): never {
    return assertSendBlocked();
  }

  /**
   * Fixture-only dispatch evidence for a QUEUED invite.
   * Builds a PHI-free template payload + audit; never calls MessagingHub / never sets sentAt.
   */
  async queueFixtureDispatch(tenantId: string, patientId: string, inviteId: string) {
    await this.requireFlag(tenantId);
    const row = await this.prisma.marketplaceAcquisitionInvite.findFirst({
      where: { id: inviteId, tenantId, patientId },
    });
    if (!row) throw new NotFoundException("INVITE_NOT_FOUND");
    if (row.expiresAt.getTime() <= Date.now()) throw new BadRequestException("INVITE_EXPIRED");
    if (row.state === "CANCELLED" || row.state === "DECLINED" || row.state === "EXPIRED") {
      throw new BadRequestException(`INVITE_${row.state}`);
    }
    if (row.state !== "QUEUED") throw new BadRequestException("INVITE_NOT_QUEUED");
    if (!row.jti) throw new BadRequestException("INVITE_MISSING_JTI");

    // Recipient verification at dispatch time: patient still exists and messaging consent is present.
    // Does not send; live MessagingHub remains disabled.
    await this.assertPatient(tenantId, patientId);
    const consentOk =
      (await this.prisma.messagingConsent.count({
        where: {
          tenantId,
          patientId,
          granted: true,
          channel: { in: ["WHATSAPP", "SMS"] },
        },
      }).catch(() => 0)) > 0;
    if (!consentOk) throw new BadRequestException("INVITE_RECIPIENT_CONSENT_REQUIRED");

    // Re-evaluate eligibility/consent gates via marketplace adapter before fixture evidence.
    const elig = await this.marketplace.evaluateQuietly({ tenantId, patientId });
    if (elig && !elig.eligible) throw new BadRequestException("INVITE_CONSENT_REVALIDATION_FAILED");

    const fixture = buildInviteDispatchFixture({ jti: row.jti });
    await recordFixtureDispatch(this.prisma as never, {
      tenantId,
      patientId,
      inviteId,
      fixture,
    });
    // Never calls MessagingHub; sentAt intentionally omitted — fixture is audit-only evidence.
    return { invite: row, fixture, liveDispatch: false as const, recipientVerified: true as const };
  }

  private async providerIdentity(tenantId: string, locale?: "ar" | "en") {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, nameAr: true } });
    if (!t) throw new NotFoundException("TENANT_NOT_FOUND");
    return {
      providerDisplayName: (locale === "en" ? t.name : t.nameAr) || t.name,
      orgRefHash: createHash("sha256").update(`acq-org:${tenantId}`).digest("hex"),
    };
  }

  private async assertPatient(tenantId: string, patientId: string) {
    const p = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!p) throw new NotFoundException("PATIENT_NOT_FOUND");
  }

  private async audit(tenantId: string, patientId: string, action: string, metadata: Record<string, unknown>) {
    // Final-closure W1: never silently drop acquisition audit evidence.
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        action,
        resource: "MarketplaceAcquisitionInvite",
        resourceId: String(metadata.inviteId ?? patientId),
        patientId,
        metadata: { ...metadata, correlationId: randomUUID() },
      },
    });
  }
}
