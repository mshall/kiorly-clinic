import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { accountingPeriod } from "@kiorly/engines";
import { CLINIC_NOT_APPLICABLE_CHECKS, U2_REPORTED_CHECKS } from "./accounting-period-facts";

const policy = { materialityMinorByCurrency: {}, exceptableChecks: [], blockingWarnChecks: [] };
const base = { periodKind: "MONTH" as const, periodLabel: "FY2027-P01", policy, preparerId: "prep1", nowMs: Date.parse("2027-02-10T10:00:00Z") };

describe("readiness facts (fail closed: an unreported check is NOT_EVALUATED and blocks)", () => {
  it("a check the adapter does not report blocks: U2 reported checks alone can never finalise a close", () => {
    const facts = U2_REPORTED_CHECKS.map((check) => ({ check, currency: "EGP", count: 0, valueMinor: 0 }));
    const report = accountingPeriod.evaluateReadiness({ ...base, facts, notApplicable: [] });
    assert.equal(report.canFinalise, false);
    assert.equal(report.reason, "NOT_EVALUATED");
    assert.ok(report.notEvaluated.includes("UNRECONCILED_PAYMENTS"));
    assert.ok(!report.notEvaluated.includes("REVENUE_RECONCILIATION"));
    assert.ok(report.notEvaluated.includes("PAYMENT_SETTLEMENT_DRIFT"));
    assert.ok(report.notEvaluated.includes("AMEND_WITHOUT_HISTORY"));
    for (const c of U2_REPORTED_CHECKS) assert.ok(!report.notEvaluated.includes(c), `${c} was reported`);
  });

  it("only explicitly notApplicable checks leave the blocker list (Clinic: no stock ledger => INVENTORY_MISMATCH)", () => {
    const facts = U2_REPORTED_CHECKS.map((check) => ({ check, currency: "EGP", count: 0, valueMinor: 0 }));
    const report = accountingPeriod.evaluateReadiness({ ...base, facts, notApplicable: [...CLINIC_NOT_APPLICABLE_CHECKS] });
    assert.ok(!report.notEvaluated.includes("INVENTORY_MISMATCH"));
    assert.equal(report.notEvaluated.length, accountingPeriod.READINESS_CATALOGUE.filter((d) => d.severity === "BLOCKER").length - U2_REPORTED_CHECKS.length - CLINIC_NOT_APPLICABLE_CHECKS.length);
  });

  it("empty materiality means every discrepancy is material; a reported discrepancy blocks", () => {
    const facts: accountingPeriod.ReadinessFact[] = [
      ...U2_REPORTED_CHECKS.filter((c) => c !== "EXPENSE_RECONCILIATION").map((check) => ({ check, currency: "EGP", count: 0, valueMinor: 0 })),
      { check: "EXPENSE_RECONCILIATION", currency: "EGP", count: 1, valueMinor: 1 },
    ];
    const report = accountingPeriod.evaluateReadiness({ ...base, facts, notApplicable: [...CLINIC_NOT_APPLICABLE_CHECKS] });
    const expense = report.results.find((r) => r.check === "EXPENSE_RECONCILIATION")!;
    assert.equal(expense.material, true);
    assert.equal(expense.blocks, true);
    assert.ok(report.blockers.some((b) => b.check === "EXPENSE_RECONCILIATION"));
    assert.equal(report.reason, "NOT_EVALUATED"); // unreported checks still block first
  });

  it("with a configured materiality above the discrepancy the IF_MATERIAL check is not material", () => {
    const facts: accountingPeriod.ReadinessFact[] = [
      ...U2_REPORTED_CHECKS.filter((c) => c !== "EXPENSE_RECONCILIATION").map((check) => ({ check, currency: "EGP", count: 0, valueMinor: 0 })),
      { check: "EXPENSE_RECONCILIATION", currency: "EGP", count: 1, valueMinor: 100 },
    ];
    const report = accountingPeriod.evaluateReadiness({ ...base, facts, notApplicable: [...CLINIC_NOT_APPLICABLE_CHECKS], policy: { ...policy, materialityMinorByCurrency: { EGP: 500 } } });
    const expense = report.results.find((r) => r.check === "EXPENSE_RECONCILIATION")!;
    assert.equal(expense.material, false);
    assert.equal(expense.blocks, false);
  });

  it("ALWAYS checks block even with zero value; MIXED_CURRENCY is never exceptable", () => {
    const facts: accountingPeriod.ReadinessFact[] = [
      ...U2_REPORTED_CHECKS.filter((c) => c !== "MIXED_CURRENCY").map((check) => ({ check, currency: "EGP", count: 0, valueMinor: 0 })),
      { check: "MIXED_CURRENCY", currency: "EGP", count: 1, valueMinor: 0 },
    ];
    const report = accountingPeriod.evaluateReadiness({ ...base, facts, notApplicable: [...CLINIC_NOT_APPLICABLE_CHECKS], exceptions: [{ check: "MIXED_CURRENCY", currency: "EGP", amountMinor: 100, justification: "x", acceptedBy: { id: "boss", role: "OWNER" }, expiresAtMs: base.nowMs + 1000 }], policy: { ...policy, exceptableChecks: ["MIXED_CURRENCY"] } });
    const mixed = report.results.find((r) => r.check === "MIXED_CURRENCY")!;
    assert.equal(mixed.blocks, true);
    assert.equal(mixed.excepted, false);
  });
});
