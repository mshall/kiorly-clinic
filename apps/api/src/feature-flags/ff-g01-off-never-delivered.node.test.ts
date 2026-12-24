/* G01 flags lane: an OFF feature is never reported as delivered to users.
   Guard for the "never mark an OFF feature as delivered" prohibition. Delivery wording in any readiness or scorecard output must come from
   `deliveryStatus` / `auditDeliveryClaims` (flag-delivery-claim.ts), which derive it from the effective flag state in the flag inventory, never from "built" or "merged".
   Evidence: FIXTURE_TESTED on the code-default inventory (live TEST and live Clinic effective states stay UNVERIFIED: they need the control plane). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildInventory, type InventoryRow } from "./flag-inventory";
import { auditDeliveryClaims, deliveredKeys, deliveryStatus, effectiveState, type DeliveryEnv } from "./flag-delivery-claim";

const ENVS: DeliveryEnv[] = ["UNMANAGED_TEST", "MANAGED_NO_EVIDENCE"];
const inv = buildInventory();
const rows = inv.rows;
const off = (env: DeliveryEnv) => rows.filter((r) => effectiveState(r, env) === "OFF");

describe("an OFF feature is never reported as delivered", () => {
  it("the inventory has both ON and OFF rows, so the checks below are not vacuous", () => {
    for (const env of ENVS) {
      assert.ok(off(env).length > 0, `${env}: expected at least one OFF flag`);
      assert.ok(rows.some((r) => effectiveState(r, env) === "ON"), `${env}: expected at least one ON flag`);
    }
  });

  it("no OFF flag has delivery status DELIVERED, in either environment", () => {
    for (const env of ENVS) for (const r of off(env)) assert.notEqual(deliveryStatus(r, env), "DELIVERED", `${env} ${r.key}`);
  });

  it("every ON flag is DELIVERED and the delivered list is exactly the ON set", () => {
    for (const env of ENVS) {
      const on = rows.filter((r) => effectiveState(r, env) === "ON").map((r) => r.key).sort();
      assert.deepEqual(deliveredKeys(rows, env), on);
    }
  });

  it("launch-locked flags are never delivered while the managed deployment has no gate evidence", () => {
    for (const r of rows.filter((x) => x.launchLocked)) assert.notEqual(deliveryStatus(r, "MANAGED_NO_EVIDENCE"), "DELIVERED", r.key);
  });

  it("the delivered count equals the inventory's own effective-ON count (report and inventory cannot drift)", () => {
    assert.equal(deliveredKeys(rows, "UNMANAGED_TEST").length, inv.counts.effectiveOnUnmanagedTest);
  });

  it("a delivery claim for any OFF flag is rejected", () => {
    for (const env of ENVS) {
      const claims = off(env).map((r) => ({ key: r.key, env }));
      const violations = auditDeliveryClaims(claims, rows);
      assert.equal(violations.length, claims.length, `${env}: every OFF claim must be a violation`);
      assert.ok(violations.every((v) => /OFF/.test(v)));
    }
  });

  it("a claim for an unknown flag key is rejected, a claim for an ON flag is accepted", () => {
    assert.equal(auditDeliveryClaims([{ key: "no.such.flag", env: "UNMANAGED_TEST" }], rows).length, 1);
    const on = rows.find((r) => effectiveState(r, "MANAGED_NO_EVIDENCE") === "ON")!;
    assert.deepEqual(auditDeliveryClaims([{ key: on.key, env: "MANAGED_NO_EVIDENCE" }], rows), []);
  });

  it("negative control: a row that is OFF is rejected even if its category looks harmless (the check reads state, not labels)", () => {
    const forged: InventoryRow = { ...rows.find((r) => r.category === "PRODUCT_FEATURE" && !r.launchLocked)!, launchLocked: true, unmanagedEffective: "OFF", managedNoEvidenceEffective: "OFF" };
    assert.equal(deliveryStatus(forged, "UNMANAGED_TEST"), "BUILT_NOT_DELIVERED");
    assert.equal(auditDeliveryClaims([{ key: forged.key, env: "UNMANAGED_TEST" }], [forged]).length, 1);
  });
});
