import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  commitImport,
  dryRunImport,
  parseSyntheticCsv,
  previewImport,
  scopeToTenant,
  V5_MIGRATION_RECOVERY_FLAG,
} from "./csv-import-preview.core";

const CSV = `phone,firstNameEn,nationalId
01001234567,Mona,29001011234567
01001234567,Mona,29001011234567
,Ali,
01009998877,Karim,`;

describe("migration center CSV preview / dry-run / idempotent reimport", () => {
  it("preview counts rows and flags in-file duplicates without mutating", () => {
    const p = previewImport("t-a", CSV);
    assert.equal(p.mode, "PREVIEW");
    assert.equal(p.rowsRead, 4);
    assert.equal(p.wouldCreate, 2);
    assert.equal(p.skippedInFile, 1);
    assert.equal(p.rejected, 1);
    assert.equal(p.skippedExisting, 0);
  });

  it("dry-run against existing fingerprints skips reimport of the same person", () => {
    const first = parseSyntheticCsv(CSV).rows[0]!;
    const dry = dryRunImport("t-a", CSV, { tenantId: "t-a", committed: new Set([first.fingerprint]) });
    assert.equal(dry.mode, "DRY_RUN");
    assert.equal(dry.wouldCreate, 1);
    assert.equal(dry.skippedExisting, 1);
    assert.equal(dry.skippedInFile, 1);
  });

  it("quoted last name with comma parses; opening balance zero is accepted, invalid money is rejected", () => {
    const csv = `phone,firstNameEn,lastNameEn,openingBalanceMinor
01001112233,Sara,"Hassan, Jr",0
01002223344,Ali,Badr,abc
01003334455,Nada,Nour,
`;
    const p = previewImport("t-a", csv);
    assert.equal(p.wouldCreate, 1);
    assert.equal(p.rejected, 2);
    assert.equal(p.totalOpeningBalanceMinor, 0);
  });

  it("commit is blocked while the ops-depth flag is OFF; ON commit is idempotent on reimport", () => {
    assert.throws(() => commitImport("t-a", CSV, { tenantId: "t-a", committed: new Set() }, false), (e: Error & { code?: string; key?: string }) => {
      assert.equal(e.code, "FEATURE_DISABLED");
      assert.equal(e.key, V5_MIGRATION_RECOVERY_FLAG);
      return true;
    });
    const once = commitImport("t-a", CSV, { tenantId: "t-a", committed: new Set() }, true);
    assert.equal(once.plan.wouldCreate, 2);
    const again = commitImport("t-a", CSV, once.next, true);
    assert.equal(again.plan.wouldCreate, 0);
    assert.equal(again.plan.skippedExisting, 2);
    assert.equal(again.next.committed.size, once.next.committed.size);
  });

  it("never mixes another tenant's committed fingerprints", () => {
    assert.throws(() => dryRunImport("t-a", CSV, { tenantId: "t-b", committed: new Set() }), (e: Error & { code?: string }) => e.code === "TENANT_MISMATCH");
    assert.deepEqual(
      scopeToTenant("t-a", [
        { tenantId: "t-a", id: "1" },
        { tenantId: "t-b", id: "2" },
      ]).map((r) => r.id),
      ["1"],
    );
  });

  it("R05/R07: patient CSV rows with extra columns or malformed quotes are rejected, never silently truncated", () => {
    const csv = `phone,firstNameEn,openingBalanceMinor
01001112233,Sara,500,000
01002223344,Ali,500"
01003334455,Nada,100
`;
    const p = previewImport("t-a", csv);
    assert.equal(p.rejected, 2);
    assert.equal(p.wouldCreate, 1);
    assert.equal(p.rows[0]!.reason, "COLUMN_COUNT_MISMATCH");
    assert.equal(p.rows[1]!.reason, "MALFORMED_QUOTE");
    assert.equal(p.totalOpeningBalanceMinor, 100);
  });
});
