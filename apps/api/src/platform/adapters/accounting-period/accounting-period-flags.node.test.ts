import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_ACCOUNTING_FLAGS, effectiveGuardMode, readAccountingFlags, resolveGuardModeFor } from "./accounting-period-flags";

describe("accounting guard mode resolution (contracts 2.24.0 resolveAccountingGuardMode)", () => {
  it("default flags + no tenant setting = SHADOW; ENFORCE needs engine + enforce flag + explicit tenant ENFORCE", () => {
    assert.equal(effectiveGuardMode(DEFAULT_ACCOUNTING_FLAGS), "SHADOW");
    assert.equal(effectiveGuardMode(DEFAULT_ACCOUNTING_FLAGS, "SHADOW"), "SHADOW");
    assert.equal(effectiveGuardMode(DEFAULT_ACCOUNTING_FLAGS, "ENFORCE"), "ENFORCE");
    assert.equal(effectiveGuardMode({ ...DEFAULT_ACCOUNTING_FLAGS, enforceFlag: false }, "ENFORCE"), "SHADOW");
    assert.equal(effectiveGuardMode({ ...DEFAULT_ACCOUNTING_FLAGS, shadow: false }, "ENFORCE"), "ENFORCE");
    assert.equal(effectiveGuardMode({ ...DEFAULT_ACCOUNTING_FLAGS, shadow: false }), "OFF");
    assert.equal(effectiveGuardMode({ ...DEFAULT_ACCOUNTING_FLAGS, shadow: false }, "SHADOW"), "OFF");
  });

  it("engine flag OFF always restores OFF (today's behaviour), whatever the other flags say", () => {
    assert.equal(effectiveGuardMode({ engine: false, shadow: true, enforceFlag: true, reopenWorkflow: true }, "ENFORCE"), "OFF");
    assert.equal(effectiveGuardMode({ engine: false, shadow: true, enforceFlag: false, reopenWorkflow: false }), "OFF");
  });

  it("shadow flag OFF never enforces without the engine; enforce flag OFF never enforces", () => {
    assert.equal(effectiveGuardMode({ engine: true, shadow: false, enforceFlag: false, reopenWorkflow: true }, "ENFORCE"), "OFF");
    assert.equal(effectiveGuardMode({ engine: true, shadow: true, enforceFlag: false, reopenWorkflow: true }, "ENFORCE"), "SHADOW");
  });

  const fakeDb = (opts: { globals?: Record<string, boolean>; tenant?: Record<string, boolean>; policy?: string | null }) => ({
    featureFlag: { findMany: async () => Object.entries(opts.globals ?? {}).map(([key, enabled]) => ({ key, enabled })) },
    tenantFeatureFlag: { findMany: async () => Object.entries(opts.tenant ?? {}).map(([key, enabled]) => ({ key, enabled })) },
    accountingPolicy: { findFirst: async () => (opts.policy ? { guardMode: opts.policy } : null) },
  });

  it("absent rows mean the contracts default ON; global OFF wins; tenant row overrides; tenant policy ENFORCE is explicit only", async () => {
    const defaults = await readAccountingFlags(fakeDb({}) as never, "t1");
    assert.deepEqual(defaults, { engine: true, shadow: true, enforceFlag: true, reopenWorkflow: true });

    const globalOff = await readAccountingFlags(fakeDb({ globals: { "accounting.period_engine_v1": false }, tenant: { "accounting.period_engine_v1": true } }) as never, "t1");
    assert.equal(globalOff.engine, false);

    const tenantOff = await readAccountingFlags(fakeDb({ tenant: { "accounting.period_guard_enforce": false } }) as never, "t1");
    assert.equal(tenantOff.enforceFlag, false);

    const shadow = await resolveGuardModeFor(fakeDb({}) as never, "t1", "clinic1");
    assert.equal(shadow.mode, "SHADOW");
    assert.equal(shadow.tenantGuardMode, undefined);

    const enforce = await resolveGuardModeFor(fakeDb({ policy: "ENFORCE" }) as never, "t1", "clinic1");
    assert.equal(enforce.mode, "ENFORCE");
    assert.equal(enforce.tenantGuardMode, "ENFORCE");

    const blocked = await resolveGuardModeFor(fakeDb({ policy: "ENFORCE", tenant: { "accounting.period_guard_enforce": false } }) as never, "t1", "clinic1");
    assert.equal(blocked.mode, "SHADOW");
  });
});
