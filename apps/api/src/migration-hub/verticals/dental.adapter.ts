import type { VerticalAdapterStub } from "./vertical-adapter.types";

/** DENTAL vertical adapter — SCAFFOLD. */
export const dentalVerticalAdapter: VerticalAdapterStub = {
  vertical: "DENTAL",
  status: "SCAFFOLD",
  requiredEntities: [
    "patients",
    "tooth_charts",
    "treatments",
    "treatment_plans",
    "appointments",
    "images",
    "lab_orders",
    "installments",
    "staff",
  ],
  sampleMappingHints: [
    { sourceAlias: "tooth_no", targetField: "toothNumber" },
    { sourceAlias: "surface", targetField: "toothSurface" },
    { sourceAlias: "tx_code", targetField: "treatmentCode" },
    { sourceAlias: "plan_status", targetField: "planStatus" },
  ],
  importJobEntityHints: ["PATIENTS", "APPOINTMENTS", "PRICE_LIST", "STAFF"],
};
