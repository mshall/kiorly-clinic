import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  authorizeDispatch,
  authorizeReprint,
  forbidSilentNearbyPick,
  listSelectable,
  resolveCheckoutDevice,
  type DevicePickerView,
  type DispatchContext,
} from "./pos-device-picker.core";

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
      {
        id: "term-paired",
        friendlyName: "Paired only",
        kind: "PAYMENT_TERMINAL",
        vendorModel: "Y",
        branchId: "b1",
        registerId: "r1",
        health: "PAIRED",
        lastSeenMs: now,
        capabilities: ["SALE"],
      },
      {
        id: "term-gone",
        friendlyName: "Removed",
        kind: "PAYMENT_TERMINAL",
        vendorModel: "Z",
        branchId: "b1",
        registerId: "r1",
        health: "CONNECTED",
        lastSeenMs: now,
        capabilities: ["SALE"],
        removed: true,
      },
      {
        id: "prn-1",
        friendlyName: "Receipt",
        kind: "RECEIPT_PRINTER",
        vendorModel: "Epson",
        branchId: "b1",
        registerId: "r1",
        health: "CONNECTED",
        lastSeenMs: now,
        capabilities: ["PRINT_RECEIPT"],
      },
    ],
  };

  const baseCtx: DispatchContext = {
    branchId: "b1",
    registerId: "r1",
    cashierId: "c1",
    requiredCapabilities: ["SALE"],
    sandboxSimulationAllowed: false,
    nowMs: now,
  };

  it("marks stale connected devices offline in picker", () => {
    const list = listSelectable(view, "PAYMENT_TERMINAL", now);
    assert.equal(list.find((d) => d.id === "term-stale")?.health, "OFFLINE");
    assert.equal(list.find((d) => d.id === "term-sim")?.health, "SIMULATED");
    assert.equal(list.some((d) => d.id === "term-gone"), false);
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

  it("selection may keep PAIRED but dispatch refuses until CONNECTED", () => {
    const pick = resolveCheckoutDevice(view, "PAYMENT_TERMINAL", "c1", "term-paired", now);
    assert.equal(pick.ok, true);
    const dispatch = authorizeDispatch(view, "term-paired", "PAYMENT_TERMINAL", baseCtx);
    assert.deepEqual(dispatch, { ok: false, code: "NOT_EXECUTABLE" });
  });

  it("dispatch allows fresh CONNECTED with capabilities and branch/register match", () => {
    const r = authorizeDispatch(view, "term-1", "PAYMENT_TERMINAL", baseCtx);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.device.id, "term-1");
  });

  it("dispatch refuses wrong branch/register, stale heartbeat, removed, insufficient capability", () => {
    assert.deepEqual(
      authorizeDispatch(view, "term-1", "PAYMENT_TERMINAL", { ...baseCtx, branchId: "b2" }),
      { ok: false, code: "WRONG_BRANCH" },
    );
    assert.deepEqual(
      authorizeDispatch(view, "term-1", "PAYMENT_TERMINAL", { ...baseCtx, registerId: "r9" }),
      { ok: false, code: "WRONG_REGISTER" },
    );
    assert.deepEqual(
      authorizeDispatch(view, "term-stale", "PAYMENT_TERMINAL", { ...baseCtx, registerId: "r2" }),
      { ok: false, code: "STALE_HEARTBEAT" },
    );
    assert.deepEqual(authorizeDispatch(view, "term-gone", "PAYMENT_TERMINAL", baseCtx), {
      ok: false,
      code: "DEVICE_REMOVED",
    });
    assert.deepEqual(
      authorizeDispatch(view, "term-1", "PAYMENT_TERMINAL", {
        ...baseCtx,
        requiredCapabilities: ["SALE", "TIP"],
      }),
      { ok: false, code: "INSUFFICIENT_CAPABILITY" },
    );
  });

  it("SIMULATED executes only when sandboxSimulationAllowed", () => {
    assert.deepEqual(authorizeDispatch(view, "term-sim", "PAYMENT_TERMINAL", baseCtx), {
      ok: false,
      code: "SIMULATION_FORBIDDEN",
    });
    const ok = authorizeDispatch(view, "term-sim", "PAYMENT_TERMINAL", {
      ...baseCtx,
      sandboxSimulationAllowed: true,
    });
    assert.equal(ok.ok, true);
  });

  it("reprint never carries payment capture capabilities", () => {
    assert.deepEqual(
      authorizeReprint(view, "prn-1", {
        ...baseCtx,
        requiredCapabilities: ["SALE"],
      }),
      { ok: false, code: "REPRINT_MUST_NOT_CHARGE" },
    );
    const { requiredCapabilities: _omit, ...reprintCtx } = baseCtx;
    const r = authorizeReprint(view, "prn-1", reprintCtx);
    assert.equal(r.ok, true);
  });

  describe("V5 POS-02 heartbeat time validity at dispatch", () => {
    const mk = (lastSeenMs: unknown): DevicePickerView => ({
      defaultByCashier: {},
      devices: [
        {
          id: "t",
          friendlyName: "T",
          kind: "PAYMENT_TERMINAL",
          vendorModel: "X",
          branchId: "b1",
          registerId: "r1",
          health: "CONNECTED",
          lastSeenMs: lastSeenMs as number,
          capabilities: ["SALE"],
        },
      ],
    });
    const ctx = (nowMs: unknown): DispatchContext => ({ ...baseCtx, nowMs: nowMs as number });
    it("future lastSeen (900000 > now 200000) is refused", () => {
      const r = authorizeDispatch(mk(900000), "t", "PAYMENT_TERMINAL", ctx(200000));
      assert.equal(r.ok, false);
    });
    it("NaN / missing / Infinity / unsafe / non-integer / seconds-unit lastSeen is refused", () => {
      for (const v of [NaN, undefined, Infinity, -1, 1.5, Number.MAX_SAFE_INTEGER + 2, "200000"]) {
        const r = authorizeDispatch(mk(v), "t", "PAYMENT_TERMINAL", ctx(200000));
        assert.equal(r.ok, false, String(v));
        if (!r.ok) assert.equal(r.code, "INVALID_HEARTBEAT_TIME");
      }
      const sec = authorizeDispatch(mk(1_800_000_000), "t", "PAYMENT_TERMINAL", ctx(1_800_000_000_000));
      assert.equal(sec.ok, false, "epoch seconds mistaken for ms");
    });
    it("invalid now is refused", () => {
      for (const n of [NaN, undefined, -5, 1.2]) {
        assert.equal(authorizeDispatch(mk(1000), "t", "PAYMENT_TERMINAL", ctx(n)).ok, false);
      }
    });
    it("threshold passes, threshold+1 refused (clock reset => refused)", () => {
      const now = 1_700_000_000_000;
      assert.equal(authorizeDispatch(mk(now - 120_000), "t", "PAYMENT_TERMINAL", ctx(now)).ok, true);
      const r = authorizeDispatch(mk(now - 120_001), "t", "PAYMENT_TERMINAL", ctx(now));
      assert.deepEqual(r, { ok: false, code: "STALE_HEARTBEAT" });
      // server clock reset backwards: heartbeat is "in the future"
      assert.equal(authorizeDispatch(mk(now), "t", "PAYMENT_TERMINAL", ctx(now - 1)).ok, false);
    });
    it("reprint device cannot start payment: SALE-capable terminal refused for reprint kind", () => {
      const r = authorizeReprint(mk(1_700_000_000_000), "t", { ...baseCtx, nowMs: 1_700_000_000_000 });
      assert.equal(r.ok, false);
    });
  });
});
