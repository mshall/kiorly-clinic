/**
 * V5 closure (criterion 4): no duplicate financial posting, no cross-currency aggregation.
 * Synthetic data only; pure cores plus DashboardService / assistant read paths with an in-memory Prisma stub.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RevenueStatus } from "@prisma/client";
import { singleCurrencyTotal, totalsByCurrency } from "../common/single-currency";
import { DashboardService } from "../dashboard/dashboard.service";
import { buildDailyClose } from "../ops-depth/daily-close.core";
import { revenueRowsToLedger, type RevenueLedgerRow } from "../ops-depth/revenue-ledger.adapter";
import { dayCloseSplit, newExcessLedger, planPayment, resolveExcess } from "./overpayment.core";

const NOW = Date.parse("2026-12-15T10:00:00Z");
const pay = (paymentId: string, currency: string, outstandingMinor: number, receivedMinor: number, policy: "UNAPPLIED_CREDIT" | "CAPTURED" = "UNAPPLIED_CREDIT") =>
  planPayment({ currency, outstandingMinor, receivedMinor, paymentId, policy, nowMs: NOW, owner: "cashier-1" });

describe("V5 money: currency helpers never sum across currencies", () => {
  it("singleCurrencyTotal is null for mixed currencies and a sum for one", () => {
    assert.equal(singleCurrencyTotal([{ currency: "EGP", a: 5 }, { currency: "AED", a: 7 }], (r) => r.a), null);
    assert.equal(singleCurrencyTotal([{ currency: "EGP", a: 5 }, { currency: "EGP", a: 7 }], (r) => r.a), 12);
    assert.equal(singleCurrencyTotal([], () => 1), 0);
  });
  it("totalsByCurrency groups, sums within a currency and sorts", () => {
    const r = totalsByCurrency([{ currency: "EGP", a: 5 }, { currency: "AED", a: 7 }, { currency: "EGP", a: 1 }], (x) => x.a);
    assert.deepEqual(r, [{ currency: "AED", amount: 7 }, { currency: "EGP", amount: 6 }]);
  });
});

describe("V5 money: day-close split (FIN-05) is per currency and replay-safe", () => {
  it("EGP 500 + AED 500 are reported per currency; scalars are null (never 1000)", () => {
    const egp = pay("p-egp", "EGP", 50000, 60000);
    const aed = pay("p-aed", "AED", 50000, 60000);
    const s = dayCloseSplit([egp, aed], newExcessLedger());
    assert.equal(s.confirmedRevenueMinor, null);
    assert.equal(s.unappliedCreditMinor, null);
    assert.deepEqual(s.byCurrency.EGP, { confirmedRevenueMinor: 50000, unappliedCreditMinor: 10000, suspenseExcessMinor: 0 });
    assert.deepEqual(s.byCurrency.AED, { confirmedRevenueMinor: 50000, unappliedCreditMinor: 10000, suspenseExcessMinor: 0 });
  });
  it("open exceptions in two currencies are not summed into one suspense figure", () => {
    const a = pay("e1", "EGP", 50000, 60000, "CAPTURED");
    const b = pay("e2", "AED", 50000, 70000, "CAPTURED");
    assert.ok(a.ok && b.ok && a.exception && b.exception);
    const ledger = newExcessLedger();
    ledger.open(a.exception!); ledger.open(b.exception!);
    const s = dayCloseSplit([a, b], ledger);
    assert.equal(s.suspenseExcessMinor, null);
    assert.equal(s.byCurrency.EGP!.suspenseExcessMinor, 10000);
    assert.equal(s.byCurrency.AED!.suspenseExcessMinor, 20000);
  });
  it("a replayed plan (same paymentId) is counted once and reported; a conflicting replay is not counted", () => {
    const p = pay("p1", "EGP", 50000, 60000);
    const again = pay("p1", "EGP", 50000, 60000);
    const conflicting = pay("p1", "EGP", 40000, 90000);
    const s = dayCloseSplit([p, again, conflicting], newExcessLedger());
    assert.equal(s.confirmedRevenueMinor, 50000);
    assert.equal(s.unappliedCreditMinor, 10000);
    assert.deepEqual(s.replays, ["p1"]);
    assert.deepEqual(s.conflicts, ["p1"]);
  });
  it("single currency keeps the scalar split", () => {
    const s = dayCloseSplit([pay("a", "EGP", 100, 100), pay("b", "EGP", 200, 200)], newExcessLedger());
    assert.equal(s.confirmedRevenueMinor, 300);
  });
});

describe("V5 money: idempotent posting by key", () => {
  it("planPayment is deterministic per paymentId: same key gives the same journal and exception id", () => {
    const a = pay("k1", "EGP", 50000, 60000, "CAPTURED");
    const b = pay("k1", "EGP", 50000, 60000, "CAPTURED");
    assert.deepEqual(a, b);
    assert.ok(a.ok && a.exception);
    assert.equal(a.exception!.id, "exc:k1");
  });
  it("opening the same exception twice keeps one; resolving twice (also after branch close) posts once", () => {
    const p = pay("k2", "EGP", 50000, 60000, "CAPTURED");
    assert.ok(p.ok && p.exception);
    const ledger = newExcessLedger();
    ledger.open(p.exception!); ledger.open(p.exception!);
    assert.equal(ledger.openItems().length, 1);
    const first = resolveExcess(ledger, { exceptionId: "exc:k2", action: "REFUND", approvedBy: "mgr-1", nowMs: NOW, branchClosed: false });
    const retry = resolveExcess(ledger, { exceptionId: "exc:k2", action: "REFUND", approvedBy: "mgr-1", nowMs: NOW + 1000, branchClosed: true });
    assert.ok(first.ok && retry.ok);
    if (first.ok && retry.ok) { assert.equal(first.replay, false); assert.equal(retry.replay, true); }
    assert.equal(ledger.entries().length, 1);
    const other = resolveExcess(ledger, { exceptionId: "exc:k2", action: "APPLY", approvedBy: "mgr-2", nowMs: NOW, branchClosed: false });
    assert.deepEqual(other, { ok: false, code: "ALREADY_RESOLVED_DIFFERENTLY" });
    assert.equal(ledger.entries().length, 1);
  });
  it("the owner cannot approve their own exception", () => {
    const p = pay("k3", "EGP", 50000, 60000, "CAPTURED");
    assert.ok(p.ok && p.exception);
    const ledger = newExcessLedger(); ledger.open(p.exception!);
    assert.deepEqual(resolveExcess(ledger, { exceptionId: "exc:k3", action: "REFUND", approvedBy: "cashier-1", nowMs: NOW, branchClosed: false }), { ok: false, code: "DISTINCT_APPROVER_REQUIRED" });
    assert.equal(ledger.entries().length, 0);
  });
  it("a replayed revenue row (same id) posts to the daily close once; a foreign-currency row is excluded and reported", () => {
    const row = (id: string, currency: string): RevenueLedgerRow => ({
      id, postedAt: new Date("2026-12-15T09:00:00Z"), clinicId: "b1", status: RevenueStatus.POSTED, netAmount: 100, currency,
      encounterId: "v1", appointmentId: null, collectionMode: null,
    });
    const { entries, splitTotals } = revenueRowsToLedger([row("r1", "EGP"), row("r1", "EGP"), row("r2", "AED")]);
    const close = buildDailyClose("2026-12-15", "EGP", entries, [], splitTotals);
    assert.equal(close.collectedGross.minor, 10000);
    assert.deepEqual(close.problems.map((p) => p.code).sort(), ["CURRENCY_MIXED", "DUPLICATE_ENTRY_ID"]);
  });
});

describe("V5 money: clinic 'today' collected is per currency", () => {
  const prismaWith = (groups: { currency: string; _sum: { netAmount: number | null } }[]) => ({
    clinic: { findFirst: async () => ({ id: "c1", timezone: "Africa/Cairo" }) },
    tenant: { findFirst: async () => ({ market: { defaultTimezone: "Africa/Cairo" } }) },
    appointment: { count: async () => 0 },
    encounter: { count: async () => 0 },
    revenueEntry: { groupBy: async () => groups },
  });
  const svc = (g: Parameters<typeof prismaWith>[0]) => new DashboardService(prismaWith(g) as never, {} as never);

  it("EGP + AED posted today: collected is null and both currencies are listed", async () => {
    const r = await svc([{ currency: "EGP", _sum: { netAmount: 500 } }, { currency: "AED", _sum: { netAmount: 300 } }]).clinicToday("t1", "c1");
    assert.equal(r.collected, null);
    assert.deepEqual(r.collectedByCurrency, [{ currency: "AED", amount: 300 }, { currency: "EGP", amount: 500 }]);
  });
  it("one currency keeps the scalar; no revenue is 0", async () => {
    const one = await svc([{ currency: "EGP", _sum: { netAmount: 500 } }]).clinicToday("t1", "c1");
    assert.equal(one.collected, 500);
    const none = await svc([]).clinicToday("t1", "c1");
    assert.equal(none.collected, 0);
  });
});
