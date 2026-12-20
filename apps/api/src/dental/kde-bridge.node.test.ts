import { platformParentKey } from "../common/contract-wire";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  DENTAL_ACCESS,
  DENTAL_MARKETPLACE_SERVICE_TYPES,
  dentalAvailability,
  dentalServicesForListing,
  entitlementToKdeCapability,
  kdeCapabilitiesFor,
  legacyChartToKde,
} from "./kde-bridge";
import { CLINIC_FLAG_DEFINITIONS, getFlagDefinition } from "../feature-flags/feature-flag-keys";

describe("KDE bridge (ADR-095)", () => {
  it("pack_dental maps to dental.access, nothing else maps", () => {
    assert.equal(entitlementToKdeCapability("pack_dental"), DENTAL_ACCESS);
    assert.equal(entitlementToKdeCapability("pack_physio"), undefined);
    assert.equal(entitlementToKdeCapability("toString"), undefined);
    assert.deepEqual(kdeCapabilitiesFor(["pack_dental", "pack_physio"]), ["dental.access"]);
    assert.deepEqual(kdeCapabilitiesFor({ pack_dental: false }), []);
  });

  it("legacy statuses map by the exact rules", () => {
    const r = legacyChartToKde([
      { toothFdi: 11, status: "HEALTHY" }, { toothFdi: 12, status: "sound" },
      { toothFdi: 13, status: "MISSING" }, { toothFdi: 14, status: "EXTRACTED" },
      { toothFdi: 15, status: "IMPLANT" }, { toothFdi: 16, status: "RCT" }, { toothFdi: 17, status: "ROOT_CANAL" },
      { toothFdi: 18, status: "CROWN" }, { toothFdi: 21, status: "CARIES" }, { toothFdi: 22, status: "FILLED" }, { toothFdi: 23, status: "???" },
    ]);
    assert.deepEqual(r.findings, {
      "13": [{ condition: "MISSING" }], "14": [{ condition: "MISSING" }], "15": [{ condition: "IMPLANT" }],
      "16": [{ condition: "ROOT_CANAL_TREATED" }], "17": [{ condition: "ROOT_CANAL_TREATED" }], "18": [{ condition: "CROWN", material: "OTHER" }],
    });
    assert.deepEqual(r.needsRecharting, [21, 22, 23]);
  });

  it("planNote and feeAmount never become findings or prices; only counted", () => {
    const r = legacyChartToKde([
      { toothFdi: 11, status: "HEALTHY", planNote: "needs filling", feeAmount: 500 },
      { toothFdi: 12, status: "CARIES", planNote: "RCT then crown", feeAmount: "1200.00" },
      { toothFdi: 13, status: "IMPLANT", planNote: "  ", feeAmount: 9000 },
    ]);
    assert.equal(r.legacyPlanNotes, 2);
    assert.deepEqual(r.findings, { "13": [{ condition: "IMPLANT" }] });
    assert.deepEqual(r.needsRecharting, [12]);
    const s = JSON.stringify(r);
    assert.ok(!/500|1200|9000|filling/.test(s));
  });

  it("availability needs dental.enabled ON and pack_dental", () => {
    assert.deepEqual(dentalAvailability({}, ["pack_dental"]), { enabled: false, reason: "FLAG_OFF" });
    assert.deepEqual(dentalAvailability({ "dental.enabled": false }, ["pack_dental"]), { enabled: false, reason: "FLAG_OFF" });
    assert.deepEqual(dentalAvailability({ "dental.enabled": true }, []), { enabled: false, reason: "NO_ENTITLEMENT" });
    assert.deepEqual(dentalAvailability({ "dental.enabled": true }, new Set(["pack_dental"])), { enabled: true, reason: "AVAILABLE" });
    assert.deepEqual(dentalAvailability({ "dental.enabled": true }, { pack_dental: true }), { enabled: true, reason: "AVAILABLE" });
  });

  it("a dentist keeps one listing: dental services attach only for DENTISTRY with both flags ON", () => {
    const on = { "dental.enabled": true, "dental.marketplace": true };
    const r = dentalServicesForListing("DENTISTRY", on);
    assert.equal(r.mode, "ATTACH_TO_EXISTING_LISTING");
    assert.deepEqual(r.serviceTypes, [...DENTAL_MARKETPLACE_SERVICE_TYPES]);
    assert.deepEqual(dentalServicesForListing("DENTISTRY", on, ["dental_cleaning"]).serviceTypes.includes("dental_cleaning"), false);
    assert.deepEqual(dentalServicesForListing("DERMATOLOGY", on).serviceTypes, []);
    assert.deepEqual(dentalServicesForListing("DENTISTRY", { "dental.enabled": true }).serviceTypes, []);
    assert.deepEqual(dentalServicesForListing("DENTISTRY", {}).serviceTypes, []);
  });

  it("dental.* flags are registered launch-locked with the right dependencies", () => {
    // dental.lab_work_orders and dental.staff_app became ordinary Modules at the Dental completion (contracts catalogue, 1 Dec 2026); still behind dental.enabled
    for (const k of ["dental.lab_work_orders", "dental.staff_app"]) {
      const d = getFlagDefinition(k)!;
      assert.equal(d.class, "Module", k);
      assert.equal(d.launchLocked, false, k);
      assert.deepEqual([...d.dependsOn], ["dental.enabled"], k);
    }
    const keys = ["dental.enabled", "dental.marketplace", "dental.imaging", "dental.ai"];
    for (const k of keys) {
      const d = getFlagDefinition(k)!;
      assert.ok(d, k);
      assert.equal(d.product, "kiorly-dental");
      assert.equal(d.class, "Launch-locked");
      assert.equal(d.launchLocked, true);
      assert.ok(d.gate === "GDN1" || d.gate === "GDN2");
      assert.doesNotMatch(k, /steril|disinfect|consent/);
    }
    assert.deepEqual(getFlagDefinition("dental.marketplace")!.dependsOn.map(platformParentKey), ["kiorly.marketplace", "dental.enabled"]);
    assert.deepEqual(getFlagDefinition("dental.ai")!.dependsOn, ["dental.enabled", "ai_assistant"]);
    assert.equal(CLINIC_FLAG_DEFINITIONS.filter((d) => d.key.startsWith("dental.")).length, 30); // the six Clinic-era keys plus the 24 mirrored for contracts catalogue parity
  });

  it("existing dental-chart endpoints still declare @RequiresEntitlement(pack_dental) on GET and PUT", () => {
    const src = readFileSync(join(process.cwd(), "src", "clinical", "clinical.controller.ts"), "utf8");
    assert.match(src, /@Get\("patients\/:patientId\/dental-chart"\)\s*\n\s*@RequiresEntitlement\("pack_dental"\)/);
    assert.match(src, /@Put\("patients\/:patientId\/dental-chart"\)\s*\n\s*@RequiresEntitlement\("pack_dental"\)/);
    assert.ok(!/kde-bridge/.test(src), "the controller does not import the bridge yet (no behaviour change)");
    assert.ok(!/kde-bridge/.test(readFileSync(join(process.cwd(), "src", "clinical", "specialty-packs.service.ts"), "utf8")));
  });
});
