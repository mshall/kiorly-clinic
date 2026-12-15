import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DevicePickerView, PosDevice } from "./pos-device-picker.core";
import { authorizeTerminalDispatch, refusalStatus, type GuardInput } from "./terminal-dispatch-guard.core";

const NOW = 1_800_000_000_000;
const device = (over: Partial<PosDevice> = {}): PosDevice => ({ id: "t1", friendlyName: "Terminal 1", kind: "PAYMENT_TERMINAL", vendorModel: "mock", branchId: "c1", registerId: "r1", health: "CONNECTED", lastSeenMs: NOW - 1000, capabilities: ["SALE"], ...over });
const view = (d: PosDevice = device()): DevicePickerView => ({ devices: [d], defaultByCashier: {} });
const valid = (): GuardInput => ({
  dispatchId: "d-1",
  declaredCashierId: "u1",
  amountMinor: 25000,
  currency: "EGP",
  principal: { userId: "u1", tenantId: "t", canHandleMoney: true },
  clinic: { id: "c1", tenantId: "t" },
  clinicScopeIds: null,
  shift: { id: "s1", status: "OPEN", clinicId: "c1", tenantId: "t", openedBy: "u1", currency: "EGP" },
  device: { view: view(), deviceId: "t1", registerId: "r1", nowMs: NOW },
});
const code = (patch: (i: GuardInput) => void) => {
  const i = valid();
  patch(i);
  const r = authorizeTerminalDispatch(i);
  return r.ok ? "OK" : r.code;
};

describe("V5 POS-02b terminal dispatch guard", () => {
  it("authorises only when shift, role, identity, clinic and device all hold, and says exactly what it authorised", () => {
    const r = authorizeTerminalDispatch(valid());
    assert.ok(r.ok);
    if (r.ok) assert.deepEqual(r.authorization, { dispatchId: "d-1", shiftId: "s1", cashierId: "u1", clinicId: "c1", deviceId: "t1", registerId: "r1", amountMinor: 25000, currency: "EGP", authorisedAtMs: NOW });
  });

  it("request refusals", () => {
    assert.equal(code((i) => (i.dispatchId = "  ")), "DISPATCH_ID_REQUIRED");
    assert.equal(code((i) => (i.declaredCashierId = "")), "CASHIER_ID_REQUIRED");
    for (const bad of [0, -1, 12.5, Number.NaN, Number.MAX_SAFE_INTEGER + 2, "100" as unknown as number]) assert.equal(code((i) => (i.amountMinor = bad)), "AMOUNT_INVALID", String(bad));
    assert.equal(code((i) => (i.currency = "")), "CURRENCY_REQUIRED");
    assert.equal(code((i) => (i.currency = "EGPX")), "CURRENCY_REQUIRED");
  });

  it("no open shift: missing, closed, other clinic, other cashier, other currency each have their own code", () => {
    assert.equal(code((i) => (i.shift = null)), "NO_OPEN_SHIFT");
    assert.equal(code((i) => (i.shift = { ...i.shift!, status: "CLOSED" })), "SHIFT_NOT_OPEN");
    assert.equal(code((i) => (i.shift = { ...i.shift!, clinicId: "c2" })), "SHIFT_CLINIC_MISMATCH");
    assert.equal(code((i) => (i.shift = { ...i.shift!, openedBy: "u2" })), "SHIFT_CASHIER_MISMATCH");
    assert.equal(code((i) => (i.shift = { ...i.shift!, currency: "AED" })), "SHIFT_CURRENCY_MISMATCH");
    assert.equal(code((i) => (i.shift = { ...i.shift!, tenantId: "other" })), "TENANT_MISMATCH");
  });

  it("role, identity, tenant and clinic access", () => {
    assert.equal(code((i) => (i.principal.canHandleMoney = false)), "CASHIER_ROLE_NOT_AUTHORISED");
    assert.equal(code((i) => (i.declaredCashierId = "u2")), "CASHIER_IDENTITY_MISMATCH", "a terminal session cannot charge for another user");
    assert.equal(code((i) => (i.clinic = { id: "c1", tenantId: "other" })), "TENANT_MISMATCH");
    assert.equal(code((i) => (i.clinicScopeIds = ["c9"])), "CLINIC_SCOPE_DENIED");
    assert.equal(code((i) => (i.clinicScopeIds = ["c1", "c9"])), "OK");
  });

  it("device refusals are explicit and come after the shift checks", () => {
    const d = (over: Partial<PosDevice>, id = "t1") => (i: GuardInput) => void ((i.device.view = view(device(over))), (i.device.deviceId = id));
    assert.equal(code(d({}, "nope")), "NO_DEVICE");
    assert.equal(code(d({ branchId: "c2" })), "WRONG_BRANCH");
    assert.equal(code(d({ registerId: "r2" })), "WRONG_REGISTER");
    assert.equal(code(d({ capabilities: ["PRINT_RECEIPT"] })), "INSUFFICIENT_CAPABILITY");
    assert.equal(code(d({ health: "OFFLINE" })), "DEVICE_OFFLINE");
    assert.equal(code(d({ health: "BUSY" })), "DEVICE_BUSY");
    assert.equal(code(d({ health: "PAIRED" })), "NOT_EXECUTABLE");
    assert.equal(code(d({ removed: true })), "DEVICE_REMOVED");
    assert.equal(code(d({ lastSeenMs: NOW - 10 * 60_000 })), "STALE_HEARTBEAT");
    assert.equal(code(d({ lastSeenMs: Number.NaN })), "INVALID_HEARTBEAT_TIME");
    assert.equal(code(d({ health: "SIMULATED" })), "SIMULATION_FORBIDDEN", "a simulator never authorises real money");
    assert.equal(code((i) => { i.shift = null; i.device.deviceId = "nope"; }), "NO_OPEN_SHIFT", "shift is checked before the device");
  });

  it("order: role is refused before identity, identity before shift", () => {
    assert.equal(code((i) => { i.principal.canHandleMoney = false; i.declaredCashierId = "u2"; i.shift = null; }), "CASHIER_ROLE_NOT_AUTHORISED");
    assert.equal(code((i) => { i.declaredCashierId = "u2"; i.shift = null; }), "CASHIER_IDENTITY_MISMATCH");
  });

  it("status mapping: request 400, who-you-are 403, shift/device state 409", () => {
    assert.equal(refusalStatus("AMOUNT_INVALID"), 400);
    assert.equal(refusalStatus("CASHIER_ROLE_NOT_AUTHORISED"), 403);
    assert.equal(refusalStatus("CASHIER_IDENTITY_MISMATCH"), 403);
    assert.equal(refusalStatus("CLINIC_SCOPE_DENIED"), 403);
    assert.equal(refusalStatus("NO_OPEN_SHIFT"), 409);
    assert.equal(refusalStatus("DEVICE_OFFLINE"), 409);
  });
});
