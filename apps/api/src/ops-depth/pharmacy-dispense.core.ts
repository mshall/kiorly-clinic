/**
 * §04 Pharmacy — administrative partial dispense / recall quarantine (no clinical dosing).
 * One stock movement per action; recalled lots excluded; remaining qty tracked.
 */

export type Lot = {
  lotId: string;
  qtyOnHand: number;
  recalled: boolean;
  expiryMs: number;
};

export type DispenseLine = {
  sku: string;
  requestedQty: number;
  dispensedQty: number;
  lotId: string;
  movementId: string;
};

export type DispenseResult =
  | {
      ok: true;
      lines: DispenseLine[];
      remainingQty: number;
      movements: string[];
    }
  | { ok: false; code: "INSUFFICIENT_NON_RECALLED_STOCK" | "ZERO_REQUEST" };

/** FEFO among non-recalled lots with stock. */
export function pickFefoLot(lots: readonly Lot[], nowMs: number): Lot | null {
  const eligible = lots
    .filter((l) => !l.recalled && l.qtyOnHand > 0 && l.expiryMs > nowMs)
    .sort((a, b) => a.expiryMs - b.expiryMs || a.lotId.localeCompare(b.lotId));
  return eligible[0] ?? null;
}

export function partialDispense(input: {
  sku: string;
  requestedQty: number;
  lots: Lot[];
  nowMs: number;
  movementSeq: () => string;
}): DispenseResult {
  if (input.requestedQty <= 0) return { ok: false, code: "ZERO_REQUEST" };
  const lots = input.lots.map((l) => ({ ...l }));
  let remaining = input.requestedQty;
  const lines: DispenseLine[] = [];
  const movements: string[] = [];

  while (remaining > 0) {
    const lot = pickFefoLot(lots, input.nowMs);
    if (!lot) break;
    const take = Math.min(remaining, lot.qtyOnHand);
    lot.qtyOnHand -= take;
    const movementId = input.movementSeq();
    movements.push(movementId);
    lines.push({
      sku: input.sku,
      requestedQty: input.requestedQty,
      dispensedQty: take,
      lotId: lot.lotId,
      movementId,
    });
    remaining -= take;
  }

  if (lines.length === 0) return { ok: false, code: "INSUFFICIENT_NON_RECALLED_STOCK" };
  return { ok: true, lines, remainingQty: remaining, movements };
}

export function assertOneMovementPerLine(result: Extract<DispenseResult, { ok: true }>): void {
  const ids = new Set(result.movements);
  if (ids.size !== result.movements.length) {
    throw Object.assign(new Error("DUPLICATE_MOVEMENT"), { code: "DUPLICATE_MOVEMENT" });
  }
  if (result.lines.length !== result.movements.length) {
    throw Object.assign(new Error("MOVEMENT_LINE_MISMATCH"), { code: "MOVEMENT_LINE_MISMATCH" });
  }
}
