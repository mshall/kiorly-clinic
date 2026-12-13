import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dryRunEqualsCommit,
  parseAmountMinor,
  parseCsv,
  preview,
} from "./csv-import.core";

const csv = "sourceId,name,amountMinor\nS1,Amina,10000\nS2,=CMD,1\nS1,Amina,10000\n";

describe("csv import", () => {
  it("previews, skips formulas, and reimport is duplicate-only", () => {
    const rows = parseCsv(csv);
    const first = preview(rows, new Set());
    assert.equal(first.accepted.length, 1);
    assert.deepEqual(first.invalid, ["S2"]);
    const second = preview(rows, new Set(first.accepted.map((r) => r.sourceId)));
    assert.ok(second.duplicates.includes("S1"));
    assert.equal(second.duplicates.length >= 1, true);
    assert.equal(second.accepted.length, 0);
    const again = preview(parseCsv("sourceId,name,amountMinor\nS1,Amina,10000\n"), new Set());
    assert.equal(
      dryRunEqualsCommit(
        again,
        preview(parseCsv("sourceId,name,amountMinor\nS1,Amina,10000\n"), new Set()),
      ),
      true,
    );
  });

  it("V6-001 rejects invalid amount abc (does not coerce to zero)", () => {
    const rows = parseCsv("sourceId,name,amountMinor\n1,Test,abc\n");
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.amountError, "invalid");
    assert.equal(rows[0]!.amountMinor, undefined);
    const report = preview(rows, new Set());
    assert.equal(report.accepted.length, 0);
    assert.deepEqual(report.invalid, ["1"]);
    assert.equal(report.errors[0]!.category, "INVALID_AMOUNT");
    assert.equal(report.totalMinor, 0);
  });

  it("V6-002 preserves quoted name with comma and amount 50000", () => {
    const rows = parseCsv('sourceId,name,amountMinor\n2,"Branch, Test",50000\n');
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.name, "Branch, Test");
    assert.equal(rows[0]!.amountMinor, 50000);
    const report = preview(rows, new Set());
    assert.equal(report.accepted.length, 1);
    assert.equal(report.totalMinor, 50000);
  });

  it("V6-003 rejects missing amount (does not accept as zero)", () => {
    const rows = parseCsv("sourceId,name,amountMinor\n3,Missing,\n");
    assert.equal(rows[0]!.amountError, "missing");
    const report = preview(rows, new Set());
    assert.equal(report.accepted.length, 0);
    assert.equal(report.errors[0]!.category, "MISSING_AMOUNT");
  });

  it("V6-004 repeated preview is side-effect free and deterministic", () => {
    const existing = new Set<string>(["KEEP"]);
    const snapshot = new Set(existing);
    const rows = parseCsv("sourceId,name,amountMinor\nN1,New,100\n");
    const a = preview(rows, existing);
    const b = preview(rows, existing);
    assert.deepEqual([...existing].sort(), [...snapshot].sort());
    assert.equal(existing.has("N1"), false);
    assert.equal(a.accepted.length, 1);
    assert.equal(b.accepted.length, 1);
    assert.equal(dryRunEqualsCommit(a, b), true);
  });

  it("accepts legitimate zero balances", () => {
    const rows = parseCsv("sourceId,name,amountMinor\nZ1,Zero,0\n");
    assert.equal(rows[0]!.amountMinor, 0);
    const report = preview(rows, new Set());
    assert.equal(report.accepted.length, 1);
    assert.equal(report.totalMinor, 0);
  });

  it("preserves quoted Arabic name with punctuation", () => {
    const rows = parseCsv('sourceId,name,amountMinor\nA1,"فرع، القاهرة",2500\n');
    assert.equal(rows[0]!.name, "فرع، القاهرة");
    assert.equal(rows[0]!.amountMinor, 2500);
  });

  it("normalizes Arabic-Indic digits in amounts", () => {
    assert.deepEqual(parseAmountMinor("٥٠٠٠٠"), { kind: "ok", minor: 50000 });
  });

  it("rejects invalid decimals in minor-unit column", () => {
    assert.equal(parseAmountMinor("50.00").kind, "invalid");
    assert.equal(parseAmountMinor("50,000").kind, "invalid");
  });
});
