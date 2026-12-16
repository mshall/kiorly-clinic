import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("S02 patient-document storage quota wiring", () => {
  const src = readFileSync(join(__dirname, "patients.service.ts"), "utf8");

  it("attachDocument checks the byte quota inside the patientDocument transaction and bills there", () => {
    assert.match(src, /this\.freeForever\?\.assertCanStoreBytes\(tenantId, file\.size, \{ tx \}\)/);
    assert.match(src, /await adjustTenantStorageBytes\(tx, tenantId, file\.size\)/);
  });

  it("both crop paths charge only the byte delta inside a transaction", () => {
    assert.equal((src.match(/const delta = file\.size - doc\.sizeBytes;/g) ?? []).length, 2);
    assert.equal((src.match(/assertCanStoreBytes\(tenantId, delta, \{ tx \}\)/g) ?? []).length, 2);
    assert.equal((src.match(/adjustTenantStorageBytes\(tx, tenantId, delta\)/g) ?? []).length, 2);
  });
});
