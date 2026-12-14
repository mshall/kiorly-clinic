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

test("CSV/JSON/XLSX file adapters are EXTRACTION_READY not end-to-end claims", () => {
  for (const id of ["mh-csv-utf8", "mh-xlsx-basic", "mh-json-records"]) {
    const e = getMhConnector(id);
    assert.ok(e, id);
    assert.equal(e!.status, "EXTRACTION_READY");
    assert.ok(
      e!.limitations.some((l) => /EXTRACTION_READY|not end-to-end/i.test(l)),
      `${id} must note not end-to-end`,
    );
  }
  const eg = listMhConnectors({ market: "EG" });
  for (const e of eg) {
    assert.equal(e.status, "UNTESTED");
    assert.equal(e.capabilities.length, 0);
  }
});
