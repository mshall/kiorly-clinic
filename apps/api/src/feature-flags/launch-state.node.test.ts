/**
 * Launch day: the live pilot opens launch-locked flags ONLY through a signed launch state (release evaluator verdict + founder approval).
 * MFA-gated flags stay human-only. Offline, synthetic keys.
 */
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, beforeEach, describe, it } from "node:test";
import { getFlagDefinition } from "./feature-flag-keys";
import { FeatureFlagsService } from "./feature-flags.service";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";
import { canonicalLaunchState, isMfaGatedFlag, launchStateOpen, setLaunchStateSourceForTests, verifyLaunchState, type LaunchState } from "./launch-state";

const SHA = "a".repeat(40);
const NOW = Date.parse("2026-12-30T00:00:00Z");
const gates = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`G${String(i + 1).padStart(2, "0")}`, "PASS"]));
const base: LaunchState = { version: 1, candidateId: "c1", target: "clinic-live-pilot", repo: "kiorly-clinic", sha: SHA, verdict: "ELIGIBLE_FOR_FOUNDER_REVIEW", gates, founderApproved: true, issuedAtUtc: "2026-12-29T00:00:00Z", expiresAtUtc: "2027-01-30T00:00:00Z" };
const kp = generateKeyPairSync("ed25519");
const other = generateKeyPairSync("ed25519");
const pem = kp.publicKey.export({ type: "spki", format: "pem" }) as string;
const signed = (s: LaunchState, key = kp.privateKey) => ({ state: s, signature: sign(null, Buffer.from(canonicalLaunchState(s)), key).toString("base64") });
const ctx = { now: NOW, buildSha: SHA };

const LOCKED = [...FeatureFlagsService.UNMANAGED_DEFAULT_ON].filter((k) => getFlagDefinition(k)?.launchLocked).sort();
const MFA = LOCKED.filter((k) => isMfaGatedFlag(getFlagDefinition(k)!));
const NON_MFA = LOCKED.filter((k) => !MFA.includes(k));

function build() {
  const prisma = {
    kiorlyFlagSnapshot: { findUnique: async () => null, upsert: async () => {}, updateMany: async () => ({}) },
    kiorlyFlagAuditEvent: { create: async () => {} },
    tenant: { findUnique: async () => ({ id: "t1", edition: "CLINIC", whatsAppRemindersEnabled: true, market: { code: "EG", featureFlags: [], featureDefaults: {} }, tenantFeatureFlags: [{ key: "clinic.free_forever_v1", enabled: false }] }), findMany: async () => [] },
    featureFlag: { findMany: async () => [] },
    tenantEntitlementOverride: { findMany: async () => [] },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, { recordEvent: async () => {} } as never);
  return new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: { enterprise: true } }) } as never, snaps);
}

describe("signed launch state verification", () => {
  it("accepts a valid, current, signed state for this exact build", () => assert.equal(verifyLaunchState(signed(base), pem, ctx), true));
  it("rejects: no file, no key, wrong key, tampered state, bad signature", () => {
    assert.equal(verifyLaunchState(null, pem, ctx), false);
    assert.equal(verifyLaunchState(signed(base), null, ctx), false);
    assert.equal(verifyLaunchState(signed(base, other.privateKey), pem, ctx), false);
    const f = signed(base);
    assert.equal(verifyLaunchState({ ...f, state: { ...f.state, expiresAtUtc: "2099-01-01T00:00:00Z" } }, pem, ctx), false);
    assert.equal(verifyLaunchState({ ...f, signature: "AAAA" }, pem, ctx), false);
  });
  it("rejects every semantic failure even when correctly signed", () => {
    for (const bad of [
      { ...base, verdict: "NO_GO" },
      { ...base, founderApproved: false },
      { ...base, gates: { ...gates, G07: "BLOCKED" } },
      { ...base, gates: { ...gates, G20: "NOT_RUN" } },
      { ...base, gates: Object.fromEntries(Object.entries(gates).slice(0, 19)) },
      { ...base, target: "kx-test" },
      { ...base, repo: "kiorly-marketplace" },
      { ...base, expiresAtUtc: "2026-12-29T12:00:00Z" },
      { ...base, issuedAtUtc: "2027-01-01T00:00:00Z" },
      { ...base, sha: "b".repeat(40) },
    ]) assert.equal(verifyLaunchState(signed(bad as LaunchState), pem, ctx), false, JSON.stringify(bad).slice(0, 80));
    assert.equal(verifyLaunchState(signed(base), pem, { now: NOW, buildSha: undefined }), false);
    assert.equal(verifyLaunchState(signed(base), pem, { now: NOW, buildSha: "b".repeat(40) }), false, "state is bound to the build sha");
  });
});

describe("live pilot flag evaluation with and without a launch state", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.NODE_ENV = "test";
    delete process.env.KIORLY_ENV;
    delete process.env.ENV_TAG;
    delete process.env.KIORLY_CONTROL_PLANE_URL;
    process.env.WEB_BUILD_ID = SHA;
  });
  afterEach(() => {
    process.env.NODE_ENV = "test";
    setLaunchStateSourceForTests(null);
    process.env = { ...saved };
  });

  it("MFA-gated flags exist in the unlocked set (the rule has something to protect)", () => assert.ok(MFA.length >= 8 && NON_MFA.length >= 1, `${MFA.length}/${NON_MFA.length}`));

  it("no launch state (default source, no file in the image): every locked flag closed on live", async () => {
    const svc = build();
    assert.equal(launchStateOpen(), false);
    for (const k of LOCKED) assert.equal((await svc.evaluate("t1", k)).effective, false, k);
  });

  it("valid signed state: non-MFA locked flags open; MFA-gated flags stay closed (human-only)", async () => {
    setLaunchStateSourceForTests(() => ({ file: signed({ ...base, expiresAtUtc: "2999-01-01T00:00:00Z", issuedAtUtc: "2026-12-01T00:00:00Z" }), publicKeyPem: pem }));
    const svc = build();
    assert.equal(launchStateOpen(), true);
    for (const k of NON_MFA) if (k !== "clinic.free_forever_v1") assert.equal((await svc.evaluate("t1", k)).effective, true, k);
    for (const k of MFA) assert.equal((await svc.evaluate("t1", k)).effective, false, `${k} must stay human-only`);
  });

  it("kill switch: explicit OFF still closes a flag the launch state opened", async () => {
    setLaunchStateSourceForTests(() => ({ file: signed({ ...base, expiresAtUtc: "2999-01-01T00:00:00Z", issuedAtUtc: "2026-12-01T00:00:00Z" }), publicKeyPem: pem }));
    const svc = build();
    const r = await svc.evaluate("t1", "clinic.free_forever_v1");
    assert.equal(r.effective, false);
    assert.equal(r.source, "org");
  });

  it("an invalid state (wrong key) changes nothing", async () => {
    setLaunchStateSourceForTests(() => ({ file: signed({ ...base, expiresAtUtc: "2999-01-01T00:00:00Z", issuedAtUtc: "2026-12-01T00:00:00Z" }, other.privateKey), publicKeyPem: pem }));
    const svc = build();
    for (const k of LOCKED) assert.equal((await svc.evaluate("t1", k)).effective, false, k);
  });

  it("no environment variable can open the live pilot or swap the source", () => {
    process.env.NODE_ENV = "production";
    assert.throws(() => setLaunchStateSourceForTests(() => ({ file: signed(base), publicKeyPem: pem })), /NODE_ENV=test/);
    for (const v of ["KIORLY_LAUNCH_STATE", "LAUNCH_STATE_PATH", "KIORLY_LAUNCH_OPEN"]) process.env[v] = "1";
    assert.equal(launchStateOpen(), false);
  });
});
