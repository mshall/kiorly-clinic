import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import { MEDIA_ROUTE_LIMIT } from "../clinical/clinical-media";
import { ALL_CAPTURE_MODES, CAPTURE_MANAGER_ROLES, DEFAULT_CAPTURE_LIMITS, DOCUMENT_CAPTURE_MODES, DOCUMENT_ROUTE_LIMIT_BYTES, DOCUMENT_MODE_POLICIES, ORIGINAL_FIDELITY_MODES, ORIGINAL_ROUTE_FOR, captureLimitsFromEnv, isDocumentCaptureMode, isOriginalFidelityMode, modeCatalogue } from "./capture-modes";

describe("DC-07 mode classification at the API", () => {
  it("the 12 SDK modes split exactly into 8 document modes and 4 original-fidelity modes, with no overlap", () => {
    assert.equal(ALL_CAPTURE_MODES.length, 12);
    assert.deepEqual([...DOCUMENT_CAPTURE_MODES], ["DOCUMENT_SCAN", "PRESCRIPTION_SCAN", "ID_DOCUMENT", "INSURANCE_DOCUMENT", "FINANCIAL_DOCUMENT", "CONSENT_DOCUMENT", "HISTORICAL_RECORD", "GENERIC_FILE_IMPORT"]);
    assert.deepEqual([...ORIGINAL_FIDELITY_MODES], ["CLINICAL_ORIGINAL", "AESTHETICS_ORIGINAL", "CALIBRATED_3D_CAPTURE", "DICOM_ORIGINAL"]);
    for (const m of ALL_CAPTURE_MODES) assert.notEqual(isDocumentCaptureMode(m), isOriginalFidelityMode(m), m);
    assert.equal(isDocumentCaptureMode("OTHER"), false);
    assert.equal(isOriginalFidelityMode(undefined), false);
  });
  it("every original-fidelity mode names the route that owns it; none is a document mode", () => {
    for (const m of ORIGINAL_FIDELITY_MODES) assert.ok(ORIGINAL_ROUTE_FOR[m], m);
    assert.equal(ORIGINAL_ROUTE_FOR.CLINICAL_ORIGINAL, "CLINICAL_MEDIA");
    assert.equal(ORIGINAL_ROUTE_FOR.DICOM_ORIGINAL, "IMAGING_DICOM");
  });
  it("consent and historical modes expect the untouched original beside the copy and a legal retention class; GENERIC_FILE_IMPORT declares no transformation", () => {
    for (const m of ["CONSENT_DOCUMENT", "HISTORICAL_RECORD"] as const) { assert.equal(DOCUMENT_MODE_POLICIES[m].originalPartExpected, true); assert.equal(DOCUMENT_MODE_POLICIES[m].retentionClass, "LEGAL_OR_HISTORICAL"); }
    for (const m of DOCUMENT_CAPTURE_MODES.filter((x) => x !== "CONSENT_DOCUMENT" && x !== "HISTORICAL_RECORD")) assert.equal(DOCUMENT_MODE_POLICIES[m].originalPartExpected, false, m);
    assert.equal(DOCUMENT_MODE_POLICIES.GENERIC_FILE_IMPORT.transformsDeclarable, false);
    assert.equal(DOCUMENT_MODE_POLICIES.DOCUMENT_SCAN.transformsDeclarable, true);
  });
  it("role policy: finance documents are not open to every clinical role; the platform roles are never writers", () => {
    assert.equal(DOCUMENT_MODE_POLICIES.FINANCIAL_DOCUMENT.writerRoles.has(UserRole.NURSE), false);
    assert.equal(DOCUMENT_MODE_POLICIES.FINANCIAL_DOCUMENT.writerRoles.has(UserRole.FINANCE_OFFICER), true);
    assert.equal(DOCUMENT_MODE_POLICIES.PRESCRIPTION_SCAN.writerRoles.has(UserRole.HR_OFFICER), false);
    for (const m of DOCUMENT_CAPTURE_MODES) { assert.equal(DOCUMENT_MODE_POLICIES[m].writerRoles.has(UserRole.PLATFORM_SUPER_ADMIN), false); assert.equal(DOCUMENT_MODE_POLICIES[m].writerRoles.has(UserRole.SALES_REP), false); }
    assert.equal(CAPTURE_MANAGER_ROLES.has(UserRole.NURSE), false);
  });
  it("limits: the environment can tighten but never raise a limit past the compiled ceiling", () => {
    const d = DEFAULT_CAPTURE_LIMITS;
    assert.equal(captureLimitsFromEnv({}).maxPartBytes, d.maxPartBytes);
    assert.equal(captureLimitsFromEnv({ DOCUMENT_CAPTURE_MAX_PART_BYTES: "1000" } as never).maxPartBytes, 1000);
    assert.equal(captureLimitsFromEnv({ DOCUMENT_CAPTURE_MAX_PART_BYTES: String(d.maxPartBytes * 50) } as never).maxPartBytes, d.maxPartBytes);
    assert.equal(captureLimitsFromEnv({ DOCUMENT_CAPTURE_MAX_PIXELS: "abc" } as never).maxPixels, d.maxPixels);
    assert.equal(captureLimitsFromEnv({ DOCUMENT_CAPTURE_MAX_PDF_PAGES: "-3" } as never).maxPdfPages, d.maxPdfPages);
  });
  it("the public catalogue lists all 12 modes, marks the 4 original-fidelity ones as not accepted here, and carries no tenant data", () => {
    const c = modeCatalogue();
    assert.equal(c.modes.length, 12);
    for (const m of c.modes.filter((x) => x.route === "ORIGINAL_FIDELITY")) assert.equal((m as { acceptedHere: boolean }).acceptedHere, false);
    assert.deepEqual([...c.mimeAllowlist], ["image/jpeg", "image/png", "image/webp", "application/pdf"]);
  });
});

describe("DC-07 owned constants stay equal to the clinical media route they mirror", () => {
  it("the per-part cap equals the clinical DOCUMENT route cap (this module imports nothing private from clinical)", () => {
    assert.equal(DOCUMENT_ROUTE_LIMIT_BYTES, MEDIA_ROUTE_LIMIT.DOCUMENT);
    assert.equal(DEFAULT_CAPTURE_LIMITS.maxPartBytes, MEDIA_ROUTE_LIMIT.DOCUMENT);
  });
});
