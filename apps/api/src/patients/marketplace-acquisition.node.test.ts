import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FLAG_CATALOGUE } from "@kiorly/contracts";
import { patientMarketplaceAcquisition as pma } from "@kiorly/engines";
import {
  MARKETPLACE_ACQUISITION_FLAG,
  MarketplaceAcquisitionService,
} from "./marketplace-acquisition.service";

describe("marketplace acquisition Clinic adapter (ADR-110)", () => {
  it("flag key matches contracts 1.79 launch-locked catalogue", () => {
    assert.equal(MARKETPLACE_ACQUISITION_FLAG, "patients.marketplace_acquisition");
    const row = FLAG_CATALOGUE.find((f) => f.key === MARKETPLACE_ACQUISITION_FLAG);
    assert.ok(row);
    assert.equal(row.product, "kiorly-clinic");
    assert.equal(row.launchLocked, true);
    assert.equal(row.class, "Launch-locked");
  });

  it("engines patientMarketplaceAcquisition is available and defaults disabled", () => {
    assert.equal(typeof pma.evaluateAcquisitionEligibility, "function");
    const r = pma.evaluateAcquisitionEligibility({
      config: pma.DEFAULT_ACQUISITION_CONFIG,
      marketCode: "EG",
      vertical: "CLINIC",
      contactVerified: true,
      messagingConsentForInviteChannel: true,
      priorInvitationCount: 0,
      patientOptedOut: false,
      alreadyLinkedToKiorly: false,
    });
    assert.equal(r.eligible, false);
    assert.ok(r.reasons.includes("ACQUISITION_DISABLED"));
  });

  it("evaluateQuietly returns null when the launch-locked flag is OFF (no invitations)", async () => {
    const flags = { isEnabled: async () => false };
    const prisma = {
      messagingConsent: { count: async () => {
        throw new Error("must not query consent when flag OFF");
      } },
      auditLog: { count: async () => 0, create: async () => {
        throw new Error("must not write audit when flag OFF");
      } },
    };
    const svc = new MarketplaceAcquisitionService(flags as never, prisma as never);
    const out = await svc.evaluateQuietly({
      tenantId: "t1",
      patientId: "p1",
      phoneVerified: true,
    });
    assert.equal(out, null);
  });

  it("afterLocalRegistration never throws when evaluate fails (fail-open for care)", async () => {
    const flags = {
      isEnabled: async () => {
        throw new Error("flags down");
      },
    };
    const svc = new MarketplaceAcquisitionService(flags as never, {} as never);
    assert.doesNotThrow(() => {
      svc.afterLocalRegistration({ tenantId: "t1", patientId: "p1" });
    });
    await new Promise((r) => setTimeout(r, 20));
  });

  it("mintActivationClaimQuietly returns null when flag OFF and never sends", async () => {
    const flags = { isEnabled: async () => false };
    const svc = new MarketplaceAcquisitionService(flags as never, {} as never);
    const out = await svc.mintActivationClaimQuietly({
      tenantId: "t1",
      patientId: "p1",
      providerDisplayName: "Nile Clinic",
      orgRefHash: "org_hash",
    });
    assert.equal(out, null);
  });

  it("engines 0.16 can mint and verify a PHI-free activation claim", () => {
    const secret = "clinic-unit-activation-secret!";
    const token = pma.mintActivationClaim(secret, {
      jti: "jti_clinic_1",
      exp: Math.floor(Date.now() / 1000) + 600,
      providerDisplayName: "Nile Clinic",
      vertical: "CLINIC",
      marketCode: "EG",
      orgRef: "org_hash",
    });
    const v = pma.verifyActivationClaim(secret, token);
    assert.equal(v.ok, true);
    assert.equal(pma.activationLandingView(v, false).status, "FEATURE_DISABLED");
  });
});

describe("invitation claims are bound and server-identified", () => {
  const secret = "clinic-unit-activation-secret!";
  const svcFor = (phone: string | null) => {
    const flags = { isEnabled: async () => true };
    const prisma = {
      messagingConsent: { count: async () => 1 },
      auditLog: { count: async () => 0, create: async () => ({}) },
      patient: { findFirst: async () => ({ phone }) },
    };
    return new MarketplaceAcquisitionService(flags as never, prisma as never);
  };
  const mint = (svc: MarketplaceAcquisitionService) =>
    svc.mintActivationClaimQuietly({ tenantId: "t1", patientId: "p1", providerDisplayName: "Nile Clinic", orgRefHash: "org_hash", phoneVerified: true, dob: new Date("1990-01-01") });

  it("mints a recipient-bound claim with a unique jti, and nothing when there is no phone", async () => {
    const prior = process.env.PATIENT_ACQUISITION_CLAIM_SECRET;
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
    try {
      const a = await mint(svcFor("+201000000001"));
      const b = await mint(svcFor("+201000000001"));
      assert.ok(a && b);
      assert.notEqual(a.jti, b.jti);
      const v = pma.verifyActivationClaim(secret, a.token);
      assert.equal(v.ok, true);
      assert.match((v as { payload: { recipientBind?: string } }).payload.recipientBind ?? "", /^[0-9a-f]{64}$/);
      assert.equal(await mint(svcFor(null)), null);
    } finally {
      if (prior === undefined) delete process.env.PATIENT_ACQUISITION_CLAIM_SECRET;
      else process.env.PATIENT_ACQUISITION_CLAIM_SECRET = prior;
    }
  });
});
