/**
 * Delivery wording for flags (G01 flags lane). A capability is "delivered to users" only while its flag is effectively ON in the stated
 * environment. Built, merged or deployed-but-OFF is `BUILT_NOT_DELIVERED`. Readiness or scorecard output that says "delivered" must use
 * `deliveryStatus` / `auditDeliveryClaims`; both read the effective state from the flag inventory rows, never a label, category or merge state.
 * Pure and read-only: it never changes how a flag resolves and never flips a flag.
 */
import type { InventoryRow } from "./flag-inventory";

/** UNMANAGED_TEST = AWS TEST today (no control plane); MANAGED_NO_EVIDENCE = a managed deployment before any gate evidence is recorded. */
export type DeliveryEnv = "UNMANAGED_TEST" | "MANAGED_NO_EVIDENCE";
export type DeliveryStatus = "DELIVERED" | "BUILT_NOT_DELIVERED";
export type DeliveryClaim = { key: string; env: DeliveryEnv };

export function effectiveState(row: InventoryRow, env: DeliveryEnv): "ON" | "OFF" {
  return (env === "UNMANAGED_TEST" ? row.unmanagedEffective : row.managedNoEvidenceEffective) === "ON" ? "ON" : "OFF";
}

export function deliveryStatus(row: InventoryRow, env: DeliveryEnv): DeliveryStatus {
  return effectiveState(row, env) === "ON" ? "DELIVERED" : "BUILT_NOT_DELIVERED";
}

export function deliveredKeys(rows: readonly InventoryRow[], env: DeliveryEnv): string[] {
  return rows.filter((r) => deliveryStatus(r, env) === "DELIVERED").map((r) => r.key).sort();
}

/** Returns one violation string per claim that says "delivered" for an unknown or effectively OFF flag. Empty array = every claim is honest. */
export function auditDeliveryClaims(claims: readonly DeliveryClaim[], rows: readonly InventoryRow[]): string[] {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const out: string[] = [];
  for (const c of claims) {
    const row = byKey.get(c.key);
    if (!row) out.push(`${c.key}: unknown flag key, cannot be reported as delivered (${c.env})`);
    else if (deliveryStatus(row, c.env) !== "DELIVERED") out.push(`${c.key}: effective OFF in ${c.env}, must not be reported as delivered`);
  }
  return out;
}
