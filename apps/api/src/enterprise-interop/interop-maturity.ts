export type InteropMaturityLabel = "ADAPTER_DESIGNED" | "SYNTHETIC_VERIFIED" | "BUILT" | "FIXTURE_TESTED" | "UNVERIFIED";
export type InteropSurface = "FHIR_R4" | "HL7_V2" | "DICOM_MWL" | "WEBHOOK_ACCOUNTING" | "WEBHOOK_LIS" | "WEBHOOK_PACS";
export const INTEROP_MATURITY = {
  FHIR_R4: { label: "BUILT" as const, note: "E12 read-only FHIR bundle; no SNOMED dump" },
  HL7_V2: { label: "SYNTHETIC_VERIFIED" as const, note: "ADT^A04 builder; no MLLP listener" },
  DICOM_MWL: { label: "ADAPTER_DESIGNED" as const, note: "JSON MWL stand-in" },
  WEBHOOK_ACCOUNTING: { label: "ADAPTER_DESIGNED" as const, note: "Schema v1 scaffold" },
  WEBHOOK_LIS: { label: "ADAPTER_DESIGNED" as const, note: "ORU scaffold" },
  WEBHOOK_PACS: { label: "ADAPTER_DESIGNED" as const, note: "Study status scaffold" },
};
