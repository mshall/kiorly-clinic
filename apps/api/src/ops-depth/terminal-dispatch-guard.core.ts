/**
 * V5 POS-02b: authorisation gate in front of every payment dispatch to a card terminal (pure, no I/O, no provider call).
 * A dispatch is authorised only when ALL hold, checked in this order, each refusal with its own code and zero provider calls:
 *   request valid -> tenant matches -> cashier role -> cashier identity (terminal session user is the authenticated user)
 *   -> clinic access -> an OPEN shift of THIS clinic held by THIS cashier in the dispatch currency -> device (branch, register, capability, heartbeat).
 * Device state is the gateway's claim (no device registry exists in this product yet); shift, role, identity and clinic are verified server-side.
 */
import { authorizeDispatch, type DevicePickerView, type DispatchDenyCode } from "./pos-device-picker.core";

export type DispatchGuardCode =
  | "DISPATCH_ID_REQUIRED"
  | "CASHIER_ID_REQUIRED"
  | "AMOUNT_INVALID"
  | "CURRENCY_REQUIRED"
  | "TENANT_MISMATCH"
  | "CASHIER_ROLE_NOT_AUTHORISED"
  | "CASHIER_IDENTITY_MISMATCH"
  | "CLINIC_SCOPE_DENIED"
  | "NO_OPEN_SHIFT"
  | "SHIFT_NOT_OPEN"
  | "SHIFT_CLINIC_MISMATCH"
  | "SHIFT_CASHIER_MISMATCH"
  | "SHIFT_CURRENCY_MISMATCH"
  | DispatchDenyCode;

export type GuardShift = { id: string; status: string; clinicId: string; tenantId: string; openedBy: string; currency: string };

export type GuardInput = {
  dispatchId: unknown;
  /** The cashier the terminal session claims to be charging for. */
  declaredCashierId: unknown;
  amountMinor: unknown;
  currency: unknown;
  principal: { userId: string; tenantId: string; canHandleMoney: boolean };
  clinic: { id: string; tenantId: string };
  /** Clinic ids the principal is limited to (clinic admin / branch manager), or null when not limited. */
  clinicScopeIds: readonly string[] | null;
  shift: GuardShift | null;
  device: { view: DevicePickerView; deviceId: string; registerId: string; nowMs: number; staleMs?: number };
};

export type GuardResult =
  | {
      ok: true;
      authorization: { dispatchId: string; shiftId: string; cashierId: string; clinicId: string; deviceId: string; registerId: string; amountMinor: number; currency: string; authorisedAtMs: number };
    }
  | { ok: false; code: DispatchGuardCode; stage: "REQUEST" | "TENANT" | "ROLE" | "IDENTITY" | "CLINIC" | "SHIFT" | "DEVICE" };

const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

export function authorizeTerminalDispatch(i: GuardInput): GuardResult {
  if (!nonEmpty(i.dispatchId)) return { ok: false, code: "DISPATCH_ID_REQUIRED", stage: "REQUEST" };
  if (!nonEmpty(i.declaredCashierId)) return { ok: false, code: "CASHIER_ID_REQUIRED", stage: "REQUEST" };
  if (typeof i.amountMinor !== "number" || !Number.isSafeInteger(i.amountMinor) || i.amountMinor <= 0) return { ok: false, code: "AMOUNT_INVALID", stage: "REQUEST" };
  const currency = typeof i.currency === "string" ? i.currency.trim().toUpperCase() : "";
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, code: "CURRENCY_REQUIRED", stage: "REQUEST" };

  if (i.clinic.tenantId !== i.principal.tenantId) return { ok: false, code: "TENANT_MISMATCH", stage: "TENANT" };
  if (!i.principal.canHandleMoney) return { ok: false, code: "CASHIER_ROLE_NOT_AUTHORISED", stage: "ROLE" };
  if (i.declaredCashierId !== i.principal.userId) return { ok: false, code: "CASHIER_IDENTITY_MISMATCH", stage: "IDENTITY" };
  if (i.clinicScopeIds && !i.clinicScopeIds.includes(i.clinic.id)) return { ok: false, code: "CLINIC_SCOPE_DENIED", stage: "CLINIC" };

  const s = i.shift;
  if (!s) return { ok: false, code: "NO_OPEN_SHIFT", stage: "SHIFT" };
  if (s.tenantId !== i.principal.tenantId) return { ok: false, code: "TENANT_MISMATCH", stage: "TENANT" };
  if (s.status !== "OPEN") return { ok: false, code: "SHIFT_NOT_OPEN", stage: "SHIFT" };
  if (s.clinicId !== i.clinic.id) return { ok: false, code: "SHIFT_CLINIC_MISMATCH", stage: "SHIFT" };
  if (s.openedBy !== i.declaredCashierId) return { ok: false, code: "SHIFT_CASHIER_MISMATCH", stage: "SHIFT" };
  if (s.currency.toUpperCase() !== currency) return { ok: false, code: "SHIFT_CURRENCY_MISMATCH", stage: "SHIFT" };

  const d = authorizeDispatch(i.device.view, i.device.deviceId, "PAYMENT_TERMINAL", {
    branchId: i.clinic.id,
    registerId: i.device.registerId,
    cashierId: i.declaredCashierId,
    requiredCapabilities: ["SALE"],
    sandboxSimulationAllowed: false, // simulated devices are never an authorisation for real money
    nowMs: i.device.nowMs,
    staleMs: i.device.staleMs,
  });
  if (!d.ok) return { ok: false, code: d.code, stage: "DEVICE" };
  return {
    ok: true,
    authorization: { dispatchId: i.dispatchId.trim(), shiftId: s.id, cashierId: i.declaredCashierId, clinicId: i.clinic.id, deviceId: d.device.id, registerId: i.device.registerId, amountMinor: i.amountMinor, currency, authorisedAtMs: i.device.nowMs },
  };
}

/** HTTP status the API answers for a refusal: 400 bad request, 403 who you are, 409 state of the shift or device. */
export function refusalStatus(code: DispatchGuardCode): 400 | 403 | 409 {
  switch (code) {
    case "DISPATCH_ID_REQUIRED":
    case "CASHIER_ID_REQUIRED":
    case "AMOUNT_INVALID":
    case "CURRENCY_REQUIRED":
      return 400;
    case "TENANT_MISMATCH":
    case "CASHIER_ROLE_NOT_AUTHORISED":
    case "CASHIER_IDENTITY_MISMATCH":
    case "CLINIC_SCOPE_DENIED":
      return 403;
    default:
      return 409;
  }
}
