import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IMPORT_COLUMNS, mapHeaders } from "../onboarding/imports/import-templates";
import { estimateEffort, mayCommitForReal, snapshot, SUPPORTED_SOURCES, SUPPORT_OPTIONS, verifyRehearsal, type ImportReport } from "./migration-rehearsal.core";

describe("migration center (T23)", () => {
  it("supported entities match the real import templates; unsupported systems are manual mapping, never claimed", () => {
    const real = Object.keys(IMPORT_COLUMNS).sort();
    for (const s of SUPPORTED_SOURCES) assert.deepEqual([...s.entities].sort(), real);
    assert.ok(SUPPORTED_SOURCES.find((s) => s.id === "other-system-export")!.status === "MANUAL_MAPPING_BY_SUPPORT");
    assert.ok(SUPPORTED_SOURCES.every((s) => s.exportBack && s.ownership.dataOwner === "FACILITY"));
    assert.equal(SUPPORT_OPTIONS.length, 3);
  });
  it("mapping examples: Arabic, English and key headers all map to the same columns", () => {
    for (const entity of Object.keys(IMPORT_COLUMNS) as Array<keyof typeof IMPORT_COLUMNS>) {
      const cols = IMPORT_COLUMNS[entity];
      for (const pick of [(c: (typeof cols)[number]) => c.en + (c.required ? " *" : ""), (c: (typeof cols)[number]) => c.ar, (c: (typeof cols)[number]) => c.key]) {
        const m = mapHeaders(entity, cols.map(pick));
        assert.deepEqual(m.keys, cols.map((c) => c.key));
        assert.deepEqual(m.missing, []);
      }
    }
    assert.deepEqual(mapHeaders("PATIENTS", ["Mobile", "الاسم الأول (إنجليزي)", "Shoe size"]).keys, ["phone", "firstNameEn", null]);
    assert.deepEqual(mapHeaders("STAFF", ["Full name"]).missing, ["email", "role"]);
  });
  it("effort is computed from the actual row counts and says when it is assumed", () => {
    const a = estimateEffort({ rows: 2000, rowsNeedingReview: 60, rowsRejected: 40 });
    assert.deepEqual([a.importSeconds, a.reviewMinutes, a.basis, a.assumptions.length], [100, 75, "ASSUMED", 2]);
    const m = estimateEffort({ rows: 2000, rowsNeedingReview: 60, rowsRejected: 40, measuredRowsPerSecond: 50, measuredReviewSecondsPerRow: 30 });
    assert.deepEqual([m.importSeconds, m.reviewMinutes, m.basis, m.assumptions], [40, 50, "MEASURED", []]);
    assert.equal(a.suggestedSupport, "SELF_SERVICE");
    assert.equal(estimateEffort({ rows: 100, rowsNeedingReview: 20, rowsRejected: 0 }).suggestedSupport, "ASSISTED_MAPPING");
    assert.deepEqual(estimateEffort({ rows: 0, rowsNeedingReview: 0, rowsRejected: 0 }).importSeconds, 0);
    assert.deepEqual(estimateEffort({ rows: -5, rowsNeedingReview: -1, rowsRejected: -1 }).reviewMinutes, 0);
  });

  const before = snapshot({ PATIENTS: 100, APPOINTMENTS: 40 }, { EGP: 1_250_000 });
  const report: ImportReport = { rowsRead: 50, created: { PATIENTS: 42 }, skippedDuplicates: 5, rejected: 2, reviewQueue: 1, importedAmountMinor: {} };
  it("passes when counts and totals move exactly by what was created, and the rollback restores the start", () => {
    const after = snapshot({ PATIENTS: 142, APPOINTMENTS: 40 }, { EGP: 1_250_000 });
    const back = snapshot({ APPOINTMENTS: 40, PATIENTS: 100 }, { EGP: 1_250_000 });
    const v = verifyRehearsal(before, after, back, report, "PATIENTS");
    assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
    assert.equal(v.checks.length, 7);
  });
  it("fails on a missing row, a financial total that moved, a leftover after rollback, or unaccounted rows", () => {
    const back = snapshot({ PATIENTS: 100, APPOINTMENTS: 40 }, { EGP: 1_250_000 });
    assert.equal(verifyRehearsal(before, snapshot({ PATIENTS: 141, APPOINTMENTS: 40 }, { EGP: 1_250_000 }), back, report, "PATIENTS").ok, false);
    assert.equal(verifyRehearsal(before, snapshot({ PATIENTS: 142, APPOINTMENTS: 40 }, { EGP: 1_250_100 }), back, report, "PATIENTS").ok, false);
    assert.equal(verifyRehearsal(before, snapshot({ PATIENTS: 142, APPOINTMENTS: 40 }, { EGP: 1_250_000 }), snapshot({ PATIENTS: 101, APPOINTMENTS: 40 }, { EGP: 1_250_000 }), report, "PATIENTS").ok, false);
    assert.equal(verifyRehearsal(before, snapshot({ PATIENTS: 142, APPOINTMENTS: 40 }, { EGP: 1_250_000 }), back, { ...report, rowsRead: 60 }, "PATIENTS").ok, false);
  });
  it("financial imports: totals after = before + imported amounts, and a rollback that leaves money behind fails", () => {
    const rep: ImportReport = { rowsRead: 3, created: { APPOINTMENTS: 3 }, skippedDuplicates: 0, rejected: 0, reviewQueue: 0, importedAmountMinor: { EGP: 120_000 } };
    const after = snapshot({ PATIENTS: 100, APPOINTMENTS: 43 }, { EGP: 1_370_000 });
    assert.equal(verifyRehearsal(before, after, snapshot({ PATIENTS: 100, APPOINTMENTS: 40 }, { EGP: 1_250_000 }), rep, "APPOINTMENTS").ok, true);
    const leftover = verifyRehearsal(before, after, snapshot({ PATIENTS: 100, APPOINTMENTS: 40 }, { EGP: 1_300_000 }), rep, "APPOINTMENTS");
    assert.equal(leftover.ok, false);
    assert.ok(leftover.checks.some((c) => c.name === "rollback restores financial totals" && !c.ok));
  });
  it("a real import needs a passing rehearsal of the same file", () => {
    const good = { fileHash: "abc", verdict: { ok: true, checks: [] } };
    assert.deepEqual(mayCommitForReal(undefined, "abc"), { ok: false, reason: "NO_REHEARSAL" });
    assert.deepEqual(mayCommitForReal(good, "abd"), { ok: false, reason: "FILE_CHANGED" });
    assert.deepEqual(mayCommitForReal({ ...good, verdict: { ok: false, checks: [] } }, "abc"), { ok: false, reason: "REHEARSAL_FAILED" });
    assert.deepEqual(mayCommitForReal(good, "abc"), { ok: true });
  });
});
