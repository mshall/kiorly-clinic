/**
 * §08F Pharmacy POS — device picker states (simulator ≠ hardware proof).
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
};

export type DevicePickerView = {
  devices: PosDevice[];
  defaultByCashier: Record<string, string>;
};

export function listSelectable(view: DevicePickerView, kind: DeviceKind, nowMs: number, staleMs = 120_000): PosDevice[] {
  return view.devices
    .filter((d) => d.kind === kind)
    .filter((d) => d.health !== "INCOMPATIBLE")
    .map((d) => {
      if (d.health === "SIMULATED") return d;
      if (d.health === "CONNECTED" && nowMs - d.lastSeenMs > staleMs) {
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

/** Never silently pick a nearby terminal — require explicit or remembered default. */
export function forbidSilentNearbyPick(explicitOrDefault: string | null): boolean {
  return explicitOrDefault == null;
}
