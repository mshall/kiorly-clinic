import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertNoFalseSupportClaims,
  getMhConnector,
  listMhConnectors,
  MH_CONNECTOR_CATALOG,
} from "./connector-catalog.core";

test("catalog covers extraction methods including RPA/HL7/FHIR/DICOM", () => {
  const methods = new Set(MH_CONNECTOR_CATALOG.map((c) => c.extractionMethod));
  for (const m of ["API", "DB", "FILE", "BACKUP", "REPORT", "DESKTOP_RPA", "BROWSER_RPA", "OCR", "HL7", "FHIR", "DICOM"]) {
    assert.ok(methods.has(m as never), m);
  }
});

test("Egyptian backlog entries are UNTESTED", () => {
  const eg = listMhConnectors({ market: "EG" });
  assert.ok(eg.length >= 3);
  for (const e of eg) assert.equal(e.status, "UNTESTED");
});

test("no false supported claims on UNTESTED backlog", () => {
  assert.doesNotThrow(() => assertNoFalseSupportClaims());
  assert.equal(getMhConnector("mh-eg-clinic-desktop-a")?.status, "UNTESTED");
});
