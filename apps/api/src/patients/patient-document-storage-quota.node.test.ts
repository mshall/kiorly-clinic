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
    assert.ok((src.match(/assertCanStoreBytes\(tenantId, delta, \{ tx \}\)/g) ?? []).length >= 2);
    assert.ok((src.match(/adjustTenantStorageBytes\(tx, tenantId, delta\)/g) ?? []).length >= 2);
  });
});

describe("S02 encounter-document storage quota wiring", () => {
  const encSrc = readFileSync(join(__dirname, "../encounters/encounters.service.ts"), "utf8");
  it("uploadDocument checks the byte quota inside the transaction and bills there", () => {
    assert.match(encSrc, /assertCanStoreBytes\(tenantId, file\.size, \{ tx \}\)/);
    assert.match(encSrc, /await adjustTenantStorageBytes\(tx, tenantId, file\.size\)/);
    assert.match(encSrc, /@Optional\(\) private readonly freeForever\?: import\("..\/free-forever\/free-forever\.service"\)\.FreeForeverService/);
  });
});

describe("S02 national-ID document storage accounting", () => {
  const src2 = readFileSync(join(__dirname, "patients.service.ts"), "utf8");
  it("charge only the delta when the national-ID document is uploaded or replaced", () => {
    assert.match(src2, /const priorBytes = prior\?\.nationalIdDocSizeBytes \?\? 0;/);
    assert.match(src2, /nationalIdDocSizeBytes: file\.size/);
    assert.match(src2, /assertCanStoreBytes\(tenantId, delta, \{ tx \}\)/);
  });
});
