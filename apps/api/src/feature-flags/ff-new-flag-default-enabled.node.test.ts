/**
 * Enable sweep guard (founder, 22 Dec 2026): a NEW product flag is created ENABLED. CI fails when
 *  1. a registered product flag is launch-locked but is neither in the frozen baseline nor in an exempt category (flag-categories.ts);
 *  2. a migration inserts a feature-flag row with enabled = false, or flips one to false, for a key outside the reviewed allowlist;
 *  3. the committed `_docs/flags/FLAG_INVENTORY.json` / `.md` drift from the registry (regenerate: `npx tsx scripts/export-flag-inventory.ts`).
 * It never changes a flag value and never touches the MFA step-up on the admin write path.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { CLINIC_FLAG_DEFINITIONS, type FlagDefinition } from "./feature-flag-keys";
import { categorizeFlag } from "./flag-categories";
import { buildInventory, renderInventoryMarkdown } from "./flag-inventory";

const ROOT = join(__dirname, "..", "..", "..", "..");
const MIGRATIONS = join(ROOT, "apps", "api", "prisma", "migrations");

/** Reviewed rows that are legitimately created disabled: real WhatsApp BSP stays off until credentials exist (providers stay mock). */
const DISABLED_ROW_ALLOWLIST = new Set<string>(["whatsapp_reminders"]);
/** Reviewed retirement: `eta_receipts` was removed from the product (20 Apr 2027 migration), so its rows are switched off, not a new disabled flag. */
const RETIREMENT_MIGRATIONS = new Set<string>(["20270416090000_retire_eta_receipts_flags"]);

function lockedProductOffenders(defs: readonly Pick<FlagDefinition, "key" | "class" | "launchLocked">[], baseline: ReadonlySet<string>): string[] {
  return defs.filter((d) => d.launchLocked && categorizeFlag(d) === "LAUNCH_LOCKED_PRODUCT" && !baseline.has(d.key)).map((d) => d.key);
}

function disabledRows(sql: string): string[] {
  const bad: string[] = [];
  for (const stmt of sql.split(/;\s*(?:\n|$)/)) {
    if (/INSERT\s+INTO\s+"(?:Market|Tenant)?FeatureFlag"/i.test(stmt)) {
      const re = /'([a-z0-9_.]+)'\s*,\s*(true|false)\b/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(stmt))) if (m[2]!.toLowerCase() === "false" && !DISABLED_ROW_ALLOWLIST.has(m[1]!)) bad.push(`INSERT ${m[1]} false`);
    }
    if (/UPDATE\s+"(?:Market|Tenant)?FeatureFlag"\s+SET\s+"?enabled"?\s*=\s*false/i.test(stmt)) bad.push("UPDATE enabled=false");
  }
  return bad;
}

describe("enable sweep: new product flags are created enabled", () => {
  it("the guard itself catches a new locked product flag and a disabled seed row (red proof), and lets exempt categories through", () => {
    const empty = new Set<string>();
    assert.deepEqual(lockedProductOffenders([{ key: "clinic.new_thing_v1", class: "Launch-locked" as const, launchLocked: true }], empty), ["clinic.new_thing_v1"]);
    assert.deepEqual(lockedProductOffenders([{ key: "clinic.new_thing_v1", class: "Module" as const, launchLocked: false }], empty), []);
    assert.deepEqual(lockedProductOffenders([{ key: "clinic.new_ai_thing", class: "AI" as const, launchLocked: true }], empty), []);
    assert.deepEqual(disabledRows(`INSERT INTO "FeatureFlag" ("id","key","enabled") VALUES ('ff-x','clinic.new_thing_v1',false);`), ["INSERT clinic.new_thing_v1 false"]);
    assert.deepEqual(disabledRows(`INSERT INTO "FeatureFlag" ("id","key","enabled") VALUES ('ff-x','clinic.new_thing_v1',true);`), []);
    assert.deepEqual(disabledRows(`UPDATE "TenantFeatureFlag" SET "enabled" = false WHERE "key" = 'x';`), ["UPDATE enabled=false"]);
  });

  it("every launch-locked PRODUCT flag is in the frozen baseline (a new one must be created enabled)", () => {
    const baseline = new Set<string>(JSON.parse(readFileSync(join(ROOT, "_docs", "flags", "LAUNCH_LOCKED_PRODUCT_BASELINE.json"), "utf8")).keys);
    const offenders = lockedProductOffenders(CLINIC_FLAG_DEFINITIONS, baseline);
    assert.deepEqual(offenders, [], "new product flags must be created launchLocked:false (enabled). Only AI, money/messaging/provider or clinical/counsel gates may be locked (flag-categories.ts).");
    for (const k of baseline) assert.ok(CLINIC_FLAG_DEFINITIONS.some((d) => d.key === k), `baseline key ${k} is no longer registered; remove it from the baseline`);
  });

  it("no product flag resolves OFF by default: every non-locked key is ON at code defaults", () => {
    const inv = buildInventory();
    for (const r of inv.rows.filter((x) => !x.launchLocked)) {
      assert.equal(r.codeDefault, "ON", r.key);
      assert.equal(r.managedNoEvidenceEffective, "ON", r.key);
    }
  });

  it("no migration creates a feature-flag row disabled, or flips one off, outside the reviewed allowlist", () => {
    const bad: string[] = [];
    for (const dir of readdirSync(MIGRATIONS)) {
      if (RETIREMENT_MIGRATIONS.has(dir)) continue;
      let sql: string;
      try {
        sql = readFileSync(join(MIGRATIONS, dir, "migration.sql"), "utf8");
      } catch {
        continue;
      }
      bad.push(...disabledRows(sql).map((x) => `${dir}: ${x}`));
    }
    assert.deepEqual(bad, []);
  });

  it("committed inventory matches the registry (regenerate with scripts/export-flag-inventory.ts)", () => {
    const inv = buildInventory();
    assert.equal(readFileSync(join(ROOT, "_docs", "flags", "FLAG_INVENTORY.json"), "utf8"), JSON.stringify(inv, null, 2) + "\n");
    assert.equal(readFileSync(join(ROOT, "_docs", "flags", "FLAG_INVENTORY.md"), "utf8"), renderInventoryMarkdown(inv));
  });

  it("security controls are never flags (0 of N) and the sweep never lists one for unlock", () => {
    const inv = buildInventory();
    for (const c of ["SECURITY_CONTROL", "KILL_SWITCH", "READINESS_PREREQUISITE"]) assert.equal(inv.counts.byCategory[c] ?? 0, 0, c);
    for (const r of inv.rows.filter((x) => x.proposedUnmanagedUnlock)) assert.equal(r.category, "LAUNCH_LOCKED_PRODUCT", r.key);
  });
});
