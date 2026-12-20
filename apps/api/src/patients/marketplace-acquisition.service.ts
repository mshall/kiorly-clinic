import { createHash, randomUUID } from "node:crypto";
import { Injectable, Logger } from "@nestjs/common";
import { patientMarketplaceAcquisition as pma } from "@kiorly/engines";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { PrismaService } from "../prisma/prisma.service";

export const MARKETPLACE_ACQUISITION_FLAG = "patients.marketplace_acquisition";

/**
 * ADR-110 Clinic adapter (P0 scaffold).
 *
 * After local patient registration, evaluate whether a Kiorly marketplace invitation
 * would be allowed. Never blocks registration. Never sends invitations while the
 * launch-locked flag is OFF (default). Never creates a Kiorly account.
 *
 * Invitation dispatch + permission UI land in a follow-up once counsel/pilot gates open.
 */
@Injectable()
export class MarketplaceAcquisitionService {
  private readonly log = new Logger(MarketplaceAcquisitionService.name);

  constructor(
    private readonly flags: FeatureFlagsService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Fire-and-forget after a successful local create. Failures are logged and swallowed
   * so Kiorly / flag / DB issues never break care registration (brief §4.1).
   */
  afterLocalRegistration(input: {
    tenantId: string;
    patientId: string;
    dob?: Date | null;
    phoneVerified?: boolean;
  }): void {
    void this.evaluateQuietly(input).catch((e) => {
      this.log.warn(`marketplace acquisition evaluate skipped: ${(e as Error)?.message ?? e}`);
    });
  }

  async evaluateQuietly(input: {
    tenantId: string;
    patientId: string;
    dob?: Date | null;
    phoneVerified?: boolean;
  }): Promise<pma.EligibilityResult | null> {
    const on = await this.flags.isEnabled(input.tenantId, MARKETPLACE_ACQUISITION_FLAG);
    if (!on) return null;

    // Org-level operating mode not yet persisted; until config UI ships, treat enabled+gate
    // as CONSENT_BASED only when flag is ON (still requires gate evidence for launch-locked).
    const cfg = pma.mergeAcquisitionConfig({
      enabled: true,
      operatingMode: "CONSENT_BASED",
    });

    const messagingOk = (await this.prisma.messagingConsent.count({
      where: { tenantId: input.tenantId, patientId: input.patientId, granted: true, channel: { in: ["WHATSAPP", "SMS"] } },
    }).catch(() => 0)) > 0;

    const prior = await this.prisma.auditLog.count({
      where: { tenantId: input.tenantId, resourceId: input.patientId, action: "marketplace.acquisition.eligible" },
    }).catch(() => 0);

    const result = pma.evaluateAcquisitionEligibility({
      config: cfg,
      marketCode: "EG",
      vertical: "CLINIC",
      dateOfBirth: input.dob ? input.dob.toISOString().slice(0, 10) : null,
      contactVerified: input.phoneVerified === true,
      messagingConsentForInviteChannel: messagingOk,
      priorInvitationCount: prior,
      patientOptedOut: false,
      alreadyLinkedToKiorex: false, // @kiorly/engines 0.26.0 input field: renamed with the engines 1.0.0 consumption PR
    });

    if (result.eligible) {
      await this.prisma.auditLog.create({
        data: {
          tenantId: input.tenantId,
          action: "marketplace.acquisition.eligible",
          resource: "Patient",
          resourceId: input.patientId,
          patientId: input.patientId,
          metadata: { nextState: result.nextState, reasons: result.reasons },
        },
      }).catch(() => undefined);
    }
    return result;
  }

  /**
   * Mint a PHI-free Kiorly activation claim when (and only when) the flag is ON and
   * eligibility passes. Does **not** send WhatsApp/SMS — MessagingHub integration is separate.
   * Returns null when OFF, ineligible, or misconfigured (fail-open for care).
   */
  async mintActivationClaimQuietly(input: {
    tenantId: string;
    patientId: string;
    providerDisplayName: string;
    orgRefHash: string;
    branchLabel?: string;
    locale?: "ar" | "en";
    ttlSeconds?: number;
    dob?: Date | null;
    phoneVerified?: boolean;
  }): Promise<{ token: string; jti: string } | null> {
    try {
      const elig = await this.evaluateQuietly(input);
      if (!elig?.eligible) return null;
      const secret = process.env.PATIENT_ACQUISITION_CLAIM_SECRET;
      if (!secret || secret.length < 16) {
        this.log.warn("marketplace acquisition mint skipped: claim secret not configured");
        return null;
      }
      const jti = `acq_${randomUUID()}`;
      const exp = Math.floor(Date.now() / 1000) + (input.ttlSeconds ?? 86_400 * 7);
      // Opaque binding only — never raw patientId / phone in the claim (engines refuse clinical/identity keys).
      const patientRef = createHash("sha256")
        .update(`acq-patient:${input.tenantId}:${input.patientId}`)
        .digest("hex");
      const patient = await this.prisma.patient.findFirst({
        where: { id: input.patientId, tenantId: input.tenantId, deletedAt: null },
        select: { phone: true },
      });
      const phone = (patient?.phone ?? "").trim();
      // Kiorly refuses an unbound claim, so no phone on file means no claim. Redeem matches the Passport verified phone to this hash.
      if (!phone) {
        this.log.warn("marketplace acquisition mint skipped: patient has no phone to bind the invitation to");
        return null;
      }
      const recipientBind = createHash("sha256").update(`acq-recipient:${input.orgRefHash}:${phone}`).digest("hex");
      const token = pma.mintActivationClaim(secret, {
        jti,
        exp,
        providerDisplayName: input.providerDisplayName,
        vertical: "CLINIC",
        marketCode: "EG",
        orgRef: input.orgRefHash,
        patientRef,
        recipientBind,
        locale: input.locale,
        branchLabel: input.branchLabel,
      });
      await this.prisma.auditLog.create({
        data: {
          tenantId: input.tenantId,
          action: "marketplace.acquisition.claim_minted",
          resource: "Patient",
          resourceId: input.patientId,
          patientId: input.patientId,
          metadata: { jti, patientRef, recipientBound: true, nextState: elig.nextState },
        },
      }).catch(() => undefined);
      return { token, jti };
    } catch (e) {
      this.log.warn(`marketplace acquisition mint skipped: ${(e as Error)?.message ?? e}`);
      return null;
    }
  }
}
