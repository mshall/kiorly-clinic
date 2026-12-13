import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type LedgerEntry } from "./daily-close.core";
import { attemptClose, ledgerToExportRows, reopenAndClose } from "./daily-close-session.core";

const at = new Date("2026-12-12T18:00:00Z");
const e = (id: string, type: LedgerEntry["type"], amountMinor: number, o: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id,
  at,
  branchId: "b1",
  type,
  amountMinor,
  currency: "EGP",
  visitId: "v1",
  ...o,
});

describe("daily close session guard", () => {
  const ledger = [e("c1", "CHARGE", 10_000), e("p1", "PAYMENT", 10_000, { method: "CASH" })];
  const visits = [{ visitId: "v1", appointmentId: "a1", branchId: "b1", scheduledValueMinor: 10_000, attended: true, recovered: false, day: "2026-12-12" }];

  it("blocks close when export rows do not match the ledger", () => {
    const bad = ledgerToExportRows(ledger).map((r) => (r.entryId === "p1" ? { ...r, amountMinor: r.amountMinor + 1 } : r));
    const r = attemptClose({ prev: undefined, day: "2026-12-12", currency: "EGP", ledger, exportRows: bad, visits, by: "fin", at });
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.equal(r.code, "EXPORT_MISMATCH");
  });

  it("permits close when export reconciles; a retry with the same figures is idempotent", () => {
    const exportRows = ledgerToExportRows(ledger);
    const first = attemptClose({ prev: undefined, day: "2026-12-12", currency: "EGP", ledger, exportRows, visits, by: "fin", at });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.idempotent, false);
    const second = attemptClose({ prev: first.record, day: "2026-12-12", currency: "EGP", ledger, exportRows, visits, by: "fin", at });
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.idempotent, true);
    assert.equal(second.record.version, first.record.version);
  });

  it("after close, changed figures require reopen with a reason; then export must still reconcile", () => {
    const exportRows = ledgerToExportRows(ledger);
    const closed = attemptClose({ prev: undefined, day: "2026-12-12", currency: "EGP", ledger, exportRows, visits, by: "fin", at });
    assert.equal(closed.ok, true);
    if (!closed.ok) return;
    const ledger2 = [...ledger, e("p2", "PAYMENT", 5_000, { visitId: "v2", method: "CARD" })];
    const export2 = ledgerToExportRows(ledger2);
    const blocked = attemptClose({ prev: closed.record, day: "2026-12-12", currency: "EGP", ledger: ledger2, exportRows: export2, visits, by: "fin", at });
    assert.equal(blocked.ok, false);
    if (blocked.ok) return;
    assert.equal(blocked.code, "REOPEN_REQUIRED");
    const reopened = reopenAndClose({
      prev: closed.record,
      day: "2026-12-12",
      currency: "EGP",
      ledger: ledger2,
      exportRows: export2,
      visits: [...visits, { visitId: "v2", appointmentId: "a2", branchId: "b1", scheduledValueMinor: 5_000, attended: true, recovered: false, day: "2026-12-12" }],
      reason: "late card payment",
      by: "fin",
      at,
    });
    assert.equal(reopened.ok, true);
    if (!reopened.ok) return;
    assert.equal(reopened.record.version, 2);
  });
});