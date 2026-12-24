/**
 * S12-R017 (G01, DeepSeek): commission basis persistence guard.
 * Fails if the persisted basis columns are dropped from the KiorlyCommissionDecision model or its additive migration.
 * Synthetic, pure node test (no database).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const HERE = import.meta.dirname;
const SCHEMA = join(HERE, "..", "..", "prisma", "schema.prisma");
const MIGRATION = join(HERE, "..", "..", "prisma", "migrations", "20270107120000_growth_sponsored_promotions", "migration.sql");
const BASIS = ["feeBasisMinor", "sponsoredDiscountMinor", "basisPolicyVersion"];

describe("S12-R017 commission basis persistence", () => {
  it("KiorlyCommissionDecision keeps the three basis columns", () => {
    const s = readFileSync(SCHEMA, "utf8");
    const model = s.match(/model KiorlyCommissionDecision \{[\s\S]*?\n\}/);
    assert.ok(model, "model KiorlyCommissionDecision not found");
    for (const f of BASIS) assert.match(model![0], new RegExp(`\\b${f}\\b`), `missing ${f}`);
  });

  it("the additive migration adds the three basis columns to the table", () => {
    const m = readFileSync(MIGRATION, "utf8");
    for (const f of BASIS) assert.match(m, new RegExp(`ALTER TABLE "KiorexCommissionDecision" ADD COLUMN IF NOT EXISTS "${f}"`), `missing migration column ${f}`);
  });

  it("the commission write path sets the basis fields (not a dead column)", () => {
    const src = readFileSync(join(HERE, "commission-charge.service.ts"), "utf8");
    for (const f of BASIS) assert.match(src, new RegExp(`\\b${f}\\b`), `write path does not reference ${f}`);
  });
});
