/**
 * J01 money fixture (T22): synthetic EGP 500 billed, 300 collected, 200 outstanding, 0 refunded;
 * then collect the last 200. A mismatched accountant export must not close the day.
 * Pure ledger — no I/O, no production flags. GitHub Actions CI (not skip).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type LedgerEntry, type VisitFact, buildDailyClose } from "./daily-close.core";
import { attemptClose, ledgerToExportRows } from "./daily-close-session.core";

const at = new Date("2026-12-13T16:00:00Z");
const e = (id: string, type: LedgerEntry["type"], amountMinor: number, o: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id,
  at,
  branchId: "b1",
  type,
  amountMinor,
  currency: "EGP",
  visitId: "v-j01",
  ...o,
});

const visits: VisitFact[] = [
  {
    visitId: "v-j01",
    appointmentId: "a-j01",
    branchId: "b1",
    scheduledValueMinor: 50_000,
    attended: true,
    recovered: false,
    day: "2026-12-13",
  },
];

describe("J01 money fixture (EGP 500 / 300 / 200 / 0)", () => {
  const partial: LedgerEntry[] = [e("chg", "CHARGE", 50_000), e("pay300", "PAYMENT", 30_000, { method: "CASH" })];

  it("500 billed, 300 collected, 200 outstanding, 0 refunded", () => {
    const c = buildDailyClose("2026-12-13", "EGP", partial, visits);
    assert.equal(c.chargesGross.minor, 50_000);
    assert.equal(c.collectedGross.minor, 30_000);
    assert.equal(c.refunds.minor, 0);
    assert.equal(c.outstanding.minor, 20_000);
    assert.deepEqual(c.outstanding.byVisit, [{ visitId: "v-j01", minor: 20_000 }]);
    assert.equal(c.netBilled.minor - c.collectedNet.minor, c.outstanding.minor);
    assert.deepEqual(c.problems, []);
  });

  it("collecting the last 200 zeros outstanding; still no refunds", () => {
    const settled = [...partial, e("pay200", "PAYMENT", 20_000, { method: "CASH" })];
    const c = buildDailyClose("2026-12-13", "EGP", settled, visits);
    assert.equal(c.collectedGross.minor, 50_000);
    assert.equal(c.refunds.minor, 0);
    assert.equal(c.outstanding.minor, 0);
  });

  it("T22: a mismatched export blocks close (false close is refused)", () => {
    const settled = [...partial, e("pay200", "PAYMENT", 20_000, { method: "CASH" })];
    const good = ledgerToExportRows(settled);
    const bad = good.map((r) => (r.entryId === "pay200" ? { ...r, amountMinor: r.amountMinor + 1 } : r));
    const blocked = attemptClose({
      prev: undefined,
      day: "2026-12-13",
      currency: "EGP",
      ledger: settled,
      exportRows: bad,
      visits,
      by: "fin",
      at,
    });
    assert.equal(blocked.ok, false);
    if (blocked.ok) return;
    assert.equal(blocked.code, "EXPORT_MISMATCH");
    const closed = attemptClose({
      prev: undefined,
      day: "2026-12-13",
      currency: "EGP",
      ledger: settled,
      exportRows: good,
      visits,
      by: "fin",
      at,
    });
    assert.equal(closed.ok, true);
  });
});
