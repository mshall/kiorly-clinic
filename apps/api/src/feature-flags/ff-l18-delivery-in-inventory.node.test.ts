/* G01 lane L18, S19 prohibition "never mark an OFF feature as delivered": the generated flag inventory (the repo's readiness output for flags) is now a
   consumer of `deliveryStatus`. Every row carries a delivery word derived from the effective state, in the committed file too. FIXTURE_TESTED on code defaults;
   the live TEST and live Clinic effective values stay UNVERIFIED (control plane). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildInventory, renderInventoryMarkdown, type InventoryRow } from "./flag-inventory";
import { deliveryStatus } from "./flag-delivery-claim";

const ROOT = join(__dirname, "..", "..", "..", "..");
const inv = buildInventory();
const parse = (md: string) => md.split("\n").filter((l) => /^\| `/.test(l)).map((l) => l.split("|").map((c) => c.trim()).filter((_, i, a) => i > 0 && i < a.length - 1));

describe("the generated flag inventory states delivery from the effective state", () => {
  const header = (md: string) => md.split("\n").find((l) => l.startsWith("| Key |")) ?? "";
  it("the table has a Delivery column naming the environment it describes", () => assert.match(header(renderInventoryMarkdown(inv)), /\| Delivery \(unmanaged TEST\) \|/));
  it("every row's delivery word equals deliveryStatus for that row, so an OFF flag is never DELIVERED", () => {
    const cols = header(renderInventoryMarkdown(inv)).split("|").map((c) => c.trim()).filter(Boolean);
    const iDel = cols.findIndex((c) => c.startsWith("Delivery")), iKey = cols.indexOf("Key"), iEff = cols.indexOf("Unmanaged TEST");
    const rows = parse(renderInventoryMarkdown(inv));
    assert.equal(rows.length, inv.rows.length);
    for (const r of rows) {
      const row = inv.rows.find((x) => `\`${x.key}\`` === r[iKey])!;
      assert.equal(r[iDel], deliveryStatus(row, "UNMANAGED_TEST"), r[iKey]);
      if (r[iEff] === "OFF") assert.equal(r[iDel], "BUILT_NOT_DELIVERED", r[iKey]);
    }
  });
  it("the summary line counts delivered flags exactly as the inventory counts ON flags", () => {
    const md = renderInventoryMarkdown(inv);
    const m = /Delivered to users on unmanaged TEST \(effective ON\): \*\*(\d+) of (\d+)\*\*/.exec(md);
    assert.ok(m, "summary line missing");
    assert.equal(Number(m![1]), inv.counts.effectiveOnUnmanagedTest);
    assert.equal(Number(m![2]), inv.counts.total);
  });
  it("a forged OFF row can never render as DELIVERED (the column reads state, not category or labels)", () => {
    const forged: InventoryRow = { ...inv.rows.find((r) => r.unmanagedEffective === "ON")!, key: "forged.off.flag", launchLocked: false, codeDefault: "ON", unmanagedEffective: "OFF" };
    const md = renderInventoryMarkdown({ ...inv, rows: [...inv.rows, forged] });
    const line = md.split("\n").find((l) => l.includes("`forged.off.flag`"))!;
    assert.match(line, /BUILT_NOT_DELIVERED/);
    assert.doesNotMatch(line.replace("BUILT_NOT_DELIVERED", ""), /DELIVERED/);
  });
  it("the committed inventory file carries the same delivery words (no hand-edited delivered claim)", () => {
    const committed = readFileSync(join(ROOT, "_docs", "flags", "FLAG_INVENTORY.md"), "utf8");
    assert.equal(committed, renderInventoryMarkdown(inv));
  });
});
