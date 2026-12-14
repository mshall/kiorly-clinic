import type { VerticalAdapterStub } from "./vertical-adapter.types";

/** LAB vertical adapter — SCAFFOLD. */
export const labVerticalAdapter: VerticalAdapterStub = {
  vertical: "LAB",
  status: "SCAFFOLD",
  requiredEntities: [
    "patients",
    "test_catalogue",
    "orders",
    "samples",
    "results",
    "reference_ranges",
    "staff",
  ],
  sampleMappingHints: [
    { sourceAlias: "test_code", targetField: "assayCode" },
    { sourceAlias: "result_val", targetField: "resultValue", notesEn: "Never invent results" },
    { sourceAlias: "unit", targetField: "unit" },
    { sourceAlias: "ref_low", targetField: "referenceLow" },
    { sourceAlias: "ref_high", targetField: "referenceHigh" },
  ],
  importJobEntityHints: ["PATIENTS", "PRICE_LIST", "STAFF"],
};
