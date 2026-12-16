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

describe("S02 encounter-document deletion credits the gauge", () => {
  it("both encounter-document delete paths subtract the deleted document bytes", () => {
    const pat = /adjustTenantStorageBytes\(this\.prisma, tenantId, -doc\.sizeBytes\)/g;
    const a = readFileSync(join(__dirname, "patients.service.ts"), "utf8").match(pat) ?? [];
    const b = readFileSync(join(__dirname, "../encounters/encounters.service.ts"), "utf8").match(pat) ?? [];
    assert.ok(a.length >= 1, "patient-side delete");
    assert.ok(b.length >= 1, "encounter-side delete");
  });
});

describe("S02 prescription-document batch delete credits the gauge", () => {
  it("deletePrescriptionDocuments subtracts the summed bytes", () => {
    const e = readFileSync(join(__dirname, "../encounters/encounters.service.ts"), "utf8");
    assert.match(e, /adjustTenantStorageBytes\(this\.prisma, tenantId, -docs\.reduce\(\(sum, d\) => sum \+ d\.sizeBytes, 0\)\)/);
  });
});

describe("S02 processing-time byte growth checks the cap", () => {
  it("DocumentProcessingService checks a positive delta before adjusting the gauge", () => {
    const d = readFileSync(join(__dirname, "../storage/processing/document-processing.service.ts"), "utf8");
    assert.match(d, /const deltaBytes = nextBody\.length \+ origStoredBytes - prevBilled;/);
    assert.match(d, /if \(deltaBytes > 0\) await this\.freeForever\?\.assertCanStoreBytes\(job\.tenantId, deltaBytes\);/);
  });
});

describe("S02 remaining growth paths enforce the quota", () => {
  it("the image processing branch checks the positive delta before adjusting", () => {
    const d = readFileSync(join(__dirname, "../storage/processing/document-processing.service.ts"), "utf8");
    assert.match(d, /if \(nextBilled > prevBilled\) await this\.freeForever\?\.assertCanStoreBytes\(job\.tenantId, nextBilled - prevBilled\);/);
  });
  it("operation document upload checks the quota before storing", () => {
    const o = readFileSync(join(__dirname, "../operations/operations.service.ts"), "utf8");
    assert.match(o, /await this\.freeForever\?\.assertCanStoreBytes\(tenantId, file\.size\);/);
  });
});

describe("S02 expense proof storage accounting", () => {
  it("expense proof attachment charges the byte delta and stores proofSizeBytes", () => {
    const e = readFileSync(join(__dirname, "../expenses/expenses.service.ts"), "utf8");
    assert.match(e, /const delta = proof\.size - \(previousSizeBytes \?\? 0\);/);
    assert.match(e, /if \(delta > 0\) await this\.freeForever\?\.assertCanStoreBytes\(tenantId, delta\);/);
    assert.match(e, /proofSizeBytes: proof\.size/);
  });
});

describe("S02 clinical-order results PDF storage accounting", () => {
  it("attachResultsPdf charges the byte delta against the quota and stores the size", () => {
    const c = readFileSync(join(__dirname, "../clinical/clinical-orders.service.ts"), "utf8");
    assert.match(c, /const delta = file\.size - \(order\.resultsPdfSizeBytes \?\? 0\);/);
    assert.match(c, /if \(delta > 0\) await this\.freeForever\?\.assertCanStoreBytes\(tenantId, delta\);/);
    assert.match(c, /resultsPdfSizeBytes: file\.size/);
  });
});

describe("S02 employee ID document storage accounting", () => {
  it("attachEmployeeIdDocument charges the byte delta and stores idDocSizeBytes", () => {
    const h = readFileSync(join(__dirname, "../hr/hr.service.ts"), "utf8");
    assert.match(h, /const delta = file\.size - \(emp\.idDocSizeBytes \?\? 0\);/);
    assert.match(h, /if \(delta > 0\) await this\.freeForever\?\.assertCanStoreBytes\(tenantId, delta\);/);
    assert.match(h, /idDocSizeBytes: file\.size/);
  });
});

describe("S02 clinician verification document storage accounting", () => {
  it("attachDocument charges the byte delta and stores sizeBytes in the document ref", () => {
    const v = readFileSync(join(__dirname, "../clinician-verification/clinician-verification.service.ts"), "utf8");
    assert.match(v, /const delta = file\.size - \(previous\?\.sizeBytes \?\? 0\);/);
    assert.match(v, /if \(delta > 0\) await this\.freeForever\?\.assertCanStoreBytes\(tenantId, delta\);/);
    assert.match(v, /sizeBytes: file\.size/);
  });
});

describe("S02 user avatar storage accounting", () => {
  it("attachMyAvatar charges the byte delta for tenant users and stores avatarSizeBytes", () => {
    const a = readFileSync(join(__dirname, "../auth/auth.service.ts"), "utf8");
    assert.match(a, /const delta = file\.size - \(user\.avatarSizeBytes \?\? 0\);/);
    assert.match(a, /avatarSizeBytes: file\.size/);
  });
});

describe("S02 front-desk transfer receipt storage accounting", () => {
  it("collectVisitBalance checks the quota, carries sizeBytes and adjusts the gauge after posting", () => {
    const f = readFileSync(join(__dirname, "../front-desk/front-desk.service.ts"), "utf8");
    assert.match(f, /await this\.freeForever\?\.assertCanStoreBytes\(tenantId, receiptFile\.size\);/);
    assert.match(f, /sizeBytes: receiptFile\.size/);
    assert.match(f, /adjustTenantStorageBytes\(this\.prisma, tenantId, transferReceipt\.sizeBytes \?\? 0\)/);
  });
});

describe("S02 marketplace provider photo storage accounting", () => {
  it("uploadPhoto charges the byte delta and stores photoSizeBytes in profileJson", () => {
    const m = readFileSync(join(__dirname, "../marketplace/marketplace-provider-profile.service.ts"), "utf8");
    assert.match(m, /const delta = file\.size - \(prev\.photoSizeBytes \?\? 0\);/);
    assert.match(m, /if \(delta > 0\) await this\.freeForever\?\.assertCanStoreBytes\(row\.tenantId, delta\);/);
    assert.match(m, /photoSizeBytes: file\.size/);
  });
});

describe("S02 clinic logo storage accounting", () => {
  it("invoice and prescription logo uploads charge the byte delta and store sizes", () => {
    const i = readFileSync(join(__dirname, "../invoices/invoices.service.ts"), "utf8");
    assert.match(i, /invoiceLogoSizeBytes: file\.size/);
    assert.match(i, /prescriptionLogoSizeBytes: file\.size/);
    assert.match(i, /const delta = file\.size - \(prevLogo\?\.invoiceLogoSizeBytes \?\? 0\);/);
    assert.match(i, /const delta = file\.size - \(prevLogo\?\.prescriptionLogoSizeBytes \?\? 0\);/);
  });
});

describe("S02 marketplace kiorly-import document storage accounting", () => {
  it("imported patient documents check the quota and adjust the gauge inside the import transaction", () => {
    const k = readFileSync(join(__dirname, "../marketplace/kiorly-import.service.ts"), "utf8");
    assert.match(k, /await this\.freeForever\?\.assertCanStoreBytes\(org\.tenantId, buf\.length, \{ tx \}\);/);
    assert.match(k, /await adjustTenantStorageBytes\(tx, org\.tenantId, buf\.length\);/);
  });
});

describe("S02 onboarding import storage accounting", () => {
  it("onboarding import file and error report check the quota and adjust the gauge", () => {
    const i = readFileSync(join(__dirname, "../onboarding/imports/imports.service.ts"), "utf8");
    assert.match(i, /await this\.freeForever\?\.assertCanStoreBytes\(actor\.tenantId, file\.buffer\.length\);/);
    assert.match(i, /fileSizeBytes: file\.buffer\.length/);
    assert.match(i, /reportSizeBytes/);
    assert.match(i, /await adjustTenantStorageBytes\(this\.prisma, actor\.tenantId, file\.buffer\.length\);/);
  });
});

describe("S02 billing-platform payment proof storage accounting", () => {
  it("the manual-transfer proof upload checks the quota and adjusts the gauge", () => {
    const c = readFileSync(join(__dirname, "../billing-platform/kiorly-billing-payments.controller.ts"), "utf8");
    assert.match(c, /await this\.freeForever\?\.assertCanStoreBytes\(tenantId, file\.size\);/);
    assert.match(c, /await adjustTenantStorageBytes\(this\.prisma, tenantId, file\.size\);/);
  });
});
