import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reconcileStorage, reconciliationToNumbers } from "./storage-reconciliation.core";

describe("storage reconciliation core", () => {
  it("zero sources reconciles an empty tenant to zero", () => {
    const r = reconcileStorage({ recordedBytes: 0, sources: [] });
    assert.equal(r.recordedBytes, 0n);
    assert.equal(r.expectedBytes, 0n);
    assert.equal(r.difference, 0n);
    assert.deepEqual(r.sources, []);
    assert.equal(r.ok, true);
  });

  it("sums every source and carries rows through", () => {
    const r = reconcileStorage({
      recordedBytes: 600,
      sources: [
        { key: "patientDocument", rows: 2, bytes: 100 },
        { key: "encounterDocument", rows: 1, bytes: 200n },
        { key: "expense.proofSizeBytes", rows: 3, bytes: 300 },
      ],
    });
    assert.equal(r.recordedBytes, 600n);
    assert.equal(r.expectedBytes, 600n);
    assert.equal(r.difference, 0n);
    assert.equal(r.ok, true);
    assert.deepEqual(
      r.sources.map((s) => ({ key: s.key, rows: s.rows, bytes: s.bytes })),
      [
        { key: "patientDocument", rows: 2, bytes: 100n },
        { key: "encounterDocument", rows: 1, bytes: 200n },
        { key: "expense.proofSizeBytes", rows: 3, bytes: 300n },
      ],
    );
  });

  it("difference = recorded - expected: positive when the gauge is too high", () => {
    const r = reconcileStorage({
      recordedBytes: 500,
      sources: [{ key: "patientDocument", rows: 1, bytes: 300 }],
    });
    assert.equal(r.expectedBytes, 300n);
    assert.equal(r.difference, 200n);
    assert.equal(r.ok, false);
  });

  it("difference = recorded - expected: negative when the gauge is too low", () => {
    const r = reconcileStorage({
      recordedBytes: 100,
      sources: [{ key: "patientDocument", rows: 1, bytes: 350 }],
    });
    assert.equal(r.expectedBytes, 350n);
    assert.equal(r.difference, -250n);
    assert.equal(r.ok, false);
  });

  it("includes the DB-derivable extra sources (operation documents, verification, marketplace listings)", () => {
    const r = reconcileStorage({
      recordedBytes: 1000,
      sources: [
        { key: "patientDocument", rows: 2, bytes: 100 },
        { key: "operationDocument", rows: 1, bytes: 250 },
        { key: "clinicianVerification.documentKeys", rows: 3, bytes: 300 },
        { key: "marketplaceListing.profileJson.photoSizeBytes", rows: 2, bytes: 350 },
      ],
    });
    assert.equal(r.expectedBytes, 1000n);
    assert.equal(r.difference, 0n);
    assert.equal(r.ok, true);
    assert.equal(r.sources.find((s) => s.key === "operationDocument")?.rows, 1);
    assert.equal(r.sources.find((s) => s.key === "clinicianVerification.documentKeys")?.rows, 3);
    assert.equal(r.sources.find((s) => s.key === "marketplaceListing.profileJson.photoSizeBytes")?.rows, 2);
  });

  it("stays exact for bigint values beyond Number.MAX_SAFE_INTEGER", () => {
    const recorded = 9_007_199_254_740_993n; // 2^53 + 1, not representable as a number
    const r = reconcileStorage({
      recordedBytes: recorded,
      sources: [
        { key: "patientDocument", rows: 1, bytes: 9_007_199_254_740_992n },
        { key: "importJob.fileSizeBytes", rows: 1, bytes: 1n },
      ],
    });
    assert.equal(r.recordedBytes, recorded);
    assert.equal(r.expectedBytes, recorded);
    assert.equal(r.difference, 0n);
    assert.equal(r.ok, true);
  });

  it("maps bigint values to plain numbers for the service surface", () => {
    const r = reconciliationToNumbers(
      reconcileStorage({
        recordedBytes: 1000n,
        sources: [
          { key: "patientDocument", rows: 2, bytes: 400n },
          { key: "operationDocument", rows: 1, bytes: 500n },
        ],
      }),
    );
    assert.deepEqual(r, {
      recordedBytes: 1000,
      expectedBytes: 900,
      difference: 100,
      sources: [
        { key: "patientDocument", rows: 2, bytes: 400 },
        { key: "operationDocument", rows: 1, bytes: 500 },
      ],
      ok: false,
    });
  });
});
