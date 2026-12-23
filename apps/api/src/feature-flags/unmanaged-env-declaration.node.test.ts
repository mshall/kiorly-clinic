/**
 * D-C (founder directive 23 Dec 2026): "default ON never overrides a security, regulatory, clinical or launch gate".
 * The unmanaged unlock of launch-locked product flags applies ONLY when KIORLY_ENV / ENV_TAG declares a non-production test environment.
 * Pure, offline (stubbed Prisma). Synthetic data only.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { getFlagDefinition } from "./feature-flag-keys";
import { FeatureFlagsService } from "./feature-flags.service";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";
import { unmanagedUnlockEnvDeclared } from "./unmanaged-env-declaration";
import { DEFAULT_ON_PROVIDER_FLAGS, defaultOnFlagsWithRealProvider } from "./default-on-provider-guard";

const NINE_423 = [
  "clinic.free_forever_v1",
  "clinic.passport_portal_v1",
  "clinic.passport_signin_v1",
  "clinic.passport_identity_v1",
  "clinic.passport_consent_v1",
  "clinic.passport_v2_g2",
  "clinic.passport_v2_commerce_v1",
  "platform.i18n_fr",
  "platform.i18n_es",
];

/** Every launch-locked key that the unmanaged unlock opens (the 27 of the committed inventory plus anything added later). */
const UNLOCKED_LOCKED_KEYS = [...FeatureFlagsService.UNMANAGED_DEFAULT_ON].filter((k) => getFlagDefinition(k)?.launchLocked).sort();

function build(opts: { orgOff?: string[] } = {}) {
  const prisma = {
    kiorlyFlagSnapshot: { findUnique: async () => null, upsert: async () => {}, updateMany: async () => ({}) },
    kiorlyFlagAuditEvent: { create: async () => {} },
    tenant: {
      findUnique: async () => ({
        id: "t1",
        edition: "CLINIC",
        whatsAppRemindersEnabled: true,
        market: { code: "EG", featureFlags: [], featureDefaults: {} },
        tenantFeatureFlags: (opts.orgOff ?? []).map((flagKey) => ({ key: flagKey, enabled: false })),
      }),
      findMany: async () => [],
    },
    featureFlag: { findMany: async () => [] },
    tenantEntitlementOverride: { findMany: async () => [] },
  };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, { recordEvent: async () => {} } as never);
  return new FeatureFlagsService(prisma as never, { resolve: async () => ({ entitlements: { enterprise: true } }) } as never, snaps);
}

describe("D-C unmanaged unlock needs an explicit non-production test declaration", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    delete process.env.KIORLY_CONTROL_PLANE_URL;
    delete process.env.KIORLY_FLAGS_URL;
    delete process.env.KIORLY_ENV;
    delete process.env.ENV_TAG;
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("the committed set covers the nine #423 flags and at least 27 launch-locked flags", () => {
    for (const k of NINE_423) assert.ok(UNLOCKED_LOCKED_KEYS.includes(k), k);
    assert.ok(UNLOCKED_LOCKED_KEYS.length >= 27, `${UNLOCKED_LOCKED_KEYS.length}`);
  });

  it("declaration parser: test names unlock; missing, unknown, pilot, production, live and mixed declarations do not", () => {
    for (const v of ["test", "TEST", "demo", "local", "dev", "qa", "sandbox"]) assert.equal(unmanagedUnlockEnvDeclared({ KIORLY_ENV: v }), true, v);
    assert.equal(unmanagedUnlockEnvDeclared({ ENV_TAG: "test" }), true);
    for (const v of [undefined, "", "  ", "pilot", "clinic-live-pilot", "production", "prod", "live", "staging-prod", "unknown"]) assert.equal(unmanagedUnlockEnvDeclared({ KIORLY_ENV: v }), false, String(v));
    assert.equal(unmanagedUnlockEnvDeclared({ KIORLY_ENV: "test", ENV_TAG: "prod" }), false, "any production tag wins");
    assert.equal(unmanagedUnlockEnvDeclared({}), false);
  });

  it("declared test environment keeps the current defaults: every unlocked launch-locked flag is effective", async () => {
    process.env.KIORLY_ENV = "test";
    const svc = build();
    for (const k of UNLOCKED_LOCKED_KEYS) assert.equal((await svc.evaluate("t1", k)).effective, true, k);
  });

  for (const decl of [undefined, "pilot", "production"] as const) {
    it(`${decl ?? "undeclared"}: all unlocked launch-locked flags (incl. the nine #423 flags) stay CLOSED`, async () => {
      if (decl) process.env.KIORLY_ENV = decl;
      const svc = build();
      for (const k of UNLOCKED_LOCKED_KEYS) {
        const r = await svc.evaluate("t1", k);
        assert.equal(r.effective, false, k);
        assert.equal(r.source, "gate", k);
      }
      for (const k of NINE_423) assert.equal((await svc.evaluate("t1", k)).effective, false, k);
    });
  }

  it("ordinary (not launch-locked) flags are unaffected by the declaration", async () => {
    const svc = build();
    assert.equal((await svc.evaluate("t1", "clinic.ops_depth_v4")).effective, true);
  });

  it("launch-locked specialty templates stay hidden when undeclared and visible in a declared test environment", async () => {
    const svc = build();
    assert.equal(await svc.isSpecialtyTemplateVisible("t1", "clinic.specialty_templates.cardiology"), false);
    process.env.KIORLY_ENV = "test";
    assert.equal(await svc.isSpecialtyTemplateVisible("t1", "clinic.specialty_templates.cardiology"), true);
  });

  it("managed mode precedence is unchanged: a control plane URL keeps launch-locked closed even when a test env is declared", async () => {
    process.env.KIORLY_ENV = "test";
    process.env.KIORLY_CONTROL_PLANE_URL = "http://cp.test";
    const svc = build();
    for (const k of NINE_423) assert.equal((await svc.evaluate("t1", k)).effective, false, k);
  });

  it("emergency kill switch is unchanged: an explicit OFF still closes the flag in a declared test environment", async () => {
    process.env.KIORLY_ENV = "test";
    const svc = build({ orgOff: ["clinic.passport_portal_v1"] });
    const r = await svc.evaluate("t1", "clinic.passport_portal_v1");
    assert.equal(r.effective, false);
    assert.equal(r.source, "org");
  });

  it("the committed stacks: demo/test stack declares KIORLY_ENV, the live platform cell never does", () => {
    const stack = readFileSync(path.join(__dirname, "../../../../infra/src/kiorly-clinics-management-stack.ts"), "utf8");
    assert.match(stack, /isDemoEnv \? \[\{ name: "KIORLY_ENV", value: envSlug! \}\] : \[\]/);
    assert.doesNotMatch(stack, /name: "KIORLY_ENV", value: "(?!\$)/, "no unconditional KIORLY_ENV in the stack");
  });
});

describe("D-C provider-dependent flags that default ON require mock providers", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("the eight flags default ON in the registry (the guard has something to protect)", () => {
    for (const k of Object.keys(DEFAULT_ON_PROVIDER_FLAGS)) {
      const d = getFlagDefinition(k);
      assert.ok(d, k);
      assert.equal(d.launchLocked, false, `${k} defaults ON`);
    }
    assert.equal(Object.keys(DEFAULT_ON_PROVIDER_FLAGS).length, 8);
  });

  it("FAILS if any real (non-mock) provider is configured for them: default environment is all mock", () => {
    for (const k of Object.keys(process.env)) if (/^KIORLY_PROVIDER_MODE|^(PSP|PAYMENT|WHATSAPP|EMAIL|SMS|PUSH|MAPS|TURN)_MODE$/.test(k)) delete process.env[k];
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_API_TOKEN;
    assert.deepEqual(defaultOnFlagsWithRealProvider(), []);
  });

  it("detects a real PSP or a real WhatsApp provider (negative control)", () => {
    process.env.KIORLY_PROVIDER_MODE_PSP = "real";
    assert.deepEqual(defaultOnFlagsWithRealProvider(), ["card_payments", "clinic.kiorly_pay_deposits", "fawry", "instapay"]);
    delete process.env.KIORLY_PROVIDER_MODE_PSP;
    process.env.WHATSAPP_MODE = "real";
    assert.deepEqual(defaultOnFlagsWithRealProvider(), ["clinic.whatsapp_inbound", "nurse.family_updates", "patients.whatsapp_onboarding", "whatsapp_reminders"]);
  });
});
