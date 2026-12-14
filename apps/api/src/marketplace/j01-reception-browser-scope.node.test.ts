/**
 * V6-013 / V6-014 maturity honesty (J01 L4).
 *
 * Covered elsewhere:
 * - L3 API reload-equivalent list: kx04-marketplace-booking.integration.test.ts
 * - L4 Clinic browser (synthetic marketplace bookingSource): apps/web/e2e/qa01-golden-flow.spec.ts
 *
 * Still BLOCKED for full J01 / L5–L6:
 * - Cross-product hold → confirm via marketplace stack (workspace 03-booking-golden.e2e.ts on joint TEST)
 * - DEPLOYED_TEST reception UI on live TEST tenant with production-like flags
 * - V6-065 full J01 suite on TEST (auth, flags, money path 1–21)
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("J01 reception browser scope (documentation)", () => {
  it("records local L4 ceiling vs blocked joint marketplace path", () => {
    const localL4 = ["qa01-golden-flow.spec.ts J01 describe", "kx04 integration API list"];
    const blocked = [
      "joint marketplace HTTP confirm without Clinic synthetic bookingSource",
      "03-booking-golden.e2e.ts on full stack",
      "DEPLOYED_TEST / TEST tenant signed-in J01 1–21",
    ];
    assert.ok(localL4.length >= 2);
    assert.ok(blocked.length >= 2);
  });
});