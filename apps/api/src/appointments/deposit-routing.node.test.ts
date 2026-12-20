import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { routeDeposit } from "./deposit-routing";

describe("deposit checkout routing (Kiorly Pay contract)", () => {
  it("Kiorly Pay first when a checkout host is configured and the circuit is closed", () => {
    const r = routeDeposit({ kiorlyPayConfigured: true });
    assert.equal(r.destination, "KIORLY_PAY"); assert.deepEqual(r.decision.order, ["KIORLY_PAY", "CLINIC"]);
  });
  it("not configured: the clinic page, with the reason recorded", () => {
    const r = routeDeposit({ kiorlyPayConfigured: false });
    assert.equal(r.destination, "CLINIC"); assert.deepEqual(r.decision.excluded, [{ psp: "KIORLY_PAY", reason: "DISABLED" }]);
  });
  it("failover: an open circuit routes to the clinic page", () => {
    const r = routeDeposit({ kiorlyPayConfigured: true, kiorlyPayAvailable: false });
    assert.equal(r.destination, "CLINIC"); assert.deepEqual(r.decision.excluded, [{ psp: "KIORLY_PAY", reason: "UNAVAILABLE" }]);
  });
  it("the organisation's explicit preference wins over the market order", () => {
    assert.equal(routeDeposit({ kiorlyPayConfigured: true, orgPreference: "CLINIC" }).destination, "CLINIC");
    assert.equal(routeDeposit({ kiorlyPayConfigured: true, orgPreference: "KIORLY_PAY" }).destination, "KIORLY_PAY");
  });
  it("a preference for an unavailable destination never routes to it", () => {
    assert.equal(routeDeposit({ kiorlyPayConfigured: false, orgPreference: "KIORLY_PAY" }).destination, "CLINIC");
  });
  it("the clinic page is the floor: a deposit can always be routed", () => {
    const r = routeDeposit({ kiorlyPayConfigured: false, kiorlyPayAvailable: false });
    assert.equal(r.destination, "CLINIC");
  });
});
