import type { VerticalAdapterStub } from "./vertical-adapter.types";

/** RADIOLOGY vertical adapter — SCAFFOLD. DICOM metadata only — never alter images. */
export const radiologyVerticalAdapter: VerticalAdapterStub = {
  vertical: "RADIOLOGY",
  status: "SCAFFOLD",
  requiredEntities: [
    "patients",
    "orders",
    "modalities",
    "exams",
    "reports",
    "pacs_refs",
    "dicom_metadata",
    "billing",
    "staff",
  ],
  sampleMappingHints: [
    { sourceAlias: "accession", targetField: "accessionNumber" },
    { sourceAlias: "modality", targetField: "modalityCode" },
    { sourceAlias: "study_uid", targetField: "studyInstanceUid", notesEn: "Metadata only; do not alter pixels" },
    { sourceAlias: "report_text", targetField: "reportBody" },
  ],
  importJobEntityHints: ["PATIENTS", "PRICE_LIST", "STAFF"],
};
