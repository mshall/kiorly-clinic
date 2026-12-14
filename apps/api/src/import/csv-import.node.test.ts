import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dryRunEqualsCommit,
  parseCsvRecordsDetailed,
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

  describe("R05–R07 structural validation (column count, quotes, required fields)", () => {
    const H = "sourceId,name,amountMinor\n";

    it("08C / P0.04: person,city,fee (wrong headers) never positional-falls-back to money rows", () => {
      assert.throws(
        () => parseCsv("person,city,fee\n1,Cairo,500\n"),
        (e: Error & { code?: string }) => e.code === "CSV_HEADER_REQUIRED",
      );
      assert.throws(
        () => parseCsv("foo,bar,baz\n1,A,500\n"),
        (e: Error & { code?: string }) => e.code === "CSV_HEADER_REQUIRED",
      );
    });

    it("R05 / Regression A: `1,A,500,000` (4 columns in a 3-column schema) is REJECTED, never accepted as 500", () => {
      const rows = parseCsv(`${H}1,A,500,000\n`);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.structuralError?.kind, "COLUMN_COUNT");
      assert.equal(rows[0]!.amountMinor, undefined);
      const report = preview(rows, new Set());
      assert.equal(report.accepted.length, 0);
      assert.equal(report.totalMinor, 0);
      assert.deepEqual(report.invalid, ["1"]);
      assert.equal(report.errors[0]!.category, "COLUMN_COUNT");
      assert.match(report.errors[0]!.message, /Expected 3 columns but found 4/);
    });

    it("R05: too few columns are rejected too (not treated as missing/zero)", () => {
      const report = preview(parseCsv(`${H}1,A\n`), new Set());
      assert.equal(report.accepted.length, 0);
      assert.equal(report.errors[0]!.category, "COLUMN_COUNT");
    });

    it("R05: a properly quoted thousands separator is still accepted as a field then rejected as invalid minor amount", () => {
      const report = preview(parseCsv(`${H}1,A,"500,000"\n`), new Set());
      assert.equal(report.accepted.length, 0);
      assert.equal(report.errors[0]!.category, "INVALID_AMOUNT");
    });

    it("R06 / Regression B: `2,,500` (empty name) is REJECTED as a required-field error", () => {
      const report = preview(parseCsv(`${H}2,,500\n`), new Set());
      assert.equal(report.accepted.length, 0);
      assert.equal(report.totalMinor, 0);
      assert.deepEqual(report.invalid, ["2"]);
      assert.equal(report.errors[0]!.category, "REQUIRED");
      assert.equal(report.errors[0]!.column, "name");
    });

    it("R06: whitespace-only name is also REQUIRED", () => {
      const report = preview(parseCsv(`${H}2,   ,500\n`), new Set());
      assert.equal(report.accepted.length, 0);
      assert.equal(report.errors[0]!.category, "REQUIRED");
    });

    it('R07 / Regression C: `3,B,500"` (malformed quotation) is REJECTED, never accepted as 500', () => {
      const rows = parseCsv(`${H}3,B,500"\n`);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]!.structuralError?.kind, "MALFORMED_QUOTE");
      assert.equal(rows[0]!.amountMinor, undefined);
      const report = preview(rows, new Set());
      assert.equal(report.accepted.length, 0);
      assert.equal(report.totalMinor, 0);
      assert.equal(report.errors[0]!.category, "MALFORMED_QUOTE");
    });

    it("R07: stray quote mid-field, text after closing quote, and unterminated quote are all rejected", () => {
      for (const bad of ['4,B"x,500', '5,"B"x,500', '6,"B,500']) {
        const report = preview(parseCsv(`${H}${bad}\n`), new Set());
        assert.equal(report.accepted.length, 0, bad);
        assert.equal(report.errors[0]!.category, "MALFORMED_QUOTE", bad);
      }
    });

    it("R07: a malformed row does not poison neighbouring good rows", () => {
      const report = preview(parseCsv(`${H}1,Ok,100\n3,B,500"\n2,Fine,200\n`), new Set());
      assert.deepEqual(report.accepted.map((r) => r.sourceId), ["1", "2"]);
      assert.equal(report.totalMinor, 300);
      assert.deepEqual(report.invalid, ["3"]);
    });

    it("valid RFC4180 quoting still works: escaped quotes, embedded newline, empty quoted field", () => {
      const rows = parseCsv(`${H}1,"He said ""hi""",100\n2,"two\nlines",200\n`);
      assert.equal(rows.length, 2);
      assert.equal(rows[0]!.name, 'He said "hi"');
      assert.equal(rows[1]!.name, "two\nlines");
      assert.equal(rows[1]!.line, 3);
      assert.equal(preview(rows, new Set()).accepted.length, 2);
      assert.equal(parseCsvRecordsDetailed('a,"",c\n')[0]!.cells.length, 3);
    });

    it("reports physical line numbers (blank lines and multi-line records counted)", () => {
      const rows = parseCsv(`${H}\n1,A,abc\n2,"x\ny",5,9\n`);
      assert.equal(rows[0]!.line, 3);
      assert.equal(rows[1]!.line, 4);
      assert.equal(rows[1]!.structuralError?.kind, "COLUMN_COUNT");
    });

    it("CRLF and BOM files parse without structural errors", () => {
      const rows = parseCsv("\uFEFFsourceId,name,amountMinor\r\n1,A,10\r\n2,B,20\r\n");
      assert.equal(rows.length, 2);
      assert.equal(preview(rows, new Set()).accepted.length, 2);
    });
  });
});
