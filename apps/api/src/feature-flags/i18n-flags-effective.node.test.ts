/**
 * W61 — platform.i18n_fr / platform.i18n_es effective-value regression (KIORLY_I18N_FR_ES).
 *
 * Documented intent (Docs/FEATURE_FLAGS.md, gap register, _docs/control-center-recovery/PROGRESS_2026-12-17.md §A):
 * both Latin-locale flags are launch-locked (22 Dec 2026 founder sweep: unmanaged TEST deployments default them ON, a managed deployment still needs gate evidence); turning them on needs gate evidence recorded by the
 * founder in the Kiorly control plane, never an org-level switch and never a migration. The web hides a Latin locale
 * unless `/feature-flags/effective` reports `effective === true` for its key.
 *
 * This test drives the real `resolveFlag` and the real `FeatureFlagsService.evaluate` / `listForTenant` (the code path
 * behind `/feature-flags/effective`) with a minimal organisation fixture that has no explicit override at any layer.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getFlagDefinition } from "./feature-flag-keys";
import { resolveFlag } from "./feature-flag-resolution";
import { FeatureFlagsService } from "./feature-flags.service";
import type { FlagSnapshot, SnapshotFlag } from "./kiorly-flag-snapshot";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

// Model an unmanaged deployment regardless of the developer's .env.
delete process.env.KIORLY_CONTROL_PLANE_URL;
delete process.env.KIORLY_FLAGS_URL;

const I18N_KEYS = ["platform.i18n_fr", "platform.i18n_es"] as const;

/** Minimal organisation: EG market, no market/org flag rows, no explicit override at any layer. */
function tenantFixture(tenantFlags: { key: string; enabled: boolean }[] = []) {
  return {
    id: "t1",
    edition: "CLINIC",
    whatsAppRemindersEnabled: true,
    market: { code: "EG", featureFlags: [], featureDefaults: {} },
    tenantFeatureFlags: tenantFlags.map((f) => ({ key: f.key, enabled: f.enabled })),
  };
}

function snapshot(flags: SnapshotFlag[]): FlagSnapshot {
  return { product: "kiorly-clinic", version: 1, generatedAt: new Date().toISOString(), flags, signature: "x" };
}

/** A snapshot row as the Kiorly control plane would send it. */
function snapshotRow(key: string, over: Partial<SnapshotFlag> = {}): SnapshotFlag {
  return { key, class: "Launch-locked", scopes: ["global", "market", "org"], dependsOn: [], launchLocked: true, gateSatisfied: false, values: {}, ...over };
}

function service(opts: { snapshot?: FlagSnapshot; tenantFlags?: { key: string; enabled: boolean }[] } = {}) {
  const prisma = {
    tenant: { findUnique: async () => tenantFixture(opts.tenantFlags) },
    featureFlag: { findMany: async () => [] },
  };
  const ents = { resolve: async () => ({ entitlements: {} }) };
  const snaps = new MarketplaceFlagSnapshotService(prisma as never, {} as never);
  if (opts.snapshot) snaps.setSnapshotForTests(opts.snapshot);
  return new FeatureFlagsService(prisma as never, ents as never, snaps);
}

/** The pure resolver, fed the definition's own gating fields and no explicit value at any scope. */
function resolveFromDefinition(key: string) {
  const def = getFlagDefinition(key);
  assert.ok(def, `${key} is registered`);
  return resolveFlag({
    globalValue: null,
    marketValue: null,
    orgValue: null,
    planEntitled: true,
    launchLocked: def.launchLocked,
    gateSatisfied: false,
    parents: [],
  });
}

describe("W61 platform.i18n_fr / platform.i18n_es are launch-locked: OFF on a managed deployment until gate evidence, ON on unmanaged TEST (22 Dec 2026)", () => {
  for (const key of I18N_KEYS) {
    describe(key, () => {
      it("registry declares a Launch-locked flag with a founder gate", () => {
        const def = getFlagDefinition(key);
        assert.ok(def, `${key} is registered`);
        assert.equal(def.class, "Launch-locked", `${key} class (got ${def.class})`);
        assert.equal(def.launchLocked, true, `${key} launchLocked (got ${def.launchLocked})`);
        assert.ok(def.gate && def.gate.length > 0, `${key} gate must name the founder evidence (got ${def.gate})`);
        // ff01 invariant: launchLocked and gate are always declared together.
        assert.equal(def.launchLocked, def.gate != null, `${key} launchLocked/gate pair`);
      });

      it("pure resolveFlag with no override and no gate evidence is OFF (source gate)", () => {
        const res = resolveFromDefinition(key);
        assert.deepEqual(res, { effective: false, source: "gate", scope: "global" }, `${key} pure resolution was ${JSON.stringify(res)}`);
      });

      it("unmanaged (no snapshot, 22 Dec 2026 founder sweep): an org with no override evaluates ON", async () => {
        const s = service();
        const res = await s.evaluate("t1", key);
        assert.equal(res.effective, true, `${key} unmanaged effective was ${res.effective} (source ${res.source})`);
        assert.equal(await s.isEnabled("t1", key), true, `${key} unmanaged isEnabled`);
      });

      it("unmanaged: an explicit org OFF still closes it (the Control Center off/on switch keeps working)", async () => {
        const s = service({ tenantFlags: [{ key, enabled: false }] });
        const res = await s.evaluate("t1", key);
        assert.equal(res.effective, false, `${key} with org OFF: ${JSON.stringify(res)}`);
        assert.equal(res.source, "org", `${key} source was ${res.source}`);
      });

      it("managed snapshot that does not carry the flag: no override evaluates OFF", async () => {
        const s = service({ snapshot: snapshot([]) });
        const res = await s.evaluate("t1", key);
        assert.equal(s.isManaged(), true, "fixture is managed once a snapshot exists");
        assert.equal(res.effective, false, `${key} managed-without-row effective was ${res.effective} (source ${res.source})`);
        assert.equal(res.source, "gate", `${key} managed-without-row source was ${res.source}`);
      });

      it("managed snapshot: an explicit org OFF keeps it OFF; a founder-satisfied gate is what turns it ON", async () => {
        const s = service({ snapshot: snapshot([snapshotRow(key, { gateSatisfied: true, values: { orgs: { t1: "OFF" } } })]) });
        const r = await s.evaluate("t1", key);
        // Rule 3 (org OFF) is checked before rule 5 (gate) in resolveFlag.
        assert.equal(r.effective, false, `${key} explicit org OFF must win: ${JSON.stringify(r)}`);
        assert.equal(r.source, "org", `${key} source was ${r.source}`);

        const enabled = service({ snapshot: snapshot([snapshotRow(key, { gateSatisfied: true })]) });
        const e = await enabled.evaluate("t1", key);
        assert.equal(e.effective, true, `${key} with a recorded gate must be ON: ${JSON.stringify(e)}`);
        assert.equal(e.source, "default", `${key} enabled source was ${e.source}`);
      });

      it("what the web reads (/feature-flags/effective via listForTenant) reports effective:true unmanaged, false on a managed snapshot without gate evidence", async () => {
        const un = (await service().listForTenant("t1")).find((f) => f.key === key);
        assert.ok(un, `${key} is listed for the tenant (the web reads this list)`);
        assert.equal(un.effective, true, `${key} unmanaged listForTenant effective was ${un.effective} (source ${un.source})`);
        const managed = (await service({ snapshot: snapshot([]) }).listForTenant("t1")).find((f) => f.key === key);
        assert.equal(managed?.effective, false, `${key} managed without evidence`);
        assert.equal(managed?.source, "gate", `${key} managed source was ${managed?.source}`);
      });
    });
  }
});
