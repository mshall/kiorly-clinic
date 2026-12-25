/**
 * G01 S15-R056 ratchet (W489, FG-08 step 2): every write to a posted revenue row either goes through `withRevenueAmendmentHistory` (money amendments)
 * or is a listed, reasoned exception. A NEW `revenueEntry.update / updateMany / upsert / delete / deleteMany` in product code fails this test until the
 * author wraps it in the history wrapper (money fields) or adds a reasoned row here with review. Counts may go down, never up.
 * The closed-period guard and the trigger hardening are NOT here: the shared Accounting Period Engine units own them.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

const SRC = join(__dirname, "..");
const WRITE = /revenueEntry\.(update|updateMany|upsert|delete|deleteMany)\(/g;

/** file (relative to src) -> allowed count and why. `wrapped` sites sit inside `withRevenueAmendmentHistory`. */
const ALLOWED: Record<string, { max: number; wrapped: number; reason: string }> = {
  "common/visit-fee-ledger.ts": { max: 5, wrapped: 2, reason: "2 amendments wrapped (balance revised, balance collected); 3 non-money writes: re-attach to the encounter, collection mode and transfer channel" },
  "compliance/operation-revenue-ledger.ts": { max: 1, wrapped: 1, reason: "contract sync, wrapped" },
  "compliance/void-revenue-adjustments.ts": { max: 3, wrapped: 1, reason: "reduce net wrapped; encounter detach is not money; the void zeroing writes a RevenueVoidRecord in the same transaction" },
  "admin/data-explorer/admin-data-explorer.service.ts": { max: 1, wrapped: 0, reason: "admin row delete: purge path documented with step 4 (trigger hardening), owned by the period-engine units" },
  "staging/sales-demo-reset.ts": { max: 1, wrapped: 0, reason: "synthetic demo tenant reset, never a real tenant" },
};

function sourceFiles(dir = SRC): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "node_modules") out.push(...sourceFiles(full));
    } else if (e.name.endsWith(".ts") && !e.name.endsWith(".d.ts") && !/\.test\.ts$/.test(e.name)) out.push(relative(SRC, full));
  }
  return out;
}

describe("posted revenue writes stay on the history wrapper (S15-R056 ratchet)", () => {
  const counts = new Map<string, { n: number; wrapped: number }>();
  for (const f of sourceFiles()) {
    const text = readFileSync(join(SRC, f), "utf8");
    const n = [...text.matchAll(WRITE)].length;
    if (n === 0) continue;
    const wrapped = [...text.matchAll(/withRevenueAmendmentHistory\(tx,/g)].length;
    counts.set(f, { n, wrapped });
  }

  it("no file has more writes than its reasoned allowance, and no new file writes posted revenue", () => {
    const over = [...counts].filter(([f, c]) => c.n > (ALLOWED[f]?.max ?? 0)).map(([f, c]) => `${f}: ${c.n} > ${ALLOWED[f]?.max ?? 0}`);
    assert.deepEqual(over, [], "wrap the write in withRevenueAmendmentHistory (money fields) or add a reasoned, reviewed row to ALLOWED");
  });

  it("every allowance still matches reality (lower the number when a write is removed)", () => {
    const stale = Object.entries(ALLOWED).filter(([f, a]) => (counts.get(f)?.n ?? 0) < a.max).map(([f, a]) => `${f}: allowed ${a.max}, found ${counts.get(f)?.n ?? 0}`);
    assert.deepEqual(stale, []);
  });

  it("the wrapped sites really are wrapped", () => {
    const missing = Object.entries(ALLOWED).filter(([f, a]) => (counts.get(f)?.wrapped ?? 0) < a.wrapped).map(([f]) => f);
    assert.deepEqual(missing, []);
  });
});
