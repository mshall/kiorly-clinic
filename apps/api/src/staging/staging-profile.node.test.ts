import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { assertSalesDemoResetAllowed } from "./staging-profile";

const KEYS = ["NODE_ENV", "KIORLY_ENV", "ENV_TAG", "ALLOW_DEMO_RESET"] as const;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
function set(v: Partial<Record<(typeof KEYS)[number], string>>) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, v);
}
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("assertSalesDemoResetAllowed fails closed (W598 A-04)", () => {
  it("refuses a declared production environment even with the override", () => {
    set({ KIORLY_ENV: "prod", ALLOW_DEMO_RESET: "true", NODE_ENV: "development" });
    assert.throws(() => assertSalesDemoResetAllowed(), /declared "prod"/);
    set({ ENV_TAG: "live", ALLOW_DEMO_RESET: "true" });
    assert.throws(() => assertSalesDemoResetAllowed(), /declared "live"/);
  });
  it("refuses when nothing declares the environment (NODE_ENV unset)", () => {
    set({});
    assert.throws(() => assertSalesDemoResetAllowed(), /disabled in production or when the environment is undeclared/);
  });
  it("refuses NODE_ENV=production without staging or the explicit override", () => {
    set({ NODE_ENV: "production" });
    assert.throws(() => assertSalesDemoResetAllowed(), /disabled in production/);
  });
  it("W598: NODE_ENV=production plus ALLOW_DEMO_RESET with nothing declared is refused (override is not a declaration)", () => {
    set({ NODE_ENV: "production", ALLOW_DEMO_RESET: "true" });
    assert.throws(() => assertSalesDemoResetAllowed(), /undeclared/);
    set({ ALLOW_DEMO_RESET: "true" });
    assert.throws(() => assertSalesDemoResetAllowed(), /undeclared/);
  });
  it("refuses an unknown declared name even with the override, and mixed prod/non-prod declarations", () => {
    set({ KIORLY_ENV: "pilot", ALLOW_DEMO_RESET: "true" });
    assert.throws(() => assertSalesDemoResetAllowed(), /declared "pilot"/);
    set({ KIORLY_ENV: "staging", ENV_TAG: "prod", ALLOW_DEMO_RESET: "true" });
    assert.throws(() => assertSalesDemoResetAllowed(), /declared "prod"/);
  });
  it("still allows declared staging, a declared non-prod name with the override, and development or test", () => {
    set({ NODE_ENV: "production", KIORLY_ENV: "staging" });
    assert.doesNotThrow(() => assertSalesDemoResetAllowed());
    set({ NODE_ENV: "production", KIORLY_ENV: "demo", ALLOW_DEMO_RESET: "true" });
    assert.doesNotThrow(() => assertSalesDemoResetAllowed());
    set({ NODE_ENV: "development" });
    assert.doesNotThrow(() => assertSalesDemoResetAllowed());
    set({ NODE_ENV: "test" });
    assert.doesNotThrow(() => assertSalesDemoResetAllowed());
  });

  it("W626: a production-class ENV_TAG next to KIORLY_ENV=staging is refused (PR 723 F1), with or without the override", () => {
    for (const tag of ["pilot", "prod-eu", "production-eu", "prod1", "prodeu", "live2", "pilot1", " PILOT ", "prd"]) {
      set({ NODE_ENV: "production", KIORLY_ENV: "staging", ENV_TAG: tag });
      assert.throws(() => assertSalesDemoResetAllowed(), /refused: environment is declared/, `ENV_TAG=${tag}`);
      set({ NODE_ENV: "production", KIORLY_ENV: "staging", ENV_TAG: tag, ALLOW_DEMO_RESET: "true" });
      assert.throws(() => assertSalesDemoResetAllowed(), /refused: environment is declared/, `ENV_TAG=${tag} + override`);
      set({ KIORLY_ENV: tag, ENV_TAG: "staging" });
      assert.throws(() => assertSalesDemoResetAllowed(), /refused/, `KIORLY_ENV=${tag}`);
    }
  });
  it("W626: non-production look-alikes (staging, preprod, product-lab) are not mistaken for production", () => {
    set({ NODE_ENV: "production", KIORLY_ENV: "staging", ENV_TAG: "staging" });
    assert.doesNotThrow(() => assertSalesDemoResetAllowed());
    set({ NODE_ENV: "production", KIORLY_ENV: "staging", ENV_TAG: "preprod" });
    assert.doesNotThrow(() => assertSalesDemoResetAllowed());
    set({ NODE_ENV: "production", KIORLY_ENV: "staging", ENV_TAG: "product-lab" });
    assert.doesNotThrow(() => assertSalesDemoResetAllowed());
  });
});
