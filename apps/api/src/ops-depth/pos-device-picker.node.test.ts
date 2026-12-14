import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { forbidSilentNearbyPick, listSelectable, resolveCheckoutDevice, type DevicePickerView } from "./pos-device-picker.core";

describe("§08F POS device picker", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  const view: DevicePickerView = {
    defaultByCashier: { "c1:PAYMENT_TERMINAL": "term-1" },
    devices: [
      {
        id: "term-1",
        friendlyName: "Lane 1 Fawry",
        kind: "PAYMENT_TERMINAL",
        vendorModel: "Sim/Fawry",
        branchId: "b1",
        registerId: "r1",
        health: "CONNECTED",
        lastSeenMs: now,
        capabilities: ["SALE", "REFUND"],
      },
      {
        id: "term-sim",
        friendlyName: "Simulator",
        kind: "PAYMENT_TERMINAL",
        vendorModel: "SIM",
        branchId: "b1",
        registerId: "r1",
        health: "SIMULATED",
        lastSeenMs: now,
        capabilities: ["SALE"],
      },
      {
        id: "term-stale",
        friendlyName: "Stale",
        kind: "PAYMENT_TERMINAL",
        vendorModel: "X",
        branchId: "b1",
        registerId: "r2",
        health: "CONNECTED",
        lastSeenMs: now - 500_000,
        capabilities: ["SALE"],
      },
    ],
  };

  it("marks stale connected devices offline in picker", () => {
    const list = listSelectable(view, "PAYMENT_TERMINAL", now);
    assert.equal(list.find((d) => d.id === "term-stale")?.health, "OFFLINE");
    assert.equal(list.find((d) => d.id === "term-sim")?.health, "SIMULATED");
  });

  it("uses cashier default; never silent nearby pick", () => {
    assert.equal(forbidSilentNearbyPick(null), true);
    const r = resolveCheckoutDevice(view, "PAYMENT_TERMINAL", "c1", null, now);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.device.id, "term-1");
  });

  it("refuses busy/offline explicit selection", () => {
    const busyView: DevicePickerView = {
      ...view,
      devices: view.devices.map((d) => (d.id === "term-1" ? { ...d, health: "BUSY" } : d)),
    };
    const r = resolveCheckoutDevice(busyView, "PAYMENT_TERMINAL", "c1", "term-1", now);
    assert.deepEqual(r, { ok: false, code: "DEVICE_BUSY" });
  });
});
