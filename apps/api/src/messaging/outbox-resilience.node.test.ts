/** F-03 pure helpers: horizon default and clamps, jittered capped backoff, parked phase, breaker half-open probe, bounded concurrency. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OutboxBreaker, outboxIsParked, outboxOrderKey, outboxPastHorizon, outboxResilienceConfig, outboxRetryDelayMs, runBounded } from "./outbox-resilience";

describe("F-03 outbox resilience helpers", () => {
  it("defaults: 72 h horizon, 300 s cap, concurrency 4; env is clamped, junk falls back", () => {
    const d = outboxResilienceConfig({});
    assert.equal(d.deadAfterMs, 72 * 3_600_000);
    assert.equal(d.backoffCapMs, 300_000);
    assert.equal(d.concurrency, 4);
    assert.equal(outboxResilienceConfig({ OUTBOX_DEAD_AFTER_MS: "1" }).deadAfterMs, 5 * 60_000, "a tiny horizon cannot recreate the 4-minute dead-letter");
    assert.equal(outboxResilienceConfig({ OUTBOX_DEAD_AFTER_MS: "abc" }).deadAfterMs, 72 * 3_600_000);
    assert.equal(outboxResilienceConfig({ OUTBOX_RECOVERY_CONCURRENCY: "999" }).concurrency, 16);
  });

  it("the old retry span (about 4 minutes) is far below the default horizon", () => {
    const cfg = outboxResilienceConfig({});
    let span = 0;
    for (let a = 1; a < cfg.maxFastAttempts; a += 1) span += Math.min(300_000, 1_000 * 2 ** a);
    assert.ok(span < 5 * 60_000 && cfg.deadAfterMs > 1000 * span);
  });

  it("backoff is capped, jittered inside [base/2, base], never zero; parked phase is slower", () => {
    const cfg = outboxResilienceConfig({});
    for (let a = 0; a < 40; a += 1) {
      const lo = outboxRetryDelayMs(a, cfg, () => 0);
      const hi = outboxRetryDelayMs(a, cfg, () => 0.999999);
      assert.ok(lo > 0 && hi >= lo);
      assert.ok(hi <= (outboxIsParked(a, cfg) ? cfg.parkedRetryMs : cfg.backoffCapMs));
    }
    assert.ok(outboxRetryDelayMs(8, cfg, () => 0.5) > outboxRetryDelayMs(7, cfg, () => 0.5) - 1);
    assert.notEqual(outboxRetryDelayMs(3, cfg, () => 0.1), outboxRetryDelayMs(3, cfg, () => 0.9), "jitter spreads a herd");
  });

  it("horizon runs from createdAt, or from the replay anchor when set", () => {
    const cfg = outboxResilienceConfig({});
    const t0 = new Date("2026-12-25T00:00:00Z");
    const at = (h: number) => t0.getTime() + h * 3_600_000;
    assert.equal(outboxPastHorizon({ createdAt: t0 }, at(71), cfg), false);
    assert.equal(outboxPastHorizon({ createdAt: t0 }, at(72), cfg), true);
    assert.equal(outboxPastHorizon({ createdAt: t0, horizonStartedAt: new Date(at(100)) }, at(150), cfg), false);
  });

  it("breaker opens after the threshold, allows exactly one probe after the cooldown, closes on success", () => {
    const cfg = { ...outboxResilienceConfig({}), breakerThreshold: 3, breakerCooldownMs: 1000 };
    const b = new OutboxBreaker(cfg);
    assert.ok(b.allow("KIORLY", 0));
    b.failure("KIORLY", 0); b.failure("KIORLY", 0);
    assert.ok(b.allow("KIORLY", 0));
    assert.equal(b.failure("KIORLY", 0), true);
    assert.equal(b.allow("KIORLY", 500), false);
    assert.equal(b.allow("KIORLY", 1000), true, "half-open probe");
    assert.equal(b.allow("KIORLY", 1000), false, "only one probe");
    b.failure("KIORLY", 1000);
    assert.equal(b.allow("KIORLY", 1500), false);
    assert.equal(b.allow("KIORLY", 2000), true);
    b.success("KIORLY");
    assert.ok(b.allow("KIORLY", 2000) && b.allow("KIORLY", 2000));
    assert.ok(b.allow("TENANT_WEBHOOK:x", 0), "targets are independent");
  });

  it("order key separates tenant, aggregate and target", () => {
    const a = { tenantId: "t", aggregateType: "A", aggregateId: "1", target: "KIORLY" };
    assert.notEqual(outboxOrderKey(a), outboxOrderKey({ ...a, target: "TENANT_WEBHOOK:h" }));
    assert.notEqual(outboxOrderKey(a), outboxOrderKey({ ...a, tenantId: "u" }));
  });

  it("runBounded never exceeds the limit and starts in order", async () => {
    let live = 0; let peak = 0; const started: number[] = [];
    await runBounded([0, 1, 2, 3, 4, 5, 6, 7], 3, async (i) => { started.push(i); live += 1; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 3)); live -= 1; });
    assert.equal(peak, 3);
    assert.deepEqual(started, [0, 1, 2, 3, 4, 5, 6, 7]);
  });
});
