import type { VerticalAdapterStub } from "./vertical-adapter.types";

/** CLINIC vertical adapter — SCAFFOLD. Reuses ON-05 PATIENTS/APPOINTMENTS/PRICE_LIST/STAFF. */
export const clinicVerticalAdapter: VerticalAdapterStub = {
  vertical: "CLINIC",
  status: "SCAFFOLD",
  requiredEntities: [
    "patients",
    "appointments",
    "encounters",
    "allergies",
    "diagnoses",
    "prescriptions",
    "invoices",
    "payments",
    "staff",
    "price_list",
  ],
  sampleMappingHints: [
    { sourceAlias: "pat_nm", targetField: "fullName" },
    { sourceAlias: "dob", targetField: "dateOfBirth" },
    { sourceAlias: "mobile", targetField: "phone" },
    { sourceAlias: "allergy", targetField: "allergyNote", notesEn: "Critical clinical — human approve" },
  ],
  importJobEntityHints: ["PATIENTS", "APPOINTMENTS", "PRICE_LIST", "STAFF"],
};
