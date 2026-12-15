/**
 * §08F Pharmacy POS — device picker states (simulator ≠ hardware proof).
 * Selection is separate from dispatch: picker may remember PAIRED/REMEMBERED;
 * only a fresh authorized compatible device may execute at dispatch.
 */

export type DeviceKind = "RECEIPT_PRINTER" | "PAYMENT_TERMINAL" | "BARCODE_SCANNER" | "CASH_DRAWER" | "CUSTOMER_DISPLAY";

export type DeviceHealth = "CONNECTED" | "PAIRED" | "REMEMBERED" | "OFFLINE" | "BUSY" | "INCOMPATIBLE" | "SIMULATED";

export type PosDevice = {
  id: string;
  friendlyName: string;
  kind: DeviceKind;
  vendorModel: string;
  branchId: string;
  registerId: string;
  health: DeviceHealth;
  lastSeenMs: number;
  capabilities: readonly string[];
  /** Soft-deleted / unregistered — never selectable or dispatchable. */
  removed?: boolean;
};

export type DevicePickerView = {
  devices: PosDevice[];
  defaultByCashier: Record<string, string>;
};

export type DispatchContext = {
  branchId: string;
  registerId: string;
  cashierId: string;
  /** Required capability tokens, e.g. SALE / REFUND / PRINT_RECEIPT. */
  requiredCapabilities: readonly string[];
  /** Allow SIMULATED devices (sandbox / fixture only — never production). */
  sandboxSimulationAllowed: boolean;
  nowMs: number;
  staleMs?: number;
};

export type DispatchDenyCode =
  | "NO_DEVICE"
  | "DEVICE_REMOVED"
  | "DEVICE_OFFLINE"
  | "DEVICE_BUSY"
  | "DEVICE_INCOMPATIBLE"
  | "WRONG_BRANCH"
  | "WRONG_REGISTER"
  | "INSUFFICIENT_CAPABILITY"
  | "SIMULATION_FORBIDDEN"
  | "STALE_HEARTBEAT"
  | "INVALID_HEARTBEAT_TIME"
  | "NOT_EXECUTABLE";

const EPOCH_MS_FLOOR = 100_000_000_000; // below this a real epoch value is seconds, not ms

function isSafeNonNegInt(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}

/**
 * Heartbeat age in ms, or null when time is invalid (non-finite, unsafe, wrong unit,
 * heartbeat in the future of the trusted server receipt clock). Invalid time never dispatches.
 */
export function heartbeatAgeMs(lastSeenMs: unknown, nowMs: unknown): number | null {
  if (!isSafeNonNegInt(lastSeenMs) || !isSafeNonNegInt(nowMs)) return null;
  if (nowMs >= EPOCH_MS_FLOOR && lastSeenMs < EPOCH_MS_FLOOR) return null; // seconds mistaken for ms
  if (lastSeenMs > nowMs) return null; // future / clock reset
  return nowMs - lastSeenMs;
}

export function listSelectable(view: DevicePickerView, kind: DeviceKind, nowMs: number, staleMs = 120_000): PosDevice[] {
  return view.devices
    .filter((d) => d.kind === kind && !d.removed)
    .filter((d) => d.health !== "INCOMPATIBLE")
    .map((d) => {
      if (d.health === "SIMULATED") return d;
      if (d.health === "CONNECTED") {
        const age = heartbeatAgeMs(d.lastSeenMs, nowMs);
        if (age !== null && age <= staleMs) return d;
        return { ...d, health: "OFFLINE" as const };
      }
      return d;
    });
}

export function resolveCheckoutDevice(
  view: DevicePickerView,
  kind: DeviceKind,
  cashierId: string,
  explicitDeviceId: string | null,
  nowMs: number,
): { ok: true; device: PosDevice } | { ok: false; code: "NO_DEVICE" | "DEVICE_OFFLINE" | "DEVICE_BUSY" | "WRONG_BRANCH" } {
  const selectable = listSelectable(view, kind, nowMs);
  const id = explicitDeviceId ?? view.defaultByCashier[`${cashierId}:${kind}`] ?? null;
  if (!id) return { ok: false, code: "NO_DEVICE" };
  const device = selectable.find((d) => d.id === id);
  if (!device) return { ok: false, code: "NO_DEVICE" };
  if (device.health === "OFFLINE") return { ok: false, code: "DEVICE_OFFLINE" };
  if (device.health === "BUSY") return { ok: false, code: "DEVICE_BUSY" };
  return { ok: true, device };
}

/**
 * Revalidate at dispatch (not selection). PAIRED/REMEMBERED may be selected earlier
 * but only CONNECTED (fresh heartbeat) or allowlisted SIMULATED may execute.
 */
export function authorizeDispatch(
  view: DevicePickerView,
  selectedDeviceId: string,
  kind: DeviceKind,
  ctx: DispatchContext,
): { ok: true; device: PosDevice } | { ok: false; code: DispatchDenyCode } {
  const staleMs = ctx.staleMs ?? 120_000;
  const raw = view.devices.find((d) => d.id === selectedDeviceId);
  if (!raw || raw.kind !== kind) return { ok: false, code: "NO_DEVICE" };
  if (raw.removed) return { ok: false, code: "DEVICE_REMOVED" };
  if (raw.health === "INCOMPATIBLE") return { ok: false, code: "DEVICE_INCOMPATIBLE" };
  if (raw.branchId !== ctx.branchId) return { ok: false, code: "WRONG_BRANCH" };
  if (raw.registerId !== ctx.registerId) return { ok: false, code: "WRONG_REGISTER" };

  for (const cap of ctx.requiredCapabilities) {
    if (!raw.capabilities.includes(cap)) return { ok: false, code: "INSUFFICIENT_CAPABILITY" };
  }

  if (raw.health === "SIMULATED") {
    if (!ctx.sandboxSimulationAllowed) return { ok: false, code: "SIMULATION_FORBIDDEN" };
    return { ok: true, device: raw };
  }

  if (raw.health === "BUSY") return { ok: false, code: "DEVICE_BUSY" };
  if (raw.health === "OFFLINE") return { ok: false, code: "DEVICE_OFFLINE" };
  if (raw.health === "PAIRED" || raw.health === "REMEMBERED") {
    return { ok: false, code: "NOT_EXECUTABLE" };
  }
  if (raw.health === "CONNECTED") {
    const age = heartbeatAgeMs(raw.lastSeenMs, ctx.nowMs);
    if (age === null) return { ok: false, code: "INVALID_HEARTBEAT_TIME" };
    if (age > staleMs) return { ok: false, code: "STALE_HEARTBEAT" };
    return { ok: true, device: raw };
  }
  return { ok: false, code: "NOT_EXECUTABLE" };
}

/**
 * Receipt reprint must never start a payment capture. Only PRINT_* capabilities.
 */
export function authorizeReprint(
  view: DevicePickerView,
  selectedDeviceId: string,
  ctx: Omit<DispatchContext, "requiredCapabilities"> & { requiredCapabilities?: readonly string[] },
): { ok: true; device: PosDevice } | { ok: false; code: DispatchDenyCode | "REPRINT_MUST_NOT_CHARGE" } {
  const caps = ctx.requiredCapabilities ?? ["PRINT_RECEIPT"];
  if (caps.some((c) => c === "SALE" || c === "CAPTURE" || c === "CHARGE")) {
    return { ok: false, code: "REPRINT_MUST_NOT_CHARGE" };
  }
  return authorizeDispatch(view, selectedDeviceId, "RECEIPT_PRINTER", { ...ctx, requiredCapabilities: caps });
}

/** Never silently pick a nearby terminal — require explicit or remembered default. */
export function forbidSilentNearbyPick(explicitOrDefault: string | null): boolean {
  return explicitOrDefault == null;
}
