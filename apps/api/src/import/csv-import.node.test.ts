import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dryRunEqualsCommit, parseCsv, preview } from "./csv-import.core";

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
    assert.equal(dryRunEqualsCommit(again, preview(parseCsv("sourceId,name,amountMinor\nS1,Amina,10000\n"), new Set())), true);
  });
});
