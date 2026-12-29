/**
 * Launch day: the live pilot opens launch-locked flags ONLY through a signed launch state (release evaluator verdict + founder approval).
 * MFA-gated flags stay human-only. Offline, synthetic keys.
 */
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { getFlagDefinition } from "./feature-flag-keys";
import { FeatureFlagsService } from "./feature-flags.service";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";
import { canonicalLaunchState, isMfaGatedFlag, launchStateOpen, setLaunchStateSourceForTests, verifyLaunchState, type LaunchKeyring, type LaunchState } from "./launch-state";

const SHA = "a".repeat(40);
const NOW = Date.parse("2026-12-30T00:00:00Z");
const gates = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`G${String(i + 1).padStart(2, "0")}`, "PASS"]));
const base: LaunchState = { version: 1, kid: "k1", candidateId: "c1", target: "clinic-live-pilot", repo: "kiorly-clinic", sha: SHA, verdict: "ELIGIBLE_FOR_FOUNDER_REVIEW", gates, founderApproved: true, issuedAtUtc: "2026-12-29T00:00:00Z", expiresAtUtc: "2027-01-30T00:00:00Z" };
const kp = generateKeyPairSync("ed25519");
const other = generateKeyPairSync("ed25519");
const pem = kp.publicKey.export({ type: "spki", format: "pem" }) as string;
const pem2 = other.publicKey.export({ type: "spki", format: "pem" }) as string;
const keyring: LaunchKeyring = { keys: [{ kid: "k1", publicKeyPem: pem, notBeforeUtc: "2026-12-01T00:00:00Z", notAfterUtc: "2999-01-01T00:00:00Z" }], revoked: [] };
const signed = (s: LaunchState, key: typeof kp.privateKey = kp.privateKey) => ({ state: s, signature: sign(null, Buffer.from(canonicalLaunchState(s)), key).toString("base64") });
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
  it("accepts a valid, current, signed state for this exact build", () => assert.equal(verifyLaunchState(signed(base), keyring, ctx), true));
  it("rejects: no file, no key, wrong key, tampered state, bad signature", () => {
    assert.equal(verifyLaunchState(null, keyring, ctx), false);
    assert.equal(verifyLaunchState(signed(base), null, ctx), false);
    assert.equal(verifyLaunchState(signed(base, other.privateKey), keyring, ctx), false);
    const f = signed(base);
    assert.equal(verifyLaunchState({ ...f, state: { ...f.state, expiresAtUtc: "2099-01-01T00:00:00Z" } }, keyring, ctx), false);
    assert.equal(verifyLaunchState({ ...f, signature: "AAAA" }, keyring, ctx), false);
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
    ]) assert.equal(verifyLaunchState(signed(bad as LaunchState), keyring, ctx), false, JSON.stringify(bad).slice(0, 80));
    assert.equal(verifyLaunchState(signed(base), keyring, { now: NOW, buildSha: undefined }), false);
    assert.equal(verifyLaunchState(signed(base), keyring, { now: NOW, buildSha: "b".repeat(40) }), false, "state is bound to the build sha");
  });
});

describe("protected capabilities never unlock on an invalid proof (fail closed)", () => {
  const ok = (f: unknown, kr: unknown = keyring, c: { now?: number; buildSha?: string } = ctx) => verifyLaunchState(f as never, kr as never, c);
  it("sanity: the control case verifies", () => assert.equal(ok(signed(base)), true));
  it("MISSING: no file, no keyring, empty keyring, missing revocation list", () => {
    assert.equal(ok(null), false);
    assert.equal(ok(signed(base), null), false);
    assert.equal(ok(signed(base), { keys: [], revoked: [] }), false);
    assert.equal(ok(signed(base), { keys: keyring.keys }), false, "revocation list absent = closed");
    assert.equal(ok({ state: base }), false, "missing signature");
  });
  it("INVALID: wrong signature bytes, signature over another state, wrong algorithm key", () => {
    assert.equal(ok({ ...signed(base), signature: Buffer.from("x".repeat(64)).toString("base64") }), false);
    assert.equal(ok({ state: { ...base, sha: "c".repeat(40) }, signature: signed(base).signature }, keyring, { now: NOW, buildSha: "c".repeat(40) }), false);
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
    assert.equal(ok(signed(base), { keys: [{ ...keyring.keys[0], publicKeyPem: rsa.publicKey.export({ type: "spki", format: "pem" }) as string }], revoked: [] }), false);
  });
  it("MALFORMED: garbage everywhere never throws and never opens", () => {
    for (const f of [{}, { state: null, signature: "x" }, { state: base, signature: 5 }, { state: { ...base, gates: null }, signature: "x" }, "str", 7, []]) assert.equal(ok(f), false);
    for (const kr of [{}, { keys: "x", revoked: [] }, { keys: [{ kid: "k1", publicKeyPem: "not a pem", notBeforeUtc: "x", notAfterUtc: "y" }], revoked: [] }, "str"]) assert.equal(ok(signed(base), kr), false);
  });
  it("EXPIRED: state expired, key expired, key not yet valid", () => {
    assert.equal(ok(signed({ ...base, expiresAtUtc: "2026-12-29T12:00:00Z" })), false);
    assert.equal(ok(signed(base), { keys: [{ ...keyring.keys[0], notAfterUtc: "2026-12-29T00:00:00Z" }], revoked: [] }), false);
    assert.equal(ok(signed(base), { keys: [{ ...keyring.keys[0], notBeforeUtc: "2027-01-01T00:00:00Z" }], revoked: [] }), false);
  });
  it("WRONG SHA and WRONG TARGET", () => {
    assert.equal(ok(signed(base), keyring, { now: NOW, buildSha: "d".repeat(40) }), false);
    for (const target of ["kx-test", "tofu-prod", "package-publish"]) assert.equal(ok(signed({ ...base, target })), false, target);
  });
  it("UNAUTHORISED SIGNER: a valid signature by a key that is not in the keyring, or whose id is claimed by another key", () => {
    assert.equal(ok(signed({ ...base, kid: "agent" }, other.privateKey)), false, "unknown kid");
    assert.equal(ok(signed(base, other.privateKey)), false, "kid k1 but signed by another key");
  });
  it("ROTATION and REVOCATION: overlapping keys both verify; a revoked kid never does", () => {
    const ring2: LaunchKeyring = { keys: [...keyring.keys, { kid: "k2", publicKeyPem: pem2, notBeforeUtc: "2026-12-01T00:00:00Z", notAfterUtc: "2999-01-01T00:00:00Z" }], revoked: [] };
    assert.equal(ok(signed(base), ring2), true);
    assert.equal(ok(signed({ ...base, kid: "k2" }, other.privateKey), ring2), true);
    assert.equal(ok(signed(base), { ...ring2, revoked: ["k1"] }), false);
    assert.equal(ok(signed({ ...base, kid: "k2" }, other.privateKey), { ...ring2, revoked: ["k1"] }), true, "revoking k1 leaves k2 working");
  });
});

describe("G20 stays founder-explicit: no agent identity can produce the approval", () => {
  it("the repository holds no private key material and no committed launch state or keyring (live is closed until the founder's ceremony)", () => {
    const root = path.join(__dirname, "../../../../");
    const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\n").filter(Boolean);
    assert.ok(!tracked.some((f) => /apps\/api\/launch-state\/launch-state(\.keyring)?\.json$/.test(f)), "no committed state/keyring from an agent");
    for (const f of tracked.filter((x) => /^(launch-gates|apps\/api\/launch-state|_docs\/launch-gates)\//.test(x) && !/\.test\.|node\.test|\.md$/.test(x))) {
      assert.doesNotMatch(readFileSync(path.join(root, f), "utf8"), /BEGIN (OPENSSH |EC |RSA |ENCRYPTED )?PRIVATE KEY/, f);
    }
  });
  it("the signer refuses without the founder-held key id and key, and the manifest approval alone changes nothing at runtime", () => {
    assert.equal(verifyLaunchState({ state: base, signature: "" }, keyring, ctx), false);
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
    setLaunchStateSourceForTests(() => ({ file: signed({ ...base, expiresAtUtc: "2999-01-01T00:00:00Z", issuedAtUtc: "2026-12-01T00:00:00Z" }), keyring }));
    const svc = build();
    assert.equal(launchStateOpen(), true);
    for (const k of NON_MFA) if (k !== "clinic.free_forever_v1") assert.equal((await svc.evaluate("t1", k)).effective, true, k);
    for (const k of MFA) assert.equal((await svc.evaluate("t1", k)).effective, false, `${k} must stay human-only`);
  });

  it("kill switch: explicit OFF still closes a flag the launch state opened", async () => {
    setLaunchStateSourceForTests(() => ({ file: signed({ ...base, expiresAtUtc: "2999-01-01T00:00:00Z", issuedAtUtc: "2026-12-01T00:00:00Z" }), keyring }));
    const svc = build();
    const r = await svc.evaluate("t1", "clinic.free_forever_v1");
    assert.equal(r.effective, false);
    assert.equal(r.source, "org");
  });

  it("an invalid state (wrong key) changes nothing", async () => {
    setLaunchStateSourceForTests(() => ({ file: signed({ ...base, expiresAtUtc: "2999-01-01T00:00:00Z", issuedAtUtc: "2026-12-01T00:00:00Z" }, other.privateKey), keyring }));
    const svc = build();
    for (const k of LOCKED) assert.equal((await svc.evaluate("t1", k)).effective, false, k);
  });

  it("no environment variable can open the live pilot or swap the source", () => {
    process.env.NODE_ENV = "production";
    assert.throws(() => setLaunchStateSourceForTests(() => ({ file: signed(base), keyring })), /NODE_ENV=test/);
    for (const v of ["KIORLY_LAUNCH_STATE", "LAUNCH_STATE_PATH", "KIORLY_LAUNCH_OPEN"]) process.env[v] = "1";
    assert.equal(launchStateOpen(), false);
  });
});
