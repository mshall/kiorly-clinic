import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * S02 atomic reservation wiring.
 *
 * Operation document uploads and the document-processing worker must check the tenant
 * storage quota with the transaction client (tenant advisory lock + gauge read through the
 * same tx) and bill the gauge through that same tx, so concurrent writers cannot both pass
 * the last free byte of the 250 MB cap.
 */
describe("S02 atomic operation-document storage quota", () => {
  const src = readFileSync(join(__dirname, "operations.service.ts"), "utf8");

  const uploadStart = src.indexOf("async uploadDocument(");
  const uploadEnd = src.indexOf("async removeDocument(");
  assert.ok(uploadStart > 0 && uploadEnd > uploadStart, "uploadDocument body must be locatable");
  const upload = src.slice(uploadStart, uploadEnd);

  it("uploadDocument wraps the blob put, row create, gauge adjust and quota check in one transaction", () => {
    assert.match(upload, /\$transaction\(\s*async \(tx\) => \{/);
    assert.match(upload, /await this\.uploads\.put\("operations", relativePath, file\.buffer, mime\);/);
    assert.match(upload, /await tx\.operationDocument\.create\(\{/);
    assert.match(upload, /if \(deltaBytes > 0\) await this\.freeForever\?\.assertCanStoreBytes\(tenantId, deltaBytes, \{ tx \}\);/);
    assert.match(upload, /if \(deltaBytes !== 0\) await adjustTenantStorageBytes\(tx, tenantId, deltaBytes\);/);
  });

  it("uploadDocument no longer checks or bills through the unlocked root client", () => {
    assert.doesNotMatch(upload, /assertCanStoreBytes\(tenantId, file\.size\)/);
    assert.doesNotMatch(upload, /adjustTenantStorageBytes\(this\.prisma, tenantId/);
  });

  it("the replace path swaps rows inside the transaction and only credits/debits the delta", () => {
    assert.match(upload, /const deltaBytes = file\.size - priorBytes;/);
    assert.match(upload, /await tx\.operationDocument\.delete\(\{ where: \{ id: replaceDocumentId \} \}\);/);
    // Old blob is deleted only after the transaction commits.
    assert.match(upload, /\.catch\(async \(e\) => \{\s*await this\.uploads\.deleteObject\("operations", relativePath\)/);
    assert.match(upload, /if \(result\.priorPath\) \{\s*await this\.uploads\.deleteObject\("operations", result\.priorPath\)/);
  });
});

describe("S02 atomic processing-time storage growth", () => {
  const src = readFileSync(join(__dirname, "../storage/processing/document-processing.service.ts"), "utf8");

  it("the processing DB tail runs in a transaction under the tenant quota lock", () => {
    assert.match(src, /await this\.prisma\.\$transaction\(async \(tx\) => \{/);
    assert.match(src, /if \(billedDelta > 0\) await this\.freeForever\?\.assertCanStoreBytes\(job\.tenantId, billedDelta, \{ tx \}\);/);
    assert.match(src, /await this\.updateRow\(\s*refModel,\s*job\.refId,\s*\{/);
    assert.match(src, /if \(billedDelta !== 0\) await adjustTenantStorageBytes\(tx, job\.tenantId, billedDelta\);/);
    assert.match(src, /await tx\.storageJob\.update\(\{/);
  });

  it("both image and PDF growth paths route their delta through the transactional bill", () => {
    assert.match(src, /billedDelta = nextBilled - prevBilled;/);
    assert.match(src, /const deltaBytes = nextBody\.length \+ origStoredBytes - prevBilled;\s*billedDelta = deltaBytes;/);
    assert.equal((src.match(/assertCanStoreBytes\(/g) ?? []).length, 1, "only the transactional quota check remains");
    assert.doesNotMatch(src, /adjustTenantStorageBytes\(this\.prisma, job\.tenantId/);
  });

  it("updateRow accepts the transaction client and defaults to the root client for enqueue", () => {
    assert.match(src, /db: Prisma\.TransactionClient = this\.prisma,/);
    assert.match(src, /return db\.operationDocument\.update\(/);
  });
});
