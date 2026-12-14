/**
 * Vertical import adapter stubs — SCAFFOLD only.
 * Reuses ON-05 ImportEntity vocabulary for importJobEntityHints.
 */

/** ON-05 ImportEntity enum values (ImportJob). */
export type On05ImportEntity = "PATIENTS" | "APPOINTMENTS" | "PRICE_LIST" | "STAFF";

export const ON05_IMPORT_ENTITIES: readonly On05ImportEntity[] = [
  "PATIENTS",
  "APPOINTMENTS",
  "PRICE_LIST",
  "STAFF",
] as const;

export type MhVerticalId =
  | "CLINIC"
  | "PHARMACY"
  | "LAB"
  | "DENTAL"
  | "RADIOLOGY"
  | "NURSING";

export type SampleMappingHint = {
  sourceAlias: string;
  targetField: string;
  notesEn?: string;
};

/** Scaffold adapter — no live import path; flags stay OFF. */
export type VerticalAdapterStub = {
  vertical: MhVerticalId;
  status: "SCAFFOLD";
  /** Domain entities required for a full vertical migration (not all are ON-05 yet). */
  requiredEntities: string[];
  sampleMappingHints: SampleMappingHint[];
  /** Subset of ON-05 ImportJob entities this vertical can reuse today. */
  importJobEntityHints: On05ImportEntity[];
};
