/**
 * Product / batch quantity reconciliation. Never invents expiry dates.
 */

export type InventoryLine = {
  productSku: string;
  batchId?: string | null;
  quantity: number;
  /** Expiry only when present in source; never fabricate. */
  expiryDate?: string | null;
};

export type InventoryReconcileCheck = {
  name: string;
  ok: boolean;
  expected: unknown;
  actual: unknown;
};

export type InventoryReconcileResult = {
  ok: boolean;
  checks: InventoryReconcileCheck[];
  criticalFailures: number;
  inventedExpiryRejected: boolean;
};

function lineKey(line: InventoryLine): string {
  return `${line.productSku}::${line.batchId ?? ""}`;
}

function aggregate(lines: InventoryLine[]): Map<string, { quantity: number; expiryDate: string | null }> {
  const map = new Map<string, { quantity: number; expiryDate: string | null }>();
  for (const line of lines) {
    if (!line.productSku || !Number.isFinite(line.quantity)) {
      throw new Error("inventory_lines_require_sku_and_quantity");
    }
    const key = lineKey(line);
    const prev = map.get(key) ?? { quantity: 0, expiryDate: null };
    prev.quantity += Math.trunc(line.quantity);
    if (line.expiryDate != null && line.expiryDate !== "") {
      if (prev.expiryDate && prev.expiryDate !== line.expiryDate) {
        throw new Error("conflicting_expiry_for_batch");
      }
      prev.expiryDate = line.expiryDate;
    }
    map.set(key, prev);
  }
  return map;
}

/**
 * Rejects any attempt to fill missing expiry on the target when source has none.
 */
export function reconcileInventory(
  source: InventoryLine[],
  target: InventoryLine[],
  opts?: { allowInventedExpiry?: boolean },
): InventoryReconcileResult {
  const checks: InventoryReconcileCheck[] = [];
  let criticalFailures = 0;
  let inventedExpiryRejected = false;

  if (opts?.allowInventedExpiry) {
    return {
      ok: false,
      checks: [
        {
          name: "expiry_policy",
          ok: false,
          expected: "never_invent_expiry",
          actual: "allowInventedExpiry_rejected",
        },
      ],
      criticalFailures: 1,
      inventedExpiryRejected: true,
    };
  }

  try {
    const src = aggregate(source);
    const tgt = aggregate(target);

    for (const [key, s] of src) {
      const t = tgt.get(key);
      const qtyOk = !!t && t.quantity === s.quantity;
      checks.push({
        name: `qty:${key}`,
        ok: qtyOk,
        expected: s.quantity,
        actual: t?.quantity ?? null,
      });
      if (!qtyOk) criticalFailures += 1;

      if (s.expiryDate == null && t?.expiryDate) {
        inventedExpiryRejected = true;
        criticalFailures += 1;
        checks.push({
          name: `expiry_invented:${key}`,
          ok: false,
          expected: null,
          actual: t.expiryDate,
        });
      } else if (s.expiryDate && t && t.expiryDate !== s.expiryDate) {
        criticalFailures += 1;
        checks.push({
          name: `expiry_mismatch:${key}`,
          ok: false,
          expected: s.expiryDate,
          actual: t.expiryDate,
        });
      } else {
        checks.push({
          name: `expiry:${key}`,
          ok: true,
          expected: s.expiryDate,
          actual: t?.expiryDate ?? null,
        });
      }
    }

    for (const key of tgt.keys()) {
      if (!src.has(key)) {
        criticalFailures += 1;
        checks.push({
          name: `unexpected_target:${key}`,
          ok: false,
          expected: null,
          actual: tgt.get(key),
        });
      }
    }
  } catch (e) {
    criticalFailures += 1;
    checks.push({
      name: "inventory_input_integrity",
      ok: false,
      expected: "valid_lines",
      actual: e instanceof Error ? e.message : "invalid",
    });
  }

  return { ok: criticalFailures === 0, checks, criticalFailures, inventedExpiryRejected };
}
