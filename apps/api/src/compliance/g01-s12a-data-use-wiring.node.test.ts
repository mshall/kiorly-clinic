/**
 * G01 S12 R002 (lane s12a): "enforce the data-use matrix". Synthetic data only, pure node tests, no database.
 *
 * What exists (CODE-READ + tested in data-use-matrix.node.test.ts): a fail-closed pure decision (`decideDataUse` / `assertDataUseAllowed`) over the M1-M16 register, and ONE
 * production call site, the marketplace-invitation controller (M9, REAL_DATA). This file pins the honest state so it cannot drift:
 *  1. the set of production call sites equals the wiring register (removing the M9 gate, or wiring a new item without registering it, fails here);
 *  2. wired and unwired items together are exactly M1..M16, with no overlap (a newly wired item must move out of the unwired list);
 *  3. every unwired item is, by its own row, still REAL_DATA-blocked pending the three external approvals, so wiring it today could only deny: the wiring waits for the DPO,
 *     LEGAL and PRODUCT_OWNER approvals recorded as signed evidence, never for code. No approval is fabricated here;
 *  4. the decision is fail closed for the wired item with every principal role (tenant owner included), and the gate runs BEFORE the service in the controller.
 * Not claimed: that every item is enforced at runtime. R002 stays partial until the other items are wired after their approvals.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { assertDataUseAllowed, DATA_USE_MATRIX, DATA_USE_MATRIX_ITEM_IDS, type DataUseItemId } from "./data-use-matrix";

const SRC = join(__dirname, "..");
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, "$1");
function sources(): Array<{ file: string; text: string }> {
  const out: Array<{ file: string; text: string }> = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules") walk(p); continue; }
      if (e.name.endsWith(".ts") && !/\.(test|spec)\.ts$/.test(e.name)) out.push({ file: relative(SRC, p), text: strip(readFileSync(p, "utf8")) });
    }
  };
  walk(SRC);
  return out;
}
/** Production call sites of the gate: file and the item ids named in the call. */
export function gateCallSites(all: Array<{ file: string; text: string }>): Array<{ file: string; items: string[] }> {
  return all
    .filter((s) => !/^compliance\/data-use-matrix(\.contract)?\.ts$/.test(s.file))
    .map((s) => ({ file: s.file, items: [...s.text.matchAll(/\b(?:assertDataUseAllowed|decideDataUse)\(\s*\{[^}]*?itemId:\s*"(M\d+)"/g)].map((m) => m[1]) }))
    .filter((s) => /\b(?:assertDataUseAllowed|decideDataUse)\(/.test(all.find((a) => a.file === s.file)!.text))
    .sort((a, b) => a.file.localeCompare(b.file));
}

/** Wiring register: shrink the UNWIRED list only by wiring an item behind its recorded approvals. */
const WIRED: ReadonlyArray<{ item: DataUseItemId; file: string }> = [{ item: "M9", file: "patients/acquisition-invite.controller.ts" }];
const WIRED_ITEMS = new Set<string>(WIRED.map((w) => w.item));
const UNWIRED = DATA_USE_MATRIX_ITEM_IDS.filter((id) => !WIRED_ITEMS.has(id));

describe("S12-R002 the data-use matrix is enforced where it is wired, and the wiring register cannot drift", () => {
  const all = sources();
  it("the production call sites are exactly the registered ones", () => {
    const sites = gateCallSites(all);
    assert.deepEqual(sites.map((s) => ({ file: s.file, items: s.items })), WIRED.map((w) => ({ file: w.file, items: [w.item] })));
    assert.ok(all.length > 800, "the scan is not vacuous");
  });
  it("wired and unwired items are exactly M1..M16 with no overlap", () => {
    assert.equal(WIRED.length + UNWIRED.length, DATA_USE_MATRIX_ITEM_IDS.length);
    assert.deepEqual([...WIRED_ITEMS, ...UNWIRED].sort(), [...DATA_USE_MATRIX_ITEM_IDS].sort());
    assert.equal(UNWIRED.length, 15);
  });
  it("every unwired item is still REAL_DATA-blocked pending all three external approvals (no wiring before the approvals are recorded)", () => {
    for (const id of UNWIRED) {
      const row = DATA_USE_MATRIX[id];
      assert.equal(row.realDataActivation, "BLOCKED_PENDING_EXTERNAL_APPROVAL", id);
      assert.deepEqual(row.externalApprovals, { DPO: "PENDING", LEGAL: "PENDING", PRODUCT_OWNER: "PENDING" }, id);
      assert.equal(row.roleClassification.status, "PENDING_PRODUCT_OWNER_APPROVAL", id);
    }
  });
  it("the wired gate refuses real data for every Clinic role, tenant owner included, with a 403", () => {
    for (const role of Object.values(UserRole)) {
      assert.throws(
        () => assertDataUseAllowed({ itemId: "M9", purpose: "MARKETPLACE_ACQUISITION", dataMode: "REAL_DATA", principal: { role, additionalRoles: [], isTenantOwner: true } }),
        (e: unknown) => (e as { getStatus?: () => number }).getStatus?.() === 403,
        String(role),
      );
    }
  });
  it("in the controller the gate runs inside the staff check, before any service call", () => {
    const c = all.find((s) => s.file === "patients/acquisition-invite.controller.ts")!.text;
    const gate = c.indexOf("assertDataUseAllowed(");
    assert.ok(gate > 0);
    assert.ok(gate < c.indexOf("this.invites.list("));
    assert.ok(gate < c.indexOf("this.invites.requestPermission("));
    assert.ok(c.slice(c.indexOf("private assertStaff"), gate).includes("hasAnyRole"));
  });
});

describe("S12-R002 red-first: the scanner fails on synthetic violations", () => {
  it("finds a new call site and ignores comments, tests and the matrix module itself", () => {
    const fake = [
      { file: "patients/x.controller.ts", text: strip('assertDataUseAllowed({ itemId: "M2", purpose: "CARE_DELIVERY", dataMode: "REAL_DATA", principal: u });') },
      { file: "patients/y.controller.ts", text: strip('// assertDataUseAllowed({ itemId: "M3" })') },
      { file: "compliance/data-use-matrix.ts", text: strip('export function assertDataUseAllowed({ itemId: "M1" })') },
    ];
    assert.deepEqual(gateCallSites(fake), [{ file: "patients/x.controller.ts", items: ["M2"] }]);
  });
  it("a removed gate would be seen: the register still names a file whose text has no call", () => {
    assert.deepEqual(gateCallSites([{ file: "patients/acquisition-invite.controller.ts", text: "export class C {}" }]), []);
  });
});
