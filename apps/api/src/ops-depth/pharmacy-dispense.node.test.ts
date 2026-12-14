import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertOneMovementPerLine, partialDispense, pickFefoLot } from "./pharmacy-dispense.core";

describe("§04 Pharmacy partial dispense + FEFO + recall", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  const later = now + 86400_000 * 30;
  const sooner = now + 86400_000 * 7;

  it("excludes recalled stock and picks FEFO", () => {
    const lot = pickFefoLot(
      [
        { lotId: "L-recalled", qtyOnHand: 100, recalled: true, expiryMs: sooner },
        { lotId: "L-late", qtyOnHand: 5, recalled: false, expiryMs: later },
        { lotId: "L-soon", qtyOnHand: 5, recalled: false, expiryMs: sooner },
      ],
      now,
    );
    assert.equal(lot?.lotId, "L-soon");
  });

  it("partial dispense leaves remaining; one movement per line; no recalled lot used", () => {
    let n = 0;
    const r = partialDispense({
      sku: "SKU-1",
      requestedQty: 10,
      lots: [
        { lotId: "R", qtyOnHand: 50, recalled: true, expiryMs: sooner },
        { lotId: "A", qtyOnHand: 4, recalled: false, expiryMs: sooner },
        { lotId: "B", qtyOnHand: 10, recalled: false, expiryMs: later },
      ],
      nowMs: now,
      movementSeq: () => `mv-${++n}`,
    });
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.lines.reduce((a, l) => a + l.dispensedQty, 0), 10);
    assert.equal(r.remainingQty, 0);
    assert.ok(r.lines.every((l) => l.lotId !== "R"));
    assert.equal(r.lines[0]!.lotId, "A");
    assert.equal(r.lines[0]!.dispensedQty, 4);
    assert.equal(r.lines[1]!.lotId, "B");
    assert.equal(r.lines[1]!.dispensedQty, 6);
    assertOneMovementPerLine(r);
  });

  it("insufficient non-recalled stock fails closed", () => {
    const r = partialDispense({
      sku: "SKU-1",
      requestedQty: 10,
      lots: [{ lotId: "R", qtyOnHand: 100, recalled: true, expiryMs: later }],
      nowMs: now,
      movementSeq: () => "mv-1",
    });
    assert.deepEqual(r, { ok: false, code: "INSUFFICIENT_NON_RECALLED_STOCK" });
  });
});
