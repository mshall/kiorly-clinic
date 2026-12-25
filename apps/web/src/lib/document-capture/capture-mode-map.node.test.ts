import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { captureModeForDocumentCategory, isPaperDocumentMode, shouldApplyClinicEnhance } from "./capture-mode-map";
import { isDocumentCaptureSdkEnabled } from "./sdk-kill-switch";
import { outcomeToFile } from "./capture-result";
import { CaptureError, type CapturedPage, type CaptureOutcome } from "@kiorly/document-capture";

describe("section to capture mode map (DC-10 slice 1)", () => {
  it("paper documents use paper modes", () => {
    assert.equal(captureModeForDocumentCategory("LAB_RESULTS"), "DOCUMENT_SCAN");
    assert.equal(captureModeForDocumentCategory("PRESCRIPTION"), "PRESCRIPTION_SCAN");
    assert.equal(captureModeForDocumentCategory("CONSENT"), "CONSENT_DOCUMENT");
    assert.equal(captureModeForDocumentCategory("OPERATION_REPORT"), "DOCUMENT_SCAN");
  });
  it("radiology, Other, empty and unknown categories are clinical originals (safe default)", () => {
    for (const c of ["RADIOLOGY", "OTHER", "", null, undefined, "SOMETHING_NEW", "toString", "__proto__"]) assert.equal(captureModeForDocumentCategory(c), "CLINICAL_ORIGINAL");
  });
  it("the Clinic enhance step runs for paper modes only, never for originals or keep-original modes", () => {
    assert.equal(shouldApplyClinicEnhance("DOCUMENT_SCAN"), true);
    assert.equal(shouldApplyClinicEnhance("PRESCRIPTION_SCAN"), true);
    for (const m of ["CLINICAL_ORIGINAL", "AESTHETICS_ORIGINAL", "DICOM_ORIGINAL", "CALIBRATED_3D_CAPTURE", "GENERIC_FILE_IMPORT", "CONSENT_DOCUMENT", "HISTORICAL_RECORD"] as const) assert.equal(shouldApplyClinicEnhance(m), false, m);
    assert.equal(isPaperDocumentMode("CLINICAL_ORIGINAL"), false);
    assert.equal(isPaperDocumentMode("ID_DOCUMENT"), true);
  });
});

describe("kill switch", () => {
  it("is ON by default and off only for 0, false, off, no", () => {
    for (const v of [undefined, "", "1", "true", "on", 5, null]) assert.equal(isDocumentCaptureSdkEnabled(v), true);
    for (const v of ["0", "false", "FALSE", " off ", "no"]) assert.equal(isDocumentCaptureSdkEnabled(v), false);
  });
});

describe("outcome to File", () => {
  const page = (mime: CapturedPage["mime"], n: number): CapturedPage => ({ pageId: "p", file: { handle: "h", uri: "blob:x", createdAtMs: 1, requestId: "r", state: "CREATED" }, mime, byteSize: n, origin: "RAW_CAMERA" });
  const outcome = (p: CapturedPage): CaptureOutcome => ({ status: "COMPLETED", pages: [p], quality: [], metadata: {} as never });
  const store = { read: async (_r: unknown, o: number, l: number) => Uint8Array.from({ length: l }, (_, i) => (i + o) & 255) };
  it("returns the exact bytes under a camera-capture name and always releases", async () => {
    let released = 0;
    const r = await outcomeToFile(outcome(page("image/jpeg", 300)), store, async () => { released++; }, () => 42);
    assert.ok(r.ok); if (!r.ok) return;
    assert.equal(r.file.name, "camera-capture-42.jpg"); assert.equal(r.file.type, "image/jpeg"); assert.equal(r.file.size, 300);
    assert.deepEqual([...new Uint8Array(await r.file.arrayBuffer())], Array.from({ length: 300 }, (_, i) => i & 255));
    assert.equal(released, 1);
  });
  it("cancel and failure are reported with the code and still release", async () => {
    let released = 0; const rel = async () => { released++; };
    assert.deepEqual(await outcomeToFile({ status: "CANCELLED" }, store, rel), { ok: false, cancelled: true, code: null });
    assert.deepEqual(await outcomeToFile({ status: "FAILED", error: new CaptureError("PERMISSION_DENIED") }, store, rel), { ok: false, cancelled: false, code: "PERMISSION_DENIED" });
    assert.equal(released, 2);
  });
});

describe("callers pass the section mode to the camera dialog (guard against a silent default)", () => {
  const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
  it("CW-03 and CW-04 derive the mode from their category", () => {
    for (const f of ["../../components/patient-clinical-section-upload.tsx", "../../components/pending-document-attachments.tsx"]) {
      const src = read(f);
      assert.match(src, /<DocumentCameraCaptureDialog[\s\S]*mode=\{captureModeForDocumentCategory\(/, f);
    }
  });
  it("the SDK dialog runs the Clinic enhance step only through shouldApplyClinicEnhance", () => {
    const src = read("../../components/document-camera-sdk-dialog.tsx");
    assert.match(src, /shouldApplyClinicEnhance\(mode\) \? await enhanceCameraCaptureFile/);
    assert.equal((src.match(/enhanceCameraCaptureFile\(/g) ?? []).length, 1);
  });
});
