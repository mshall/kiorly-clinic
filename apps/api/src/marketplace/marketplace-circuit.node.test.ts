import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { breakerFetch, marketplaceCircuitStats, MarketplaceCircuitOpenError, resetMarketplaceCircuitsForTests } from "./marketplace-circuit";

describe("marketplace non-essential call breaker", () => {
  beforeEach(() => {
    resetMarketplaceCircuitsForTests();
    process.env.KIORLY_MARKETPLACE_BREAKER_THRESHOLD = "3";
    process.env.KIORLY_MARKETPLACE_BREAKER_COOLDOWN_MS = "1000";
  });
  const fail = (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch;
  const ok = (async () => new Response("{}", { status: 200 })) as unknown as typeof fetch;

  it("opens after N failures, fails fast without calling the network, probes after the cooldown, closes on success", async () => {
    let t = 1_000_000;
    let calls = 0;
    const counting = ((...a: unknown[]) => { calls++; return (fail as (...x: unknown[]) => unknown)(...a); }) as unknown as typeof fetch;
    for (let i = 0; i < 3; i++) await assert.rejects(breakerFetch("EVIDENCE", "http://m.test/x", {}, { fetchImpl: counting, now: () => t }), /ECONNREFUSED/);
    assert.equal(marketplaceCircuitStats().EVIDENCE!.open, true);
    await assert.rejects(breakerFetch("EVIDENCE", "http://m.test/x", {}, { fetchImpl: counting, now: () => t }), MarketplaceCircuitOpenError);
    assert.equal(calls, 3, "an open circuit does not touch the network");
    t += 1500;
    const res = await breakerFetch("EVIDENCE", "http://m.test/x", {}, { fetchImpl: ok, now: () => t });
    assert.equal(res.status, 200);
    assert.equal(marketplaceCircuitStats().EVIDENCE!.open, false);
  });

  it("a 5xx counts as a failure but still reaches the caller; a 4xx is a success", async () => {
    const s500 = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
    for (let i = 0; i < 3; i++) assert.equal((await breakerFetch("STATEMENT", "http://m.test/x", {}, { fetchImpl: s500 })).status, 503);
    assert.equal(marketplaceCircuitStats().STATEMENT!.open, true);
    resetMarketplaceCircuitsForTests();
    const s404 = (async () => new Response("", { status: 404 })) as unknown as typeof fetch;
    for (let i = 0; i < 5; i++) await breakerFetch("STATEMENT", "http://m.test/x", {}, { fetchImpl: s404 });
    assert.equal(marketplaceCircuitStats().STATEMENT!.open, false);
  });

  it("ports are independent", async () => {
    for (let i = 0; i < 3; i++) await assert.rejects(breakerFetch("FRONT_DOOR", "http://m.test/x", {}, { fetchImpl: fail }));
    assert.equal((await breakerFetch("EVIDENCE", "http://m.test/x", {}, { fetchImpl: ok })).status, 200);
  });
});
