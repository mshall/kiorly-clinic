import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MH_VERTICAL_ADAPTERS,
  ON05_IMPORT_ENTITIES,
  assertOn05Vocabulary,
  getVerticalAdapter,
  listScaffoldVerticals,
} from "./index";

test("six vertical adapters are SCAFFOLD with ON-05 hints", () => {
  assert.equal(MH_VERTICAL_ADAPTERS.length, 6);
  const ids = MH_VERTICAL_ADAPTERS.map((a) => a.vertical).sort();
  assert.deepEqual(ids, ["CLINIC", "DENTAL", "LAB", "NURSING", "PHARMACY", "RADIOLOGY"]);
  assert.deepEqual(listScaffoldVerticals().sort(), ids);
  assert.doesNotThrow(() => assertOn05Vocabulary());
});

test("each adapter exposes requiredEntities, hints, and ON-05 vocabulary", () => {
  const allowed = new Set(ON05_IMPORT_ENTITIES);
  for (const a of MH_VERTICAL_ADAPTERS) {
    assert.equal(a.status, "SCAFFOLD");
    assert.ok(a.requiredEntities.length >= 3, a.vertical);
    assert.ok(a.sampleMappingHints.length >= 2, a.vertical);
    assert.ok(a.importJobEntityHints.length >= 1, a.vertical);
    for (const e of a.importJobEntityHints) assert.ok(allowed.has(e), `${a.vertical}:${e}`);
  }
  assert.ok(getVerticalAdapter("CLINIC")?.importJobEntityHints.includes("PATIENTS"));
  assert.ok(getVerticalAdapter("RADIOLOGY")?.requiredEntities.includes("dicom_metadata"));
});
