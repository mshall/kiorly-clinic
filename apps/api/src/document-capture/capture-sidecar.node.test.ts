import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitiseCaptureSidecar } from "./capture-sidecar";
import { sidecarFor } from "./capture-fixtures";

const code = (f: () => unknown) => { try { f(); return null; } catch (e) { return (e as { code?: string }).code ?? "ERR"; } };

describe("DC-07 processing-metadata sidecar (allowlist, no personal data)", () => {
  it("rebuilds a valid SDK ProcessingMetadata field by field and counts, but never keeps, unknown fields", () => {
    const raw = { ...sidecarFor("DOCUMENT_SCAN", { qualityState: "WARNING", contentSha256: "a".repeat(64) }), patientName: "Synthetic Person", exif: { gps: "30.0,31.0" }, fileName: "id-card.jpg", deviceId: "abc" };
    const { sidecar, droppedFieldCount } = sanitiseCaptureSidecar(raw, "DOCUMENT_SCAN");
    assert.equal(droppedFieldCount, 4);
    const json = JSON.stringify(sidecar);
    for (const bad of ["Synthetic Person", "gps", "id-card", "deviceId", "abc\""]) assert.ok(!json.includes(bad), bad);
    assert.equal(sidecar.adapterId, "android-mlkit"); assert.equal(sidecar.qualityState, "WARNING"); assert.equal(sidecar.compressionProfile, "DOCUMENT_STANDARD"); assert.equal(sidecar.onDevice, true);
  });
  it("rejects anything that could smuggle text: bad version, unknown adapter or enum, free-text hash, non-object, off-device processing, mode mismatch", () => {
    const ok = sidecarFor("DOCUMENT_SCAN");
    assert.equal(code(() => sanitiseCaptureSidecar("text", "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, sdkVersion: "1.0.0 John Doe" }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, adapterId: "cloud-ocr" }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, compressionProfile: "custom text" }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, contentSha256: "not a hash" }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, transforms: [{ op: "OCR", by: "NATIVE_SCANNER" }] }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, onDevice: false }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, mode: "ID_DOCUMENT" }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, pageCount: 0 }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
    assert.equal(code(() => sanitiseCaptureSidecar({ ...ok, qualityState: "GREAT" }, "DOCUMENT_SCAN")), "SIDECAR_INVALID");
  });
  it("a mode the SDK never touches (GENERIC_FILE_IMPORT) cannot report a transformation or a compression profile", () => {
    assert.equal(code(() => sanitiseCaptureSidecar(sidecarFor("GENERIC_FILE_IMPORT"), "GENERIC_FILE_IMPORT")), "TRANSFORMATION_FORBIDDEN");
    const clean = sidecarFor("GENERIC_FILE_IMPORT", { transforms: [], compressionProfile: "NONE", adapterId: "web" });
    assert.equal(sanitiseCaptureSidecar(clean, "GENERIC_FILE_IMPORT").sidecar.transforms.length, 0);
  });
});
