import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const ROOT = join(process.cwd(), "..", "..");
const schemaPath = join(ROOT, "apps", "api", "prisma", "schema.prisma");

function fieldContext(source: string, field: string): { docLines: string[]; fieldLine: string } {
  const lines = source.split("\n");
  const idx = lines.findIndex((l) => new RegExp(`^\\s*${field}\\s+`).test(l));
  assert.ok(idx >= 0, `field ${field} missing from schema.prisma`);
  const docLines: string[] = [];
  for (let j = idx - 1; j >= 0 && lines[j]!.trim().startsWith("///"); j--) docLines.unshift(lines[j]!.trim());
  return { docLines, fieldLine: lines[idx]!.trim() };
}

describe("FG-09 InvoiceLine.discountNeedsApproval additive deprecation", () => {
  it("column is LEFT in place (additive-only, never dropped) and marked @deprecated in schema docs", () => {
    const { docLines, fieldLine } = fieldContext(readFileSync(schemaPath, "utf8"), "discountNeedsApproval");
    assert.match(fieldLine, /^discountNeedsApproval\s+Boolean\s+@default\(false\)$/, "field shape unchanged so no migration needed");
    assert.ok(docLines.some((d) => d.includes("@deprecated")), `expected @deprecated doc comment above field, got ${JSON.stringify(docLines)}`);
    assert.ok(docLines.some((d) => d.includes("linesNeedingApproval") || d.includes("owner-finance-summary")), "doc comment must state accurately where the field is still read");
  });

  it("no migration drops discountNeedsApproval from InvoiceLine", () => {
    const mdir = join(ROOT, "apps", "api", "prisma", "migrations");
    for (const dir of readdirSync(mdir)) {
      let sql: string;
      try { sql = readFileSync(join(mdir, dir, "migration.sql"), "utf8"); } catch { continue; }
      assert.ok(!/DROP COLUMN[^\n]*discountNeedsApproval/i.test(sql), `migration ${dir} must not drop discountNeedsApproval`);
    }
  });

  it("BACKLOG FG-09 row is marked BUILT with leave-in-place deprecation decision recorded", () => {
    const backlog = readFileSync(join(ROOT, "_docs", "g01-finance-gaps", "BACKLOG.md"), "utf8");
    const row = backlog.split("\n").find((l) => l.startsWith("| FG-09 |"));
    assert.ok(row, "FG-09 row missing");
    const cells = row!.split("|").map((c) => c.trim());
    assert.equal(cells[3], "BUILT", "status column must be BUILT");
    assert.match(row!, /deprecat|in place|additive/i);
  });

  it("existing live read in owner-finance-summary (linesNeedingApproval) remains intact (additive-only, no behaviour removal)", () => {
    const svc = readFileSync(join(ROOT, "apps", "api", "src", "dashboard", "g01-s15a-owner-finance-summary.service.ts"), "utf8");
    assert.ok(svc.includes("discountNeedsApproval: true") && svc.includes("if (l.discountNeedsApproval) needingApproval++"));
  });
});
